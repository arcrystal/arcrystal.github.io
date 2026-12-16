// Camera travel follows scroll. Rain and its submerged pigment share one
// preparation clock, which can advance while the underwater view is held.
import { integratedRamp, inkRaw, HOLD, holdFor } from '../lerp.js';
import { CAMERA } from './ink-tank.js';
export const INK_BREATH = Object.freeze({period:9, amplitude:.008, delay:.25, response:.45, excursion:.06});
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const quintic=x=>{x=clamp(x);return x*x*x*(10+x*(-15+6*x));};
const smooth=(a,b,x)=>quintic((x-a)/(b-a));
const TAU=2*Math.PI;
const PLUNGE_SECONDS=12, MATURE=.675, ROLL=.47, COLLECT=.69, REJOIN=.745, STILL=.913;
const WATERLINE=(CAMERA.start+CAMERA.end)/2;
const inkPlungeRate=P=>1+.72*smooth(CAMERA.start,.63,P);
// The current stirs as the camera dives. Give the heads two complete rolls
// at either scroll scale, then ease out as the first deposits bind.
function flowAt(P){
  const dive=integratedRamp(P,CAMERA.start,.55);
  const roll=integratedRamp(P,ROLL,.62);
  const bind=integratedRamp(P,COLLECT,REJOIN);
  // The first sculpture can already be moving while another plume is
  // still feeding. Let those last curls coast for their whole intake.
  const coast=integratedRamp(P,REJOIN,STILL);
  return 30*(dive-roll)+44*(roll-bind)+22*(bind-coast);
}
export const SCULPTURE_PERIOD=16;
// The lens slows as it passes between the pieces. Measure the current's
// turn along the authored playback distance so it keeps flowing through
// the pass and doesn't suddenly race ahead as the lens pulls back.
// A given pose has one angle across resizes, quick seeks and rewinds.
// Average the two playback curves in the same units. Touch spends a
// little more of the shot on the initial wrap. Using just one curve
// makes the other speed up sharply on entering the faster flight.
function turnTravel(pin){
  const first=inkRaw(.745,pin),span=inkRaw(1.04,pin)-first;
  return P=>(inkRaw(P,pin)-first)/span;
}
const desktopTurn=turnTravel(HOLD.pin),touchTurn=turnTravel(HOLD.pinTouch);
const hold=holdFor('ink',HOLD.pin);
const travelSeconds=(inkRaw(1.04)-inkRaw(.745))*(hold.pin*HOLD.pin+hold.leadIn)/.6;
const sculptureTravel=P=>.5*(desktopTurn(P)+touchTurn(P))*travelSeconds;

// As the airborne streams thin, sustain the flow of dye along the water.
// The extra travel counters the longer scroll through the rising surface.
// The second current picks up the falling heads before the lens levels off.
const FALL=.19,DRAG=.077,SURFACE=.29,BANK=.645;
const rainAt=P=>.10+FALL*(P-.10)-(1-FALL)*DRAG*Math.expm1(-(P-.10)/DRAG)
  +SURFACE*integratedRamp(P,.27,.51);
// Solve the area under the velocity ramps so both position and velocity
// agree with the original material clock at the first deposit.
const catchUp=1-(FALL+SURFACE+(1-FALL)*Math.exp(-(COLLECT-.10)/DRAG));
const plungeGain=(2*(COLLECT-rainAt(COLLECT))-catchUp*(COLLECT-BANK))/(COLLECT-ROLL);
export function precipitationAt(P,plungeSeconds=0){
  if(P<=.10 || P>=COLLECT)return P;
  const scrub=rainAt(P)+plungeGain*integratedRamp(P,ROLL,BANK)
    +(catchUp-plungeGain)*integratedRamp(P,BANK,COLLECT);
  // The settling law already gives a young head more travel per unit
  // of material time. Keep the clock moving through the later turns too.
  const t=clamp(plungeSeconds/PLUNGE_SECONDS),ramp=t*t*(3-2*t);
  const descent=ramp*(.8+.2*ramp)*smooth(0,.04,t)*smooth(CAMERA.start,CAMERA.end-.025,P);
  // Ease out of the mature hold as scroll catches up. The two ends of
  // this quadratic match the velocities of the hold and the scrub.
  const rounding=.008,hold=MATURE+.006*smooth(.57,COLLECT,P);
  const difference=scrub-hold;
  const mature=difference < -rounding ? hold : difference > rounding ? scrub :
    hold+(difference+rounding)**2/(4*rounding);
  return scrub+(mature-scrub)*descent;
}

