// The underwater ink is transported pigment, not a distortion of a baked picture.
// Scroll releases each drop's finite packet as it lands; a fixed-step clock keeps
// the water alive. Positions are carrier UVs (ink-tank.js CARRIER_CAMERA), Y up;
// lengths are screen heights.
import { createInkSim,slabDepth } from './ink-sim.js';
import { DROPS,PRECIPITATION,smooth,seeded,carrierPoint,carrierDepth } from './ink-tank.js';
import { INK_CLOCK,playSeconds } from './ink-clock.js';
import { HOLD } from '../lerp.js';

export const INK_FLUID=Object.freeze({
  window:Object.freeze([.127,1.196]),
  phase:Object.freeze([.655,.82]),
  // Physics steps on the film's own seconds (ink-clock.js tau): fixed steps,
  // at most two a frame; the remainder is drawn by a backtrace (uResidual).
  step:1/60,maxSteps:2,jump:.06,reverse:.012,
  // A small reverse is continuous; one that brings landed drops back into
  // the air (or goes far) rebuilds the water from the drops.
  reverseHit:.03,reverseFar:.06,
  reverseKeys:Object.freeze([.99,.92,.84,.755,.665]),
  // An impact's jet lasts this long (the water's seconds): it drives the head
  // down, then feeds the stem behind it.
  impulse:1.4,
  sources:48,sinks:32,modes:6,
  // A seek rebuilds the plumes from their packets, then lets the water run on.
  rebuild:Object.freeze({desktop:14,mobile:8}),
});
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const TAU=2*Math.PI;
export const fluidMix=P=>P>=INK_FLUID.window[0]&&P<INK_FLUID.window[1]?1:0;
export const liquidFraction=P=>smooth(...INK_FLUID.phase,P);
// The material stage a dense core has reached at this progress and age in
// seconds (glsl/ink-sim.js stageTarget): smoke by age, liquid by the story.
export const stageAt=(P,age=0)=>smooth(8,18,age)+smooth(.71,.83,P);
export const reverseCheckpoint=(previous,P)=>previous!==null && P<previous && INK_FLUID.reverseKeys.some(key=>previous>=key&&P<key);

// One drop's packet: a compact, heavy ball released just under the free
// surface, with the narrow column it left from the surface. It is fat for its
// piece (Rh, the head the plume will open into, follows the piece's height) and
// heavy, so it falls a long way as a coherent mushroom: the water rolls its cap
// open and its jet builds the stem, while its own growing load of water slows
// it and widens the cap. The bath is stratified: the family's ink is neutral at
// the height where its piece will form (site), where it settles and spreads.
// Age (progress since the hit) gives a rebuilt packet as the water had it by
// then: lowered towards its level, wider and, with the same ink, thinner.
export const PLUME=Object.freeze({
  head:Object.freeze([.13,.20]), // Rh, screen heights: .8 × the piece's height, clamped (8–12 velocity cells)
  ball:.6,                       // the released ball's radius, × Rh
  core:.35,                      // the jet's radius, × Rh: it drives the core, so the rim lags and rolls
  peak:2.0,                      // the first drop's peak concentration
  refill:.15,                    // a refill's ink relative to its family's first drop
  impulse:Object.freeze([.26,.18]), // the jet: sh/s, + × plunge
  carry:.8,                      // seconds: the jet travels down with the head (it slows over this)
  descent:3.5,                   // a rebuilt head's approach to its level (seconds)
  spread:4,                      // and its widening (seconds)
});
// On a narrower frame (a phone's is .46 screen heights wide) heads shrink with
// the square root of its width against 16:10, so the frame keeps clear water.
// plume: PLUME, or a variant of it (the drive's options.plume, for probes).
export function plumeHead(site,aspect=1.6,plume=PLUME){
  const size=site?.size??.15;
  return clamp(.8*size,...plume.head)*Math.sqrt(Math.min(1,aspect/1.6));
}
export function dropPacket(drop,aspect,layers,age=0,site=null,seconds=null,plume=PLUME){
  const parent=DROPS[drop.parent]??drop;
  const z=clamp(drop.z,.02,.98),x=clamp(drop.x,.02,.98);
  const surface=carrierPoint(x,0,z,aspect)[1];
  // Released just under the surface, a little deeper for a heavy plunge.
  const release=Math.max((surface-.97)/.99,0)+.02+.05*drop.plunge;
  const level=clamp(site?carrierDepth(site.y,z)+.04*(drop.plunge-.26):.17+.70*parent.plunge+.10*(drop.plunge-.26),.2,.95);
  const t=seconds??30*Math.max(0,age);
  const settle=1-Math.exp(-t/plume.descent);
  const depth=release+(level-release)*settle;
  const [cx,cy]=carrierPoint(x,depth,z,aspect);
  const first=drop.parent===drop.id,Rh=plumeHead(site,aspect,plume);
  const radius0=plume.ball*Rh*(first?1:Math.cbrt(plume.refill));
  const radius=radius0*(1+1.6*(1-Math.exp(-t/plume.spread)));
  // A head is three-dimensional: as it spreads its concentration falls with the
  // cube of its radius, so a rebuilt (aged) packet carries the ink a live one did.
  const peak=plume.peak*(.85+.15*smooth(.008,.028,drop.radius))*(radius0/radius)**3;
  return {x:clamp(cx,.01,.99),y:clamp(cy,.01,.99),radius,head:Rh,layer:z*layers-.5,
    black:drop.white?0:peak,ivory:drop.white?peak:0,top:Math.min(.997,surface)-.04,
    seed:(drop.seed/TAU+.618*drop.id)%1,level,z,
    age:Math.min(60,t),
    impulse:(plume.impulse[0]+plume.impulse[1]*drop.plunge)*Math.exp(-t/.3)};
}

