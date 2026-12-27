// Distances are in live board squares. All animation here is a function of
// scene time, including the history of bodies now behind the lens.
import { frameCamera, startSlots, TYPES } from '../staunton.js';
import { ORDER_SCENE } from '../../lerp.js';
export const { duration: DURATION, impact: IMPACT } = ORDER_SCENE;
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

export function random(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  };
}

// Spatial control points in board squares. The dolly goes around the
// first bank, over the rook and down across the channel to the king.
// Seconds, east, height, south. A guide shapes the arc between timed
// landmarks without imposing another speed change.
const guide = 'guide';
const route = [
  [0, 0, 4.6, 18.6],
  [1.32, 0, 4.1, 17],
  [2.15, 0, 2.80, 15.55],
  [3.10, .035, 1.65, 13.86],
  [4.02, .65, .60, 11.99, guide],
  [4.91, 2.03, .39, 10.47],
  [5.62, 3.44, 1.18, 9.61, guide],
  [6.32, 4.76, 2.70, 8.65, guide],
  [7.12, 5.22, 3.89, 7.13],
  [7.75, 4.57, 3.76, 5.67, guide],
  [8.61, 2.73, 2.36, 4.49, guide],
  [9.53, .48, .69, 3.65],
  [10.26, -1.22, .32, 2.59, guide],
  [11.10, -2.46, 1.60, 1.31],
  [11.77, -2.62, 3.97, 1.65, guide],
  [12.69, -2.34, 7.97, 4.43],
  [14.06, -1.31, 12.89, 9.33],
  [IMPACT, ...frameCamera(1.2).eye],
];

// Look into the next bend a little before the eye gets there. At the
// low point let the king hold our gaze as the dolly cranes backwards.
// Seconds, yaw, pitch and bank in degrees, tangent of half vertical FOV.
const gaze = [
  [2.15, 0, 0, 0, .53],
  [3.10, 7, -11, -3, .54],
  [4.02, 34, -5, -8, .58],
  [4.86, 46.5, 11, -5, .62],
  [5.49, 40, 21.5, 1, .645],
  [6.14, 23, 7, 6, .682],
  [6.96, -16, -24, 9, .636],
  [7.76, -55, -32, 7, .58],
  [8.47, -58, -29, 2, .56],
  [9.27, -48, -11, -5, .576],
  [10.03, -15, 9, -8, .60],
  [10.68, 16, 5, -7, .68],
  [11.32, 41, -19, -6, .722],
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
  return [...eyeAt(t), rad * yaw, rad * pitch, rad * bank, tan];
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
  const dock = ease(IMPACT - 2.56, IMPACT, t);
  // Widen gently during the paired encounters on narrow screens.
  const group = ease(2.8, 4.45, t) * (1 - ease(11.28, 12.93, t));
  const portrait = Math.min(1.64 + .38 * group, Math.max(1, Math.pow(h / w, .67 + .255 * group)));
  // Step back along the channel on phones. Hold both bases in frame as
  // the eye passes from the white knight to the black rook.
  const setback = .52 * ease(1.2, 2.1, h / w) * glide(2.88, 5.34, t) * glide(11.32, 9.32, t);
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
  const pair = glide(9.97, 11.01, t) * glide(11.86, 11.15, t);
  const crop = h / (w * portrait);
  const width = 1 + (.061 + .415 * glide(.405, 1.132, crop)) * pair;
  const shift = .114 * glide(.38, .68, crop) * pair;
  const f = mix(1 / (tan * portrait * width), bh / h / cam.tanY, dock);
  return {
    eye,
    right: blend(basis(r, u, 1), cam.right),
    up: blend(basis(u, r, -1), cam.up),
    fwd: blend(fwd, cam.fwd),
    window: [(f * h) / w, f, ((2 * bx) / w + bw / w - 1) * dock + shift,
      (1 - (2 * by) / h - bh / h) * dock + recoil - .049 * pair / portrait],
  };
}

// First contact is in the travelling camera's coordinates. Below the
// interface each column bends away to open a passage through the middle.
export const leads = [
  // print X, arrival, lateral bank, depth, ink
  [0.455, 1.22, -1.28, 13.1, true],
  [0.74, 1.42, 1.74, 12.48, false],
  [0.132, 2.13, -3.21, 11.68, false],
  [0.908, 2.18, 3.37, 10.35, true],
];

