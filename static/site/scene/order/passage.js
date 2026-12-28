// Distances are in live board squares. All animation here is a function of
// scene time, including the history of bodies now behind the lens.
import { frameCamera, startSlots, TYPES } from '../staunton.js';
import { ORDER_SCENE } from '../../lerp.js';
export const { duration: DURATION, impact: IMPACT } = ORDER_SCENE;
// The submerged tray still transmits the darkroom until first contact.
export const IMMERSED = 1.22;
export const CROSSING = 2.12;
// The contact plane is the underside of the lacquered rail. The expanding
// front clears more squares per second out on the foreshortened flats.
export const BED = Object.freeze({ half: 4.42, depth: .229, lift: 1.28, speed: 10.6, spread: .54 });
export function waveArrival(x, z) {
  const r = Math.hypot(Math.max(0, Math.abs(x)-BED.half), Math.max(0, Math.abs(z)-BED.half));
  return r / (BED.speed + BED.spread*r);
}
export const clamp = x => Math.max(0, Math.min(1, x));
export const mix = (x, y, t) => x + (y - x) * t;
export function ease(a, b, x) {
  const f = clamp((x - a) / (b - a));
  return f * f * (3 - 2 * f);
}

// Ease the pixel and geometry budgets together when rotating a phone
// or dragging a window through the narrow layout.
export const compactView = (w, h) => 1 - ease(610, 690, w) * ease(430, 510, h);

export function random(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  };
}

// Spatial control points in board squares. The dolly goes around the
// first bank, past the rook and down across the channel to the king.
// Seconds, east, height, south. A guide shapes the arc between timed
// landmarks without imposing another speed change.
const guide = 'guide';
const route = [
  [0, 0, 4.6, 24.6],
  [1.32, 0, 4.1, 23],
  [2.15, 0, 2.80, 21.55],
  [3.10, .035, 1.73, 20.16],
  [3.86, .68, .67, 18.52, guide],
  [4.43, 2.10, .63, 16.87],
  [5.25, 4.02, 2.14, 14.54, guide],
  [6.14, 4.78, 3.36, 11.68],
  [6.97, 3.55, 3.16, 9.32, guide],
  [7.68, 1.49, 1.88, 7.67, guide],
  [8.51, -.61, .47, 6.06],
  [9.56, -2.73, -.18, 4.36, guide],
  [10.39, -3.26, .48, 2.48, guide],
  [11.10, -2.51, 1.84, 1.68],
  [11.82, -2.8, 4.34, 1.86, guide],
  [12.69, -2.34, 7.97, 4.61],
  [14.06, -1.31, 12.89, 9.33],
  [IMPACT, ...frameCamera(1.2).eye],
];

// Look into the next bend a little before the eye gets there. At the
// low point let the king hold our gaze as the dolly cranes backwards.
// Seconds, yaw, pitch and bank in degrees, tangent of half vertical FOV.
const gaze = [
  [2.15, 0, 0, 0, .53],
  [3.10, 12, -15, -3, .553],
  [3.91, 35, -5.7, -6, .578],
  [4.38, 36.8, 8, -5, .591],
  [4.95, 27, 14, -1, .607],
  [5.57, -2.1, 1.4, 4.5, .579],
  [6.22, -36, -18.4, 7.5, .513],
  [6.90, -56, -25, 6, .546],
  [7.54, -58, -23, 3, .563],
  [8.14, -48, -16, -1, .564],
  [8.81, -30, -1, -6, .575],
  [9.56, -5, 9, -8, .599],
  [10.32, 14, 8, -6, .629],
  [10.78, 24, 2, -5, .666],
  [11.32, 39, -18, -4, .682],
  [11.95, 42, -44, -5, .65],
  [12.78, 27, -56, -3, .55],
  [14.08, 8, -53, -1, .50],
  [IMPACT, 0, -.9 * 180 / Math.PI, 0, .44],
];

