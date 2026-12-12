import { INK_ASSEMBLY, assemblyTravel } from './ink-assembly.js';
// A tile carries a fixed quarter of its column's reserved square pigment.
// A folded sheet unfurls while it fills, then travels in the mixed assembly.
export const TILE_RESERVE = .30;
export const TILE_TRANSIT = .022;
export const TILE_FLOW_SPAN = .109;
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
  return {...timing,join,full:join+TILE_FLOW_SPAN};
}
export const TILE_SCHEDULES = Array.from({ length: 64 }, (_, square) => tileSchedule(square));
export const TILE_FIRST_RELEASE = Math.min(...TILE_SCHEDULES.map(tile => tile.release));
export const TILE_FIRST_DOCK = Math.min(...TILE_SCHEDULES.map(tile => tile.dock));
export const TILE_FIRST_OUTLINE = Math.min(...TILE_SCHEDULES.map(tile => tile.outline));
export const TILE_LAST_DOCK = Math.max(...TILE_SCHEDULES.map(tile => tile.dock));
export function tileFormation(P,{join,depart,contact,outline,absorb,dock}){
  const flight=assemblyTravel((P-depart)/(contact-depart));
  const spread=tileEase((P-contact)/(outline-contact));
  const cure=tileEase((P-absorb)/(dock-absorb));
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
// Pigment collects into a readable wafer in open water. Contact finishes
// the corners and redistributes the small remaining mound into the face.
export function tileShape(deposited,flight,spread,unfurl=deposited){
  return tileEase(.55*deposited+.30*unfurl+.07*flight+.08*spread);
}
export function tilePoolSection(withdrawn,deposited,flight,spread,unfurl=deposited){
  if(withdrawn<=0)return {areaScale:0,thickness:0,shape:0};
  const shape=tileShape(deposited,flight,spread,unfurl);
  const concentration = .18 + .82 * Math.sqrt(withdrawn);
  // The stalled front stacks into a thick pool on contact. Its volume
  // then feeds the expanding face, reaching unit area at full spread.
  const thickness = .055 + .020 * shape + .017*flight*flight*(1-spread);
  const area = withdrawn * TILE_THICKNESS / (concentration * thickness);
  return {areaScale:tileAreaScale(shape,area),thickness,shape};
}
