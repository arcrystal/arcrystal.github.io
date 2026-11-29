#!/usr/bin/env node
// Numerical checks on the real compiled shaders, independent of the scene.
// node tools/site/ink_fluid_check.mjs [--base http://127.0.0.1:8100]
import {parseArgs} from 'node:util';
import {launch} from './cdp.mjs';
const {values:o}=parseArgs({options:{base:{type:'string',default:'http://127.0.0.1:8100'}}});
const browser=await launch({preset:'gpu'});
try{
 const page=await browser.newPage({width:800,height:800});
 await page.goto(o.base+'/static/site/scene/ink-sim.js');
 const result=await page.eval(async()=>{
  const {createInkSim}=await import('/static/site/scene/ink-sim.js');
  const {INK_SIM_PROGRAMS}=await import('/static/site/scene/glsl/ink-sim.js');
  const {INK_FLUID_MATERIAL}=await import('/static/site/scene/glsl/ink-fluid-material.js');
  const canvas=document.createElement('canvas'),gl=canvas.getContext('webgl2');
  if(!gl)return {error:'WebGL2 unavailable'};
  const vertex='#version 300 es\nvoid main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0,1);}';
  const programs={};
  for(const {name,fs}of INK_SIM_PROGRAMS){
   const compile=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(name+': '+gl.getShaderInfoLog(s));return s;};
   const p=gl.createProgram(),v=compile(gl.VERTEX_SHADER,vertex),f=compile(gl.FRAGMENT_SHADER,fs);
   gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(name+': '+gl.getProgramInfoLog(p));
   const U={};for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){const n=gl.getActiveUniform(p,i).name.replace(/\[0\]$/,'');U[n]=gl.getUniformLocation(p,n);}
   programs[name]={p,U};gl.deleteShader(v);gl.deleteShader(f);
  }
  const sim=createInkSim(gl,true,programs);sim.resize(800,800);
  if(!sim.usable||!sim.ready())return {error:'Float fluid targets unavailable'};
  const {nx,ny,dx,dy}=sim.size;
  function texture(data,w,h){
   const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RG16F,w,h,0,gl.RG,gl.FLOAT,data);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);return t;
  }
  const empty=texture(new Float32Array(dx*dy*2),dx,dy);sim.seed(empty);
  const velocity=new Float32Array(nx*ny*2);
  for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
   velocity[2*(y*nx+x)]=x===nx-1?0:35*Math.sin((x+1)*Math.PI*12/nx)*Math.cos((y+.5)*Math.PI*9/ny);
   velocity[2*(y*nx+x)+1]=y===ny-1?0:22*Math.cos((x+.5)*Math.PI*7/nx)*Math.sin((y+1)*Math.PI*10/ny);
  }
  function setVelocity(){gl.bindTexture(gl.TEXTURE_2D,sim.velocity);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,nx,ny,gl.RG,gl.FLOAT,velocity);gl.bindTexture(gl.TEXTURE_2D,null);}
  function divergence(data){let sum=0,max=0;for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
   const i=4*(y*nx+x),r=x===nx-1?0:data[i],t=y===ny-1?0:data[i+1],l=x===0?0:data[i-4],b=y===0?0:data[i-4*nx+1];
   const d=r-l+t-b;sum+=d*d;max=Math.max(max,Math.abs(d));
  }return {rms:Math.sqrt(sum/(nx*ny)),max};}
  setVelocity();const before=divergence(sim.inspect().velocity);
  sim.step(.000001,{pressureIterations:400,confinement:0,dissipation:0});
  const after=divergence(sim.inspect().velocity);
  // A discrete stream function makes this face velocity divergence-free to
  // machine precision. The two Gaussian pigments should retain their mass.
  const dye=new Float32Array(dx*dy*2);
  for(let y=0;y<dy;y++)for(let x=0;x<dx;x++){
   const X=x/dx,Y=y/dy;
   dye[2*(y*dx+x)]=.5*Math.exp(-((X-.56)**2+(Y-.48)**2)/.007);
   dye[2*(y*dx+x)+1]=.4*Math.exp(-((X-.43)**2+(Y-.54)**2)/.005);
  }
  const pigment=texture(dye,dx,dy);sim.seed(pigment);
  const psi=(x,y)=>1800*Math.exp(-((x/nx-.5)**2+(y/ny-.5)**2)/.032);
  for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
   velocity[2*(y*nx+x)]=x===nx-1?0:psi(x+1,y+1)-psi(x+1,y);
   velocity[2*(y*nx+x)+1]=y===ny-1?0:-(psi(x+1,y+1)-psi(x,y+1));
  }
  setVelocity();
  const circleBefore=divergence(sim.inspect().velocity);
  const mass=data=>{let black=0,ivory=0;for(let i=0;i<data.length;i+=4){black+=data[i];ivory+=data[i+1];}return {black,ivory};};
  const initial=mass(sim.inspect().dye);
  for(let i=0;i<120;i++)sim.step(1/60,{confinement:0,dissipation:0,clear:0,absorb:0});
  const state=sim.inspect(),final=mass(state.dye);
  let finite=true,min=Infinity,max=-Infinity;for(let i=0;i<state.dye.length;i+=4){for(let c=0;c<2;c++){const v=state.dye[i+c];finite&&=Number.isFinite(v);min=Math.min(min,v);max=Math.max(max,v);}}
  for(const v of state.velocity)finite&&=Number.isFinite(v);
  const drift={black:(final.black-initial.black)/initial.black,ivory:(final.ivory-initial.ivory)/initial.ivory};
  // Two separate anatomical silhouettes must gather their own color. Their
  // neck, collars and base exercise the contour field beyond a round sink.
  const guideData=new Float32Array(dx*dy*4),cloud=new Float32Array(dx*dy*2);
  function silhouette(X,Y,cx){
   return (Math.abs(X-cx)<.022&&Y>.35&&Y<.70)||((X-cx)**2+(Y-.738)**2<.052**2)||
     (Math.abs(Y-.664)<.014&&Math.abs(X-cx)<.06)||(((X-cx)/.077)**2+((Y-.339)/.033)**2<1);
  }
  for(let y=0;y<dy;y++)for(let x=0;x<dx;x++){
   const X=(x+.5)/dx,Y=(y+.5)/dy,k=y*dx+x;
   const black=Number(silhouette(X,Y,.30)),ivory=Number(silhouette(X,Y,.70));
   guideData.set([black,ivory,Number(!!(black||ivory)),Number(!!(black||ivory))],4*k);
   cloud[2*k]=.6*Math.exp(-((X-.135)**2+(Y-.53)**2)/.002);
   cloud[2*k+1]=.6*Math.exp(-((X-.865)**2+(Y-.53)**2)/.002);
  }
  const guide=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,guide);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16F,dx,dy,0,gl.RGBA,gl.FLOAT,guideData);
  for(const [key,value]of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,key,value);
  const cloudTexture=texture(cloud,dx,dy);sim.seed(cloudTexture);
  sim.step(1e-6,{guide,guideKey:1,confinement:0,dissipation:0,absorb:0});
  const nearestState=sim.inspect(true);
  function collection(data){
   const sum=[0,0],distance=[0,0],inside=[0,0];let nearestFinite=true;
   for(let y=0;y<dy;y++)for(let x=0;x<dx;x++){
    const X=(x+.5)/dx,Y=(y+.5)/dy,k=y*dx+x,nk=4*(Math.min(ny-1,Math.floor(Y*ny))*nx+Math.min(nx-1,Math.floor(X*nx)));
    for(let c=0;c<2;c++){
     const mass=data[4*k+c],px=nearestState.nearest[nk+2*c],py=nearestState.nearest[nk+2*c+1];
     nearestFinite&&=px>=0&&py>=0&&Number.isFinite(px)&&Number.isFinite(py);
     sum[c]+=mass;
     const hit=silhouette(X,Y,c===0?.30:.70);
     inside[c]+=hit?mass:0;distance[c]+=mass*(hit?0:Math.hypot(X-px,Y-py));
    }
   }
   return {distance:distance.map((v,c)=>v/Math.max(1e-8,sum[c])),inside:inside.map((v,c)=>v/Math.max(1e-8,sum[c])),nearestFinite};
  }
  const attractionBefore=collection(nearestState.dye);
  for(let i=0;i<180;i++)sim.step(1/60,{guide,guideKey:1,confinement:0,dissipation:0,absorb:0});
  const attracted=sim.inspect(),attractionAfter=collection(attracted.dye);
  const attraction={seconds:3,before:attractionBefore,after:attractionAfter,finite:attracted.dye.every(Number.isFinite)};
  for(let i=0;i<60;i++)sim.step(1/60,{guide,guideKey:1,figures:guide,confinement:0,dissipation:0,absorb:1});
  const settled=sim.inspect(true),depositedMass=mass(settled.deposited),remainingMass=mass(settled.dye);
  const deposition={seconds:1,deposited:depositedMass,remaining:remainingMass,finite:settled.deposited.every(Number.isFinite)};
  // The production layered path must keep the same pigment while local
  // phase changes reorganize it in depth. Split columns exercise crossings
  // that a single centroid/thickness representation cannot retain.
  const layered=createInkSim(gl,true,programs,{layered:true});layered.resize(800,800);
  const ls=layered.size,layerCount=layered.layerCount;
  const layerTexture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D_ARRAY,layerTexture);
  const layerPixels=new Float32Array(ls.dx*ls.dy*layerCount*2);
  for(let z=0;z<layerCount;z++)for(let y=0;y<ls.dy;y++)for(let x=0;x<ls.dx;x++){
    const X=(x+.5)/ls.dx,Y=(y+.5)/ls.dy,k=2*(x+ls.dx*(y+ls.dy*z));
    if(z===0||z===layerCount-1)layerPixels[k]=.45*Math.exp(-((X-.5)**2+(Y-.5)**2)/.006);
    if(z===1)layerPixels[k+1]=.32*Math.exp(-((X-.57)**2+(Y-.49)**2)/.004);
  }
  gl.texImage3D(gl.TEXTURE_2D_ARRAY,0,gl.RG16F,ls.dx,ls.dy,layerCount,0,gl.RG,gl.FLOAT,layerPixels);
  for(const [key,value]of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D_ARRAY,key,value);
  layered.seed(empty,{layers:layerTexture,progress:.63});
  const layerInitial=layered.inspect(true),initialLayerMass=mass(layerInitial.layers);
  function layerMasses(data){return Array.from({length:layerCount},(_,z)=>mass(data.subarray(z*ls.dx*ls.dy*4,(z+1)*ls.dx*ls.dy*4)));}
  const split=layerMasses(layerInitial.layers);
  for(let i=0;i<120;i++)layered.step(1/60,{confinement:0,dissipation:0,clear:0,absorb:0,progress:.84});
  const phaseState=layered.inspect(true),phaseMass=mass(phaseState.layers);
  const phaseDrift={black:(phaseMass.black-initialLayerMass.black)/initialLayerMass.black,ivory:(phaseMass.ivory-initialLayerMass.ivory)/initialLayerMass.ivory};
  let maxLiquid=0;for(let i=3;i<phaseState.attributes.length;i+=4)maxLiquid=Math.max(maxLiquid,phaseState.attributes[i]);
  // Freeze transported mass and vary only the constitutive fraction. The
  // production optical helper must preserve extinction and support exactly.
  const opticalFS='#version 300 es\nprecision highp float;\nprecision highp sampler2DArray;\nuniform sampler2DArray uLayers,uAttrs;uniform vec2 uSize;uniform int uCount;out vec4 o;\n'+INK_FLUID_MATERIAL+'\nvoid main(){o=inkLayersLight(uLayers,uAttrs,gl_FragCoord.xy/uSize,uCount,.78);}';
  const optical=gl.createProgram();
  for(const [type,source]of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,opticalFS]]){const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));gl.attachShader(optical,shader);gl.deleteShader(shader);}
  gl.linkProgram(optical);if(!gl.getProgramParameter(optical,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(optical));
  const opticalAttrs=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D_ARRAY,opticalAttrs);gl.texStorage3D(gl.TEXTURE_2D_ARRAY,1,gl.RGBA16F,ls.ax,ls.ay,layerCount);
  for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D_ARRAY,key,gl.LINEAR);
  const opticalPixels=new Float32Array(ls.ax*ls.ay*layerCount*4);
  const opticalTarget=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,opticalTarget);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA16F,ls.dx,ls.dy);
  const opticalFB=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,opticalFB);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,opticalTarget,0);
  function drawPhase(fraction){
   for(let z=0;z<layerCount;z++)for(let y=0;y<ls.ay;y++)for(let x=0;x<ls.ax;x++)opticalPixels.set([(x+.5)/ls.ax,(y+.5)/ls.ay,(z+.5)/layerCount,fraction],4*(x+ls.ax*(y+ls.ay*z)));
   gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D_ARRAY,opticalAttrs);gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,0,ls.ax,ls.ay,layerCount,gl.RGBA,gl.FLOAT,opticalPixels);
   gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D_ARRAY,layered.layers);gl.bindFramebuffer(gl.FRAMEBUFFER,opticalFB);gl.viewport(0,0,ls.dx,ls.dy);gl.useProgram(optical);
   gl.uniform1i(gl.getUniformLocation(optical,'uLayers'),0);gl.uniform1i(gl.getUniformLocation(optical,'uAttrs'),1);gl.uniform1i(gl.getUniformLocation(optical,'uCount'),layerCount);gl.uniform2f(gl.getUniformLocation(optical,'uSize'),ls.dx,ls.dy);
   gl.drawArrays(gl.TRIANGLES,0,3);const pixels=new Float32Array(ls.dx*ls.dy*4);gl.readPixels(0,0,ls.dx,ls.dy,gl.RGBA,gl.FLOAT,pixels);return pixels;
  }
  const smoky=drawPhase(0),halfLiquid=drawPhase(.5),liquid=drawPhase(1);let maxAlphaDifference=0,supportMismatch=0;
  for(let i=3;i<smoky.length;i+=4){maxAlphaDifference=Math.max(maxAlphaDifference,Math.abs(smoky[i]-halfLiquid[i]),Math.abs(smoky[i]-liquid[i]));supportMismatch+=Number((smoky[i]>.001)!=(liquid[i]>.001));}
  const opticalPhase={maxAlphaDifference,supportMismatch};
  const fractionTexture=texture(Float32Array.from({length:ls.dx*ls.dy*2},()=>.2),ls.dx,ls.dy);
  layered.applyRemoval(fractionTexture,{fraction:true});const afterRemoval=layered.inspect(true),removedMass=mass(afterRemoval.layers);
  const removal={fraction:.2,before:phaseMass,after:removedMass,error:{black:Math.abs(removedMass.black/phaseMass.black-.8),ivory:Math.abs(removedMass.ivory/phaseMass.ivory-.8)}};
  gl.deleteProgram(optical);gl.deleteFramebuffer(opticalFB);for(const t of [opticalAttrs,opticalTarget,fractionTexture])gl.deleteTexture(t);
  const layeredResult={grid:ls,layerCount,bytes:layered.bytes,initial:initialLayerMass,final:phaseMass,drift:phaseDrift,split:split.map(m=>m.black),maxLiquid,opticalPhase,removal,finite:phaseState.layers.every(Number.isFinite)&&phaseState.attributes.every(Number.isFinite)};
  const error=gl.getError(),bytes=sim.bytes;sim.dispose();layered.dispose();for(const t of [empty,pigment,guide,cloudTexture,layerTexture])gl.deleteTexture(t);
  return {grid:{nx,ny,dx,dy},bytes,projection:{referenceIterations:400,before,after,reduction:after.rms/before.rms},dye:{seconds:2,pressure:'production default',initial,final,drift,finite,min,max,circleBefore,circleAfter:divergence(state.velocity)},attraction,deposition,layered:layeredResult,glError:error};
 });
 console.log(JSON.stringify(result,null,2));
 if(result.error||result.glError||!result.dye?.finite||result.dye.min<0||!(result.dye.initial.black>1)||!(result.dye.initial.ivory>1)||!Number.isFinite(result.dye.drift.black)||!Number.isFinite(result.dye.drift.ivory)||result.projection.reduction>.015||Math.max(Math.abs(result.dye.drift.black),Math.abs(result.dye.drift.ivory))>.005)process.exitCode=1;
 if(!result.attraction?.finite||!result.attraction.after.nearestFinite||result.attraction.after.distance.some((d,c)=>d>.65*result.attraction.before.distance[c])||result.attraction.after.inside.some((v,c)=>v<result.attraction.before.inside[c]+.15))process.exitCode=1;
 if(!result.deposition?.finite||!(result.deposition.deposited.black>1&&result.deposition.deposited.ivory>1))process.exitCode=1;
 if(!result.layered?.finite||result.layered.layerCount!==4||!(result.layered.initial.black>1&&result.layered.initial.ivory>1)||result.layered.maxLiquid<.1||Math.max(Math.abs(result.layered.drift.black),Math.abs(result.layered.drift.ivory))>.01)process.exitCode=1;
 if(result.layered?.opticalPhase.maxAlphaDifference>.001||result.layered?.opticalPhase.supportMismatch||Math.max(result.layered?.removal.error.black??1,result.layered?.removal.error.ivory??1)>.001)process.exitCode=1;
 if(!(result.layered?.split[0]>1&&result.layered.split.at(-1)>1&&result.layered.split[1]<.01))process.exitCode=1;
}finally{await browser.close();}
process.exit(process.exitCode??0);
