// Outdoors → Photography, "Circles of confusion": the lens's plan. One exposure slowed down across the
// hold, with a photographer's two controls only, focus and f-number. The Outdoors window (glsl/folio.js)
// is the subject: as the lens opens and its focus slips past the glass, each of the window's real light
// sources (its seed bubbles, the came's crowns near the lantern, the summits' red glass, the tarns, the
// lantern's own reflection) spreads into its circle of confusion; the iris stops down to a sharp night
// photograph with one sunstar, then reopens while the summits, in the order they were climbed, pool
// into the darkroom's safelight (glsl/darkroom.js), whose glow their pools add up to exactly.
//
// Pure, and loaded by URL in lens-worker.js, so it imports nothing: a worker's relative imports lose
// the page's ?v=. What it shares with glsl/folio.js, terrain-plan.js and photo-palette.js is copied
// here, and tools/site/tests/lens.test.mjs pins every copy equal to its source.

const F = Math.fround;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
export const S = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// Copies (see above): the window's framing and glass, the plate's units, the darkroom's colours.
export const MIRROR = Object.freeze({
  size: 74, module: 1.6, bands: Object.freeze([1200, 1700, 2400, 3200, 4000, 4800]), top: 62, focal: 1.07,
  // The plate's km a foot as fgFt divides them out: folio.js writes FG_KM = f(FT), FT to four places
  // (0.0003, not terrain-plan.js's 0.0003048), so its bands sit at those "feet". As the GPU has it.
  ft: Math.fround(0.0003),
  opal: Object.freeze([0.06, 0.12, 0.2, 0.25, 0.35, 0.85, 0.5]), redOpal: 0.4, tarnOpal: 0.2,
  redTint: Object.freeze([0.7, 0.12, 0.06]), lantern: Object.freeze([1, 0.86, 0.62]), brass: Object.freeze([0.804, 0.647, 0.384]),
  drRed: Object.freeze([0.78, 0.19, 0.16]), drLamp: Object.freeze([1, 0.4, 0.32]),
  // The lantern's reach on the glass (CSS px; at night, as the frame's side, √area, this in an area
  // px² frame) and its idle place (screen fractions).
  reach: 420, area: 1425 * 900, idle: Object.freeze([0.8, 0.9]),
});

// The lens. f: focal length (mm); kv: CSS px a sensor mm on a 900 px screen; petzval: how much wider
// a circle is at the frame's corner (field curvature); lambda: green light (mm). z: how far each
// source is (mm): the glass, the lantern's reflection in it, the developing tray, the room, the near
// dust. The clock (P, transitP's): the beats, then each control's knots.
export const LENS = Object.freeze({
  f: 50, kv: 66.2, petzval: 0.18, lambda: 0.55e-3,
  z: Object.freeze({ glass: 1000, lantern: 1750, tray: 1800, room: 2000, near: Object.freeze([1350, 1600]) }),
  beats: Object.freeze({
    rest: [-0.2, -0.13], letGo: [-0.13, 0.06], circles: [0.06, 0.32], stop: [0.32, 0.556],
    night: [0.556, 0.74], gather: [0.74, 1.0], settle: [1.0, 1.08], band: [1.08, 1.2],
  }),
  // The iris opens (f/8 → f/1.41) as focus slips from the glass to the room, closes (→ f/32), reopens
  // (→ f/2). Night falls on the glass; the lantern is handed from the pointer to the lens's path.
  open: [-0.13, 0.06], close: [0.32, 0.556], reopen: [0.74, 0.98], dark: [-0.13, 0.04], hand: [-0.13, -0.02],
  // The lantern rises to the safelight; the room comes up; the units hand over to the room's motes; the
  // window's field is no longer drawn; the band surfaces.
  rise: [0.74, 0.985], room: [0.8, 1.04], settle: [1.04, 1.07], fieldOff: 0.86, surface: [1.08, 1.195],
  // The lantern's path (screen fractions): from its idle place toward the summits, carried on through
  // the circles (span: so its light moves across them as the page scrolls) and set down as the iris
  // closes; then up to the safelight's lamp just above the frame (drCone's).
  lamp: Object.freeze({ walk: Object.freeze([0.65, 0.7]), span: Object.freeze([-0.13, 0.32]), top: Object.freeze([0.5, -0.1]) }),
  // The climbs: group g of CLIMBS starts pooling at t0 + span·g/18 and is done dur later (by 0.985).
  climb: Object.freeze({ t0: 0.755, span: 0.16, dur: 0.07 }),
  // The pools: start width (px, a red core's); the safelight's glow (σ a screen width, height) and its
  // lamp's; their amplitudes (darkroom.js drLight's); how a pool widens (σ = s0·(σ_glow/s0)^(u^grow), so it
  // stays a tight, bright pool for the first part of its climb), how its light comes up (× min(1, u/swell)²,
  // as the core it leaves fades) and how it travels.
  pool: Object.freeze({
    s0: 5, glow: Object.freeze([0.3, 0.4]), lamp: Object.freeze([0.6 / Math.sqrt(28), 0.8 / Math.sqrt(28)]),
    red: 0.62, lampAmp: 0.3, grow: 0.75, swell: 0.15, path: 1.6,
  }),
  // The circles frame (P) and how much of it the discs cover.
  at: 0.2, coverage: 0.5,
});

