// GPU solver only. ink-fluid.js owns the clock, packets and piece choreography.
// A shallow three-dimensional carrier: a staggered XYZ water velocity across
// the depth layers, pressure-projected as one volume; pigment layers at the
// optical resolution; material attributes on the velocity grid. The carrier
// lives in the underwater camera's screen space (ink-tank.js CARRIER_CAMERA).
import { INK_SIM_PROGRAMS,INK_SIM_ARRAYS,MAX_SOURCES,MAX_VORTICES,MAX_PACKETS } from './glsl/ink-sim.js';
import { MAX_BODIES,BODY_TEXELS } from './ink-bodies.js';
export { MAX_SOURCES,MAX_BODIES,MAX_VORTICES,MAX_PACKETS };
export const CARRIER=Object.freeze({
  // depthCell: a slab is this many horizontal velocity cells thick, so the
  // projection couples neighbouring layers as one volume rather than planes.
  // Desktop: eight layers in the same .30 screen-height slab, so a fat head
  // is resolved through the tank's depth.
  // collect: the pieces' collection guide; the seeds' pull (ink-bodies.js) is
  // resolved per slab at half its resolution (its reaches are a tenth of a screen or more).
  desktop:Object.freeze({pigment:448,velocity:96,collect:128,layers:8,pressure:16,depthCell:2.25}),
  mobile:Object.freeze({pigment:256,velocity:64,collect:96,layers:4,pressure:12,depthCell:3}),
});
export const MAX_LAYERS=8;
const fitLong=(w,h,n)=>{const a=Math.max(.1,Math.min(10,w/h));return a>=1?[n,Math.max(16,Math.round(n/a))]:[Math.max(16,Math.round(n*a)),n];};
// A near-square screen keeps the long edge's resolution only up to the area a
// 16:10 screen has (so eight layers stay inside the storage budget).
const fitArea=(w,h,n)=>{const [x,y]=fitLong(w,h,n),k=Math.min(1,Math.sqrt(n*n*.625/(x*y)));return k<1?[Math.max(16,Math.round(x*k)),Math.max(16,Math.round(y*k))]:[x,y];};
export function layeredFluidSize(w,h,mobile=false){
  const c=CARRIER[mobile?'mobile':'desktop'];
  const [nx,ny]=fitArea(w,h,c.velocity),[dx,dy]=fitArea(w,h,c.pigment),[gx,gy]=fitLong(w,h,c.collect);
  return {nx,ny,dx,dy,ax:nx,ay:ny,gx,gy,layers:c.layers,depthCell:c.depthCell};
}
// The seeds' pull grid: half the collection grid.
export const pullCells=s=>Math.max(16,s.gx>>1)*Math.max(16,s.gy>>1);
// Simulation-owned working storage only: the existing scene targets, the
// shared optical cache and the occupied piece volumes have their own budgets.
export function layeredFluidBytes(s){
  const cells=s.nx*s.ny*s.layers,pigment=s.dx*s.dy,collect=s.gx*s.gy;
  return cells*(3*8+8+8+8+8+2*4+4+2*8+2*8)+pigment*(12*s.layers+4)+collect*(32+8+4)+pullCells(s)*s.layers*16+
    Math.ceil(s.dx/16)*Math.ceil(s.dy/16)*16+Math.ceil(s.nx/16)*Math.ceil(s.ny/16)*8+6*16+8+BODY_TEXELS*MAX_BODIES*16;
}
// The carrier's slab thickness in screen heights.
export const slabDepth=s=>(s.depthCell??CARRIER.desktop.depthCell)*s.layers/s.ny;
export function createInkSim(gl,mobile,programs){
  let broken=!gl.getExtension('EXT_color_buffer_float'),grid=null,seeded=false,frames=0;
  const empty=new Float32Array(4);
  const sourceData=new Float32Array(4*MAX_SOURCES),modeData=new Float32Array(24),modeDepth=new Float32Array(6);
  const vortexData=new Float32Array(4*MAX_VORTICES);
  const packetData=new Float32Array(4*MAX_PACKETS),shapeData=new Float32Array(4*MAX_PACKETS),levelData=new Float32Array(MAX_PACKETS),ageData=new Float32Array(MAX_PACKETS);
  let drifting=false,lastGuide=null,lastGuideKey=null;
  const swap=a=>{const t=a[0];a[0]=a[1];a[1]=t;};
  const config=CARRIER[mobile?'mobile':'desktop'];
  function target(w,h,format,filter=gl.NEAREST){
    const texture=gl.createTexture(),fb=gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D,texture);gl.texStorage2D(gl.TEXTURE_2D,1,format,w,h);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)broken=true;
    return {w,h,texture,fb};
  }
  // A layered target keeps one framebuffer per group of four layers, so a
  // pass never re-attaches its outputs.
  function arrayTarget(w,h,layers,format,filter=gl.LINEAR){
    const texture=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY,texture);gl.texStorage3D(gl.TEXTURE_2D_ARRAY,1,format,w,h,layers);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,filter);gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MAG_FILTER,filter);
    for(const edge of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D_ARRAY,edge,gl.CLAMP_TO_EDGE);
    const groups=[];
    for(let base=0;base<layers;base+=4){
      const fb=gl.createFramebuffer(),buffers=[];gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
      for(let k=0;k<4;k++){if(base+k<layers){gl.framebufferTextureLayer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+k,texture,0,base+k);buffers.push(gl.COLOR_ATTACHMENT0+k);}else buffers.push(gl.NONE);}
      gl.drawBuffers(buffers);
      if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)broken=true;
      groups.push({base,fb});
    }
    return {w,h,layers,texture,groups,array:true};
  }
  function dispose(){
    if(!grid)return;
    for(const t of grid.targets){gl.deleteTexture(t.texture);if(t.fb)gl.deleteFramebuffer(t.fb);for(const g of t.groups??[])gl.deleteFramebuffer(g.fb);}
    for(const t of Object.values(grid.dummy))gl.deleteTexture(t);
    grid=null;seeded=false;
  }
  function resize(w,h){
    if(broken)return false;const size=layeredFluidSize(w,h,mobile);
    if(grid&&grid.nx===size.nx&&grid.ny===size.ny&&grid.dx===size.dx&&grid.dy===size.dy)return true;
    dispose();const {nx,ny,dx,dy,gx,gy,layers}=size,targets=[];
    const T=(w,h,f,filter)=>{const t=target(w,h,f,filter);targets.push(t);return t;};
    const A=(w,h,f,filter)=>{const t=arrayTarget(w,h,layers,f,filter);targets.push(t);return t;};
    const dummy={flat:gl.createTexture(),array:gl.createTexture()};
    gl.bindTexture(gl.TEXTURE_2D,dummy.flat);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,1,1);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY,dummy.array);gl.texStorage3D(gl.TEXTURE_2D_ARRAY,1,gl.RGBA8,1,1,1);
    grid={...size,targets,dummy,
      // velocity grid
      vel:[A(nx,ny,gl.RGBA16F),A(nx,ny,gl.RGBA16F)],velF:A(nx,ny,gl.RGBA16F),
      center:A(nx,ny,gl.RGBA16F,gl.NEAREST),curl:A(nx,ny,gl.RGBA16F,gl.NEAREST),force:A(nx,ny,gl.RGBA16F,gl.NEAREST),
      density:A(nx,ny,gl.RGBA16F,gl.NEAREST),pressure:[A(nx,ny,gl.R32F,gl.NEAREST),A(nx,ny,gl.R32F,gl.NEAREST)],divergence:A(nx,ny,gl.R32F,gl.NEAREST),
      attr:[A(nx,ny,gl.RGBA16F),A(nx,ny,gl.RGBA16F)],attr2:[A(nx,ny,gl.RGBA16F),A(nx,ny,gl.RGBA16F)],
      // pigment
      pigment:[A(dx,dy,gl.RG16F),A(dx,dy,gl.RG16F)],pigmentF:A(dx,dy,gl.RG16F),dye:T(dx,dy,gl.RG16F,gl.LINEAR),
      // the pieces' collection guide and drift (their supply until stage S7's capture)
      nearest:[T(gx,gy,gl.RGBA32F),T(gx,gy,gl.RGBA32F)],drift:T(gx,gy,gl.RGBA16F,gl.LINEAR),continuity:T(gx,gy,gl.RG16F,gl.LINEAR),
      // the seeds' pull, per slab: in-slab drift (black xy, ivory zw) and across slabs with divergence
      driftH:A(Math.max(16,gx>>1),Math.max(16,gy>>1),gl.RGBA16F,gl.LINEAR),driftV:A(Math.max(16,gx>>1),Math.max(16,gy>>1),gl.RGBA16F,gl.LINEAR),bodies:T(BODY_TEXELS,MAX_BODIES,gl.RGBA32F),
      massTile:T(Math.ceil(dx/16),Math.ceil(dy/16),gl.RGBA32F),mass:[T(1,1,gl.RGBA32F),T(1,1,gl.RGBA32F),T(1,1,gl.RGBA32F)],massLedger:[T(1,1,gl.RGBA32F),T(1,1,gl.RGBA32F)],
      energy:T(Math.ceil(nx/16),Math.ceil(ny/16),gl.RG32F),thermo:T(1,1,gl.R32F),black:T(1,1,gl.RGBA8),deposited:T(1,1,gl.RG16F),
    };
    reset();gl.bindFramebuffer(gl.FRAMEBUFFER,null);return !broken;
  }
  function usable(){
    // Undefined means compilation is still in flight. A failed program is null
    // and selects the already warmed baked scene for this context permanently.
    if(INK_SIM_PROGRAMS.some(({name})=>programs[name]===null))broken=true;
    return !broken;
  }
  function ready(){return usable()&&INK_SIM_PROGRAMS.every(({name})=>programs[name]);}
  function clearTarget(t){
    if(t.array){for(const g of t.groups){gl.bindFramebuffer(gl.FRAMEBUFFER,g.fb);for(let k=0;k<4&&g.base+k<t.layers;k++)gl.clearBufferfv(gl.COLOR,k,empty);}}
    else{gl.bindFramebuffer(gl.FRAMEBUFFER,t.fb);gl.clearBufferfv(gl.COLOR,0,empty);}
  }
  function reset(){
    if(!grid)return;
    gl.disable(gl.SCISSOR_TEST);for(const t of grid.targets)clearTarget(t);
    seeded=false;frames=0;drifting=false;lastGuide=lastGuideKey=null;gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  }
  // Every active sampler is bound: unset ones get a dummy of their own type on
  // their own unit, so no two sampler types ever share a texture unit.
  const samplerCache=new WeakMap();
  function samplers(p){
    let list=samplerCache.get(p);if(list)return list;list=[];
    for(let i=0;i<gl.getProgramParameter(p.p,gl.ACTIVE_UNIFORMS);i++){
      const info=gl.getActiveUniform(p.p,i);
      if(info.type===gl.SAMPLER_2D||info.type===gl.SAMPLER_2D_ARRAY)list.push({name:info.name,array:info.type===gl.SAMPLER_2D_ARRAY});
    }
    samplerCache.set(p,list);return list;
  }
  let boundUnits=0;
  function bindAll(p,textures){
    let unit=0;
    for(const {name,array} of samplers(p)){
      const t=textures[name]??(array?grid.dummy.array:grid.dummy.flat);
      gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(array?gl.TEXTURE_2D_ARRAY:gl.TEXTURE_2D,t);gl.uniform1i(p.U[name],unit++);
    }
    boundUnits=unit;
  }
  function unbind(){for(let i=0;i<boundUnits;i++){gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,null);gl.bindTexture(gl.TEXTURE_2D_ARRAY,null);}gl.activeTexture(gl.TEXTURE0);}
  const tex=v=>v&&v.texture!==undefined?v.texture:v;
  function run(name,out,textures={},uniforms){
    const p=programs['inkSim'+name];if(!p||!out)return false;
    gl.useProgram(p.p);
    const map={};for(const [k,v] of Object.entries(textures))map[k]=tex(v);
    bindAll(p,map);
    gl.uniform2f(p.U.uCells,out.w,out.h);
    if(p.U.uLayerCount)gl.uniform1i(p.U.uLayerCount,grid.layers);
    if(p.U.uDepthCell)gl.uniform1f(p.U.uDepthCell,config.depthCell);
    uniforms?.(p.U);
    gl.viewport(0,0,out.w,out.h);
    if(out.array){for(const g of out.groups){gl.bindFramebuffer(gl.FRAMEBUFFER,g.fb);gl.uniform1i(p.U.uLayerBase,g.base);gl.drawArrays(gl.TRIANGLES,0,3);}}
    else{gl.bindFramebuffer(gl.FRAMEBUFFER,out.fb);gl.drawArrays(gl.TRIANGLES,0,3);}
    unbind();return true;
  }
  function column(){if(grid)run('LayerColumn',grid.dye,{uLayers:grid.pigment[0]});}
  function measureMass(out,accepted=null,fraction=false){
    const g=grid;
    run('LayerMass',g.massTile,{uLayers:g.pigment[0],uAccepted:accepted??g.black},u=>{gl.uniform1i(u.uTransaction,Number(!!accepted));gl.uniform1i(u.uRemovalFraction,Number(fraction));});
    run('LayerMassSum',out,{uSource:g.massTile});
  }
  // mode 0: solvent decay; 1: initialize; 2: subtract an accepted transaction; 3: add released packets.
  function commitMass(mode,dt=0,drive={}){
    const g=grid;
    run('LayerMassLedger',g.massLedger[1],{uPrevious:g.massLedger[0],uMeasured:g.mass[0],uBefore:g.mass[2]},u=>{
      gl.uniform1i(u.uMode,mode);gl.uniform1f(u.uDt,dt);gl.uniform1f(u.uDissipation,drive.dissipation??0);gl.uniform1f(u.uClear,drive.clear??0);
    });swap(g.massLedger);
  }
  function balanceMass(){
    const g=grid;
    measureMass(g.mass[1]);run('LayerBalance',g.pigment[1],{uLayers:g.pigment[0],uMeasured:g.mass[1],uExpected:g.massLedger[0]});swap(g.pigment);
  }
  function quiet(){gl.disable(gl.BLEND);gl.disable(gl.SCISSOR_TEST);gl.disable(gl.DEPTH_TEST);}
  function applyRemoval(texture,{fraction=false}={}){
    if(!seeded||!texture)return false;quiet();
    measureMass(grid.mass[0],texture,fraction);commitMass(2);
    run('LayerRemove',grid.pigment[1],{uLayers:grid.pigment[0],uColumn:grid.dye,uAccepted:texture},u=>gl.uniform1i(u.uRemovalFraction,Number(fraction)));swap(grid.pigment);
    balanceMass();column();gl.bindFramebuffer(gl.FRAMEBUFFER,null);return true;
  }
  // An empty carrier (or test layers) with attributes for this progress.
  function seed(initial={}){
    if(!grid||!ready())return false;quiet();reset();
    if(initial.layers)run('LayerCopy',grid.pigment[0],{uSeedLayers:initial.layers});
    const P=initial.progress??0;
    run('AttributeSeed',grid.attr[0],{},u=>gl.uniform1f(u.uProgress,P));
    run('Attribute2Seed',grid.attr2[0]);
    measureMass(grid.mass[0]);commitMass(1);column();
    seeded=true;gl.bindFramebuffer(gl.FRAMEBUFFER,null);return true;
  }
  // Release finite packets: pigment, the material they bring, and the ledger.
  function splat(packets,{aspect=1,stage=0}={}){
    if(!seeded||!ready()||!packets?.length)return false;quiet();
    const g=grid,slab=slabDepth(g);
    measureMass(g.mass[2]);
    for(let start=0;start<packets.length;start+=MAX_PACKETS){
      const batch=packets.slice(start,start+MAX_PACKETS);
      packetData.fill(0);shapeData.fill(0);levelData.fill(0);ageData.fill(0);
      batch.forEach((p,i)=>{packetData.set([p.x,p.y,p.radius,p.layer],4*i);shapeData.set([p.black,p.ivory,p.top,p.seed],4*i);levelData[i]=p.level;ageData[i]=p.age??0;});
      const set=u=>{gl.uniform4fv(u.uPacket,packetData);gl.uniform4fv(u.uPacketShape,shapeData);gl.uniform1fv(u.uPacketLevel,levelData);gl.uniform1fv(u.uPacketAge,ageData);
        gl.uniform1i(u.uPacketCount,batch.length);gl.uniform1f(u.uAspect,aspect);gl.uniform1f(u.uSlab,slab);gl.uniform1f(u.uFreshStage,stage);};
      run('AttributeSplat',g.attr[1],{uAttr:g.attr[0],uLayers:g.pigment[0]},set);swap(g.attr);
      run('Attribute2Splat',g.attr2[1],{uAttr2:g.attr2[0],uLayers:g.pigment[0]},set);swap(g.attr2);
      run('LayerSplat',g.pigment[1],{uLayers:g.pigment[0]},set);swap(g.pigment);
    }
    measureMass(g.mass[0]);commitMass(3);column();
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);return true;
  }
  function step(dt,drive={}){
    if(!seeded||!ready()||!(dt>0))return false;
    const g=grid;dt=Math.min(1/30,dt);quiet();
    const P=drive.progress??0,slab=slabDepth(g),count=Math.min(MAX_BODIES,drive.bodyCount??0);
    // The 32 seeds (ink-bodies.js): this step's records, one body a row.
    if(count&&drive.bodies){gl.bindTexture(gl.TEXTURE_2D,g.bodies.texture);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,BODY_TEXELS,count,gl.RGBA,gl.FLOAT,drive.bodies,0);gl.bindTexture(gl.TEXTURE_2D,null);}
    const bodies=u=>{gl.uniform1i(u.uBodyCount,count);gl.uniform1f(u.uSlab,slab);gl.uniform1f(u.uBodyAxial,drive.bodyAxial??.3);gl.uniform1f(u.uBodyCap,drive.bodyCap??6);
      gl.uniform1f(u.uDriftCap,drive.driftCap??.3);gl.uniform1f(u.uBodyRelax,drive.bodyRelax??4);gl.uniform1f(u.uBodyViscosity,drive.bodyViscosity??0);};
    // The pieces' supply (until stage S7): a contour flood of the collection
    // guide, then each colour's drift into its piece.
    if(drive.guide && (drive.guide!==lastGuide || drive.guideKey===undefined || drive.guideKey!==lastGuideKey)){
      run('GuideSeed',g.nearest[0],{uGuide:drive.guide});
      for(let jump=2**Math.ceil(Math.log2(Math.max(g.gx,g.gy)))/2;jump>=1;jump/=2){
        run('GuideJump',g.nearest[1],{uNearest:g.nearest[0]},u=>gl.uniform1i(u.uJump,jump));swap(g.nearest);
      }
      lastGuide=drive.guide;lastGuideKey=drive.guideKey;
    }
    const gather=Math.max(0,Math.min(1,(P-.87)/.20));
    run('Collect',g.drift,{uNearest:g.nearest[0],uGuide:drive.guide??g.black},u=>{
      gl.uniform1i(u.uHasGuide,Number(!!drive.guide));gl.uniform1f(u.uGatherUrgency,gather*gather*(3-2*gather));
    });
    run('Continuity',g.continuity,{uDrift:g.drift});
    // Water: heavy pigment and body forces, then advection and projection.
    // The seeds' pull and the density peaks it is limited by change slowly: both
    // are renewed every other step (one more pass after the last seed clears it).
    const renew=count>0&&frames%2===0;
    run('VelDensity',g.density,{uLayers:g.pigment[0]},u=>gl.uniform1i(u.uPeaks,Number(renew)));
    if(renew||!count&&drifting){
      run('BodyDrift',g.driftH,{uBodies:g.bodies,uDensity:g.density},bodies);
      run('BodyDriftV',g.driftV,{uBodies:g.bodies,uDensity:g.density,uDriftH:g.driftH},bodies);drifting=count>0;
    }
    run('VelCenter',g.center,{uVel:g.vel[0]});
    if(frames%6===0){
      run('Energy',g.energy,{uCenter:g.center,uDensity:g.density,uAttr:g.attr[0],uForce:g.force},u=>gl.uniform1i(u.uFinal,0));
      run('Energy',g.thermo,{uTiles:g.energy},u=>gl.uniform1i(u.uFinal,1));
    }
    run('VelCurl',g.curl,{uCenter:g.center});
    run('VelForce',g.force,{uCenter:g.center,uCurl:g.curl,uDensity:g.density,uAttr:g.attr[0],uAttr2:g.attr2[0],uThermo:g.thermo,uBodies:g.bodies},u=>{
      gl.uniform1f(u.uDt,dt);gl.uniform1f(u.uConfinement,drive.confinement??.8);gl.uniform1f(u.uEnergyTarget,drive.energyTarget??.0025);
      gl.uniform1f(u.uBuoyancy,drive.buoyancy??.42);gl.uniform1f(u.uDrag,drive.drag??.10);
      gl.uniform1f(u.uDragLate,drive.dragLate??.32);gl.uniform1f(u.uImpulseRate,drive.impulseRate??8);
      gl.uniform4fv(u.uVortices,drive.vortices??vortexData);gl.uniform1i(u.uVortexCount,Math.min(MAX_VORTICES,drive.vortexCount??0));
      gl.uniform4fv(u.uSources,drive.sources??sourceData);gl.uniform4fv(u.uSourceMotion,drive.sourceMotion??sourceData);gl.uniform1i(u.uSourceCount,Math.min(MAX_SOURCES,drive.sourceCount??0));
      gl.uniform4fv(u.uModes,drive.modes??modeData);gl.uniform1fv(u.uModeDepth,drive.modeDepth??modeDepth);bodies(u);
    });
    run('VelApply',g.vel[1],{uVel:g.vel[0],uForce:g.force,uAttr:g.attr[0],uDensity:g.density,uThermo:g.thermo,uBodies:g.bodies},u=>{gl.uniform1f(u.uDt,dt);gl.uniform1f(u.uEnergyTarget,drive.energyTarget??.0025);bodies(u);});swap(g.vel);
    run('VelAdvect',g.velF,{uVel:g.vel[0]},u=>gl.uniform1f(u.uDt,dt));
    run('VelCorrect',g.vel[1],{uVel:g.vel[0],uVelF:g.velF},u=>gl.uniform1f(u.uDt,dt));swap(g.vel);
    run('VelDivergence',g.divergence,{uVel:g.vel[0]});
    const sweeps=drive.pressureIterations??config.pressure;
    for(let i=0;i<sweeps;i++){
      run('VelPressure',g.pressure[1],{uPressure:g.pressure[0],uDivergence:g.divergence},u=>gl.uniform1f(u.uWarm,i===0?.92:1));swap(g.pressure);
    }
    run('VelProject',g.vel[1],{uVel:g.vel[0],uPressure:g.pressure[0]});swap(g.vel);
    // Pigment and its material ride the projected water.
    measureMass(g.mass[0]);commitMass(0,dt,drive);
    const flow={uVel:g.vel[0],uDriftH:g.driftH,uDriftV:g.driftV,uDrift:g.drift,uContinuity:g.continuity};
    const set=u=>{gl.uniform1f(u.uDt,dt);gl.uniform1f(u.uProgress,P);gl.uniform1f(u.uDissipation,drive.dissipation??0);gl.uniform1f(u.uClear,drive.clear??0);
      gl.uniform1f(u.uBodyCap,drive.bodyCap??6);gl.uniform1f(u.uBodyMatte,drive.bodyMatte??0);gl.uniform1f(u.uBodyLevel,drive.bodyLevel??0);};
    // Attributes first, weighted by the pigment they belong to (this step's start).
    run('AttributeAdvect',g.attr[1],{...flow,uAttr:g.attr[0],uDensity:g.density,uForce:g.force},set);swap(g.attr);
    run('Attribute2Advect',g.attr2[1],{...flow,uAttr2:g.attr2[0],uDensity:g.density,uForce:g.force},set);swap(g.attr2);
    run('LayerAdvect',g.pigmentF,{...flow,uLayers:g.pigment[0]},set);
    run('LayerCorrect',g.pigment[1],{...flow,uLayers:g.pigment[0],uForwardLayers:g.pigmentF},set);swap(g.pigment);
    balanceMass();column();frames++;
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);return true;
  }
  // These reads are deliberately opt-in and used only by the numerical checks.
  function inspect(detailed=false){
    if(!grid)return null;const g=grid;
    const read2=(t,components=4)=>{gl.bindFramebuffer(gl.FRAMEBUFFER,t.fb);const data=new Float32Array(t.w*t.h*4);gl.readPixels(0,0,t.w,t.h,gl.RGBA,gl.FLOAT,data);return data;};
    const readArray=t=>{
      const data=new Float32Array(t.w*t.h*t.layers*4),fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
      for(let z=0;z<t.layers;z++){gl.framebufferTextureLayer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,t.texture,0,z);gl.readBuffer(gl.COLOR_ATTACHMENT0);gl.readPixels(0,0,t.w,t.h,gl.RGBA,gl.FLOAT,data.subarray(z*t.w*t.h*4,(z+1)*t.w*t.h*4));}
      gl.deleteFramebuffer(fb);return data;
    };
    const out={nx:g.nx,ny:g.ny,dx:g.dx,dy:g.dy,ax:g.nx,ay:g.ny,gx:g.gx,gy:g.gy,layerCount:g.layers,frames,dye:read2(g.dye)};
    if(detailed){out.velocity=readArray(g.vel[0]);out.layers=readArray(g.pigment[0]);out.attributes=readArray(g.attr[0]);out.attributes2=readArray(g.attr2[0]);out.ledger=read2(g.massLedger[0]);
      out.nearest=read2(g.nearest[0]);out.drift=readArray(g.driftH);out.driftV=readArray(g.driftV);out.collect=read2(g.drift);out.force=readArray(g.force);out.massBefore=read2(g.mass[1]);}
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);return out;
  }
  // Test hook: overwrite the water velocity (RGBA per cell, layer-major).
  function setVelocity(data){
    if(!grid)return;gl.bindTexture(gl.TEXTURE_2D_ARRAY,grid.vel[0].texture);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,0,grid.nx,grid.ny,grid.layers,gl.RGBA,gl.FLOAT,data);gl.bindTexture(gl.TEXTURE_2D_ARRAY,null);
  }
  // Test hook: overwrite the material attributes (relabel material coordinates).
  function setAttributes(data){
    if(!grid)return;gl.bindTexture(gl.TEXTURE_2D_ARRAY,grid.attr[0].texture);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,0,grid.nx,grid.ny,grid.layers,gl.RGBA,gl.FLOAT,data);gl.bindTexture(gl.TEXTURE_2D_ARRAY,null);
  }
  return {resize,seed,splat,step,ready,reset,dispose,inspect,setVelocity,setAttributes,applyRemoval,acceptTransfer:(texture,fraction=true)=>applyRemoval(texture,{fraction}),
    get usable(){return usable();},get texture(){return grid?.dye.texture??null;},get velocity(){return grid?.vel[0].texture??null;},
    get layers(){return grid?.pigment[0].texture??null;},get attributes(){return grid?.attr[0].texture??null;},get attributes2(){return grid?.attr2[0].texture??null;},
    get layerCount(){return config.layers;},
    get deposited(){return grid?.deposited.texture??null;},
    get size(){return grid?{nx:grid.nx,ny:grid.ny,dx:grid.dx,dy:grid.dy,ax:grid.nx,ay:grid.ny,gx:grid.gx,gy:grid.gy,layers:grid.layers,depthCell:grid.depthCell,slab:slabDepth(grid)}:null;},
    get bytes(){return grid?layeredFluidBytes(grid):0;},
  };
}
