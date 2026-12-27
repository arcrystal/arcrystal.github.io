// Finite supplies in world space. A strip is a continuous population of
// parcels, labelled by (u,v) on a folded surface. Each label belongs to
// exactly one source and, for captured material, one receiver. Neither
// visibility nor tessellation is an input to the transport.
import { TALL } from '../staunton.js';
import { ease, clamp, random, mix, leads, pose } from './passage.js';
import { inlets } from './currents.js';

const { cos, sin, hypot, min, max, PI } = Math;

// Centre, half length, inclination, optional drift (begin, end, dx, dy, dz).
// Duplicate centres of the same colour are intentionally shared, e.g.
// between the bishop and the oncoming knight. The caps are the actual
// submerged tips of the columns from Photography.
function cap(i, radius, tilt, drift) {
  const [, , x, z] = leads[i];
  return [x, 1.34, z, radius, tilt, drift, i];
}
const beds = {
  e5: [
    cap(0, 1.17, 0.24),
    [-1.87, 1.22, 11.78, 2.71, 0.57],
    [0.59, -0.71, 8.24, 2.13, -0.33],
    [3.04, 1.92, 10.31, 1.75, -1.2],
  ],
  e2: [
    cap(1, 1.12, -0.63),
    [1.36, 1.42, 11.18, 1.98, 0.06],
    [2.65, -0.68, 8.69, 2.31, -0.71],
    [5.84, 2.52, 9.14, 2.44, 0.34, [3.14, 5.57, 1.47, -2.58, 1.16]],
    [2.5, 2.83, 7.1, 1.6, -0.12, [3.32, 5.25, -1.35, 1.14, -0.38]],
  ],
  g1: [
    [2.45, 3.97, 8.93, 2.28, 0.74, [3.51, 5.79, -0.28, 1.04, -0.33]],
    [6.19, 0.41, 6.89, 1.66, -0.49, [3.83, 5.74, -0.14, -0.88, 0.26]],
    [4.97, 5.72, 8.48, 2.24, 0.17],
    [2.59, 0.82, 5.71, 1.93, 0.94],
    [7.54, 2.43, 5.19, 2.59, 1.13],
    [5.84, 2.52, 9.14, 2.44, 0.34, [3.14, 5.57, 1.47, -2.58, 1.16]],
  ],
  h8: [
    [6.52, 5.92, 7.24, 2.44, -0.58],
    [9.89, 2.14, 9.33, 3.97, -0.94],
    [8.18, 0.36, 5.38, 2.11, -0.17],
    [3.75, 4.48, 5.19, 2.35, 0.18, [4.88, 7.71, -1.1, 2.88, 0.84]],
    [7.91, 3.62, 3.42, 2.86, 1.03],
    [7.42, 0.68, 10.8, 1.64, 0.28],
  ],
  f1: [
    [-0.58, 3.06, 6.11, 1.72, 0.78],
    [2.86, 0.36, 3.53, 2.39, -0.45, [6.32, 9.41, 1.63, -2.18, 0.63]],
    [-1.64, 1.62, 3.65, 2.42, -1.17, [7.82, 10.08, -0.17, 0.41, 0.43]],
    [1.11, 5.32, 3.65, 2.59, 0.07, [5.29, 8.24, -0.23, 0.93, 0.11]],
    [2.59, 0.82, 5.71, 1.93, 0.94],
  ],
  d8: [
    [3.9, 0.36, 0.42, 2.63, -0.65],
    [2.31, 3.55, 1.19, 3.55, 0.08],
    [-1.19, -1.63, 2.72, 2.74, 0.36],
    [-0.95, 2.51, 3.62, 1.84, 0.52, [6.72, 9.12, -0.63, 1.16, 1.61]],
    [1.42, -1.94, 4.81, 1.94, -0.98],
    [3.75, 4.48, 5.19, 2.35, 0.18, [4.88, 7.71, -1.1, 2.88, 0.84]],
  ],
  c7: [
    [-1.19, -1.63, 2.72, 2.74, 0.36],
    [-0.95, 2.51, 3.62, 1.84, 0.52, [6.72, 9.12, -0.63, 1.16, 1.61]],
    [-3.24, 0.33, 5.22, 2.19, 0.85],
    [0.94, -1.26, 5.76, 2.36, 0.41],
    [-1.19, 1.16, 2.04, 1.58, -0.72, [7.35, 10.12, -0.28, -3.84, -0.58]],
  ],
  c8: [
    [-4.76, 0.78, 1.12, 2.59, 0.32, [7.31, 9.89, -1.76, -2.7, 0.85]],
    [-5.47, 4.21, -2.72, 3.25, 1.31, [6.4, 9.26, 0.27, 4.53, -1.23]],
    [-2.56, -1.1, -2.81, 2.51, -0.52],
    [-0.59, 3.32, -1.84, 2.38, 0.09, [7.69, 11.72, 1.31, 3.97, -2.31]],
    [-1.19, 1.16, 2.04, 1.58, -0.72, [7.35, 10.12, -0.28, -3.84, -0.58]],
  ],
  e1: [
    // The lower curl turns out below the king's collar as the
    // heavier returns to the two knights cross behind it.
    [-0.04, -1.32, 1.17, 2.27, -0.11, [10.4, 11.35, 1.38, -0.53, -0.28]],
    [-2.95, 2.94, -1.47, 1.81, 0.21, [8.42, 11.36, -2.68, 3.34, -0.96]],
    [1.74, 2.98, 1.56, 2.83, -0.86, [6.67, 9.11, 1.67, 1.71, -0.23]],
    [1.87, 0.58, -3.45, 3.74, 0.27, [7.78, 11.29, 3.34, -2.56, -1.97]],
    [-1.83, -1.65, -2.51, 2.08, -0.11],
    [-1.64, 1.62, 3.65, 2.42, -1.17, [7.82, 10.08, -0.17, 0.41, 0.43]],
  ],
  b8: [
    [-12.1, -0.9, -4.4, 4.6, 0.67],
    [-11.02, 7.84, -7.12, 4.36, 0.23],
    [-4.76, 0.78, 1.12, 2.59, 0.32, [7.31, 9.89, -1.76, -2.7, 0.85]],
    [-7.24, -3.14, -6.75, 3.32, 0.11],
    [-3.25, 6.13, -2.54, 3.94, -0.45, [7.16, 11.4, -2.28, 1.32, -1.53]],
    [-1.18, 2.86, -8.71, 3.43, 0.57],
    [-13.48, 3.56, -2.74, 3.98, -1.23],
    [-0.64, -2.58, -5.34, 4.5, -0.48],
    [-5.47, 4.21, -2.72, 3.25, 1.31, [6.4, 9.26, 0.27, 4.53, -1.23]],
    [-15.3, -3.66, -1.73, 3.93, 0.7],
    [4.38, 4.32, -6.36, 4.55, -0.58],
    [6.42, -3.34, -8.75, 4.86, -0.25],
  ],
  b1: [
    [10.26, -1.48, 1.83, 4.57, 0.23],
    [8.22, 4.29, 0.67, 4.32, -0.86],
    [2.86, 0.36, 3.53, 2.39, -0.45, [6.32, 9.41, 1.63, -2.18, 0.63]],
    [4.4, -3.2, 1.06, 3.4, 0.37],
    [2.48, 4.85, -2.37, 3.66, 0.31, [7.55, 11.63, 3.89, 2.33, -2.07]],
    [1.87, 0.58, -3.45, 3.74, 0.27, [7.78, 11.29, 3.34, -2.56, -1.97]],
    [6.24, -1.7, -5.31, 3.58, 1.22],
    [1.74, 2.98, 1.56, 2.83, -0.86, [6.67, 9.11, 1.67, 1.71, -0.23]],
  ],
};

