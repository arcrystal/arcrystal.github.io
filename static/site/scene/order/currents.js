import { ease, glide, random, mix, leads, CROSSING, IMPACT, BED, waveArrival } from './passage.js';
import { surfaceLevel, entryRadius } from './prints.js';

const { sin, cos, max, min } = Math;
const dot = (v, p) => v[0] * p[0] + v[1] * p[1] + v[2] * p[2];
export function localPoint([x, y, z], { pos, rot: [a, b, c], size }) {
  const v = cos(a) * y - sin(a) * z,
    w = sin(a) * y + cos(a) * z;
  const u = cos(b) * x + sin(b) * w;
  return [
    pos[0] + size * (cos(c) * u - sin(c) * v),
    pos[1] + size * (sin(c) * u + cos(c) * v),
    pos[2] + size * (cos(b) * w - sin(b) * x),
  ];
}

// The position down the jet indexes a short history of what actually
// passed through the surface. Recompute it from time on each seek.
export const INLET_SAMPLES = 32;
export const RUNOUT = .09;
export function transitTime(age) {
  return .74 * age / (1 + .49 * age);
}

// The outer mouths enter just as we dive. Close each one upstream,
// allowing the fluid already in the column to finish its journey.
const sideRadius = (dark, age) => (dark ? .014 : .011) * 1.18 * (1 + 1.3 * age);
export const inletEnd = i => i < 2 ? CROSSING - leads[i][1] + RUNOUT : .7;

// A flanking inlet continues on the same current after the last
// drop enters its cap. Start, finish and displacement in board squares.
export const flanks = [
  [2.54, 4.33, 3.955, -.69, -2.69],
  [2.59, 4.36, -.29, -2.36, -.35],
];

function inlet(i) {
  const [, birth,,, dark] = leads[i], end = inletEnd(i);
  const n = 128, flow = new Float64Array(n + 1);
  function section(age) {
    const r = i < 2 ? entryRadius(dark, age) : sideRadius(dark, age);
    return r * r * ease(end, end - RUNOUT, age);
  }
  for (let j = 1; j <= n; j++)
    flow[j] = flow[j-1] + section(end * (j-.5) / n);
  function through(age) {
    if (age <= 0) return 0;
    if (age >= end) return 1;
    const x = age * n / end, j = Math.floor(x);
    return mix(flow[j], flow[j+1], x-j) / flow[n];
  }
  // Integrate the actual parcels passing each sample, including the
  // half-width end samples. The trapezoidal integral of the resulting
  // linearly interpolated flux is the exact inventory aloft. A study
  // can take just the disjoint intervals claimed by one destination.
  function writeFlux(t, out, select) {
    const age = t - birth;
    const last = INLET_SAMPLES - 1;
    const step = age > 0 ? transitTime(age) / last : 0;
    let a = through(age);
    for (let j = 0; j <= last; j++) {
      const b = through(age - step * min(j + .5, last));
      const width = step * (j === 0 || j === last ? .5 : 1);
      const mass = select ? select(b, a) : a - b;
      out[4 * j + i] = width > 0 ? mass / width : 0;
      a = b;
    }
  }
  const filled = age => age <= 0 ? 0 : through(age - transitTime(age));
  // Each layer can leave the mouth once its whole share has arrived.
  function ready(share) {
    let lo = 0, hi = 2 * end;
    for (let j = 0; j < 24; j++) {
      const mid = .5 * (lo + hi);
      if (filled(mid) < share) lo = mid;
      else hi = mid;
    }
    return birth + hi;
  }
  return { ready, drained: ready(1), writeFlux, released: t => through(t - birth), received: t => filled(t - birth) };
}
export const inlets = leads.map((_, i) => inlet(i));

// Integrate a smoothstep across the join. Outside the overlap this is
// exactly max(a, b), with continuous velocity and acceleration through it.
function smoothMax(a, b, overlap) {
  const gap = Math.abs(a - b);
  if (gap >= overlap) return max(a, b);
  const u = 1 - gap / overlap;
  return max(a, b) + overlap * u ** 3 * (4 - u) / 16;
}