// Centre at the base, scale, first pull, growth time, feeding side,
// heading and lean. The offset in depth buys time to read both silhouettes
// before parallax sweeps the nearer one past the edge of the frame.
const encounters = {
  e5: [1.79, .46, 9.02, 1.24, 1.61, 2.88, -1, .6, -.29],
  e2: [4.13, -.24, 9.67, 1.64, 1.93, 2.9, 1, -.18, -.11],
  g1: [4.65, 1.64, 7.28, 1.29, 2.89, 3.06, -1, -.34, -.04],
  h8: [7.74, 2.42, 7.75, 1.46, 3.87, 3.06, 1, .23, -.065],
  f1: [1.12, 1.08, 5.02, 1.64, 4.89, 3.43, -1, .32, -.097],
  d8: [1.13, -.19, 2.19, 1.69, 5.27, 3.65, 1, .56, .11],
  c7: [-.74, -.51, 4.19, 1.52, 5.93, 3.37, -1, .54, -.036],
  c8: [-3.17, .27, -.54, 1.6, 6.53, 3.96, -1, -.59, .10],
  e1: [-.88, -.12, -.38, 1.56, 7.08, 3.82, 1, .22, -.065],
};

// Eight real squares drift up through the camera route before returning to
// their files. Each entry gives base position, size, onset, yaw and bank.
const shoal = {
  e1: [3.1, 3.48, 6.26, 1.32, 3.29, .81, .39],
  f1: [6.97, 4.24, 4.88, 1.31, 3.55, -1.21, -.48],
  g2: [7.62, 4.64, 2.52, 1.34, 3.88, .66, -.74],
  e3: [1.16, 3.79, 2.02, 1.29, 4.55, -.85, -.53],
  d2: [ -.35, 3.32, 5.64, 1.18, 4.92, .19, 1.17],
  d3: [-1.12, -.95, 3.11, 1.37, 5.18, -.12, -.67],
  f4: [2.65, -.81, 1.12, 1.58, 4.69, .26, .97],
  c4: [-5.67, 3.27, 1.87, 1.46, 5.90, .48, .51],
};

// Distant silhouettes belong to the two actual back ranks.
const distance = {
  a8: [-9.42, -3.06, -5.93, 5.49, 3.44],
  e8: [3.95, -1.72, -11.38, 5.44, 4.19],
  g8: [10.14, .48, -6.72, 5.42, 3.68],
  h1: [12.7, 1.91, 1.04, 5.03, 2.25],
  a1: [-11.08, -1.16, 5.12, 4.92, 3.66],
  b8: [-7.31, 1.21, -4.65, 3.28, 5.65],
  b1: [6.86, -.79, 3.74, 3.07, 6.03],
};

// Opposing knights converge in front of the king. The crane travels
// through the notch between their muzzles before they return to file b.
const sentries = {
  b8: curve([
    [9.38, ...distance.b8.slice(0, 3)],
    [10.78, -3.63, -.58, -3.64],
    [11.31, -2.47, .17, -2.08],
    [11.85, -3.73, 1.27, .62],
    [12.86, -4.4, 2.41, -2.5],
  ], { stopAtStart: true, stopAtEnd: true }),
  b1: curve([
    [9.38, ...distance.b1.slice(0, 3)],
    [10.78, 2.43, -.79, -1.31],
    [11.31, 1.53, .12, -.15],
    [11.85, -1.04, 1.82, 2.39],
    [12.86, -3.7, 3.87, 5.72],
  ], { stopAtStart: true, stopAtEnd: true }),
};

// Light starts at a8. The two dark neighbours of h1 answer half a
// beat later. The fronts pass through one another in the centre.
const firstSquare = 13.05;
function seat(o) {
  const d = o.file + 8 - o.rank;
  if (o.kind === 'S') return firstSquare + .113 * (o.black ? 14 - d : d);
  const line = o.black ? o.file : 7 - o.file;
  return 14.64 + .052 * line + (o.kind === 'P' ? 0 : .32) + (o.black ? 0 : .075);
}

