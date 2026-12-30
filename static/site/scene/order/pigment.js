// Finite supplies in world space. A strip is a continuous population of
// parcels, labelled by (u,v) on a folded surface. Each label belongs to
// exactly one source and, for captured material, one receiver. Neither
// visibility nor tessellation is an input to the transport.
import { TALL } from '../staunton.js';
import { inkSeconds, inkTime, formationElapsed, formationTime, ORDER_SCENE } from '../../lerp.js';
import { ease, clamp, random, mix, leads, authoredPose, glide, BED } from './passage.js';
import { inlets, flanks } from './currents.js';

const { cos, sin, hypot, min, max, PI } = Math;
const { queen, assembly } = ORDER_SCENE;

// Shot marks for the first departure and last delivery, in scene time.
// Keep intake intervals fixed on the formation clock so a change in
// playback speed cannot move an earlier plume.
const intakeCues = {
  '#e5': [1.806, 4.34],
  e2: [2.424, 4.17], h8: [3.14, 4.78], g1: [3.86, 5.47],
  c7: [4.77, 6.92], f1: [5.87, 8.08], d8: [6.91, queen],
  b1: [7.91, 10.83], b8: [8.99, 11.29], e1: [10.02, 11.65],
};

const destination = o => (o.tile ? '#' : '') + o.id;

// All the arms of one inlet share an invertible clock. Keep that
// clock running after the last arrival so the rolls inside the piece
// carry on through the flyby. The outer ranks work back from seating.
function schedule(r) {
  const cue = intakeCues[destination(r.o)];
  const first = min(...r.folds.map(f => f.depart));
  const rate = cue ? (inkSeconds(r.last) - inkSeconds(first)) / (formationElapsed(cue[1]) - formationElapsed(cue[0])) : 1;
  const origin = cue ? formationElapsed(cue[0]) - inkSeconds(first) / rate : formationElapsed(r.stop) - inkSeconds(r.stop);
  r.clock = { origin, rate, advance: cue ? 0 : r.o.advance };
  for (const f of r.folds) f.clock = r.clock;
}

// The named intakes keep their cues. Let the remaining currents catch
// up with their earlier landings between the queen and the first tile.
const catchUpEnd = assembly + .6;
const supplyTime = (t, advance) => advance ? t + advance * glide(queen, catchUpEnd, t) : t;

export function flowAt({ clock: { origin, rate, advance } }, t) {
  return inkTime((formationElapsed(supplyTime(t, advance)) - origin) * rate);
}

export function sceneAt({ clock: { origin, rate, advance } }, local) {
  const at = formationTime(origin + inkSeconds(local) / rate);
  if (!advance || at <= queen) return at;
  if (at >= catchUpEnd + advance) return at - advance;
  // Only the eased interval needs a numerical inverse.
  let lo = max(queen, at - advance), hi = min(catchUpEnd, at);
  for (let i = 0; i < 38; i++) {
    const t = (hi + lo) / 2;
    if (supplyTime(t, advance) < at) lo = t;
    else hi = t;
  }
  return (lo + hi) / 2;
}

// Depth of each local inventory along the channel. The drift gives the
// initial offset of the plume from its bed, and the interval over which
// the current carries it home. Photographic jets use absolute positions.
const currents = {
  1: { depth: 6 },
  2: { depth: 5.1 },
  3: { depth: 4.68, drift: [3.50, 5.47, -.83, 0, .34] },
  4: { depth: 2.90, drift: [4.45, 7.02, 2.87, .76, -1.16] },
  5: { depth: 1.87, drift: [4.55, 7.96, 1.69, 2.16, 1.47] },
  6: { depth: 1.20, drift: [6.08, queen, -.93, .67, .72] },
  7: { depth: 0, drift: [7.36, 10.63, -2.31, -.68, 4.56] },
  8: { depth: 0, drift: [7.97, 10.82, -2.11, 2.09, 1.29] },
  9: { depth: 0 },
};

