import { INK_ASSEMBLY, TILE_FLOW_SPAN, assemblyTravel } from './ink-assembly.js';
// A tile carries a fixed quarter of its column's reserved square pigment.
// A folded sheet unfurls while it fills, then travels in the mixed assembly.
export const TILE_RESERVE = .30;
export const TILE_TRANSIT = .022;
export { TILE_FLOW_SPAN };
export const TILE_SEGMENTS = 32;
const clamp = x => Math.max(0, Math.min(1, x));
export function tileEase(x) {
  x = clamp(x);
  return x * x * x * (10 + x * (-15 + 6 * x));
}
export { assemblyTravel as tileTravel };
export function tileSchedule(square) {
  const timing=INK_ASSEMBLY.tiles[square];
  const join=timing.release+TILE_TRANSIT;
  // The charge is still mixed into the plume until a fold peels away.
  // Keep its flight asymmetric: some jets lunge, others turn slowly and
  // spend their momentum in the second half of the arc.
  const bias=.32*Math.sin(3.177*square+4.2*Math.sin(square*1.19));
  return {...timing,join,full:join+TILE_FLOW_SPAN,bias};
}
export const TILE_SCHEDULES = Array.from({ length: 64 }, (_, square) => tileSchedule(square));
export const TILE_FIRST_RELEASE = Math.min(...TILE_SCHEDULES.map(tile => tile.release));
export const TILE_FIRST_DOCK = Math.min(...TILE_SCHEDULES.map(tile => tile.dock));
export const TILE_FIRST_OUTLINE = Math.min(...TILE_SCHEDULES.map(tile => tile.outline));
export const TILE_LAST_DOCK = Math.max(...TILE_SCHEDULES.map(tile => tile.dock));
export function tileFormation(P,{join,depart,contact,outline,absorb,dock,bias=0}){
  const t=clamp((P-depart)/(contact-depart));
  const flight=assemblyTravel(t+bias*t*(1-t));
  const spread=assemblyTravel((P-contact)/(outline-contact));
  const cure=assemblyTravel((P-absorb)/(dock-absorb));
  const unfurl=tileEase((P-join)/(depart+.014-join));
  return {unfurl,flight,spread,cure};
}
export function tileTransfer(P, square) {
  const { release, join } = TILE_SCHEDULES[square];
  const withdrawn = tileEase((P - release) / TILE_FLOW_SPAN);
  const deposited = tileEase((P - join) / TILE_FLOW_SPAN);
  return { withdrawn, deposited, flowing: withdrawn - deposited };
}
export function plumeTileFraction(P, plumeId, file, white) {
  // a8 is the upper-left light square. Alternating rows select four of one pigment.
  const firstRow = (file + (white ? 0 : 1)) % 2;
  let removed = 0;
  for (let row = firstRow; row < 8; row += 2) {
    const square = row * 8 + file;
    removed += tileEase((P - TILE_SCHEDULES[square].release) / TILE_FLOW_SPAN);
  }
  return removed * .25;
}

// The material chart unfolds and reaches exactly the four straight
// square edges. This LUT normalizes its cross section to unit area at every
// stage, including the changing radius of the corner folds.
export const TILE_AREA_STEPS = 64;
function profileRadius(angle, shape) {
  const x = Math.abs(Math.cos(angle)), y = Math.abs(Math.sin(angle));
  return .5 * (1 + shape * (1 / Math.max(x, y) - 1));
}
export const TILE_RADII = Float32Array.from({ length: TILE_AREA_STEPS + 1 }, (_, k) => {
  const step = 2 * Math.PI / TILE_SEGMENTS, shape = k / TILE_AREA_STEPS;
  let area = 0;
  for (let i = 0; i < TILE_SEGMENTS; i++) area += .5 * Math.sin(step) * profileRadius(i * step, shape) * profileRadius((i + 1) * step, shape);
  return 1 / Math.sqrt(area);
});
export function tileAreaScale(shape, area) {
  const k = clamp(shape) * TILE_AREA_STEPS, lo = Math.floor(k);
  return Math.sqrt(Math.max(0,area)) * (TILE_RADII[lo] + (TILE_RADII[Math.min(TILE_AREA_STEPS, lo + 1)] - TILE_RADII[lo]) * (k - lo));
}

// During flight, the incoming material spreads into a porous veil. The
// polygon encloses the clear water between folds as well as the pigment.
// Area × mean thickness × concentration gives the original withdrawn volume.
export const TILE_THICKNESS = .075;
// The charging drop stays almost round. Extend its corners across the
// whole spreading interval, avoiding a second ease on the contact clock.
export function tileShape(deposited,flight,spread,unfurl=deposited){
  const round=tileEase(.07*deposited+.06*unfurl+.11*flight);
  return round+(1-round)*spread*(.67+.33*spread);
}
export function tilePoolSection(withdrawn,deposited,flight,spread,unfurl=deposited){
  if(withdrawn<=0)return {areaScale:0,thickness:0,shape:0};
  const shape=tileShape(deposited,flight,spread,unfurl);
  const concentration = .18 + .82 * Math.sqrt(withdrawn);
  // Compact the liquid as it leaves the inlet. The pool relaxes on
  // approach and spends its last depth on the four corners at contact.
  const rollOut=tileEase((flight-.69)/.31);
  const mound=deposited*(.093+.021*flight-.055*rollOut);
  // Interpolate the footprint rather than the height, so the area grows
  // steadily as the last turn climbs into the four corners.
  const thickness=1/((1-spread)/(.055+mound)+spread/TILE_THICKNESS);
  const area = withdrawn * TILE_THICKNESS / (concentration * thickness);
  return {areaScale:tileAreaScale(shape,area),thickness,shape};
}
