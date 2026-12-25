// Science → Racing: the solar system the galaxies fall into, and its end. Worker-only, prepared once.
// Units, as accretion-plan.js: r_s = G M = 1, in the plane of the disc to come (y not foreshortened); the
// angle falls as a world goes round, as the disc's does. Every world's path is a function of P alone; from
// its orbit on it is the same on every screen, so the debris and the disc they make are too.
import { TRACK, trackFrame } from './track-plan.js';
import { ACCRETION, omega, potential, circularL, bakeClock } from './accretion-plan.js';
import { WORLDS, BAKE, DISC, SN, NOVAE, ICE_SPRAY } from './dew-config.js';
import { GRAVITY_SECONDS, glassEase, transitP } from '../lerp.js';

const TAU = 2 * Math.PI, { cos, sin, hypot, atan2, sqrt, exp, log, min, max, abs } = Math;
const clamp = (x, a = 0, b = 1) => max(a, min(b, x));
const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const smoother = x => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10); };
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// The cast. Each collision: where (its angle, degrees, and its radius), when the two touch, how long they
// crush before they let go; then who runs into whom. The one behind rides the inner, faster orbit (a) and
// catches the other up. u, hit: a world's radius on its orbit, and once the camera has closed in; off: how
// far behind (+) or ahead (−) of the meeting place it runs while they are still apart (degrees); teal, band,
// axis, pale, ring: how its glass looks (glsl/worlds.js). drop identifies a secondary knot, independent
// of the positions of the drops on Science. moons: [the drop, whose moon, its radius].
const CAST = {
  wide: {
    camera: 54, sun: 0.96, belt: [6.35, 7.0],
    hits: [
      { at: 149, r: 5.8, P: 0.540, hold: 0.020,
        behind: { a: 4.7, u: 0.36, hit: 0.52, off: 58, teal: 0.94, band: 0.35, axis: 0.35 },
        ahead: { a: 5.95, u: 0.46, hit: 0.65, off: -9, teal: 0.05, band: 0.7, axis: -0.4 } },
      { at: 45, r: 8.8, plunge: .034, P: 0.564, hold: 0.018,
        behind: { drop: 0, a: 7.5, u: 1.18, hit: 2.0, off: 50 },
        ahead: { a: 8.95, u: 0.88, hit: 1.5, off: -10, teal: 0.12, band: 0.9, axis: -0.25, pale: 1, ring: 1 } },
      { at: -58, r: 10.4, P: 0.599, hold: 0.012,
        behind: { a: 10.0, u: 0.70, hit: 1.02, off: 54, teal: 0.88, band: 0.8, axis: 0.45 },
        ahead: { a: 10.95, u: 0.60, hit: 0.86, off: -9, teal: 0.03, band: 0.25, axis: 0.6 } },
      { at: -133, r: 11.7, P: ICE_SPRAY.contact, hold: 0.010,
        behind: { a: 11.75, u: 0.46, hit: 0.68, off: 46, teal: 0.2, band: 0.6, axis: 0.2, pale: 1 },
        ahead: { drop: 1, a: 12.6, u: 0.66, hit: 0.92, off: -11 } },
    ],
    moons: [[5, [0, 'ahead'], 0.17], [2, [1, 'behind'], 0.27], [3, [2, 'ahead'], 0.2], [4, [3, 'behind'], 0.24]],
  },
  tall: {
    camera: 36, sun: 1.25, belt: [7.1, 7.7],
    hits: [
      { at: 135, r: 5.7, P: 0.540, hold: 0.020,
        behind: { drop: 2, a: 5.0, u: 0.66, hit: 0.95, off: 58, band: .35, axis: .36, teal: .85 },
        ahead: { a: 6.4, u: 0.8, hit: 1.2, off: -10, teal: 0.05, band: 0.7, axis: -0.4 } },
      { at: 31, r: 9.2, plunge: .127, P: 0.564, hold: 0.018,
        behind: { drop: 0, a: 8.2, u: 1.6, hit: 2.6, off: 54 },
        ahead: { a: 9.8, u: 1.17, hit: 1.95, off: -9, teal: 0.12, band: 0.9, axis: -0.25, pale: 1, ring: 1 } },
      { at: -73, r: 11.6, P: 0.599, hold: 0.012,
        behind: { a: 11.4, u: 0.95, hit: 1.4, off: 48, teal: 0.92, band: 0.6, axis: 0.4 },
        ahead: { drop: 1, a: 12.6, u: 0.85, hit: 1.2, off: -11 } },
      { at: -117, r: 8.6, P: ICE_SPRAY.contact, hold: 0.010,
        behind: { drop: 3, a: 8.1, u: .43, hit: .69, off: 53 },
        ahead: { drop: 4, a: 9.4, u: .55, hit: .79, off: -13 } },
    ],
    moons: [[5, [0, 'ahead'], 0.3]],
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
// Hold each pair's angle at settlement and first contact. Interpolate
// between those anchors in seconds so the longer exposure during the
// stellar collapse leaves the velocity of a free orbit unchanged.
function orbitalClock({P:contact, hold, ahead}) {
  const {from, settled} = WORLDS, t0 = bakeClock.seconds(settled);
  const pace = (contact-settled)/(bakeClock.seconds(contact)-t0);
  return (P, moon = false) => {
    if (P <= from || P >= contact + .72*hold) return P;
    const free = settled + (bakeClock.seconds(P)-t0)*pace;
    // Give the mirror its original final approach and compression.
    // The other pairs recover their launch velocity while in contact.
    const press = 1-smooth((P-contact)/(.72*hold));
    const weight = ahead.ring && !moon ? smooth((contact-.004-P)/.016) : press;
    // Let the condensations take up their orbital speed over the whole
    // approach. A late correction races the bright knots ahead of the gas.
    const phase = P + (free-P)*smooth((P-from)/(settled-from))*weight;
    // The outer moons need a little more arc to clear one another.
    // Preserve the split and the position at first contact.
    return moon ? phase + .15*(phase-contact)*smooth((P-from)/(settled-from))*press : phase;
  };
}
// A world on its way to its collision (polar: its radius, its angle, unwound).
function orbitOf(hit, me, other, behind) {
  const at = hit.at * Math.PI / 180, start = hit.P - PULL, end = hit.P + hit.hold + RIPPLE + 0.002, wh = omega(hit.r);
  // Before the pull each keeps its own rate; from there the two go round together, but for their closing.
  const base = table(WORLDS.from, end, P => -rateAt(P) * (wh + (omega(me.a) - wh) * (1 - smooth((P - start + 0.015) / 0.03))), hit.P, at);
  // They meet along the plane's long axis on screen, so the contact is on a limb in full view.
  const m = me.hit ** 3, mo = other.hit ** 3, side = (behind ? -1 : 1) * (sin(at) >= 0 ? 1 : -1), D = me.hit + other.hit;
  const x = hit.r * cos(at) + side * D * mo / (m + mo), y = hit.r * sin(at), cr = hypot(x, y), ca = Math.atan2(sin(atan2(y, x) - at), cos(atan2(y, x) - at));
  const off = me.off * Math.PI / 180;
  // Late capture. The ringed pair is already turning away from the eye
  // as they meet. Most of the closing speed builds in that final arc.
  const capture = hit.ahead.ring ? .84 : 0, plunge = hit.plunge ?? 0;
  // The narrow view sees more of the last arc foreshortened. Carry
  // more of the attraction into the turn, preserving the contact slope.
  const slope = 1.5*(1-capture) + 3.4*(capture-plunge) + 22*plunge;
  const reach = hypot(cr * cos(ca) - me.a * cos(off), cr * sin(ca) - me.a * sin(off));
  const give = DEEP * D * mo / (m + mo) / max(reach, 0.5), tc = give * PULL / slope;
  const e = P => {
    if (P > hit.P) return 1 + give * (1 - exp(-(P - hit.P) / tc));
    const f = clamp((P - start) / PULL);
    return (1-capture) * (.5*f*f*(3-f)) + (capture-plunge) * f**3.4 + plunge * f**22;
  };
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
  const taken = [...dust, { q: center, u: cast.sun }];
  const lights = small ? NOVAE.tall : NOVAE.wide;
  for (const b of bodies.filter(b => b.drop !== undefined).sort((a,b) => a.drop-b.drop)) {
    const { parent, q } = branchOf(b, events, lights, plane, taken, W, H);
    const start = .237 + .011 * b.drop;
    Object.assign(b, { parent, q, u0: b.u, born: [start, start+.127], path: joinOrbit(toPlane(q, WORLDS.from), b.orbit) });
    taken.push(b);
  }
  // Each pair shares its clock. Its path and the launch coordinates
  // are unchanged at contact and throughout fracture.
  const clocks = cast.hits.map(orbitalClock);
  for (const body of bodies) {
    const path = body.path, phase = clocks[body.pair];
    body.path = P => path(phase(P));
    body.path.rest = path.rest;
  }
  // The oblique view can make a pair appear to slip apart again
  // during contact. Keep closing the visible limbs about their shared
  // centre of mass. Apply this to the paths before the fracture bake.
  const mirror = bodies.find(b => b.drop === 0), ring = bodies.find(b => b.ring);
  const left = mirror.path, right = ring.path;
  const diameter = (mirror.hitR + ring.hitR) * plane.scale;
  const lead = 1e-5, approach = mirror.contact - lead;
  const [ax,ay] = plane.toScreen(worldAt(mirror, approach), approach);
  const [bx,by] = plane.toScreen(worldAt(ring, approach), approach);
  const speed = (hypot(bx-ax,by-ay)/diameter - 1) / lead;
  for (const [body, mate, path] of [[mirror,ring,left],[ring,mirror,right]]) {
    const fraction = mate.hitR**3 / (body.hitR**3 + mate.hitR**3);
    body.path = P => {
      if (P <= body.contact) return path(P);
      const project = ([r,a]) => plane.toScreen([r*cos(a), r*sin(a)], P);
      const a = project(left(P)), b = project(right(P));
      const d = hypot(b[0]-a[0],b[1]-a[1]);
      // Match incoming speed, then separate the short impulse from
      // the slower yielding of the mantle under the fractured crust.
      const dt = P - body.contact;
      const crush = 1 - .092*(1-exp(-dt*(speed-4.5)/.092)) - .054*(1-exp(-dt/.012));
      const k = fraction * (1 - crush * diameter / d);
      const [from,to] = body === mirror ? [a,b] : [b,a];
      const [x,y] = plane.toPlane(from.map((v,i) => v + k*(to[i]-v)), P);
      const phase = path(P)[1];
      return [hypot(x,y),phase+atan2(y*cos(phase)-x*sin(phase),x*cos(phase)+y*sin(phase))];
    };
    body.path.rest = path.rest;
  }
  // Moons split from their host's cloud. Stay with it as it falls,
  // instead of sweeping in from an unrelated point in the sky.
  for (const [drop, [pair, role], u] of cast.moons) {
    const host = bodies.find(b => b.pair === pair && b.role === role), turn = drop * 2.4;
    const orbit = P => {
      const [r, f] = host.path(max(P, WORLDS.from)), x = r * cos(f), y = r * sin(f);
      const phase = clocks[pair](P, true);
      const span = WORLDS.settled - WORLDS.from, t = clamp((clocks[pair](P)-WORLDS.from)/span), age = smoother(t);
      const far = (radiusOf(host, P) + u + .32) * (.46 + .54*age);
      // Integrate the rise in speed so the moon never backs up at the split.
      const a = turn - .16 * rateAt(0) * (phase - WORLDS.settled + .78*span*(.5-t+t*t*t*(1-.5*t)));
      const px = x + far * cos(a), py = y + far * sin(a);
      return [hypot(px, py), f + atan2(cos(f) * py - sin(f) * px, cos(f) * px + sin(f) * py)];
    };
    const start = .279 + .008 * (drop-2);
    const moon = { drop, u, hitR: u * 1.25, pair, moon: true, contact: host.contact, release: host.release, u0: u, teal: 0, band: 0, axis: 0,
      path: orbit, parent: host.event ?? host.parent, host: bodies.indexOf(host), born: [start, start+.108] };
    moon.q = plane.toScreen(worldAt(moon, WORLDS.from), WORLDS.from);
    bodies.push(moon);
  }
  // The remnant feeds the same focus that all the worlds orbit. The
  // gathering gas carries the displacement before the photosphere forms.
  bodies.push({ sun: true, event: sunEvent, q: center, u: cast.sun, u0: cast.sun, hitR: cast.sun,
    contact: WORLDS.dies[1], release: WORLDS.dies[1], path: () => [0, 0] });
  // The outermost disc falls in first and the sun's last, so the eye is at the middle when the system is.
  const order = bodies.filter(b => b.event !== undefined).sort((a, b) => !!a.sun - !!b.sun || (b.a ?? 0) - (a.a ?? 0)), [t0, step, long] = WORLDS.fall;
  order.forEach((b, i) => { b.born = [t0 + step * i, t0 + step * i + long + (b.sun ? 0.03 : 0)]; });
  bodies.forEach((b, i) => { b.i = i; b.reflective = b.drop !== undefined && (b.pair !== 0 || !!b.moon); b.born ??= [WORLDS.from, WORLDS.settled]; b.seed = ((b.event ?? b.drop + 7) * 0.618034 + 0.137) % 1; });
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
function pivots(n, c, random, mirror) {
  // Crush the contact zone to fine splinters. Leave one longer
  // uninterrupted curve on the mirror for its last reflection.
  const out = mirror ? [[-.48, -.14, 1]] : [];
  for (let k = out.length; k < n; k++) {
    let best = null, far = -1;
    for (let j = 0; j < 10; j++) {
      const r = sqrt(random()) * .985, a = TAU * random(), x = r * cos(a), y = r * sin(a);
      const size = .31 + .76 * smooth(hypot(x - c[0], y - c[1]) / 1.68);
      let d = 3 * (1.04 - r) ** 2 / (size * size);
      for (const q of out) {
        const gap = (q[0] - x) ** 2 + (q[1] - y) ** 2;
        if (mirror && q === out[0] && gap < .16) { d = 0; break; }
        d = min(d, 4 * gap / (size + q[2]) ** 2);
      }
      if (d > far) { far = d; best = [x, y, size]; }
    }
    out.push(best);
  }
  // Estimate exposed area by sampling the face on a golden-angle spiral.
  // The mass and the radius used for tidal shear vary together.
  const area = new Float64Array(n);
  for (let k = 0; k < 24 * n; k++) {
    const r = sqrt((k + .5) / (24 * n)), a = k * 2.39996323, x = r * cos(a), y = r * sin(a);
    let best = 0, nearest = Infinity;
    for (let j = 0; j < n; j++) {
      const d = (out[j][0] - x) ** 2 + (out[j][1] - y) ** 2;
      if (d < nearest) { best = j; nearest = d; }
    }
    area[best]++;
  }
  for (let j = 0; j < n; j++) out[j][2] = sqrt((area[j] + 1) / 25);
  return out;
}
// Every world into its facets (cut along one connected web, dew-plan.js mirrorFacets) and the splinters
// between them; with the belt of dust that was there all along they are the swarm the disc is made of.
export function makeSwarm(plan) {
  const { bodies, plane, small, cast } = plan.worlds, { toPlane, toScreen, scale } = plane, random = rng(plan.seed * 131 + 17);
  const N = small ? 1050 : 3000, belt = Math.round(N * 0.24), k = clamp(scale / 48, 0.42, 2.6), swarm = [];
  // Sort farthest first just before contact. Sample at the same fraction
  // of the impact sequence so retiming the orbits preserves fracture seeds.
  const lead = .105 * (bakeClock.seconds(cast.hits.at(-1).P) - bakeClock.seconds(cast.hits[0].P));
  const deep = b => {
    const raw = (bakeClock.seconds(b.contact) - lead) / GRAVITY_SECONDS;
    return worldAt(b, transitP(glassEase(raw)))[1] - (b.ring ? .5 * b.hitR : 0);
  };
  const solid = bodies.filter(b => !b.sun).sort((a, b) => deep(a) - deep(b)), area = b => b.hitR ** 1.35;
  // Spend more of the same solver budget on independently turning pieces
  // of crust. The remainder carry smaller clouds of ejecta in the shader.
  const count = b => {
    if (b.drop === 0) return small ? 92 : 176;
    if (b.ring) return small ? 68 : 138;
    if (b.moon) return 9;
    return Math.round((small ? 32 : 68) * b.hitR ** 1.5 + 6);
  };
  const facets = solid.reduce((a, b) => a + count(b), 0), total = solid.reduce((a, b) => a + area(b), 0);
  let left = N - belt - facets;
  const add = (b, at, P, kick, extra) => {
    // Launch the outer fragments below circular speed. The direction
    // of the blow sets each piece's angular momentum and inward speed.
    const [x, y] = toPlane(at, P), r = hypot(x, y);
    const across = clamp((y*kick[0] - x*kick[1])/r, -.18, .18);
    const along = clamp((x*kick[0] + y*kick[1])/r, -.14, .14);
    const guide = clamp(5.6+(r-6)*.55+4.8*across, 5.45, 9.8);
    const vt = min(circularL(guide)/r, .94*sqrt(-2*potential(r)));
    const vr = -vt*(.09-.42*along)*smooth((r-5.)/3);
    const vx = (vt*y + vr*x)/r, vy = (-vt*x + vr*y)/r;
    swarm.push({ world: b.i, x, y, vx, vy, born: BAKE.rate * bakeClock(P), t0: P, start: at, seed: random(), spin: (random() < 0.5 ? -1 : 1) * (1.5 + 3 * random()), ...extra });
  };
  solid.forEach((b, bi) => {
    const mate = bodies.find(o => o !== b && !o.moon && !o.sun && o.pair === b.pair && o.role !== b.role) ?? bodies[0];
    const host = b.moon ? bodies.find(o => !o.moon && !o.sun && o.pair === b.pair) : mate;
    const R = b.hitR * scale, here = toScreen(worldAt(b, b.contact), b.contact), there = toScreen(worldAt(host, b.contact), b.contact);
    const l = hypot(there[0] - here[0], there[1] - here[1]) || 1, c = [(there[0] - here[0]) / l, (there[1] - here[1]) / l];
    b.nick = c; b.first = swarm.length;
    b.contactAt = [here[0] + c[0] * R, here[1] + c[1] * R];
    const n = count(b), cut = pivots(n, c, random, b.drop === 0), sum = cut.reduce((a, q) => a + q[2] ** 2, 0), mass = b.hitR ** 2;
    // Crust near the seam is expelled mostly across the blow. The
    // far side follows the orbit, in slower, heavier shields. Give the
    // dust the same direction as the visible blade while it shears off.
    const strike = b.ring || b.drop === 0;
    const eject = (x, y, near) => {
      const axial = near * (x*c[0]+y*c[1]);
      return [x-axial*c[0], y-axial*c[1]];
    };
    for (const [x, y, s] of cut) {
      const q = hypot(x - c[0], y - c[1]), near = strike ? exp(-1.25*q) : 0;
      const P = b.release + RIPPLE * q / 2, at = toScreen(worldAt(b, P), P);
      const out = eject(x - 1.1*c[0], y - 1.1*c[1], .89*near), ol = hypot(...out) || 1;
      const a = 0.04 + 0.08 * random() + .23*near;
      add(b, [at[0] + x * R, at[1] + y * R], P, [out[0] / ol * a, out[1] / ol * a], { facet: true, c: at, r: R * s * 1.1 / sqrt(n), rin: 0, a0: atan2(out[1], out[0]), a1: atan2(out[1], out[0]) + TAU, burst: 0, kind: b.reflective ? 1 : 3, col: [1, 1, 1], mass: 0.72 * mass * s * s / sum });
    }
    b.facets = n;
    const m = bi === solid.length - 1 ? left : Math.round((N - belt - facets) * area(b) / total);
    left -= m;
    let dust = 0;
    for (let j = 0; j < m; j++) {
      // Splinters: from everywhere the web runs, most of them near the blow.
      const q = random() ** 0.8 * 1.7, a = (random() + random() - 1) * 1.5, x = c[0] - q * (c[0] * cos(a) - c[1] * sin(a)), y = c[1] - q * (c[1] * cos(a) + c[0] * sin(a)), rr = hypot(x, y), f = rr > 0.95 ? 0.95 / rr : 1;
      const near = strike ? exp(-1.8*q) : 0;
      const v = eject(x*f - 1.05*c[0], y*f - 1.05*c[1], .98*near);
      const P = b.release + RIPPLE * q / 2 - 0.002 * random(), at = toScreen(worldAt(b, P), P), start = [at[0] + x * f * R, at[1] + y * f * R], out = atan2(v[1], v[0]) + (random() - 0.5) * (0.8 - .56*near);
      const big = random(), r = (0.82 + 2.3 * big ** 3 + (big > 0.86 ? 3 * random() : 0)) * k, D = 0.9 + 1.1 * random(), dc = 4 * sin(D / 2) * r / (3 * D), kick = 0.03 + 0.10 * random() + .33*near;
      const teal = b.reflective ? 2 : random() < (b.teal ?? 0) * 0.8 + 0.12 ? 1 : 0;
      const weight = .62 + 1.85 * big ** 3;
      dust += weight;
      add(b, start, P, [cos(out) * kick, sin(out) * kick], { c: [start[0] - cos(out) * dc, start[1] - sin(out) * dc], r, rin: 0, a0: out - D / 2, a1: out + D / 2, burst: R * (0.35 + 1.5 * random() ** 1.6 + 1.1*near), kind: 0, col: teal === 2 ? [0.72, 0.9, 1] : teal ? [0.58, 0.79, 0.96] : b.pale ? [1, 0.86, 0.62] : [1, 0.66, 0.3], mass: weight });
    }
    for (let j = swarm.length - m; j < swarm.length; j++) swarm[j].mass *= .28 * mass / dust;
  });
  // The belt: circular orbits, already going round when the bake begins.
  const [b0, b1] = cast.belt, debris = swarm.reduce((a, s) => a + s.mass, 0);
  for (let j = 0; j < belt; j++) {
    // Most of it in one lane between the orbits, the rest thin across the plane.
    const mid = (b0 + b1) / 2, u = random(), lane = random() < 0.84, r = lane ? mid + (b1 - b0) * 0.62 * (random() + random() + random() - 1.5) : 4.2 + 8.6 * u ** 0.8, f = TAU * random(), v = r * omega(r), x = r * cos(f), y = r * sin(f), at = toScreen([x, y], BAKE.from), s = (0.55 + 1.15 * random() ** 4) * max(k, 0.7);
    swarm.push({ world: -1, x, y, vx: v * sin(f), vy: -v * cos(f), born: 0, t0: BAKE.from, start: at, c: at, r: s, rin: 0, a0: f, a1: f + TAU, burst: 0, kind: 4, col: random() < 0.3 ? [0.64, 0.82, 1] : [1, 0.8, 0.52], seed: random(), spin: 3 * random() - 1.5, mass: 0.22 / 0.78 * debris / belt });
  }
  return plan.swarm = swarm;
}