// Centre, half length, inclination, optional drift (begin, end, dx, dy, dz).
// Outside the flight, matching centres of the same colour share a roll.
// The caps are the submerged tips of the columns from Photography.
function cap(i, radius, tilt, drift) {
  const [, , x, z] = leads[i];
  return [x, 1.34, z, radius, tilt, drift, i];
}
// Neighbouring clouds overlap in space. Each has its own inventory
// and moves on the clock of a single piece all the way to the fork.
const west = cap(2, 0.64, -0.25, flanks[0]);
const east = cap(3, 0.73, 0.68, flanks[1]);
const pawnBed = [1.75, -1.81, 9.64, 1.05, -0.71];
const crest = [4.74, 3.22, 10.63, 1.72, 0.77];
const pool = [-1.19, -1.63, 3.72, 1.74, 0.36];
const eddy = [-0.95, 2.51, 3.62, 1.64, 0.52];
const high = [0.643, 4.364, -3.186, 1.992, -0.86];
const low = [2.789, 1.898, -4.962, 2.324, 0.27];
// Once the two photographic jets break, let their tips drift into
// the channel so the slower withdrawal stays in view on narrow screens.
const beds = {
  e5: [cap(0, 0.72, 0.24, [2.42, 3.42, 1.76, -.38, -.61]), [-3.72, -0.73, 10.78, 2.16, 0.95], [-2.44, -2.16, 8.44, 1.73, -0.33], east],
  e2: [
    cap(1, 0.71, 0.19, [2.63, 3.84, .78, -.33, -.41]),
    [0.56, 1.07, 11.23, 0.49, 0.06, null, -1, 2],
    pawnBed,
    crest,
    [1.05, 3.06, 9.1, 1.64, -0.12],
  ],
  h8: [
    [1.45, 3.12, 9.93, 1.88, 0.74],
    [4.19, 0.41, 7.89, 1.66, -0.49],
    [4.97, 3.72, 8.48, 2.24, 0.17],
    [1.25, 0.82, 8.91, 1.63, 0.94],
    [5.54, 2.43, 7.19, 1.79, 1.13],
    crest,
  ],
  g1: [
    [5.52, 4.92, 9.24, 1.94, -0.58],
    [7.89, 2.14, 10.33, 2.37, -0.94],
    [7.18, 0.36, 7.38, 1.71, -0.17],
    [4.75, 4.48, 7.19, 2.05, 0.18],
    [7.42, 4.7, 6.92, 2.06, 1.03],
    [6.42, 0.68, 10.8, 1.64, 0.28],
  ],
  c7: [
    [0.58, 3.06, 6.11, 1.72, 0.78],
    [2.86, 0.36, 5.53, 1.69, -0.45],
    [-1.73, 2.4, 6.06, 1.47, -1.17],
    [-0.37, 4.66, 5.74, 1.67, 0.07],
    [1.35, -0.42, 6.11, 1.46, 0.94],
  ],
  d8: [
    [-3.9, 0.36, 2.42, 1.73, -0.65],
    [1.87, 0.79, 3.45, 1.85, 0.08],
    pool,
    eddy,
    [-1.42, -1.94, 4.81, 1.84, -0.98],
    [-3.75, 1.64, 4.59, 1.70, 0.18],
  ],
  f1: [
    pool,
    eddy,
    [-1.24, 0.33, 5.22, 1.49, 0.85],
    [0.94, -1.26, 4.76, 1.36, 0.41],
    [2.31, 1.36, 2.93, 1.67, -0.72],
  ],
  c8: [
    [-14.76, -4.78, -5.12, 2.59, 0.32],
    [-15.47, 0.21, -7.72, 3.25, 1.31],
    [-12.56, -6.1, -7.81, 2.51, -0.52],
    [-13.59, -1.32, -6.84, 2.38, 0.09],
    [-17.28, -3.57, -2.81, 1.57, -0.72],
  ],
  e1: [
    [.065, -1.01, -.59, 1.56, .691, [6.54, 11.76, -2.1645, 0.296, 2.2052]],
    // Keep the upper roll ahead of the camera as it lifts between
    // the knights. Its two outgoing sheets used to cross the lens.
    [-.28, 2.37, -.68, 1.63, .72, [6.83, 12.21, -2.26, .84, -1.16]],
    high,
    low,
    [-1.122, -1.65, -4.727, 1.56, -0.11],
    [-1.035, 2.4, -5.101, 1.478, -1.17],
  ],
  b8: [
    [-3.661, -0.354, -6.024, 2.977, 0.67],
    [-4.222, 7.162, -7.683, 3.606, 0.23],
    [-1.136, .34, -1.73, 2.08, 1.208, [6.97, 12.29, -4.32, -1.24, 2.20]],
    [-1.916, -2.28, -7.457, 2.746, 0.11],
    [-1.922, 5.692, -4.889, 3.258, -0.45],
    [-4.143, 2.854, -8.196, 2.613, 0.57],
    [-4.503, 3.482, -6.231, 3.291, -1.23],
    [-1.666, -2.315, -6.03, 2.671, -0.48],
    [-2.667, 4.041, -4.999, 2.688, 1.31],
    [-5.003, -2.728, -6.835, 3.25, 0.7],
    [-3.704, 4.703, -6.536, 2.737, -0.58],
    [-2.472, -2.083, -8.39, 3.176, -0.25],
  ],
  b1: [
    [3.721, -0.987, -3.534, 2.963, 0.23],
    [2.068, 4.264, -2.676, 2.756, -0.86],
    [2.587, 0.688, -4.052, 1.984, -0.45],
    [1.404, -2.552, -2.964, 2.822, 0.37],
    [0.659, 4.774, -3.934, 3.038, 0.31],
    low,
    [3.704, -1.187, -6.109, 2.971, 1.22],
    high,
  ],
};

