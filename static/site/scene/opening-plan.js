// An extra stretch of travel from the cover to the top of the first band.
// Keep the whole cover readable before take-off, even if the text wraps.
import { clamp01, smoothstep } from '../lerp.js';

// Reserve the additional travel for the signed letter to open into the page.
const originalScreens = touch => touch ? 3.9 : 6;
export const openingScreens = touch => touch ? 5.1 : 7.2;
export function openingPhase(travel, lead, touch) {
  const ratio=openingScreens(touch)/originalScreens(touch);
  const raw=ratio*travel;
  // Match the incoming speed, coast through a short deceleration, then
  // spend the rest of the distance on drawing the letter out of its envelope.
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
    night: ease(.056,.116) * (1 - ease(.907,.954)),
    // Release the pinned letter to page scroll at unit velocity.
    shift: -.965 * d*d / (d + .038*h) * ease(.718,.818),
    signed: ease(.952,.974),
    title: ease(.911,.958),
    body: ease(.911,.958),
    ink: ease(.919,.988),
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

// Follow the lifted edge along one turn of the silk. Looking along
// the coil makes a loop like the one the pen is about to write. The
// camera banks into the angle of the nib as the coil draws tight.
export function ribbonCamera(p,w,h,dial) {
  const ease=(a,b)=>smoothstep((p-a)/(b-a));
  const side=Math.min(w,h), portrait=1-smoothstep((w/h-.52)/.64);
  const reel=reelView(p,w,h,dial);
  const radius=reel[2]*sealRadius/side;
  const lift=ease(.094,.19), turn=ease(.106,.231), unwind=ease(.217,.364);
  const loop=turn-unwind;
  const roll=reel[3]-.142*lift+.585*ease(.128,.235)-.913*ease(.194,.346);
  const yaw=.09*lift+1.181*turn-1.165*unwind;
  const pitch=-.058*lift+.151*turn-.093*unwind;
  const f=1.96+.18*loop;
  // The arch clears the page header on wide screens. Portrait can
  // fill the short axis without competing with the top or bottom UI.
  const arch=ease(.168,.224)*(1-ease(.246,.31));
  const distance=1.5+.91*loop-.53*ease(.218,.303)+.94*unwind
    +.285*arch*(1-portrait)+portrait*(.061-.25*turn+.29*unwind);
  const span=(1-lift)/radius+lift*distance;
  return {
    lens:[f,span*f,Math.cos(yaw),Math.sin(yaw)],
    aim:[-.058*lift+.168*turn-.11*unwind,-.415*lift+.305*turn+.11*unwind,pitch,roll],
    frame:[(reel[0]-w/2)/side,(reel[1]-h/2)/side,Math.min(.876*w/side,1.20*h/side),0],
  };
}
