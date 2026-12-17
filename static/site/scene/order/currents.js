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
    banks.push([
      x,
      y,
      z,
      2.73 + random01() * 5.5,
      (below ? Math.PI : 0) + 0.76 * sin(k),
      k,
      sin(z * 0.53 + 3 * side + 0.62 * y) > 0.12,
      i % 4,
    ]);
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
      d > 24 ||
      Math.abs(dot(v, cam.right)) > d / lens[0] + span * 0.8 ||
      Math.abs(dot(v, cam.up)) > d / lens[1] + span * 0.8
    )
      return;
    const near = ease(0.07, 0.33, d / span);
    clouds.push({
      d,
      buf: [x, y, z, span, angle, aspect, sin(k), k, +black, opacity * near, brush, soft, 0, 0, 0, 0],
    });
  }

  function plunge(t, w, h) {
    const uw = waterline(t);
    for (const [sx, arrival, bank, z, dark] of leads) {
      const age = t - arrival;
      if (age <= 0 || t > 4.5) continue;
      const depth = cam.eye[2] - z;
      if (depth <= 0.06) continue;
      const scale = (2 * depth) / lens[1];
      const headX = cam.eye[0] + ((sx - 0.5) * scale * w) / h;
      const headY = cam.eye[1] + (0.5 - uw) * scale;
      const footX = mix(headX, bank, ease(0, 1.84, age));
      const travel = clamp(age * 0.86) * scale;
      const footY = mix(headY - travel, 1.56 - 0.34 * age, ease(1.81, 2.74, t));
      const r = (dark ? 0.014 : 0.011) * min(1, w / h) * scale * (1 + 1.3 * age);
      const width = max(2.15 * r, 0.035 + 1.16 * age);
      const seed = bank * 1.37;
      if (sx === leads[0][0]) cap = [footX, footY, z];
      const tailY = headY;
      for (let j = 0; j < 6; j++) {
        jets.push(headX, tailY + 0.044, z, 1, age, r, width, 0, +dark, 0, 0, seed, footX, footY, z, j);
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
    const sea = ease(1.8, 2.82, t) * (1 - ease(12.3, 16.1, t));
    if (sea > 0)
      for (const [x, y, z, b, a, k, black, j] of banks) {
        const time = t * 0.34 + k;
        const clear = 1 - 0.98 * ease(10, 8, z) * ease(3, 5.1, z) * ease(-5.4, -2.6, x);
        cloud(
          x + 0.56 * sin(time),
          y + 0.56 * cos(time) + 0.34 * sin(z + 0.18 * t),
          z + 0.44 * sin(time * 0.83),
          b,
          black,
          sea * clear * 0.84,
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
          sea * clear * 0.71,
          a + 0.46 * sin(time),
          0.85,
          k + 1,
          (j + 1) % 4,
          0.31
        );
      }

    // Deep shadow beneath the horse's mane.
    cloud(-2.9, 1.4, 3.45, 5.7, true, sea * 0.75, -0.42 + 0.15 * sin(0.6 * t), 1.3, 2.7, 2, 0.57);

    const d = t - IMPACT;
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
    const alpha = ease(o.start - 2.3, o.start - 0.42, t) * feed;
    const pull = ease(0, 0.52, g);
    const src = [side * (0.058 + 1.02 * feed), o.tile ? 0.28 * feed : 0.87 + 0.025 * feed, -0.46 * feed];
    // Let the last roll of mist travel down the supply line. Using the
    // pose's own axes keeps the knot coupled to the turning piece.
    const [cx, cy, cz] = localPoint(src, p);
    // The underside of the first cap stretches into the e5 pool. The
    // ribbon is advected along a curve from that very cap to the rotating
    // source point. Its rear disappears behind us as we overtake the fold.
    if (o.star && o.tile && t < 4.15) {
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
      alpha * 1.26,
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
          src[1] * (1 - u) + u * (o.tile ? 0 : g) + r * cos(a),
          src[2] * (1 - u) + r * sin(a * 0.71),
        ],
        p
      );
      const b = p.size * (0.22 + 1.89 * (1 - v * 0.65) * feed);
      cloud(x, y, z, b, o.black, alpha * 0.92, side * (0.71 + 1.8 * u) + 0.36 * sin(a), 0.72, seed + j, j % 4, 0.087);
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