export function currents() {
  // Preserve the original shoals and silt. Their sequence used to
  // follow 126*5 + 36*3 draws for the discarded backdrop.
  const random01 = random(-129159046);
  // The last suspended pigment travels in the low current beyond the rails.
  const shoals = [];
  for (let i = 0; i < 42; i++) {
    const a = i * 2.4, k = 6.28 * random01();
    const radius = 8.5 + 1.56 * sin(4 * a) + 3.3 * random01();
    shoals.push([cos(a), sin(a), radius, k, 6.7 + 6.2 * random01(), sin(a) > .09 + .52 * cos(5 * a), i % 4]);
  }
  // In the narrower crop a pair of carbon eddies flank the ranks.
  shoals.push([-.36, -.933, 7.8, 3.81, 7.7, true, 2], [.18, .984, 7.1, 4.75, 8.7, true, 1]);

  // Lay the launch points on the rail, with a fan of normals at each
  // corner. Their tracks follow the same rounded front as the bed.
  const silt = [], grains = [];
  for (let i = 0; i < 112; i++) {
    const side = Math.floor(i / 28) * Math.PI / 2, j = i % 28;
    const u = (j + .24 + .52 * random01()) / 16;
    const x = BED.half, z = x * (2 * min(1, u) - 1);
    const a = side + Math.PI * 2 / 3 * max(0, u - 1);
    silt.push([x*cos(side)-z*sin(side), x*sin(side)+z*cos(side),
      cos(a), sin(a), random01()*6.28, i % 4]);
  }
  for (const [x,z,dx,dz,k] of silt) {
    // Grain at each break of the crest travels in a loose sheaf.
    const thrust = .16 * sin(2.2*x - 1.5*z + k);
    for (let i=0; i<64; i++) {
      const u = .64 * (random01() - .5), tilt = .29 * (random01() - .5);
      grains.push(x-u*dz, z+u*dx, random01(), dx-tilt*dz, dz+tilt*dx, .16+.68*random01()+thrust);
    }
  }

  // Reuse the sorted draw list for sediment on the bed through impact.
  const capacity = 2 * (shoals.length + silt.length);
  const wash = new Float32Array(16 * capacity), depths = new Float32Array(capacity);
  const pool = [], clouds = [], caps = [], jets = [], v = [0, 0, 0];
  const history = new Float32Array(INLET_SAMPLES * 2);
  const flux = new Float32Array(INLET_SAMPLES * 4);
  let lens, cam, falling;
  function cloud(x, y, z, span, black, opacity, angle, aspect, k, brush, soft = 0, draw = 0, bank = 0, age = 0) {
    if (opacity < 0.004 || span < 0.001) return;
    v[0] = x - cam.eye[0];
    v[1] = y - cam.eye[1];
    v[2] = z - cam.eye[2];
    const d = dot(v, cam.fwd);
    if (
      d < 0.16 ||
      d > 39 ||
      // A settling fold can reach the page even after its centre has left
      // the view. Cull only the freely drifting skins, in the off-axis lens.
      (!draw && (Math.abs(dot(v, cam.right) + d*lens[2]/lens[0]) > d / lens[0] + span * 0.8 ||
        Math.abs(dot(v, cam.up) + d*lens[3]/lens[1]) > d / lens[1] + span * 0.8))
    )
      return;
    const near = ease(0.07, 0.33, d / span) * (1 - ease(30, 39, d));
    if (near * opacity < .004) return;
    const item = pool[clouds.length] ??= { d: 0, buf: new Float32Array(16) };
    item.d = d;
    const b = item.buf;
    b[0] = x; b[1] = y; b[2] = z; b[3] = span;
    b[4] = angle; b[5] = aspect; b[6] = sin(k); b[7] = k;
    b[8] = +black; b[9] = opacity * near; b[10] = brush; b[11] = soft;
    b[12] = draw; b[13] = bank; b[14] = age;
    clouds.push(item);
  }

  // Intersect a sightline with a fixed current depth. The diver is already
  // pitching down when the flanking columns first cross the upper edge.
  function atDepth(x, y, depth) {
    const a = (2 * x - 1 - lens[2]) / lens[0], b = (1 - 2 * y - lens[3]) / lens[1];
    const ray = cam.fwd.map((v, i) => v + a * cam.right[i] + b * cam.up[i]);
    const range = depth / max(.24, -ray[2]);
    return [cam.eye[0] + range * ray[0], cam.eye[1] + range * ray[1]];
  }

  function plunge(t, w, h) {
    const level = surfaceLevel(t);
    // Keep each mouth on the reflection until it leaves the frame. The
    // submerged cap sheds the surface's motion over a much longer distance.
    const neck = smoothMax(level, -.12, .12);
    const drift = smoothMax(level, 0, .56);
    history.fill(0);
    flux.fill(0);
    falling = false;
    for (const [i, [sx, arrival, bank, plane, dark]] of leads.entries()) {
      const age = t - arrival;
      if (age <= 0 || t > 6.8) continue;
      // The two curtains drape towards the lens before turning away
      // into the first pool. A wider tray has room for a deeper bow.
      const span = ease(.47, 1.6, w / h);
      const bow = i < 2 ? (dark ? 1.37 : 1.02) * (.23 + .77 * span) * glide(3.36, 1.86, t) : 0;
      const depth = max(.3, cam.eye[2] - plane - bow);
      const scale = (2 * depth) / lens[1];
      const edge = i >= 2;
      let headX, headY, footX, footY;
      if (edge) {
        // Integrate from zero travel, with no inherited plunge. A heavy
        // lip accelerates into the frame, drawing a thin column after it.
        const run = .74 * age * age / (.26 + age);
        const lean = Math.sign(.5 - sx) * .034 * ease(0, .81, age);
        [headX, headY] = atDepth(sx, -.032, depth);
        const [x, y] = atDepth(sx + lean, -.032 + run, depth);
        const pull = ease(.45, 1.39, age);
        footX = mix(x, bank, pull);
        footY = mix(y, 1.56 - .34 * age, pull);
      } else {
        // The two streams from the photographs stay on their reflections.
        headX = cam.eye[0] + ((sx - .5) * scale * w) / h;
        headY = cam.eye[1] + (.5 - neck) * scale;
        // Carry the impact velocity through the meniscus. Drag arrests
        // the leading drop as the column behind it acquires momentum.
        const impulse = .53 * age * Math.exp(-3.17 * age) * glide(1.62, .83, age);
        const sink = impulse + .49 * age * age / (.27 + age);
        const push = (dark ? -.34 : .14) * (-.14 + 1.14 * span) * glide(.09, .91, age) * glide(2.03, .93, age);
        footX = mix(headX, bank, glide(.12, 1.64, age)) + push;
        footY = mix(cam.eye[1] + (.5 - drift - sink) * scale, (dark ? 1.81 : 2.07) - (dark ? .61 : .56) * age, glide(1.61, 3.01, t));
      }
      // Once attached to a bank, release the stems from the moving
      // frame. The late carbon fold dives below our right shoulder.
      const free = ease(2.95, 3.66, t);
      let z = plane + bow;
      headX = mix(headX, bank - .26, free);
      headY = mix(headY, 7.3, free);
      if (edge) {
        const [from, to, x, y, depth] = flanks[i - 2];
        const sweep = ease(from, to, t);
        footX += x * sweep;
        footY += y * sweep;
        z += depth * sweep;
      }
      // Only the tip comes forward. Keep the entry cross-section
      // and its history in the original plane of the waterline.
      const ratio = (depth + bow) / depth;
      const shortSide = min(1, w / h) * scale * ratio;
      const r = shortSide * sideRadius(dark, age) / (edge ? 1 : 1.18);
      const mouth = edge ? r : shortSide * entryRadius(dark, age);
      // Unfurl the shoulders before the spreading mist overtakes the
      // inlet. Keep the full mushroom and all six sheets of pigment.
      const spread = age * ease(edge ? .22 : .035, edge ? .85 : .67, age) /
        (1 + .79 * smoothMax(0, age - 1.25, .12));
      const shoulder = 1.64 * mouth;
      const lip = edge ? 0.88 * shoulder * ease(.18, .34, age) : shoulder;
      const width = smoothMax(lip, (edge ? 1.35 : 1.03) * spread, (edge ? 1 : .71) * lip);
      const seed = bank * 1.37;
      caps[i] = [footX, footY, z];
      // Transit time through the current grows as the cap falls away. A
      // parcel entering late catches the cap, even while the eye dives.
      const flight = transitTime(age);
      if (age - flight < inletEnd(i)) falling = true;
      inlets[i].writeFlux(t, flux);
      if (!edge) for (let j = 0; j < INLET_SAMPLES; j++) {
        const when = age - flight * j / (INLET_SAMPLES - 1);
        history[2 * j + i] = shortSide * entryRadius(dark, when);
      }
      const top = cam.eye[1] + (headY - cam.eye[1] + (edge ? 0 : .005 * scale)) * ratio;
      const stem = cam.eye[0] + (headX - cam.eye[0]) * ratio;
      for (let j = 0; j < 6; j++) {
        jets.push(stem, top, z - bow, flight, age, r, width, mouth, +dark, inletEnd(i), i, seed, footX, footY, z, j);
      }
    }
  }

  function prepare(t, camera, w, h) {
    cam = camera;
    lens = camera.window;
    jets.length = 0;
    caps.length = 0;
    clouds.length = 0;
    plunge(t, w, h);
    const d = t - IMPACT;
    const low = ease(9, 12.65, t);
    if (low && d < 1.42) {
      // As the board assembles, the last billows flatten along the sand.
      // The front catches each one at its original radius. The stroke
      // outwards precedes the lift, then the wake deposits its pigment.
      const settle = ease(-4.25, -.3, d);
      for (const [x, z, r, k, b, black, j] of shoals) {
        const rest = r + .53 * cos(k + .43 * IMPACT);
        const age = d - waveArrival(x * rest, z * rest);
        const far = ease(.62, -.39, z);
        const draw = ease(0, .439 - .16*far, age);
        const feed = 1 - ease(.18, .485, age);
        if (!feed) continue;
        const push = ease(-.028, .196, age);
        const roll = sin(Math.PI * draw);
        const radius = r + .53 * cos(k + .43 * t) + (2.18 + .64 * sin(k)) * push;
        const phase = k + .18 * t;
        const flat = Math.round((k + .18 * IMPACT) / Math.PI) * Math.PI;
        // Untwist the tumbling skin as the outward current levels it.
        const angle = mix(phase, flat + .21 * sin(phase + .38*t), settle) - .63 * draw;
        const h = mix(-2.6 + .65 * sin(phase), -.81 + .21 * sin(phase), settle) + (.63 + .79*z) * roll;
        const size = b * (1 + .11 * cos(phase) + .19 * settle - .32 * draw);
        const bank = z*rest > 7.4 ? 3 : z*rest > 4.4 ? 2 : z*rest > .1 ? 1 : 0;
        const a = low * mix(black ? .25 : .4, black ? .155 : .22, settle) * feed
          * (1 + (1.35-.88*far)*roll) * (1-.38*far*settle);
        const X = x*radius - .74*z*roll, Z = z*radius + .74*x*roll;
        cloud(X, h, Z, size, black, a, angle, .88-.51*settle-.075*roll, k, j, .26, draw, bank, age);
        cloud(X + .15*b, h - 1, Z + 1.4, .67*size, black, a*(.9-.26*settle),
          angle + .83-.73*settle, 1.17-.74*settle, k + 1, (j + 1) % 4, .34, draw, bank, age);
      }
    }

    // Compressed plumes fan out at the four corners. Loft the leading
    // fold above its darker, slower trailing edge, then let both settle.
    if (d > 0 && d < 1.1) {
      const radius = BED.speed * d / (1 - BED.spread * d);
      const lift = ease(0, .093, d), strength = lift * (1 - ease(.24, 1.1, d));
      const impulse = lift * (1 - ease(.15, .51, d));
      for (const [x, z, dx, dz, k, j] of silt) {
        const a = k + d * 4.1;
        const corner = Math.abs(2 * dx * dz);
        const r = radius - lift * (.18 + .44*cos(k) + .24*sin(3*k));
        const y = -BED.depth + strength*(.4 + .34*sin(a) + .13*sin(5*k)) + .78*impulse*corner;
        const size = (.36 + 2.08*lift + d) * (.92 + .24*sin(k));
        const patch = .63 + .37*cos(2.2*x - 1.5*z + k);
        cloud(x+dx*r, y, z+dz*r, size, false, strength*.275*patch, a, .71+.41*corner*impulse, k, j, .2);
        const trail = r - lift * (.78 + .33*sin(k));
        cloud(x+dx*trail, y-.52, z+dz*trail, size*.93, true, strength*.085*patch,
          a+.8, .72, k+1, (j+1)%4, .34);
      }
    }
  }

  function buffers() {
    clouds.sort((a, b) => b.d - a.d);
    const count = clouds.length;
    for (let i = 0; i < count; i++) {
      wash.set(clouds[i].buf, 16 * i);
      depths[i] = clouds[i].d;
    }
    return { wash: wash.subarray(0, 16 * count), depths: depths.subarray(0, count), jets, history, flux, falling };
  }
  return { prepare, buffers, grains, caps };
}
