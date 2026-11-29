// The underwater ink is transported dye, not a distortion of its baked picture.
// Scroll chooses the material event; this fixed-step clock keeps the water alive.
// Every source and sink uses screen-height units, with UV positions and Y up.
import { createInkSim } from './ink-sim.js';
import { headAt } from './living-ink-plan.js';
import { DROPS, smooth, seeded } from './ink-tank.js';

export const INK_FLUID=Object.freeze({
  window:Object.freeze([.127,1.196]),
  phase:Object.freeze([.655,.82]),
  step:1/60,maxSteps:1,jump:.025,reverse:.012,
  reverseKeys:Object.freeze([.99,.92,.84,.755,.665]),
  heads:Object.freeze(Array.from({length:32},(_,i)=>i)),
  jets:Object.freeze({gap:Object.freeze([.5,1.2]),life:Object.freeze([.28,.62]),max:6}),
  sources:48,sinks:32,modes:6,
});
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const TAU=2*Math.PI;
export const fluidMix=P=>P>=INK_FLUID.window[0]&&P<INK_FLUID.window[1]?1:0;
export const liquidFraction=P=>smooth(...INK_FLUID.phase,P);
export const reverseCheckpoint=(previous,P)=>previous!==null && P<previous && INK_FLUID.reverseKeys.some(key=>previous>=key&&P<key);