// --- Optics -----------------------------------------------------------------------------------------

// The f-number at P: f/8 at rest, f/1.41, f/32, f/2.
export function stopAt(P) {
  return 2 ** (3 - 2.5 * S(...LENS.open, P) + 4.5 * S(...LENS.close, P) - 4 * S(...LENS.reopen, P));
}
// Where the lens is focused (mm): the glass at rest, the room (2 m) once open; never back.
export const focusAt = P => 1000 / (1 - 0.5 * S(...LENS.open, P));
// The exposure, relative to rest: opening the lens lets in √(8/N) more light; from then on the shutter
// holds it (stopping down is compensated).
export const exposureAt = P => Math.sqrt(8 / stopAt(Math.min(P, LENS.open[1])));
export const nightAt = P => S(...LENS.dark, P);
export const handAt = P => S(...LENS.hand, P);
// The lantern on the lens's path (screen fractions): from idle toward the summits as the lens opens and
// through the circles, held while it stops down, then up to the safelight's lamp.
export function lampAt(P) {
  const w = S(...LENS.lamp.span, P), r = S(...LENS.rise, P), { idle } = MIRROR, { walk, top } = LENS.lamp;
  return [mix(mix(idle[0], walk[0], w), top[0], r), mix(mix(idle[1], walk[1], w), top[1], r)];
}
// CSS px a sensor mm, for a W×H screen.
export const kvOf = (W, H) => LENS.kv * Math.sqrt(Math.min(W, H) / 900);
// How far a point is from the frame's centre, squared, the corner being 1.
export const r2At = (x, y, W, H) => ((x - W / 2) ** 2 + (y - H / 2) ** 2) / ((W / 2) ** 2 + (H / 2) ** 2);
// A thin lens's circle of confusion (CSS px across) for a source z mm away, focused at s, at f/N.
export function coc(z, s, N, kv, r2 = 0) {
  const { f, petzval } = LENS;
  return (f / N) * f * Math.abs(z - s) / (z * (s - f)) * kv * (1 + petzval * r2);
}
export const cocAt = (P, z, W, H, r2 = 0) => coc(z, focusAt(P), stopAt(P), kvOf(W, H), r2);
// The Airy disc's diameter (CSS px) at f/N: diffraction's floor.
export const airy = (N, kv) => 2.44 * LENS.lambda * N * kv;

// --- The GPU's arithmetic, mirrored -------------------------------------------------------------------

// common.js's hash and hash2, in float32 step by step as the GPU does them.
const K1 = F(0.1031), K2 = F(0.103), K3 = F(0.0973), K33 = F(33.33);
const fract = x => F(x - Math.floor(x));
function mixUp(a, b, c) { const d = F(F(F(a * F(b + K33)) + F(b * F(c + K33))) + F(c * F(a + K33))); return [F(a + d), F(b + d), F(c + d)]; }
export function hash(x, y) {
  x = F(x); y = F(y);
  const [a, b, c] = mixUp(fract(F(x * K1)), fract(F(y * K1)), fract(F(x * K1)));
  return fract(F(F(a + b) * c));
}
export function hash2(x, y) {
  x = F(x); y = F(y);
  const [a, b, c] = mixUp(fract(F(x * K1)), fract(F(y * K2)), fract(F(x * K3)));
  return [fract(F(F(a + b) * c)), fract(F(F(a + c) * b))];
}
// The plate goes to the GPU as half floats (terrain-resources.js): its heights as the GPU has them.
export function toHalf(src) {
  const out = new Uint16Array(src.length), f = new Float32Array(1), u = new Uint32Array(f.buffer);
  for (let i = 0; i < src.length; i++) {
    f[0] = src[i];
    const x = u[0], s = (x >>> 16) & 0x8000, e = ((x >>> 23) & 0xff) - 127 + 15, m = x & 0x7fffff;
    out[i] = e <= 0 ? s : e >= 31 ? s | 0x7c00 : s | (e << 10) | (m >>> 13);
  }
  return out;
}
export const fromHalf = x => { const sg = x >> 15 ? -1 : 1, e = (x >> 10) & 31, m = x & 1023; return e === 0 ? sg * m * 2 ** -24 : sg * (1 + m / 1024) * 2 ** (e - 15); };
export const asGPU = km => Float32Array.from(toHalf(km), fromHalf);
// The plate's height (km) at map point (x, z), filtered as the GPU does (bilinear, clamped).
function plateAt(km, n, x, z) {
  const u = clamp(x / MIRROR.size * n - 0.5, 0, n - 1), v = clamp(z / MIRROR.size * n - 0.5, 0, n - 1);
  const i = Math.min(n - 2, Math.floor(u)), j = Math.min(n - 2, Math.floor(v)), fu = u - i, fv = v - j, k = j * n + i;
  return km[k] * (1 - fu) * (1 - fv) + km[k + 1] * fu * (1 - fv) + km[k + n] * (1 - fu) * fv + km[k + n + 1] * fu * fv;
}
// The window's framing (folio.js fgSpan): km a screen height.
export const spanOf = (W, H) => Math.min(MIRROR.top, 1.07 * MIRROR.size * Math.min(1, H / W) * 0.97) / MIRROR.focal;
// One band edge in a module cell (folio.js fgMS): corners 00, 10, 01, 11.
function fgMS(u, v, c, mid, thr) {
  const bx = c[0] > thr, by = c[1] > thr, bz = c[2] > thr, bw = c[3] > thr, n = bx + by + bz + bw;
  if (!n) return 1;
  if (n === 4) return -1;
  const dx = (u + v - 0.5) * 0.70711, dy = (1 - u + v - 0.5) * 0.70711, dz = (u + 1 - v - 0.5) * 0.70711, dw = (2 - u - v - 0.5) * 0.70711;
  if (n === 1) return bx ? dx : by ? dy : bz ? dz : dw;
  if (n === 3) return -(!bx ? dx : !by ? dy : !bz ? dz : dw);
  if (bx && by) return v - 0.5;
  if (bz && bw) return 0.5 - v;
  if (bx && bz) return u - 0.5;
  if (by && bw) return 0.5 - u;
  const up = mid > thr;
  if (bx) return up ? -Math.min(dy, dz) : Math.min(dx, dw);
  return up ? -Math.min(dx, dw) : Math.min(dy, dz);
}
// The came's segments in a module cell for one band (folio.js leadCell): corners cyclic 00, 10, 11, 01.
export function cameSegs(v, mid, thr) {
  const c = [[0, 0], [1, 0], [1, 1], [0, 1]], m = k => [(c[k][0] + c[(k + 1) % 4][0]) / 2, (c[k][1] + c[(k + 1) % 4][1]) / 2];
  const up = v.map(h => h > thr), n = up.filter(Boolean).length, segs = [];
  if (!n || n === 4) return segs;
  if (n === 2 && up[0] === up[2]) {
    for (let s = 0; s < 4; s++) if (up[s] !== (mid > thr)) segs.push([m((s + 3) % 4), m(s)]);
  } else segs.push([0, 1, 2, 3].filter(s => up[s] !== up[(s + 1) % 4]).map(m));
  return segs;
}

