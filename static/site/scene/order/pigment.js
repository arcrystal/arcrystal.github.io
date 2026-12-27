// Finite supplies in world space. A strip is a continuous population of
// parcels, labelled by (u,v) on a folded surface. Each label belongs to
// exactly one source and, for captured material, one receiver. Neither
// visibility nor tessellation is an input to the transport.
import { TALL } from '../staunton.js';
import { ease, clamp, random, mix, leads } from './passage.js';
import { inlets } from './currents.js';

const { cos, sin, hypot, min, max, PI } = Math;

// Source centres, half lengths and inclinations along the channel.
// Capture from the *same* bank on both sides of a bend. e5 and e2 use
// the actual submerged ends of the two photographed columns as well.
// Optional drifts give onset, end and a world displacement. The crest
// and its residual layers are swept out together, across the low turn
// and up the walls of the channel. The camera never enters this field.
function cap(i, radius, tilt, drift) {
  const [, , x, z] = leads[i];
  return [x, 1.34, z, radius, tilt, drift, i];
}
const beds = {
  e5: [
    cap(0, 1.17, 0.24),
    [-1.79, -0.55, 11.36, 2.9, 0.57],
    [0.82, -1.94, 8.44, 2.13, -0.33],
    [3.73, 3.57, 10.1, 1.75, -1.2],
  ],
  e2: [
    cap(1, 1.12, -0.63),
    [5.86, -1.34, 11.7, 1.98, 0.06],
    [3.61, -1.93, 8.41, 2.31, -0.71],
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
    [-5.47, 3.42, -2.72, 3.25, 1.31, [6.4, 9.26, 0.27, 4.53, -1.23]],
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
    [-8.71, 6.24, -6.3, 4.91, 0.23],
    [-4.76, 0.78, 1.12, 2.59, 0.32, [7.31, 9.89, -1.76, -2.7, 0.85]],
    [-7.24, -3.14, -6.75, 3.32, 0.11],
    [-3.25, 6.13, -2.54, 3.94, -0.45, [7.16, 11.4, -2.28, 1.32, -1.53]],
    [-1.18, 2.86, -8.71, 3.43, 0.57],
    [-13.48, 3.56, -2.74, 3.98, -1.23],
    [-0.64, -2.58, -5.34, 4.5, -0.48],
    [-5.47, 3.42, -2.72, 3.25, 1.31, [6.4, 9.26, 0.27, 4.53, -1.23]],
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

// Keep capture fixed. Of the three additional shares of loose ink,
// one quarter rides on the feeding banks and the rest splits evenly
// between two crossing sets of independent currents.
const looseFactor = 4;
const dispersed = (looseFactor - 1) * 0.75;
// Centre, radius, tilt, bearing, relative density and optional drift.
const carbon = [
  // The dive and the outside of the low bend under the pawn.
  [-2.92, 2.4, 10.28, 2.35, 0.71, -0.34, 0.51],
  [0.18, -1.12, 12.06, 2.41, -0.49, 0.21, 0.23, [2.3, 4.4, -1.15, -0.51, 0.42]],
  [2.31, 4.05, 9.09, 2.86, 0.51, -0.23, 0.37, [3.41, 5.65, -2.4, 1.12, 0.28]],
  [8.56, -1.49, 9.23, 3.78, 0.08, -0.95, 0.68],
  [12.72, 2.35, 6.04, 4.79, -1.08, 0.57, 1.13],
  // The climb past the knight and over the rook.
  [6.91, 3.41, 10.06, 2.06, 0.61, 0.26, 0.32],
  [3.58, 5.6, 6.47, 2.72, -0.43, -0.65, 0.26, [5.11, 7.26, -1.28, 1.41, 0.26]],
  [8.7, -0.59, 4.41, 3.17, -0.53, 0.72, 0.69],
  [7.78, 6.39, 1.68, 4.48, 0.29, -0.12, 0.89],
  [2.62, 0.03, 6.32, 2.21, 0.43, 0.28, 0.28, [6.14, 8.26, 0.25, -2.32, 1.11]],
  // Cross the channel below the queen, then turn up behind the bishop.
  [2.18, 5.23, 2.53, 2.44, -0.73, -0.42, 0.47],
  [-1.17, -2.43, 4.28, 3.36, 0.18, 0.56, 0.41],
  [-7.36, -0.36, 4.38, 4.42, 0.77, 0.27, 0.89],
  [0.27, 2.89, 0.39, 2.04, 0.69, 0.31, 0.29, [7.93, 10.2, 1.34, 2.85, -1.17]],
  [-2.34, -1.33, 1.2, 1.91, -0.38, -0.27, 0.22, [9.34, 11.3, -1.91, -0.43, 0.09]],
  // Deep water behind the two rising knights.
  [-7.84, 1.78, -2.36, 3.33, 1.23, 0.68, 0.64],
  [0.28, 2.91, -3.59, 3.24, -0.29, -0.54, 0.55, [9.21, 11.67, 1.41, -0.26, 0.38]],
  [5.5, -0.82, -6.92, 5.45, 0.74, -0.53, 1.35],
  [-5.4, 4.52, -9.66, 5.26, 0.08, -0.52, 1.53],
  [10.29, 1.64, -3.75, 4.82, -0.14, -0.42, 1.14],
];
const ivory = [
  [-0.69, 1.25, 9.77, 2.64, -0.82, 0.3, 0.32, [2.61, 4.35, -1.18, -1.35, 0.47]],
  [2.65, -0.86, 12.36, 2.34, 0.54, 0.72, 0.27],
  [0.72, 3.77, 10.98, 2.33, 0.1, -0.36, 0.2],
  [3.54, -1.94, 6.84, 3.31, 0.18, -0.27, 0.43],
  [7.88, 1.74, 4.57, 3.01, -0.31, 0.55, 0.58],
  [6.01, 1.25, 10.38, 1.59, -0.86, -0.38, 0.23, [4.27, 6.2, 1.4, -0.59, 0.45]],
  [2.03, 4.53, 6.69, 2.64, 0.45, -0.59, 0.32, [5.46, 7.51, -0.81, 1.05, -0.07]],
  [8.63, 5.23, 5.16, 3.39, 0.73, 0.21, 0.48],
  [11.33, 0.56, 0.82, 4.62, -0.36, 0.31, 0.94],
  [3.97, 4.31, 3.22, 2.58, 0.67, 0.84, 0.27, [6.12, 8.27, 2.14, 0.62, -1.11]],
  [-1.92, 0.56, 0.53, 2.69, 0.79, 0.14, 0.43, [7.22, 10.12, -2.28, 5.37, -3.41]],
  [-4.19, -2.37, 3.41, 3.53, 0.24, 0.36, 0.69],
  [0.21, -1.95, 5.9, 2.22, -0.43, 0.28, 0.31],
  [-1.47, 3.59, 5.54, 2.21, 0.78, -0.29, 0.46],
  [-1.67, 2.35, 2.68, 1.85, 0.34, 0.67, 0.2, [8.48, 10.83, -2.25, 1.39, -0.31]],
  [1.48, -1.64, 0.11, 2.14, -0.63, 0.25, 0.27],
  [-6.47, 1.55, -6.25, 4.21, 0.92, 0.32, 0.93],
  [-3.29, -1.36, -6.01, 4.54, -0.43, -0.35, 1.07],
  [1.47, 5.13, -5.9, 4.44, -0.54, 0.06, 0.81],
  [6.62, 3.89, -0.68, 3.26, -1.13, 0.42, 0.78],
];

// A second set of rolls winds across the first. Narrow lips pass the
// camera at the outside of each bend. The wider turns carry the bulk
// of the ink beyond the silhouettes, within the same channel.
const carbonCrossings = [
  [-2.76, 0.59, 12.37, 1.87, -0.57, 0.65, 0.23, [1.78, 3.46, 0.73, -1.84, -0.45]],
  [-1.28, 3.81, 7.46, 3.18, -0.27, 0.61, 0.33],
  [2.06, -1.61, 9.51, 2.23, 0.29, -0.36, 0.17, [3.19, 5.21, 1.02, -1.64, -0.72]],
  [6.41, 1.31, 11.28, 2.41, -0.84, 0.48, 0.32, [3.4, 5.73, 1.56, 0.45, 0.71]],
  [6.41, 1.59, 3.72, 3.06, -1.18, -0.77, 0.51, [4.63, 6.44, 0.87, -3.66, -0.89]],
  [4.08, 4.64, 8.15, 1.94, 0.14, 0.57, 0.19, [4.17, 6.59, -1.48, 1.47, -0.71]],
  [11.32, 5.98, 9.71, 2.85, -0.51, 0.73, 0.48],
  [8.12, 2.37, 5.27, 1.59, 1.14, 0.34, 0.17, [5.09, 7.08, 1.72, -0.16, 1.63]],
  [3.43, 1.23, 4.13, 1.98, -0.48, -0.34, 0.19, [5.46, 7.63, -0.74, -3.64, -0.62]],
  [4.21, 5.75, 4.63, 2.28, -0.16, -0.78, 0.22, [6.26, 8.25, -1.12, 0.97, -0.83]],
  [-3.35, 2.31, 6.43, 3.62, -0.55, 0.68, 0.55],
  [0.37, -2.64, 1.97, 2.73, -0.42, -0.57, 0.24, [7.25, 9.31, 0.87, -1.34, -0.37]],
  [2.72, 2.28, 0.63, 2.05, 0.72, 1.11, 0.26, [7.55, 9.73, 1.62, 0.71, -1.83]],
  [-2.68, 2.42, 3.48, 1.68, -1.04, -0.42, 0.23, [8.08, 10.02, -1.8, 1.61, 0.72]],
  [-4.26, -1.62, -1.52, 2.01, 0.33, 0.42, 0.33],
  [-0.51, -0.52, -2.91, 2.91, 0.48, 0.61, 0.39, [9.42, 11.63, 1.18, -1.43, -0.68]],
  [1.92, 5.83, -2.49, 3.35, 0.28, -0.43, 0.27, [9.14, 11.61, 0.83, 0.92, -0.48]],
  [-9.41, 0.43, -5.68, 4.97, -0.61, 0.51, 1.46],
  [2.92, 2.09, -8.53, 4.67, 0.49, -0.86, 1.29],
  [11.68, -1.05, -1.76, 5.35, 0.71, 0.32, 1.16],
];
const ivoryCrossings = [
  [2.29, 2.36, 11.93, 1.69, -0.63, 0.84, 0.26, [2.21, 3.95, 1.65, 1.32, -0.32]],
  [-2.99, -0.69, 10.52, 2.96, 0.46, -0.5, 0.44],
  [2.06, 0.18, 6.38, 2.41, -0.27, 0.72, 0.29, [3.39, 6.21, -1.85, -2.31, 0.38]],
  [0.36, 3.95, 8.24, 2.54, -0.92, 0.19, 0.39],
  [8.28, -1.96, 11.43, 3.17, -0.37, 0.68, 0.59],
  [3.1, -1.04, 8.22, 1.73, -0.44, 0.32, 0.27],
  [6.83, 5.25, 6.09, 2.13, 0.22, -0.48, 0.23, [5.14, 7.4, 0.65, 1.24, 1.18]],
  [10.13, 2.52, 6.21, 2.92, 1.18, 0.28, 0.57],
  [5.23, 0.57, 2.28, 3.08, -0.22, 0.46, 0.49, [6.14, 8.06, 1.71, -1.26, -0.52]],
  [2.92, 4.38, 5.58, 1.63, -0.44, 0.82, 0.2, [6.43, 8.19, 0.23, 1.58, 0.92]],
  [-1.72, -0.44, 1.96, 2.43, -0.39, -0.43, 0.39, [7.48, 9.36, -2.45, -2.12, -0.87]],
  [-4.95, 0.75, 5.78, 3.37, -1.08, 0.32, 0.53],
  [0.39, 3.78, 2.68, 2.17, 0.57, -0.53, 0.22, [7.45, 10.92, 1.11, 1.49, -0.38]],
  [2.89, -1.29, 5.19, 1.96, -0.49, 0.36, 0.21, [7.44, 9.94, 0.64, -0.79, 1.11]],
  [-4.59, 1.67, -2.78, 2.51, -0.54, 0.11, 0.42, [8.37, 11.12, -1.67, 1.49, -1.69]],
  [-3.75, -0.62, 0.37, 1.87, 0.14, -0.92, 0.24, [9.22, 11.67, -0.84, -1.65, -0.23]],
  [2.51, 2.49, -2.17, 2.75, 0.82, -0.39, 0.41, [9.1, 11.43, 2.23, 0.33, -0.53]],
  [-9.58, -1.86, -3.67, 4.18, 0.52, -0.22, 1.17],
  [6.36, 4.12, -6.75, 4.87, 0.35, 0.89, 1.08],
  [-1.56, 3.84, -7.89, 4.76, -0.69, -0.23, 0.98],
];

// Weight by area so a long roll stays concentrated.
// Use a separate seed sequence to leave the capture paths unchanged.
export function surroundingCurrents(banks) {
  const rng = random(6752);
  function distribute(rows, black) {
    const supply = banks.reduce((sum, b) => sum + (b.black === black && b.cap < 0 ? b.free : 0), 0);
    const weight = ([, , , radius, , , density]) => radius ** 2 * density;
    const scale = (0.5 * dispersed * supply) / rows.reduce((sum, row) => sum + weight(row), 0);
    return rows.map(row => {
      const [x, y, z, radius, tilt, bearing, , drift] = row;
      return {
        ambient: true,
        black,
        pos: [x, y, z],
        radius,
        tilt,
        bearing,
        drift,
        seed: rng() * 2 * PI,
        cap: -1,
        free: scale * weight(row),
      };
    });
  }
  return [
    ...distribute(carbon, true),
    ...distribute(ivory, false),
    ...distribute(carbonCrossings, true),
    ...distribute(ivoryCrossings, false),
  ];
}

// The four photographic inlets keep their entire extra share at
// the tip, following the same arrival curve as the original ink.
export function looseMass(bank, stock) {
  if (bank.cap >= 0) return looseFactor * stock.unclaimed;
  return bank.ambient ? bank.free : (looseFactor - dispersed) * bank.free;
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
    share: min(1, 5 * received),
  };
}

export function transferred(fold, t) {
  const { depart, arrive, sweep, mass, bank } = fold;
  const share = bank.cap < 0 ? 1 : inventory(bank, t).share;
  const gone = mass * ease(depart, depart + sweep, t);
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
    if (j === 2 && o.black && o.tile && side > 0 && i === 1)
      return cap(3, 1.86, 0.68, [2.82, 4.88, 1.93, 2.07, 3.39]);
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
    const { start, end, stop } = collection(o),
      span = end - start;
    const routes = anatomy[o.kind];
    const total = routes.reduce((v, guide) => v + guide.weight, 0);
    // Equivalent cross section in square world units. The excess mass
    // of the distant giants is compressed as they come back to file.
    const mass =
      supply[o.kind] * (o.tile && !special ? 0.54 : 1) * o.size ** (special ? 2 : 1.12) * (o.black ? 1 : 0.815);
    const receiver = { o, start, end, stop, last: start, mass, folds: [], pools, height: TALL[o.kind] || 0.16 };
    receivers.push(receiver);
    const rand = random(1487 + 171 * o.index);
    const phase = Math.floor(rand() * pools.length);
    for (let j = 0; j < routes.length; j++) {
      const guide = routes[j],
        b = pools[(j + phase) % pools.length];
      let when = guide.arrival + 0.052 * (rand() - 0.5);
      if (o.kind === 'N') {
        // Separate the first, light circuit from the two heavy returns.
        when +=
          0.014 - 0.077 * ease(0.435, 0.296, when) - 0.099 * ease(0.826, 0.641, when) * ease(0.411, 0.548, when);
      } else if (!o.tile) when -= 0.082 * ease(0.64, 0.35, when);
      if (o.guard) when += 0.023 - 0.012 * when;
      // Bring the deep fold over the shoulder while there is still a
      // clean view through it to the next piece.
      if (o.kind === 'N' && special) when -= (o.guard ? 0.011 : 0.021) * ease(0.65, 0.82, guide.arrival);
      if (o.tile) when = when * 0.95;
      // Narrow the first few lips in time. Give the faint scaffolding
      // a beat in open water before the two large returns overtake it.
      const first = o.kind === 'N' ? ease(0.524, 0.432, guide.arrival) : 0;
      when -= first * (0.081 + 0.048 * ease(0.32, 0.425, guide.arrival));
      const contour = o.kind === 'N' ? ease(0.475, 0.545, guide.arrival) * ease(0.733, 0.666, guide.arrival) : 0;
      const surge = ease(0.59, 0.613, guide.arrival - (guide.fringe ? 0.039 : 0));
      const upper = guide.fringe && guide.arrival > 0.58;
      when += contour * mix(upper ? -0.116 : -0.046, 0.036, surge);
      const dist = hypot(b.pos[0] - o.x0, b.pos[1] - o.y0, b.pos[2] - o.z0) / o.size;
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
      const delay = (stop - end) * curl * (0.55 + 0.28 * sin(1.17 * j + o.seed));
      const arrive = start + span * when - 0.5 * sweep + delay;
      const flight =
        span * (1 - 0.235 * contour) * min(special ? 0.442 : 0.27, 0.163 + 0.032 * dist + 0.066 * rand());
      const depart = max(
        start + 0.021 * span * rand(),
        arrive - flight - 0.29 * delay,
        b.cap >= 0 ? inlets[b.cap].ready + 0.047 : 0,
      );
      const fold = {
        guide,
        bank: b,
        owner: o.index,
        mass: (mass * guide.weight) / total,
        depart,
        arrive,
        sweep,
        phase: rand() * 2 * PI,
        reverse: rand() < 0.5 && !guide.forward,
        turn: (rand() > 0.46 ? 1 : -1) * (0.54 + 0.87 * rand()),
      };
      receiver.last = max(receiver.last, arrive + sweep);
      b.take += fold.mass;
      b.folds.push(fold);
      receiver.folds.push(fold);
    }
  }
  // Allocate the quartet *after* sharing. A second receiver cannot
  // withdraw pigment that is already travelling to its neighbour.
  for (const bank of banks) {
    bank.free = 4 * bank.take;
    bank.initial = bank.free + bank.take;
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
    const current = ease(from, to, t);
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