// Cross-currents in seed order. Each row gives the receiving square
// (a # marks the tile itself), draw order and relative pull, then the
// centre, radius, tilt, bearing and optional curl and drift.
// A [radius, reach] pair draws a longer lip back around the preceding
// bend. It drifts with the rest of the receiving bank and only begins
// withdrawing when that bank does. Both dimensions are in board squares.
const tributaries = [
  // The dive and the outside of the low bend under the pawn.
  ['#e5', 0.42, 1, -3.68, 1.96, 12.18, 1.91, 0.55, -0.39, 5.55],
  ['#e5', 0.26, 1, -1.16, 0.47, 10.98, 1.01, -0.17, 1.33, 4.61],
  ['g1', 0.15, 2.13, 4.41, 3.61, 7.97, 1.72, 0.08, -1.68, 0.78],
  ['g1', 0.15, 1, 6.94, -0.93, 11.68, 1.7, 0.08, -0.95],
  ['g8', 0.16, 1, 26.62, -0.79, -0.95, 4.14, -1.08, 0.57],
  // The climb past the rook and around the knight.
  ['g1', 0.36, 3, 4.85, 3.13, 9.92, 1.35, 0.3, 0.12, 2.41],
  ['g1', 0.54, 1, 3.58, 3.8, 7.47, 1.62, -0.43, -0.65],
  ['d8', 0.12, 1, -2.7, -0.59, 4.41, 1.87, -0.53, 0.72],
  ['d8', 0.25, 1, -1.78, 2.39, 3.68, 1.98, 0.29, -0.12],
  ['g1', 0.59, 1, 4.32, 0.43, 7.32, 1.51, 0.43, 0.28],
  // Cross below the bishop and turn up behind the queen.
  ['d8', 0.75, 7.71, -2.05, 2.52, 4.75, 1.79, -2.06, 0.4, 0.86],
  ['f1', 0.85, 1, -1.17, -1.43, 3.28, 1.7, 0.18, 0.56],
  ['f1', 0.47, 1, 4.12, 2.73, 4.27, [2.04, 4.45], 0.092, 0.199],
  ['b8', 0.53, 0.41, -5.1, 3.38, -3.58, [2.74, 6.58], 0.519, -0.508, 2.04],
  ['c8', 0.75, 3.8, -15.73, -0.66, -4.58, 2.59, -2.25, -0.06, 1.01],
  // Deep water behind the two rising knights.
  ['c8', 0.86, 1, -17.84, -5.78, -6.36, 3.33, 1.23, 0.68],
  ['b8', 0.44, 1.7, -2.118, 3.645, -5.335, 2.076, -0.42, -0.9, 1.7],
  ['b8', 0.45, 1.3, -1.898, -2.048, -5.566, 2.39, -0.38, -1.8, 2.13],
  ['b8', 0.37, 1, -1.099, 5.933, -7.683, 4.019, 1.01, 0.93],
  ['g8', 0.52, 1, 21.09, -3.16, -9.65, 4.82, -0.14, -0.42],

  ['e2', 0.38, 5.8, -0.92, -1.52, 7.61, 1.22, -0.82, 0.3, null, [2.61, 4.35, -0.4366, -0.4995, 0.1739]],
  ['e2', 0.72, 8.1, 5.01, -0.87, 10.82, 1.27, -0.39, -0.73, 3.65],
  ['h8', 0.22, 2.04, 0.68, 2.24, 9.19, 1.74, 0.27, -0.51],
  ['h8', 0.06, 1, 1.13, -0.79, 9.21, 1.76, 0.18, -0.27],
  ['c7', 0.557, 3.76, 2.16, 1.54, 5.84, 1.41, -0.288, 0.724, 0.73],
  ['h8', 0.52, 2.7, 3.88, 3.73, 10.4, 1.54, -2.81, -0.86, 2.66],
  ['h8', 0.83, 4, 3.96, 2.67, 7.92, 1.67, 0.33, -0.83, 1.14],
  ['b1', 0.11, 0.38, 2.4, 4.209, -4.518, 2.814, 0.73, 0.21],
  ['b1', 0.07, 0.43, 3.777, 0.87, -4.267, 3.005, -0.36, 0.31],
  ['c7', 0.48, 1, 4.67, 3.91, 3.74, [1.42, 4.88], 0.22, 0.192],
  ['e1', 0.77, 1, -5.56, 1.62, -0.43, [1.94, 5.8], 0.212, -0.624],
  ['a1', 0.85, 1, -23.14, -6.24, -4.37, 3.53, 0.24, 0.36],
  ['e1', 0.18, 1, 0.653, -1.95, -5.672, 1.665, -0.43, 0.28],
  ['c7', 0.91, 6.2, 2.30, 1.99, 8.43, 1.79, 0.36, -2.34, 2.85],
  ['c7', 0.94, 1, -1.67, 2.35, 6.68, 1.55, 0.34, 0.67],
  ['e1', 0.81, 4, -1.131, -1.16, -3.299, 1.095, 0.66, -0.72, 5.26],
  ['b1', 0.71, 1, 2.481, -1.842, -5.606, 2.664, 0.92, 0.32],
  ['b1', 0.53, 1, 0.626, 4.746, -5.258, 2.432, 0.81, -1.3, 0.98],
  ['b1', 0.8, 1.34, 1.428, 2.662, -4.215, 2.125, -0.81, 0.19, 2.1],
  ['b1', 0.25, 0.42, 2.392, 3.9, -2.683, 2.706, -1.13, 0.42],

  // The second set of rolls winds across the first.
  ['#e5', 0.64, 1, -3.42, 1.75, 10.21, 1.86, 0.57, 0.18, 5.51],
  ['d8', 0.07, 1, -0.86, 3.7, 5.41, 2.21, -0.27, 0.61],
  ['#e5', 0.83, 1, -1.76, -0.6, 9.04, 1.11, 0.47, 1.09, 4.7],
  ['g1', 0.41, 1, 6.41, 2.91, 11.48, 1.67, -0.84, 0.48],
  ['d8', 0.34, 1, .65, 1.65, 3.74, 1.68, -1.18, -0.77, null, [6.08, 8.16, -.52, 1.13, -.85]],
  ['g1', 0.88, 2.2, 6.46, 3.34, 8.09, 1.63, 0.87, -0.04, 2.23],
  ['g8', 0.35, 1, 22.12, 1.18, 3.81, 2.85, -0.51, 0.73],
  ['g1', 0.69, 9.2, 5.87, 3.92, 9.68, 1.52, 0.66, 0.14, 4.58],
  ['d8', 0.56, 3.4, -2.13, -0.52, 4.35, 1.67, 0.79, 0.72, 5.65],
  ['d8', 0.4, 2, -2.69, 0.72, 2.69, 1.78, -0.39, 1.24, 1.6],
  ['f1', 0.84, 3, 3.93, 1.89, 2.48, [1.94, 5.13], 0.175, 0.397, 0.29],
  ['f1', 0.64, 3.5, 1.13, 0.54, 3.94, 1.58, -1.76, 0.85, 5.41],
  ['d8', 0.76, 4.5, -2.69, 1.22, 3.45, 1.57, -0.21, 2.92, 3.93],
  ['c8', 0.56, 3.8, -13.38, -2.84, -4.69, 1.54, -2.2, -0.22, 5.48],
  ['c8', 0.77, 1, -14.26, -1.62, -6.52, 2.01, 0.33, 0.42],
  ['b8', 0.62, 1.05, -2.734, -2.409, -6.347, 2.58, -2.19, 0.88, 3.25],
  ['b8', 0.67, 1.52, -2.532, 3.232, -4.237, 2.092, 0.04, 1.3, 3.53],
  ['b8', 0.27, 1, -3.82, .27, -2.08, 2.43, -0.61, 0.51],
  ['b8', 0.56, 1, -0.501, 2.217, -7.933, 3.862, 0.49, -0.86],
  ['g8', 0.81, 1, 22.48, -5.85, -7.66, 5.35, 0.71, 0.32],

  ['e2', 0.3, 1, 2.4, 4.22, 11.17, 1.29, -0.63, 0.84, null, [2.21, 3.95, 0.6105, 0.4884, -0.1184]],
  ['c1', 0.12, 1, -22.06, -4.89, 3.26, 2.96, 0.46, -0.5],
  ['h8', 0.45, 1, 1.72, 1.54, 7.93, 1.47, -0.27, 0.72],
  ['h8', 0.36, 1, 1.56, 3.61, 10.97, 1.67, -0.92, 0.19],
  ['e2', 0.9, 5, 5.75, -1.94, 10.18, 1.17, 0.47, -0.52, 3.41],
  ['h8', 0.73, 6.35, 1.75, 2.88, 9.73, 1.87, -2.97, 2.39, 2.54],
  ['h8', 0.86, 1, 5.39, 3.21, 8.5, 1.84, 0.22, -0.48],
  ['b1', 0.21, 1, 3.615, 2.653, -3.815, 2.424, 1.18, 0.28],
  ['b1', 0.18, 0.22, -4.46, -0.36, -1.96, [2.51, 5.99], 0.19, -0.58],
  ['c7', 0.51, 3, 0.78, 3.14, 5.51, 1.95, -0.64, -1.68, 2.14],
  ['e1', 0.32, 1, -5.19, -1.37, 0.67, [1.77, 5.3], 0.29, -0.344],
  ['a1', 0.92, 1, -23.48, -2.74, -1.82, 3.37, -1.08, 0.32],
  ['e1', 0.63, 5, -1.226, 1.71, -3.489, 1.013, 1.08, 0.2, 3.29],
  ['c7', 0.69, 4.6, 2.04, 0.44, 7.1, 1.54, 1.16, 2.01, 3.92],
  ['b1', 0.47, 1.41, -0.15, 2.03, -4.2, 2.65, -0.77, 0.16, 2.42, [8.39, 10.19, 1.86, -.73, .27]],
  ['e1', 0.47, 2.5, -0.713, -0.41, -3.176, 0.945, -1.12, -1.38, 5.42],
  ['e1', 0.9, 1, 2.654, 2.49, -4.496, 2.062, 0.82, -0.39],
  ['b1', 0.72, 1, 2.303, -1.533, -2.446, 2.888, 0.52, -0.22],
  ['b1', 0.39, 0.56, 2.992, 4.109, -7.175, 4.042, 0.35, 0.89],
  ['b1', 0.93, 1.33, 0.926, 0.169, -3.49, 1.901, -2.88, -1.19, 4.77],
];

