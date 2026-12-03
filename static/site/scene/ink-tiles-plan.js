// A tile carries a fixed quarter of its column's reserved square pigment.
// A folded sheet starts traveling before its last incoming pigment arrives.
export const TILE_RESERVE = .30;
export const TILE_TRANSIT = .022;
export const TILE_FLOW_SPAN = .077;
export const TILE_SEGMENTS = 32;
const clamp = x => Math.max(0, Math.min(1, x));
export function tileEase(x) {
  x = clamp(x);
  return x * x * x * (10 + x * (-15 + 6 * x));
}
// Integrate a smooth acceleration at either end, leaving a broad cruise
// through the longer middle flights. The speed and acceleration both vanish
// at a dock, while a late square remains in visible motion near the board.
export function tileTravel(t) {
  t=clamp(t);
  const ramp=.24;
  const distance=Math.min(t,1-t);
  const u=distance/ramp;
  const traveled=(distance<ramp?ramp*u*u*u*(1-.5*u):distance-.5*ramp)/(1-ramp);
  return t<.5?traveled:1-traveled;
}
export function tileSchedule(square) {
  const file = square % 8, row = square >> 3;
  // Near the middle first, with a permutation that breaks runs of neighbouring squares.
  const distance = (Math.abs(file - 3.5) + Math.abs(row - 3.5) - 1) / 6;
  const order = .48 * distance + .52 * ((square * 37 + 19) % 64) / 63;
  const release = .751 + .105 * order;
  const join = release + TILE_TRANSIT, full = join + TILE_FLOW_SPAN;
  const variation = ((square * 11) % 7) / 6;
  const depart = join + .007 + .005 * variation;
  // Each ribbon reaches its board plane while it is still a narrow sheet.
  // The late central washes spread under the incoming ranks.
  const center = clamp(1-Math.max(Math.abs(row-3.5)-.5,Math.abs(file-3.5)-1.5)/2);
  const nearContact=depart+.055+.006*distance+.009*variation;
  const contact=nearContact+center*(1.013+.030*variation-nearContact);
  const outline=contact+.027+.006*variation;
  const absorb=outline+.014+.009*(1-variation);
  const dock=absorb+.033+.012*variation;
  return {release,join,full,depart,contact,outline,absorb,dock};
}
export const TILE_SCHEDULES = Array.from({ length: 64 }, (_, square) => tileSchedule(square));
export const TILE_FIRST_DOCK = Math.min(...TILE_SCHEDULES.map(tile => tile.dock));
export const TILE_FIRST_OUTLINE = Math.min(...TILE_SCHEDULES.map(tile => tile.outline));
export const TILE_LAST_DOCK = Math.max(...TILE_SCHEDULES.map(tile => tile.dock));
export function tileFormation(P,{depart,contact,outline,absorb,dock}){
  const flight=tileTravel((P-depart)/(contact-depart));
  const spread=tileEase((P-contact)/(outline-contact));
  const cure=tileEase((P-absorb)/(dock-absorb));
  return {flight,spread,cure};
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
export function tilePoolSection(withdrawn, deposited, flight, spread) {
  if (withdrawn <= 0) return { areaScale: 0, thickness: 0 };
  const shape = tileEase(.22*deposited+.13*flight+.65*spread);
  const concentration = .18 + .82 * Math.sqrt(withdrawn);
  // The stalled front stacks into a thick pool on contact. Its volume
  // then feeds the expanding face, reaching unit area at full spread.
  const thickness = .055 + .020 * shape + .12*flight*(1-spread);
  const area = withdrawn * TILE_THICKNESS / (concentration * thickness);
  return { areaScale: tileAreaScale(shape, area), thickness };
}
