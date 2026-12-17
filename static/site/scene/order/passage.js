// Distances are in live board squares. All animation here is a function of
// chapter time, including the history of bodies now behind the lens.
import { frameCamera, startSlots, TYPES } from '../staunton.js';
import { ORDER_SECONDS as DURATION } from '../../lerp.js';
export { DURATION };
export const CROSSING = 2.12;
export const IMPACT = 17.72;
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

// A diver can see through the throat of the vortex from above, then
// underneath the lake, eye to eye with the horse, up the stepped crown.
// t, east, altitude, south, yaw, pitch, bank, tangent of half vertical FOV
const route = [
  [0, 0, 4.6, 18.6, 0, 0, 0, 0.53],
  [1.32, 0, 4.1, 17.0, 0, 0, 0, 0.53],
  [2.15, 0, 2.8, 15.55, 0, 0, 0, 0.53],
  [3.18, 0.06, 1.56, 13.7, 0.04, -0.12, -0.04, 0.52],
  [4.63, -0.21, 1.09, 11.1, 0.239, -0.06, -0.1, 0.49],
  [5.62, -0.1, 0.8, 9.3, -0.09, 0.03, -0.04, 0.48],
  [6.83, 0.12, 1.01, 7.16, -0.32, 0.05, 0.1, 0.5],
  [7.68, -0.11, 1.2, 5.63, 0.02, -0.02, 0.06, 0.54],
  [8.95, -0.27, 1.21, 3.35, 0.33, 0.04, -0.08, 0.5],
  [10.1, 0.19, 0.87, 1.36, -0.15, 0.06, -0.05, 0.54],
  [11.1, 0.44, 1.25, -0.18, -0.36, 0.02, 0.05, 0.55],
  [12.1, 1.1, 2.22, -0.88, -0.83, -0.4, 0.16, 0.58],
  [13.2, 2.9, 4.05, -0.1, -0.97, -0.85, 0.14, 0.6],
  [14.5, 4.3, 7.64, 3.3, -0.7, -0.94, 0.07, 0.56],
  [16, 2.6, 12.5, 8.9, -0.26, -0.93, 0.02, 0.5],
  [17.7, 0.0, 17.15, 13.3, 0, -0.9, 0, 0.44],
  [DURATION, 0, 17.65, 13.8, 0, -0.9, 0, 0.42],
];

export function track(t) {
  let i = 0;
  while (i + 2 < route.length && t > route[i + 1][0]) i++;
  const a = route[Math.max(0, i - 1)],
    b = route[i],
    c = route[i + 1];
  const d = route[Math.min(route.length - 1, i + 2)];
  const span = c[0] - b[0],
    s = clamp((t - b[0]) / span);
  return b.slice(1).map((v, k) => {
    const j = k + 1;
    const m = ((c[j] - a[j]) * span) / (c[0] - a[0]);
    const n = ((d[j] - b[j]) * span) / (d[0] - b[0]);
    return mix(v, c[j], s * s * (3 - 2 * s)) + s * (1 - s) * ((1 - s) * m - s * n);
  });
}

