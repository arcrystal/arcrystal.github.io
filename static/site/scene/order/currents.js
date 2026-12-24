import { clamp, ease, glide, random, mix, leads, cast, pose, CROSSING, IMPACT, BED, waveArrival } from './passage.js';
import { TALL } from '../staunton.js';
import { surfaceLevel, entryRadius } from './prints.js';

const { sin, cos, max, min } = Math;
const dot = (v, p) => v[0] * p[0] + v[1] * p[1] + v[2] * p[2];
function localPoint([x, y, z], { pos, rot: [a, b, c], size }) {
  const v = cos(a) * y - sin(a) * z,
    w = sin(a) * y + cos(a) * z;
  const u = cos(b) * x + sin(b) * w;
  return [
    pos[0] + size * (cos(c) * u - sin(c) * v),
    pos[1] + size * (sin(c) * u + cos(c) * v),
    pos[2] + size * (cos(b) * w - sin(b) * x),
  ];
}

// The men in the channel siphon an entire lobe of suspended ink. Keep
// their anchors in local units so the draw rotates with the wet surface.
// [outer position x,y,z, final point on the profile x,y,z, last pull]
const inlets = {
  S: [-1.32, 0.28, -0.41, -0.37, 0.0, 0.02, 0.94],
  P: [1.26, 0.59, 0.05, 0.0, 0.66, 0.0, 0.95],
  N: [-1.5, 0.75, -0.96, 0.16, 0.69, 0.03, 0.995],
  R: [1.17, 1.44, 0.78, 0.16, 0.82, 0.09, 0.98],
  B: [-1.24, 1.22, -0.97, 0.0, 0.79, 0.0, 0.96],
  Q: [1.49, 1.39, -0.77, 0.0, 1.01, 0.0, 0.98],
  K: [1.23, 1.26, -0.61, 0.0, 0.98, 0.0, 0.92],
};

export function drawdown(o, p, t) {
  const [x, y, z, ex, ey, ez, end] = inlets[o.kind];
  const g = p.g;
  const pool = 1 - ease(end - 0.32, end, g);
  const lift = ease(0.03, 0.85, g);
  const amount = o.kind === 'N' ? 0.79 : o.kind === 'R' ? 0.38 : 1.48;
  const turn = o.hand * (amount * (1 - pool) - 0.28 * sin(o.seed + 0.96 * t));
  const reach = 1 - 0.13 * lift;
  const side = o.kind === 'P' ? o.hand : 1;
  const inlet = [ex, ey * lift, ez];
  const source = [
    ex + (side * x * cos(turn) - z * sin(turn)) * pool * reach,
    mix(ey, y + 0.18 * cos(o.seed + t), pool) * (0.82 + 0.18 * lift),
    ez + (side * x * sin(turn) + z * cos(turn)) * pool * reach,
  ];
  return { source, inlet, pool };
}

// The suspended part of the sea is shared by all the pieces and squares.
// Each deposits most of its pigment during the second half of its growth.
// Use the finished volumes so the magnified figures in the distance
// cannot drain the suspended pigment before the nearby ranks set.
export function suspended(t, bodies) {
  let mass = 0, loose = 0;
  for (const o of bodies) {
    const volume = o.tile ? .128 : .16 * TALL[o.kind];
    mass += volume;
    loose += volume * (1 - ease(.34, 1, (t - o.start) / o.span));
  }
  return loose / mass;
}

