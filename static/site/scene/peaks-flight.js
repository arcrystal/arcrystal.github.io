// Racing → Outdoors. The worker sets out one continuous shot against the same elevations the
// shader sees. Positions are in km, east / up / north. Camera distance is measured in scroll
// space, so pausing or reversing never leaves the eye, bank or lens behind.
import { HOLD, folioRaw } from '../lerp.js';
import { TERRAIN, sample } from './terrain-plan.js';
import { PAINT, paintWindow } from './paint-plan.js';

export const DIVE = 0.16, FLY = 0.42, RISE = 0.76, EXAG = 1.25;
const PLAN = 0.94, HZ = 500, STEPS = Math.round((PLAN - DIVE) * HZ);
const RAD = Math.PI / 180, CENTRE = TERRAIN.size / 2;
const mix = (a, b, t) => a + (b - a) * t;
const clamp = t => Math.min(1, Math.max(0, t));
function ease(a, b, x) {
  const t = clamp((x - a) / (b - a));
  return t * t * t * (10 + t * (6 * t - 15));
}
// Integrate a smooth acceleration and braking ramp around a constant-speed middle.
function cruise(t) {
  const r = 0.27, u = clamp(t), v = Math.min(u, 1 - u), x = v / r;
  const d = (v < r ? r * x ** 3 * (1 - x / 2) : v - r / 2) / (1 - r);
  return u < 0.5 ? d : 1 - d;
}

// A single sweep up Franconia Notch, around Lafayette's shoulder, over Garfield and
// North Twin, then across the Zealand valley looking along the Presidential Range.
// Reparameterise the Bézier by arc length. Continue on its tangents during the two climbs.
function route() {
  const n = 256, points = [], lengths = [0];
  for (let k = 0; k <= n; k++) {
    const t = k / n, s = 1 - t;
    const bez = (a, b, c, d) => s ** 3 * a + 3 * s * t * (s * b + t * c) + t ** 3 * d;
    const x = bez(19.8, 20.5, 26.0, 39.95), z = bez(23.7, 31.1, 35.0, 38.4);
    if (k) lengths.push(lengths[k - 1] + Math.hypot(x - points[k - 1][0], z - points[k - 1][1]));
    points.push([x, z]);
  }
  return u => {
    const d = u * lengths[n];
    let i = 0;
    while (i < n - 1 && lengths[i + 1] < d) i++;
    const f = (d - lengths[i]) / (lengths[i + 1] - lengths[i]);
    return points[i].map((v, k) => mix(v, points[i + 1][k], f));
  };
}

// Local axes are right, up, forward. Yaw east from north, pitch down and roll about the
// lens in that order. A quaternion keeps a defined right vector even straight overhead.
function orientation(yaw, pitch, bank) {
  const [y, p, b] = [yaw, pitch, bank].map(angle => angle * RAD / 2);
  const cy = Math.cos(y), sy = Math.sin(y), cp = Math.cos(p), sp = Math.sin(p);
  const cb = Math.cos(b), sb = Math.sin(b);
  return [cy * sp * cb + sy * cp * sb, sy * cp * cb - cy * sp * sb,
    cy * cp * sb - sy * sp * cb, cy * cp * cb + sy * sp * sb];
}

function planFlight(field, W, H, phone) {
  const pin = phone ? HOLD.pinTouch : HOLD.pin;
  const start = folioRaw(FLY, pin), span = folioRaw(RISE, pin) - start;
  const progress = P => (folioRaw(P, pin) - start) / span;
  const dive = progress(DIVE), plan = progress(PLAN), at = route();
  const top = 2 * paintWindow(W, H).hy * PAINT.focal;
  const lens = mix(0.92, 1.29, ease(0.48, 1.35, W / H));
  const frames = [], lift = [];
  for (let i = 0; i <= STEPS; i++) {
    const u = progress(DIVE + i / HZ);
    const enter = clamp(1 - u / dive), leave = clamp((u - 1) / (plan - 1));
    const track = ease(0, 0.82, enter) * (1 - ease(0.15, 1, leave));
    const [x, z] = at(u).map(v => mix(CENTRE, v, track));
    // Ease logarithmic apparent scale, and carry forward speed across both joins.
    const low = 1.28 + 0.95 * ease(-0.04, 0.36, u) + 0.07 * ease(0.43, 0.64, u)
      - 0.85 * ease(0.65, 0.98, u);
    const plunge = cruise(enter) * (1 - cruise(leave));
    const y = top * (low / top) ** plunge;
    // The gaze leads the turn. The snowy shoulder passes on the right, then the
    // intervening ridges peel away from Washington, just left of centre in summer.
    // Start tipping while the paint still has a wet sheen. Use more of
    // both climbs for the turn so the shorter shot never whips over.
    const view = cruise((enter - 0.114) / 0.886) * (1 - cruise(leave / 0.918));
    const yaw = 31 + 29 * ease(-0.12, 0.39, u) + (13 - (1.29 - lens) * 4) * ease(0.32, 0.68, u);
    const pitch = 3.8 + 4 * ease(0.02, 0.38, u) - 3.2 * ease(0.66, 0.98, u) + (1.29 - lens) * 6;
    const bank = -4 * ease(-0.17, 0.17, u) * (1 - ease(0.17, 0.65, u));
    const q = orientation(yaw * view, mix(90, pitch, view), bank * view);
    frames.push({ eye: [x, y, z, mix(PAINT.focal, lens, plunge)], q });
    // Reserve room for water and relief between samples, also at the sides of
    // the flight line. Anticipate a rise before it reaches the lens.
    let surface = 0;
    for (const dx of [-0.18, 0, 0.18]) for (const dz of [-0.18, 0, 0.18]) {
      surface = Math.max(surface, sample(field, x + dx, z + dz), sample(field, x + dx, z + dz, 1));
    }
    lift.push(Math.max(0, surface * EXAG + 0.43 - y));
  }
  // Dilate then smooth with the same radius. Every tap influencing an eye includes
  // its required lift. This keeps clearance without a per-frame terrain clamp.
  const r = 10;
  const envelope = lift.map((_, i) => Math.max(...lift.slice(Math.max(i - r, 0), i + r + 1)));
  for (let i = 0; i <= STEPS; i++) {
    let sum = 0;
    for (let j = -r; j <= r; j++) sum += (envelope[i + j] || 0) * (r + 1 - Math.abs(j));
    frames[i].eye[1] += sum / (r + 1) ** 2;
  }
  return frames;
}

