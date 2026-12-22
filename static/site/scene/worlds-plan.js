// Science → Racing: the solar system the galaxies fall into, and its end. Worker-only, prepared once.
// Units, as accretion-plan.js: r_s = G M = 1, in the plane of the disc to come (y not foreshortened); the
// angle falls as a world goes round, as the disc's does. Every world's path is a function of P alone; from
// its orbit on it is the same on every screen, so the debris and the disc they make are too.
import { TRACK, trackFrame } from './track-plan.js';
import { ACCRETION, omega, potential, circularL, bakeClock } from './accretion-plan.js';
import { WORLDS, BAKE, DISC, SN, NOVAE } from './dew-config.js';

const TAU = 2 * Math.PI, { cos, sin, hypot, atan2, sqrt, exp, log, min, max, abs } = Math;
const clamp = (x, a = 0, b = 1) => max(a, min(b, x));
const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const smoother = x => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10); };
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// The cast. Each collision: where (its angle, degrees, and its radius), when the two touch, how long they
// crush before they let go; then who runs into whom. The one behind rides the inner, faster orbit (a) and
// catches the other up. u, hit: a world's radius on its orbit, and once the camera has closed in; off: how
// far behind (+) or ahead (−) of the meeting place it runs while they are still apart (degrees); teal, band,
// axis, pale, ring: how its glass looks (glsl/worlds.js). drop identifies a reflective body, independent
// of the positions of the drops on Science. moons: [the drop, whose moon, its radius].
const CAST = {
  wide: {
    camera: 54, sun: 0.96, belt: [6.35, 7.0],
    hits: [
      { at: 130, r: 5.3, P: 0.540, hold: 0.020,
        behind: { a: 4.7, u: 0.36, hit: 0.52, off: 58, teal: 0.94, band: 0.35, axis: 0.35 },
        ahead: { a: 5.95, u: 0.46, hit: 0.65, off: -9, teal: 0.05, band: 0.7, axis: -0.4 } },
      { at: 45, r: 8.8, P: 0.564, hold: 0.018,
        behind: { drop: 0, a: 7.5, u: 1.18, hit: 2.0, off: 50 },
        ahead: { a: 8.95, u: 0.88, hit: 1.5, off: -10, teal: 0.12, band: 0.9, axis: -0.25, pale: 1, ring: 1 } },
      { at: -58, r: 10.4, P: 0.584, hold: 0.018,
        behind: { a: 10.0, u: 0.70, hit: 1.02, off: 54, teal: 0.88, band: 0.8, axis: 0.45 },
        ahead: { a: 10.95, u: 0.60, hit: 0.86, off: -9, teal: 0.03, band: 0.25, axis: 0.6 } },
      { at: -133, r: 11.7, P: 0.601, hold: 0.018,
        behind: { a: 11.75, u: 0.46, hit: 0.68, off: 46, teal: 0.2, band: 0.6, axis: 0.2, pale: 1 },
        ahead: { drop: 1, a: 12.6, u: 0.66, hit: 0.92, off: -11 } },
    ],
    moons: [[5, [0, 'ahead'], 0.17], [2, [1, 'behind'], 0.27], [3, [2, 'ahead'], 0.2], [4, [3, 'behind'], 0.24]],
  },
  tall: {
    camera: 36, sun: 1.25, belt: [7.1, 7.7],
    hits: [
      { at: 135, r: 5.7, P: 0.545, hold: 0.018,
        behind: { drop: 2, a: 5.0, u: 0.66, hit: 0.95, off: 58 },
        ahead: { a: 6.4, u: 0.8, hit: 1.2, off: -10, teal: 0.05, band: 0.7, axis: -0.4 } },
      { at: 31, r: 9.2, P: 0.572, hold: 0.018,
        behind: { drop: 0, a: 8.2, u: 1.6, hit: 2.6, off: 54 },
        ahead: { a: 9.8, u: 1.17, hit: 1.95, off: -9, teal: 0.12, band: 0.9, axis: -0.25, pale: 1, ring: 1 } },
      { at: -73, r: 11.6, P: 0.598, hold: 0.018,
        behind: { a: 11.4, u: 0.95, hit: 1.4, off: 48, teal: 0.92, band: 0.6, axis: 0.4 },
        ahead: { drop: 1, a: 12.6, u: 0.85, hit: 1.2, off: -11 } },
    ],
    moons: [[5, [0, 'ahead'], 0.3], [3, [2, 'behind'], 0.36], [4, [1, 'behind'], 0.36]],
  },
};
const PULL = 0.062;    // how long before a collision the two leave their orbits for each other
const DEEP = 0.11;     // how much of the way between their centres is crushed out once they touch
const RIPPLE = 0.006;  // the last of a world lets go this long after the contact point has