// The fourfold stock includes the material outside the flight. Four
// of every seventeen shares are committed to the board in each colour.
export const SUPPLY = 4;
export const CAPTURE = 4;
const RESERVE = (17 - CAPTURE) / CAPTURE;

function crossings(banks, receivers) {
  const owners = new Map(receivers.map(({ o }) => [destination(o), o]));
  const byDestination = new Map();
  const rng = random(6752);
  for (const [id, order, pull, x, y, z, size, tilt, bearing, curl, drift] of tributaries) {
    const { black, leg } = owners.get(id);
    const [radius, reach] = Array.isArray(size) ? size : [size, 0];
    const b = {
      id: banks.length,
      independent: true,
      leg,
      black,
      cap: -1,
      pos: [x, y, z],
      radius,
      tilt,
      bearing,
      drift,
      reach,
      seed: rng() * 2 * PI,
      take: 0,
      folds: [],
      curl,
    };
    banks.push(b);
    if (!byDestination.has(id)) byDestination.set(id, []);
    byDestination.get(id).push({ bank: b, order, pull });
  }
  return byDestination;
}

// Commit every local parcel to a destination. The open water outside
// the route holds the unclaimed stock. Load the deepest folds most
// heavily and leave a thinner suspension out beyond the back ranks.
function allocate(banks, black) {
  const sources = banks.filter(b => b.black === black);
  const capacity = b => b.leg ? 0 : (b.radius * (1 + max(0, -b.pos[1]))) ** 2;
  let reserve = 0, area = 0;
  for (const b of sources) {
    reserve += RESERVE * b.take;
    area += capacity(b);
  }
  for (const b of sources) {
    b.free = reserve * capacity(b) / area;
    b.initial = b.take + b.free;
  }
}

export const featured = o => !!(o.star || o.guard);
export const collection = o => {
  // The tallest distant columns span several squares. Their return
  // currents stay suspended through the foreground pass.
  const start = o.start;
  const end = start + o.span * (o.size > 4 ? 1.63 : 1);
  const stop = o.seal ?? min(o.inkLand, end + (o.tile ? 0.14 : 0.16) * o.span);
  return { start, end, stop };
};

// du has density 6u(1-u) so the cumulative mass is a cubic. Integrate
// analytically, including the partial section under the advancing lip.
export function inventory(bank, t) {
  const entry = inlets[bank.cap];
  const total = bank.initial;
  const released = entry ? entry.released(t) : 1;
  const received = entry ? entry.received(t) : 1;
  return {
    pending: total * (1 - released),
    jet: total * (released - received),
    unclaimed: max(0, total * received - bank.take),
    share: min(1, (total * received) / bank.take),
  };
}

// The leading folds can set out while the last parcels are still in
// the water column. Each has a disjoint interval in the inlet supply.
export function supplied(fold, share) {
  if (share >= 1) return 1;
  return clamp((share * fold.bank.take - fold.offset) / fold.mass);
}

// The film of one receiver starts at the photograph, before its first
// parcel has reached the submerged bank. Slice the same falling sheets
// by their birth labels, down to a single pulse of an intake.
export function inletStudy(bank, t, flux, { index, pulse, reserveOnly, ambient }) {
  const { initial, take, cap } = bank;
  inlets[cap].writeFlux(t, flux, (lo, hi) => {
    const a = lo * initial,
      b = hi * initial;
    let selected = ambient ? max(0, b - max(a, take)) : 0;
    if (!reserveOnly)
      for (const f of bank.folds) {
        if (f.owner !== index || (pulse !== undefined && f.pulse !== pulse)) continue;
        selected += max(0, min(b, f.offset + f.mass) - max(a, f.offset));
      }
    return selected / initial;
  });
}

export function transferred(fold, t, local = flowAt(fold, t)) {
  const { depart, peel, arrive, sweep, mass, bank } = fold;
  const share = bank.cap < 0 ? 1 : supplied(fold, inventory(bank, t).share);
  const gone = mass * ease(depart, depart + peel, local);
  const caught = mass * ease(arrive, arrive + sweep, local);
  return { free: mass * share - gone, travelling: gone - caught, caught };
}

