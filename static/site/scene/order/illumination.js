// A column is parallel to the incident light, not to the camera.
// The first channel stores the broad openings overhead. The other
// three store the occlusion of that column at successive depths.
// The field is intentionally much coarser than a fold. It represents
// the shadow of a cloud, softened by the angular extent of the sky.
import { bankPosition, inventory, transferred } from './pigment.js';
import { ease } from './passage.js';

export const LIGHT_GRID = 112;
const pitch = LIGHT_GRID / 36;
const center = LIGHT_GRID / 2;
const { max, min, exp, sin, cos } = Math;

function aperture(x, z) {
  const slit = (a, b, du, dv, angle) => {
    const u = cos(angle) * (x - a) + sin(angle) * (z - b);
    const v = cos(angle) * (z - b) - sin(angle) * (x - a);
    return exp(-((u * u) / (du * du) + (v * v) / (dv * dv)));
  };
  const r = x + 0.39 * sin(0.91 * z - 0.21 * x);
  const light =
    0.035 +
    0.057 * cos(0.976 * r + 0.553 * z) +
    0.059 * sin(0.77 * z - 0.54 * x) +
    0.688 * slit(3.65, 16.57, 0.83, 1.055, 1.76) +
    1.34 * slit(-1.93, 15.27, 3.48, 2.51, -0.88) +
    1.14 * slit(12.27, 11.79, 2.72, 6.38, .24) +
    1.01 * slit(10.24, 3.86, 3.18, 1.31, -3.58) +
    0.97 * slit(4.35, 10.47, 0.68, 2.29, 0.72) +
    0.48 * slit(5.37, 9.74, 0.44, 2.22, 0.67) +
    0.41 * slit(-1.02, 6.4, 2.11, 0.58, -0.86) +
    0.46 * slit(4.81, 11.96, 1.22, .45, .31) +
    1.2 * slit(1.52, 6.86, 1.94, 1.21, -.92) +
    .67 * slit(-2.37, 8.08, 1.43, .68, 1.19) +
    1.09 * slit(-2.09, 4.15, 3.74, 1.14, .13) +
    1.32 * slit(-6.07, -1.8, 1.3, 6.3, 0.33) +
    0.67 * slit(-0.45, 0.82, 1.84, 0.94, 0.74) +
    1.34 * slit(-2.96, -8.47, 2.17, 6.22, 0.86);
  return min(1, max(0, light));
}

export function apertureMap() {
  const data = new Uint8Array(LIGHT_GRID * LIGHT_GRID * 4);
  for (let j = 0; j < LIGHT_GRID; j++)
    for (let i = 0; i < LIGHT_GRID; i++)
      data[(j * LIGHT_GRID + i) * 4] = 255 * aperture((i - center + 0.5) / pitch, (j - center + 0.5) / pitch);

  return data;
}

export function skylight(data = apertureMap()) {
  const shadow = new Float32Array(data.length);
  function spread(x, y, z, r, mass) {
    if (y < -4.7 || mass <= 0) return;
    const a = (x + 0.31 * y) * pitch + center - 0.5,
      b = (z + 0.02 * y) * pitch + center - 0.5;
    const w = pitch * r,
      k = 1 / (w * w);
    const l = max(0, Math.ceil(a - w)),
      h = min(LIGHT_GRID - 1, Math.floor(a + w));
    const south = min(LIGHT_GRID - 1, Math.floor(b + w));
    // Volume under the compact kernel is pi r^2 / 3.
    const q = (0.64 * mass) / (r * r);
    const feather = 0.55 + 0.41 * r;
    const low = q * ease(-2.6 - feather, -2.6 + feather, y);
    const mid = q * ease(0.8 - feather, 0.8 + feather, y);
    const high = q * ease(4.2 - feather, 4.2 + feather, y);
    for (let j = max(0, Math.ceil(b - w)); j <= south; j++) {
      const line = 1 - (j - b) * (j - b) * k;
      for (let i = l; i <= h; i++) {
        const f = line - (i - a) * (i - a) * k;
        if (f <= 0) continue;
        const index = 4 * (j * LIGHT_GRID + i);
        shadow[index + 1] += low * f * f;
        shadow[index + 2] += mid * f * f;
        shadow[index + 3] += high * f * f;
      }
    }
  }

  const position = [0, 0, 0];
  function illuminate(t, banks, receivers, states, caps) {
    shadow.fill(0);
    // Rebuild the broad penumbra from this instant's inventory. The
    // long departing train casts a softer shadow than the compact
    // supply at either end. No readback or dependence on frame order.
    for (const b of banks) {
      const free = b.cap < 0 ? b.free : inventory(b, t).unclaimed;
      const [x, y, z] = bankPosition(b, t, caps, position);
      let held = free;
      const absorb = b.black ? 1 : 0.68;
      for (const f of b.folds) {
        const { ink } = states[f.owner];
        if (ink >= f.arrive + f.sweep) continue;
        if (ink < f.depart && b.cap < 0) {
          held += f.mass;
          continue;
        }
        const { free, travelling } = transferred(f, t, ink);
        held += free;
        if (travelling <= 0) continue;
        const p = states[f.owner];
        const u = ease(f.depart, f.arrive + f.sweep, ink);
        const targetY = p.pos[1] + p.size * receivers[f.owner].height * 0.48;
        spread(
          x + u * (p.pos[0] - x),
          y + u * (targetY - y),
          z + u * (p.pos[2] - z),
          0.71 + (1 - u) * b.radius * 0.69 + 0.44 * p.size * u,
          travelling * absorb,
        );
      }
      const radius = 0.42 + 1.24 * b.radius;
      if (b.reach && held > 0) {
        // Spread the shadow along the roll, including the part around
        // the corner. Two quarter shares at ±sqrt(2/5) give the same
        // axial variance as the 6u(1-u) distribution on the sheet.
        const step = Math.sqrt(2 / 5) * b.reach;
        const along = step * cos(b.tilt);
        const dx = along * cos(b.bearing), dy = step * sin(b.tilt), dz = along * sin(b.bearing);
        spread(x - dx, y - dy, z - dz, radius, held * absorb * 0.25);
        spread(x + dx, y + dy, z + dz, radius, held * absorb * 0.25);
        held *= 0.5;
      }
      spread(x, y, z, radius, held * absorb);
    }
    for (const r of receivers) {
      const p = states[r.o.index];
      if (p.ink <= r.start) continue;
      let caught = 0;
      for (const f of r.folds) caught += f.mass * ease(f.arrive, f.arrive + f.sweep, p.ink);
      spread(
        p.pos[0],
        p.pos[1] + 0.46 * r.height * p.size,
        p.pos[2],
        0.58 + 0.61 * p.size,
        caught * (r.o.black ? 0.94 : 0.57),
      );
    }
    for (let j = 0; j < data.length; j += 4)
      for (let i = j + 1; i < j + 4; i++) data[i] = Math.round(255 / (1 + shadow[i]));
    return data;
  }
  return { data, illuminate };
}