// ---- the plane, and where it is on screen -------------------------------------------------------------
export const viewAt = (camera, P) => { const k = cos(ACCRETION.inclination); return cos(camera * Math.PI / 180) + (k - cos(camera * Math.PI / 180)) * smooth((P - WORLDS.tip[0]) / (WORLDS.tip[1] - WORLDS.tip[0])); };
function planeOf(W, H, card, camera) {
  const f = trackFrame(W, H, card, 0), [cx, cy] = f, scale = f[2] / 24, c = cos(TRACK.tilt), s = sin(TRACK.tilt);
  return { center: [cx, cy], scale,
    toPlane(q, P) { const k = viewAt(camera, P), dx = (q[0] - cx) / scale, dy = (q[1] - cy) / scale; return [c * dx + s * dy, (-s * dx + c * dy) / k]; },
    toScreen(p, P) { const x = p[0] * scale, y = p[1] * viewAt(camera, P) * scale; return [cx + c * x - s * y, cy + s * x + c * y]; } };
}

// ---- the paths ----------------------------------------------------------------------------------------
// A value known on a fine grid of P, with its slope: read back as a cubic.
const STEP = 0.0005;
function table(from, to, slope, at, value) {
  const n = Math.ceil((to - from) / STEP), v = new Float64Array(n + 1), d = new Float64Array(n + 1);
  for (let i = 0; i <= n; i++) d[i] = slope(from + i * STEP);
  for (let i = 0; i < n; i++) v[i + 1] = v[i] + STEP / 6 * (d[i] + 4 * slope(from + (i + 0.5) * STEP) + d[i + 1]);
  const read = P => { const z = clamp((P - from) / STEP, 0, n), i = min(n - 1, Math.floor(z)), u = z - i, w = 1 - u; return (1 + 2 * u) * w * w * v[i] + u * w * w * STEP * d[i] + u * u * (3 - 2 * u) * v[i + 1] - u * u * w * STEP * d[i + 1]; };
  const k = value - read(at);
  return P => read(P) + k;
}
const rateAt = P => BAKE.rate * bakeClock.speed(P);
// A world on its way to its collision (polar: its radius, its angle, unwound).
function orbitOf(hit, me, other, behind) {
  const at = hit.at * Math.PI / 180, start = hit.P - PULL, end = hit.P + hit.hold + RIPPLE + 0.002, wh = omega(hit.r);
  // Before the pull each keeps its own rate; from there the two go round together, but for their closing.
  const base = table(WORLDS.from, end, P => -rateAt(P) * (wh + (omega(me.a) - wh) * (1 - smooth((P - start + 0.015) / 0.03))), hit.P, at);
  // They meet along the plane's long axis on screen, so the contact is on a limb in full view.
  const m = me.hit ** 3, mo = other.hit ** 3, side = (behind ? -1 : 1) * (sin(at) >= 0 ? 1 : -1), D = me.hit + other.hit;
  const x = hit.r * cos(at) + side * D * mo / (m + mo), y = hit.r * sin(at), cr = hypot(x, y), ca = Math.atan2(sin(atan2(y, x) - at), cos(atan2(y, x) - at));
  const off = me.off * Math.PI / 180;
  // Past contact they go on closing a little and stop: crushed.
  const reach = hypot(cr * cos(ca) - me.a * cos(off), cr * sin(ca) - me.a * sin(off)), give = DEEP * D * mo / (m + mo) / max(reach, 0.5), tc = give / (1.5 / PULL);
  const e = P => { const f = clamp((P - start) / PULL); return P <= hit.P ? (3 * f * f - f * f * f) / 2 : 1 + give * (1 - exp(-(P - hit.P) / tc)); };
  return P => { const k = e(P); return [me.a + (cr - me.a) * k, base(P) + off * (1 - k) + ca * k]; };
}
// From its place on the screen onto that path: it goes round from the start, from rest, at a growing share of
// its orbit's own rate; what that leaves to make up (never backward) is spread over the way there.
// (inward: over what share of the way it comes in to its orbit's own distance.)
function joinOrbit(p0, orbit, inward = 0.92) {
  const { from, settled } = WORLDS, r0 = hypot(...p0), f0 = atan2(p0[1], p0[0]), w = P => smoother((P - from) / (settled - from));
  const h = 1e-4, spin = table(from, settled, P => w(P) * (orbit(min(P + h, settled))[1] - orbit(max(P - h, from))[1]) / (min(P + h, settled) - max(P - h, from)), from, 0);
  let rest = orbit(settled)[1] - f0 - spin(settled);
  const turns = Math.floor((rest - 0.75) / TAU) + 1; rest -= turns * TAU;   // onward, or the least bit back
  const path = P => {
    const [r, f] = orbit(P), k = w(P), v = smoother((P - from) / (inward * (settled - from)));
    return P >= settled ? [r, f - turns * TAU] : [exp(log(r0) + (log(r) - log(r0)) * v), f0 + spin(P) + k * rest];
  };
  path.rest = rest;
  return path;
}