// Pure controller, also used by the numerical/behaviour tests. The only evolving
// inputs are a seeded random walk and elapsed seconds. No oscillator resets when
// the visitor stops scrolling, and no randomness is sampled by the renderer.
export function createInkDrive(seed=19711){
  const random=seeded(seed);
  const normal=()=>Math.sqrt(-2*Math.log(Math.max(1e-12,random())))*Math.cos(TAU*random());
  const sources=new Float32Array(4*INK_FLUID.sources),sourceMotion=new Float32Array(sources.length);
  const sinks=new Float32Array(4*INK_FLUID.sinks),sinkMotion=new Float32Array(sinks.length);
  const modes=new Float32Array(4*INK_FLUID.modes);
  const vortices=new Float32Array(16);
  const angles=Float64Array.from(INK_FLUID.heads,()=>-.5*Math.PI+(random()-.5)*1.2);
  const previous=Array(INK_FLUID.heads.length).fill(null),jets=[];
  const frame={sources,sourceMotion,sourceCount:0,sinks,sinkMotion,sinkCount:0,modes,vortices,vortexCount:4,stir:0,clear:0,absorb:0,confinement:3.5,figures:null,guide:null,guideKey:0};
  // Two broad dipoles are invisible moving stirrers. Their separated cores
  // roll a cap outward and comb its wake into an interleaved braid. The
  // axes follow bounded random walks, rather than repeating on an oscillator.
  const rolls=Array.from({length:2},(_,i)=>({x:i?.71:.30,y:i?.46:.57,
    angle:(i?-.30:.44)+random()*.4,walkX:0,walkY:0,spin:i?-1:1}));
  let elapsed=0,nextJet=.5+.7*random(),stir=0,jetCount=0;
  for(let i=0;i<INK_FLUID.modes;i++){
    const k=TAU/[.26,.38,.57,.82,1.12,1.48][i],angle=TAU*random();
    modes.set([k*Math.cos(angle),k*Math.sin(angle),TAU*random(),.020+.014*random()],4*i);
  }
  function emitJet(){
    // A truncated Pareto tail gives occasional broad tears among smaller jets.
    const tail=Math.min(3.2,(1-random())**(-1/2.1));
    const angle=TAU*random(),speed=.21+.16*tail;
    jets.push({x:.09+.82*random(),y:.13+.74*random(),radius:.013+.022*random()**1.4,
      vx:speed*Math.cos(angle),vy:speed*Math.sin(angle),white:random()<.5,
      birth:elapsed,life:.28+.34*random(),strength:.28+.20*tail});
    jetCount++;
    if(jets.length>INK_FLUID.jets.max)jets.shift();
  }
  function step(P,dt,w,h,sites=[],poses=[],velocity=0){
    dt=clamp(dt,0,.05);elapsed+=dt;
    const target=1-Math.exp(-Math.abs(velocity)/.9);
    stir+=(target-stir)*(1-Math.exp(-dt/(target>stir?.12:.9)));
    frame.stir=stir;
    sources.fill(0);sourceMotion.fill(0);sinks.fill(0);sinkMotion.fill(0);
    frame.sourceCount=frame.sinkCount=0;
    const aspect=w/h,narrow=Math.min(1,aspect);
    const awake=smooth(.127,.17,P);
    const dance=smooth(.61,.665,P)*(1-smooth(.79,.93,P));
    rolls.forEach((roll,i)=>{
      roll.angle+=.19*Math.sqrt(dt)*normal();
      roll.walkX+=-.42*roll.walkX*dt+.012*Math.sqrt(dt)*normal();
      roll.walkY+=-.42*roll.walkY*dt+.014*Math.sqrt(dt)*normal();
      roll.walkX=clamp(roll.walkX,-.055,.055);roll.walkY=clamp(roll.walkY,-.07,.07);
      const gap=(i?.115:.145)*narrow,axis=[Math.cos(roll.angle),Math.sin(roll.angle)];
      const center=[roll.x+roll.walkX/aspect,roll.y+roll.walkY];
      const circulation=(i?.115:.145)*dance*(1+.32*stir)*narrow*narrow;
      for(let side=0;side<2;side++){
        const sign=side?1:-1;
        vortices.set([clamp(center[0]+sign*gap*axis[0]/aspect,.08,.92),
          clamp(center[1]+sign*gap*axis[1],.10,.9),(.043+.009*i)*narrow,
          sign*roll.spin*circulation],4*(2*i+side));
      }
    });
    // The existing plume's head is the emitter. Its inertia is carried into the
    // water, while a slow angular random walk bends the issuing jet downward.
    INK_FLUID.heads.forEach((id,i)=>{
      const site=sites[id],drop=DROPS[id];
      if(!site||!drop)return;
      const weight=awake*smooth(drop.hit,drop.hit+.025,P)*(1-smooth(site.formStart-.025,site.formPeak,P));
      if(weight<.0001){previous[i]=null;return;}
      angles[i]+=-.32*(angles[i]+.5*Math.PI)*dt+.38*Math.sqrt(dt)*normal();
      const head=headAt(id,P,aspect),x=head[0]/aspect,y=head[1];
      const old=previous[i];previous[i]=[x,y];
      let vx=old?(x-old[0])*aspect/Math.max(dt,1e-5):0,vy=old?(y-old[1])/Math.max(dt,1e-5):0;
      const speed=Math.hypot(vx,vy);if(speed>.8){vx*=.8/speed;vy*=.8/speed;}
      vx=.25*vx+(.19+.08*stir)*Math.cos(angles[i]);
      vy=.25*vy+(.23+.09*stir)*Math.sin(angles[i]);
      const n=frame.sourceCount++,radius=(id<2?.064:.034+.009*(i%3))*narrow;
      sources.set([clamp(x,-.06,1.06),clamp(y,-.06,1.06),radius,weight],4*n);
      // Limited pigment feed preserves holes and transparent fringes. Most of
      // the picture is the original dye moving through a resolved velocity field.
      const feed=(id<2?.42:.24)*weight;
      sourceMotion.set([vx,vy,drop.white?0:feed,drop.white?feed:0],4*n);
      if(i<4){
        // A cap's two shoulders open sideways as it descends. Their resolved
        // counterflows seed broad rolls, before confinement curls the finer
        // margins. This gives the scene several scales of motion at once.
        for(const side of [-1,1]){
          const j=frame.sourceCount++,spread=.79*radius;
          sources.set([clamp(x+side*spread/aspect,-.06,1.06),clamp(y+.18*radius,-.06,1.06),radius*.54,weight*.72],4*j);
          sourceMotion.set([vx+side*.16,vy+.065,drop.white?0:feed*.56,drop.white?feed*.56:0],4*j);
        }
      }
    });
    while(elapsed>=nextJet){if(dance>.02)emitJet();nextJet+=.5+.7*random();}
    for(let i=jets.length-1;i>=0;i--)if(elapsed-jets[i].birth>=jets[i].life)jets.splice(i,1);
    for(const jet of jets){
      if(frame.sourceCount>=INK_FLUID.sources)break;
      const age=elapsed-jet.birth,u=age/jet.life,weight=dance*Math.sin(Math.PI*clamp(u))**2;
      if(weight<.001)continue;
      const n=frame.sourceCount++,head=.64*age;
      sources.set([clamp(jet.x+head*jet.vx/aspect,.025,.975),clamp(jet.y+head*jet.vy,.03,.97),jet.radius*narrow,weight],4*n);
      const ink=.24*jet.strength;
      sourceMotion.set([jet.vx,jet.vy,jet.white?0:ink,jet.white?ink:0],4*n);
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
      // The gathering reach broadens before touchdown to recover the last fine
      // veils. Each sink remains colour selective throughout the flight.
      const localReach=(.90+.64*smooth(site.formPeak,site.depart,P))*Math.max(.055*narrow,height);
      const reach=localReach+(.55-localReach)*smooth(.98,1.16,P);
      sinks.set([x,y,reach,(.85+1.70*smooth(site.formStart,site.birth+.045,P))*strength],4*n);
      // The early collector spirals generously, then straightens its last
      // approach so the same filaments enter fine anatomical target edges.
      const unwind=1-.78*smooth(site.formPeak,site.birth+.035,P);
      sinkMotion.set([(.14+.045*(i%3))*(i%2?-1:1)*strength*unwind,Number(site.piece.black),Number(!site.piece.black),0],4*n);
    }
    for(let i=0;i<INK_FLUID.modes;i++){
      modes[4*i+2]+=(.14+.028*i)*Math.sqrt(dt)*normal();
      const amp=(.020+.006*Math.sin(i*1.7))*(.55+.45*dance);
      modes[4*i+3]+=(amp-modes[4*i+3])*.5*dt+.0035*Math.sqrt(dt)*normal();
      modes[4*i+3]=clamp(modes[4*i+3],.012,.045);
    }
    frame.absorb=0; // Only accepted local-volume transactions may remove pigment.
    frame.progress=P;frame.elapsed=elapsed;frame.dissipation=0;
    // A late solvent loss finishes only the faint residue, after individual
    // silhouette absorption has done the material conversion.
    const collected=sites.length>0&&poses.length>=sites.length&&poses.every(p=>p.need===0);
    frame.clear=collected?8*smooth(1.09,INK_FLUID.window[1],P):0;
    return frame;
  }
  return {step,get elapsed(){return elapsed;},get jetCount(){return jetCount;},get nextJet(){return nextJet;}};
}