// The window at a W×H screen: map ↔ screen, and the glass at a screen point as folio.js's fgShade
// finds it (its band, whether it is a summit's red or a tarn's, how opalescent, how far from the came).
export function makeGlass(W, H, { km, n, reds, jewels }) {
  const { size, module: M, bands, ft } = MIRROR, C = size / 2, span = spanOf(W, H), kpx = span / H;
  const toMap = (px, py) => [C + (px - W / 2) * kpx, C + (H / 2 - py) * kpx];
  const toPx = (x, z) => [W / 2 + (x - C) / kpx, H / 2 - (z - C) / kpx];
  const cells = new Map();
  const feet = (x, z) => plateAt(km, n, x, z) / ft;
  function cell(i, j) {
    const key = i * 4096 + j;
    let e = cells.get(key);
    if (!e) {
      const ox = C + i * M, oz = C + j * M;
      e = { c: [feet(ox, oz), feet(ox + M, oz), feet(ox, oz + M), feet(ox + M, oz + M)], mid: feet(ox + M / 2, oz + M / 2) };
      cells.set(key, e);
    }
    return e;
  }
  const mpx = M / kpx, w = clamp(mpx * 0.09, 1.1, 2.2);
  function at(px, py) {
    const [x, z] = toMap(px, py), mx = (x - C) / M, mz = (z - C) / M, i = Math.floor(mx), j = Math.floor(mz);
    const { c, mid } = cell(i, j);
    let band = 0, came = 1e3;
    for (const t of bands) { const sd = fgMS(mx - i, mz - j, c, mid, t); band += sd < 0; came = Math.min(came, Math.abs(sd)); }
    let edge = came * M, glow = 0, opal = MIRROR.opal[band], glass = band;
    for (const r of reds) {
      const s = Math.max(Math.abs(x - r.c[0]) - r.h[0], Math.abs(z - r.c[1]) - r.h[1]);
      if (s > M) continue;
      edge = Math.min(edge, Math.abs(s));
      if (s < 0) { glow = 1; opal = MIRROR.redOpal; glass = 7; }
    }
    for (const t of jewels) {
      const s = Math.abs(x - t.p[0]) + Math.abs(z - t.p[1]) - Math.max(0.3, t.r * 1.1);
      if (s > M) continue;
      edge = Math.min(edge, Math.abs(s) * 0.70711);
      if (s < 0) { opal = MIRROR.tarnOpal; glass = 8; }
    }
    return { band, glow, opal, glass, came: edge / kpx };
  }
  return { span, kpx, mpx, w, toMap, toPx, cell, at };
}

// --- The climbs ---------------------------------------------------------------------------------------