// A finite train of folded mist. The first end seats at the shoulder
// while the trailing end is still out in the cloud. Each part winds
// around the body in its own coordinates and contracts into the profile.
// Use the same clock on a seek, even for a piece behind the viewer.
export function parcel(o, p, arm, u) {
  const { seed, hand, tile, star } = o;
  const high = arm === 0;
  const h = tile ? 0 : TALL[o.kind];
  const [x, y, z, ex, ey, ez] = inlets[o.kind];
  const arc = (high ? .422 : .295) + .048 * sin(seed);
  const end = (high ? .998 : .956) - (1 - u) * arc;
  const life = .28 + .067 * u;
  const phase = clamp(1 - (end - p.g) / life);
  const move = ease(0, 1, phase) * (.73 + .27 * phase);
  const k = seed + 5.8 * u + .53 * sin(4.2 * u + seed);
  const az = star ? Math.atan2(z, (o.kind === 'P' ? hand : 1) * x) : seed;
  const twist = hand * (high ? 1 : -1);
  const theta = az + (high ? 0 : 2.56) + twist * (.28 * u + .21 * cos(k) + 2.41 * move);
  const reserve = 1 - move;
  const reach = (star ? 2.25 : 1.48) * (high ? 1 : .57) * (.83 + .25 * u + .12 * sin(k));
  const radius = reach * reserve + .13 * sin(phase * Math.PI);
  const level = h * (high ? .85 : .34);
  const dy = high ? y - ey + .18 : -.62;
  const lift = dy * reserve + (.32 + .26 * cos(k)) * sin(phase * Math.PI);
  const target = [
    star && high ? ex : 0,
    star && high ? ey : level,
    star && high ? ez : 0,
  ];
  const pos = localPoint([
    target[0] + radius * cos(theta),
    target[1] * ease(0, .78, p.g) + lift + .27 * reserve * sin(k),
    target[2] + radius * sin(theta),
  ], p);
  return { pos, phase, theta, reserve };
}

// The position down the jet indexes a short history of what actually
// passed through the surface. Recompute it from time on each seek.
export const INLET_SAMPLES = 32;
export function transitTime(age) {
  return .74 * age / (1 + .49 * age);
}

// Integrate a smoothstep across the join. Outside the overlap this is
// exactly max(a, b), with continuous velocity and acceleration through it.
function smoothMax(a, b, overlap) {
  const gap = Math.abs(a - b);
  if (gap >= overlap) return max(a, b);
  const u = 1 - gap / overlap;
  return max(a, b) + overlap * u ** 3 * (4 - u) / 16;
}