// Solve the cubic spline once, matching velocity and acceleration at
// every join. The first column is the parameter, in seconds or squares.
function curve(keys, { stopAtStart, stopAtEnd } = {}) {
  const n = keys.length - 1;
  const slopes = keys.map(row => row.map(() => 0));
  const span = i => keys[i + 1][0] - keys[i][0];
  for (let j = 1; j < keys[0].length; j++) {
    const weight = [0];
    const rate = i => (keys[i + 1][j] - keys[i][j]) / span(i);
    if (!stopAtStart) slopes[0][j] = rate(0);
    if (!stopAtEnd) slopes[n][j] = rate(n - 1);
    for (let i = 1; i < n; i++) {
      const a = span(i - 1), b = span(i);
      const divisor = 2 * (a + b) - b * weight[i - 1];
      weight[i] = a / divisor;
      slopes[i][j] = (3 * (b * rate(i - 1) + a * rate(i)) - b * slopes[i - 1][j]) / divisor;
    }
    for (let i = n - 1; i > 0; i--) slopes[i][j] -= weight[i] * slopes[i + 1][j];
  }
  return t => {
    let i = 0, hi = n;
    while (hi - i > 1) {
      const mid = (i + hi) >> 1;
      if (t < keys[mid][0]) hi = mid;
      else i = mid;
    }
    const s = clamp((t - keys[i][0]) / span(i));
    return keys[i].slice(1).map((v, k) => {
      const j = k + 1;
      const m = (1 - s) * slopes[i][j] - s * slopes[hi][j];
      return mix(v, keys[hi][j], s * s * (3 - 2 * s)) + s * (1 - s) * span(i) * m;
    });
  };
}

// Measure the actual arcs, then key distance at just a few landmarks.
// A bend can be tightened without accelerating the camera on either side.
function dolly() {
  const point = curve(route.map(row => row.slice(0, 4)));
  const samples = [[0, ...point(0)]], marks = [[0, 0]];
  let distance = 0;
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1][0], b = route[i][0];
    for (let j = 1; j <= 24; j++) {
      const p = point(mix(a, b, j / 24));
      const last = samples.at(-1);
      distance += Math.hypot(...p.map((v, k) => v - last[k + 1]));
      samples.push([distance, ...p]);
    }
    if (route[i][4] !== guide) marks.push([b, distance]);
  }
  const position = curve(samples), travel = curve(marks, { stopAtEnd: true });
  return t => position(travel(t)[0]);
}

const eyeAt = dolly();
const lookAt = curve(gaze, { stopAtStart: true, stopAtEnd: true });
export function track(t) {
  const [yaw, pitch, bank, tan] = lookAt(t);
  const rad = Math.PI / 180;
  const eye = eyeAt(t);
  eye[2] += .224 * glide(2.12, -.18, t) + .118 * glide(3.37, 1.54, t);
  const crane = .147 * offset([11.52, IMPACT], t);
  const [x, y, z] = eye;
  eye[1] = y * Math.cos(crane) + z * Math.sin(crane);
  eye[2] = z * Math.cos(crane) - y * Math.sin(crane);
  return [...eye, rad * yaw, rad * pitch - crane, rad * bank, tan];
}

// Off-axis framing on phones. Let each feeding current lead the eye
// across the turn before looking down into the slower return.
const pan = curve([
  [3.1, 0], [3.86, -.156], [4.67, .167], [5.32, -.059],
  [6.45, .058], [7.22, .026], [8.03, -.185],
  [8.64, .19], [9.47, -.052], [10.29, -.06], [10.86, 0],
], { stopAtStart: true, stopAtEnd: true });

// Round the aspect cap so a moving lens can cross it smoothly.
function limit(scale, cap) {
  const d = Math.max(0, 1 - Math.abs(scale - cap) / 0.082);
  return Math.min(scale, cap) - (0.082 / 6) * d ** 3;
}

// Camera and current offsets need zero acceleration as they join the main path.
export function glide(a, b, t) {
  const u = clamp((t - a) / (b - a));
  return u ** 3 * (10 + u * (-15 + 6 * u));
}