// Cross-currents in travel order. Each row gives the receiving square
// (a # marks the tile itself), draw order and relative pull, then the
// centre, radius, tilt, bearing, residual density, optional drift and
// direction of the bend. These are world coordinates on both layouts.
const carbon = [
  // The dive and the outside of the low bend under the pawn.
  ['#e5', 0.42, 1, -2.6, 2.13, 11.65, 2.28, 0.55, -0.39, 0.51, null, 5.55],
  ['#e5', 0.26, 1, -0.03, 1.51, 11.34, 2.28, -0.17, 1.33, 0.23, null, 4.61],
  ['h8', 0.15, 2.13, 2.46, 2.27, 6.81, 2.14, 0.08, -1.68, 0.37, null, 0.78],
  ['h8', 0.15, 1, 6.84, -0.63, 10.68, 2.4, 0.08, -0.95, 0.68],
  ['g8', 0.16, 1, 12.72, 2.35, 6.04, 4.79, -1.08, 0.57, 1.13],
  // The climb past the knight and over the rook.
  ['h8', 0.36, 3, 6.1, 3.19, 9.92, 1.56, 0.3, 0.12, 0.32, null, 2.41],
  ['h8', 0.54, 1, 3.58, 5.6, 6.47, 2.72, -0.43, -0.65, 0.26, [5.11, 7.26, -1.28, 1.41, 0.26]],
  ['d8', 0.12, 1, 8.7, -0.59, 4.41, 3.17, -0.53, 0.72, 0.69],
  ['d8', 0.25, 1, 7.78, 6.39, 1.68, 4.48, 0.29, -0.12, 0.89],
  ['h8', 0.59, 1, 2.62, 0.03, 6.32, 2.21, 0.43, 0.28, 0.28, [6.14, 8.26, 0.25, -2.32, 1.11]],
  // Cross the channel below the queen, then turn up behind the bishop.
  ['d8', 0.79, 3, 2.43, 2.76, 3.3, 1.4, -2.06, 0.4, 0.47, null, 0.86],
  ['c7', 0.85, 1, -1.17, -2.43, 4.28, 3.36, 0.18, 0.56, 0.41],
  ['c7', 0.47, 1, -7.36, -0.36, 4.38, 4.42, 0.77, 0.27, 0.89],
  ['b8', 0.53, 0.41, -0.18, 3.91, -2.24, 2.81, -0.28, 0.52, 0.29, null, 2.04],
  ['c8', 0.75, 3.8, 0.54, -1.69, 3.51, 1.63, -2.25, -0.06, 0.22, null, 1.01],
  // Deep water behind the two rising knights.
  ['c8', 0.86, 1, -7.84, 1.78, -2.36, 3.33, 1.23, 0.68, 0.64],
  ['b8', 0.44, 1.7, -0.36, 2.34, -2.57, 2.49, -0.42, -0.9, 0.55, null, 1.7],
  ['b8', 0.45, 1.3, -1.23, -2.52, -4.68, 3.48, -0.38, -1.8, 1.35, null, 2.13],
  ['b8', 0.37, 1, -1.9, 6.41, -10.12, 4.86, 1.01, 0.93, 1.53],
  ['g8', 0.52, 1, 10.29, 1.64, -3.75, 4.82, -0.14, -0.42, 1.14],
];
const ivory = [
  ['e2', 0.38, 3, -0.84, 1.52, 9.61, 2.22, -0.82, 0.3, 0.32, [2.61, 4.35, -1.18, -1.35, 0.47]],
  ['e2', 0.72, 5, 0.06, 0.13, 10.4, 1.26, 0.27, 1.44, 0.27, null, 3.65],
  ['g1', 0.22, 2.04, 0.72, 3.23, 10.33, 2.33, 0.1, -0.36, 0.2],
  ['g1', 0.06, 1, 3.54, -1.94, 6.84, 3.31, 0.18, -0.27, 0.43],
  ['f1', 0.27, 1, 7.88, 1.74, 4.57, 3.01, -0.31, 0.55, 0.58],
  ['g1', 0.52, 2.7, 6.3, 0.95, 9.82, 1.75, -2.81, -0.86, 0.23, null, 2.66],
  ['g1', 0.83, 4, 2.53, 2.14, 7.61, 1.56, 0.99, -1.53, 0.32, null, 1.14],
  ['b1', 0.11, 0.38, 8.63, 5.23, 5.16, 3.39, 0.73, 0.21, 0.48],
  ['b1', 0.07, 0.43, 11.33, 0.56, 0.82, 4.62, -0.36, 0.31, 0.94],
  ['f1', 0.48, 1, 3.97, 4.31, 3.22, 2.58, 0.67, 0.84, 0.27, [6.12, 8.27, 2.14, 0.62, -1.11]],
  ['e1', 0.77, 1, -3.71, 4.3, -1.52, 2.69, 0.79, 0.14, 0.43, null],
  ['a1', 0.85, 1, -4.19, -2.37, 3.41, 3.53, 0.24, 0.36, 0.69],
  ['e1', 0.18, 1, 0.21, -1.95, 5.9, 2.22, -0.43, 0.28, 0.31],
  ['f1', 0.91, 6.2, 2.26, 3.79, 3.89, 1.46, 0.36, -2.34, 0.46, null, 2.85],
  ['f1', 0.94, 1, -1.67, 2.35, 2.68, 1.85, 0.34, 0.67, 0.2, [8.48, 10.83, -2.25, 1.39, -0.31]],
  ['e1', 0.81, 4, -0.41, -0.37, 0.38, 1.61, -0.53, -1.55, 0.27, null, 5.26],
  ['b1', 0.71, 1, -6.47, 1.55, -6.25, 4.21, 0.92, 0.32, 0.93],
  ['b1', 0.53, 1, -1.84, -1.5, -3.74, 3.3, 0.81, -1.3, 1.07, null, 0.98],
  ['b1', 0.8, 1.34, -2.11, 2.22, -4.25, 2.63, -1.74, 3.2, 0.81, null, 2.1],
  ['b1', 0.25, 0.42, 6.62, 3.89, -0.68, 3.26, -1.13, 0.42, 0.78],
];