// Pure controller, also used by the numerical/behaviour tests. The only evolving
// inputs are a seeded random walk and elapsed seconds (the film's: ink-clock.js
// tau). The tank is quiet: broad slow modes keep the water alive, every drop
// brings its own momentum, and nothing else stirs it, so the plumes stay hefty.
// options.only: a set of drop ids to release (the plume probe's isolated plumes);
// options.plume: PLUME fields to vary, options.frame: the water's constants to
// vary, options.modes: a scale on the broad modes (the tank probe's variants).
export function createInkDrive(seed=19711,layers=8,options={}){
  const random=seeded(seed),plume=options.plume?{...PLUME,...options.plume}:PLUME,modeScale=options.modes??1;
  const normal=()=>Math.sqrt(-2*Math.log(Math.max(1e-12,random())))*Math.cos(TAU*random());
  const sources=new Float32Array(4*INK_FLUID.sources),sourceMotion=new Float32Array(sources.length);
  const sinks=new Float32Array(4*INK_FLUID.sinks),sinkMotion=new Float32Array(sinks.length);
  const modes=new Float32Array(4*INK_FLUID.modes),modeDepth=new Float32Array(INK_FLUID.modes);
  const vortices=new Float32Array(16);
  const released=new Uint8Array(PRECIPITATION.length),impulses=[];
  const frame={sources,sourceMotion,sourceCount:0,sinks,sinkMotion,sinkCount:0,modes,modeDepth,vortices,vortexCount:0,clear:0,
    confinement:.8,buoyancy:.42,drag:.10,dragLate:1.2,impulseRate:8,energyTarget:.0025,packets:[],figures:null,guide:null,guideKey:0};
  const energy=options.frame?.energyTarget??null;
  if(options.frame)Object.assign(frame,options.frame);
  let elapsed=0,packetCount=0;
  // Only the broad modes: the short ones tore the heads into haze.
  for(let i=0;i<INK_FLUID.modes;i++){
    const k=TAU/[.26,.38,.57,.82,1.12,1.48][i],angle=TAU*random();
    modes.set([k*Math.cos(angle),k*Math.sin(angle),TAU*random(),i<2?0:modeScale*.3*(.020+.014*random())],4*i);
    modeDepth[i]=k*(.35+.5*random())*(random()<.5?-1:1);
  }
  function release(drop,aspect,age=0,sites=null,seconds=null){
    released[drop.id]=1;packetCount++;
    const packet=dropPacket(drop,aspect,layers,age,sites?.[drop.parent],seconds,plume);
    if(packet.impulse>.01)impulses.push({x:packet.x,y:packet.y+.05*packet.radius,z:packet.z,radius:plume.core*packet.head,vy:-packet.impulse,birth:elapsed});
    return packet;
  }
  // A seek: every drop that has already landed, as its packet would be by now.
  // seconds(drop): the water's seconds since its hit (ink-clock.js), if known.
  function rebuild(P,aspect,sites=null,seconds=null){
    released.fill(0);impulses.length=0;
    return PRECIPITATION.filter(d=>d.hit<=P&&P>=INK_FLUID.window[0]&&(!options.only||options.only.has(d.id)))
      .map(d=>release(d,aspect,P-d.hit,sites,seconds?.(d)??null));
  }
  function step(P,dt,w,h,sites=[],poses=[]){
    dt=clamp(dt,0,.05);elapsed+=dt;
    sources.fill(0);sourceMotion.fill(0);sinks.fill(0);sinkMotion.fill(0);
    frame.sourceCount=frame.sinkCount=0;
    const aspect=w/h,narrow=Math.min(1,aspect);
    // Each drop lands once: its packet is finite, and holding the scroll
    // afterwards moves that pigment without adding any.
    frame.packets=[];
    if(P>=INK_FLUID.window[0])for(const drop of PRECIPITATION)if(!released[drop.id]&&drop.hit<=P&&(!options.only||options.only.has(drop.id)))frame.packets.push(release(drop,aspect,0,sites));
    // Each drop's jet: it drives the head down and, once the head has left,
    // keeps feeding the column behind it (the stem). Momentum only.
    for(let i=impulses.length-1;i>=0;i--)if(elapsed-impulses[i].birth>=INK_FLUID.impulse)impulses.splice(i,1);
    for(const k of impulses){
      if(frame.sourceCount>=INK_FLUID.sources)break;
      const u=(elapsed-k.birth)/INK_FLUID.impulse,weight=(1-u)*(1-u);
      // It travels with the head (never pulling at the surface, which would
      // draw the stem into hairs).
      const age=elapsed-k.birth,fall=-k.vy*plume.carry*(1-Math.exp(-age/plume.carry));
      const n=frame.sourceCount++;
      sources.set([k.x,Math.max(.01,k.y-fall),k.radius,weight],4*n);sourceMotion.set([0,k.vy,0,k.z],4*n);
    }
    // From each family's own formStart its pigment spirals into its actual
    // projected solid. The convergent part is an explicit out-of-plane flow in
    // the solver, separate from the divergence-free water velocity.
    for(let i=0;i<sites.length&&frame.sinkCount<INK_FLUID.sinks;i++){
      const site=sites[i],pose=poses[i];if(!pose)continue;
      const onset=smooth(site.formStart,Math.min(site.formPeak,site.formStart+.033),P);
      const leave=pose.need===undefined?1-smooth(site.depart+.012,site.land+.012,P):1;
      const strength=onset*leave*(pose.need??1);
      if(strength<.0001)continue;
      const n=frame.sinkCount++,x=pose.x/w,y=pose.y/h;
      const height=pose.tall*pose.pixels/h;
      const localReach=(.90+.64*smooth(site.formPeak,site.depart,P))*Math.max(.055*narrow,height);
      const reach=localReach+(.55-localReach)*smooth(.98,1.16,P);
      sinks.set([x,y,reach,(.85+1.70*smooth(site.formStart,site.birth+.045,P))*strength],4*n);
      const unwind=1-.78*smooth(site.formPeak,site.birth+.035,P);
      sinkMotion.set([(.14+.045*(i%3))*(i%2?-1:1)*strength*unwind,Number(site.piece.black),Number(!site.piece.black),0],4*n);
    }
    for(let i=2;i<INK_FLUID.modes;i++){
      modes[4*i+2]+=(.14+.028*i)*Math.sqrt(dt)*normal();
      const amp=.3*(.020+.006*Math.sin(i*1.7))*.55;
      modes[4*i+3]+=(amp-modes[4*i+3])*.5*dt+.001*Math.sqrt(dt)*normal();
      modes[4*i+3]=clamp(modes[4*i+3],.0035,.0135);
      if(modeScale!==1)modes[4*i+3]=modeScale*amp;
    }
    frame.energyTarget=energy??(P<.70?.0025:.004);
    frame.progress=P;frame.elapsed=elapsed;frame.dissipation=0;
    // A late solvent loss finishes only the faint residue, after individual
    // volumes have accepted their material.
    const collected=sites.length>0&&poses.length>=sites.length&&poses.every(p=>p.need===0);
    frame.clear=collected?8*smooth(1.09,INK_FLUID.window[1],P):0;
    return frame;
  }
  return {step,rebuild,get elapsed(){return elapsed;},get packetCount(){return packetCount;},get released(){return released;}};
}