// The screen window becomes the actual Chess viewport, continuously. We
// never swap cameras. The off-axis projection stays valid outside that box.
export function view(t, w, h, rect) {
  const [bx, by, bw, bh] = rect;
  const cam = frameCamera(bw / bh);
  const [x, y, z, yaw, pitch, roll, tan] = track(t);
  const dock = glide(IMPACT - 1.76, IMPACT, t);
  // Widen gently during the paired encounters on narrow screens.
  const group = ease(2.38, 3.51, t) * (1 - glide(11.64, 14.63, t));
  const tighten = glide(5.36, 6.87, t) * glide(9.84, 8.42, t);
  // On a foldable cover or a tall split window the ordinary portrait
  // cap can cut through both manes. Once submerged, keep the horizontal
  // angle of a 2.26:1 phone and expose more water above and below.
  const aspect = h / w;
  const framed = limit(aspect, 2.26);
  const tall = 1 + (aspect / framed - 1) * glide(1.93, 3.18, t) * glide(13.84, 11.62, t);
  const field = Math.pow(framed, 0.67 + 0.255 * group - 0.122 * tighten);
  const portrait = limit(Math.max(1, field), 1.64 + 0.38 * group) * tall;
  // Step back along the channel on phones. Keep both bases in frame
  // as the eye passes from the black rook to the white knight.
  const setback = 0.52 * ease(1.2, 2.1, aspect) * glide(1.66, 3.23, t) * glide(12.26, 10.94, t);
  const cp = Math.cos(pitch),
    sp = Math.sin(pitch),
    cy = Math.cos(yaw),
    sy = Math.sin(yaw);
  const fwd = [cp * sy, sp, -cp * cy],
    r = [cy, 0, sy],
    u = [-sy * sp, cp, cy * sp];
  const basis = (p, q, s) => p.map((v, j) => Math.cos(roll) * v + s * Math.sin(roll) * q[j]);
  const blend = (a, b) => a.map((v, i) => mix(v, b[i], dock));
  // The route already aims at the board. Correct only the difference
  // in the live box's aspect, so the dolly never accelerates twice.
  const end = route.at(-1);
  const eye = [x, y, z].map((v, i) => v - setback * fwd[i] + dock * (cam.eye[i] - end[i + 1]));
  const d = Math.max(0, t - IMPACT);
  const recoil = -.027 * Math.sin(d * 27) * Math.exp(-d * 8) * clamp(1 - 2 * d);
  // As the two sentries meet, open the lens and leave a little more
  // space behind the dark mane. The framing correction scales with the
  // cropped field and is gone before docking. Eye, aim and roll are shared.
  const narrow = glide(1.02, 1.78, aspect);
  const tablet = glide(0.79, 1.045, aspect) * glide(1.925, 1.345, aspect);
  const approach = 9.58 - 0.69 * glide(0.62, 1.78, aspect) - 0.26 * tablet;
  const pair = glide(approach, 10.94, t) * glide(12.43, 11.29, t);
  const crop = h / (w * portrait);
  // Move in with the last jets while both lips remain in frame. Let
  // parallax take over as the pawn and rook separate on the turn.
  const intake = (0.152 + 0.124 * narrow) * glide(3.02, 3.93, t) * glide(5.12, 3.74, t);
  const crest = narrow * glide(6.32, 7.1, t) * glide(8.15, 7.13, t);
  // Tablets have less setback. Open the lens over the rook and queen,
  // then close it again on the way into the last bank.
  const midAspect = glide(.705, .97, aspect) * glide(1.82, 1.315, aspect);
  const widen = (.16 * glide(3.85, 5.18, t) + .132 * glide(6.54, 7.96, t)) * glide(10.27, 8.55, t);
  const dive = .077 * midAspect * glide(3.18, 4.06, t) * glide(5.27, 4.25, t);
  const width = 1 - intake + dive + 0.025 * crest + midAspect * widen +
    (0.101 + 0.473 * glide(0.53, 1.132, crop) + 0.142 * tablet) * pair;
  const opening = glide(2.61, 3.29, t) * glide(4.21, 3.52, t);
  const shift =
    0.024 * glide(0.38, 0.68, crop) * pair -
    0.102 * opening * glide(0.99, 1.83, aspect) +
    (narrow ? pan(t)[0] * narrow : 0);
  const crane = glide(11.95, 13.37, t);
  // Leave a window for both wheeling ranks. On a short landscape
  // screen the header would otherwise cut through the returning crowns.
  const short = ease(649, 354, h) * ease(.97, .59, aspect);
  const reach = 1 + crane * (.012 - .316 * glide(.61, 2.18, aspect) - .127 * short
    + .224 * glide(13.74, 14.91, t));
  const room = .11 + .027 * glide(13.97, 14.87, t);
  // Hold the crown below the navigation until its final descent.
  // On two-column layouts the card can sit high above screen centre.
  const overhead = Math.max(0, 66 - by + .197 * bh);
  const crown = offset([13.93, IMPACT], t);
  const centre = .079 * crane * (1 - dock) + room * short * crane * glide(IMPACT, 14.82, t)
    + 2 * overhead / h * crown;
  const wideRanks = 1 - limit(aspect, 2.1) / aspect * (1 - .047 * glide(1.11, 1.62, aspect));
  const margin = glide(985, 590, h) * glide(410, 616, h) * glide(1.11, .69, aspect);
  const f = mix(reach / (tan * portrait * width), bh / h / cam.tanY, dock)
    * (1 - .088 * short * offset([13.6, IMPACT], t))
    * (1 - wideRanks * offset([12.93, IMPACT], t))
    * (1 - .081 * margin * offset([12.23, IMPACT], t));
  return {
    eye,
    right: blend(basis(r, u, 1), cam.right),
    up: blend(basis(u, r, -1), cam.up),
    fwd: blend(fwd, cam.fwd),
    window: [(f * h) / w, f, ((2 * bx) / w + bw / w - 1) * dock + shift,
      (1 - (2 * by) / h - bh / h) * dock + recoil - .025 * pair / portrait - centre],
  };
}

