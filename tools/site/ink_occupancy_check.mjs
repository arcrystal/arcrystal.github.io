#!/usr/bin/env node
// Production GPU capture transaction, capacity exhaustion and stopped-supply
// conservation. The separate piece checker tests the rendered partial volume.
import {launch} from './cdp.mjs';
const browser=await launch({preset:'gpu'});
try{
 const page=await browser.newPage({width:800,height:800});
 await page.goto('http://127.0.0.1:8100/static/site/scene/ink-occupancy.js');
 const result=await page.eval(async()=>{
  const [{createInkOccupancy,OCCUPANCY},{INK_OCCUPANCY_PROGRAMS},{createBoard3D},{birthSites}]=await Promise.all([
   import('/static/site/scene/ink-occupancy.js'),import('/static/site/scene/glsl/ink-occupancy.js'),import('/static/site/scene/board3d.js'),import('/static/site/scene/living-ink-plan.js')]);
  const gl=document.createElement('canvas').getContext('webgl2');
  if(!gl||!gl.getExtension('EXT_color_buffer_float'))return {error:'Float rendering unavailable'};
  const vertex='#version 300 es\nvoid main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0,1);}';
  const programs={};
  function compile(kind,src){const s=gl.createShader(kind);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;}
  for(const j of INK_OCCUPANCY_PROGRAMS){const p=gl.createProgram(),v=compile(gl.VERTEX_SHADER,j.vs??vertex),f=compile(gl.FRAGMENT_SHADER,j.fs);gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(j.name+': '+gl.getProgramInfoLog(p));const U={};for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){const name=gl.getActiveUniform(p,i).name.replace(/\[0\]$/,'');U[name]=gl.getUniformLocation(p,name);}programs[j.name]={p,U};}
  const board=createBoard3D(gl),start=performance.now();while(!board.ready()){if(performance.now()-start>30000)throw Error('Profiles timeout');await new Promise(r=>setTimeout(r,20));}
  const sites=birthSites(1),occ=createInkOccupancy(gl,false,programs,U=>board.bindPieceProfiles(U));occ.prepare(sites);
  const initial=occ.inspect(),N=256,sourceData=new Float32Array(N*N*2),entryData=new Float32Array(N*N*4);
  const points=initial.slots.map(slot=>{
   let best=null,score=1e9;
   for(let z=0;z<slot.n;z++)for(let y=0;y<slot.n;y++)for(let x=0;x<slot.n;x++){
    const local=x+slot.n*(y+slot.n*z),i=4*(slot.capacityOffset+local),cap=initial.capacity[i];
    const d=(x/slot.n-.5)**2+(y/slot.n-.42)**2+(z/slot.n-.5)**2;
    if(cap>.05&&d<score){score=d;best=[(x+.5)/slot.n,(y+.5)/slot.n,(z+.5)/slot.n];}
   }return best;
  });
  if(points.some(p=>!p))throw Error('No valid interior receiving points');
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
   const i=x+N*y,id=Math.min(sites.length-1,Math.floor(x/N*sites.length));sourceData[2*i]=.65;sourceData[2*i+1]=.75;entryData.set([...points[id],(id+1)/32],4*i);
  }
  function texture(format,components,data){const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,format,N,N,0,components,gl.FLOAT,data);for(const [p,v]of [[gl.TEXTURE_MIN_FILTER,gl.NEAREST],[gl.TEXTURE_MAG_FILTER,gl.NEAREST],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,p,v);return t;}
  const source=texture(gl.RG32F,gl.RG,sourceData),entry=texture(gl.RGBA32F,gl.RGBA,entryData);
  function totals(s){return s.slots.map(slot=>{let mass=0,occupied=0;for(let i=slot.offset;i<slot.offset+slot.count;i++){mass+=s.state[4*i];occupied+=Number(s.state[4*i]>1e-7);}return {mass,occupied};});}
  function removal(){const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,occ.removal,0);const a=new Float32Array(N*N*4);gl.readPixels(0,0,N,N,gl.RGBA,gl.FLOAT,a);gl.deleteFramebuffer(fb);return a;}
  occ.process({guide:entry,source,w:256,h:256,sites,dt:1/60});
  const captured=totals(occ.inspect()),removed=removal(),loss=Array(sites.length).fill(0),massScale=OCCUPANCY.massScale;
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){const i=x+N*y,j=4*i;const id=Math.min(sites.length-1,Math.floor(x/N*sites.length)),c=sites[id].piece.black?0:1;loss[id]+=sourceData[2*i+c]*removed[j+c]*massScale/(N*N);}
  const transaction=captured.map((a,i)=>({...a,removed:loss[i],relativeError:Math.abs(a.mass-loss[i])/Math.max(1e-9,loss[i])}));
  const zeros=new Float32Array(sourceData.length);gl.bindTexture(gl.TEXTURE_2D,source);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,N,N,gl.RG,gl.FLOAT,zeros);
  for(let i=0;i<120;i++)occ.process({guide:entry,source,w:256,h:256,sites,dt:1/60});
  const after=totals(occ.inspect()),stopped=after.map((a,i)=>({...a,relativeDrift:(a.mass-captured[i].mass)/Math.max(1e-9,captured[i].mass)}));
  const ledger=new Float32Array(80*sites.length).fill(1);occ.seed(1.14,{sites},ledger);
  gl.bindTexture(gl.TEXTURE_2D,source);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,N,N,gl.RG,gl.FLOAT,sourceData);
  occ.process({guide:entry,source,w:256,h:256,sites,dt:1/60});let exhaustedMax=0;for(const v of removal())exhaustedMax=Math.max(exhaustedMax,v);
  // R/G must be zero; alpha of the readback is implementation supplied one.
  const emptyRemoval=removal();exhaustedMax=0;for(let i=0;i<emptyRemoval.length;i+=4)exhaustedMax=Math.max(exhaustedMax,emptyRemoval[i],emptyRemoval[i+1]);
  const error=gl.getError(),bytes=occ.bytes;occ.dispose();board.dispose();return {transaction,stoppedSupply:stopped,exhaustedMax,bytes,glError:error};
 });
 console.log(JSON.stringify(result,null,2));
 if(result.error||result.glError||result.transaction?.some(x=>x.mass<=0||x.relativeError>.01)||result.stoppedSupply?.some(x=>Math.abs(x.relativeDrift)>.01)||result.exhaustedMax>.001)process.exitCode=1;
}finally{await browser.close();}
process.exit(process.exitCode??0);