export function createInkFluid(gl,coarse,programs){
  let sim=null,mobile=null,width=0,height=0,drive=null;
  let seededOnce=false,lastP=null,lastTime=null,lastEmissionP=null,age=0,accumulator=0,shown=0,steps=0,tempo=1;
  const active=P=>P>INK_FLUID.window[0]&&P<INK_FLUID.window[1];
  function prepare(w,h){
    const phone=coarse||w<700;
    if(phone!==mobile){sim?.dispose();sim=createInkSim(gl,phone,programs,{layered:true});mobile=phone;seededOnce=false;}
    if(w!==width||h!==height){sim.resize(w,h);width=w;height=h;seededOnce=false;}
    return sim.ready();
  }
  function needsSeed(P,time,w=width,h=height){
    if(!active(P))return false;
    return !seededOnce||w!==width||h!==height||lastP===null||
      Math.abs(P-lastP)>INK_FLUID.jump||P-lastP< -INK_FLUID.reverse||
      reverseCheckpoint(lastP,P)||
      time<(lastTime??time)||time-(lastTime??time)>2;
  }
  function update({P,time,w,h,meta,poses,seedTexture,seedLayers,seedInPlace=false,sourceLayers,figuresTexture,guideTexture,guideVersion=0,scrollVelocity=0,warming=false}){
    const restart=needsSeed(P,time,w,h);
    if(!prepare(w,h)||!active(P)){
      if(!active(P)){seededOnce=false;shown=age=accumulator=0;drive=null;}
      lastP=P;lastTime=time;return 0;
    }
    if(restart||!seededOnce){
      if(!seedTexture&&!seedInPlace){shown=0;return 0;}
      sim.seed(seedTexture,{layers:seedLayers,inPlace:seedInPlace,progress:P});drive=createInkDrive();seededOnce=true;age=accumulator=0;steps=0;tempo=1;lastEmissionP=P;
      lastP=P;lastTime=time;
    }
    const dt=warming?INK_FLUID.step:clamp(time-(lastTime??time),0,.05);
    accumulator=Math.min(accumulator+dt,INK_FLUID.step*INK_FLUID.maxSteps);
    const count=Math.min(INK_FLUID.maxSteps,Math.floor((accumulator+1e-8)/INK_FLUID.step));
    const progressRate=count?Math.max(0,P-(lastEmissionP??P))/(count*INK_FLUID.step):0;
    // A rapid scroll advances the material clock, not a surface-opacity
    // clock. Every extra bit of growth still passes through capture, cavity
    // capacity and wetting; the single bounded GPU step stays at most 1/30 s.
    const tempoTarget=1+smooth(.755,.80,P)*(clamp(progressRate/.025,1,2)-1);
    tempo+=(tempoTarget-tempo)*(1-Math.exp(-count*INK_FLUID.step/.24));
    const materialStep=INK_FLUID.step*tempo;
    const sourceScale=sourceLayers&&count?18*clamp(P-(lastEmissionP??P),0,.012)/(count*materialStep):0;
    for(let i=0;i<count;i++){
      const state=drive.step(P,materialStep,w,h,meta?.sites,poses,scrollVelocity);
      state.figures=figuresTexture;state.sourceLayers=sourceLayers;state.sourceScale=sourceScale;
      state.guide=guideTexture;state.guideKey=`${P}:${guideVersion}`;
      sim.step(materialStep,state);steps++;age+=materialStep;
    }
    accumulator=Math.max(0,accumulator-count*INK_FLUID.step);
    if(count)lastEmissionP=P;
    shown=warming?0:fluidMix(P);
    lastP=P;lastTime=time;
    return shown;
  }
  function reset(){
    sim?.reset();seededOnce=false;lastP=lastTime=lastEmissionP=null;shown=age=accumulator=0;drive=null;steps=0;tempo=1;
  }
  // Opt-in diagnostics only: never read the carrier during a production frame.
  function measure(){
    const data=sim?.inspect();if(!data)return null;
    const mass=[0,0],centroid=[[0,0],[0,0]],{dye,dx:nx,dy:ny}=data;
    for(let i=0;i<dye.length;i+=4)for(let c=0;c<2;c++){
      const a=dye[i+c],index=i/4;mass[c]+=a;centroid[c][0]+=a*((index%nx)+.5)/nx;centroid[c][1]+=a*(Math.floor(index/nx)+.5)/ny;
    }
    return {freePigment:mass.map(x=>x/(nx*ny)),centroid:centroid.map((xy,c)=>xy.map(x=>x/Math.max(1e-12,mass[c])))};
  }
  return {prepare,update,needsSeed,reset,measure,ready:()=>!!sim?.ready(),
    get texture(){return sim?.texture??null;},get mix(){return shown;},
    get layers(){return sim?.layers??null;},get attributes(){return sim?.attributes??null;},
    get layerCount(){return sim?.layerCount??(coarse||width>0&&width<700?4:6);},
    applyRemoval:(texture,options={fraction:true})=>sim?.applyRemoval(texture,options)??false,
    acceptTransfer:(texture,fraction=true)=>sim?.acceptTransfer(texture,fraction)??false,
    get deposited(){return sim?.deposited??null;},
    get usable(){return sim?.usable??true;},get bytes(){return sim?.bytes??0;},
    get stats(){return {steps,mix:shown,age,jets:drive?.jetCount??0,size:sim?.size,bytes:sim?.bytes??0};},
    dispose(){sim?.dispose();sim=null;seededOnce=false;}
  };
}