// Shared sample times and normalized collected masses. Uniform curves may
// provide start/end instead of times; a function is also useful in fixtures.
export function massAt(curve,P){
  if(typeof curve==='function')return curve(P);
  if(!curve)return 0;
  const values=curve.values??curve, times=curve.times;
  if(!values.length)return 0;
  let lo=0,hi=values.length-1,k=0;
  if(times){
    if(P<=times[0])return values[0];
    if(P>=times[hi])return values[hi];
    while(hi-lo>1){const m=(lo+hi)>>1;if(times[m]<=P)lo=m;else hi=m;}
    k=(P-times[lo])/(times[hi]-times[lo]);
  }else{
    const t=clamp((P-(curve.start??0))/((curve.end??1.196)-(curve.start??0)))*(values.length-1);
    lo=Math.floor(t);hi=Math.min(values.length-1,lo+1);k=t-lo;
  }
  return values[lo]+(values[hi]-values[lo])*k;
}

// Impact and departure are authored at the scroll anchor. All material feeding
// a body uses its envelope, so an attached ribbon cannot detach during a breath.
export function materialEnvelope(P,site={}){
  const impact=site.impact??site.hit??.127, depart=site.depart??1.10;
  return smooth(impact,impact+.035,P)*(1-smooth(depart-.045,depart-.008,P));
}
export function materialTimeFor(P,offset,site={}){
  const impact=site.impact??site.hit??.127;
  // Keep a newborn packet on the submerged side of its impact, even before
  // the quintic activation has finished. This bound is never reached in the
  // fully active portion of the timeline.
  const limit=Math.max(0,(P-impact)*.25);
  const motion=offset*materialEnvelope(P,site);
  return P+clamp(motion,-limit,limit);
}

export function breathAmplitude(P,sites=[],curves=[]){
  let amplitude=INK_BREATH.amplitude;
  for(let i=0;i<curves.length;i++){
    const curve=curves[i];if(!curve)continue;
    const excursion=a=>Math.abs(massAt(curve,materialTimeFor(P,a,sites[i]))-massAt(curve,materialTimeFor(P,-a,sites[i])));
    if(excursion(amplitude)<=INK_BREATH.excursion)continue;
    let lo=0,hi=amplitude;
    for(let j=0;j<16;j++){const m=(lo+hi)*.5;if(excursion(m)>INK_BREATH.excursion)hi=m;else lo=m;}
    amplitude=lo;
  }
  return amplitude;
}

export function materialTimeAt(P,elapsed,{envelope=1,heldSeconds=0,sites=[],massCurves=[],out}={}){
  const amplitude=breathAmplitude(P,sites,massCurves);
  const phase=TAU*((elapsed%INK_BREATH.period)/INK_BREATH.period);
  const offset=clamp(envelope)*amplitude*Math.sin(phase);
  const bodyTimes=out?.length===sites.length?out:new Float32Array(sites.length);
  for(let i=0;i<sites.length;i++)bodyTimes[i]=materialTimeFor(P,offset,sites[i]);
  return {anchor:P,material:materialTimeFor(P,offset),offset,envelope:clamp(envelope),phase,amplitude,bodyTimes,heldSeconds};
}

