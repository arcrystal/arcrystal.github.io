// An extra stretch of travel from the cover to the top of the first band.
// Keep the whole cover readable before take-off, even if the text wraps.
import { clamp01, smoothstep } from '../lerp.js';

// Reserve the additional travel for the flight out of the finished word.
const originalScreens = touch => touch ? 3.9 : 6;
export const openingScreens = touch => touch ? 5.1 : 7.2;
export function openingPhase(travel, lead, touch) {
  const ratio=openingScreens(touch)/originalScreens(touch);
  const raw=ratio*travel;
  // Match the incoming speed, coast through a short deceleration, then
  // spend the rest of the distance on the type and the printed wave.
  const x=ratio*clamp01(travel+lead*smoothstep((raw-.74)/(ratio*.925-.74)));
  const slope=(1-.78)/(ratio-.78);
  const coast=Math.min(.08,Math.max(0,x-.74));
  return clamp01(x-(1-slope)*(coast*coast/.16+Math.max(0,x-.82)));
}
export function openingProgress(y, top, height) {
  return clamp01(1 - y / (top - Math.max(0, height)));
}
export function openingPose(travel, y, h, lead = 0, touch = false) {
  // A direct link stops one header's scroll padding before the origin.
  // Finish writing by then. The paper keeps moving with the page.
  const p = openingPhase(travel,lead,touch);
  const ease = (a,b) => smoothstep((p - a) / (b - a));
  const d = Math.max(0,y);
  return {
    phase:p,
    cover: 1 - ease(.003, .046),
    // Change the navigation ink before the reel crosses behind it.
    night: ease(.056,.116) * (1 - ease(.904,.945)),
    // Let the strip rise beneath the lettering, then release it to page scroll
    // with unit velocity. The type and the target share this translation.
    shift: -.965 * d*d / (d + .038*h) * ease(.718,.818),
    title: ease(.94,.958),
    body: ease(.917,.993),
    ink: ease(.982,.999),
    caption: ease(.116,.176) * (1 - (h < 680 ? ease(.588,.643) : ease(.696,.761))),
  };
}

// Use the same optical centre and radius for the six printed stripes and
// their 3D counterparts. The arbitrary unit of length is one radius.
export const sealRadius=218;
export function reelView(p,w,h,dial) {
  const centre=smoothstep((p-.021)/.092);
  const zoom=smoothstep((p-.031)/.134);
  const start=dial[2]/500;
  return [
    dial[0]+(w/2-dial[0])*centre,
    dial[1]+(h/2-dial[1])*centre,
    start*Math.pow(.665*Math.min(w,h)/(sealRadius*start),zoom),
    -.308*Math.sin(Math.PI*smoothstep(p/.111)),
  ];
}

// Match the paper while the six stripes peel free. Follow the fold
// to the right, bank across the weave and ease back for the loose ends.
export function ribbonCamera(p,w,h,dial) {
  const ease=(a,b)=>smoothstep((p-a)/(b-a));
  const side=Math.min(w,h);
  const reel=reelView(p,w,h,dial);
  const radius=reel[2]*sealRadius/side;
  const lift=ease(.094,.186), approach=ease(.153,.255);
  const release=ease(.248,.402);
  const yaw=-.96*approach+1.38*release;
  const roll=reel[3]-.23*lift+.57*approach-.53*release;
  const pitch=.37*lift-.73*approach+.48*release;
  const f=1.58-.37*approach+.42*release;
  const span=(1-lift)/radius+lift*(1.47-.61*approach+1.16*release);
  return {
    lens:[f,span*f,Math.cos(yaw),Math.sin(yaw)],
    aim:[-.29*lift+.67*approach-.44*release,-.334*lift+.337*approach,pitch,roll],
    frame:[(reel[0]-w/2)/side,(reel[1]-h/2)/side,Math.min(.876*w/side,1.20*h/side),0],
  };
}