// The 48 summits by the day they were climbed (outdoors/page/peaks.json, its hikes grouped by date):
// the order the safelight gathers in. The Presidentials, last climbed, complete it.
export const CLIMBS = Object.freeze([
  ['2021-07-24', ['Lafayette', 'Lincoln', 'Flume', 'Garfield', 'Liberty', 'South Twin', 'Bond', 'West Bond', 'Bondcliff', 'Galehead']],
  ['2024-05-25', ['North Tripyramid', 'Middle Tripyramid']],
  ['2024-06-15', ['Whiteface', 'Passaconaway']],
  ['2024-08-17', ['Hale']],
  ['2025-06-29', ['Tom', 'Field', 'Willey']],
  ['2025-07-06', ['Hancock', 'South Hancock']],
  ['2025-07-12', ['Carter Dome', 'Middle Carter', 'South Carter', 'Wildcat', 'Wildcat D']],
  ['2025-08-02', ['Osceola', 'East Osceola']],
  ['2025-08-16', ['North Twin']],
  ['2025-08-17', ['Zealand']],
  ['2025-10-04', ['Cannon']],
  ['2025-10-05', ['South Kinsman', 'North Kinsman']],
  ['2025-10-06', ['Moosilauke']],
  ['2025-11-21', ['Waumbek']],
  ['2026-05-17', ['Owl’s Head']],
  ['2026-05-23', ['Isolation']],
  ['2026-07-18', ['Cabot', 'Moriah']],
  ['2026-07-25', ['Carrigain', 'Tecumseh']],
  ['2026-08-01', ['Washington', 'Adams', 'Jefferson', 'Monroe', 'Madison', 'Eisenhower', 'Pierce', 'Jackson']],
].map(([date, peaks]) => Object.freeze({ date, peaks: Object.freeze(peaks) })));
export const climbOf = name => CLIMBS.findIndex(c => c.peaks.includes(name));
// When climb group g pools: 0 before, 1 once done.
export const climbAt = (P, g) => { const { t0, span, dur } = LENS.climb, t = t0 + span * g / (CLIMBS.length - 1); return S(t, t + dur, P); };

// --- The census: every light source on the window ----------------------------------------------------

// The lantern's light on the glass at (x, y) with the lamp at (lx, ly) (folio.js fgShade's).
// Its reach in a W×H frame at P (folio.js's ns): by day MIRROR.reach, by night as √area.
export const reachAt = (W, H, P = LENS.at) => MIRROR.reach * mix(1, Math.sqrt(W * H / MIRROR.area), nightAt(P));
const lightAt = (x, y, lx, ly, reach) => Math.exp(-(((x - lx) ** 2 + (y - ly) ** 2) / reach ** 2));
const K73 = F(7.3), K31 = F(3.1), T95 = F(0.95), T99 = F(0.99);

// What the window shows at a W×H screen, as sources. world: the plate's heights as the GPU has them
// (km, n: asGPU), folio.js's REDS and JEWELS, terrain-plan.js's HIKED (the order climbed).
//   seeds: folio.js's bubbles (a 7 px lattice, in the clear bands 0–2), each a ring of radius r
//     where the lattice's hash puts one and the glass there is the band (and red or not) it was drawn
//     for; under the came none shows. weight: the ring's area times its transmission (px²).
//   crowns: the came's crown, its bright line, where the lantern (on its path, at LENS.at) reaches it;
//     points every 3 px along the leading. weight: the crown's width (2w/7) times the length (px²).
//   summits: all 44 red glasses (on screen or not; the pools need every one): middle and half size
//     (px), share of the red glass's area, and climb group.
//   tarns: the jewels. lantern: its reflection, on the lens's path.
export function census(W, H, world) {
  const glass = makeGlass(W, H, world), { toPx, kpx, w } = glass;
  const [lx, ly] = lampAt(LENS.at).map((f, i) => f * (i ? H : W)), reach = reachAt(W, H);
  const seeds = [];
  for (let by = 0; by * 7 < H; by++) for (let bx = 0; bx * 7 < W; bx++) {
    for (let band = 0; band < 3; band++) for (let glow = 0; glow < 2; glow++) {
      const seed = F(F(band * K73) + F(glow * K31)), s3 = F(seed * 3);
      if (hash(F(bx + s3), F(by + s3)) < (band === 1 ? T95 : T99)) continue;
      const [ox, oy] = hash2(F(bx + seed), F(by + seed));
      const x = (bx + 0.5) * 7 + F(F(ox - 0.5) * 4), y = (by + 0.5) * 7 + F(F(oy - 0.5) * 4);
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const g = glass.at(x, y);
      if (g.band !== band || g.glow !== glow || g.came < w + 1) continue;
      const r = (0.7 + 0.9 * hash(F(bx + 5), F(by + 5))) * 0.7;
      seeds.push({ x, y, r, glass: g.glass, weight: (1 - g.opal) * 0.5 * 2 * Math.PI * r * 0.6 });
    }
  }
  // The came: each module cell on screen, each band's segments, a point every 3 px near the lantern.
  const crowns = [], M = MIRROR.module, C = MIRROR.size / 2;
  const [xa, za] = glass.toMap(0, H), [xb, zb] = glass.toMap(W, 0);
  for (let j = Math.floor((za - C) / M); j <= Math.floor((zb - C) / M); j++) for (let i = Math.floor((xa - C) / M); i <= Math.floor((xb - C) / M); i++) {
    const { c, mid } = glass.cell(i, j), v = [c[0], c[1], c[3], c[2]], seen = new Set();
    for (const t of MIRROR.bands) for (const [a, b] of cameSegs(v, mid, t)) {
      // Two bands with the same corners up share one lead line (the shader takes the nearest): count it once.
      if (seen.has(`${a}|${b}`) || seen.has(`${b}|${a}`)) continue;
      seen.add(`${a}|${b}`);
      const [x0, y0] = toPx(C + (i + a[0]) * M, C + (j + a[1]) * M), [x1, y1] = toPx(C + (i + b[0]) * M, C + (j + b[1]) * M);
      const len = Math.hypot(x1 - x0, y1 - y0), k = Math.max(1, Math.ceil(len / 3));
      for (let s = 0; s < k; s++) {
        const x = mix(x0, x1, (s + 0.5) / k), y = mix(y0, y1, (s + 0.5) / k);
        if (x < 0 || y < 0 || x >= W || y >= H || lightAt(x, y, lx, ly, reach) < 0.15) continue;
        crowns.push({ x, y, weight: 2 * w / 7 * len / k });
      }
    }
  }
  const area = world.reds.reduce((a, r) => a + r.h[0] * r.h[1], 0);
  const summits = world.reds.map((r, k) => {
    const [x, y] = toPx(r.c[0], r.c[1]);
    return { k, x, y, hx: r.h[0] / kpx, hy: r.h[1] / kpx, w: r.h[0] * r.h[1] / area, g: climbOf(world.hiked[r.order]), order: r.order };
  });
  const tarns = world.jewels.map(t => { const [x, y] = toPx(t.p[0], t.p[1]); return { x, y, r: Math.max(0.3, t.r * 1.1) / kpx, name: t.name }; })
    .filter(t => t.x >= 0 && t.y >= 0 && t.x < W && t.y < H);
  return { W, H, kv: kvOf(W, H), span: glass.span, came: w, lamp: [lx, ly], seeds, crowns, summits, tarns, lantern: { x: lx, y: ly } };
}