// First contact is in the travelling camera's coordinates. Below the
// interface each column bends away to open a passage through the middle.
export const leads = [
  // print X, arrival, lateral bank, depth, ink
  [0.415, IMMERSED, -0.67, 16.86, true],
  [0.74, 1.42, 0.36, 17.46, false],
  [0.132, 2.13, -1.01, 17.68, false],
  [0.908, 2.18, 3.01, 16.62, true],
];

// Native timing for the poses and pulse distribution. pigment.js scores
// those pulses against the player after the jet and branch delays are known.
// Leg (0 for outer water), start, intake span, end of circulation.
// The one early square takes carbon from the photographs on the dive.
const pulls = {
  '#e5': [1, 1.68, 2.92],
  e2: [1, 2.33, 2.58, 8.14],
  h8: [2, 3.61, 1.37, 6.64],
  g1: [3, 2.96, 2.04, 7.22],
  c7: [4, 6.71, 1.46, 10.17],
  f1: [5, 6.395, 1.39, 9.84],
  d8: [6, 6.87, 1.44, 9.92],
  b1: [7, 9.84, 1.64, 14.63],
  b8: [8, 9.67, 1.68, 13.67],
  e1: [9, 10.23, 1.32, 13.56],
  c8: [0, 6.93, 3.54, 13.37],
};

// Centre at the base, scale, feeding side, heading and lean. The two
// large knights follow their own splines below.
const encounters = {
  '#e5': [1.61, -0.465, 14.04, 1.24, -1, .6, -.29],
  e2: [3.30, -0.09, 16.04, 1.64, 1, -.18, -.388],
  h8: [3.42, 1.04, 13.81, 1.46, 1, .46, .047],
  g1: [5.16, 2.12, 12.02, 1.29, 1, 2.868, -.026],
  c7: [1.16, 1.42, 8.63, 1.52, -1, .49, .282],
  f1: [-.99, -.61, 4.19, 1.64, -1, .373, .149],
  d8: [-3.75, -0.78, 3.51, 1.69, 1, .56, .11],
  e1: [-1.15, -.1, -.45, 1.56, 1, .22, -.065],
  c8: [-3.608, .137, .31, 1.6, -1, 1.375, .013],
};

// Eight sheets rise from the lower current as the crane reveals the grid.
// Base position, size, yaw and bank. The seat order determines their timing.
const shoal = {
  e1: [3.1, 3.48, 6.26, 1.32, .81, .39],
  f1: [6.97, 4.24, 4.88, 1.31, -1.21, -.48],
  g2: [7.62, 4.64, 2.52, 1.34, .66, -.74],
  e3: [1.16, 3.79, 2.02, 1.29, -.85, -.53],
  d2: [-.35, 3.32, 5.64, 1.18, .19, 1.17],
  d3: [-1.12, -.95, 3.11, 1.37, -.12, -.67],
  f4: [2.65, -.81, 1.12, 1.58, .26, .97],
  c4: [-5.67, 3.27, 1.87, 1.46, .48, .51],
};

// Distant silhouettes belong to the two actual back ranks.
const distance = {
  a8: [-13.6, -3.74, -2.33, 5.49, 5.77],
  e8: [1.42, -1.92, -11.38, 5.44, 6.36],
  g8: [11.74, 0.04, -6.72, 5.42, 5.81],
  h1: [12.89, 2.75, 1.04, 5.03, 4.68],
  a1: [-11.08, -1.16, 5.12, 4.92, 3.66],
  b8: [-6.47, .1, -4.45, 3.28],
  b1: [-1.60, -1.48, -1.89, 3.07],
};

