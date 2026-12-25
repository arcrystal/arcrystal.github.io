import { PULSAR_JOB, drawField, fieldPose } from './pulsar-field.js';
import { HOME_VIEW, pulsarPose } from './pulsar-model.js';
// Private colour and depth for the rotating paper. The default framebuffer
// has no depth attachment. The original cube passes can draw directly onto
// it if any optional lighting program or attachment fails.
import { CONTACT, stormPlan, stormTurns, stormCurrents, stormRelease, stormFormation, IGNITION, WIND_END } from './vortex-plan.js';
import { BOW_VS, BOW_FS, BOW_STEPS, BOW_END, BOW_LAYERS, CANOPY_END } from './glsl/vortex-burst.js';
import { EJECTA_VS } from './glsl/vortex-release.js';
import { WATER_VS, WATER_FS } from './glsl/vortex-water.js';
import { smoothstep, transitP, vortexPlan, vortexPlanTexels } from '../lerp.js';
import { RESONANCE_VS, RESONANCE_FS, MARKS, SHELLS } from './glsl/resonance.js';
import { VERTEX } from './glsl/index.js';
import {
  STORM_CUBES, STORM_FINISH, STORM_WIND, WIND_FINISH, WIND_STEPS, BRAID_STEPS,
  STORM_WAKE, STORM_THREAD, WAKE_STEPS, WAKE_SPAN, IMPACT_VS, IMPACT_FS,
  STORM_LIGHT, STORM_RESOLVE, STORM_SPARKS, SPARK_FINISH, STORM_CREST, CREST_FINISH, CREST_STEPS,
  STORM_STEEL, STEEL_FINISH,
} from './glsl/vortex.js';

export const VORTEX_JOBS = [
  { name:'resonance', vs:RESONANCE_VS, fs:RESONANCE_FS },
  { name:'stormCubes', vs:STORM_CUBES, fs:STORM_FINISH },
  { name:'stormWind', vs:STORM_WIND, fs:WIND_FINISH },
  { name:'stormWake', vs:STORM_WAKE, fs:STORM_THREAD },
  { name:'stormCrest', vs:STORM_CREST, fs:CREST_FINISH },
  { name:'stormSteel', vs:STORM_STEEL, fs:STEEL_FINISH, optional:true },
  { name:'stormWater', vs:WATER_VS, fs:WATER_FS, optional:true },
  PULSAR_JOB,
  { name:'stormBow', vs:BOW_VS, fs:BOW_FS, optional:true },
  { name:'stormEjecta', vs:EJECTA_VS, fs:STEEL_FINISH, optional:true },
  { name:'stormSparks', vs:STORM_SPARKS, fs:SPARK_FINISH },
  { name:'stormIgnite', vs:IMPACT_VS, fs:IMPACT_FS },
  { name:'stormLight', vs:VERTEX, fs:STORM_LIGHT },
  { name:'stormResolve', vs:VERTEX, fs:STORM_RESOLVE },
];