// Two planes of RGBA32F at the tail of uReach. One texel for eye + lens, one for
// the orientation. Pad both ends so the cubic filter needs no boundary branches.
const ROWS = Math.ceil((STEPS + 4) / PAINT.grid);
export function appendFlight(paint, field, W, H, phone) {
  const { w } = paint, h = paint.h + 2 * ROWS, data = new Float32Array(w * h * 4);
  data.set(paint.data);
  const keys = planFlight(field, W, H, phone);
  for (let i = 0; i < STEPS + 4; i++) {
    const { eye, q } = keys[i <= 2 ? 0 : i >= STEPS ? STEPS : i - 1];
    data.set(eye, (w * paint.h + i) * 4);
    data.set(q, (w * (paint.h + ROWS) + i) * 4);
  }
  return { ...paint, h, data };
}

// CPU mirror of pkCamera, including the packed float precision and cubic filtering.
export function sampleFlight({ data, w, h }, P) {
  const t = Math.min(STEPS, Math.max(0, (P - DIVE) * HZ)), i = Math.floor(t);
  const a = t - i, b = 1 - a;
  const k = [b ** 3, 4 + (3 * a - 6) * a * a, 4 + (3 * b - 6) * b * b, a ** 3];
  const read = row => [0, 1, 2, 3].map(c =>
    k.reduce((v, weight, j) => v + weight * data[(w * row + i + j) * 4 + c], 0) / 6);
  const eye = read(h - 2 * ROWS), q = read(h - ROWS), norm = Math.hypot(...q);
  const [x, y, z, s] = q.map(v => v / norm);
  const rt = [1 - 2 * (y * y + z * z), 2 * (x * y + s * z), 2 * (x * z - s * y)];
  const up = [2 * (x * y - s * z), 1 - 2 * (x * x + z * z), 2 * (y * z + s * x)];
  const fw = [2 * (x * z + s * y), 2 * (y * z - s * x), 1 - 2 * (x * x + y * y)];
  return { ro: eye.slice(0, 3), fw, rt, up, focal: eye[3], bank: Math.atan2(rt[1], up[1]) / RAD };
}

export const FLIGHT_GLSL = /* glsl */ `
vec4 pkFrame(int row, int i) {
  return texelFetch(uReach, ivec2(i % ${PAINT.grid}, row + i / ${PAINT.grid}), 0);
}
vec4 pkFilter(int row, int i, vec4 w) {
  return pkFrame(row, i) * w.x + pkFrame(row, i + 1) * w.y
       + pkFrame(row, i + 2) * w.z + pkFrame(row, i + 3) * w.w;
}
void pkCamera(float P, out vec3 ro, out vec3 fw, out vec3 rt, out vec3 up, out float focal) {
  // At rest match the live glass exactly.
  if (P <= ${DIVE} || P >= ${PLAN}) {
    focal = ${PAINT.focal};
    ro = vec3(.5 * PK_SIZE, fgSpan() * focal, .5 * PK_SIZE);
    fw = vec3(0.0, -1.0, 0.0);
    rt = vec3(1.0, 0.0, 0.0);
    up = vec3(0.0, 0.0, 1.0);
    return;
  }
  float t = clamp((P - ${DIVE}) * ${HZ}.0, 0.0, ${STEPS}.0);
  int i = int(floor(t)), row = textureSize(uReach, 0).y - ${2 * ROWS};
  float a = fract(t), b = 1.0 - a;
  vec4 w = vec4(b*b*b, 4.0 + (3.0*a - 6.0)*a*a, 4.0 + (3.0*b - 6.0)*b*b, a*a*a) / 6.0;
  vec4 eye = pkFilter(row, i, w), q = normalize(pkFilter(row + ${ROWS}, i, w));
  ro = eye.xyz;
  focal = eye.w;
  // Small resizes can reuse a cached paint plan. Carry the live framing into both
  // overhead views without moving the low flight or its clearance above the ground.
  if (ro.y > 4.0) {
    float ratio = fgSpan() * ${PAINT.focal} / pkFrame(row, 0).y;
    ro.y *= mix(1.0, ratio, smoothstep(4.0, 17.0, ro.y));
  }
  rt = vec3(1.0, 0.0, 0.0) + 2.0 * cross(q.xyz, cross(q.xyz, vec3(1.0, 0.0, 0.0)) + vec3(q.w, 0.0, 0.0));
  fw = vec3(0.0, 0.0, 1.0) + 2.0 * cross(q.xyz, cross(q.xyz, vec3(0.0, 0.0, 1.0)) + vec3(0.0, 0.0, q.w));
  up = cross(fw, rt);
}
`;
