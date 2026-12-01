// Chess's film clock. The ink transition is a film, not a picture keyed to the
// scroll: the scroll advances its story, but when the visitor stops, the film
// keeps playing in slow motion instead of running on at full speed (the water)
// or freezing (everything keyed to P).
//
// Three continuous quantities:
//  Q    story progress: the camera, the drops in the air, the flights and the
//       drain. It follows the scroll P with a small bounded lead (it creeps a
//       little ahead at rest), and equals P from 1.04, where the band takes over.
//  F    formation progress (≥ Q): how far the pieces have grown. It keeps
//       creeping at rest without limit, so the pieces go on forming slowly
//       (short of the seeds' gather until the last drop is in).
//  tau  physical seconds: the water, the plumes' age and every living motion.
//       It runs at the film rate rho: about 1× at the Play-the-page speed and
//       0.15× at rest, easing between the two.
// Pure: no GPU, no DOM. Seconds are visible (wall) seconds.
import { inkRaw,HOLD,INK_BASE,INK_ADDED } from '../lerp.js';

export const INK_CLOCK=Object.freeze({
  play:.6,          // Play the page: screens per second (home.js)
  rest:.15,         // the film rate at rest
  // Physical seconds per visible second at 1×: the pace the water has always
  // been seen at (the earlier wall-clock accumulator stepped about two frames
  // in three at 60 Hz), so the approved look and frame budget are kept.
  water:.66,
  fast:1.6,         // the film rate's ceiling on a fast scroll
  rise:.25,fall:.7, // seconds: the film rate easing up and down
  double:.1,        // the film rate may at most double in this many seconds
  lead:.05,         // how far the story may creep ahead of the scroll at rest
  settle:.3,        // seconds: a reverse sheds the lead
  gap:.4,           // seconds unseen after which the clock starts afresh
  still:.05,        // screens per second below which the page is at rest
  jump:.03,         // P in one frame: a seek, not a scroll
  landed:.68,       // every drop is in the water by this story moment (living-ink.test.mjs:61)
  formFloor:.70,    // until then formation creeps at rest no further than this (the seeds gather from .72)
});
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const inkScreens=pin=>(INK_BASE+INK_ADDED.free+INK_ADDED.figures+INK_ADDED.drain)*pin+HOLD.leadIn;

// The story's pace when the page plays itself (P per second), per device pin.
const paceTables=new Map();
export function playPace(P,pin=HOLD.pin){
  let table=paceTables.get(pin);
  if(!table){
    const n=281,screens=inkScreens(pin);table=new Float32Array(n);
    for(let i=0;i<n;i++){
      const p=-.2+1.4*i/(n-1),h=.002;
      const slope=(inkRaw(Math.min(1.2,p+h),pin)-inkRaw(Math.max(-.2,p-h),pin))/(Math.min(1.2,p+h)-Math.max(-.2,p-h));
      table[i]=INK_CLOCK.play/Math.max(1e-6,screens*slope);
    }
    paceTables.set(pin,table);
  }
  const x=clamp((P+.2)/1.4)*(table.length-1),i=Math.min(table.length-2,Math.floor(x));
  return table[i]+(table[i+1]-table[i])*(x-i);
}
// Visible seconds of Play the page between two story moments (a rebuilt plume's age).
export function playSeconds(a,b,pin=HOLD.pin){
  if(!(b>a))return 0;
  const n=Math.max(2,Math.ceil((b-a)/.005));let t=0;
  for(let i=0;i<n;i++)t+=(b-a)/n/Math.max(1e-4,playPace(a+(i+.5)*(b-a)/n,pin));
  return t;
}
// The lead the story may hold over the scroll: none before the drops come or
// once the band is taking over (so the drain and the surfacing stay on scroll).
export const leadLimit=Q=>INK_CLOCK.lead*smooth(.10,.14,Q)*(1-smooth(1.0,1.03,Q));

export function createInkClock(){
  let Q=null,F=null,P0=null,tau=0,rho=1,seen=-Infinity;
  const override=()=>typeof window!=='undefined'?window.__inkClock:null;
  function restart(P){Q=F=P0=P;rho=INK_CLOCK.rest;}
  // P: the scroll's progress; dt: visible seconds since the last frame;
  // vel: the scroll's speed (screens per second, signed); now: ms (unseen gaps).
  function update({P,dt,vel=0,pin=HOLD.pin,now=null}){
    const o=override()??{};
    const restRate=o.rest??INK_CLOCK.rest,maxLead=o.lead===0?0:1;
    // Unseen for a while: start afresh where the page now is, unless it has not
    // moved (motion paused, a tab away), when the film simply resumes.
    if(Q===null||now!==null&&now-seen>INK_CLOCK.gap*1000&&Math.abs(P-P0)>.002)restart(P);
    if(now!==null)seen=now;
    dt=clamp(dt,0,.05);
    const dP=P-P0;P0=P;
    const moving=Math.abs(vel)>INK_CLOCK.still||Math.abs(dP)>1e-6;
    // Only real forward motion speeds the film; a seek (a jump of the page)
    // is not a fast scroll, and the scroll's smoothed speed lingers after it.
    const forward=dP>1e-6&&dP<INK_CLOCK.jump;
    // The film rate: the scroll's own speed, measured against Play the page.
    const jumped=Math.abs(dP)>=INK_CLOCK.jump;
    const target=o.rate??(jumped?rho:forward?clamp(Math.abs(vel)/INK_CLOCK.play,restRate,INK_CLOCK.fast):restRate);
    const k=1-Math.exp(-dt/(target>rho?INK_CLOCK.rise:INK_CLOCK.fall));
    let next=rho+(target-rho)*k;
    if(next>rho)next=Math.min(next,Math.max(rho,.01)*2**(dt/INK_CLOCK.double));
    rho=o.rest===0&&!moving?0:next;
    tau+=INK_CLOCK.water*rho*dt;
    // The story. Forward scroll moves it on, shedding any lead gradually; a
    // reverse moves it back at once (no dead zone) and sheds the lead quickly.
    const rest=1-smooth(INK_CLOCK.still,.25,Math.abs(vel));
    if(dP>=0){
      const L=Math.max(0,Q-P+dP),lim=leadLimit(Q)*maxLead;
      Q+=dP*(lim>0?1-.7*clamp(L/lim):1);
      Q+=rest*restRate*playPace(Q,pin)*(lim>0?Math.max(0,1-(Q-P)/lim):0)*dt*(o.rest===0?0:1);
    }else{
      Q+=dP;Q-=(Q-P)*(1-Math.exp(-dt/INK_CLOCK.settle));
    }
    Q=clamp(Q,P,P+leadLimit(Q)*maxLead);
    // Formation: never behind the story, creeping on at rest.
    if(dP>=0){
      const ahead=Math.max(0,F-Q);
      F+=Math.max(0,dP)*(ahead>0?.5:1);
      const early=smooth(INK_CLOCK.formFloor-.01,INK_CLOCK.formFloor+.01,F)*(1-smooth(INK_CLOCK.landed-.02,INK_CLOCK.landed,Q));
      F+=rest*restRate*playPace(F,pin)*dt*(o.rest===0?0:1)*(1-early);
    }else{
      F+=dP;F-=Math.max(0,F-Q)*(1-Math.exp(-dt/(3*INK_CLOCK.settle)));
    }
    F=clamp(Math.max(F,Q),-.2,1.2);
    return {Q,F,tau,rho,dTau:INK_CLOCK.water*rho*dt};
  }
  return {update,restart,get Q(){return Q;},get F(){return F;},get tau(){return tau;},get rho(){return rho;}};
}