// --- The darkroom's motes, where the units land -------------------------------------------------------

// darkroom.js's glow and lamp bloom, and how much a mote may show over the text (drKeep; keep: the
// host's measured text box [x, y, w, h], or none for the band's column; 'all' for every mote, as the
// lens plans them: the band's box is not known until it is on screen, so the discs feed every mote and
// take their light at landing from the live drKeep, which is never more than 1).
export function glowAt(x, y, W, H) { const dx = (x - W / 2) / (0.6 * W), dy = (y + 0.1 * H) / (0.8 * H); return Math.exp(-2 * (dx * dx + dy * dy)); }
export function lampGlowAt(x, y, W, H) { const dx = (x - W / 2) / (0.6 * W), dy = (y + 0.1 * H) / (0.8 * H); return Math.exp(-14 * (dx * dx + dy * dy)); }
export function keepAt(x, y, r, W, H, keep) {
  if (keep === 'all') return 1;
  if (keep && keep[2] > 0) {
    const dx = Math.max(keep[0] - x, x - keep[0] - keep[2], 0), dy = Math.max(keep[1] - y, y - keep[1] - keep[3], 0);
    return S(16, 48, Math.hypot(dx, dy) - r);
  }
  return W >= H ? S(0.4, 0.5, x / W) : S(0.45, 0.58, y / H);
}
// A mote is visible from 2/255 up.
const SEEN = 2 / 255;
// The darkroom's dust at W×H (darkroom.js drCompose, DR_RICH): the beam's points, the near dust's
// discs, the tray's glints; each with its centre (its bob left out) and how bright it can be.
export function motes(W, H, keep) {
  const kd = Math.sqrt(Math.min(W, H) / 900), points = [], near = [], glints = [];
  for (let j = 0; j * 34 < H; j++) for (let i = 0; i * 34 < W; i++) {
    if (hash(i, j) <= F(0.9)) continue;
    const [hx, hy] = hash2(i, j), x = (i + 0.5 + (hx - 0.5) * 0.5) * 34, y = (j + 0.5 + (hy - 0.5) * 0.5) * 34;
    const a = 0.3 * glowAt(x, y, W, H) * keepAt(x, y, 3, W, H, keep);
    if (x < W && y < H && a >= SEEN) points.push({ x, y, a, tkind: 1, r: 0 });
  }
  const cn = 90 * kd;
  for (let j = 0; j * cn < H; j++) for (let i = 0; i * cn < W; i++) {
    const [hn] = hash2(F(i + F(71.3)), F(j + F(71.3)));
    if (hn <= F(0.9)) continue;
    const r = mix(5.3, 10.2, hash(F(i + F(5.3)), F(j + F(5.3)))) * kd, [ox, oy] = hash2(F(i + F(17.9)), F(j + F(17.9)));
    const x = (i + 0.5 + (ox - 0.5) * 0.6) * cn, y = (j + 0.5 + (oy - 0.5) * 0.6) * cn, g = glowAt(x, y, W, H);
    const a = Math.min(1.3, 0.25 * g * g * g * (7 / r) ** 2) * keepAt(x, y, r, W, H, keep);
    if (x < W && y < H && a >= SEEN) near.push({ x, y, a, tkind: 2, r });
  }
  const rg = Math.min(2.35 * kd, 5.1);
  for (let j = 0; j * 24 < H; j++) for (let i = 0; i * 24 < W; i++) {
    const [ox, oy] = hash2(F(i + F(5.7)), F(j + F(5.7))), x = (i + 0.5 + (ox - 0.5) * 0.55) * 24, y = (j + 0.5 + (oy - 0.5) * 0.55) * 24;
    const tg = S(0.66, 0.86, y / H);
    if (tg <= 0 || hash(F(i + F(9.1)), F(j + F(9.1))) <= F(0.35) || x >= W || y >= H) continue;
    const a = (0.55 + 0.45 * hash(F(i + F(3.3)), F(j + F(3.3)))) * tg * (0.4 + glowAt(x, y, W, H)) * 0.5 * keepAt(x, y, rg, W, H, keep);
    if (a >= SEEN) glints.push({ x, y, a, tkind: 3, r: rg });
  }
  const byA = (p, q) => q.a - p.a || p.y - q.y || p.x - q.x;
  return { points: points.sort(byA), near: near.sort(byA), glints: glints.sort(byA) };
}