// Stagger the paths crossing beneath the crane. Each offset peaks
// between its two times, with zero velocity and acceleration at the ends.
const clearance = {
  e2: [11.4, 13.68, -1.02, .08, -.75],
  c8: [9.96, 13.69, -1.56, 1.92, -2.92],
  // Sweep outside the white knight's shoulder until the crane can
  // see both ranks. This last bend has no effect on either landing.
  d8: [9.6, 13.84, 1.87, 1.55, 1.12],
  c7: [10.24, 13.62, 2.08, .44, -1.16],
  a1: [11.82, 13.84, -.83, .36, .71],
  h1: [11.37, 13.84, .7, .29, 1.05],
  h8: [11.79, 13.84, .33, .93, -.67],
  d2: [10.73, 13.84, .94, -.39, .33],
};
const underpass = {
  e3: [10.78, 12.81, .54, .62, .87],
  c4: [10.5, 12.84, 0, -2.59, .4],
  e4: [8.8, 12.43, 0, -.88, 0],
  e5: [8.13, 12.83, -.9, -2.8, 0],
  e1: [8.52, 12.82, -.81, -2.7, 0],
  d5: [9.7, 12.81, 0, -1.38, 0],
  f4: [8.33, 12.82, 0, -1.86, 0],
};
function offset([start, end], t) {
  if (t <= start || t >= end) return 0;
  return Math.sin(Math.PI * (t - start) / (end - start)) ** 3;
}

export function cast() {
  const rand = random(728);
  const all = startSlots().map(s => ({ ...s, kind: TYPES[s.type] }));
  for (let z = 0; z < 8; z++)
    for (let x = 0; x < 8; x++) {
      all.push({ x: x - 3.5, z: z - 3.5, black: !!((x + z) % 2), file: x, rank: 8 - z, kind: 'S', spin: 0 });
    }
  return all.map((o, index) => {
    const id = 'abcdefgh'[o.file] + o.rank;
    const star = !!encounters[id] && (o.kind === 'S') === (id === 'e5');
    const side = o.x > 0 ? 1 : -1;
    // The sheets travel in a lower stratum. Vary their spacing with the
    // current so neighbouring tiles approach along compatible arcs.
    const tile = o.kind === 'S';
    const z = o.z * 2.01 + (rand() - .5) * (tile ? 1.35 : 2.66) - .77;
    // Hold the outer ranks beyond the east crest and the west turn.
    const bank = side > 0 ? 4.55 * ease(-1, 5, z) : 1.5 * ease(5, 1, z);
    const radius = 1.89 + Math.abs(o.x) * 1.49 + (rand() - .5) * 1.02 + bank;
    const arrival = Math.min(10.54, 3 + (14 - z) / 2.13);
    const [x0, y0, z0, size, start, duration, hand, yaw, slant] = star
      ? encounters[id]
      : [
          side * radius,
          tile ? -2.7 + rand() * 2.13 : 0.16 + rand() * 2.04,
          z,
          0.89 + rand() * 0.46,
          Math.max(2.87, arrival - 3.34) + rand() * 3.87,
          2.9 + rand() * 1.85,
          side,
        ];
    const rail = tile && shoal[id];
    const far = !tile && distance[id];
    const guard = !tile && sentries[id];
    const [east, level, south, scale, onset] = rail || far || [x0, y0, z0, size, start];
    const launch = rand(), sway = rand();
    const leave = guard ? 12.5 : (tile ? 9.86 : 10.84) + launch * 1.22;
    const land = seat(o);
    const begin = Math.min(onset, land - 3.45 - .13 * sway);
    let span = Math.min(duration, land - begin - (tile ? .41 : .16));
    if (rail) span = 3.24;
    else if (far) span = guard ? 4.16 : 3.62;
    // Leave a thin stream feeding the last bishop through the pullback.
    else if (!tile && id === 'f8') span = land - begin - .15;
    const seed = rand() * 6.283;
    const arch = tile ? .16 + rand() * .6 : 1.18 + rand() * 1.1;
    const bend = tile ? .17 * south + (rand() - .5) * .54 : (rand() - .5) * 2.22;
    const heading = yaw ?? rand() * 3.8 - 1.9;
    const lean = slant ?? (rand() - .5) * (tile ? 2.72 : 1.16);
    return {
      ...o, index, id, star, tile, guard,
      detour: (tile ? underpass : clearance)[id],
      x0: east, y0: level, z0: south, size: scale,
      start: begin, span, hand, seed, leave, land,
      arc: [bend, arch, tile ? -.22 * east : -hand * arch * .64],
      bank: bend * .25,
      yaw: guard ? (o.black ? .42 : 2.58) : rail ? rail[5] : heading,
      slant: guard ? 0 : far ? lean * .28 : rail ? rail[6] : lean,
    };
  });
}

