#!/usr/bin/env node
// Probe the real opening and darkroom shaders on the GPU. Read back the
// plotted heights before rasterization and project the selected sky cores
// back into the source photograph. Needs tools/site/serve.mjs.
import {parseArgs} from 'node:util';
import {launch} from './cdp.mjs';
import {CLOCK,openHome,sleep,decode,frameDiff} from './lens-common.mjs';

const {values:{base}}=parseArgs({options:{base:{type:'string',default:'http://127.0.0.1:8100'}}});
const browser=await launch({preset:'gpu'});
try{
  const page=await browser.newPage({width:1440,height:900});
  const url=new URL('/reel-check',base).href;
  await page.intercept(url,()=>({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><canvas></canvas>'}));
  await page.goto(url);
  const result=await page.eval(async()=>{
    const scene='/static/site/scene/';
    const [{FIT,FIT_MATH},{BASE},{readStars},{siderealMotion},{params,height,gradient,CRITICAL,S}]=await Promise.all([
      'glsl/fit-math.js','glsl/sidereal.js','star-field.js','sidereal-motion.js','fit-plan.js',
    ].map(src=>import(scene+src)));
    const photo=new Image();
    photo.src=scene+'data/atacama.jpg';
    await photo.decode();
    const points=readStars(photo);
    const gl=document.querySelector('canvas').getContext('webgl2');
    // Read geometry before perspective division, with rasterization off.
    function probe(src,count,uniforms={}){
      const p=gl.createProgram();
      for(const [type,text] of [[gl.VERTEX_SHADER,src],[gl.FRAGMENT_SHADER,
        '#version 300 es\nprecision highp float;out vec4 c;void main(){c=vec4(0.);}']]){
        const sh=gl.createShader(type);
        gl.shaderSource(sh,text);gl.compileShader(sh);
        if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
        gl.attachShader(p,sh);
      }
      gl.transformFeedbackVaryings(p,['testPoint'],gl.INTERLEAVED_ATTRIBS);
      gl.linkProgram(p);
      if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
      gl.useProgram(p);
      for(const [key,x] of Object.entries(uniforms))gl['uniform'+x.length+'fv'](gl.getUniformLocation(p,key),x);
      const out=new Float32Array(count*4);
      const buffer=gl.createBuffer();
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,buffer);
      gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER,out.byteLength,gl.STREAM_READ);
      gl.enable(gl.RASTERIZER_DISCARD);
      gl.beginTransformFeedback(gl.POINTS);gl.drawArrays(gl.POINTS,0,count);gl.endTransformFeedback();
      gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER,0,out);
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,null);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(p);
      if(gl.getError()||!out.every(Number.isFinite))throw Error('Invalid geometry');
      return Array.from({length:count},(_,i)=>out.subarray(4*i,4*i+4));
    }

    // Sample world positions and coefficients in the shader with transform
    // feedback. The reference uses the JS generator that placed the first
    // wireframe. Include the fold bifurcation and both sides of the handoff.
    const phases = [0,.28,.46,.54,.56,.59,.615,.66,.70,.72,.74,.76,.78,.805,.82,.90,1];
    const trials = [...phases.map(p=>params(p)),...[1.01,1,.99,.8,.799].map(k=>[0,k*CRITICAL,1])];
    const at = `#version 300 es
      precision highp float;
      ${FIT_MATH}
      uniform vec3 testCoefficients;
      out vec4 testPoint;
    `;
    let samples=0, maxHeightError=0, maxSlopeError=0;
    for(const coefficients of trials){
      const rows=probe(at+`
        void main(){
          vec2 xy=vec2(gl_VertexID%81-40,gl_VertexID/81-30)*.0625;
          vec2 e=vec2(.002,0.);
          float z=landscape(xy,testCoefficients);
          float dy=landscape(xy+e.yx,testCoefficients)-landscape(xy-e.yx,testCoefficients);
          testPoint=vec4(xy,z,dy/(2.*e.x));
          gl_Position=vec4(0.,0.,0.,1.);
        }`,81*61,{testCoefficients:coefficients});
      for(const [x,y,z,dy] of rows){
        const expected=height(x,y,coefficients), slope=gradient(x,y,coefficients)[1];
        maxHeightError=Math.max(maxHeightError,Math.abs(z-expected));
        maxSlopeError=Math.max(maxSlopeError,Math.abs(dy-slope));
        if(coefficients[1]<=.8*CRITICAL && !(dy>.19))
          throw Error('A closed curve survived into the ribbon pass at '+[x,y]);
        samples++;
      }
    }
    // Reconstruct the critical point on the actual GPU. At A*, the
    // vertical derivative has its zero at -s. The same sample is negative
    // just before cancellation and positive just afterwards.
    const slopes=probe(at+`
      void main(){
        vec2 xy=vec2(0.,-testCoefficients.x);
        vec2 e=vec2(0.,.001);
        vec3 c=vec3(0.,testCoefficients.y*(1.01-.01*float(gl_VertexID)),1.);
        float dy=landscape(xy+e,c)-landscape(xy-e,c);
        testPoint=vec4(dy/(2.*e.y),xy,1.);
        gl_Position=vec4(0.,0.,0.,1.);
      }`,3,{testCoefficients:[S,CRITICAL,1]}).map(v=>v[0]);
    if(!(slopes[0]<-.009 && Math.abs(slopes[1])<.0002 && slopes[2]>.009))
      throw Error('The GPU minimum and saddle did not cancel at A*: '+slopes);
    if(maxHeightError>1e-5 || maxSlopeError>.002)throw Error('GPU/JS landscape mismatch '+[maxHeightError,maxSlopeError]);

    // Compare the coordinates of every vertex used to print the actual
    // 19-by-19 cover mesh with its first live projection. Vary the plate
    // size and its location independently of the screen's aspect ratio.
    const {plate,lens:fitLens}=await import(scene+'fit-plan.js');
    let plateError=0, contactDrift=0;
    for(const [w,h,source] of [[1440,900,[535,142,182,182*2/3]],[390,844,[19,113,112,112*2/3]],[900,390,[279,97,120,80]]]){
      const wire=probe(FIT+`
        out vec4 testPoint;
        void main(){
          vec2 xy=vec2(gl_VertexID%19-9,gl_VertexID/19-9)*vec2(.125,.1)-vec2(.38,0.);
          vec4 pos=project(xy,landscape(xy,coeff));
          vec2 pixel=(.5+pos.xy/pos.w*vec2(.5,-.5))*size;
          testPoint=vec4(xy,pixel);
          gl_Position=pos;
        }`,19*19,{size:[w,h],t:[0],coeff:params(0),...fitLens(0,w,h,source)});
      for(const [x,y,u,v] of wire){
        const [a,b]=plate(x,y);
        plateError=Math.max(plateError,Math.hypot(u-source[0]-a*source[2]/180,v-source[1]-b*source[3]/120));
      }

      // At the print's full impression, the warped glass point beneath
      // the bead must meet the exact same coordinate in the ridge shader.
      for(const phase of [.635,.65,.66,.68,.694]){
        const [[distance]]=probe(FIT+`
          out vec4 testPoint;
          void main(){
            vec4 pos=project(bead.xy,bead.z);
            vec2 pixel=(.5+pos.xy/pos.w*vec2(.5,-.5))*size;
            testPoint=vec4(distance(printMap(pixel),bead.xy)*radius(),pixel,1.);
            gl_Position=pos;
          }`,1,{size:[w,h],t:[phase],coeff:params(phase),...fitLens(phase,w,h,source)});
        contactDrift=Math.max(contactDrift,distance);
      }
    }
    if(plateError>.001 || contactDrift>.5)
      throw Error('Printed surface registration error in CSS pixels '+[plateError,contactDrift]);

    // Use the production vertex solver (including its iteration budget).
    // At the exchange each of the 61 ribbons should sit at the phase zero
    // of the corresponding fragment ridge, even at the old saddle.
    const {CITY_VS}=await import(scene+'glsl/fit-print.js');
    const {levelY,cancellation}=await import(scene+'fit-plan.js');
    const city=CITY_VS.slice(0,CITY_VS.indexOf('void main()'));
    let levelError=0, phaseError=0;
    for(const size of [[390,844],[1440,900]])for(const t of [.756,.76,.765,.78,.805]){
      const coeff=params(t);
      if(cancellation(t)!==0)throw Error('Forks have not closed at the handoff');
      const lines=probe(city+`
        out vec4 testPoint;
        void main(){
          int i=gl_VertexID/501, j=gl_VertexID%501;
          float c=float(36-i)*lambda;
          float u=float(j)/500.;
          float x=(u-.5)*size.x/size.y*60.*lambda;
          float y=solve(x,c);
          vec2 px=vec2(u,.6-y/(60.*lambda))*size;
          float err=abs(landscape(printMap(px),coeff)-c)/lambda;
          testPoint=vec4(x,y,c,err);
          gl_Position=vec4(0.,0.,0.,1.);
        }`,61*501,{size,coeff,t:[t]});
      for(const [x,y,c,err] of lines){
        levelError=Math.max(levelError,Math.abs(y-levelY(x,c,coeff[1])));
        phaseError=Math.max(phaseError,err);
      }
    }
    if(levelError>1e-5 || phaseError>.001)throw Error('Ridge handoff slipped '+[levelError,phaseError]);

    // Compare against an independent decode of the real image, and
    // check each light still fits within the closing aperture at .355.
    const {RIBBON_VS}=await import(scene+'glsl/reel.js');
    const {ROOM}=await import(scene+'glsl/reflex.js');
    const stock=RIBBON_VS.slice(0,RIBBON_VS.indexOf('void main()'));
    let mismatch=0,drift=0,offset=0,rotation=0;
    for(const size of [[390,844],[1440,900],[900,390]]){
      // The iris turns but the sky should never turn with it. Follow
      // the long diagonal of the group throughout the change of focus.
      for(const phase of [.19,.225,.252,.276,.291,.313,.335,.355]){
        const frame=siderealMotion(phase,size[0]/size[1]);
        const [a,b]=probe(BASE+`
          out vec4 testPoint;
          void main(){
            vec2 uv=guide[gl_VertexID+1];
            vec2 q=starPosition(uv)+skyCenter();
            testPoint=vec4(q,uv*vec2(1.,-.75));
            gl_Position=vec4(0.,0.,0.,1.);
          }`,2,{clock:[phase],uPixels:size,uSky:frame.sky});
        const angle=Math.atan2(b[1]-a[1],b[0]-a[0]);
        const reference=Math.atan2(b[3]-a[3],b[2]-a[2]);
        rotation=Math.max(rotation,Math.abs(angle-reference));
      }
      const x=.355,{sky,lens}=siderealMotion(x,size[0]/size[1]);
      const stars=probe(BASE+`
        out vec4 testPoint;
        void main(){
          vec2 uv=guide[gl_VertexID];
          vec2 q=starPosition(uv)+skyCenter();
          testPoint=vec4(uv,distance(uv,skyUV(q)),length(q)/uLens.x);
          gl_Position=vec4(0.,0.,0.,1.);
        }`,4,{clock:[x],uPixels:size,uSky:sky,uLens:lens});
      const used=new Set();
      for(const [u,v,err,r] of stars){
        let d=Infinity,peakIndex;
        for(let i=0;i<points.length;i+=3){
          const dist=Math.hypot((u-points[i])*photo.naturalWidth,(v-points[i+1])*photo.naturalHeight);
          if(dist<d){d=dist;peakIndex=i;}
        }
        if(used.has(peakIndex))throw Error('Two guides target the same star');
        used.add(peakIndex);
        mismatch=Math.max(mismatch,d);drift=Math.max(drift,err);offset=Math.max(offset,r);
      }

      // Follow the same material points through the new shot. The
      // silver exposure must develop real depth, keep the leading star
      // in sight and join the moving reel without a positional cut.
      for(const phase of [.38,.416,.443,.464,.49,.518,.542,.566,.594]){
        const frame=siderealMotion(phase,size[0]/size[1]);
        const samples=probe(stock+`
          out vec4 testPoint;
          void main(){
            vec2 uv=gl_VertexID==0?guide[0]:vec2(float(gl_VertexID-1)/8.,.5);
            float s=firstPitch()*(.5+hand(0.)*(uv.x-.5)*.939);
            float v=(.5-uv.y)*.634*hand(0.);
            vec3 end=stock(s,v);
            vec3 p=throughGate(s,v,end);
            testPoint=vec4(p.xy/screen(),p.z,distance(p,end));
            gl_Position=vec4(0.,0.,0.,1.);
          }`,10,{clock:[phase],uPixels:size,uSky:frame.sky,uLens:frame.lens,uGate:frame.gate});
        const [[x,y],...row]=samples;
        if(Math.max(Math.abs(x),Math.abs(y))>.5)throw Error('Tracked star left the frame at '+phase);
        if(phase===.49 && row[4][2]-Math.max(row[0][2],row[8][2])<.05)throw Error('Flat negative');
        if(phase===.594 && samples.some(p=>p[3]>1e-6))throw Error('Film slipped on return');
      }

      // The upper frames lift first, the final strip stays in shade
      // until the return reaches it. Probe the moving row centers.
      const rows=size[0]<size[1]?3:2;
      for(const phase of [.78,.85,.94]){
        const frame=siderealMotion(phase,size[0]/size[1]);
        const coverage=probe(ROOM+`
          out vec4 testPoint;
          void main(){
            vec2 q=lane(float(gl_VertexID),.5).xy;
            testPoint=vec4(roomCoverage(q),q,1.);
            gl_Position=vec4(0.,0.,0.,1.);
          }`,rows,{clock:[phase],uPixels:size,uSky:frame.sky,uPeel:[frame.peel]});
        if(phase===.78 && coverage.some(p=>p[0]<.999))throw Error('Gallery visible through unpeeled stock');
        if(phase===.85 && coverage[rows-1][0]-coverage[0][0]<.45)throw Error('Room revealed globally');
        if(phase===.94 && coverage.some(p=>p[0]>.001))throw Error('Studio still visible under prints');
      }
    }
    return {samples,maxHeightError,maxSlopeError,slopes,plateError,contactDrift,levelError,phaseError,sourcePixels:mismatch,uvDrift:drift,pupilRadius:offset,rotation};
  });
  console.log(result);
  if(result.rotation>1e-5)throw Error('The sky turned during the exposure');
  if(result.sourcePixels>.3||result.uvDrift>1e-5||result.pupilRadius>.052)throw Error('Lost registration');
  await page.close();

  // Resizing as the glass lifts can leave a desktop exposure inside
  // the portrait view. Pass through the lens (which reuses that surface)
  // and come back to compare it with a freshly exposed window.
  const home=await browser.newPage({width:1200,height:750,deviceScaleFactor:1,isolate:true,
    init:[CLOCK,"localStorage.setItem('ac-motion','playing')"]});
  await openHome(home,base);
  await home.eval(()=>__seek(-.2,'darkroom'));
  await sleep(1800);
  await home.eval(()=>__clock.freeze());
  const at=async phase=>{
    await home.eval(async u=>{
      const a=__seekTop(-.13,'darkroom'),b=__seekTop(1.2,'darkroom');
      scrollTo({top:a+u*(b-a),behavior:'instant'});
      for(let i=0;i<6;i++)await new Promise(requestAnimationFrame);
    },phase);
  };
  const frame=async()=>decode((await home.screenshot()).buffer);
  await at(.032);
  for(const [width,height] of [[390,844],[1460,616]]){
    await home.setViewport({width,height,deviceScaleFactor:1});
    await sleep(1200);
    await at(.032);
    const first=await frame();
    await at(.42);
    await at(.032);
    const {mean}=frameDiff(first,await frame(),0,width,[84,height-84],3);
    console.log(width,height,'glass reversal',mean);
    if(mean>=1)throw Error('Glass changed scale after resize');
  }
}finally{await browser.close();}
process.exit(0);