// A second condensation on an arm of the same supernova. Sample the
// two crests in the disc's own plane, then project through the same
// inclined sheet as dewDisc. Avoid a long swing to join a near orbit.
function branchOf(b, events, lights, plane, taken, W, H) {
  const { from } = WORLDS;
  const target = joinOrbit([1,0], b.orbit).rest;
  const radius = b.u * plane.scale;
  let best;
  for (const [parent, e] of events.entries()) {
    if (taken.filter(o => o.parent === parent).length >= 2) continue;
    const x = (from - lights[parent]) / (SN.cover - lights[parent]);
    const scale = e.Rmax * x * ((1 + SN.xst ** 1.8) / (SN.xst ** 1.8 + x ** 1.8)) ** (1/3);
    for (const side of [0, Math.PI]) for (const rho of [.32, .42, .52, .62, .72]) {
      const a = side - 8.5 * e.seed - e.spin * (DISC.wind * log(rho + .14) + DISC.turn*x - WORLDS.spin*(x-1));
      const u = rho*cos(a), v = rho*sin(a);
      const s = scale * DISC.eye / (DISC.eye - v * sqrt(1 - e.aspect ** 2));
      const q = [e.S[0] + s*(u*cos(e.angle)-v*e.aspect*sin(e.angle)),
                 e.S[1] + s*(u*sin(e.angle)+v*e.aspect*cos(e.angle))];
      const [dx,dy] = plane.toPlane(q, from);
      let rest = target - atan2(dy, dx);
      rest -= TAU * Math.ceil((rest-.75)/TAU);
      const clearance = min(q[0], W-q[0], q[1] - min(52, H*.1), H-q[1]);
      const separation = min(...taken.map(o => hypot(q[0]-o.q[0],q[1]-o.q[1]) / (radius + o.u*plane.scale)));
      const score = abs(rest)*(rest>0 ? 4 : 1) + 1.4*abs(log(max(.001,hypot(dx,dy))/b.a))
        + 15*max(0,1.15-clearance/radius) + 5*max(0,1.65-separation) + .6*abs(.54-rho);
      if (!best || score < best.score) best = { score, parent, q };
    }
  }
  return best;
}

