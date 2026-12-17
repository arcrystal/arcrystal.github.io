import { clamp, ease, random, mix, leads, IMPACT } from './passage.js';
import { TALL } from '../staunton.js';
import { waterline } from './prints.js';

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

export function currents() {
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
  // Sparse shoals settled around the perimeter of the landing site.
  // Their centres sit below the pieces. The oncoming pressure wave
  // displaces them outward before the first sand is lofted.
  const shoals = [];
  for (let i = 0; i < 42; i++) {
    const a = i * 2.4, k = 6.28 * random01();
    const radius = 8.5 + 1.56 * sin(4 * a) + 3.3 * random01();
    shoals.push([cos(a), sin(a), radius, k, 6.7 + 6.2 * random01(), sin(a) > .27 + .44 * cos(5 * a), i % 4]);
  }

  const clouds = [];
  let jets = [],
    lens,
    cam,
    cap;
  function cloud(x, y, z, span, black, opacity, angle, aspect, k, brush, soft = 0) {
    if (opacity < 0.004 || span < 0.001) return;
    const v = [x - cam.eye[0], y - cam.eye[1], z - cam.eye[2]];
    const d = dot(v, cam.fwd);
    if (
      d < 0.16 ||
      d > 39 ||
      Math.abs(dot(v, cam.right)) > d / lens[0] + span * 0.8 ||
      Math.abs(dot(v, cam.up)) > d / lens[1] + span * 0.8
    )
      return;
    const near = ease(0.07, 0.33, d / span) * (1 - ease(30, 39, d));
    if (near * opacity < .004) return;
    clouds.push({
      d,
      buf: [x, y, z, span, angle, aspect, sin(k), k, +black, opacity * near, brush, soft, 0, 0, 0, 0],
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
    const uw = waterline(t);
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
        const run = .88 * age * age / (.208 + age);
        const lean = Math.sign(.5 - sx) * .034 * ease(0, .81, age);
        [headX, headY] = atDepth(sx, -.032, depth);
        const [x, y] = atDepth(sx + lean, -.032 + run, depth);
        const pull = ease(.45, 1.39, age);
        footX = mix(x, bank, pull);
        footY = mix(y, 1.56 - .34 * age, pull);
      } else {
        // The two streams from the photographs stay on their reflections.
        headX = cam.eye[0] + ((sx - .5) * scale * w) / h;
        headY = cam.eye[1] + (.5 - uw) * scale;
        footX = mix(headX, bank, ease(0, 1.84, age));
        footY = mix(headY - min(1, age * .86) * scale, 1.56 - .34 * age, ease(1.81, 2.74, t));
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
      const r = (dark ? 0.014 : 0.011) * (edge ? 1.18 : 1) * min(1, w / h) * scale * (1 + 1.3 * age);
      const spread = (edge ? age * ease(.22, .85, age) : age) / (1 + .79 * max(0, age - 1.25));
      const width = edge ? 1.53 * spread : max(2.15 * r, 0.035 + 1.16 * spread);
      const seed = bank * 1.37;
      if (!i) cap = [footX, footY, z];
      for (let j = 0; j < 6; j++) {
        jets.push(headX, headY + (edge ? 0 : .044), z, 1, age, r, width, 0, +dark, 3, 0, seed, footX, footY, z, j);
      }
      cloud(footX, footY, z, width * 1.79, dark, 1.27, 0.13 * sin(age + seed), 0.84, seed, 0, 0.02);
      for (let j = 0; j < 12; j++) {
        const a = j * 2.4 + seed + 0.48 * age;
        const spread = 0.24 + 0.15 * sin(2 * j + age);
        const x = footX + width * spread * sin(a),
          y = footY + width * (0.09 * cos(j * 7.1 + age) + 0.025);
        const size = width * (0.56 + 0.43 * sin(j * 1.67) ** 2);
        cloud(x, y, z + spread * width * cos(a) + 0.064, size, dark, 0.93, 0.66 * sin(a), 0.82, a, j % 4, 0.13);
      }
    }
  }

  function prepare(t, camera, w, h) {
    cam = camera;
    lens = camera.window;
    jets = [];
    cap = null;
    clouds.length = 0;
    plunge(t, w, h);
    const rise = ease(1.74, 2.81, t) * (.63 + .26 * ease(4.5, 7.4, t));
    const sea = rise * (1 - ease(IMPACT - 3.84, IMPACT + .14, t));
    if (sea > 0)
      for (const [x, y, z, b, a, k, black, j] of banks) {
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
        cloud(
          x + 0.48 * cos(time),
          y + 0.29 * b * cos(a),
          z - 0.36,
          0.71 * b,
          black,
          density * .64,
          a + 0.46 * sin(time),
          0.85,
          k + 1,
          (j + 1) % 4,
          0.31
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
    cloud(2.85, -1.31, 3.24, 3.4, false, sea * .69, 1.73 - .17 * t, 1.2, 3.32, 0, .24);
    cloud(3.86, -.68, 3.91, 4.52, true, sea * .84, .17 * t, .89, 3.27, 1, .17);
    // Backlight on the outside of the climb and deep shade beyond the king.
    cloud(9.85, 3.82, 3.23, 8.9, false, sea * .95, 2.1 + .12 * t, 1.2, 2.8, 2, .19);
    cloud(8.9, 2.76, 1.9, 5.6, false, sea * .95, .39 - .13 * t, 1.35, 1.7, 1, .38);
    cloud(2.69, 4.06, 3.89, 4.9, true, sea * .93 * (1 - ease(6.8, 8.5, t)), -.39 + .23 * t, .94, 3.1, 0, .19);
    cloud(-.23, 1.63, -2.76, 5.75, true, sea * .73, .11 + .18 * t, 1.36, 5.3, 3, .23);
    cloud(-4.26, 1.23, -3.29, 6.9, false, sea * .8, .67 - .17 * t, 1.28, 1.8, 1, .21);

    const d = t - IMPACT;
    const low = ease(9, 12.65, t) * (1 - ease(-.47, .68, d));
    if (low > 0) {
      const surge = ease(-.75, .7, d);
      // A deeper carbon pocket beyond the last rank stays in the narrow
      // portrait view as the lateral banks pass out of sight.
      const back = low * (1 - .46 * surge);
      cloud(-3.2 - surge, -3.7, -8.4 - 2 * surge, 9.4, true, back * .38, .47 + d * .19, .91, 3.81, 2, .41);
      cloud(2.3 + surge, -5.6, -12.4 - 2 * surge, 10.8, true, back * .31, -.71 - d * .12, 1.22, 4.75, 1, .34);
      for (const [x, z, r, k, b, black, j] of shoals) {
        const radius = r + (2.1 + sin(k)) * surge + .53 * cos(k + .43 * t);
        const angle = k + .18 * t;
        const h = -2.6 + .65 * sin(angle);
        const size = b * (1 + .11 * cos(angle));
        const a = low * (black ? .285 : .46) * (1 - .32 * ease(-1.63, -.24, d));
        cloud(x * radius, h, z * radius, size, black, a, angle, .88, k, j, .34);
        cloud(x * radius + .15 * b, h - 1, z * radius + 1.4, .67 * size, black, a * .9,
          angle + .83, 1.17, k + 1, (j + 1) % 4, .47);
      }
    }

    if (d >= 0 && d < 1.8) {
      for (let i = 0; i < 116; i++) {
        const a = i * 2.4,
          dx = cos(a),
          dz = sin(a);
        const r = 4.27 / max(Math.abs(dx), Math.abs(dz)) + (3.2 + 0.81 * sin(8 * a)) * (1 - Math.exp(-2.4 * d));
        const y = (-0.29 + 1.52 * sin(d * 2.28)) * (0.7 + 0.29 * cos(a * 7));
        cloud(
          r * dx,
          y,
          r * dz,
          (0.19 + 6.75 * d) * (0.84 + 0.24 * sin(i)),
          false,
          0.54 * (1 - ease(0.1, 1.63, d)),
          a + 1.57,
          0.86,
          i * 0.41,
          i % 4,
          0.38
        );
      }
    }
  }

  function supply(o, p, t, threads) {
    const g = p.g;
    if (g >= 1 || t < o.start - 2.3) return;
    const seed = o.seed,
      side = o.hand;
    const feed = 1 - ease(0.5, 0.975, g);
    const alpha = ease(1.54, 2.64, t) * ease(o.start - 2.3, o.start - 0.42, t) * feed;
    const density = o.star ? 1 : .70;
    const pull = ease(0, 0.52, g);
    const height = o.tile ? 0 : TALL[o.kind];
    const src = [side * (0.058 + 1.02 * feed), .28 * feed + height * (.98 - .32 * feed), -.46 * feed];
    if (o.star && o.kind === 'N') {
      src[1] += .29 * feed;
      src[2] -= .57 * feed;
    }
    // Let the last roll of mist travel down the supply line. Using the
    // pose's own axes keeps the knot coupled to the turning piece.
    const [cx, cy, cz] = localPoint(src, p);
    // The underside of the first cap stretches into the e5 pool. The
    // ribbon is advected along a curve from that very cap to the rotating
    // source point. Its rear disappears behind us as we overtake the fold.
    if (o.star && o.tile && t > 1.58 && t < 4.15) {
      const [x0, y0, z0] = cap || [-1.28, 0.74, 13.1];
      const tip = ease(1.58, 2.95, t);
      for (let i = 0; i <= 28; i++) {
        const u = i / 28,
          wave = sin(u * Math.PI),
          a = 7 * u + t * 2;
        const x = mix(x0, cx, u) - wave * (0.86 + 0.21 * cos(a));
        const y = mix(y0, cy, u) - wave * (0.82 - 0.19 * sin(a));
        const z = mix(z0, cz, u);
        const r = 0.92 - 0.5 * u + 0.21 * sin(a);
        const opacity = (1 - ease(tip - 0.13, tip + 0.02, u)) * (1 - ease(3.11, 4.15, t));
        cloud(x, y, z, r, true, opacity * 0.61, -1.19 + 0.4 * sin(a), 0.88, a, i % 4, 0.15);
      }
    }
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
      cloud(x, y, z, b, o.black, alpha * density * .92, side * (0.71 + 1.8 * u) + 0.36 * sin(a), 0.72, seed + j, j % 4, 0.087);
    }
    if (g > 0 && g < 1)
      for (const k of [0, 1.77, 3.1]) {
        threads.push(...p.pos, p.size, ...p.rot, g, +o.black, +o.tile, TALL[o.kind] || 1, seed, ...src, k);
      }
  }

  function buffers() {
    clouds.sort((a, b) => b.d - a.d);
    const buf = new Float32Array(16 * clouds.length);
    clouds.forEach((v, i) => buf.set(v.buf, 16 * i));
    return { wash: buf, jets };
  }
  return { prepare, supply, buffers };
}
