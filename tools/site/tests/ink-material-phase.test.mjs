import test from 'node:test';
import assert from 'node:assert/strict';
import { INK_MATERIAL_BODY_VS,INK_MATERIAL_FIGURE_FS } from '../../../static/site/scene/glsl/ink-material.js';
import { INK_MATERIAL_OPTICS, inkExtinction, freeInkExtinction, coreInkExtinction, sheetInkExtinction } from '../../../static/site/scene/glsl/ink-material-optics.js';
import { makeInkEddies,INK_EDDY_BYTES } from '../../../static/site/scene/ink-material-eddies.js';
import { INK_HEAD_WARP } from '../../../static/site/scene/glsl/ink-material-head.js';

// Execute the production scalar GLSL helper on the CPU. Its only GLSL-specific
// syntax is vec3 component access; this avoids testing a separate phase rule.
const source=INK_MATERIAL_FIGURE_FS.match(/float bodyPhase\(vec3 represented\)\s*\{([^}]+)\}/)?.[1];
assert.ok(source,'the figure shader exposes its actual moment reconstruction');
const scalar=source.replace(/represented\.([xyz])/g,(_,c)=>`represented[${'xyz'.indexOf(c)}]`);
const phaseGLSL=new Function('represented','clamp',scalar);
const phase=(density,reference,moment)=>phaseGLSL([density,reference,moment],(x,a,b)=>Math.max(a,Math.min(b,x)));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-12,`${a} != ${b}`);

test('the static pigment atlas transports arrival time independently of current cohesion',()=>{
  const store=INK_MATERIAL_BODY_VS.match(/vMoments=vec2\(uReference\?([^:]+):phase,strain\)/)[1];
  const recover=INK_MATERIAL_FIGURE_FS.match(/float arrivalTime\(float amount,float moment,float fallback\)\s*\{([^}]+)\}/)[1];
  const offset=new Function('event','return '+store);
  const arrival=new Function('amount','moment','fallback','mix','smoothstep',recover);
  const smooth=(a,b,t)=>{const k=Math.max(0,Math.min(1,(t-a)/(b-a)));return k*k*(3-2*k);};
  const read=(density,moment)=>arrival(density,moment,.79,(a,b,t)=>a+t*(b-a),smooth);
  near(read(0,0),.79);
  near(read(.00005,.00005*offset({z:.93})),.79);
  for(const mass of [.006,.35,1,6,320])for(let j=0;j<=16;j++){
    const a=.742,b=.942,t=j/16;
    const moment=mass*((1-t)*offset({z:a})+t*offset({z:b}));
    near(read(mass,moment),a+t*(b-a));
  }
});

test('transported phase is invariant to compression and reference-density correction',()=>{
  for(const p of [0,.03,.2,.55,.99,1])for(const density of [1e-9,1e-6,.003,.4,1,20,1e6])for(const reference of [1e-8,.01,1,100]){
    near(phase(density,reference,density*p),p);
  }
});

test('mixed material carries the mass-weighted phase without an abrupt texture switch',()=>{
  const a={mass:.7,phase:.16},b={mass:.3,phase:.82};
  for(let i=0;i<=100;i++){
    const amount=i/100,density=a.mass+b.mass*amount,moment=a.mass*a.phase+b.mass*b.phase*amount;
    const actual=phase(density,7,moment),expected=(a.mass*a.phase+b.mass*b.phase*amount)/density;
    near(actual,expected);assert.ok(actual>=a.phase&&actual<=b.phase);
    near(phase(density*37,1e-4,moment*37),actual,'concentration preserves the same mixture');
  }
});

test('zero material and small quantization overshoots cannot create or invalidate phase',()=>{
  for(const moment of [0,1e-9,.1,100])assert.equal(phase(0,1,moment),0);
  assert.equal(phase(-.001,1,.001),0);
  assert.equal(phase(.02,1,-1e-6),0);
  assert.equal(phase(.02,1,.020001),1);
  for(const density of [1e-12,1e-8,.01,100])assert.ok(Number.isFinite(phase(density,0,density*.4)));
});

test('a fresh jet scatters strongly and consolidates continuously into the original piece material',()=>{
  const helper=INK_MATERIAL_OPTICS.match(/float inkExtinction\(float phase\)\s*\{([^}]+)\}/)[1];
  const glsl=new Function('phase','inkCohesion','smoothstep',helper.replace(/\bfloat /g,'let '));
  const clamp=x=>Math.max(0,Math.min(1,x));
  const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
  let previous=0;
  for(let i=0;i<=1000;i++){
    const phase=i/1000,current=inkExtinction(phase);
    near(current,glsl(phase,clamp,smooth));
    assert.ok(current>=previous);
    if(phase>=.6)near(current,55*(1+30*phase**3));
    previous=current;
  }
  assert.ok(1-Math.exp(-.01*inkExtinction(0))>.90,'a full 0.01-column of fresh pigment is opaque');
  assert.ok(1-Math.exp(-.001*inkExtinction(0))<.25,'featherweight curls transmit the water behind them');
});