const supply = { N: 3.11, P: 0.484, B: 0.753, R: 0.966, Q: 0.984, K: 1.217, S: 0.68 };
const bankKey = (o, j) => o.leg + '/' + Number(o.black) + '/' + j.slice(0, 3).join('/');

// Neighbouring files draw from common bends beyond the flight. Put
// these in place before computing the direction of the pull.
function outlying(o) {
  const side = Math.sign(o.x0);
  const next = Math.round(o.z0 / 4.8);
  const high = o.size > 3;
  const inlet = (j, i) => {
    const k = j * 2.14 + i * 3.87 + side + (o.black ? 4.6 : 0);
    const z = j * 4.8 + sin(k) * 1.14;
    if (o.tile)
      return [
        side * (3.8 + 2.2 * i + 1.61 * cos(k)),
        -18.72 + 1.05 * cos(k - 3) - 1.71 * ease(1, 4, z),
        z,
        2.45 + 0.77 * sin(k + 1),
        sin(k + 2) * 0.4,
      ];
    const wall = (high ? 14.61 : 12.7) + 2.34 * cos(k + 3);
    const [dx, dy, dz] = o.outer;
    if (!high && side < 0 && !o.black && j === 0 && i === 0)
      return [-12.24 + dx, 4.17 + dy, -1.75 + dz, 3.08, -0.57];
    return [
      side * (wall + i * 1.2) + dx, 0.75 + 3.84 * cos(k + 0.5) + dy, z + dz,
      3.86 + cos(k), 0.91 * sin(k + 0.41),
    ];
  };
  const j = next + (o.z0 > next * 4.8 ? 1 : -1);
  return o.tile ? [inlet(next, 0), inlet(j, 1)] : [inlet(next, 0), inlet(next, 1), inlet(j, 0)];
}

// Five currents are already visible before their receivers start the
// final approach. Keep their original world-space guides independent
// of the moving pieces so the earlier ink follows the same curves.
const bendTargets = {
  f8: [0.29552241280606406, 3.9907593849480794, -7.63172536428207],
  a7: [-8.231835650415302, 3.4055008249009204, 0.38535911742538387],
  b7: [-7.121531044602598, 2.4126927144513095, 0.2745832499964558],
  d7: [-5.144575801957757, 1.4178421490609106, -4.488134367033026],
  f7: [4.578787209882365, 1.7970026469154252, -5.518611575628655],
};

// Each bank has a preferred lip and a turn in the plane transverse to
// the pull. Fix both in world space before playback. The target can move
// quickly (particularly the knights) without flipping the upstream curl.
function bend(b, receiver) {
  if (b.cap === 0 || b.cap === 1) return { side: [0, -1, 0], flip: true };
  const { o, height, start, end } = receiver;
  const cue = intakeCues[destination(o)];
  const t = cue ? mix(cue[0], cue[1], .57) : mix(start, end, .57);
  let target = !o.tile && bendTargets[o.id];
  if (!target) {
    // Aim the incoming streams at their original height. A later descent
    // would otherwise redirect their first curls before the queen.
    const { pos, size } = authoredPose(o, t, BED.lift);
    pos[1] += 0.5 * height * size;
    target = pos;
  }
  const a = bankPosition(b, t);
  const x = target[0] - a[0],
    y = target[1] - a[1],
    z = target[2] - a[2];
  const length = hypot(x, y, z);
  const angle = b.curl ?? 1.79 * b.seed + 0.43 * o.seed;
  const sine = sin(angle),
    cosine = cos(angle);
  const horizontal = hypot(x, z);
  // A vertical pull has no preferred horizontal axis.
  if (!horizontal) return { side: [cosine, 0, sine], flip: y * sin(b.tilt) > 0 };
  const dx = x / horizontal,
    dz = z / horizontal;
  const side = [
    dz * cosine - (dx * sine * y) / length,
    (sine * horizontal) / length,
    -dx * cosine - (dz * sine * y) / length,
  ];
  // Positive projection means the u=1 lip is nearest. Reverse just
  // the direction of withdrawal, preserving the bank's texture.
  const lip = cos(b.tilt) * (x * cos(b.bearing) + z * sin(b.bearing)) + y * sin(b.tilt);
  return { side, flip: lip > 0 };
}

// The primary jets feed the first square and pawn. Allocate sustained
// runs along those two lips and shorter runs on the cross-currents.
function drawWeight(o, bank) {
  if (bank.cap === 0) return 13;
  if (bank.cap === 1) return 26;
  return o.id === 'e2' ? 0.34 : 1;
}

function distribute(receiver, rolls, phase) {
  const { pools, folds, o } = receiver;
  const crests = pools.map((bank, i) => ({
    bank,
    order: bank.cap > 1 ? 1 : bank.cap >= 0 ? 0.21 : (i + 0.5) / pools.length,
    pull: drawWeight(o, bank),
  }));
  crests.push(...rolls);
  for (const { bank } of rolls) pools.push(bank);
  const sequence = folds.slice();
  const active = crests.sort((a, b) => a.order - b.order);
  const count = active.length;
  // Spread the exploratory circuits over many banks. Then group
  // consecutive arrivals from the same bank so a broad sheet peels
  // away as a whole before it divides into anatomical tributaries.
  sequence.sort((a, b) => a.arrive - b.arrive + (a.sweep - b.sweep) * 0.5);
  const tips = sequence.length >= 2 * count ? count : 0;
  for (let i = 0; i < tips; i++) sequence[i].bank = active[(phase + i) % count].bank;
  // Thin plates have fewer folds than two full rounds. Reserve one
  // per inlet and let the strongest lip take the unassigned middle.
  if (!tips && sequence.length >= count) {
    const peak = active.reduce((a, b) => (a.pull > b.pull ? a : b));
    let i = 0;
    for (const c of active) {
      const n = c === peak ? 1 + sequence.length - count : 1;
      for (let k = 0; k < n; k++) sequence[i++].bank = c.bank;
    }
    return;
  }
  const weight = active.reduce((sum, c) => sum + c.pull, 0);
  const bulk = sequence.slice(tips).reduce((sum, f) => sum + f.mass, 0);
  let j = 0,
    upTo = active[0].pull,
    sent = 0;
  for (let i = tips; i < sequence.length; i++) {
    const f = sequence[i];
    const u = (weight * (sent + f.mass * 0.5)) / bulk;
    while (j + 1 < count && u > upTo) upTo += active[++j].pull;
    f.bank = active[j].bank;
    sent += f.mass;
  }
}

