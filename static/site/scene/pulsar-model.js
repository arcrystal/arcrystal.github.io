import { integratedRamp } from '../lerp.js';

// Both sides of the landing use this pose. Angles are in radians except for the
// two observer controls, which are in degrees. Positive Z points at the viewer.
export const TAU = Math.PI * 2, RAD = Math.PI / 180;
export const DEFAULT_VIEW = { angle: 54, tilt: 54, phase: 1.14, flow: .87, playing: true };
export const ROTATION = 1.45*TAU;
export const FLOW_RATE = ROTATION / 4;
export const HOME_PHASE = TAU - .36*ROTATION;
// The fixed edge-on view receives both beams as the magnetic poles rotate.
export const HOME_VIEW = { ...DEFAULT_VIEW, angle: 90, tilt: 90, phase: HOME_PHASE };
const mix = (a, b, t) => a + (b - a) * t;
const ease = (a, b, p) => {
  const x = Math.max(0, Math.min(1, (p - a) / (b - a)));
  return x*x*(3-2*x);
};

// Dot product of the rotating magnetic pole with our sightline. The second
// pole is antipodal, a little weaker and broader than the first.
export function signal(phase, angle, tilt) {
  const a = angle*RAD, b = tilt*RAD;
  const d = Math.cos(a)*Math.cos(b) + Math.sin(a)*Math.sin(b)*Math.cos(phase);
  return ease(Math.cos(14*RAD), 1, d) + .72*ease(Math.cos(16*RAD), 1, -d);
}

// The large outflows follow the spin axis. Only the small magnetic
// caps travel around that axis and sweep the observer's sightline.
export function jetOnScreen({angle}) {
  return [0, -Math.sin(angle)];
}
export function poleOnScreen({angle, tilt, phase}) {
  return [Math.sin(phase)*Math.sin(tilt),
    Math.cos(phase)*Math.cos(angle)*Math.sin(tilt)-Math.sin(angle)*Math.cos(tilt)];
}

// Integral of a speed plateau, measured back from the end of the shot.
// Both ends join at equal velocity. No frame history is needed on a seek.
function sweep(p,a,b,c,d) {
  return integratedRamp(p,a,b) - integratedRamp(p,c,d) - .5*(c+d-a-b);
}
const shortest = a => Math.atan2(Math.sin(a),Math.cos(a));

// Distance along both jets in field coordinates. The leading shell clears the
// throat, the second tears through the close view, and the last catches
// the wind on the way out. Negative distances have yet to launch.
export function jetFronts(P) {
  return [(P-.277)*23, (P-.466)*14.5, (P-.672)*15.8];
}

// Gravity starts on the live instrument. Add a little spin as the field
// falls in, leaving the two live clocks untouched on a rewind. The long
// jets bend and retract first. The hot surface contracts last.
export function gatherPulsar(pose, progress) {
  if (!(progress > 0)) return pose;
  const p = Math.min(1, progress), pull = p*p;
  const scale = 1-.946*ease(.19,1,pull);
  const heat = ease(.18,.85,p);
  const turn = 1.68*p*pull;
  return {
    ...pose, size: pose.size*scale,
    phase: pose.phase+turn, flow: pose.flow+turn*.25,
    infall: [3.64*pull,4.7*pull,heat,scale],
    spark: 1.32*heat, birth: 1-ease(.91,1,p),
  };
}

export function pulsarPose(P, w, h, rect = [0,0,w,h], view = DEFAULT_VIEW) {
  const [x,y,width,height] = rect;
  const skim = ease(.284,.514,P) * (1-ease(.529,.913,P));
  const bank = ease(.293,.582,P) * (1-ease(.58,.924,P));
  const dock = ease(.882,1.2,P), u = Math.min(w,h);
  // Begin steering out of the bank while there is still lateral momentum.
  // The target is the observer's resting rectangle, independent of scroll.
  const arc = ease(.69,1.2,P);
  // Settle the sightline and magnetic inclination together. The .800 sweep
  // misses, then the next turn (.910) shines straight down the lens.
  const sightline = ease(.800,.907,P);
  const radius = Math.min(.415*height, .307*width);
  const squeeze = Math.exp(-Math.pow((P-.272)/.023,2));
  const rush = ease(.356,.515,P)*(1-ease(.515,.689,P));
  const size = u*(.309 + .38*skim - .111*squeeze + .154*rush);
  // Integrate in turns per unit of P. These two rates leave 2.478 turns
  // at the miss and 1.478 at the hit, counting back from HOME_PHASE.
  // The extra spin through the bank winds down before either sweep.
  const q = Math.min(1.2,P)-1.2;
  const landing = 4.7775*q;
  const coast = sweep(P,.313,.435,.73,1.02);
  const burst = sweep(P,.306,.425,.543,.700);
  const phase = HOME_PHASE + TAU*(landing + 7.215*coast + 9.06*burst) +
    ease(.69,.974,P)*shortest(view.phase-HOME_PHASE);
  // The plasma carries its own slower phase. It settles to the live
  // four-to-one ratio without snapping back when a pole completes a lap.
  const flow = DEFAULT_VIEW.flow + TAU*(landing/4 + 2.1*sweep(P,.26,.42,.83,1.14)) +
    ease(.34,1.16,P)*shortest((view.flow ?? DEFAULT_VIEW.flow)-DEFAULT_VIEW.flow);
  return {
    centre: [mix(w*.5+u*(.046*skim-.167*bank), x+width*.5, arc),
      mix(h*.5+u*(.113*skim-.159*bank), y+height*.5, arc)],
    size: mix(size, radius, dock), phase, flow, fronts: jetFronts(P),
    // Holding the horizon keeps the jets on the axis of the original funnels.
    angle: mix(71+7*skim, view.angle, sightline)*RAD,
    tilt: mix(DEFAULT_VIEW.tilt, view.tilt, sightline)*RAD,
    birth: ease(.249,.287,P), open: ease(.255,.427,P),
    close: skim, dock, spark: Math.exp(-Math.pow((P-.308)/.038,2)),
    bounds: [width,height],
  };
}