// Opposing knights converge in front of the king. The crane travels
// through the notch between their muzzles before they return to file b.
const sentries = {
  b8: curve([
    [9.38, ...distance.b8.slice(0, 3)],
    [10.78, -3.52, -.56, -3.68],
    [11.44, -2.24, .34, -2.23],
    [11.99, -3.73, 1.49, .62],
    [12.86, -4.4, 2.41, -2.5],
  ], { stopAtStart: true, stopAtEnd: true }),
  b1: curve([
    [8.46, -3.8, -1.74, -2.88],
    [9.48, ...distance.b1.slice(0, 3)],
    [10.72, 1.1, -.64, -1.26],
    [11.43, 1.42, .12, .16],
    [11.99, -.66, 1.85, 2.56],
    [12.86, -3.7, 3.87, 5.72],
  ], { stopAtStart: true, stopAtEnd: true }),
};

// Light starts at a8. The two dark neighbours of h1 answer half a
// beat later. The fronts pass through one another in the centre.
const firstSquare = 13.05;
function seat(o) {
  const d = o.file + 8 - o.rank;
  if (o.kind === 'S') return firstSquare + .113 * (o.black ? 14 - d : d);
  // An answering wave from opposite ends of the two pawn ranks.
  const line = o.black ? 7 - o.file : o.file;
  if (o.kind === 'P') return 14.031 + .115 * line + (o.black ? 0 : .052);
  // The corners take the weight first. The crowns are the last
  // silhouettes to sink through the converging arcs.
  const finish = { R: 14.544, N: 14.741, B: 15.015, Q: 15.103, K: 15.264 };
  return finish[o.kind] + .029 * line + (o.black ? .078 : 0);
}

// Stagger the paths crossing beneath the crane. Each offset peaks
// between its two times, with zero velocity and acceleration at the ends.
const clearance = {
  f1: [7.26, 11.27, -.28, .46, .99],
  e2: [12.55, 13.84, .08, -.35, -.58],
  c8: [9.23, 13.77, -3.36, .91, -1.62],
  // Carry the queen beneath the dark mane until the crane clears it.
  d8: [9.83, 13.84, -2.04, -.07, -5.78],
  c7: [9.12, 13.12, 1.36, -1.60, 2.84],
  d7: [10.94, 13.68, .76, -.21, .47],
  b7: [11.89, 13.84, -.27, -.79, .53],
  a1: [11.82, 13.84, -.83, .36, .71],
  h1: [8.72, 13.84, 1.81, .24, 4.17],
  h8: [11.79, 13.84, .33, .93, -.67],
  d2: [10.73, 13.84, .94, -.78, .59],
  e8: [7.72, 13.77, -2.24, -.37, -6.49],
  g8: [7.44, 13.8, 4.20, -.37, -6.42],
  e7: [7.74, 13.31, 5.46, -.42, -3.36],
  g7: [8.13, 13.63, 3.68, -2.45, -3.48],
};
const underpass = {
  b4: [10.18, 12.28, 0, 0, -.54],
  c5: [9.64, 12.12, .18, 0, .38],
  e3: [10.78, 12.81, .54, .62, .87],
  c4: [10.5, 12.84, 0, -2.59, .4],
  e4: [8.8, 12.43, 0, -.88, 0],
  e5: [9.39, 12.99, -2.02, -6.02, 5.49],
  e1: [9.72, 12.81, -0.95, -0.58, 0.25],
  d5: [9.7, 12.81, 0, -1.38, 0],
  f4: [9.71, 12.8, .91, -1.13, .16],
  e2: [9.47, 12.97, -1.69, .18, -.066],
  f2: [10.52, 12.82, .13, -.36, .44],
  g2: [10.51, 12.82, 1.27, .38, .35],
  g1: [11.51, 12.82, .23, .11, .17],
  d8: [11.23, 12.82, .21, 0, 0],
  a5: [10.32, 12.63, -.27, .08, .21],
  a4: [9.74, 12.8, -.54, .19, -.47],
  a7: [11.03, 12.71, -.17, 0, 0],
  c6: [10.95, 12.66, -.125, 0, 0],
  d7: [10.46, 12.72, 0, 0, -.38],
};
function offset([start, end], t) {
  if (t <= start || t >= end) return 0;
  return Math.sin(Math.PI * (t - start) / (end - start)) ** 3;
}