// ---- who becomes what ---------------------------------------------------------------------------------
const perms = a => a.length < 2 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map(q => [x, ...q]));
export function makeWorlds(plan) {
  const { W, H, events } = plan, small = events.length < 7, cast = small ? CAST.tall : CAST.wide;
  const plane = planeOf(W, H, plan.cardRect, cast.camera), { center, toPlane } = plane;
  const near = events.map((e, i) => [hypot(e.S[0] - center[0], e.S[1] - center[1]), i]).sort((a, b) => a[0] - b[0]);
  const sunEvent = near[0][1], bodies = [];
  cast.hits.forEach((hit, pair) => { for (const role of ['behind', 'ahead']) {
    const me = hit[role], other = hit[role === 'behind' ? 'ahead' : 'behind'];
    bodies.push({ ...me, pair, role, hitR: me.hit, contact: hit.P, release: hit.P + hit.hold, orbit: orbitOf(hit, me, other, role === 'behind') });
  } });
  // Each galaxy to the orbit it can most nearly drift onto: of every way to share them out, the one with the
  // least to make up (and hardly any of it backward).
  const dust = bodies.filter(b => b.drop === undefined), discs = events.map((_, i) => i).filter(i => i !== sunEvent);
  const ways = dust.map(b => discs.map(i => { const p0 = toPlane(events[i].S, WORLDS.from), path = joinOrbit(p0, b.orbit); return { path, cost: path.rest ** 2 * (path.rest > 0 ? 12 : 1) + 1.2 * log(hypot(...p0) / b.a) ** 2 }; }));
  let best = null, least = Infinity;
  for (const order of perms(discs.map((_, k) => k))) { const c = order.reduce((a, k, j) => a + ways[j][k].cost, 0); if (c < least) { least = c; best = order; } }
  dust.forEach((b, j) => { b.event = discs[best[j]]; b.q = events[b.event].S; b.path = ways[j][best[j]].path; b.u0 = b.u; });
  const taken = [...dust, { q: events[sunEvent].S, u: cast.sun }];
  const lights = small ? NOVAE.tall : NOVAE.wide;
  for (const b of bodies.filter(b => b.drop !== undefined).sort((a,b) => a.drop-b.drop)) {
    const { parent, q } = branchOf(b, events, lights, plane, taken, W, H);
    const start = .237 + .011 * b.drop;
    Object.assign(b, { parent, q, u0: b.u, born: [start, start+.127], path: joinOrbit(toPlane(q, WORLDS.from), b.orbit) });
    taken.push(b);
  }
  // Moons split from their host's cloud. Stay with it as it falls,
  // instead of sweeping in from an unrelated point in the sky.
  for (const [drop, [pair, role], u] of cast.moons) {
    const host = bodies.find(b => b.pair === pair && b.role === role), turn = drop * 2.4;
    const orbit = P => {
      const [r, f] = host.path(max(P, WORLDS.from)), x = r * cos(f), y = r * sin(f);
      const span = WORLDS.settled - WORLDS.from, t = clamp((P-WORLDS.from)/span), age = smoother(t);
      const far = (radiusOf(host, P) + u + .32) * (.46 + .54*age);
      // Integrate the rise in speed so the moon never backs up at the split.
      const a = turn - .16 * rateAt(0) * (P - WORLDS.settled + .78*span*(.5-t+t*t*t*(1-.5*t)));
      const px = x + far * cos(a), py = y + far * sin(a);
      return [hypot(px, py), f + atan2(cos(f) * py - sin(f) * px, cos(f) * px + sin(f) * py)];
    };
    const start = .279 + .008 * (drop-2);
    const moon = { drop, u, hitR: u * 1.25, pair, moon: true, contact: host.contact, release: host.release, u0: u, teal: 0, band: 0, axis: 0,
      path: orbit, parent: host.event ?? host.parent, host: bodies.indexOf(host), born: [start, start+.108] };
    moon.q = plane.toScreen(worldAt(moon, WORLDS.from), WORLDS.from);
    bodies.push(moon);
  }
  const p0 = toPlane(events[sunEvent].S, WORLDS.from), r0 = hypot(...p0), f0 = atan2(p0[1], p0[0]);
  bodies.push({ sun: true, event: sunEvent, q: events[sunEvent].S, u: cast.sun, u0: cast.sun, hitR: cast.sun, contact: WORLDS.dies[1], release: WORLDS.dies[1],
    path: P => { const w = smoother((P - WORLDS.from) / (0.41 - WORLDS.from)); return [r0 * (1 - w), f0 - 1.1 * w]; } });
  // The outermost disc falls in first and the sun's last, so the eye is at the middle when the system is.
  const order = bodies.filter(b => b.event !== undefined).sort((a, b) => !!a.sun - !!b.sun || (b.a ?? 0) - (a.a ?? 0)), [t0, step, long] = WORLDS.fall;
  order.forEach((b, i) => { b.born = [t0 + step * i, t0 + step * i + long + (b.sun ? 0.03 : 0)]; });
  bodies.forEach((b, i) => { b.i = i; b.born ??= [WORLDS.from, WORLDS.settled]; b.seed = ((b.event ?? b.drop + 7) * 0.618034 + 0.137) % 1; });
  return plan.worlds = { cast, small, plane, bodies, sunEvent, stats: { rest: bodies.filter(b => b.path.rest !== undefined).map(b => +b.path.rest.toFixed(2)) } };
}
// How large a world is (r_s) once it is whole: from what it was to its size on its orbit, then larger as the
// camera closes in on the collisions.
export function radiusOf(b, P) {
  const w = smoother((P - WORLDS.from) / (WORLDS.settled - WORLDS.from)), g = smooth((P - 0.49) / (b.contact - 0.492));
  return exp(log(b.u0) + (log(b.u) - log(b.u0)) * w) * (1 + (b.hitR / b.u - 1) * (b.sun ? 0 : g));
}
export const worldAt = (b, P) => { const [r, f] = b.path(P); return [r * cos(f), r * sin(f)]; };
// Its path as the shader reads it: two even runs of cubic knots that meet at its collision, each knot
// [x, y, and their slopes in P].
export function pathRows(b) {
  const [n, m] = WORLDS.samples, end = b.release + RIPPLE + 0.001, rows = [], e = 2e-6;
  for (const [a, z, k] of [[WORLDS.from, b.contact, n], [b.contact, end, m]]) for (let i = 0; i <= k; i++) {
    const P = a + (z - a) * i / k, lo = i === 0 ? P : P - e, hi = i === k ? P : P + e, A = worldAt(b, lo), B = worldAt(b, hi);
    rows.push([...worldAt(b, P), (B[0] - A[0]) / (hi - lo), (B[1] - A[1]) / (hi - lo)]);
  }
  return rows;
}
export function readPath(rows, b, P) {
  const [n, m] = WORLDS.samples, late = P > b.contact, a = late ? b.contact : WORLDS.from, z = late ? b.release + RIPPLE + 0.001 : b.contact, k = late ? m : n;
  const h = (z - a) / k, x = clamp((P - a) / h, 0, k), i = min(k - 1, Math.floor(x)), u = x - i, v = 1 - u, o = (late ? n + 1 : 0) + i, A = rows[o], B = rows[o + 1];
  return [0, 1].map(c => (1 + 2 * u) * v * v * A[c] + u * v * v * h * A[c + 2] + u * u * (3 - 2 * u) * B[c] - u * u * v * h * B[c + 2]);
}

