// The underwater ink is transported pigment, not a distortion of a baked picture.
// Scroll releases each drop's finite packet as it lands; a fixed-step clock keeps
// the water alive. Positions are carrier UVs (ink-tank.js CARRIER_CAMERA), Y up;
// lengths are screen heights.
import { createInkSim,slabDepth } from './ink-sim.js';
import { DROPS,PRECIPITATION,smooth,seeded,carrierPoint,carrierDepth } from './ink-tank.js';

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
  jets:Object.freeze({gap:Object.freeze([.5,1.2]),life:Object.freeze([.28,.62]),max:6}),
  // An impact's downward momentum lasts this long (seconds of visible time).
  impulse:.45,
  sources:48,sinks:32,modes:6,
  // A seek rebuilds the plumes from their packets, then lets the water run on.
  rebuild:Object.freeze({desktop:14,mobile:8}),
});
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const TAU=2*Math.PI;
export const fluidMix=P=>P>=INK_FLUID.window[0]&&P<INK_FLUID.window[1]?1:0;
export const liquidFraction=P=>smooth(...INK_FLUID.phase,P);
// The material stage a dense core has reached at this progress (glsl/ink-sim.js stageTarget).
export const stageAt=P=>smooth(.58,.72,P)+smooth(.71,.83,P);
export const reverseCheckpoint=(previous,P)=>previous!==null && P<previous && INK_FLUID.reverseKeys.some(key=>previous>=key&&P<key);

// One drop's packet. Its head is released a little below the free surface, at
// the depth its fall carries it; a narrow stem trails back to the surface.
// The bath is stratified: the family's ink is neutral at the height where its
// piece will form (site), so a plume sinks to its own piece and spreads there.
// Age (in progress) spreads and lowers a rebuilt head towards its level.
export function dropPacket(drop,aspect,layers,age=0,site=null){
  const parent=DROPS[drop.parent]??drop;
  const z=clamp(drop.z,.02,.98),x=clamp(drop.x,.02,.98);
  const surface=carrierPoint(x,0,z,aspect)[1];
  // A heavy drop's own momentum carries it deeper before it opens into a head.
  const release=Math.max((surface-.97)/.99,0)+.035+.20*drop.plunge*drop.plunge;
  const level=clamp(site?carrierDepth(site.y,z)+.04*(drop.plunge-.26):.17+.70*parent.plunge+.10*(drop.plunge-.26),.2,.95);
  const settle=1-Math.exp(-Math.max(0,age)/.07);
  const depth=release+(level-release)*settle;
  const [cx,cy]=carrierPoint(x,depth,z,aspect);
  const radius0=clamp(2.0*drop.radius*Math.max(.75,aspect),.022,.085);
  const radius=radius0*(1+1.5*(1-Math.exp(-Math.max(0,age)/.09)));
  // The three refills of each pore are smaller and leaner than its first drop.
  // A head is three-dimensional: as it spreads its concentration falls with the
  // cube of its radius, so a rebuilt (aged) packet carries the ink a live one did.
  const peak=(1.5+1.6*smooth(.008,.028,drop.radius))*(radius0/radius)**3*(drop.parent===drop.id?1:.62);
  return {x:clamp(cx,.01,.99),y:clamp(cy,.01,.99),radius,layer:z*layers-.5,
    black:drop.white?0:peak,ivory:drop.white?peak:0,top:Math.min(.997,carrierPoint(x,0,z,aspect)[1]),
    seed:(drop.seed/TAU+.618*drop.id)%1,level,z,
    // Seconds since release, for a rebuilt packet (a progress unit is roughly 30 s of an even scroll).
    age:Math.min(60,30*Math.max(0,age)),
    impulse:(.34+.30*parent.plunge)*Math.exp(-Math.max(0,age)/.02)};
}

