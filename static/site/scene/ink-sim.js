// GPU solver only. ink-fluid.js owns the clock, jets and piece choreography.
// Velocity is staggered on right/top cell faces, in cells/second. Its matching
// divergence and pressure gradient give a consistent discrete projection.
import { INK_SIM_PROGRAMS,MAX_SOURCES,MAX_SINKS,MAX_VORTICES } from './glsl/ink-sim.js';
export { MAX_SOURCES,MAX_SINKS,MAX_VORTICES };
export const FLUID_GRID=Object.freeze({desktop:{dye:1024,velocity:256},mobile:{dye:512,velocity:128}});
export function fluidSize(w,h,mobile=false){
 const a=Math.max(.1,Math.min(10,w/h)),n=FLUID_GRID[mobile?'mobile':'desktop'];
 const fit=long=>a>=1?[long,Math.max(16,Math.round(long/a))]:[Math.max(16,Math.round(long*a)),long];
 const [nx,ny]=fit(n.velocity),[dx,dy]=fit(n.dye);return {nx,ny,dx,dy,px:Math.ceil(dx/2),py:Math.ceil(dy/2)};
}
// Simulation-owned working storage only; existing scene color/depth targets
// retain their separate renderer budget. No old 2D dye/deposit pair coexists.
export function layeredFluidSize(w,h,mobile=false){
 const aspect=Math.max(.1,Math.min(10,w/h));
 const fit=n=>aspect>=1?[n,Math.max(16,Math.round(n/aspect))]:[Math.max(16,Math.round(n*aspect)),n];
 const [nx,ny]=fit(mobile?128:192),[dx,dy]=fit(mobile?256:512),[ax,ay]=fit(mobile?64:128);
 return {nx,ny,dx,dy,ax,ay,layers:mobile?4:6};
}
export function layeredFluidBytes(s){
 return s.nx*s.ny*80+s.dx*s.dy*(12*s.layers+4)+s.ax*s.ay*s.layers*16+Math.ceil(s.nx/16)*Math.ceil(s.ny/16)*8+Math.ceil(s.dx/16)*Math.ceil(s.dy/16)*16+80;
}
export function createInkSim(gl,mobile,programs,options={}){
 const layered=!!options.layered;
 let broken=!gl.getExtension('EXT_color_buffer_float'),grid=null,seeded=false,frames=0;
 const dye32=!!gl.getExtension('OES_texture_float_linear');
 const empty=new Float32Array(4);
 const sourceData=new Float32Array(4*MAX_SOURCES),sinkData=new Float32Array(4*MAX_SINKS),modeData=new Float32Array(24);
 const vortexData=new Float32Array(4*MAX_VORTICES);
 let lastGuide=null,lastGuideKey=null;
 const swap=a=>{const t=a[0];a[0]=a[1];a[1]=t;};
 function target(w,h,format,filter=gl.NEAREST){
  const texture=gl.createTexture(),fb=gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D,texture);gl.texStorage2D(gl.TEXTURE_2D,1,format,w,h);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)broken=true;
  return {w,h,texture,fb};
 }
 function arrayTarget(w,h,layers,format){
  const texture=gl.createTexture(),fb=gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D_ARRAY,texture);gl.texStorage3D(gl.TEXTURE_2D_ARRAY,1,format,w,h,layers);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  for(const edge of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D_ARRAY,edge,gl.CLAMP_TO_EDGE);
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTextureLayer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,texture,0,0);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)broken=true;
  return {w,h,layers,texture,fb};
 }
 function dispose(){
  if(!grid)return;
  for(const t of grid.targets){gl.deleteTexture(t.texture);gl.deleteFramebuffer(t.fb);}
  gl.deleteFramebuffer(grid.forces.fb);grid=null;seeded=false;
 }
 function resize(w,h){
  if(broken)return false;const size=layered?layeredFluidSize(w,h,mobile):fluidSize(w,h,mobile);
  if(grid&&grid.nx===size.nx&&grid.ny===size.ny)return true;
  dispose();const {nx,ny,dx,dy,px,py}=size,targets=[];
  const T=(w,h,f,filter)=>{const t=target(w,h,f,filter);targets.push(t);return t;};
  const pair=(w,h,f,filter)=>[T(w,h,f,filter),T(w,h,f,filter)];
  grid={...size,targets,
   velocity:pair(nx,ny,gl.RG16F,gl.LINEAR),velocityF:T(nx,ny,gl.RG16F,gl.LINEAR),curl:T(nx,ny,gl.RG16F),
   pressure:pair(nx,ny,gl.R32F),divergence:T(nx,ny,gl.R32F),continuity:T(nx,ny,gl.RG16F,gl.LINEAR),rates:T(nx,ny,gl.RGBA16F,gl.LINEAR),drift:T(nx,ny,gl.RGBA16F,gl.LINEAR),
   nearest:pair(nx,ny,gl.RGBA32F),
   dye:layered?[T(dx,dy,gl.RG16F,gl.LINEAR)]:pair(dx,dy,dye32?gl.RG32F:gl.RG16F,gl.LINEAR),dyeF:layered?null:T(dx,dy,dye32?gl.RG32F:gl.RG16F,gl.LINEAR),
   deposited:layered?[T(1,1,gl.RG16F),T(1,1,gl.RG16F)]:pair(px,py,gl.RG16F,gl.LINEAR),
   energy:T(Math.ceil(nx/16),Math.ceil(ny/16),gl.RG32F),thermo:T(1,1,gl.R32F),
   black:T(1,1,gl.RGBA8),
  };
  if(layered){
   const A=(w,h,f)=>{const t=arrayTarget(w,h,size.layers,f);targets.push(t);return t;};
   grid.layers=[A(dx,dy,gl.RG16F),A(dx,dy,gl.RG16F)];grid.layersF=A(dx,dy,gl.RG16F);
   grid.attributes=[A(size.ax,size.ay,gl.RGBA16F),A(size.ax,size.ay,gl.RGBA16F)];
   grid.massTile=T(Math.ceil(dx/16),Math.ceil(dy/16),gl.RGBA32F);
   grid.mass=[T(1,1,gl.RGBA32F),T(1,1,gl.RGBA32F)];grid.massLedger=[T(1,1,gl.RGBA32F),T(1,1,gl.RGBA32F)];
  }
  const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
  for(const [i,t]of [grid.velocity[1],grid.rates,grid.drift].entries())gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+i,gl.TEXTURE_2D,t.texture,0);
  gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1,gl.COLOR_ATTACHMENT2]);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)broken=true;
  grid.forces={w:nx,h:ny,fb};reset();gl.bindFramebuffer(gl.FRAMEBUFFER,null);return !broken;
 }
 function usable(){
  // Undefined means compilation is still in flight. A failed program is null
  // and selects the already warmed baked scene for this context permanently.
  if(INK_SIM_PROGRAMS.some(({name})=>programs[name]===null))broken=true;
  return !broken;
 }
 function ready(){return usable()&&INK_SIM_PROGRAMS.every(({name})=>programs[name]);}
 function reset({preserveLayers=false}={}){
  if(!grid)return;
  gl.disable(gl.SCISSOR_TEST);for(const t of grid.targets){if(preserveLayers&&t===grid.layers?.[0])continue;gl.bindFramebuffer(gl.FRAMEBUFFER,t.fb);
   if(t.layers){for(let k=0;k<4;k++)gl.framebufferTextureLayer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+k,null,0,0);gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
    for(let z=0;z<t.layers;z++){gl.framebufferTextureLayer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,t.texture,0,z);gl.clearBufferfv(gl.COLOR,0,empty);}
   }else gl.clearBufferfv(gl.COLOR,0,empty);}
  seeded=false;frames=0;lastGuide=lastGuideKey=null;gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 }
 function pass(name,out,textures,uniforms){
  const p=programs['inkSim'+name];if(!p)return false;
  gl.bindFramebuffer(gl.FRAMEBUFFER,out.fb);gl.viewport(0,0,out.w,out.h);gl.useProgram(p.p);
  gl.uniform2f(p.U.uCells,out.w,out.h);
  let unit=0;
  for(const [key,texture]of Object.entries(textures)){
   gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(key==='uLayers'||key==='uSourceLayers'?gl.TEXTURE_2D_ARRAY:gl.TEXTURE_2D,texture);gl.uniform1i(p.U[key],unit++);
  }
  uniforms?.(p.U);gl.drawArrays(gl.TRIANGLES,0,3);
  for(let i=0;i<unit;i++){gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,null);gl.bindTexture(gl.TEXTURE_2D_ARRAY,null);}gl.activeTexture(gl.TEXTURE0);return true;
 }
 function arrayPass(name,out,textures={},uniforms){
  const p=programs['inkSim'+name];if(!p||!out)return false;
  gl.bindFramebuffer(gl.FRAMEBUFFER,out.fb);gl.viewport(0,0,out.w,out.h);gl.useProgram(p.p);
  gl.uniform2f(p.U.uCells,out.w,out.h);gl.uniform1i(p.U.uLayerCount,grid.layers[0].layers);
  let unit=0;
  for(const [key,value] of Object.entries(textures)){
   const array=key==='uLayers'||key==='uForwardLayers'||key==='uAttributes'||key==='uSeedLayers'||key==='uSourceLayers';
   gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(array?gl.TEXTURE_2D_ARRAY:gl.TEXTURE_2D,value);gl.uniform1i(p.U[key],unit++);
  }
  uniforms?.(p.U);
  for(let base=0;base<out.layers;base+=4){
   const buffers=[];
   for(let k=0;k<4;k++){
    const enabled=base+k<out.layers;
    gl.framebufferTextureLayer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+k,enabled?out.texture:null,0,enabled?base+k:0);
    buffers.push(enabled?gl.COLOR_ATTACHMENT0+k:gl.NONE);
   }
   gl.drawBuffers(buffers);gl.uniform1i(p.U.uLayerBase,base);gl.drawArrays(gl.TRIANGLES,0,3);
  }
  for(let i=0;i<unit;i++){gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,null);gl.bindTexture(gl.TEXTURE_2D_ARRAY,null);}gl.activeTexture(gl.TEXTURE0);
  return true;
 }
 function column(){
  if(!layered||!grid)return;
  const p=programs.inkSimLayerColumn,t=grid.dye[0];if(!p)return;
  gl.bindFramebuffer(gl.FRAMEBUFFER,t.fb);gl.viewport(0,0,t.w,t.h);gl.useProgram(p.p);
  gl.uniform2f(p.U.uCells,t.w,t.h);gl.uniform1i(p.U.uLayerCount,grid.layers[0].layers);
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D_ARRAY,grid.layers[0].texture);gl.uniform1i(p.U.uLayers,0);gl.drawArrays(gl.TRIANGLES,0,3);gl.bindTexture(gl.TEXTURE_2D_ARRAY,null);
 }
 function measureMass(out,drive={},transaction=false){
  const g=grid;
  pass('LayerMass',g.massTile,{uLayers:g.layers[0].texture,uSourceLayers:drive.sourceLayers??g.layersF.texture,uRates:g.rates.texture,uAccepted:drive.accepted??g.black.texture},u=>{
   gl.uniform1i(u.uLayerCount,g.layers[0].layers);gl.uniform1i(u.uHasSourceLayers,Number(!!drive.sourceLayers));gl.uniform1i(u.uTransaction,Number(transaction));gl.uniform1i(u.uRemovalFraction,Number(drive.fraction));
   gl.uniform1f(u.uSourceScale,drive.sourceScale??1);
  });
  pass('LayerMassSum',out,{uSource:g.massTile.texture});
 }
 function commitMass(dt,drive={},transaction=false,initialize=false){
  const g=grid;
  pass('LayerMassLedger',g.massLedger[1],{uPrevious:g.massLedger[0].texture,uMeasured:g.mass[0].texture},u=>{
   gl.uniform1i(u.uTransaction,Number(transaction));gl.uniform1i(u.uInitialize,Number(initialize));gl.uniform1f(u.uDt,dt);gl.uniform1f(u.uDissipation,drive.dissipation??.006);gl.uniform1f(u.uClear,drive.clear??0);
  });swap(g.massLedger);
 }
 function balanceMass(){
  const g=grid;
  measureMass(g.mass[1]);arrayPass('LayerBalance',g.layers[1],{uLayers:g.layers[0].texture,uMeasured:g.mass[1].texture,uExpected:g.massLedger[0].texture});swap(g.layers);
 }
 function applyRemoval(texture,{fraction=false}={}){
  if(!layered||!seeded||!texture)return false;
  gl.disable(gl.BLEND);gl.disable(gl.SCISSOR_TEST);gl.disable(gl.DEPTH_TEST);
  measureMass(grid.mass[0],{accepted:texture,fraction},true);commitMass(0,{},true);
  arrayPass('LayerRemove',grid.layers[1],{uLayers:grid.layers[0].texture,uColumn:grid.dye[0].texture,uAccepted:texture},u=>gl.uniform1i(u.uRemovalFraction,Number(fraction)));swap(grid.layers);balanceMass();column();gl.bindFramebuffer(gl.FRAMEBUFFER,null);return true;
 }
 function seed(texture,initial={}){
  if(!grid||!ready())return false;gl.disable(gl.BLEND);gl.disable(gl.SCISSOR_TEST);gl.disable(gl.DEPTH_TEST);
  reset({preserveLayers:!!initial.inPlace});
  if(layered){
   if(!initial.inPlace)arrayPass('LayerSeed',grid.layers[0],{uSource:texture,uSeedLayers:initial.layers??grid.layersF.texture},u=>gl.uniform1i(u.uHasSeedLayers,Number(!!initial.layers)));
   arrayPass('AttributeSeed',grid.attributes[0],{},u=>gl.uniform1f(u.uProgress,initial.progress??0));
   measureMass(grid.mass[0]);commitMass(0,{},false,true);column();
  }else for(const t of grid.dye)pass('Copy',t,{uSource:texture});
  seeded=true;gl.bindFramebuffer(gl.FRAMEBUFFER,null);return true;
 }
 function step(dt,drive={}){
  if(!seeded||!ready()||!(dt>0))return false;
  const g=grid;dt=Math.min(1/30,dt);
  gl.disable(gl.BLEND);gl.disable(gl.SCISSOR_TEST);gl.disable(gl.DEPTH_TEST);
  if(drive.guide && (drive.guide!==lastGuide || drive.guideKey===undefined || drive.guideKey!==lastGuideKey)){
   pass('GuideSeed',g.nearest[0],{uGuide:drive.guide});
   for(let jump=2**Math.ceil(Math.log2(Math.max(g.nx,g.ny)))/2;jump>=1;jump/=2){
    pass('GuideJump',g.nearest[1],{uNearest:g.nearest[0].texture},u=>gl.uniform1i(u.uJump,jump));swap(g.nearest);
   }
   lastGuide=drive.guide;lastGuideKey=drive.guideKey;
  }
  pass('Curl',g.curl,{uVelocity:g.velocity[0].texture});
  // The force framebuffer's velocity attachment follows the ping-pong pair.
  gl.bindFramebuffer(gl.FRAMEBUFFER,g.forces.fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,g.velocity[1].texture,0);
  pass('Forces',g.forces,{uVelocity:g.velocity[0].texture,uCurl:g.curl.texture,uThermo:g.thermo.texture,uDyeTexture:g.dye[0].texture,uNearest:g.nearest[0].texture,uGuide:drive.guide??g.black.texture},u=>{
   gl.uniform1f(u.uMaterialPhase,layered?Math.max(0,Math.min(1,((drive.progress??0)-.655)/.165)):0);
   const gather=Math.max(0,Math.min(1,((drive.progress??0)-.87)/.20));gl.uniform1f(u.uGatherUrgency,gather*gather*(3-2*gather));
   gl.uniform1f(u.uDt,dt);gl.uniform1f(u.uStir,drive.stir??0);gl.uniform1f(u.uConfinement,drive.confinement??4);
   gl.uniform1i(u.uHasGuide,Number(!!drive.guide));
   gl.uniform4fv(u.uVortices,drive.vortices??vortexData);gl.uniform1i(u.uVortexCount,Math.min(MAX_VORTICES,drive.vortexCount??0));
   gl.uniform4fv(u.uSources,drive.sources??sourceData);gl.uniform4fv(u.uSourceMotion,drive.sourceMotion??sourceData);gl.uniform1i(u.uSourceCount,Math.min(MAX_SOURCES,drive.sourceCount??0));
   gl.uniform4fv(u.uSinks,drive.sinks??sinkData);gl.uniform4fv(u.uSinkMotion,drive.sinkMotion??sinkData);gl.uniform1i(u.uSinkCount,Math.min(MAX_SINKS,drive.sinkCount??0));
   gl.uniform4fv(u.uModes,drive.modes??modeData);
  });swap(g.velocity);
  function advect(pair,fwd,isDye){
   const inputs={uVelocity:g.velocity[0].texture,uSource:pair[0].texture,uDrift:g.drift.texture};
   const set=u=>{gl.uniform1f(u.uDt,dt);gl.uniform1f(u.uDye,isDye?1:0);};
   pass('Advect',fwd,inputs,set);
   const corrected={...inputs,uForward:fwd.texture,uRates:g.rates.texture,uFigures:drive.figures??g.black.texture,uContinuity:g.continuity.texture,uDeposited:g.deposited[0].texture,uGuide:drive.guide??g.black.texture};
   const correction=(u,record)=>{
    set(u);gl.uniform1f(u.uClear,drive.clear??0);gl.uniform1f(u.uAbsorb,drive.absorb??1);gl.uniform1f(u.uDissipation,drive.dissipation??.006);
    gl.uniform1i(u.uHasGuide,Number(!!drive.guide));
    gl.uniform1i(u.uRecordDeposit,Number(record));
   };
   if(isDye&&drive.guide){
    pass('Correct',g.deposited[1],corrected,u=>correction(u,true));swap(g.deposited);
   }
   pass('Correct',pair[1],corrected,u=>correction(u,false));swap(pair);
  }
  advect(g.velocity,g.velocityF,false);
  pass('Divergence',g.divergence,{uVelocity:g.velocity[0].texture});
  const sweeps=drive.pressureIterations??(mobile?24:32);
  for(let i=0;i<sweeps;i++){
   pass('Pressure',g.pressure[1],{uPressure:g.pressure[0].texture,uDivergence:g.divergence.texture},u=>gl.uniform1f(u.uWarm,i===0?.92:1));swap(g.pressure);
  }
  pass('Project',g.velocity[1],{uVelocity:g.velocity[0].texture,uPressure:g.pressure[0].texture});swap(g.velocity);
  pass('Continuity',g.continuity,{uVelocity:g.velocity[0].texture,uDrift:g.drift.texture});
  if(layered){
   measureMass(g.mass[0],drive);commitMass(dt,drive);
   const textures={uLayers:g.layers[0].texture,uVelocity:g.velocity[0].texture,uDrift:g.drift.texture};
   const parameters=u=>{gl.uniform1f(u.uDt,dt);gl.uniform1f(u.uProgress,drive.progress??0);gl.uniform1f(u.uElapsed,drive.elapsed??frames/60);gl.uniform1f(u.uDepthShear,drive.depthShear??1);};
   arrayPass('LayerAdvect',g.layersF,textures,parameters);
   arrayPass('LayerCorrect',g.layers[1],{...textures,uForwardLayers:g.layersF.texture,uRates:g.rates.texture,uContinuity:g.continuity.texture,uSourceLayers:drive.sourceLayers??g.layersF.texture},u=>{
    parameters(u);gl.uniform1i(u.uHasSourceLayers,Number(!!drive.sourceLayers));gl.uniform1f(u.uSourceScale,drive.sourceScale??1);gl.uniform1f(u.uDissipation,drive.dissipation??.006);gl.uniform1f(u.uClear,drive.clear??0);
   });swap(g.layers);
   arrayPass('AttributeAdvect',g.attributes[1],{...textures,uLayers:g.layers[0].texture,uAttributes:g.attributes[0].texture},parameters);swap(g.attributes);
   const condense={uLayers:g.layers[0].texture,uAttributes:g.attributes[0].texture};
   arrayPass('AttributeCondense',g.attributes[1],condense,parameters);
   arrayPass('LayerCondense',g.layers[1],condense,parameters);swap(g.layers);swap(g.attributes);
   balanceMass();column();
  }else advect(g.dye,g.dyeF,true);
  if(++frames%6===0){
   pass('Energy',g.energy,{uVelocity:g.velocity[0].texture},u=>gl.uniform1i(u.uFinal,0));
   pass('Energy',g.thermo,{uVelocity:g.energy.texture},u=>gl.uniform1i(u.uFinal,1));
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);return true;
 }
 // These reads are deliberately opt-in and used only by the numerical check.
 function inspect(guide=false){
  if(!grid)return null;const g=grid;
  const read=(t,format,components)=>{
   gl.bindFramebuffer(gl.FRAMEBUFFER,t.fb);const data=new Float32Array(t.w*t.h*components);
   gl.readPixels(0,0,t.w,t.h,format,gl.FLOAT,data);return data;
  };
  // Float framebuffer readback is portable with RGBA, regardless of storage.
  const velocity=read(g.velocity[0],gl.RGBA,4),dye=read(g.dye[0],gl.RGBA,4);
  const nearest=guide?read(g.nearest[0],gl.RGBA,4):null,deposited=guide?read(g.deposited[0],gl.RGBA,4):null;
  let layerData=null,attributes=null;
  if(layered&&guide){
   const readArray=t=>{const data=new Float32Array(t.w*t.h*t.layers*4);gl.bindFramebuffer(gl.FRAMEBUFFER,t.fb);
    for(let k=1;k<4;k++)gl.framebufferTextureLayer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+k,null,0,0);gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
    for(let z=0;z<t.layers;z++){gl.framebufferTextureLayer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,t.texture,0,z);gl.readPixels(0,0,t.w,t.h,gl.RGBA,gl.FLOAT,data.subarray(z*t.w*t.h*4,(z+1)*t.w*t.h*4));}return data;
   };
   layerData=readArray(g.layers[0]);attributes=readArray(g.attributes[0]);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);return {...(layered?layeredFluidSize(g.nx,g.ny,mobile):fluidSize(g.nx,g.ny,mobile)),velocity,dye,frames,...(guide?{nearest,deposited}:null),...(layered?{layerCount:g.layers[0].layers,layers:layerData,attributes}:null)};
 }
 return {resize,seed,step,ready,reset,dispose,inspect,applyRemoval,acceptTransfer:(texture,fraction=true)=>applyRemoval(texture,{fraction}),
  get usable(){return usable();},get texture(){return grid?.dye[0].texture??null;},get velocity(){return grid?.velocity[0].texture??null;},
  get layers(){return grid?.layers?.[0].texture??null;},get attributes(){return grid?.attributes?.[0].texture??null;},get layerCount(){return layered?(mobile?4:6):0;},
  get deposited(){return grid?.deposited[0].texture??null;},
  get size(){return grid?{nx:grid.nx,ny:grid.ny,dx:grid.dx,dy:grid.dy,...(layered?{ax:grid.ax,ay:grid.ay,layers:grid.layers[0].layers}:null)}:null;},
  get bytes(){if(!grid)return 0;if(layered)return layeredFluidBytes({...grid,layers:grid.layers[0].layers});const {nx,ny,dx,dy,px,py}=grid;return nx*ny*80+dx*dy*(dye32?24:12)+px*py*8+Math.ceil(nx/16)*Math.ceil(ny/16)*8+8;},
 };
}
