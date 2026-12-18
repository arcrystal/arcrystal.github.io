import { cosmosRaw, HOLD } from '../lerp.js';
// Both sides of the landing use this pose. Angles are in radians except for the
// two observer controls, which are in degrees. Positive Z points at the viewer.
export const TAU = Math.PI * 2, RAD = Math.PI / 180;
export const DEFAULT_VIEW = { angle: 54, tilt: 54, phase: 1.14, playing: true };
export const ROTATION = TAU / 2.65;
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

export function pulsarPose(P, w, h, rect = [0,0,w,h], view = DEFAULT_VIEW, touch = false) {
  const [x,y,width,height] = rect;
  const skim = ease(.284,.514,P) * (1-ease(.529,.913,P));
  const bank = ease(.293,.582,P) * (1-ease(.58,.924,P));
  const dock = ease(.882,1.2,P), u = Math.min(w,h);
  // Approach the final box along its tangent. Chasing the moving box directly
  // would push the core down through the text, then yank it back up.
  const pin = touch ? HOLD.pinTouch : HOLD.pin;
  const travel = (1-cosmosRaw(P,pin))*(touch?3.6:4.8)*h;
  const t = Math.max(0,Math.min(1,(P-.882)/.318));
  const endY = y + height*.5 - travel*(1-t*t*t);
  const radius = Math.min(.415*height, .307*width);
  const squeeze = Math.exp(-Math.pow((P-.272)/.023,2));
  const size = u*(.309 + .38*skim - .111*squeeze);
  // Keep the lens moving into the scrolling illustration. The world turns
  // faster through the inside bend and coasts into the live rate at the end.
  const q = Math.min(1.2,P)-1.2;
  const spin = 9.8*q - 13.6*(1-ease(.266,.94,P));
  const phase = DEFAULT_VIEW.phase + spin + dock*Math.atan2(Math.sin(view.phase-DEFAULT_VIEW.phase),Math.cos(view.phase-DEFAULT_VIEW.phase));
  return {
    centre: [mix(w*.5+u*(.046*skim-.167*bank), x+width*.5, dock),
      mix(h*.5+u*(.113*skim-.159*bank), endY, dock)],
    size: mix(size, radius, dock), phase,
    angle: mix(71-22*skim+8*bank, view.angle, dock)*RAD,
    tilt: mix(54, view.tilt, dock)*RAD,
    roll: -.47-.34*skim+.59*bank,
    birth: ease(.249,.287,P), open: ease(.255,.427,P),
    close: skim, dock, spark: Math.exp(-Math.pow((P-.308)/.038,2)),
    bounds: [width,height],
  };
}