// --- The selection: which sources become discs ---------------------------------------------------------

// Kinds of unit, and where each lands (tkind).
export const KIND = Object.freeze({ lantern: 0, summit: 1, tarn: 2, seed: 3, crown: 4 });
export const LANDS = Object.freeze({ fades: 0, point: 1, near: 2, glint: 3, pool: 4, lamp: 5 });

// The units for a W×H screen. The lantern, every summit, and every tarn on screen are kept; the seeds and crowns are thinned (Poisson-disk, brightest first under the
// lantern on its path) until their circles at LENS.at cover LENS.coverage of the frame, each one
// thinned away giving its light to the nearest kept. Then every visible mote of the darkroom is
// fed by the nearest unit not yet given one (or, when the units run out, by a seed that joins late, as
// a point in the sharp night photograph); the tarns go to the brightest glints on the tray; the summits
// pool into the safelight's glow; the lantern becomes its lamp.
export function select(W, H, cen, opts = {}) {
  const P = LENS.at, kv = kvOf(W, H), z = LENS.z.glass;
  const radius = (x, y, zz = z) => cocAt(P, zz, W, H, r2At(x, y, W, H)) / 2;
  const [lx, ly] = cen.lamp, reach = reachAt(W, H);
  const units = [];
  units.push({ kind: KIND.lantern, x: cen.lantern.x, y: cen.lantern.y, z: LENS.z.lantern, weight: 1, glass: -1, g: -1 });
  // Every summit, on screen or off: off it, its circle spills in once wider than its way to the edge,
  // and its pool is part of the safelight's glow.
  for (const s of cen.summits) units.push({ kind: KIND.summit, x: s.x, y: s.y, z, weight: s.w, glass: 7, g: s.g, k: s.k, share: s.w });
  for (const t of cen.tarns) units.push({ kind: KIND.tarn, x: t.x, y: t.y, z, weight: Math.PI * t.r * t.r, glass: 8, g: -1 });
  const fixed = units.length;
  // Seeds and crowns by how bright the lantern makes them (the dusk outside is nearly gone by then).
  const cands = [
    ...cen.seeds.map(s => ({ kind: KIND.seed, x: s.x, y: s.y, z, weight: s.weight, glass: s.glass, g: -1, r: s.r, score: s.weight * (0.02 + 0.17 * lightAt(s.x, s.y, lx, ly, reach)) })),
    ...cen.crowns.map(c => ({ kind: KIND.crown, x: c.x, y: c.y, z, weight: c.weight, glass: -1, g: -1, score: c.weight * 0.45 * (0.05 + 0.55 * lightAt(c.x, c.y, lx, ly, reach)) })),
  ].map((c, i) => ({ ...c, i })).sort((a, b) => b.score - a.score || a.i - b.i);
  const step = opts.step ?? 3, gw = Math.ceil(W / step), gh = Math.ceil(H / step);
  const rad = units.map(u => radius(u.x, u.y, u.z)), crad = cands.map(c => radius(c.x, c.y));
  function thin(dmin) {
    const keep = [], cell = Math.max(dmin, 1), grid = new Map(), key = (i, j) => i * 65536 + j;
    for (let k = 0; k < fixed; k++) if (units[k].kind !== KIND.lantern) {
      const id = key(Math.floor(units[k].x / cell), Math.floor(units[k].y / cell));
      (grid.get(id) || grid.set(id, []).get(id)).push(units[k]);
    }
    for (let n = 0; n < cands.length; n++) {
      const c = cands[n], ci = Math.floor(c.x / cell), cj = Math.floor(c.y / cell);
      let ok = true;
      for (let j = cj - 1; ok && j <= cj + 1; j++) for (let i = ci - 1; ok && i <= ci + 1; i++) {
        for (const o of grid.get(key(i, j)) || []) if ((o.x - c.x) ** 2 + (o.y - c.y) ** 2 < dmin * dmin) { ok = false; break; }
      }
      if (!ok) continue;
      keep.push(n);
      const id = key(ci, cj);
      (grid.get(id) || grid.set(id, []).get(id)).push(c);
    }
    return keep;
  }
  function coverage(keep) {
    const hit = new Uint8Array(gw * gh);
    const disc = (x, y, r) => {
      for (let j = Math.max(0, Math.floor((y - r) / step)); j <= Math.min(gh - 1, Math.floor((y + r) / step)); j++) {
        const py = (j + 0.5) * step, h = r * r - (py - y) ** 2;
        if (h < 0) continue;
        const s = Math.sqrt(h);
        for (let i = Math.max(0, Math.ceil((x - s) / step - 0.5)); i <= Math.min(gw - 1, Math.floor((x + s) / step - 0.5)); i++) hit[j * gw + i] = 1;
      }
    };
    units.forEach((u, k) => disc(u.x, u.y, rad[k]));
    for (const n of keep) disc(cands[n].x, cands[n].y, crad[n]);
    let s = 0;
    for (let k = 0; k < hit.length; k++) s += hit[k];
    return s / hit.length;
  }
  // Coverage falls as the spacing grows: bisect it onto the target.
  let lo = 0, hi = Math.hypot(W, H) / 4, keep, cov, dmin = 0;
  const full = coverage(thin(0));
  if (full > LENS.coverage) {
    for (let it = 0; it < 22; it++) {
      const m = (lo + hi) / 2, k = thin(m), c = coverage(k);
      if (c > LENS.coverage) lo = m; else hi = m;
    }
    const kl = thin(lo), kh = thin(hi), cl = coverage(kl), ch = coverage(kh);
    [keep, cov, dmin] = Math.abs(cl - LENS.coverage) <= Math.abs(ch - LENS.coverage) ? [kl, cl, lo] : [kh, ch, hi];
  } else { keep = thin(0); cov = full; }
  const kept = new Set(keep);
  for (const n of keep) units.push({ ...cands[n], merged: 1 });
  // Each source thinned away gives its light to the nearest kept seed, crown or tarn.
  const givers = units.filter(u => u.kind >= KIND.tarn), G = 48, ggrid = new Map(), gk = (i, j) => i * 65536 + j;
  for (const u of givers) { const id = gk(Math.floor(u.x / G), Math.floor(u.y / G)); (ggrid.get(id) || ggrid.set(id, []).get(id)).push(u); }
  for (let n = 0; n < cands.length; n++) {
    if (kept.has(n)) continue;
    const c = cands[n], ci = Math.floor(c.x / G), cj = Math.floor(c.y / G);
    let best = null, bd = Infinity;
    for (let ring = 1; ring < 64 && (!best || (ring - 1) * G < Math.sqrt(bd)); ring++) {
      for (let j = cj - ring; j <= cj + ring; j++) for (let i = ci - ring; i <= ci + ring; i++) {
        if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== ring - 1 && ring > 1) continue;
        for (const u of ggrid.get(gk(i, j)) || []) { const d = (u.x - c.x) ** 2 + (u.y - c.y) ** 2; if (d < bd) { bd = d; best = u; } }
      }
    }
    if (best) { best.weight += c.weight; best.merged = (best.merged || 1) + 1; }
  }
  // Where each lands.
  for (const u of units) { u.tx = u.x; u.ty = u.y; u.tkind = LANDS.fades; u.tr = 0; u.late = 0; }
  const top = LENS.lamp.top;
  for (const u of units) {
    if (u.kind === KIND.summit) { u.tkind = LANDS.pool; u.tx = top[0] * W; u.ty = top[1] * H; u.tr = u.share; }
    if (u.kind === KIND.lantern) { u.tkind = LANDS.lamp; u.tx = top[0] * W; u.ty = top[1] * H; }
  }
  const dust = motes(W, H, opts.keep);
  const feeders = units.filter(u => u.kind === KIND.seed || u.kind === KIND.crown);
  const spare = cen.seeds.map((s, i) => ({ s, i })).filter(({ s }) => !feeders.some(u => u.kind === KIND.seed && u.x === s.x && u.y === s.y));
  const used = new Set(), usedSpare = new Set();
  let late = 0;
  for (const m of [...dust.points, ...dust.near].sort((p, q) => q.a - p.a || p.y - q.y || p.x - q.x)) {
    let best = -1, bd = Infinity;
    feeders.forEach((u, k) => { if (used.has(k)) return; const d = (u.x - m.x) ** 2 + (u.y - m.y) ** 2; if (d < bd) { bd = d; best = k; } });
    let u;
    if (best >= 0) { used.add(best); u = feeders[best]; }
    else {
      spare.forEach(({ s }, k) => { if (usedSpare.has(k)) return; const d = (s.x - m.x) ** 2 + (s.y - m.y) ** 2; if (d < bd) { bd = d; best = k; } });
      if (best < 0) continue;
      usedSpare.add(best);
      const s = spare[best].s;
      u = { kind: KIND.seed, x: s.x, y: s.y, z, weight: s.weight, glass: s.glass, g: -1, r: s.r, late: 1, merged: 1 };
      units.push(u); late++;
    }
    Object.assign(u, { tx: m.x, ty: m.y, tkind: m.tkind, tr: m.r });
  }
  // The tarns to the brightest glints, nearest first.
  const tarns = units.filter(u => u.kind === KIND.tarn), glints = dust.glints.slice(0, tarns.length), pairs = [];
  tarns.forEach((t, a) => glints.forEach((g, b) => pairs.push([(t.x - g.x) ** 2 + (t.y - g.y) ** 2, a, b])));
  pairs.sort((p, q) => p[0] - q[0] || p[1] - q[1] || p[2] - q[2]);
  const ta = new Set(), gb = new Set();
  for (const [, a, b] of pairs) if (!ta.has(a) && !gb.has(b)) { ta.add(a); gb.add(b); Object.assign(tarns[a], { tx: glints[b].x, ty: glints[b].y, tkind: LANDS.glint, tr: glints[b].r }); }
  const fed = units.filter(u => u.tkind === LANDS.point || u.tkind === LANDS.near).length;
  return {
    W, H, kv, dmin, coverage: cov, units: units.map(({ kind, x, y, z: zz, weight, glass, g, tx, ty, tkind, tr, late: l, r }) => ({ kind, x, y, z: zz, weight, glass, g, tx, ty, tkind, tr, late: l, r: r || 0 })),
    stats: { seeds: cen.seeds.length, crowns: cen.crowns.length, candidates: cands.length, kept: keep.length, late, fed, points: dust.points.length, near: dust.near.length, glints: dust.glints.length, tarnsToGlints: ta.size },
  };
}