// The two outside ranks and their supplies approach from either side.
// Moving the whole current keeps the open water between bends clear.
const outerCurrent = x => [Math.sign(x) * 10.8, -4.8, -5.9];

export function cast() {
  const rand = random(728);
  const all = startSlots().map(s => ({ ...s, kind: TYPES[s.type] }));
  for (let z = 0; z < 8; z++)
    for (let x = 0; x < 8; x++) {
      all.push({ x: x - 3.5, z: z - 3.5, black: !!((x + z) % 2), file: x, rank: 8 - z, kind: 'S', spin: 0 });
    }
  return all.map((o, index) => {
    const id = 'abcdefgh'[o.file] + o.rank;
    const tile = o.kind === 'S';
    const key = tile ? '#' + id : id;
    const pull = pulls[key];
    const star = !!encounters[key];
    const leg = pull?.[0] ?? 0;
    const side = o.x > 0 ? 1 : -1;
    // The sheets travel in a lower stratum. Vary their spacing with the
    // current so neighbouring tiles approach along compatible arcs.
    const z = o.z * 2.01 + (rand() - .5) * (tile ? 1.35 : 2.66) - .77;
    // Hold the outer ranks beyond the east crest and the west turn.
    const bank = side > 0 ? 4.55 * ease(-1, 5, z) : 1.5 * ease(5, 1, z);
    const radius = 1.89 + Math.abs(o.x) * 1.49 + (rand() - .5) * 1.02 + bank;
    const arrival = Math.min(10.54, 3 + (14 - z) / 2.13);
    const [x0, y0, z0, size, hand, yaw, slant] = encounters[key] || [
      side * radius,
      tile ? -2.7 + rand() * 2.13 : 0.16 + rand() * 2.04,
      z,
      0.89 + rand() * 0.46,
      side,
    ];
    // Keep the same sequence of phases for every member of a rank.
    const start = star ? pull[1] : Math.max(2.87, arrival - 3.34) + rand() * 3.87;
    const duration = star ? pull[2] : 2.9 + rand() * 1.85;
    const rail = tile && shoal[id];
    const far = !tile && distance[id];
    // Keep this description transferable. Sample the two splines in pose().
    const guard = !tile && !!sentries[id];
    const [east, level, south, scale, onset] = rail || far || [x0, y0, z0, size];
    const launch = rand(), sway = rand();
    const leave = guard ? 12.5 : tile && star ? 9.34 : (tile ? 9.86 : 10.84) + launch * 1.22;
    const land = seat(o);
    let begin, span;
    if (pull) {
      [, begin, span] = pull;
    } else if (tile) {
      // The tiles draw laterally from below the passage. Their final
      // folds flatten in staggered groups as the crane exposes the grid.
      const across = land - firstSquare;
      const close = Math.min(land - 0.24, 11.957 + 0.93 * across + 0.72 * sway - 0.17 * launch);
      span = 3.65 + 1.17 * launch;
      begin = close - span;
    } else {
      begin = Math.min(far ? onset : start, land - 3.45 - 0.13 * sway);
      if (id === 'c1') begin = 5.56;
      if (o.rank === 7) begin = Math.min(land - 3.74, Math.max(begin, 9.68 + .75 * sway));
      // Let the returning pawns finish compacting on the turn. Keep
      // the last bishop liquid right down to the waiting back rank.
      span = far ? 3.62 : Math.min(duration, land - begin - (o.rank === 7 ? .79 : .16));
      if (id === 'f8') span = land - begin - .15;
    }
    const seed = rand() * 6.283;
    const arch = tile ? .16 + rand() * .6 : 1.18 + rand() * 1.1;
    const bend = tile ? .17 * south + (rand() - .5) * .54 : (rand() - .5) * 2.22;
    const heading = yaw ?? rand() * 3.8 - 1.9;
    const lean = slant ?? (rand() - .5) * (tile ? 2.72 : 1.16);
    return {
      ...o, index, id, star, tile, guard, leg,
      outer: leg ? null : tile ? [0, -9.8, 0] : outerCurrent(east),
      detour: (tile ? underpass : clearance)[id],
      x0: east, y0: tile && !star ? (rail ? -2.42 - .26 * level : level - 1.27) : level, z0: south, size: scale,
      start: begin, span, seal: pull?.[3], hand, seed, leave, land,
      arc: [bend, arch, tile ? -.22 * east : -hand * arch * .64],
      bank: bend * .25,
      yaw: guard ? (o.black ? .16 : 2.04) : rail ? rail[4] : heading,
      slant: guard ? (o.black ? 0 : -.012) : far ? lean * .28 : rail ? rail[5] : lean,
    };
  });
}