// A low common swell carries the entire frame until the instant of contact.
export function tide(t) {
  const d = Math.max(0, t - IMPACT);
  const fall = clamp(1 + (t - IMPACT) / 0.76);
  return BED.lift * (1 - fall ** 3) + .082 * Math.sin(22 * d) * Math.exp(-9 * d) * clamp(1 - 2 * d);
}

export function pose(o, t) {
  const f = ease(o.leave, o.land, t),
    lift = Math.sin(f * Math.PI);
  const g = clamp((t - o.start) / o.span);
  const grow = ease(0, 0.99, g),
    twirl = 1 - grow;
  const k = o.seed + 0.6 * t;
  // Separate long-distance travel from seating. On the crane an open
  // grid appears below the armies, then the diagonals roll into place.
  const bank = ease(o.leave, o.tile ? 12.84 : 13.84, t);
  const lock = ease(o.land - (o.tile ? .72 : .98), o.land, t);
  const front = Math.sin(Math.PI * lock);
  const horse = o.star && o.kind === 'N' ? glide(5.21, 7.17, t) : 0;
  const tower = o.star && o.kind === 'R';
  const crest = tower ? glide(4.72, 7.53, t) : 0;
  const tilt = tower ? .31 - .18 * crest : 0;
  const [x, y, z] = o.guard ? o.guard(t) : [
    o.x0 - 2.65 * crest - 2.23 * horse,
    o.y0 - .78 * crest - 1.12 * horse,
    o.z0 - 2.3 * crest + .48 * horse,
  ];
  const spread = 1 - ease(12.04, firstSquare, t);
  const span = o.tile ? 1 + .46 * spread : 1.23;
  const gap = o.tile ? -.79 - .13 * Math.cos(o.seed) : (o.kind === 'P' ? 1.03 : 1.6);
  const target = (v, axis) => o.tile ? v * span : mix(v * span, v, lock) + .09 * front * axis;
  const step = o.tile ? 1 - bank : (1 - bank) + .1 * bank * (1 - lock);
  const roll = o.tile ? .91 - .87 * twirl : tilt + .11 * Math.sin(k);
  const rise = tide(t);
  const shift = o.detour ? offset(o.detour, t) : 0;
  const settle = o.tile ? -.064 : 0;
  const pos = [
    mix(x + .09 * Math.cos(k), target(o.x, o.hand), bank) + lift * o.arc[0] * (1 - bank),
    mix(y + .13 * Math.sin(k), rise + mix(gap, settle, lock), bank)
      + lift * o.arc[1] * (1 - bank) + front * (o.tile ? .21 : .22),
    mix(z + .12 * Math.sin(k), target(o.z, -o.hand), bank) + lift * o.arc[2] * (1 - bank),
  ];
  if (shift) for (let i = 0; i < 3; i++) pos[i] += shift * o.detour[i + 2];
  return {
    pos,
    rot: [
      roll * step + (o.tile ? (o.black ? -1 : 1) * (.42 * bank * (1 - lock) + .39 * front) : 0),
      mix(o.yaw + twirl * o.hand * (o.tile ? 2.25 : 1.4), o.spin, bank) + lift * o.hand * .66 * (1 - bank),
      (o.slant + .13 * Math.cos(k) + twirl * o.hand * .83) * step + lift * o.bank * (1 - bank),
    ],
    size: mix(o.size, o.tile ? .85 + .15 * lock : 1, bank),
    g,
    f,
  };
}