// The second set of rolls winds across the first.
const carbonCrossings = [
  ['#e5', 0.64, 1, -2.13, 1.17, 11.27, 2.16, 0.57, 0.18, 0.23, null, 5.51],
  ['d8', 0.07, 1, -1.28, 3.81, 7.46, 3.18, -0.27, 0.61, 0.33],
  ['#e5', 0.83, 1, -0.51, 0.56, 10.21, 1.41, 0.47, 1.09, 0.17, null, 4.7],
  ['h8', 0.41, 1, 6.41, 1.31, 11.28, 2.41, -0.84, 0.48, 0.32, [3.4, 5.73, 1.56, 0.45, 0.71]],
  ['d8', 0.34, 1, 6.41, 1.59, 3.72, 3.06, -1.18, -0.77, 0.51, [4.63, 6.44, 0.87, -3.66, -0.89]],
  ['h8', 0.88, 2.2, 5.41, 4.52, 7.88, 1.45, 0.87, -0.04, 0.19, null, 3.06],
  ['g8', 0.35, 1, 11.32, 5.98, 9.71, 2.85, -0.51, 0.73, 0.48],
  ['h8', 0.69, 4.2, 6.94, 2.47, 8.77, 1.47, 0.66, 0.14, 0.17, null, 4.58],
  ['d8', 0.56, 3.4, 4.59, 0.69, 4.34, 1.35, 0.79, 0.72, 0.19, null, 5.65],
  ['d8', 0.4, 2, 4.83, 4.34, 4.3, 1.76, -0.39, 1.24, 0.22, null, 1.6],
  ['c7', 0.84, 3, -1.89, 3.21, 4.72, 1.69, 0.8, 1.26, 0.55, null, 0.29],
  ['c7', 0.64, 3.5, 3.25, -0.34, 4.4, 1.48, -1.76, 0.85, 0.24, null, 5.41],
  ['d8', 0.76, 4.5, 5.45, 3.45, 2.77, 1.7, -0.21, 2.92, 0.26, null, 3.93],
  ['c8', 0.56, 3.8, -0.63, 2.37, 3.28, 1.54, -2.2, -0.22, 0.23, null, 5.48],
  ['c8', 0.77, 1, -4.26, -1.62, -1.52, 2.01, 0.33, 0.42, 0.33],
  ['b8', 0.62, 1.05, -4.56, -1.74, -1.15, 2.71, -2.19, 0.88, 0.39, null, 3.25],
  ['b8', 0.67, 1.52, -4.25, 5.27, -0.47, 2.33, 0.04, 1.3, 0.27, null, 3.53],
  ['b8', 0.27, 1, -10.78, 0.67, -7.27, 4.97, -0.61, 0.51, 1.46],
  ['b8', 0.56, 1, 2.92, 2.09, -8.53, 4.67, 0.49, -0.86, 1.29],
  ['g8', 0.81, 1, 11.68, -1.05, -1.76, 5.35, 0.71, 0.32, 1.16],
];
const ivoryCrossings = [
  ['e2', 0.3, 1, 2.29, 2.36, 11.93, 1.69, -0.63, 0.84, 0.26, [2.21, 3.95, 1.65, 1.32, -0.32]],
  ['c1', 0.12, 1, -2.99, -0.69, 10.52, 2.96, 0.46, -0.5, 0.44],
  ['g1', 0.45, 1, 2.06, 0.18, 6.38, 2.41, -0.27, 0.72, 0.29, [3.39, 6.21, -1.85, -2.31, 0.38]],
  ['g1', 0.36, 1, 0.36, 3.95, 8.24, 2.54, -0.92, 0.19, 0.39],
  ['e2', 0.9, 5, 2.34, 2.64, 8.43, 1.74, 0.47, -0.52, 0.59, null, 3.41],
  ['g1', 0.67, 4, 3.23, -1.97, 7.42, 1.4, -3.04, 1.95, 0.27, null, 2.54],
  ['g1', 0.86, 1, 6.39, 4.21, 7.5, 1.9, 0.22, -0.48, 0.23],
  ['b1', 0.21, 1, 10.13, 2.52, 6.21, 2.92, 1.18, 0.28, 0.57],
  ['b1', 0.18, 0.22, 5.23, 0.57, 2.28, 3.08, -0.22, 0.46, 0.49, [6.14, 8.06, 1.71, -1.26, -0.52]],
  ['f1', 0.51, 3, 4.87, 3.02, 3.73, 1.61, -0.64, -1.68, 0.2, null, 2.14],
  ['e1', 0.32, 1, -1.72, -0.44, 1.96, 2.43, -0.39, -0.43, 0.39, [7.48, 9.36, -2.45, -2.12, -0.87]],
  ['a1', 0.92, 1, -4.95, 0.75, 5.78, 3.37, -1.08, 0.32, 0.53],
  ['e1', 0.63, 5, -0.68, 2.74, -1.58, 1.73, 0.6, 1.41, 0.22, null, 3.29],
  ['f1', 0.69, 4.6, 5.94, 1.28, 5.24, 1.53, 1.16, 2.01, 0.21, null, 3.92],
  ['b1', 0.47, 1.41, -5.34, 2.81, -2.67, 2.85, -0.54, 0.11, 0.42, null],
  ['e1', 0.47, 2.5, 1.19, -0.96, 3.43, 1.33, 2.29, -2.69, 0.24, null, 5.42],
  ['e1', 0.9, 1, 2.51, 2.49, -2.17, 2.75, 0.82, -0.39, 0.41, [9.1, 11.43, 2.23, 0.33, -0.53]],
  ['b1', 0.72, 1, -9.58, -1.86, -3.67, 4.18, 0.52, -0.22, 1.17],
  ['b1', 0.39, 0.56, 6.36, 4.12, -6.75, 4.87, 0.35, 0.89, 1.08],
  ['b1', 0.93, 1.33, 0.33, -1.06, -3.21, 2.76, -2.88, -1.19, 0.98, null, 4.77],
];

