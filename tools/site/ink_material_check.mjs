#!/usr/bin/env node
// Direct production-renderer fixture: no homepage seek/reseed can manufacture
// a completed body. Optional captures show the same sampled material in reverse.
import fs from 'node:fs';
import {parseArgs} from 'node:util';
import {launch} from './cdp.mjs';
const {values:o}=parseArgs({options:{base:{type:'string',default:'http://127.0.0.1:8100'},out:{type:'string'},mobile:{type:'boolean',default:false},sources:{type:'string'},phases:{type:'string'},camera:{type:'string'},idle:{type:'boolean',default:false}}});
const width=o.mobile?390:1280,height=o.mobile?844:800;
const sources=o.sources?o.sources.split(',').map(Number):null;
const phases=o.phases?o.phases.split(',').map(Number):[.56,.65,.76,.84,.90,1.04,.84,.65];
const camera=o.camera===undefined?null:Number(o.camera);
if(sources?.some(i=>!Number.isInteger(i)||i<0||i>=128)||phases.some(p=>!Number.isFinite(p))||(camera!==null&&!Number.isFinite(camera)))throw Error('Invalid source, phase, or camera selection');
if(o.out)fs.mkdirSync(o.out,{recursive:true});
const browser=await launch({preset:'gpu'});
try{
 const page=await browser.newPage({width,height});await page.goto(o.base+'/static/site/scene/ink-material.js');
 const setup=await page.eval(async(W,H,sources,camera,idle)=>{
  const warnings=[];console.warn=(...a)=>warnings.push(a.map(String).join(' '));document.body.innerHTML='';document.body.style.margin='0';
  // Diagnostic isolation only: keep the production trajectories, kernels,
  // lighting and target transforms, while suppressing other sources' mass
  // in the main-thread metadata copy. No production renderer switch exists.
  const plan={records:[]};const NativeWorker=window.Worker;
  window.Worker=class extends NativeWorker{constructor(...args){super(...args);this.addEventListener('message',({data})=>{if(data.meta){plan.meta=data.meta;const n=data.meta.nodeData;if(sources)for(let i=0;i<n.length;i+=16)if(!sources.includes(n[i+3]))n[i]=0;}if(data.records)plan.records[data.key]=data.records;});}};
  const [{createInkMaterial},{createBoard3D}]=await Promise.all([import('/static/site/scene/ink-material.js'),import('/static/site/scene/board3d.js')]);
  const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;document.body.appendChild(canvas);
  const gl=canvas.getContext('webgl2',{preserveDrawingBuffer:true}),board=createBoard3D(gl),material=createInkMaterial(gl,W<700);
  const end=performance.now()+30000;while(!material.ready()&&!material.failed()&&performance.now()<end){material.prepare(W,H,board);await new Promise(r=>setTimeout(r,30));}
  const compile=(type,source)=>{const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);return s;};
  const blit=gl.createProgram();gl.attachShader(blit,compile(gl.VERTEX_SHADER,'#version 300 es\nvoid main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0,1);}'));
  gl.attachShader(blit,compile(gl.FRAGMENT_SHADER,'#version 300 es\nprecision highp float;uniform sampler2D a,b,c;uniform vec2 size;out vec4 o;void main(){vec2 uv=gl_FragCoord.xy/size;vec4 x=texture(a,uv),y=texture(b,uv),z=texture(c,uv);vec3 bg=vec3(.78,.77,.73);bg=x.rgb+bg*(1.-x.a);bg=y.rgb+bg*(1.-y.a);o=vec4(z.rgb+bg*(1.-z.a),1);}'));gl.linkProgram(blit);
  const referencePixels=new Map();
  window.drawInk=P=>{
   const bodyTimes=Array.from({length:32},(_,i)=>P+(idle?.004*Math.sin(i*1.72):0));material.draw(camera??P,W,H,[W*.3,H*.4,W*.4,H*.4],0,board,{materialP:P,bodyTimes});gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,W,H);gl.useProgram(blit);gl.uniform2f(gl.getUniformLocation(blit,'size'),W,H);
   let unit=0;for(const [name,key]of[['a','rear'],['b','figures'],['c','front']]){gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,material.textures[key]);gl.uniform1i(gl.getUniformLocation(blit,name),unit++);}gl.drawArrays(gl.TRIANGLES,0,3);
   const pixels=new Uint8Array(W*H*4);gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,pixels);let hash=2166136261,variation=0;for(let i=0;i<pixels.length;i+=4){hash=Math.imul(hash^pixels[i],16777619);variation+=Math.abs(pixels[i]-199);}
   let rgbaComparison=null;
   if(P===.65||P===.84){
    const first=referencePixels.get(P);
    if(first){
     let changedBytes=0;for(let i=0;i<pixels.length;i++)if(pixels[i]!==first[i])changedBytes++;
     rgbaComparison={bytesCompared:pixels.length,changedBytes,identical:changedBytes===0};
    }else referencePixels.set(P,pixels);
   }
   const inspect=material.inspect(),expected=Array.from({length:plan.meta.plumeCount},()=>({mass:0,moment:0}));
   const ease=(a,b,x,quintic=true)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return quintic?t*t*t*(10+t*(-15+6*t)):t*t*(3-2*t);};
   const m=plan.meta,n=m.nodeData,anchor=camera??P;
   for(let id=0;id<m.count;id++){const at=id*16;if(n[at+14]!==id||n[at+15]!==id)continue;const hit=n[at+8],owner=n[at+2],drop=n[at+3];let q=anchor+(bodyTimes[owner]-anchor)*ease(hit,hit+.035,anchor);if(anchor>=hit)q=Math.max(hit,q);
    const k=Math.max(0,Math.min(m.keys-1,q/m.end*(m.keys-1))),a=Math.min(m.keys-2,Math.floor(k)),f=k-a,phase=(plan.records[a][id*8+6]*(1-f)+plan.records[a+1][id*8+6]*f)/65535;
    const mass=n[at]*ease(hit,hit+.006,anchor,false)*(1-ease(n[at+9],n[at+10],q));const group=drop%m.plumeCount;expected[group].mass+=mass*inspect.freeScale[group];expected[group].moment+=mass*inspect.freeScale[group]*phase;
   }
   let phaseError=0,massRelativeError=0,activeSources=0;for(let i=0;i<expected.length;i++)if(expected[i].mass>1e-8){activeSources++;phaseError=Math.max(phaseError,Math.abs(inspect.coreMoments[i].phase-expected[i].moment/expected[i].mass));massRelativeError=Math.max(massRelativeError,Math.abs(inspect.coreMoments[i].mass/expected[i].mass-1));}
   const missingSources=expected.flatMap((value,source)=>value.mass>1e-8&&!(inspect.heads.sources?.[source]?.nonzero>0)?[source]:[]);
   const cacheOccupancy={expectedActive:activeSources,represented:activeSources-missingSources.length,missingSources};
   return{P,error:gl.getError(),hash:hash>>>0,rgbaComparison,cacheOccupancy,phaseReduction:{activeSources,phaseError,massRelativeError},variation:variation/(W*H),...material.stats(),inspect};
  };
  return{ready:material.ready(),failed:material.failed(),error:gl.getError(),warnings};
 },width,height,sources,camera,o.idle);
 if(!setup.ready||setup.failed||setup.error){console.log(page.problems());throw Error('Renderer initialization: '+JSON.stringify(setup));}
 const states=[];for(const P of phases){const state=await page.eval(P=>window.drawInk(P),P);states.push(state);if(o.out)await page.screenshot(`${o.out}/P${P}-${states.length}.png`);}
 const result={setup,diagnosticSources:sources,diagnosticCamera:camera,idleOffsets:o.idle,states,problems:page.problems()};if(o.out)fs.writeFileSync(o.out+'/report.json',JSON.stringify(result,null,2));
 const failures=[];if(states.some(s=>s.cacheOccupancy.missingSources.length))failures.push('active source missing from rendered volume cache');if(states.some(s=>s.settledCache&&!s.inspect.reference.referenceMatch?.identical))failures.push('settled body cache differs from exact reference');if(states.some(s=>s.phaseReduction.phaseError>.002||s.phaseReduction.massRelativeError>.005))failures.push('current core phase reduction disagrees with parcel moments');if(states.some(s=>s.error))failures.push('WebGL error');if(!sources&&!o.phases){if([states[6],states[7]].some(s=>!s.rgbaComparison?.identical||s.rgbaComparison.bytesCompared!==width*height*4))failures.push('reverse RGBA bytes differ or comparison missing');if(states[5].completed!==32)failures.push('incomplete material');if(states[1].variation<.1)failures.push('invisible plumes');}if(result.problems.consoleErrors.length||result.problems.exceptions.length)failures.push('browser errors');
 console.log(JSON.stringify({setup,states:states.map(({P,error,hash,rgbaComparison,cacheOccupancy,phaseReduction,variation,completed,gpuBytes,cpuBytes})=>({P,error,hash,rgbaComparison,cacheOccupancy,phaseReduction,variation,completed,gpuBytes,cpuBytes})),failures},null,2));if(failures.length)process.exitCode=1;
}finally{await browser.close();}