// The last bend of an approach, in board coordinates in the local
// frame of a piece. High, low and oblique inlets move with the receiver.
// The fourth component is the phase of the roll common to all sheets
// crossing there. The rest of the journey starts in the source frame.
const openings = {
  g1: [
    [-0.77, 0.38, -0.13, 4.88],
    [-0.58, 0.02, 0.27, 2.52],
    [-0.51, 0.832, -0.356, 1.89],
  ],
  h8: [
    [0.58, 0.36, 0.37, 0.64],
    [-0.53, -0.035, -0.29, 5.43],
    [0.687, 0.548, -0.29, 2.14],
  ],
  f1: [
    [-0.49, 0.35, 0.06, 4.16],
    [-0.6, 0.29, -0.04, 6.21],
    [-0.16, 0.81, -0.36, 4.13],
  ],
  d8: [
    [0.58, 0.41, 0.21, 1.72],
    [-0.51, 0.13, -0.39, 4.34],
    [0.73, 0.73, 0.27, 2.14],
  ],
  c7: [
    [-0.39, 0.304, -0.53, 1.45],
    [0.16, -0.31, -0.53, 1.51],
    [-0.421, 0.451, -0.36, 2.14],
  ],
  c8: [
    [-0.64, 0.59, 0.23, 2.92],
    [-0.48, -0.25, -0.17, 4.72],
    [-0.37, 1.1, -0.3, 5.24],
  ],
  e1: [
    [0.59, 0.53, -0.4, 3.67],
    [0.59, 0.296, -0.24, 4.16],
    [0.53, 0.84, -0.46, 4.7],
  ],
  b8: [
    [-0.74, 0.575, -0.21, 0.73],
    [-0.703, 0.352, -0.33, 1.9],
    [-0.34, 0.94, -0.48, 5.76],
  ],
  b1: [
    [-0.71, 0.89, 0.54, 3.45],
    [-0.438, 0.14, -0.213, 5.97],
    [-0.46, 0.88, 0.59, 1.61],
  ],
};

function approach(o, b) {
  const entry = !o.tile && openings[o.id];
  if (!entry) return;
  const [x, y] = b.pos;
  let i = y < -0.5 ? 1 : y > 4.1 ? 2 : 0;
  if (o.id === 'g1') i = x > 5.5 ? 2 : y > 1.3 ? 0 : 1;
  if (o.id === 'h8') i = y > 3.7 ? 2 : x < 5 || y < 1.1 ? 1 : 0;
  if (o.id === 'f1') i = y > 2.3 ? 2 : y < 0.84 ? 1 : 0;
  if (o.id === 'd8') i = y > 1.2 ? 2 : x < 1.1 ? 1 : 0;
  return entry[i];
}

// The photographed columns have a measured supply of their own. Drain
// the full fourfold stock through their assigned branches. Balance the
// remaining feeds within the same receiver before splitting a wave.
const inletStock = [1.3522564537510304, 1.6983878563019148, .3548577265102033, .5552950702476653];
function prime({ folds, mass }) {
  const loads = new Map();
  for (const f of folds) {
    const i = f.bank.cap;
    // Favour the broad crossing rolls on either side of a narrow jet.
    if (f.bank.independent) f.mass *= 1.12;
    loads.set(i, (loads.get(i) || 0) + f.mass);
  }
  for (const i of loads.keys()) if (i >= 0) mass -= SUPPLY * inletStock[i];
  for (const f of folds) {
    const i = f.bank.cap;
    f.mass *= (i < 0 ? mass : SUPPLY * inletStock[i]) / loads.get(i);
  }
}

function launch(receiver, starts) {
  const { o, start, end, pools } = receiver;
  const span = end - start;
  const special = featured(o);
  const bends = new Map(pools.map(b => [b, bend(b, receiver)]));
  const [x, y, z] = o.outer ? authoredPose(o, start, BED.lift).pos : [o.x0, o.y0, o.z0];
  receiver.folds = [];
  for (const { fold: f, pace, release, delay } of starts) {
    const b = f.bank;
    const { side, flip } = bends.get(b);
    f.inlet = b.chute ?? b.cap + 1;
    const inlet = special && approach(o, b);
    if (inlet) f.inlet = -1;
    if (special && b.cap > 1) f.inlet = b.black ? 1 : 0;
    f.orbit = inlet ? inlet[3] : 0;
    f.bend = inlet ? inlet.slice(0, 3) : side;
    f.flip = flip;
    f.turn = 0.78 * sin(2.39 * b.seed + o.seed) + 0.22 * f.turn;
    const dist = hypot(b.pos[0] - x, b.pos[1] - y, b.pos[2] - z) / o.size;
    const reach = o.guard ? 0.71 + 0.29 * ease(0.41, 0.64, f.guide.arrival) : 1;
    const flight = special
      ? span * reach * min(0.413, 0.232 + 0.026 * dist + 0.049 * sin(b.seed * 1.71) + 0.043 * pace)
      : span * min(0.27, 0.163 + 0.032 * dist + 0.066 * pace);
    // Peel more slowly than the sheet lands. Each successive strip
    // travels faster, without ever overtaking the previous one.
    const ready = start + 0.021 * span * release;
    const drag = special ? flight * (o.guard ? 0.42 : 0.77 + 0.19 * cos(b.seed + o.seed)) : 0;
    f.depart = max(ready, f.arrive - flight - 0.5 * drag - 0.29 * delay);
    f.peel = f.sweep + min(drag, 0.81 * (f.arrive - f.depart));
    if (f.inlet === 2 && b.cap < 0) f.peel = min(f.peel, 1.17);
    const pulse = f.guide.pulse;
    // Divide only after allocating the entire train to a source. Shared
    // edges have a single velocity, including the brake at the far end.
    const { laps } = pulse;
    for (const guide of f.routes) {
      const part = { ...f, guide, mass: (f.mass * guide.weight) / f.weight, laps };
      receiver.folds.push(part);
      b.take += part.mass;
      b.folds.push(part);
    }
  }
}