// A low common swell carries the entire frame until the instant of contact.
export function tide(t) {
  const d = Math.max(0, t - IMPACT);
  const fall = clamp(1 + (t - IMPACT) / 0.76);
  return BED.lift * (1 - fall ** 3) + .082 * Math.sin(22 * d) * Math.exp(-9 * d) * clamp(1 - 2 * d);
}

// Return the first pieces behind the eye to separate lanes for the
// final climb. Time interval followed by the offset in board squares.
const returnLanes = {
  e2: [6.85, 10.51, 0, 0, -5.05],
  h8: [7.24, 10.85, 2.22, .43, -5.99],
  c7: [8.78, 11.04, -1.925, -1.33, -4.875],
  f1: [9.14, 11.38, .875, .89, 1.255],
};

// The two ranks follow opposite sides of a single turning current.
function gather(o, pos, rot, t) {
  const pawn = o.kind === 'P';
  const turn = ease(11.99, 13.04, t);
  const free = ease(o.land, o.land - 1.28, t);
  const reach = turn * free;
  const arc = 1.012 * turn * ease(Math.min(o.land, pawn ? 14.51 : 14.72), 12.82, t);
  const hand = o.black ? 1 : -1;
  const line = hand * o.x;
  const crest = Math.sin(2.85 * t + .79 * line + (pawn ? 0 : 1.7));
  const fan = !pawn && !o.black ? ease(13.04, 14.28, t) * ease(o.land, o.land - .91, t) : 0;
  const x = pos[0] + (.069 * o.x - .225 * hand) * reach;
  const z = pos[2] - (pawn ? .16 : .63) * hand * reach + 1.16 * fan;
  pos[0] = x * Math.cos(arc) + z * Math.sin(arc);
  pos[2] = z * Math.cos(arc) - x * Math.sin(arc);
  pos[1] += (.33 + .53 * crest + (pawn ? 0 : .44)) * reach - .33 * fan;
  rot[0] += (.17 * hand * reach - .22 * fan) * Math.cos(o.spin);
  rot[1] += arc;
  rot[2] -= (.14 + .065 * crest) * hand * reach;
}