test('the residual wake thins continuously with its transported phase',()=>{
  const helper=INK_MATERIAL_OPTICS.match(/float freeInkExtinction\(float phase\)\s*\{([^}]+)\}/)[1];
  const glsl=new Function('phase','smoothstep',helper);
  const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
  let previous=freeInkExtinction(0);
  near(previous,inkExtinction(0));
  for(let i=0;i<=1000;i++){
    const phase=i/1000,current=freeInkExtinction(phase);
    near(current,glsl(phase,smooth));
    assert.ok(previous-current>=0 && previous-current<.42);
    previous=current;
  }
  near(previous,36);
});

test('a sheet grades from a translucent wake to its dense heart in both optical studies and the renderer',()=>{
  const core=INK_MATERIAL_OPTICS.match(/float coreInkExtinction\(float phase\)\s*\{([^}]+)\}/)[1];
  const sheet=INK_MATERIAL_OPTICS.match(/float sheetInkExtinction\(float phase,float column\)\s*\{([^}]+)\}/)[1];
  const coreGLSL=new Function('phase','freeInkExtinction','mix',core);
  const sheetGLSL=new Function('phase','column','freeInkExtinction','coreInkExtinction','mix','smoothstep',sheet);
  const mix=(a,b,t)=>a+(b-a)*t;
  const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
  for(const phase of [0,.14,.45,.78,.86,1]){
    near(coreInkExtinction(phase),coreGLSL(phase,freeInkExtinction,mix));
    let previous=freeInkExtinction(phase);
    for(let i=0;i<=100;i++){
      const column=i/20000,current=sheetInkExtinction(phase,column);
      near(current,sheetGLSL(phase,column,freeInkExtinction,coreInkExtinction,mix,smooth));
      assert.ok(current>=previous);
      previous=current;
    }
    near(previous,coreInkExtinction(phase));
  }
  assert.ok(coreInkExtinction(1)>4*freeInkExtinction(1));
});

test('the compact jet and its projected fallback carry the same finite pigment mass',()=>{
  const integral=Number(INK_HEAD_WARP.match(/const float jetIntegral=([\d.]+);/)[1]);
  function scalarKernel(name){
    const body=INK_HEAD_WARP.match(new RegExp('float '+name+'\\(float d2,float R\\)\\{([^}]+)\\}'))[1];
    return new Function('d2','R','min','sqrt','jetIntegral',body.replace(/\bfloat /g,'let '));
  }
  const volume=scalarKernel('jetVolume'),marginal=scalarKernel('jetMarginal');
  for(const radius of [1.86,2.12,2.40]){
    let mass=0,projectedMass=0;const step=radius/2000;
    for(let i=0;i<2000;i++){
      const r=(i+.5)*step;
      mass+=4*Math.PI*r*r*step*volume(r*r,radius,Math.min,Math.sqrt,integral);
      projectedMass+=2*Math.PI*r*step*marginal(r*r,radius,Math.min,Math.sqrt,integral);
    }
    assert.ok(Math.abs(mass-1)<1e-6&&Math.abs(projectedMass-1)<1e-6);
    for(const distance of [.14,.48,.80,.99,1.01]){
      const x=radius*distance;let chord=0;
      for(let i=-2000;i<2000;i++){
        const z=(i+.5)*step;
        chord+=step*volume(x*x+z*z,radius,Math.min,Math.sqrt,integral);
      }
      assert.ok(Math.abs(chord-marginal(x*x,radius,Math.min,Math.sqrt,integral))<1e-7);
    }
  }
});

test('the advected dye texture has neutral mean concentration and budgets its entire mip chain',()=>{
  let levels,size,pixels;
  const gl={
    createTexture:()=>({}),bindTexture(){},texParameteri(){},generateMipmap(){},
    texStorage3D(target,mips,format,x,y,z){assert.equal(x,y);assert.equal(y,z);levels=mips;size=x;},
    texSubImage3D(...args){pixels=args.at(-1);},
  };
  makeInkEddies(gl);
  assert.equal(pixels.length,4*size**3);
  let bytes=0;
  for(let i=0;i<levels;i++)bytes+=4*(size>>i)**3;
  assert.equal(bytes,INK_EDDY_BYTES);
  const totals=[0,0,0,0],squares=[0,0,0,0];
  for(let i=0;i<pixels.length;i++){
    const value=pixels[i]/255-.5;
    totals[i%4]+=value;
    squares[i%4]+=value*value;
  }
  for(let c=0;c<4;c++){
    assert.ok(Math.abs(totals[c]/size**3)<1/255,'periodic field must have zero optical or displacement bias');
    assert.ok(squares[c]/size**3>.02,'optical and transverse fields must retain resolved structure');
  }
});