export function createVortex(gl, programs, coarse) {
  const fullGrid=[124,96], mobileGrid=[96,64], lowGrid=[72,48];
  let lastUse=0, state={active:false}, surface, light, leaders, source, plan, lastWidth, lastHeight;
  let warmed=false, failed=false, soft=false;
  function bind(unit,t) {
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(gl.TEXTURE_2D,t);
  }
  function texture(w,h,data=null,format=gl.RG) {
    const t=gl.createTexture();
    bind(0,t);
    if(data) gl.texImage2D(gl.TEXTURE_2D,0,format===gl.RG?gl.RG32F:gl.RGBA32F,w,h,0,format,gl.FLOAT,data);
    else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    for(const name of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D,name,data?gl.NEAREST:gl.LINEAR);
    for(const name of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D,name,gl.CLAMP_TO_EDGE);
    bind(0,null);
    return t;
  }
  function layer(w,h,depth) {
    const t=texture(w,h),fb=gl.createFramebuffer(),d=depth?gl.createRenderbuffer():null;
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);
    if(d){
      gl.bindRenderbuffer(gl.RENDERBUFFER,d);
      gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,w,h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,d);
      gl.bindRenderbuffer(gl.RENDERBUFFER,null);
    }
    const target={t,fb,w,h,d};
    if(!t || !fb || (depth && !d) || gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE){
      free(target);
      throw Error('Incomplete vortex attachment');
    }
    return target;
  }
  function free(a) {
    if(!a)return;
    gl.deleteFramebuffer(a.fb);gl.deleteTexture(a.t);
    if(a.d)gl.deleteRenderbuffer(a.d);
  }
  function release(){
    free(surface);free(light);surface=light=null;
  }
  function dispose(){
    release();
    if(leaders)gl.deleteTexture(leaders);
    leaders=source=plan=null;
    state={active:false};
  }
  function available(){
    return !failed && VORTEX_JOBS.every(j=>j.optional || programs[j.name]);
  }
  function drawUnits(name,n,verts,pass,grid,f,s,arc,primitive=gl.TRIANGLES) {
    const {p,U}=programs[name];
    gl.useProgram(p);
    gl.uniform2f(U.uView,f.vpW,f.vpH);
    gl.uniform4f(U.uRegion,0,0,f.vpW,f.vpH);
    gl.uniform1f(U.uH,s.p);
    if(U.spin)fieldPose(gl,U,state.pose);
    if(U.uTime)gl.uniform1f(U.uTime,f.time);
    if(U.uTurn)gl.uniform1f(U.uTurn,state.angle);
    if(U.uTurnRate)gl.uniform1f(U.uTurnRate,state.turnRate);
    if(U.uStorm)gl.uniform4fv(U.uStorm,state.wave);
    if(U.uFormation)gl.uniform4fv(U.uFormation,state.formation);
    if(U.divisions)gl.uniform2fv(U.divisions,state.waterGrid);
    if(U.bowCentre)gl.uniform2fv(U.bowCentre,state.pose.centre);
    if(U.uRiver)gl.uniform4fv(U.uRiver,s.river ?? [0,0,f.vpW,2]);
    if(U.uNight)gl.uniform1f(U.uNight,f.night ?? 0);
    if(U.uArc)gl.uniform3f(U.uArc,arc.phase,arc.light,arc.heat);
    if(U.uPass)gl.uniform1i(U.uPass,pass);
    if(U.uClick)gl.uniform1f(U.uClick,0);
    if(U.uGrid)gl.uniform4fv(U.uGrid,grid);
    if(U.uTexA)gl.uniform1i(U.uTexA,0);
    if(U.uTexB)gl.uniform1i(U.uTexB,1);
    if(U.carriers)gl.uniform1i(U.carriers,2);
    if(U.uReach)gl.uniform1i(U.uReach,5);
    // A single instance exercises the same pipeline during startup.
    gl.drawArraysInstanced(primitive,0,verts,f.warm ? 1 : n);
  }
  function prepare(s,f,grid,flight,tex,reach) {
    if(!available())return false;
    const {vpW:w,vpH:h}=f, phone=coarse||w<700;
    const [cols,rows]=grid;
    lastUse=f.now;
    soft=f.scale<.9;
    try {
      const scale=Math.min(phone?2:1.65,Math.sqrt((phone?1280000:2400000)/(w*h)))*(soft?.82:1);
      const W=Math.max(1,Math.round(scale*w)),H=Math.max(1,Math.round(scale*h));
      if(!surface||surface.w!==W||surface.h!==H) {
        release();
        surface=layer(W,H,true);
        light=layer(Math.ceil(W/4),Math.ceil(H/4),false);
      }
      if(flight!==source||w!==lastWidth||h!==lastHeight){
        source=flight;lastWidth=w;lastHeight=h;
        plan=stormPlan(w,h,flight);
        if(leaders)gl.deleteTexture(leaders);
        leaders=texture(cols,rows,plan.data);
      }
      const P=transitP(s.p);
      const turns=stormTurns(P,phone);
      // Keep the original entry orientation and the slow drift at rest.
      const angle=turns*Math.PI*2-10+1.4*f.time;
      // Sample the actual device-dependent spin over the longest wake.
      const turnRate=(turns-stormTurns(P-WAKE_SPAN,phone))*Math.PI*2/WAKE_SPAN;
      const formation=stormFormation(P,(s.clip?.[1] ?? 0)/h,phone);
      const pose=pulsarPose(P,w,h,s.pulsar?.box,s.pulsar?.view ?? HOME_VIEW);
      const waterGrid=soft?lowGrid:phone?mobileGrid:fullGrid;
      state={active:true,pose,cols,rows,stars:plan.stars,P,turns,angle,turnRate,formation,waterGrid,wave:stormRelease(P,w,h)};
      gl.bindFramebuffer(gl.FRAMEBUFFER,surface.fb);
      gl.viewport(0,0,W,H);
      gl.disable(gl.SCISSOR_TEST);
      gl.clearColor(0,0,0,0);gl.clearDepth(1);gl.depthMask(true);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      bind(0,tex[0]);bind(1,tex[1]);bind(2,leaders);bind(5,reach);
      gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      const draw=(name,n,verts,pass=0,arc)=>drawUnits(name,n,verts,pass,grid,f,s,arc);
      const ribbon=(name,n,steps,pass=0,arc)=>drawUnits(name,n,2*(steps+1),pass,grid,f,s,arc,gl.TRIANGLE_STRIP);
      if(P>-.175&&P<.363&&programs.stormWater)
        ribbon('stormWater',2*waterGrid[1],waterGrid[0]);
      if(P<.81) {
        const dust=soft?6000:phone?12400:28600;
        draw('resonance',SHELLS*MARKS+dust,6);
      }
      if(P>0. && P<1.2)draw('stormIgnite',plan.stars.length,6);
      const aloft=P>-.105&&P<.407;
      if(aloft)draw('stormCubes',cols*rows,36);
      const wind=P<WIND_END;
      if(wind){
        const step=phone?44:38;
        const winds=Math.max(phone?300:540,Math.round(w/step)*Math.round(h/step));
        ribbon('stormWind',Math.min(1360,Math.ceil(winds*(soft?.57:phone?.94:.79))),WIND_STEPS);
      }
      if(aloft){
        ribbon('stormWake',soft?plan.primary:plan.wakes,WAKE_STEPS);
        gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
        draw('stormCubes',cols*rows,36,1);
      }
      // Test the outer helices and their sparks against the near faces.
      // Only the solid cubes write depth, so light can accumulate in layers.
      gl.depthMask(false);
      if(wind)ribbon('stormWind',soft?6:12,BRAID_STEPS,1);
      for(const arc of stormCurrents(P,angle)) {
        const energy=arc.kind===0?formation[2]*.47:.42*(1-smoothstep((P-.24)/.18));
        if(!energy)continue;
        arc.light*=energy;
        arc.heat*=energy;
        ribbon('stormCrest',soft?3:7,CREST_STEPS,arc.kind,arc);
        if(arc.heat>0 && programs.stormSteel){
          const grains=soft?49:phone?82:119;
          draw('stormSteel',4*grains,6,arc.kind,arc);
        }
      }
      if(wind)draw('stormSparks',soft?1800:phone?3600:8400,6);
      gl.depthMask(true);
      gl.disable(gl.DEPTH_TEST);

      if(P<.232&&programs.stormWater)draw('stormWater',2,6,1);
      if(P>CONTACT && P<BOW_END && programs.stormBow){
        ribbon('stormBow',soft?72:phone?108:153,BOW_STEPS);
        draw('stormBow',soft?1850:phone?3420:6200,6,1);
      }
      if(P>IGNITION.start&&P<IGNITION.end&&programs.stormEjecta)
        draw('stormEjecta',soft?1100:phone?2300:4900,6,3);
      if(P>.307&&P<CANOPY_END&&programs.stormBow)
        ribbon('stormBow',BOW_LAYERS,BOW_STEPS,2);
      if(P>.249&&P<1.19999&&(!f.warm||P>.8))drawField(gl,programs.magnetosphere,pose,w,h,soft||phone||f.warm,!f.night);
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER,light.fb);
      gl.viewport(0,0,light.w,light.h);
      bind(0,surface.t);
      const {p,U}=programs.stormLight;
      gl.useProgram(p);
      gl.uniform1i(U.layer,0);
      gl.uniform2f(U.pixels,light.w,light.h);
      gl.drawArrays(gl.TRIANGLES,0,3);
      return true;
    }catch(error){
      failed=true;
      console.warn('Science is using the basic paper vortex.',error);
      dispose();
      return false;
    }finally{
      gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);gl.depthMask(true);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
      gl.enable(gl.SCISSOR_TEST);
      bind(2,null);bind(1,tex[1]);bind(0,tex[0]);
    }
  }
  function composite(){
    const {p,U}=programs.stormResolve;
    gl.useProgram(p);
    bind(0,surface.t);bind(1,light.t);
    gl.uniform1i(U.layer,0);gl.uniform1i(U.light,1);
    gl.uniform2f(U.pixels,gl.drawingBufferWidth,gl.drawingBufferHeight);
    gl.uniform1f(U.quality,soft?0:1);
    gl.uniform1f(U.dock,state.pose.dock);
    gl.uniform1f(U.progress,state.P);
    gl.uniform1i(U.bowActive,!!programs.stormBow);
    const {centre,size,close}=state.pose;
    gl.uniform4f(U.coreView,centre[0]/lastWidth,1-centre[1]/lastHeight,
      lastWidth/(size*gl.drawingBufferWidth),smoothstep(close*1.5));
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.disable(gl.BLEND);
    bind(1,null);bind(0,null);
  }
  function warm(scratch){
    if(!scratch||warmed||surface||!available())return;
    warmed=true;
    const f={vpW:128,vpH:96,time:0,scale:1,now:performance.now(),warm:true};
    const flight=vortexPlan(8,6);
    const reach=texture(8,6,vortexPlanTexels(flight),gl.RGBA),paper=texture(2,2);
    try {
      for(const p of [.28,.5,.817]){
        if(!prepare({p},f,[8,6,16,16],flight,[paper,paper],reach))break;
        gl.bindFramebuffer(gl.FRAMEBUFFER,scratch.buffer);
        gl.viewport(0,0,1,1);
        gl.disable(gl.SCISSOR_TEST);
        composite();
      }
    } finally {
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
      gl.enable(gl.SCISSOR_TEST);
      gl.depthFunc(gl.LESS);
      bind(5,null);bind(1,null);bind(0,null);
      gl.deleteTexture(reach);gl.deleteTexture(paper);
      dispose();
    }
  }
  return {warm,prepare,composite,dispose,inspect:()=>state,
    sweep(now){if(surface&&now-lastUse>4000)dispose();}};
}