// ---- the debris ---------------------------------------------------------------------------------------
// Where a face breaks: n pivots in the unit disc, closer together toward the contact (the unit vector c).
function pivots(n, c, random) {
  const size = (x, y) => 0.5 + 0.5 * clamp(hypot(x - c[0], y - c[1]) / 1.6), out = [];
  for (let k = 0; k < n; k++) {
    let best = null, far = -1;
    for (let j = 0; j < 12 + k; j++) {
      const r = sqrt(random()) * 0.96, a = TAU * random(), x = r * cos(a), y = r * sin(a);
      let d = 1.6 * (1.04 - r) / size(x, y);
      for (const q of out) d = min(d, hypot(q[0] - x, q[1] - y) / ((size(x, y) + q[2]) / 2));
      if (d > far) { far = d; best = [x, y, size(x, y)]; }
    }
    out.push(best);
  }
  return out;
}
// The velocity a piece leaves with: its kick trimmed until it is bound, goes round with the rest, and
// neither plunges nor flies past the disc.
function bound(x, y, v, k) {
  const r = hypot(x, y), apo = max(14, r * 1.05), low = min(2.98, 0.985 * circularL(max(r, 3.05)));
  for (let i = 0, a = 1; i < 14; i++, a *= 0.82) {
    const vx = v[0] + a * k[0], vy = v[1] + a * k[1], L = y * vx - x * vy, E = 0.5 * (vx * vx + vy * vy) + potential(r);
    if (L >= low && E < potential(apo) + 0.5 * (L / apo) ** 2) return [vx, vy];
  }
  const g = clamp(r * 0.9, min(r, 7), 11.2), L = min(circularL(g), 0.94 * r * sqrt(2 / max(r - 1, 0.3)));
  return [L / r * y / r, -L / r * x / r];
}
// Every world into its facets (cut along one connected web, dew-plan.js mirrorFacets) and the splinters
// between them; with the belt of dust that was there all along they are the swarm the disc is made of.
export function makeSwarm(plan) {
  const { bodies, plane, small, cast } = plan.worlds, { toPlane, toScreen, scale } = plane, random = rng(plan.seed * 131 + 17);
  const N = small ? 1050 : 3000, belt = Math.round(N * 0.24), k = clamp(scale / 48, 0.42, 2.6), swarm = [];
  // (The farthest first, as the worlds themselves were drawn: glsl/worlds.js WORLDS_VS.)
  const deep = b => worldAt(b, b.contact - 0.01)[1] - (b.ring ? 0.5 * b.hitR : 0);
  const solid = bodies.filter(b => !b.sun).sort((a, b) => deep(a) - deep(b)), area = b => b.hitR ** 1.35;
  const count = b => Math.round(b.moon ? 7 : clamp((small ? 24 : 38) * b.hitR ** 1.7 + (small ? 3 : 4), 8, small ? 84 : 120));
  const facets = solid.reduce((a, b) => a + count(b), 0), total = solid.reduce((a, b) => a + area(b), 0);
  let left = N - belt - facets;
  const add = (b, at, P, kick, extra) => {
    // Its place on the broken face, taken as a place in the plane; from the pair's own velocity there to the
    // circular one where it has landed, and away from the blow.
    const [x, y] = toPlane(at, P), r = hypot(x, y), home = worldAt(b, P), rh = hypot(...home), vh = rh * omega(rh), rc = clamp(r, 5.2, 12), vc = rc * omega(rc), far = clamp(abs(r - rh) / 4);
    const v = [vh * home[1] / rh, -vh * home[0] / rh].map((a, i) => a + ([vc * y / r, -vc * x / r][i] - a) * far);
    const [vx, vy] = bound(x, y, v, kick.map(a => a * vh));
    swarm.push({ world: b.i, x, y, vx, vy, born: BAKE.rate * bakeClock(P), t0: P, start: at, seed: random(), spin: (random() < 0.5 ? -1 : 1) * (1.5 + 3 * random()), ...extra });
  };
  solid.forEach((b, bi) => {
    const mate = bodies.find(o => o !== b && !o.moon && !o.sun && o.pair === b.pair && o.role !== b.role) ?? bodies[0];
    const host = b.moon ? bodies.find(o => !o.moon && !o.sun && o.pair === b.pair) : mate;
    const R = b.hitR * scale, here = toScreen(worldAt(b, b.contact), b.contact), there = toScreen(worldAt(host, b.contact), b.contact);
    const l = hypot(there[0] - here[0], there[1] - here[1]) || 1, c = [(there[0] - here[0]) / l, (there[1] - here[1]) / l];
    b.nick = c; b.first = swarm.length;
    b.contactAt = [here[0] + c[0] * R, here[1] + c[1] * R];
    const n = count(b), cut = pivots(n, c, random), sum = cut.reduce((a, q) => a + q[2] ** 2, 0), mass = b.hitR ** 2;
    for (const [x, y, s] of cut) {
      const P = b.release + RIPPLE * hypot(x - c[0], y - c[1]) / 2, at = toScreen(worldAt(b, P), P), out = [x - 1.1 * c[0], y - 1.1 * c[1]], ol = hypot(...out) || 1;
      const a = 0.04 + 0.08 * random();
      add(b, [at[0] + x * R, at[1] + y * R], P, [out[0] / ol * a, out[1] / ol * a], { facet: true, c: at, r: R * s * 1.1 / sqrt(n), rin: 0, a0: atan2(out[1], out[0]), a1: atan2(out[1], out[0]) + TAU, burst: 0, kind: b.drop !== undefined ? 1 : 3, col: [1, 1, 1], mass: 0.72 * mass * s * s / sum });
    }
    b.facets = n;
    const m = bi === solid.length - 1 ? left : Math.round((N - belt - facets) * area(b) / total);
    left -= m;
    for (let j = 0; j < m; j++) {
      // Splinters: from everywhere the web runs, most of them near the blow.
      const q = random() ** 0.8 * 1.7, a = (random() + random() - 1) * 1.5, x = c[0] - q * (c[0] * cos(a) - c[1] * sin(a)), y = c[1] - q * (c[1] * cos(a) + c[0] * sin(a)), rr = hypot(x, y), f = rr > 0.95 ? 0.95 / rr : 1;
      const P = b.release + RIPPLE * q / 2 - 0.002 * random(), at = toScreen(worldAt(b, P), P), start = [at[0] + x * f * R, at[1] + y * f * R], out = atan2(y * f - 1.05 * c[1], x * f - 1.05 * c[0]) + (random() - 0.5) * 0.8;
      const big = random(), r = (1.5 + 3.2 * big * big * big + (big > 0.86 ? 4 * random() : 0)) * k, D = 0.9 + 1.1 * random(), dc = 4 * sin(D / 2) * r / (3 * D), kick = 0.03 + 0.10 * random();
      const teal = b.drop !== undefined ? 2 : random() < (b.teal ?? 0) * 0.8 + 0.12 ? 1 : 0;
      add(b, start, P, [cos(out) * kick, sin(out) * kick], { c: [start[0] - cos(out) * dc, start[1] - sin(out) * dc], r, rin: 0, a0: out - D / 2, a1: out + D / 2, burst: R * (0.35 + 1.5 * random() ** 1.6), kind: 0, col: teal === 2 ? [0.72, 0.9, 1] : teal ? [0.3, 0.95, 0.88] : b.pale ? [1, 0.86, 0.62] : [1, 0.66, 0.3], mass: 0.28 * mass / m });
    }
  });
  // The belt: circular orbits, already going round when the bake begins.
  const [b0, b1] = cast.belt, debris = swarm.reduce((a, s) => a + s.mass, 0);
  for (let j = 0; j < belt; j++) {
    // Most of it in one lane between the orbits, the rest thin across the plane.
    const mid = (b0 + b1) / 2, u = random(), lane = random() < 0.84, r = lane ? mid + (b1 - b0) * 0.62 * (random() + random() + random() - 1.5) : 4.2 + 8.6 * u ** 0.8, f = TAU * random(), v = r * omega(r), x = r * cos(f), y = r * sin(f), at = toScreen([x, y], BAKE.from), s = (0.55 + 1.15 * random() ** 4) * max(k, 0.7);
    swarm.push({ world: -1, x, y, vx: v * sin(f), vy: -v * cos(f), born: 0, t0: BAKE.from, start: at, c: at, r: s, rin: 0, a0: f, a1: f + TAU, burst: 0, kind: 4, col: random() < 0.3 ? [0.5, 0.95, 0.9] : [1, 0.8, 0.52], seed: random(), spin: 3 * random() - 1.5, mass: 0.22 / 0.78 * debris / belt });
  }
  return plan.swarm = swarm;
}
