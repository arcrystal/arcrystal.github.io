// Distances are in live board squares. All animation here is a function of
// scene time, including the history of bodies now behind the lens.
import { frameCamera, startSlots, TYPES } from '../staunton.js';
import { ORDER_SCENE } from '../../lerp.js';
export const { duration: DURATION, impact: IMPACT } = ORDER_SCENE;
export const CROSSING = 2.12;
// The contact plane is the underside of the lacquered rail. The expanding
// front clears more squares per second out on the foreshortened flats.
export const BED = Object.freeze({ half: 4.42, depth: .229, speed: 10.6, spread: .54 });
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
  [10.68, 16, 5, -7, .642],
  [11.32, 41, -23, -6, .63],
  [11.95, 42, -45, -5, .59],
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

// Camera offsets need zero acceleration as they join the main path.
function glide(a, b, t) {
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
  const group = ease(2.8, 4.45, t) * (1 - ease(9.02, 11.8, t));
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
  const recoil = -0.017 * Math.sin(d * 32) * Math.exp(-d * 8) * clamp(1 - 2 * d);
  const f = mix(1 / (tan * portrait), bh / h / cam.tanY, dock);
  return {
    eye,
    right: blend(basis(r, u, 1), cam.right),
    up: blend(basis(u, r, -1), cam.up),
    fwd: blend(fwd, cam.fwd),
    window: [(f * h) / w, f, ((2 * bx) / w + bw / w - 1) * dock, (1 - (2 * by) / h - bh / h) * dock + recoil],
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

// Where incoming ranks cross, route one body above or around the other.
// These offsets peak halfway home and vanish at both ends of the arc.
const clearance = {
  d8: [.1, 0, 0],
  b7: [.3, 0, .7],
  d7: [1, .3, -.5],
  h7: [1.1, .1, .4],
  e2: [1.1, 0, -1],
  f2: [-.3, 0, .1],
  d1: [.6, .2, -.5],
  e1: [0, -.2, .6],
};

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
    const leave = (tile ? 9.86 : 10.84) + rand() * 1.22;
    const land = IMPACT - (tile ? 1.22 : 0.64) + rand() * (tile ? .62 : .63);
    const span = Math.min(duration, land - start - 0.27);
    const seed = rand() * 6.283;
    const arch = tile ? .18 + rand() * .78 : 1.26 + rand() * 1.29;
    const bend = tile ? .23 * z + (rand() - .5) * .74 : (rand() - .5) * 2.96;
    const drift = tile ? .27 * x0 : hand * arch * .74;
    const offset = !tile && clearance[id];
    return {
      ...o,
      index,
      id,
      star,
      tile,
      x0,
      y0,
      z0,
      size,
      start,
      span,
      hand,
      seed,
      leave,
      land,
      arc: [bend, arch, -drift].map((v, j) => offset ? v + offset[j] : v),
      bank: bend * .25,
      yaw: yaw ?? rand() * 3.8 - 1.9,
      slant: slant ?? (rand() - 0.5) * (tile ? 2.72 : 1.16),
    };
  });
}

// A low common swell carries the entire frame until the instant of contact.
export function tide(t) {
  const d = Math.max(0, t - IMPACT);
  const fall = clamp(1 + (t - IMPACT) / 0.84);
  return 0.85 * (1 - fall * fall * fall) + 0.091 * Math.sin(19 * d) * Math.exp(-9 * d) * clamp(1 - 2 * d);
}

export function pose(o, t) {
  const f = ease(o.leave, o.land, t),
    lift = Math.sin(f * Math.PI);
  const g = clamp((t - o.start) / o.span);
  const grow = ease(0, 0.99, g),
    twirl = 1 - grow;
  const k = o.seed + 0.6 * t;
  // Seat the sheets underneath the feet before the last downward stroke.
  const tuck = o.tile ? .61 * lift * ease(.05, .64, f) : 0;
  // The knight slips down the left bank while the rook moves with the
  // longer current on the right. The camera clears the saddle first.
  const horse = o.star && o.kind === 'N' ? glide(5.21, 7.17, t) : 0;
  const tower = o.star && o.kind === 'R';
  const crest = tower ? glide(4.72, 7.53, t) : 0;
  const tilt = tower ? .31 - .18 * crest : 0;
  return {
    pos: [
      mix(o.x0 - 2.65 * crest - 2.23 * horse + 0.09 * Math.cos(k), o.x, f) + lift * o.arc[0],
      mix(o.y0 - .78 * crest - 1.12 * horse + 0.13 * Math.sin(k), tide(t) - (o.tile ? 0.064 : 0), f) + lift * o.arc[1] - tuck,
      mix(o.z0 - 2.3 * crest + .48 * horse + 0.12 * Math.sin(k), o.z, f) + lift * o.arc[2],
    ],
    rot: [
      (o.tile ? 0.92 - 0.87 * twirl : tilt + 0.11 * Math.sin(k)) * (1 - f),
      mix(o.yaw + twirl * o.hand * (o.tile ? 2.25 : 1.4), o.spin, f) + lift * o.hand * 0.66,
      (o.slant + 0.13 * Math.cos(k) + twirl * o.hand * 0.83) * (1 - f) + lift * o.bank,
    ],
    size: mix(o.size, 1, f),
    g,
    f,
  };
}