// The screen window becomes the actual Chess viewport, continuously. We
// never swap cameras. The off-axis projection stays valid outside that box.
export function view(t, w, h, rect) {
  const [bx, by, bw, bh] = rect;
  const cam = frameCamera(bw / bh);
  const [x, y, z, yaw, pitch, roll, tan] = track(t);
  const dock = ease(15.15, 17.71, t);
  const portrait = Math.min(1.64, Math.max(1, Math.pow(h / w, 0.67)));
  const cp = Math.cos(pitch),
    sp = Math.sin(pitch),
    cy = Math.cos(yaw),
    sy = Math.sin(yaw);
  const fwd = [cp * sy, sp, -cp * cy],
    r = [cy, 0, sy],
    u = [-sy * sp, cp, cy * sp];
  const basis = (p, q, s) => p.map((v, j) => Math.cos(roll) * v + s * Math.sin(roll) * q[j]);
  const blend = (a, b) => a.map((v, i) => mix(v, b[i], dock));
  const d = Math.max(0, t - IMPACT);
  const recoil = -0.017 * Math.sin(d * 32) * Math.exp(-d * 8) * clamp(1 - 2 * d);
  const f = mix(1 / (tan * portrait), bh / h / cam.tanY, dock);
  return {
    eye: blend([x, y, z], cam.eye),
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
  [0.13, 2.13, -2.94, 11.68, false],
  [0.92, 2.18, 3.03, 10.35, true],
];

const encounters = {
  e5: [0.85, 1.03, 8.89, 1.23, 1.87, 2.96, 1],
  g1: [-1.05, 0.21, 5.34, 1.37, 3.26, 3.54, -1],
  d8: [0.89, 0.34, 1.05, 1.38, 5.13, 3.65, 1],
  e1: [-0.55, 0.15, -2.44, 1.43, 7.0, 4.24, -1],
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
    const star = encounters[id] && (o.kind === 'S') === (id === 'e5');
    const side = o.x > 0 ? 1 : -1;
    const z = o.z * 2.01 + rand() * 2.66 - 2.1;
    const radius = 1.38 + Math.abs(o.x) * 1.07 + rand() * 1.65;
    const arrival = Math.min(12, 3 + (14 - z) / 1.8);
    const tile = o.kind === 'S';
    const [x0, y0, z0, size, start, duration, hand] = star
      ? encounters[id]
      : [
          side * radius,
          (rand() - 0.5) * 6.6 + 0.36,
          z,
          0.89 + rand() * 0.46,
          Math.max(3, arrival - 3.4) + rand() * 3.8,
          2.9 + rand() * 1.85,
          side,
        ];
    const leave = (tile ? 11.45 : 12.48) + rand() * 1.53;
    const land = (tile ? 16.56 : 17.01) + rand() * 0.7;
    const span = Math.min(duration, land - start - 0.27);
    const seed = rand() * 6.283;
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
      arch: 0.66 + rand() * 1.65,
      bend: (rand() - 0.5) * 3.7,
      yaw: star ? (tile ? 0.23 : o.kind === 'N' ? 0.15 : -0.35) : rand() * 3.8 - 1.9,
      slant: star ? (tile ? 0.31 : 0.11) * hand : (rand() - 0.5) * (tile ? 2.72 : 1.16),
    };
  });
}

// A low common swell carries the entire frame until the instant of contact.
export function tide(t) {
  const d = Math.max(0, t - IMPACT);
  const fall = clamp((t - 16.88) / (IMPACT - 16.88));
  return 0.85 * (1 - fall * fall * fall) + 0.091 * Math.sin(19 * d) * Math.exp(-9 * d) * clamp(1 - 2 * d);
}

export function pose(o, t) {
  const f = ease(o.leave, o.land, t),
    lift = Math.sin(f * Math.PI);
  const g = clamp((t - o.start) / o.span);
  const grow = ease(0, 0.99, g),
    twirl = 1 - grow;
  const k = o.seed + 0.6 * t;
  return {
    pos: [
      mix(o.x0 + 0.09 * Math.cos(k), o.x, f) + lift * o.bend,
      mix(o.y0 + 0.13 * Math.sin(k), tide(t) - (o.tile ? 0.064 : 0), f) + lift * o.arch,
      mix(o.z0 + 0.12 * Math.sin(k), o.z, f) - lift * o.hand * o.arch * 0.74,
    ],
    rot: [
      (o.tile ? 0.92 - 0.87 * twirl : 0.11 * Math.sin(k)) * (1 - f),
      mix(o.yaw + twirl * o.hand * (o.tile ? 2.25 : 1.4), o.spin, f) + lift * o.hand * 0.66,
      (o.slant + 0.13 * Math.cos(k) + twirl * o.hand * 0.83) * (1 - f) + lift * o.bend * 0.25,
    ],
    size: mix(o.size, 1, f),
    g,
    f,
  };
}