export function pose(o, t) {
  const f = ease(o.leave, o.land, t),
    lift = Math.sin(f * Math.PI);
  const g = clamp((t - o.start) / o.span);
  // The sentries hold opposing profiles throughout their approach.
  let twirl = o.guard ? 0 : 1 - ease(0, 0.98, g);
  const k = o.seed + 0.6 * t;
  // Separate long-distance travel from seating. On the crane an open
  // grid appears below the armies, then the diagonals roll into place.
  const bank = ease(o.leave, o.tile ? (o.star ? 12.04 : 12.84) : 13.84, t);
  const lock = ease(o.land - (o.tile ? .72 : .98), o.land, t);
  const front = Math.sin(Math.PI * lock);
  const horse = o.star && o.kind === 'N';
  const tower = o.star && o.kind === 'R';
  const tilt = o.guard && !o.black ? -.066 : tower ? .20 : horse ? .139 : 0;
  let [x, y, z] = o.guard ? sentries[o.id](t) : [o.x0, o.y0, o.z0];
  if (o.outer) {
    const away = glide(12.98, 9.65, t);
    x += o.outer[0] * away;
    y += o.outer[1] * away;
    z += o.outer[2] * away;
  }
  if (o.star && o.kind === 'K') {
    const beyond = glide(11.84, 10.69, t);
    x += .68 * beyond + 1.09 * offset([10.31, 11.99], t) - .41 * offset([11.35, 12.72], t);
    z += .1 * offset([10.54, 12.76], t) - 2.93 * beyond;
    y += (.51 - .17 * beyond) * glide(12.64, 11.8, t) + .59 * offset([11.36, 12.54], t);
  }
  if (o.tile && o.star) {
    // The first square takes the carbon current underneath the pawn.
    const under = glide(6.3, 3.93, t);
    x += 1.29 * under;
    y -= .33 * under;
    z += 1.25 * under - 6 * glide(5.16, 9.38, t);
  }
  if (o.star && !o.tile) {
    if (o.id === 'c7') {
      // The pawn travels with its cloud under the knight's base.
      twirl = glide(6.85, 4.71, t);
      const sweep = glide(7.26, 4.96, t);
      x += 1.64 * sweep;
      y += .84 * sweep;
      z -= .78 * sweep;
    } else if (o.id === 'f1') {
      const turn = glide(7.72, 8.89, t) * glide(10.75, 9.08, t);
      z -= 1.16 * turn;
      x += .63 * turn;
    } else if (horse) {
      const approach = glide(5.57, 4.54, t);
      const turn = glide(5.46, 6.17, t) * glide(7.22, 6.33, t);
      x += .72 * approach + .90 * turn;
      y += .13 * approach + .32 * turn;
      z += .12 * approach;
    }
    const lane = returnLanes[o.id];
    if (lane) {
      const [from, to, dx, dy, dz] = lane;
      const away = glide(from, to, t);
      x += dx * away;
      y += dy * away;
      z += dz * away;
    }
  }
  const spread = 1 - ease(12.04, firstSquare, t);
  const span = o.tile ? 1 + .46 * spread : 1.23;
  const gap = o.tile ? -.79 - .13 * Math.cos(o.seed) : (o.kind === 'P' ? 1.03 : 1.6);
  const target = (v, axis) => o.tile ? v * span : mix(v * span, v, lock) + .09 * front * axis;
  const step = o.tile ? 1 - bank : (1 - bank) + .1 * bank * (1 - lock);
  const roll = o.tile ? .91 - .87 * twirl : tilt + .11 * Math.sin(k);
  // Let the cross-current subside as two diagonals join. Align
  // neighbouring edges before each last corner rolls onto the bed.
  const level = o.tile ? bank * (1 - lock) : 0;
  const eddy = level * (1 - lock) * glide(13.29, 12.32, t);
  const lean = 0.42 * level + (0.247 * Math.cos(k) - 0.1) * eddy;
  const wind = 0.187 * Math.sin(2.41 * o.seed + t) * eddy;
  const rise = tide(t);
  const shift = o.detour ? offset(o.detour, t) : 0;
  const settle = o.tile ? -.064 : 0;
  const pos = [
    mix(x + .09 * Math.cos(k), target(o.x, o.hand), bank) + lift * o.arc[0] * (1 - bank),
    mix(y + .13 * Math.sin(k), rise + mix(gap, settle, lock), bank)
      + lift * o.arc[1] * (1 - bank) + front * (o.tile ? .21 : .22),
    mix(z + .12 * Math.sin(k), target(o.z, -o.hand), bank) + lift * o.arc[2] * (1 - bank),
  ];
  // The entire bed rises in one swell. The early square rejoins it
  // from above before the two diagonals begin to close.
  if (o.tile) pos[1] -= 6.34 * glide(12.86, 10.74, t) * (o.star ? glide(8.85, 10.45, t) : 1);
  if (shift) for (let i = 0; i < 3; i++) pos[i] += shift * o.detour[i + 2];
  // The one finished tile rocks back down the current before crossing
  // underneath the middle files. Give the two mitres open water.
  if (o.tile && o.star) {
    const drift = offset([5.16, 9.36], t);
    pos[2] += 1.49 * drift;
    pos[1] -= 0.55 * drift;
  }
  const rot = [
    roll * step - (o.tile && o.star ? 1.32 * shift : 0) + (o.tile ? (o.black ? -1 : 1) * (lean + .36 * front) : 0),
    mix(o.yaw + twirl * o.hand * (o.tile ? 2.25 : tower ? -2.03 : 1.4), o.spin, bank) + lift * o.hand * .66 * (1 - bank) + wind,
    (o.slant + .13 * Math.cos(k) + twirl * o.hand * .83) * step + lift * o.bank * (1 - bank) + .172 * Math.cos(k + t) * eddy,
  ];
  const size = mix(o.size, o.tile ? 0.84 + 0.16 * lock * lock : 1, bank);
  if (t > 11.99 && !o.tile && t < o.land) gather(o, pos, rot, t);
  return {
    pos, rot, size,
    g,
    f,
  };
}