export function currents(bodies = cast()) {
  const random01 = random(936);
  // Meandering walls. Leave enough water between them that the off-axis
  // lights show through where the eyes will move next.
  const banks = [];
  for (let i = 0; i < 126; i++) {
    const z = 13 - random01() * 32,
      side = i % 2 ? 1 : -1;
    const k = random01() * 6.28;
    const x = side * (1.93 + random01() * 6.25);
    const y = 0.9 + (random01() - 0.5) * 10;
    const below = y < 0;
    const bend = ease(1.1, 6.2, z) * ease(14, 8, z);
    const hollow = ease(-4, 1, z) * ease(5, 2, z);
    banks.push([
      x + (side > 0 ? 5.48 : .6) * bend + (side < 0 ? -3.28 : 1.51) * hollow,
      y + bend * 1.08,
      z,
      2.73 + random01() * 5.5,
      (below ? Math.PI : 0) + 0.76 * sin(k),
      k,
      sin(z * 0.53 + 3 * side + 0.62 * y) > 0.12,
      i % 4,
    ]);
  }

  // A broken canopy above the passage, with lower eddies in counterflow.
  // The open strip between them keeps the silhouettes against clear water.
  const folds = [];
  for (let i = 0; i < 36; i++) {
    const k = 6.28 * random01(), z = 7 - i * .58, below = i % 2;
    const x = (below ? -1 : 1) * (2.85 * sin(.83*z) + 1.42 * sin(k));
    const y = 1 + (below ? -1 : 1) * (3.66 + 1.76 * random01());
    folds.push([x, y + (below ? -1 : 2.98) * ease(1, 6, z), z, 3.6 + random01() * 4, k, sin(z * .58 + below) > -.08, i % 4]);
  }
  // Each large bank has a loose second fold. Assign it once to a
  // same-colour receiver near its initial position. A fold never changes
  // destination when two silhouettes cross in projection.
  const receivers = banks.map(([x, y, z, , , , black]) => {
    let nearest, best = Infinity;
    for (const o of bodies) {
      if (!!o.black !== black) continue;
      const dist = (o.x0 - x) ** 2 + (o.y0 - y) ** 2 + (o.z0 - z) ** 2;
      if (dist < best) { best = dist; nearest = o; }
    }
    return nearest;
  });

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

  const clouds = [], pulls = [], caps = [];
  let history;
  let ordinary;
  let jets = [],
    lens,
    cam;
  function cloud(x, y, z, span, black, opacity, angle, aspect, k, brush, soft = 0, draw = 0, bank = 0, age = 0, curl = 0) {
    if (opacity < 0.004 || span < 0.001) return;
    const v = [x - cam.eye[0], y - cam.eye[1], z - cam.eye[2]];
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
    clouds.push({
      d,
      buf: [x, y, z, span, angle, aspect, sin(k), k, +black, opacity * near, brush, soft, draw, bank, age, curl],
    });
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
    history = new Float32Array(INLET_SAMPLES * 2);
    for (const [i, [sx, arrival, bank, plane, dark]] of leads.entries()) {
      const age = t - arrival;
      if (age <= 0 || t > 6.8) continue;
      const depth = max(.3, cam.eye[2] - plane);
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
        // Sink from rest relative to the surface, then settle into the
        // bank independently of the instant the lens goes underwater.
        const sink = .69 * age * age / (.29 + age);
        footX = mix(headX, bank, ease(.09, 1.84, age));
        footY = mix(cam.eye[1] + (.5 - drift - sink) * scale, 1.56 - .34 * age, glide(1.65, 3.12, t));
      }
      // Once attached to a bank, release the stems from the moving
      // frame. The late carbon fold passes over our right shoulder.
      const free = ease(2.95, 3.66, t);
      const outgoing = ease(2.85, 4.68, t);
      const z = plane + (i === 3 ? 3.4 : 1.86) * outgoing;
      headX = mix(headX, bank - .26, free);
      headY = mix(headY, 7.3, free);
      if (i === 3) {
        footX += 1.56 * outgoing;
        footY += 2.77 * outgoing;
      } else if (i === 1) footX += .93 * free;
      const shortSide = min(1, w / h) * scale;
      const r = (dark ? .014 : .011) * (edge ? 1.18 : 1) * shortSide * (1 + 1.3 * age);
      const mouth = edge ? r : shortSide * entryRadius(dark, age);
      // Unfurl the shoulders before the spreading mist overtakes the
      // inlet. Keep the full mushroom and all six sheets of pigment.
      const spread = age * ease(edge ? .22 : .035, edge ? .85 : .67, age) /
        (1 + .79 * smoothMax(0, age - 1.25, .12));
      const shoulder = 1.64 * mouth;
      const width = edge ? 1.35 * spread : smoothMax(shoulder, 1.03 * spread, shoulder);
      const seed = bank * 1.37;
      if (!edge) caps[i] = [footX, footY, z];
      // Transit time through the current grows as the cap falls away. A
      // parcel entering late catches the cap, even while the eye dives.
      const flight = transitTime(age);
      if (!edge) {
        for (let j = 0; j < INLET_SAMPLES; j++) {
          const when = age - flight * j / (INLET_SAMPLES - 1);
          history[2 * j + i] = shortSide * entryRadius(dark, when);
        }
      }
      const top = headY + (edge ? 0 : .005 * scale);
      for (let j = 0; j < 6; j++) {
        jets.push(headX, top, z, flight, age, r, width, mouth, +dark, 3, i, seed, footX, footY, z, j);
      }
      // The sheets carry the wake. At the nose, heavy pigment folds
      // underneath, then rolls outwards and upwards at different rates
      // on either side. Leave the windows between the sheets clear.
      const loaded = ease(.05, .49, age);
      const tilt = .26 * sin(seed + age * 1.7);
      cloud(footX, footY, z - .19 * width, 1.78 * width, dark, .78 * loaded,
        tilt, .69, seed, i, .19);
      for (const side of [-1, 1]) {
        const spin = seed + 1.31 * side + 1.8 * (age - flight);
        const reach = width * (.92 + .22 * sin(spin));
        for (let j = 0; j < 4; j++) {
          const roll = .87 * j + .34 * sin(spin + j * .46);
          const dx = side * (.09 + .36 * sin(roll));
          const x = footX + reach * dx;
          const y = footY + reach * (.07 - .205 * cos(roll) + tilt * dx);
          const size = reach * (1.23 - .14 * j + .17 * cos(spin + j * 1.9));
          const k = seed + 2.43 * j + 1.7 * side;
          cloud(x, y, z + reach * .23 * sin(roll + spin), size,
            dark, loaded * (.95 - .17 * j), tilt + side * roll + .29 * sin(spin),
            .71 + .16 * sin(k), k, (i + j + 1 + side) % 4, .05 + .04 * j);
        }
      }
    }
  }

  function prepare(t, camera, w, h, states) {
    cam = camera;
    lens = camera.window;
    jets = [];
    caps.length = 0;
    clouds.length = 0;
    pulls.length = 0;
    plunge(t, w, h);
    const rise = ease(1.74, 2.81, t) * (.63 + .26 * ease(4.5, 7.4, t));
    const loose = suspended(t, bodies);
    // Keep backlight between the rolls, particularly at the close passes.
    const current = rise * loose ** .36;
    const sea = current * (.17 + .83 * ease(10.94, 13.34, t));
    const radius = .61 + .39 * Math.cbrt(loose);
    if (sea > 0)
      for (const [i, [x, y, z, span, a, k, black, j]] of banks.entries()) {
        const b = span * radius;
        const time = t * 0.34 + k;
        const clear = 1 - .99 * ease(12, 9, z) * ease(.65, 1.92, z)
          * ease(5.35, 2.84, Math.abs(x)) * ease(4.7, 2.2, Math.abs(y - 1));
        // Leave the central light shaft open. As we look down, let the
        // high banks drift past the lens instead of blanketing the ranks.
        const shaft = ease(3.25, 6.1, Math.abs(x)) + ease(2.2, 4.7, Math.abs(y - 1));
        const density = sea * clear * min(1, .46 + shaft) *
          (1 - .77 * ease(10.2, 12.75, t) * ease(-.72, 1.72, y));
        cloud(
          x + 0.56 * sin(time),
          y + 0.56 * cos(time) + 0.34 * sin(z + 0.18 * t),
          z + 0.44 * sin(time * 0.83),
          b,
          black,
          density * .77,
          a + 0.31 * sin(time),
          1.24,
          k,
          j,
          0.09
        );
        const o = receivers[i];
        if (!o) continue;
        const progress = (t - o.start) / o.span;
        const take = ease(.26 + .10 * sin(k), .99, progress);
        if (take === 1) continue;
        const roll = sin(Math.PI * take);
        const v = 1 - take;
        // Lift the edge of the fold and turn it edge-on as the shoulder
        // approaches. Its mass contracts in space, leaving a hollow.
        const state = states?.[o.index] ?? pose(o, t);
        const [tx, ty, tz] = localPoint([0, o.tile ? 0 : .56 * TALL[o.kind], 0], state);
        cloud(
          mix(x + .48 * cos(time), tx, take) + o.hand * roll * .66 * sin(k),
          mix(y + .29 * b * cos(a), ty, take) + roll * .7 * cos(k),
          mix(z - .36, tz, take) + o.hand * roll * .81,
          .71 * b * v ** .68,
          black,
          density * .64 * ease(0, .28, v),
          a + .46 * sin(time) + o.hand * 2.3 * take,
          .85 - .24 * roll,
          k + 1,
          (j + 1) % 4,
          .31
        );
      }

    if (sea > 0)
      for (const [x, y, z, b, k, black, j] of folds) {
        const a = k + t * .29;
        const side = y < 0 ? -1 : 1;
        // At the turn the ceiling is left overhead. The low stratum
        // stays visible below the rising camera.
        const strength = (side < 0 ? .57 : .70 * (1 - ease(9.6, 11.65, t))) * ease(2.5, 6.25, t);
        const dx = x + .82 * cos(a), dy = y + .64 * sin(a);
        cloud(dx, dy, z, b, black, strength * sea, side * 1.54 + .6 * sin(a), 1.14, k, j, .17);
        cloud(dx - side * .27 * b, dy, z - .7, .61 * b, black, .76 * strength * sea,
          side * 1.46 + .89 * cos(a), .72, k + 2, (j + 3) % 4, .25);
      }

    // The lower lip of the bend points through the gap between the pawn and sheet.
    cloud(1.54, -.61, 7.42, 5.61, true, sea * .86, -.4 - .11 * t, .98, 5.64, 1, .08);
    cloud(4.85, .97, 8.32, 4.14, true, sea * .67 * ease(5.84, 4.17, t), -.83 + .17 * t, 1.32, 3.35, 3, .29);
    cloud(1.79, .26, -.87, 6.06, false, sea * .92, -.41 - .07 * t, 1.13, 1.54, 0, .17);
    cloud(.93, .38, 8.17, 3.21, true, sea * .69, -.4 - .1 * t, 1.34, .4, 3, .27);
    cloud(1.09, -.37, 8.55, 2.03, true, sea * .68, -.23 * t, .83, 1.25, 2, .17);
    cloud(6.04, -.96, 10.74, 4.1, false, .84 * sea, .36 + .17 * t, 1.35, 2.69, 2, .18);
    cloud(4.68, -1.64, 11.26, 4.13, false, .81 * sea, -.13 * t, .97, 4.76, 3, .17);
    cloud(7.46, 6.65, 7.06, 5.24, true, sea * .88, -2.9 + .19 * t, 1.03, 2.27, 3, .15);
    cloud(6.97, 6.18, 6.27, 3.22, true, sea * .67, -1.17 - .11 * t, 1.23, 1.37, 0, .19);
    // The outer edge of the arch lifts over the knight.
    cloud(2.43, 3.52, 10.37, 4.93, true, sea * .84, -1.75 + .15 * t, 1.09, 1.53, 1, .17);
    cloud(3.97, 4.41, 10.07, 3.46, true, sea * .72, -.17 * t, 1.27, 3.65, 2, .23);
    cloud(4.47, 5.48, 9.64, 3.89, true, sea * .84, -.16 * t, .93, 1.13, 3, .12);
    // A low sill is first visible through the battlements.
    cloud(2.05, -1.64, 3.92, 4.8, false, sea * .87, 1.08 + .13 * t, .97, 1.23, 3, .19);
    cloud(3.86, -.68, 3.91, 4.52, true, sea * .84, .17 * t, .89, 3.27, 1, .17);
    // Backlight on the outside of the climb and deep shade beyond the king.
    cloud(9.85, 3.82, 3.23, 8.9, false, sea * .95, 2.1 + .12 * t, 1.2, 2.8, 2, .19);
    cloud(8.9, 2.76, 1.9, 5.6, false, sea * .95, .39 - .13 * t, 1.35, 1.7, 1, .38);
    // A pale undercurrent travels across the foot of the higher carbon
    // bank. They pass at different depths. The eddy behind them rolls
    // obliquely down into the light between the bishop and queen.
    const undertow = .89*t + 3.32, arch = .38*t + 3.1, eddy = .72*t + 5.3 + 1.56;
    cloud(2.85 + 1.35*cos(undertow), -.12 + 1.4*cos(undertow-2.55), 3.42 - .29*cos(undertow),
      3.4, false, sea * .69, 1.73 - .17*t, 1.2, 3.32, 0, .24);
    cloud(2.58 + .87*cos(arch), 4.26 + .43*sin(arch), 3.89 + .53*sin(arch),
      4.9, true, sea * .93 * (1 - ease(6.8, 8.5, t)), -.39 + .23*t, .94, 3.1, 0, .19);
    cloud(-1.23 - .13*sin(eddy), 1.21 - .84*sin(eddy), 2.05 + 1.31*sin(eddy),
      3.14, true, current * .73, -1.47 + .26*t, 1.06, 5.3, 1, .17, 0, 0, 0, 1.);
    cloud(-4.26, 1.23, -3.29, 6.9, false, sea * .8, .67 - .17 * t, 1.28, 1.8, 1, .21);

    // Backlight each bend with the opposite pigment. These banks stay in
    // the channel as the camera flies past the carving in front of them.
    function crossing(x, y, z, angle, start, end, black) {
      const k = t-start;
      const strength = ease(-.9, .12, k) * (1-ease(end-.14, end+.68, t));
      cloud(x+.51*sin(k+angle), y+.32*cos(1.18*k), z, 4.1, black, strength*.72,
        angle-.33*k, 1.12, angle, 1, .54);
    }
    crossing(5.8, .21, 8.53, .64, 3.36, 4.6, true);
    crossing(5.75, 2.35, 6.25, 2.29, 4.48, 5.78, true);
    crossing(7.73, 2.54, 6.23, 3.06, 5.14, 6.59, false);
    crossing(-.38, 1.18, 4.37, 5.87, 6.83, 7.98, true);
    crossing(-.14, -.35, 1.37, 1.09, 7.52, 8.89, false);
    crossing(-1.29, .29, -2.2, 3.72, 9.1, 10.94, true);

    // Near banks of carbon skim opposite sides of the route. They
    // stay at fixed depths as the camera weaves between them.
    crossing(-1.61, -.47, 11.78, 1.35, 2.8, 4.4, true);
    crossing(5.91, 5.44, 7.35, 5.12, 5.46, 6.64, true);
    crossing(1.54, .05, 5.64, 4.18, 7.03, 8.5, true);
    crossing(-4.08, -.71, 2.16, 2.6, 9.18, 10.63, true);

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
        cloud(x+dx*r, y, z+dz*r, size, false, strength*.39*patch, a, .71+.41*corner*impulse, k, j, .2);
        const trail = r - lift * (.78 + .33*sin(k));
        cloud(x+dx*trail, y-.52, z+dz*trail, size*.93, true, strength*.18*patch,
          a+.8, .72, k+1, (j+1)%4, .34);
      }
    }
    ordinary = clouds.length;
  }

  function collect(o, p, t) {
    if (p.g < .21 || p.g >= .998) return;
    const close = o.star, branches = close ? 2 : 1;
    const count = close ? 19 : 7;
    const strength = (close ? .26 * (1 - .71 * ease(.61, .91, p.g)) : o.tile ? .27 : .32) * ease(2.1, 3.46, t);
    for (let arm = 0; arm < branches; arm++) {
      let previous;
      for (let j = 0; j <= count; j++) {
        const at = parcel(o, p, arm, j / count);
        if (at.phase > 0 && at.phase < 1 && previous) {
          const { pos, phase, reserve } = at;
          const sweep = .83 + .17 * sin(j * 1.85 + o.seed);
          const span = (close ? 1.42 : 1.17) * p.size * sweep * (.24 + .76 * reserve ** .55);
          const a = strength * (arm ? .56 : 1) * ease(0, .32, phase) * (1 - ease(.78, 1, phase));
          // Stretch this section of wash along the actual curve, including
          // motion in depth. Its narrow end overlaps the next parcel.
          const v = previous.pos.map((x, i) => x - pos[i]);
          const length = max(span, min(2.16 * span, 3.53 * Math.hypot(...v)));
          const d = dot(pos.map((x, i) => x - cam.eye[i]), cam.fwd);
          const opacity = a * ease(.72, 1.91, d / length) * (1 - ease(12, 19, d));
          if (opacity > .004 && d > .26) {
            clouds.push({ d, buf: [...pos, span, at.theta, phase, length, o.seed + .79 * j,
              +o.black, opacity, j % 4, .28, ...v, 1.5] });
          }
        }
        previous = at;
      }
    }
  }

  function supply(o, p, t, threads) {
    const g = p.g;
    if (t < o.start - 2.3) return;
    if (g >= 1 && (!o.star || t >= o.start + o.span + 1.05)) return;
    const current = o.star && drawdown(o, p, t);
    if (o.star && g > 0.53) {
      const drain = ease(0.53, 0.87, g) * (1 - ease(0.0, 1.05, t - o.start - o.span));
      const center = localPoint(current.inlet, p);
      pulls.push([...center, +o.black, drain]);
    }
    if (g >= 1) return;
    collect(o, p, t);
    const seed = o.seed,
      side = o.hand;
    const feed = o.star ? 1 : 1 - ease(0.5, 0.975, g);
    const alpha = ease(1.54, 2.64, t) * ease(o.start - 2.3, o.start - 0.42, t) * feed;
    const pull = ease(0, 0.52, g);
    const height = o.tile ? 0 : TALL[o.kind];
    const src = [side * (0.058 + 1.02 * feed), 0.28 * feed + height * (0.98 - 0.32 * feed), -0.46 * feed];
    const gathering = o.star ? ease(CROSSING, 2.86, t) : 0;
    if (o.star && o.kind === 'N') {
      src[1] += 0.29;
      src[2] -= 0.57;
    }
    if (gathering) for (let j = 0; j < 3; j++) src[j] = mix(src[j], current.source[j], gathering);
    // Let the last roll of mist travel down the supply line. Using the
    // pose's own axes keeps the knot coupled to the turning piece.
    const [cx, cy, cz] = localPoint(src, p);
    // Carbon feeds the e5 square and ivory feeds the e2 pawn. Follow the
    // tangent of each sinking fold right up to its turning inlet.
    const cap = o.star && (o.id === 'e5' ? caps[0] : o.id === 'e2' && caps[1]);
    const elapsed = t - o.start + .03;
    if (cap && elapsed > 0 && elapsed < 2.26) {
      const [x0, y0, z0] = cap;
      const tip = ease(0, 1.37, elapsed);
      const weight = ease(0, .2, elapsed) * (1 - ease(1.37, 2.26, elapsed));
      for (let i = 0; i <= 23; i++) {
        const u = i / 23;
        const strength = weight * (1 - ease(tip - .14, tip + .09, u));
        if (strength < .004) break;
        const wave = sin(u * Math.PI), slope = Math.PI * cos(u * Math.PI);
        const a = 7 * u - t * 2 + (o.tile ? 0 : 1.74);
        const bow = (o.tile ? .86 : .61) + .21 * cos(a);
        const drop = (o.tile ? .82 : .57) - .19 * sin(a);
        const x = mix(x0, cx, u) - wave * bow;
        const y = mix(y0, cy, u) - wave * drop;
        const z = mix(z0, cz, u);
        const d = dot([x - cam.eye[0], y - cam.eye[1], z - cam.eye[2]], cam.fwd);
        const opacity = strength * .46 * ease(.44, 1.36, d);
        if (opacity > .004) {
          const dx = cx - x0 - slope * bow + wave * 7 * .21 * sin(a);
          const dy = cy - y0 - slope * drop + wave * 7 * .19 * cos(a);
          const r = (o.tile ? 1.09 : .91) - .35 * u + .2 * sin(a);
          clouds.push({ d, buf: [x, y, z, r, a, .01 + .98 * u, 1.58 * r, seed + .43 * i,
            +o.black, opacity, i % 4, .15, dx, dy, cz - z0, 1.5] });
        }
      }
    }
    // The fine filaments lose their cohesion earlier in the close views.
    // The surrounding folded wash carries the last of the liquid home.
    const step = g + 0.25 * gathering * ease(0.28, 0.69, g);
    if (g > 0 && step < 0.892)
      for (const k of [0, 1.77, 3.1]) {
        threads.push(...p.pos, p.size, ...p.rot, step, +o.black, +o.tile, TALL[o.kind] || 1, seed, ...src, k);
      }
    let displacement;
    if (gathering) {
      // One large, rolling reservoir and torn-off lobes dragged in its
      // wake. As the water clears, keep the distant banks visible through
      // the resulting pocket. The last cusp enters the wet body itself.
      const { inlet, pool } = current;
      if (pool <= 0) return;
      const mass = p.size * pool;
      const turn = side * (0.93 * t + seed + 2.3 * (1 - pool));
      const pressure = gathering * alpha * ease(0, 0.14, pool) * (1 - .944 * ease(.26, .77, g));
      cloud(cx, cy, cz, mass * 2.85, o.black, pressure * 1.03, turn, 0.88, seed, 2, 0.14);
      for (let j = 0; j < 11; j++) {
        const u = j / 11,
          r = pool * (1 - u) * (0.45 - 0.09 * pull);
        const phase = turn + side * (u * 7.1 + 0.23 * sin(u * 12 + t * 1.8));
        const at = localPoint(
          [
            mix(src[0], inlet[0], u) + r * cos(phase),
            mix(src[1], inlet[1], u) + r * sin(phase),
            mix(src[2], inlet[2], u) + r * cos(phase + 1.36),
          ],
          p
        );
        const size = mass * (1.62 - u * 1.14) * (0.97 + 0.19 * sin(seed + u * 21 - t * 5));
        cloud(...at, size, o.black, pressure * (0.94 - 0.43 * u), phase, 0.79, seed + j, j % 4, 0.08);
      }
      const target = localPoint(inlet, p);
      const flow = pressure * ease(0.12, 0.46, g);
      if (flow > 0.001) {
        const d = dot(
          [cx, cy, cz].map((v, i) => (v + target[i]) * 0.5 - cam.eye[i]),
          cam.fwd
        );
        const density = flow * ease(0.45, 0.85, d / mass) * (1 - ease(16, 20, d));
        if (density > 0.001)
          for (let j = 0; j < 7; j++) {
            clouds.push({
              d: d + 0.07 * (j - 3) * mass,
              buf: [...target, mass, ...p.rot, seed, +o.black, density, j % 4, 0.065, cx, cy, cz, -1 - j],
            });
          }
      }
      displacement = src.map((x, i) => (x - inlet[i]) * ease(0.18, 0.6, g) * gathering);
      if (gathering === 1) return displacement;
    }
    const density = o.star ? 1 - gathering : .7 / max(1, p.size * .81);
    cloud(
      cx,
      cy,
      cz,
      p.size * (0.25 + 0.89 * feed),
      o.black,
      alpha * density * 1.26,
      side * 0.68 + sin(0.75 * t + seed) * 0.4,
      1.1,
      seed,
      2,
      0.24
    );
    for (let j = 0; j < 6; j++) {
      const v = j * 0.2;
      const a = seed + j * 1.48 + t * 0.66;
      const u = v * (0.31 + 0.69 * pull);
      const r = (1 - u) * (0.47 - 0.24 * pull);
      const [x, y, z] = localPoint(
        [
          src[0] * (1 - u) + r * sin(a),
          src[1] * (1 - u) + u * height * g + r * cos(a),
          src[2] * (1 - u) + r * sin(a * 0.71),
        ],
        p
      );
      const b = p.size * (0.22 + 1.89 * (1 - v * 0.65) * feed);
      cloud(
        x,
        y,
        z,
        b,
        o.black,
        alpha * density * 0.92,
        side * (0.71 + 1.8 * u) + 0.36 * sin(a),
        0.72,
        seed + j,
        j % 4,
        0.087
      );
    }
    return displacement;
  }

  function buffers() {
    // The nearest banks of the same pigment bow into the moving sink.
    // Mark these skins once per instance. A weighted centre avoids a
    // discontinuity when two neighbouring contours share a cloud.
    if (pulls.length)
      for (let i = 0; i < ordinary; i++) {
        const b = clouds[i].buf;
        if (b[15] === 1) continue;
        const radius = 3.6 + 0.45 * b[3];
        let x = 0,
          y = 0,
          z = 0,
          sum = 0;
        for (const [sx, sy, sz, black, drain] of pulls) {
          if (black !== b[8]) continue;
          const d = (b[0] - sx) ** 2 + (b[1] - sy) ** 2 + (b[2] - sz) ** 2;
          const weight = drain * ease(radius * radius, 0.58 * radius * radius, d);
          x += sx * weight;
          y += sy * weight;
          z += sz * weight;
          sum += weight;
        }
        if (sum > 0.001) {
          b[12] = x / sum;
          b[13] = y / sum;
          b[14] = z / sum;
          b[15] = 2 + min(sum, 1);
        }
      }
    clouds.sort((a, b) => b.d - a.d);
    const buf = new Float32Array(16 * clouds.length);
    const depths = new Float32Array(clouds.length);
    clouds.forEach((v, i) => {
      buf.set(v.buf, 16 * i);
      depths[i] = v.d;
    });
    return { wash: buf, depths, jets, history };
  }
  return { prepare, supply, buffers, grains };
}