// The original population had one share assigned to formation and four
// left in suspension. We enlarged the latter fourfold. Draw four shares
// from those same seventeen, separately for carbon and ivory.
export const CAPTURE = 4;
const RESERVE = (17 - CAPTURE) / CAPTURE;

function crossings(banks) {
  const byDestination = new Map();
  const rng = random(6752);
  for (const rows of [carbon, ivory, carbonCrossings, ivoryCrossings]) {
    const black = rows === carbon || rows === carbonCrossings;
    for (const [id, order, pull, x, y, z, radius, tilt, bearing, density, drift, curl] of rows) {
      const b = {
        id: banks.length,
        independent: true,
        black,
        cap: -1,
        pos: [x, y, z],
        radius,
        tilt,
        bearing,
        drift,
        seed: rng() * 2 * PI,
        take: 0,
        folds: [],
        curl,
        weight: density * radius * radius,
      };
      banks.push(b);
      if (!byDestination.has(id)) byDestination.set(id, []);
      byDestination.get(id).push({ bank: b, order, pull });
    }
  }
  return byDestination;
}

function allocate(banks, black) {
  // Only assign the uncommitted part after all withdrawals are known.
  // Small channel rolls are almost entirely entrained. Broad banks in
  // open water and the deep strata below the ranks hold the long tail.
  let remaining = 0,
    weight = 0;
  const sources = banks.filter(b => b.black === black);
  for (const b of sources) {
    const [x, y, z] = b.pos;
    const outer = ease(9.1, 13.93, max(Math.abs(x), -z));
    const low = ease(3.36, 4.94, -y);
    const area = b.independent ? b.weight : b.take;
    if (b.cap >= 0) {
      b.reserve = 0;
      b.free = (b.cap < 2 ? 0.77 : 0.54) * b.take;
    } else if (b.channel) {
      b.reserve = 0;
      b.free = 0.048 * b.take + (0.039 + 0.056 * ease(8.75, 11.62, z)) * b.radius * b.radius;
    } else {
      const open = b.independent
        ? 0.355 * ease(3.61, 5.43, b.radius) * (0.035 + 0.965 * outer)
        : 0.022 + 0.978 * max(outer, low);
      b.reserve = area * open;
      b.free = 0.048 * b.take + (0.041 + 0.34 * ease(8.95, 11.37, z)) * area;
    }
    // Leave a thin living skin in the channel. The stock assigned
    // below to the deep reservoirs is outside this local budget.
    if (b.cap < 0) b.free = min(b.free, 0.49 * b.take);
    remaining += RESERVE * b.take - b.free;
    weight += b.reserve;
  }
  for (const b of sources) {
    b.free += (remaining * b.reserve) / weight;
    b.initial = b.take + b.free;
  }
}