// The units as float texels, three a unit (one row each): [x, y, z, kind], [weight, glass, climb group,
// late], [landing x, y, kind, radius or share].
export function planTexels(sel) {
  const n = sel.units.length, data = new Float32Array(12 * n);
  sel.units.forEach((u, k) => data.set([u.x, u.y, u.z, u.kind, u.weight, u.glass, u.g, u.late, u.tx, u.ty, u.tkind, u.tr], 12 * k));
  return { data, width: 3, height: n };
}

// --- The landing -----------------------------------------------------------------------------------------

// The safelight as the summits pool into it, at P and screen point (x, y) (linear, added over the
// darkroom's black): each summit's red, as its climb comes round, widens and rises to the lamp above the
// frame, its light growing to its share of the glow; the lantern widens into the lamp's bloom and turns
// safelight red. Once every climb is done (P ≥ 0.985) the sum is darkroom.js's drLight less its black,
// exactly: each pool is then the glow itself times its share, and the shares sum to 1.
// A pool's width (px) toward σ, and its light's share of its glow's, a fraction u of the way.
export function poolWidth(u, sg) { const { s0, grow } = LENS.pool; return s0 * (sg / s0) ** (u ** grow); }
export function poolGain(u) { const v = Math.min(1, u / LENS.pool.swell); return u * v * v; }

