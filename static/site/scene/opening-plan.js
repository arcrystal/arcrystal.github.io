// An extra stretch of travel from the cover to the top of the first band.
// Keep the whole cover readable before take-off, even if the text wraps.
import { clamp01, smoothstep } from '../lerp.js';

// Keep the original writing speed. Reserve the last two seconds for the sketch.
const originalScreens = touch => touch ? 3.9 : 6;
export const openingScreens = touch => touch ? 4.41 : 6.3;
export function openingPhase(travel, lead, touch) {
  const ratio=openingScreens(touch)/originalScreens(touch);
  const raw=ratio*travel;
  // Match the incoming speed, coast through a short deceleration, then
  // carry the underline into the rail of the drawing.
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
  // Finish the handoff by then. The grid keeps moving with the page.
  const p = openingPhase(travel,lead,touch);
  const ease = (a,b) => smoothstep((p - a) / (b - a));
  const d = Math.max(0,y);
  return {
    phase:p,
    cover: 1 - ease(.003, .046),
    // Shade the menu before the reel crosses it. Let the shade dissolve
    // as the white paper reaches the navigation.
    shade: ease(.04,.078) * (1 - ease(.841,.873)),
    night: ease(.058,.074) * (1 - ease(.85,.861)),
    // Release the pinned grid to page scroll at unit velocity.
    shift: -.965 * d*d / (d + .038*h) * ease(.718,.818),
    title: ease(.893,.958),
    body: ease(.893,.958),
    sketch: ease(.794,.919),
    rail: ease(.838,.943),
    train: ease(.818,.988),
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
  const through=smoothstep((p-.068)/.101);
  return [
    dial[0]+(w/2-dial[0])*centre,
    dial[1]+(h/2-dial[1])*centre,
    start*Math.pow(.665*Math.min(w,h)/(sealRadius*start),zoom)*(1.+through*1.03),
    -.308*Math.sin(Math.PI*smoothstep(p/.111)),
  ];
}

// Push through the print, skim along the folds and follow the
// passing twist to the point of the pen.
export function ribbonCamera(p,w,h,dial) {
  const ease=(a,b)=>smoothstep((p-a)/(b-a));
  const side=Math.min(w,h), portrait=1-smoothstep((w/h-.52)/.64);
  const reel=reelView(p,w,h,dial);
  const radius=reel[2]*sealRadius/side;
  const lift=ease(.103,.198), turn=ease(.138,.244), close=ease(.226,.362);
  const roll=reel[3]-.238*lift-.105*turn-.127*close;
  const yaw=.083*lift+.316*turn-.399*close;
  const pitch=-.114*lift+.215*turn-.101*close;
  const f=2.07+.23*lift;
  const span=(1-lift)/radius+lift*(1.157+.39*turn+.68*close-portrait*.244);
  return {
    lens:[f,span*f,Math.cos(yaw),Math.sin(yaw)],
    aim:[.194*lift-.538*turn+.344*close,-.091*lift+.101*turn-.01*close,pitch,roll],
    frame:[(reel[0]-w/2)/side,(reel[1]-h/2)/side,Math.min(.876*w/side,1.20*h/side),0],
  };
}