const finish = {
  e2: 6.55,
  g1: 8.06,
  h8: 9.48,
  f1: 10.87,
  d8: 11.38,
  c7: 11.76,
  c8: 13.72,
  e1: 14.4,
  b8: 13.55,
  b1: 13.69,
};
export const featured = o => !!(o.star || o.guard);
export const collection = o => {
  const start = o.guard ? (o.black ? 7.12 : 7.03) : o.start;
  // A distant column spans several squares and has a much longer
  // return current. Keep it suspended through the foreground pass.
  const length = o.size > 4 ? 1.63 : 1;
  const end = o.guard ? (o.black ? 11.94 : 11.71) : o.start + o.span * length;
  // Include a short residence time for the last returning eddy even
  // on a thin square. Complete the last seal before landing.
  const stop = !o.tile && featured(o) ? finish[o.id] : min(o.land, end + (o.tile ? 0.075 : 0.16) * o.span);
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

export function transferred(fold, t) {
  const { depart, peel, arrive, sweep, mass, bank } = fold;
  const share = bank.cap < 0 ? 1 : supplied(fold, inventory(bank, t).share);
  const gone = mass * ease(depart, depart + peel, t);
  const caught = mass * ease(arrive, arrive + sweep, t);
  return { free: mass * share - gone, travelling: gone - caught, caught };
}

const supply = { N: 3.11, P: 0.484, B: 0.753, R: 0.966, Q: 0.984, K: 1.217, S: 0.68 };
const colors = (o, j) => (o.black ? 1 : 0) + '/' + j.slice(0, 3).join('/');

// A common, low current supplies the smaller squares. The more distant
// back ranks pass through a larger, less concentrated stratum.
// A pair of intertwining streams on each side of the shot. Neighbouring
// files draw from common bends. The high crests lie beyond the dolly.
function outlying(o) {
  const side = Math.sign(o.x0);
  const next = Math.round(o.z0 / 4.8);
  const high = o.size > 3;
  const inlet = (j, i) => {
    // Ivory from the westernmost print curls into c1. The right-hand
    // mouth supplies two squares on the near edge of the board.
    if (j === 2 && !high && !o.black && !o.tile && side < 0 && i === 1)
      return cap(2, 1.53, -0.25, [2.86, 4.74, -1.37, 0.72, 1.42]);
    if (j === 2 && o.black && o.tile && side > 0 && i === 1) return cap(3, 1.86, 0.68, [2.82, 4.88, 1.93, 2.07, 3.39]);
    const k = j * 2.14 + i * 3.87 + side + (o.black ? 4.6 : 0);
    const z = j * 4.8 + sin(k) * 1.14;
    if (o.tile)
      return [
        side * (3.8 + 2.2 * i + 1.61 * cos(k)),
        -4.42 + 0.74 * cos(k - 3),
        z,
        2.45 + 0.77 * sin(k + 1),
        sin(k + 2) * 0.4,
      ];
    const wall = (high ? 14.61 : 10) + 2.34 * cos(k + 3);
    return [side * (wall + i * 1.2), 0.75 + 3.84 * cos(k + 0.5), z, 3.86 + cos(k), 0.91 * sin(k + 0.41)];
  };
  const j = next + (o.z0 > next * 4.8 ? 1 : -1);
  return o.tile ? [inlet(next, 0), inlet(j, 1)] : [inlet(next, 0), inlet(next, 1), inlet(j, 0)];
}

// Each bank has a preferred lip and a turn in the plane transverse to
// the pull. Fix both in world space before playback. The target can move
// quickly (particularly the knights) without flipping the upstream curl.
function bend(b, receiver) {
  const { o, height, start, end } = receiver;
  const t = mix(start, end, 0.57);
  const p = pose(o, t);
  const a = bankPosition(b, t);
  const x = p.pos[0] - a[0],
    y = p.pos[1] + 0.5 * height * p.size - a[1],
    z = p.pos[2] - a[2];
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

// The two central jets feed the first square and pawn. The side jets
// keep their own outlets into the later ranks. Inside the turn the
// ivory knight shares two sources with the bishop and king, so it
// takes only a small late return from those banks.
function drawWeight(o, bank) {
  if (bank.cap === 0) return 4;
  if (bank.cap === 1) return 8;
  if (o.guard && !o.black && bank.pos[2] > 0 && bank.pos[0] < 4.2) return 0.27;
  return 1;
}

function distribute(receiver, rolls, phase) {
  const { pools, folds, o } = receiver;
  const crests = pools.map((bank, i) => ({
    bank,
    order: bank.cap >= 0 ? 0.38 : (i + 0.5) / pools.length,
    pull: drawWeight(o, bank),
  }));
  crests.push(...rolls);
  receiver.pools = crests.map(c => c.bank);
  const sequence = folds.filter(f => f.bank.cap < 2);
  const active = crests.filter(c => c.bank.cap < 2).sort((a, b) => a.order - b.order);
  const count = active.length;
  // Spread the exploratory circuits over many banks. Then group
  // consecutive arrivals from the same bank so a broad sheet peels
  // away as a whole before it divides into anatomical tributaries.
  sequence.sort((a, b) => a.arrive - b.arrive + (a.sweep - b.sweep) * 0.5);
  const tips = sequence.length >= 2 * count ? count : 0;
  for (let i = 0; i < tips; i++) sequence[i].bank = active[(phase + i) % count].bank;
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

function launch(receiver, starts) {
  const { o, start, end, pools } = receiver;
  const span = end - start;
  const special = featured(o);
  const bends = new Map(pools.map(b => [b, bend(b, receiver)]));
  for (const { fold: f, pace, release, delay } of starts) {
    const b = f.bank;
    const { side, flip } = bends.get(b);
    f.bend = side;
    f.flip = flip;
    f.turn = 0.78 * sin(2.39 * b.seed + o.seed) + 0.22 * f.turn;
    const dist = hypot(b.pos[0] - o.x0, b.pos[1] - o.y0, b.pos[2] - o.z0) / o.size;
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
    b.take += f.mass;
    b.folds.push(f);
  }
}

export function reservoirs(bodies, anatomy) {
  const banks = [],
    receivers = [],
    named = new Map();
  const rng = random(9284);
  const bank = (o, row) => {
    const key = colors(o, row);
    if (named.has(key)) return named.get(key);
    const [x, y, z, r, tilt, drift, cap = -1] = row;
    const b = {
      id: banks.length,
      black: o.black,
      cap,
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
    if (special) for (const b of pools) b.channel = true;
    const { start, end, stop } = collection(o);
    // Equivalent cross section in square world units. The excess mass
    // of the distant giants is compressed as they come back to file.
    const mass =
      CAPTURE *
      supply[o.kind] *
      (o.tile && !special ? 0.54 : 1) *
      o.size ** (special ? 2 : 1.12) *
      (o.black ? 1 : 0.815);
    const receiver = { o, start, end, stop, last: start, mass, folds: [], pools, height: TALL[o.kind] || 0.16 };
    receivers.push(receiver);
  }
  const extra = crossings(banks);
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
        b = pools[(j + phase) % pools.length];
      let when = guide.arrival + 0.052 * (rand() - 0.5);
      if (o.kind === 'N') {
        // Separate the first, light circuit from the two heavy returns.
        when += 0.014 - 0.077 * ease(0.435, 0.296, when) - 0.099 * ease(0.826, 0.641, when) * ease(0.411, 0.548, when);
      } else if (!o.tile) when -= 0.082 * ease(0.64, 0.35, when);
      if (o.guard) when += 0.023 - 0.012 * when;
      // Bring the deep fold over the shoulder while there is still a
      // clean view through it to the next piece.
      if (o.kind === 'N' && special) when -= (o.guard ? 0.011 : 0.077) * ease(0.65, 0.82, guide.arrival);
      if (o.tile) when = when * 0.95;
      // Narrow the first few lips in time. Give the faint scaffolding
      // a beat in open water before the two large returns overtake it.
      const first = o.kind === 'N' ? ease(0.524, 0.432, guide.arrival) : 0;
      when -= first * (0.081 + 0.048 * ease(0.32, 0.425, guide.arrival));
      const contour = o.kind === 'N' ? ease(0.475, 0.545, guide.arrival) * ease(0.733, 0.666, guide.arrival) : 0;
      const surge = ease(0.59, 0.613, guide.arrival - (guide.fringe ? 0.039 : 0));
      const upper = guide.fringe && guide.arrival > 0.58;
      when += contour * mix(upper ? -0.116 : -0.046, 0.036, surge);
      // The bishop enters on the second turn. Keep its high return
      // visible a beat longer as the last stream clears the rook.
      if (special && !o.tile && o.kind !== 'N') {
        const advance = o.id === 'f1' ? -0.031 : o.id === 'h8' ? 0.042 : 0.026;
        when -= advance * ease(0.31, 0.68, when);
      }
      const sweep =
        min((o.kind === 'N' ? 0.079 : 0.202) + 0.118 * rand(), 1.94 * (1 - when), 1.18 * when) *
        span *
        (1 - 0.55 * first - 0.41 * contour);
      // The far edge of a returning wave stays in circulation longer.
      // Its head can have settled before its last outward branch lands.
      // Give the mane and the last turn of the plinth the widest detour.
      const last = guide.arrival;
      const curl =
        o.kind === 'N'
          ? guide.fringe
            ? ease(0.69, 0.875, last)
            : 0.12 * ease(0.766, 0.895, last)
          : 0.49 * ease(0.765, 0.946, last);
      const delay = (o.guard ? 1 : 0.67) * (stop - end) * curl * (0.55 + 0.28 * sin(1.17 * j + o.seed));
      const arrive = start + span * when - 0.5 * sweep + delay;
      const pace = rand(),
        release = rand();
      const fold = {
        guide,
        bank: b,
        owner: o.index,
        mass: (mass * guide.weight) / total,
        arrive,
        sweep,
        phase: rand() * 2 * PI,
        reverse: rand() < 0.5 && !guide.forward,
        turn: (rand() > 0.46 ? 1 : -1) * (0.54 + 0.87 * rand()),
      };
      starts.push({ fold, pace, release, delay });
      receiver.last = max(receiver.last, arrive + sweep);
      receiver.folds.push(fold);
    }

    const rolls = extra.get(o.tile ? '#' + o.id : o.id);
    if (rolls) distribute(receiver, rolls, phase);
    launch(receiver, starts);
  }
  allocate(banks, false);
  allocate(banks, true);
  for (const b of banks) {
    if (b.cap < 0) continue;
    // Claim successive lengths of the *same* parcel train. Give the
    // nose time to arrive before pulling on the next part of the jet.
    let assigned = 0;
    for (const f of b.folds.sort((a, c) => a.arrive - c.arrive)) {
      f.offset = assigned;
      assigned += f.mass;
      const ready = inlets[b.cap].ready(assigned / b.initial);
      f.depart = max(f.depart, ready + 0.047);
      f.peel = min(f.peel, f.sweep + 0.81 * (f.arrive - f.depart));
    }
  }
  return { banks, receivers };
}

// Fraction of the descent still to go, independent of the amount
// captured. The descent carries whole banks below the playing surface.
export const suspended = t => 1 - ease(10.68, 14.62, t);

// The slow, unclaimed part rides with its bank. The inlet banks stay
// tied to Photography until their stems have left the top of the shot.
// On the crane the free ink is swept below and out past the four rails.
export function bankPosition(b, t, caps, out = [0, 0, 0]) {
  const { pos, seed: k, radius: r, cap } = b;
  const time = 0.36 * t + k;
  const settle = 1 - suspended(t);
  const inlet = cap >= 0 && caps?.[cap];
  const tether = inlet ? 1 - ease(cap < 2 ? 2.39 : 2.81, 3.51, t) : 0;
  const coast = 1.65 * r * settle;
  const a = Math.atan2(pos[2], pos[0]);
  out[0] = pos[0] + r * 0.19 * sin(time) + cos(a) * coast;
  out[1] = pos[1] + r * 0.176 * cos(time * 1.31) + 0.16 * sin(k + t * 0.58);
  out[2] = pos[2] + r * 0.163 * sin(time * 0.87) + sin(a) * coast;
  if (b.drift) {
    const [from, to, x, y, z] = b.drift;
    // The slow drift carries the entire roll, including its residue.
    // Most of the motion now comes from the individual withdrawals.
    const current = ease(from, to, t) * (b.cap >= 0 ? 1 : 0.37);
    out[0] += current * x;
    out[1] += current * y;
    out[2] += current * z;
  }
  out[1] = mix(out[1], -5.5 - r, settle);
  if (tether) for (let j = 0; j < 3; j++) out[j] = mix(out[j], inlet[j], tether);
  return out;
}

// Evaluate the four populations independently of view or render order.
// Only splitting the delivered mass between liquid and solid needs
// quadrature. The three totals above are exact even between samples.
export function account(receiver, t, locked) {
  let free = 0,
    travelling = 0,
    liquid = 0,
    solid = 0;
  for (const f of receiver.folds) {
    const d = transferred(f, t);
    free += d.free;
    travelling += d.travelling;
    if (d.caught === 0) continue;
    if (t >= receiver.stop) {
      solid += d.caught;
      continue;
    }
    let set = 0;
    const end = clamp((t - f.arrive) / f.sweep);
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * end,
        b = ((i + 1) / 48) * end;
      set += f.mass * (ease(0, 1, b) - ease(0, 1, a)) * locked(receiver, f, (a + b) * 0.5, t);
    }
    solid += set;
    liquid += d.caught - set;
  }
  return { free, travelling, liquid, solid };
}