export function poolsAt(P, x, y, W, H, summits) {
  const { glow, lamp, red, lampAmp, path } = LENS.pool, [tx, ty] = [LENS.lamp.top[0] * W, LENS.lamp.top[1] * H];
  const gx = glow[0] * W, gy = glow[1] * H, out = [0, 0, 0];
  const add = (a, mx, my, sx, sy, c0, c1, u) => {
    const e = a * Math.exp(-((x - mx) ** 2 / (2 * sx * sx) + (y - my) ** 2 / (2 * sy * sy)));
    for (let i = 0; i < 3; i++) out[i] += e * mix(c0[i], c1[i], u);
  };
  for (const s of summits) {
    const u = climbAt(P, s.g);
    if (u <= 0) continue;
    const sx = poolWidth(u, gx), sy = poolWidth(u, gy), m = u ** path;
    add(red * s.w * (gx * gy) / (sx * sy) * poolGain(u), mix(s.x, tx, m), mix(s.y, ty, m), sx, sy, MIRROR.redTint, MIRROR.drRed, u);
  }
  const u = S(...LENS.rise, P);
  if (u > 0) {
    const lx = lamp[0] * W, ly = lamp[1] * H, sx = poolWidth(u, lx), sy = poolWidth(u, ly), [fx, fy] = lampAt(P);
    add(lampAmp * (lx * ly) / (sx * sy) * poolGain(u), fx * W, fy * H, sx, sy, MIRROR.lantern, MIRROR.drLamp, u);
  }
  return out;
}

// The summits' pools at P as the ground draws them (glsl/lens.js lnPools): the ones under way, two
// texels each into out (row i: [centre x, y, 1/2σx², 1/2σy²], [light r, g, b, glow]), at screen
// coordinates (the plan's are the seam region's, from ox, oy); those done are counted in done, their
// share of the glow, which the ground draws as the glow itself. The lantern's pool the ground works out
// for itself. With the darkroom's black and the lantern's pool added, the same light as poolsAt.
export function poolTexels(P, summits, ox, oy, W, H, out) {
  const { glow, red, path } = LENS.pool, tx = LENS.lamp.top[0] * W, ty = LENS.lamp.top[1] * H;
  const gx = glow[0] * W, gy = glow[1] * H, c0 = MIRROR.redTint, c1 = MIRROR.drRed;
  let n = 0, done = 0;
  for (const s of summits) {
    const u = climbAt(P, s.g);
    if (u >= 1) { done += s.w; continue; }
    if (u <= 0) continue;
    const sx = poolWidth(u, gx), sy = poolWidth(u, gy), m = u ** path;
    const a = s.w * (gx * gy) / (sx * sy) * poolGain(u), o = 8 * n++;
    out[o] = mix(ox + s.x, tx, m); out[o + 1] = mix(oy + s.y, ty, m);
    out[o + 2] = 1 / (2 * sx * sx); out[o + 3] = 1 / (2 * sy * sy);
    for (let i = 0; i < 3; i++) out[o + 4 + i] = red * a * mix(c0[i], c1[i], u);
    out[o + 7] = a;
  }
  return { n, done };
}

// The band's heading and prints surfacing (P 1.08 → 1.195): they sit at the glass's distance, and focus
// comes back from the room to them at f/2, the centre first (r2: the print's place, the corner being 1).
// The circle of confusion (CSS px); 0 from 1.195.
export function bandCoC(P, r2, W, H) {
  const u = S(LENS.surface[0], LENS.surface[1] - 0.025 * (1 - r2), P), s = 1 / mix(1 / LENS.z.room, 1 / LENS.z.glass, u);
  return u >= 1 ? 0 : coc(LENS.z.glass, s, 2, kvOf(W, H), r2);
}