// Pure controller, also used by the numerical/behaviour tests. The only evolving
// inputs are a seeded random walk and elapsed seconds. No oscillator resets when
// the visitor stops scrolling, and no randomness is sampled by the renderer.
export function createInkDrive(seed=19711,layers=6){
  const random=seeded(seed);
  const normal=()=>Math.sqrt(-2*Math.log(Math.max(1e-12,random())))*Math.cos(TAU*random());
  const sources=new Float32Array(4*INK_FLUID.sources),sourceMotion=new Float32Array(sources.length);
  const sinks=new Float32Array(4*INK_FLUID.sinks),sinkMotion=new Float32Array(sinks.length);
  const modes=new Float32Array(4*INK_FLUID.modes),modeDepth=new Float32Array(INK_FLUID.modes);
  const vortices=new Float32Array(16);
  const released=new Uint8Array(PRECIPITATION.length),impulses=[],jets=[];
  const frame={sources,sourceMotion,sourceCount:0,sinks,sinkMotion,sinkCount:0,modes,modeDepth,vortices,vortexCount:4,stir:0,clear:0,
    confinement:2,buoyancy:.58,drag:.32,packets:[],figures:null,guide:null,guideKey:0};
  // Two broad dipoles are invisible moving stirrers. Their separated cores
  // stretch the plumes' skirts into folded sheets. The axes follow bounded
  // random walks, rather than repeating on an oscillator.
  const rolls=Array.from({length:2},(_,i)=>({x:i?.71:.30,y:i?.46:.57,
    angle:(i?-.30:.44)+random()*.4,walkX:0,walkY:0,spin:i?-1:1}));
  let elapsed=0,nextJet=.5+.7*random(),stir=0,jetCount=0,packetCount=0;
  for(let i=0;i<INK_FLUID.modes;i++){
    const k=TAU/[.26,.38,.57,.82,1.12,1.48][i],angle=TAU*random();
    modes.set([k*Math.cos(angle),k*Math.sin(angle),TAU*random(),.020+.014*random()],4*i);
    modeDepth[i]=k*(.35+.5*random())*(random()<.5?-1:1);
  }
  function emitJet(){
    // A truncated Pareto tail gives occasional broad tears among smaller jets.
    const tail=Math.min(3.2,(1-random())**(-1/2.1));
    const angle=TAU*random(),speed=.21+.16*tail;
    jets.push({x:.09+.82*random(),y:.13+.74*random(),z:.15+.7*random(),radius:.013+.022*random()**1.4,
      vx:speed*Math.cos(angle),vy:speed*Math.sin(angle),vz:.35*speed*normal(),
      birth:elapsed,life:.28+.34*random(),strength:.28+.20*tail});
    jetCount++;
    if(jets.length>INK_FLUID.jets.max)jets.shift();
  }
  function release(drop,aspect,age=0,sites=null){
    released[drop.id]=1;packetCount++;
    const packet=dropPacket(drop,aspect,layers,age,sites?.[drop.parent]);
    if(packet.impulse>.01)impulses.push({x:packet.x,y:packet.y+.05*packet.radius,z:packet.z,radius:.8*packet.radius,vy:-packet.impulse,birth:elapsed});
    return packet;
  }
  // A seek: every drop that has already landed, as its packet would be by now.
  function rebuild(P,aspect,sites=null){
    released.fill(0);impulses.length=0;
    return PRECIPITATION.filter(d=>d.hit<=P&&P>=INK_FLUID.window[0]).map(d=>release(d,aspect,P-d.hit,sites));
  }
  function step(P,dt,w,h,sites=[],poses=[],velocity=0){
    dt=clamp(dt,0,.05);elapsed+=dt;
    const target=1-Math.exp(-Math.abs(velocity)/.9);
    stir+=(target-stir)*(1-Math.exp(-dt/(target>stir?.12:.9)));
    frame.stir=stir;
    sources.fill(0);sourceMotion.fill(0);sinks.fill(0);sinkMotion.fill(0);
    frame.sourceCount=frame.sinkCount=0;
    const aspect=w/h,narrow=Math.min(1,aspect);
    const dance=smooth(.61,.665,P)*(1-smooth(.79,.93,P));
    // Each drop lands once: its packet is finite, and holding the scroll
    // afterwards moves that pigment without adding any.
    frame.packets=[];
    if(P>=INK_FLUID.window[0])for(const drop of PRECIPITATION)if(!released[drop.id]&&drop.hit<=P)frame.packets.push(release(drop,aspect,0,sites));
    rolls.forEach((roll,i)=>{
      roll.angle+=.19*Math.sqrt(dt)*normal();
      roll.walkX+=-.42*roll.walkX*dt+.012*Math.sqrt(dt)*normal();
      roll.walkY+=-.42*roll.walkY*dt+.014*Math.sqrt(dt)*normal();
      roll.walkX=clamp(roll.walkX,-.055,.055);roll.walkY=clamp(roll.walkY,-.07,.07);
      const gap=(i?.115:.145)*narrow,axis=[Math.cos(roll.angle),Math.sin(roll.angle)];
      const center=[roll.x+roll.walkX/aspect,roll.y+roll.walkY];
      const circulation=(i?.082:.104)*dance*(1+.32*stir)*narrow*narrow;
      for(let side=0;side<2;side++){
        const sign=side?1:-1;
        vortices.set([clamp(center[0]+sign*gap*axis[0]/aspect,.08,.92),
          clamp(center[1]+sign*gap*axis[1],.10,.9),(.043+.009*i)*narrow,
          sign*roll.spin*circulation],4*(2*i+side));
      }
    });
    // Impact momentum: a heavy core driven down, its return flow rolling the
    // shoulders open. Momentum only; the pigment arrived with the packet.
    for(let i=impulses.length-1;i>=0;i--)if(elapsed-impulses[i].birth>=INK_FLUID.impulse)impulses.splice(i,1);
    for(const k of impulses){
      if(frame.sourceCount>=INK_FLUID.sources)break;
      const u=(elapsed-k.birth)/INK_FLUID.impulse,weight=(1-u)*(1-u);
      const n=frame.sourceCount++;
      sources.set([k.x,k.y,k.radius,weight],4*n);sourceMotion.set([0,k.vy,0,k.z],4*n);
    }
    while(elapsed>=nextJet){if(dance>.02)emitJet();nextJet+=.5+.7*random();}
    for(let i=jets.length-1;i>=0;i--)if(elapsed-jets[i].birth>=jets[i].life)jets.splice(i,1);
    for(const jet of jets){
      if(frame.sourceCount>=INK_FLUID.sources)break;
      const age=elapsed-jet.birth,u=age/jet.life,weight=.2*jet.strength*dance*Math.sin(Math.PI*clamp(u))**2;
      if(weight<.001)continue;
      const n=frame.sourceCount++,head=.64*age;
      sources.set([clamp(jet.x+head*jet.vx/aspect,.025,.975),clamp(jet.y+head*jet.vy,.03,.97),jet.radius*narrow,weight],4*n);
      sourceMotion.set([jet.vx,jet.vy,jet.vz,jet.z],4*n);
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
    for(let i=0;i<INK_FLUID.modes;i++){
      modes[4*i+2]+=(.14+.028*i)*Math.sqrt(dt)*normal();
      const amp=(.020+.006*Math.sin(i*1.7))*(.55+.10*dance);
      modes[4*i+3]+=(amp-modes[4*i+3])*.5*dt+.0035*Math.sqrt(dt)*normal();
      modes[4*i+3]=clamp(modes[4*i+3],.012,.045);
    }
    frame.progress=P;frame.elapsed=elapsed;frame.dissipation=0;
    // A late solvent loss finishes only the faint residue, after individual
    // volumes have accepted their material.
    const collected=sites.length>0&&poses.length>=sites.length&&poses.every(p=>p.need===0);
    frame.clear=collected?8*smooth(1.09,INK_FLUID.window[1],P):0;
    return frame;
  }
  return {step,rebuild,get elapsed(){return elapsed;},get jetCount(){return jetCount;},get nextJet(){return nextJet;},
    get packetCount(){return packetCount;},get released(){return released;}};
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
    const state=drive.step(P,dt,w,h,meta?.sites,poses,velocity);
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
      const rebuilt=drive.rebuild(P,w/h,meta?.sites);
      if(rebuilt.length){
        sim.splat(rebuilt,{aspect:w/h,stage:stageAt(P)});packets+=rebuilt.length;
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
    get layerCount(){return sim?.layerCount??(coarse||width>0&&width<700?4:6);},
    get slab(){return sim?.size?slabDepth(sim.size):.3;},
    applyRemoval:(texture,options={fraction:true})=>sim?.applyRemoval(texture,options)??false,
    acceptTransfer:(texture,fraction=true)=>sim?.acceptTransfer(texture,fraction)??false,
    get deposited(){return sim?.deposited??null;},
    get usable(){return sim?.usable??true;},get bytes(){return sim?.bytes??0;},
    get stats(){return {steps,mix:shown,age,packets,jets:drive?.jetCount??0,size:sim?.size,bytes:sim?.bytes??0};},
    dispose(){sim?.dispose();sim=null;seededOnce=false;}
  };
}
