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
    // The approaching reel is still pale over the menu. Keep dark ink
    // until the gap in the seal reaches it, then follow the rising sky.
    shade: ease(.046,.097) * (1 - ease(.841,.873)),
    tone: ease(.09,.135) * (1 - ease(.851,.88)),
    night: ease(.106,.119) * (1 - ease(.85,.861)),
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

// The gap between gold and ivory stays on the near side of the barrel.
// Orbit through it to see down the axis, then leave through that same
// side ahead of the seam. Distances are in printed seal radii.
export function ribbonCamera(p,w,h,dial) {
  const ease=(a,b)=>smoothstep((p-a)/(b-a));
  const side=Math.min(w,h), portrait=1-smoothstep((w/h-.52)/.64);
  const reel=reelView(p,w,h,dial);
  const radius=reel[2]*sealRadius/side;
  const lift=ease(.102,.202), turn=ease(.131,.231), exit=ease(.249,.352);
  const roll=reel[3]-.254*lift-(.392+.15*portrait)*ease(.189,.29)+(.176+.15*portrait)*ease(.287,.351);
  const yaw=1.476*(turn-exit);
  const pitch=-.082*lift+.056*turn+.026*exit;
  const f=2.07-1.03*lift+.23*portrait*turn+(1.26-.23*portrait)*exit;
  const d=(1-lift)*f/radius+lift*(1.43+.114*portrait+1.48*exit);
  const target=.42*lift-2.73*ease(.169,.318);
  return {
    lens:[f,d,Math.cos(yaw),Math.sin(yaw)],
    aim:[target,.067*lift-.062*turn-.005*exit,pitch,roll],
    frame:[(reel[0]-w/2)/side,(reel[1]-h/2)/side,Math.min(.876*w/side,1.20*h/side),0],
  };
}