export function createInkFluid(gl,coarse,programs){
  let sim=null,mobile=null,width=0,height=0,drive=null;
  let seededOnce=false,lastP=null,lastTime=null,age=0,accumulator=0,shown=0,steps=0,packets=0,peak=null,stepped=0,frameRate=1/60;
  const active=P=>P>INK_FLUID.window[0]&&P<INK_FLUID.window[1];
  function prepare(w,h){
    const phone=coarse||w<700;
    if(phone!==mobile){sim?.dispose();sim=createInkSim(gl,phone,programs);mobile=phone;seededOnce=false;}
    if(w!==width||h!==height){sim.resize(w,h);width=w;height=h;seededOnce=false;}
    return sim.ready();
  }
  function needsSeed(P,time,w=width,h=height){
    if(!active(P))return false;
    return !seededOnce||w!==width||h!==height||lastP===null||
      P-lastP>INK_FLUID.jump||reversedPast(P)||
      reverseCheckpoint(lastP,P)||
      time<(lastTime??time)||time-(lastTime??time)>2;
  }
  // How far back from the furthest progress since the water was built.
  function reversedPast(P){
    if(peak===null||P>=peak)return false;
    if(peak-P>INK_FLUID.reverseFar)return true;
    return peak-P>INK_FLUID.reverseHit&&PRECIPITATION.some(d=>d.hit>P+INK_FLUID.reverseHit&&d.hit<=peak);
  }
  function advance(P,dt,w,h,meta,poses,extra,velocity){
    const state=drive.step(P,dt,w,h,meta?.sites,poses);
    if(state.packets.length){sim.splat(state.packets,{aspect:w/h});packets+=state.packets.length;}
    Object.assign(state,extra);sim.step(dt,state);steps++;age+=dt;
  }
  function update({P,time,w,h,meta,poses,figuresTexture,guideTexture,guideVersion=0,scrollVelocity=0,warming=false,frameDt=1/60}){
    const restart=needsSeed(P,time,w,h);
    if(!prepare(w,h)||!active(P)){
      if(!active(P)){seededOnce=false;shown=age=accumulator=0;drive=null;}
      lastP=P;lastTime=time;return 0;
    }
    const extra={figures:figuresTexture,guide:guideTexture,guideKey:`${P}:${guideVersion}`};
    if(restart||!seededOnce){
      sim.seed({progress:P});drive=createInkDrive(19711,sim.layerCount);seededOnce=true;age=accumulator=0;steps=0;packets=0;peak=P;
      // Rebuild every landed drop as its packet would be by now, then let the
      // water carry them for a few steps before this frame is shown.
      // Each landed drop's age is the water's seconds since its hit at the pace the page plays.
      const pin=mobile?HOLD.pinTouch:HOLD.pin;
      const rebuilt=drive.rebuild(P,w/h,meta?.sites,d=>INK_CLOCK.water*playSeconds(d.hit,P,pin));
      if(rebuilt.length){
        sim.splat(rebuilt,{aspect:w/h,stage:smooth(.71,.83,P)});packets+=rebuilt.length;
        const n=INK_FLUID.rebuild[mobile?'mobile':'desktop'];
        for(let i=0;i<n;i++)advance(P,1/30,w,h,meta,poses,extra,0);
      }
      lastP=P;lastTime=time;
    }
    const dt=warming?INK_FLUID.step:clamp(time-(lastTime??time),0,.05);
    // A second step in one frame only on a slow display (30 Hz): at 60 Hz the
    // budget holds one step, so a fast scroll's film rate is capped at 1×.
    // (Judged on the sustained frame interval, so one slow frame cannot
    // cascade into another.)
    frameRate+=(clamp(frameDt,1/240,.1)-frameRate)*Math.min(1,frameDt/1.5);
    const most=frameRate>1/40?INK_FLUID.maxSteps:1;
    // (A partial step carries over: the film's seconds are not lost.)
    accumulator=Math.min(accumulator+dt,INK_FLUID.step*(most+1));
    const count=Math.min(most,Math.floor((accumulator+1e-8)/INK_FLUID.step));
    for(let i=0;i<count;i++)advance(P,INK_FLUID.step,w,h,meta,poses,extra,scrollVelocity);
    accumulator=Math.max(0,accumulator-count*INK_FLUID.step);
    stepped=count;peak=Math.max(peak??P,P);
    shown=warming?0:fluidMix(P);
    lastP=P;lastTime=time;
    return shown;
  }
  function reset(){
    sim?.reset();seededOnce=false;lastP=lastTime=null;shown=age=accumulator=0;drive=null;steps=0;packets=0;peak=null;stepped=0;
  }
  // Opt-in diagnostics only: never read the carrier during a production frame.
  function measure(){
    const data=sim?.inspect();if(!data)return null;
    const mass=[0,0],centroid=[[0,0],[0,0]],{dye,dx:nx,dy:ny}=data;
    for(let i=0;i<dye.length;i+=4)for(let c=0;c<2;c++){
      const a=dye[i+c],index=i/4;mass[c]+=a;centroid[c][0]+=a*((index%nx)+.5)/nx;centroid[c][1]+=a*(Math.floor(index/nx)+.5)/ny;
    }
    // Composition: the share of clear water (column below .03, under ~3 % cover)
    // and the column concentration percentiles of the inked remainder.
    const column=[];for(let i=0;i<dye.length;i+=4)column.push(dye[i]+dye[i+1]);
    const inked=column.filter(x=>x>=.03).sort((a,b)=>a-b),at=q=>inked.length?+inked[Math.min(inked.length-1,Math.floor(q*inked.length))].toFixed(3):0;
    return {freePigment:mass.map(x=>x/(nx*ny)),centroid:centroid.map((xy,c)=>xy.map(x=>x/Math.max(1e-12,mass[c]))),
      clearWater:+(1-inked.length/column.length).toFixed(3),column:{p25:at(.25),p50:at(.5),p75:at(.75),p90:at(.9),p99:at(.99)}};
  }
  return {prepare,update,needsSeed,reset,measure,ready:()=>!!sim?.ready(),
    get texture(){return sim?.texture??null;},get mix(){return shown;},
    // Physical seconds since the last step (drawn by a backtrace), and whether this frame stepped.
    get residual(){return accumulator;},get stepSeconds(){return INK_FLUID.step;},get stepped(){return stepped;},get velocity(){return sim?.velocity??null;},
    get layers(){return sim?.layers??null;},get attributes(){return sim?.attributes??null;},
    get layerCount(){return sim?.layerCount??(coarse||width>0&&width<700?4:8);},
    get slab(){return sim?.size?slabDepth(sim.size):.3;},
    applyRemoval:(texture,options={fraction:true})=>sim?.applyRemoval(texture,options)??false,
    acceptTransfer:(texture,fraction=true)=>sim?.acceptTransfer(texture,fraction)??false,
    get deposited(){return sim?.deposited??null;},
    get usable(){return sim?.usable??true;},get bytes(){return sim?.bytes??0;},
    get stats(){return {steps,mix:shown,age,packets,size:sim?.size,bytes:sim?.bytes??0};},
    dispose(){sim?.dispose();sim=null;seededOnce=false;}
  };
}