export function createInkMaterialClock(){
  let lastTime=null,lastP=null,elapsed=0,lastInput=0,envelope=0,velocity=0,bodyTimes=new Float32Array(0),last=null,suspended=false;
  let heldSeconds=0,plungeSeconds=0,heldFlow=0;
  let parked=false,parkP=0,parkOffset=0,parkTime=0,offset=0;
  function sculptureTime(P,resting){
    if(parked&&!resting){
      // Resume from exactly the visible angle. The nearest whole turn is
      // optically identical, even after the visitor has paused for minutes.
      parkOffset=offset-SCULPTURE_PERIOD*Math.round(offset/SCULPTURE_PERIOD);
      parkTime=heldSeconds;
      parkP=lastP??P;
    }
    if(!parked&&resting){
      parkOffset=offset;
      parkP=P;
      parkTime=heldSeconds;
    }
    parked=resting;
    // The cubic's maximum slope is 1.5. Let the offset decay at most
    // 90% as fast as travel, in either direction. On resume the current
    // follows the hand immediately, even for very small reverse steps.
    const travel=sculptureTravel(P);
    if(parked)offset=parkOffset+heldSeconds-parkTime;
    else if(parkOffset!==0){
      const distance=Math.max(1,1.5*Math.abs(parkOffset)/.9);
      const t=clamp(Math.abs(travel-sculptureTravel(parkP))/distance);
      offset=parkOffset*(1-t*t*(3-2*t));
      if(t===1)parkOffset=0;
    }else offset=0;
    return travel+offset;
  }
  const omega=4.744/INK_BREATH.response; // 95% critically damped step response.
  function advance(dt,target){
    if(dt<=0)return;
    const x=envelope-target,b=velocity+omega*x,e=Math.exp(-omega*dt);
    // Integrate the same damped envelope. Small folds keep travelling down
    // the jet through both turning points of the much slower bulk breathing.
    const held=target*dt+x*(1-e)/omega+b*(1-(1+omega*dt)*e)/(omega*omega);
    heldSeconds+=clamp(held,0,dt);
    envelope=target+(x+b*dt)*e;velocity=(velocity-omega*b*dt)*e;
  }
  function sample(P,time,{sites=[],massCurves=[],enabled=true,hidden=false,input=false}={}){
    const gap=lastTime===null?0:Math.max(0,time-lastTime);lastTime=time;
    if(hidden||!enabled){suspended=true;return last??materialTimeAt(P,elapsed,{envelope:0,sites,massCurves});}
    // No tab-hidden or stalled-frame catch-up, even when the caller's frame
    // scheduler stopped before it could notify this clock of suspension.
    const dt=suspended||gap>2?0:gap;suspended=false;
    const previousElapsed=elapsed;elapsed+=dt;
    const changed=lastP!==null&&Math.abs(P-lastP)>1e-7;
    if(lastP===null||changed||input)lastInput=elapsed;
    if(P<=CAMERA.start){
      plungeSeconds=heldFlow=0;
    }else if(!changed&&!input&&P<STILL){
      // Only a held view accrues extra flow. During scroll, forward and
      // backward passes see the same curl even at different frame rates.
      const plungeDt=dt*inkPlungeRate(P);
      heldFlow+=plungeDt*(1-smooth(COLLECT,STILL,P));
      // Let a stopped camera just inside the water play the plunge too.
      // A very slow approach keeps its head start until the camera settles.
      if(P<COLLECT && (P>=CAMERA.end || (P>=WATERLINE && elapsed-lastInput>=INK_BREATH.delay))){
        plungeSeconds=Math.min(PLUNGE_SECONDS,plungeSeconds+plungeDt);
      }
    }
    const idleAt=lastInput+INK_BREATH.delay;
    // Integrate exactly across the idle boundary, independently of frame rate.
    if(previousElapsed<idleAt&&elapsed>idleAt){advance(idleAt-previousElapsed,0);advance(elapsed-idleAt,1);}
    else advance(dt,elapsed>=idleAt?1:0);
    if(bodyTimes.length!==sites.length)bodyTimes=new Float32Array(sites.length);
    const precipitation=precipitationAt(P,plungeSeconds);
    last=materialTimeAt(precipitation,elapsed,{envelope:envelope*smooth(.70,REJOIN,P),heldSeconds,sites,massCurves,out:bodyTimes});
    last.anchor=P;
    last.precipitation=precipitation;
    last.flowSeconds=flowAt(P)+heldFlow*smooth(CAMERA.start,WATERLINE,P);
    last.sculptureSeconds=sculptureTime(P,elapsed>=idleAt);
    lastP=P;
    return last;
  }
  function reset(){lastTime=lastP=null;elapsed=lastInput=envelope=velocity=heldSeconds=plungeSeconds=heldFlow=0;parked=false;parkP=parkOffset=parkTime=offset=0;last=null;suspended=false;}
  return {sample,reset,suspend(){suspended=true;},get state(){return last;}};
}