export function reservoirs(bodies, anatomy) {
  const banks = [],
    receivers = [],
    named = new Map();
  const rng = random(9284);
  const bank = (o, row) => {
    const key = bankKey(o, row);
    if (named.has(key)) return named.get(key);
    const [x, y, z, r, tilt, drift, cap = -1, chute] = row;
    const b = {
      id: banks.length,
      black: o.black,
      leg: o.leg,
      cap,
      chute,
      pos: [x, y, z],
      radius: r,
      tilt,
      drift,
      seed: rng() * 2 * PI,
      bearing: (rng() - 0.5) * 2.37,
      take: 0,
      folds: [],
    };
    banks.push(b);
    named.set(key, b);
    return b;
  };
  for (const o of bodies) {
    const special = featured(o);
    const rows = special ? beds[o.id] : outlying(o);
    const pools = rows.map(row => bank(o, row));
    const { start, end, stop } = collection(o);
    // Equivalent cross section in square world units. The excess mass
    // of the distant giants is compressed as they come back to file.
    const mass =
      SUPPLY *
      CAPTURE *
      supply[o.kind] *
      (o.tile && !special ? 0.54 : 1) *
      o.size ** (special ? 2 : 1.12) *
      (o.black ? 1 : 0.815);
    const receiver = { o, start, end, stop, last: start, mass, folds: [], pools, height: TALL[o.kind] || 0.16 };
    receivers.push(receiver);
  }
  const extra = crossings(banks, receivers);
  for (const b of banks) if (b.leg && b.cap < 0) b.pos[2] += currents[b.leg].depth;
  for (const receiver of receivers) {
    const { o, pools, start, end, stop, mass } = receiver;
    const starts = [];
    const span = end - start,
      special = featured(o);
    const routes = anatomy[o.kind];
    const total = routes.reduce((v, guide) => v + guide.weight, 0);
    const rand = random(1487 + 171 * o.index);
    const phase = Math.floor(rand() * pools.length);
    for (let j = 0; j < routes.length; j++) {
      const guide = routes[j],
        siblings = [guide];
      let weight = guide.weight;
      while (routes[j + 1]?.pulse === guide.pulse) {
        weight += routes[++j].weight;
        siblings.push(routes[j]);
      }
      const b = pools[(starts.length + phase) % pools.length];
      let when = guide.arrival + 0.052 * (rand() - 0.5);
      if (o.kind === 'N') {
        when += o.guard ? 0.03 : -0.042;
      } else if (o.tile) when *= 0.95;
      else when -= 0.082 * ease(0.64, 0.35, when);
      // Hold the bishop's high return after the crest and let the
      // crenellations of the rook emerge early above its plinth.
      if (special && !o.tile && o.kind !== 'N') {
        const advance = o.id === 'f1' ? -0.031 : o.id === 'h8' ? 0.042 : 0.026;
        when -= advance * ease(0.31, 0.68, when);
      }
      const sweep = min((o.kind === 'N' ? 0.102 : 0.202) + 0.118 * rand(), 1.94 * (1 - when), 1.18 * when) * span;
      // The far edge of a returning wave stays in circulation longer.
      // Its head can have settled before its last outward branch lands.
      // Give the mane and the last turn of the plinth the widest detour.
      const curl = 0.49 * ease(0.765, 0.946, guide.arrival);
      const delay =
        (o.guard ? (o.black ? 0.175 : 0.394) : 0.67) * (stop - end) * curl * (0.55 + 0.28 * sin(1.17 * j + o.seed));
      const arrive = start + span * when - 0.5 * sweep + delay;
      const pace = rand(),
        release = rand();
      const fold = {
        guide,
        bank: b,
        owner: o.index,
        mass: (mass * weight) / total,
        routes: siblings,
        weight,
        pulse: starts.length,
        arrive,
        sweep,
        phase: rand() * 2 * PI,
        pace: 0.964 + 0.072 * rand(),
        turn: (rand() > 0.46 ? 1 : -1) * (0.54 + 0.87 * rand()),
      };
      starts.push({ fold, pace, release, delay });
      receiver.folds.push(fold);
    }

    const rolls = extra.get(destination(o));
    if (rolls) distribute(receiver, rolls, phase);
    if (special && o.id === 'e2') {
      // Divert the last wave from the low bed to the western jet. Its
      // later waterline crossing still leaves time to feed the pawn.
      const bed = named.get(bankKey(o, pawnBed));
      const last = receiver.folds.map(f => f.bank).lastIndexOf(bed);
      const jet = bank(o, west);
      receiver.folds[last].bank = jet;
      pools.push(jet);
    }
    if (receiver.pools.some(b => b.cap >= 0)) prime(receiver);
    launch(receiver, starts);
  }
  allocate(banks, false);
  allocate(banks, true);
  for (const b of banks) {
    if (b.cap < 0) continue;
    // Claim successive lengths of the *same* parcel train. Give the
    // nose time to arrive before pulling on the next part of the jet.
    let assigned = 0,
      claim = 0;
    for (const f of b.folds.sort((a, c) => a.arrive - c.arrive)) {
      f.offset = assigned;
      assigned += f.mass;
      // Wait for the complete parent before releasing a group of
      // tributaries. All its labels traverse the common inlet together.
      if (f.routes[0] === f.guide) claim = f.offset + (f.mass * f.weight) / f.guide.weight;
      const ready = inlets[b.cap].ready(claim / b.initial);
      f.ready = ready + .047;
      f.depart = max(f.depart, f.ready);
      // A late feed postpones the delivery itself. Otherwise the last
      // carbon fold could be due before the cap has even received it.
      const transit = b.cap === 0 ? 0.747 : b.cap === 1 ? 0.688 : 0.37;
      f.arrive = max(f.arrive, f.depart + transit);
      f.peel = min(f.peel, f.sweep + 0.81 * (f.arrive - f.depart));
      if (b.cap > 1) f.peel = min(f.peel, b.black ? 0.683 : 0.708);
      if (b.cap === 0) f.peel = min(f.peel, 0.77 - (0.3 * claim) / b.take);
      if (b.cap === 1) f.peel = min(f.peel, 1.19 - (0.45 * claim) / b.take);
    }
  }
  // Allocate time for the internal walk only after the inlet clocks
  // have settled. The leading lip and the trailing edge must both
  // complete every return by the time their local material sets.
  for (const r of receivers) {
    // The late pawn currents begin after the queen. Finish their
    // internal rolls early enough for the surface to set gradually
    // during flight, keeping every incoming parcel on its own cue.
    const setting = r.o.kind === 'P' && r.o.rank === 7 && !r.o.leg ? .3 : .035;
    for (const f of r.folds) {
      const { pulse, time } = f.guide;
      const left = r.stop - f.arrive - setting;
      // The tail still has to make every circuit. Share its time
      // limit across the whole fork so the common trunk stays intact.
      const limit = min(
        left / ((1 + f.laps) * pulse.longest),
        f.laps ? (left - f.sweep) / (f.laps * pulse.longest) : Infinity,
      );
      const nominal = (0.417 * (1 + 0.074 * sin(r.o.seed + f.phase)) * f.pace) / pulse.speed;
      let unit = min(limit, nominal);
      if (r.o.leg && !r.o.tile && f.laps) {
        // Keep the later rolls circulating through the pass. Stagger
        // their return so the entire outline never stops in one beat.
        const eddy = ease(.39, .82, f.guide.arrival);
        unit = mix(unit, limit, (.22 + .75 * eddy) * (.84 + .16 * sin(f.phase)));
      }
      f.run = unit * time;
      r.last = max(r.last, f.arrive + f.sweep);
    }
  }
  for (const r of receivers) schedule(r);
  // The tips of the columns move with the camera, independent of the
  // receiving clock. Do not pull on a lip before it crosses the surface.
  for (const b of banks) {
    if (b.cap < 0) continue;
    for (const f of b.folds) {
      f.depart = max(f.depart, flowAt(f, f.ready));
      f.peel = min(f.peel, f.sweep + .81 * (f.arrive - f.depart));
    }
  }
  return { banks, receivers };
}

// Fraction of the descent still to go, independent of the amount
// captured. The descent carries whole banks below the playing surface.
export const suspended = t => 1 - ease(10.68, 14.62, t);

// The slow, unclaimed part rides with its bank. The inlet banks stay
// tied to Photography until their stems have left the top of the shot.
// As the board forms the free ink sinks below the four rails.
export function bankPosition(b, t, caps, out = [0, 0, 0]) {
  const { pos, seed: k, radius: r, cap } = b;
  const time = 0.36 * t + k;
  const settle = b.leg ? ease(12.04, 14.62, t) : 1 - suspended(t);
  const inlet = cap >= 0 && caps?.[cap];
  const tether = inlet ? 1 - ease(inlets[cap].drained, inlets[cap].drained + .76, t) : 0;
  const coast = 1.65 * r * settle;
  const a = Math.atan2(pos[2], pos[0]);
  out[0] = pos[0] + r * 0.19 * sin(time) + cos(a) * coast;
  out[1] = pos[1] + r * 0.176 * cos(time * 1.31) + 0.16 * sin(k + t * 0.58);
  out[2] = pos[2] + r * 0.163 * sin(time * 0.87) + sin(a) * coast;
  const plume = currents[b.leg]?.drift;
  if (plume) {
    const [from, to, x, y, z] = plume;
    const drift = ease(to, from, t);
    // Leave the lower part of the bishop's supply below the pawn.
    out[0] += x * drift;
    out[1] += y * drift * (b.leg === 5 ? ease(-1.75, .1, pos[1]) : 1);
    out[2] += z * drift;
  }
  // At the surface the first two jets fall through open water. The
  // downstream rolls are still coming round the bend to meet them.
  if (t < 4.3 && cap < 0 && b.leg > 0 && b.leg <= 3) {
    const near = b.leg === 1;
    const swell = near ? ease(3.8, 2.07, t) : ease(4.3, 1.96, t);
    // The two lower ivory rolls rise almost vertically under the
    // falling sheet. Keep them visible on a narrow crop too.
    const sideways = pos[0] < 0 ? -.86 : .84 + 1.87 * ease(1.1, 2.95, pos[1]);
    out[0] += swell * (near ? sideways : 4.61);
    out[1] += swell * (near ? (pos[1] < 2 ? -2.04 : 1.24) : .47);
    out[2] -= swell * (near ? .83 : 1.66);
  }
  // The three deepest clouds ride the same rising current.
  if (b.leg >= 7) out[2] += .62 * (t - 9.86);
  if (b.drift) {
    const [from, to, x, y, z] = b.drift;
    const current = ease(from, to, t);
    out[0] += current * x;
    out[1] += current * y;
    out[2] += current * z;
  }
  out[1] = mix(out[1], min(pos[1], -5.5 - r), settle);
  if (tether) for (let j = 0; j < 3; j++) out[j] = mix(out[j], inlet[j], tether);
  return out;
}

// Evaluate the four populations independently of view or render order.
// Only splitting the delivered mass between liquid and solid needs
// quadrature. The three totals above are exact even between samples.
export function account(receiver, t, locked) {
  const local = flowAt(receiver, t);
  let free = 0,
    travelling = 0,
    liquid = 0,
    solid = 0;
  for (const f of receiver.folds) {
    const d = transferred(f, t, local);
    free += d.free;
    travelling += d.travelling;
    if (d.caught === 0) continue;
    if (local >= receiver.stop) {
      solid += d.caught;
      continue;
    }
    let set = 0;
    const end = clamp((local - f.arrive) / f.sweep);
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * end,
        b = ((i + 1) / 48) * end;
      set += f.mass * (ease(0, 1, b) - ease(0, 1, a)) * locked(receiver, f, (a + b) * 0.5, local);
    }
    solid += set;
    liquid += d.caught - set;
  }
  return { free, travelling, liquid, solid };
}
