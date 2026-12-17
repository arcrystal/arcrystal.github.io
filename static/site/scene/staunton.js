// One tournament Staunton set for the passage, the 3D board and the replay sprite.
// The turned bodies share a meridian. The horse has a separate side profile and a carved cross-section.
//   World units: a square is 1; the board's top is y = 0; files run along x (a … h, −3.5 … 3.5), ranks
// along z (rank 1 nearest the camera, at z = 3.5).

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };

// ---- the sprite's units → the world --------------------------------------------------------------
// The sprite draws a piece in a 45-unit square, its foot at y = 43.5, its axis at x = 22.5. Turned, it is
// drawn a little wider and taller than the diagram's glyph (a Staunton king stands about 1.2 squares).
export const SQ = 45, AXIS = 22.5, FOOT = 43.5, SR = 1.27, SY = 1.42;
export const toR = x => (x - AXIS) / SQ * SR;
export const toY = y => (FOOT - y) / SQ * SY;
export const fromY = yw => FOOT - yw * SQ / SY;
export const fromR = rw => AXIS + rw * SQ / SR;
export const TYPES = 'KQBNRP';   // a piece's type is its index here

// A meridian runs from the underside of the foot up the right-hand side. Each
// segment contains an endpoint, or two cubic controls and an endpoint. Reflect
// it back down the other side to give both the lathe and the SVG a single path.
function turnedPath(segments) {
  const point = ([r, y], side) => `${+(AXIS + side * r).toFixed(3)} ${+y.toFixed(3)}`;
  const path = ['M' + point([0, FOOT], 1)];
  const reversed = [];
  let start = [0, FOOT];
  for (const segment of segments) {
    const end = segment.slice(-2);
    if (segment.length === 2) {
      path.push('L' + point(end, 1));
      reversed.push('L' + point(start, -1));
    } else {
      const a = segment.slice(0, 2), b = segment.slice(2, 4);
      path.push('C' + [a, b, end].map(p => point(p, 1)).join(' '));
      reversed.push('C' + [b, a, start].map(p => point(p, -1)).join(' '));
    }
    start = end;
  }
  path.push('L' + point(start, -1), ...reversed.reverse(), 'Z');
  return path.join(' ');
}

// One weighted foot, a single turned bead and a short plinth. The widths are
// scaled per piece, leaving room around neighboring pieces on a crowded rank.
function foot(width) {
  return [
    [width - .8, 43.5], [width - .2, 43.5, width, 43.2, width, 42.7],
    [width, 41.8], [width, 40.6, width - .65, 40.05, width - 1.65, 39.65],
    [width - 2.7, 39.22], [width - 2.95, 39.11, width - 3.05, 38.9, width - 3.05, 38.55],
    [width - 3.05, 38.2], [width - 3.05, 37.75, width - 3.35, 37.45, width - 3.85, 37.32],
  ];
}

const king = turnedPath([...foot(12.1),
  [7.1,36.6, 3.95,30.8, 3.75,22.0], [3.75,20.85],
  [3.8,20.4, 6.55,20.4, 6.75,19.65], [6.75,19.3],
  [6.55,18.6, 4.75,18.25, 4.25,18.0],
  [4.15,16.0, 6.2,15.1, 7.25,13.45],
  [7.7,12.65, 7.1,11.65, 6.25,11.15],
  [4.45,10.2, 2.45,10.0, 1.65,9.4], [1.45,8.05],
]);
const queen = turnedPath([...foot(11.65),
  [6.6,36.3, 3.60,30.0, 3.5,22.55], [3.55,21.3],
  [3.65,20.75, 6.35,20.75, 6.6,20.0], [6.6,19.65],
  [6.5,18.95, 4.45,18.66, 4.0,18.35],
  [3.95,16.05, 6.3,13.65, 7.45,12.35], [7.48,11.9],
  [7.1,11.5, 4.1,11.65, 2.25,10.6],
  [1.4,10.15, 1.05,9.7, 1.15,9.2],
  [3.05,8.65, 2.60,5.8, 0,5.8],
]);
const bishop = turnedPath([...foot(10.6),
  [5.6,36.8, 3.1,31.65, 2.95,26.8],
  [3.0,26.3, 5.9,26.4, 6.05,25.4], [6.05,25.15],
  [6.0,24.55, 3.7,24.25, 3.25,23.85],
  [3.1,23.1, 6.1,21.65, 6.15,18.85],
  [6.15,15.65, 3.4,13.75, .95,12.05],
  [2.35,11.20, 1.45,9.46, 0,9.46],
]);
const rook = turnedPath([...foot(11.3),
  [6.25,35.85, 5.45,30.45, 5.70,25.45],
  [5.8,24.25, 7.65,23.25, 8.25,22.65],
  [8.6,22.3, 8.75,22.0, 8.75,21.4], [8.75,15.9],
  [8.75,15.65, 8.6,15.5, 8.35,15.5],
]);
const pawn = turnedPath([...foot(8.95),
  [4.25,36.2, 2.75,32.85, 2.65,30.1],
  [2.6,29.55, 4.65,29.35, 5.05,28.8],
  [5.5,27.9, 3.45,27.55, 2.05,27.1],
  [1.9,26.95, 1.95,26.6, 2.16,26.5],
  [5.95,24.05, 4.15,19, 0,19],
]);
const knightBase = turnedPath([...foot(11.25),
  [7.15,36.85, 7.6,36.55, 7.85,36.25],
  [8.15,35.9, 7.85,35.55, 7.5,35.45],
]);
// The throat is deliberately open. It separates the lower jaw from the arch of
// the neck at a 24-pixel diagram size and midway through the ink's collection.
const horse = `M14.85 36.1
  C13.2 35.15 12.25 33.92 12.25 32.65
  C12.5 30.42 13.35 28.35 13.52 25.7
  C13.95 20.68 15.55 16.45 19.05 14.15
  L19.02 11.6 L21.63 13.05 L23.33 10.4
  C24.34 11.25 24.95 12.85 24.75 14.16
  C27.55 14.65 28.85 16.0 30.05 17.72
  L35.28 21.62 C36.35 22.35 36.72 23.25 36.04 24.32
  L35.33 25.4 C34.78 26.15 33.72 26.32 32.85 25.93
  L29.52 24.44 C27.78 25.47 26.02 25.65 24.65 24.95
  C23.1 27.45 24.2 30.25 26.85 32.65
  C28.15 33.72 29.25 34.77 29.58 36.1 Z`.replace(/\s+/g, ' ');
export const PATHS = Object.freeze({ K: king, Q: queen, B: bishop, N: knightBase + ' ' + horse, R: rook, P: pawn });

// ---- reading a path --------------------------------------------------------------------------------
// The sprite's paths use absolute M, L, C, H, V and Z: each subpath becomes a polygon (curves flattened).
export function parsePath(d, steps = 16) {
  const tok = d.match(/[MLCHVZmlchvz]|-?\d*\.?\d+(?:e-?\d+)?/g) || [];
  const polys = [];
  let i = 0, cmd = '', poly = null, x = 0, y = 0;
  const num = () => parseFloat(tok[i++]);
  while (i < tok.length) {
    if (/[A-Za-z]/.test(tok[i])) cmd = tok[i++];
    if (cmd === 'Z' || cmd === 'z') { if (poly) polys.push(poly); poly = null; continue; }
    if (cmd === 'M') { if (poly) polys.push(poly); x = num(); y = num(); poly = [[x, y]]; cmd = 'L'; continue; }
    if (cmd === 'L') { x = num(); y = num(); poly.push([x, y]); continue; }
    if (cmd === 'H') { x = num(); poly.push([x, y]); continue; }
    if (cmd === 'V') { y = num(); poly.push([x, y]); continue; }
    if (cmd === 'C') {
      const [x1, y1, x2, y2, x3, y3] = [num(), num(), num(), num(), num(), num()];
      for (let k = 1; k <= steps; k++) {
        const t = k / steps, s = 1 - t;
        poly.push([s * s * s * x + 3 * s * s * t * x1 + 3 * s * t * t * x2 + t * t * t * x3, s * s * s * y + 3 * s * s * t * y1 + 3 * s * t * t * y2 + t * t * t * y3]);
      }
      x = x3; y = y3;
      continue;
    }
    throw new Error(`staunton: path command ${cmd} not read`);
  }
  if (poly) polys.push(poly);
  return polys;
}
// Where a horizontal line at y crosses the polygons' edges, left to right (each edge counts on
// [lower, upper), so a vertex is crossed once).
export function crossings(polys, y) {
  const xs = [];
  for (const p of polys) for (let k = 0; k < p.length; k++) {
    const [x0, y0] = p[k], [x1, y1] = p[(k + 1) % p.length];
    if ((y0 <= y && y < y1) || (y1 <= y && y < y0)) xs.push(x0 + (y - y0) / (y1 - y0) * (x1 - x0));
  }
  return xs.sort((a, b) => a - b);
}
// The silhouette's reach from the axis at height y (sprite units): its outermost edge either side.
export function halfWidth(polys, y) {
  const xs = crossings(polys, y);
  return xs.length < 2 ? 0 : Math.max(AXIS - xs[0], xs[xs.length - 1] - AXIS, 0);
}
// A polygon's area (shoelace), for the tests.
export const area = polys => polys.reduce((a, p) => a + Math.abs(p.reduce((s, [x0, y0], k) => { const [x1, y1] = p[(k + 1) % p.length]; return s + x0 * y1 - x1 * y0; }, 0)) / 2, 0);

// ---- the fields --------------------------------------------------------------------------------------
// A profile's half plane: r 0 … w·cell, y y0 … y0 + h·cell (row 0 the lowest). The knight's head: x
// x0 … x0 + w·cell across its face. Square cells, so the transform's distances are true distances.
export const PROF = Object.freeze({ cell: 0.0014, w: 328, h: 1000, y0: -0.02 });
export const HEAD = Object.freeze({ cell: 0.0014, w: 657, h: 1000, x0: -0.46, y0: -0.02 });
export const LAYERS = 'KQBNRP';   // the profiles' layers (N: the knight's turned base)

// Profiles use the separable squared Euclidean distance transform of
// Felzenszwalb and Huttenlocher. In each row or column, v holds the
// parabolas on the lower envelope and zs their interval boundaries.
function distances(mask, w, h) {
  const INF = 1e20, n = Math.max(w, h), f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), zs = new Float64Array(n + 1);
  const g = new Float64Array(w * h);
  const pass = len => {
    let k = 0; v[0] = 0; zs[0] = -INF; zs[1] = INF;
    const cross = (q, p) => ((f[q] + q * q) - (f[p] + p * p)) / (2 * q - 2 * p);
    for (let q = 1; q < len; q++) {
      let s = cross(q, v[k]);
      while (s <= zs[k]) { k--; s = cross(q, v[k]); }
      k++; v[k] = q; zs[k] = s; zs[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < len; q++) { while (zs[k + 1] < q) k++; const p = v[k]; d[q] = (q - p) * (q - p) + f[p]; }
  };
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = mask[y * w + x] ? 0 : INF;
    pass(h);
    for (let y = 0; y < h; y++) g[y * w + x] = d[y];
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = g[y * w + x];
    pass(w);
    for (let x = 0; x < w; x++) g[y * w + x] = Math.sqrt(d[x]);
  }
  return g;
}

// A mask's signed distance, world units: negative inside. (Cell centres: half a cell to the edge between.)
export function signedField(mask, w, h, cell) {
  const inv = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) inv[i] = mask[i] ? 0 : 1;
  const dout = distances(mask, w, h), din = distances(inv, w, h), out = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) out[i] = mask[i] ? -(din[i] - 0.5) * cell : (dout[i] - 0.5) * cell;
  return out;
}
// The polygons that make a piece's turned body: all of a path but the knight's, whose first subpath is its
// base (its head is the second).
export const bodyOf = type => { const polys = parsePath(PATHS[type]); return type === 'N' ? polys.slice(0, 1) : polys; };
export const headOf = () => parsePath(PATHS.N).slice(1);
// Replace the raster distance near a surface with distance to the original vector
// edges. Half-cell rounding is useful in the empty region, but on a polished
// bevel its variation between neighboring rows produces a comb of highlights.
function polishField(field, P, segments) {
  const { w, h, cell, y0 } = P, x0 = P.x0 || 0, reach = .086;
  const exact = new Float32Array(w * h).fill(reach * reach);
  for (const [[ax, ay], [bx, by]] of segments) {
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
    if (len2 < 1e-15) continue;
    const col0 = Math.max(0, Math.floor((Math.min(ax, bx) - reach - x0) / cell));
    const col1 = Math.min(w - 1, Math.ceil((Math.max(ax, bx) + reach - x0) / cell));
    const row0 = Math.max(0, Math.floor((Math.min(ay, by) - reach - y0) / cell));
    const row1 = Math.min(h - 1, Math.ceil((Math.max(ay, by) + reach - y0) / cell));
    for (let j = row0; j <= row1; j++) {
      const y = y0 + (j + .5) * cell - ay;
      for (let i = col0; i <= col1; i++) {
        const x = x0 + (i + .5) * cell - ax;
        const t = clamp((x * dx + y * dy) / len2, 0, 1);
        const ux = x - dx * t, uy = y - dy * t, k = j * w + i;
        exact[k] = Math.min(exact[k], ux * ux + uy * uy);
      }
    }
  }
  for (let k = 0; k < field.length; k++) {
    const d = Math.sqrt(exact[k]), weight = smooth((reach - d) / .058);
    field[k] += weight * (Math.sign(field[k]) * d - field[k]);
  }
  return field;
}
// The outer envelope of a horizontal slice is linear between successive
// path vertices. Take its one-sided limits too, so horizontal ledges and
// crowns stay sharp. The cap extends through the axis of revolution.
function turnedContour(polys) {
  const rows = Array.from(new Set(polys.flat().map(p => p[1]))).sort((a, b) => b - a);
  const contour = [[-.05, toY(rows[0])]];
  for (let i = 1; i < rows.length; i++) {
    const lo = rows[i - 1], hi = rows[i], step = (lo - hi) * 1e-6;
    for (const [y, sample] of [[lo, lo - step], [hi, hi + step]]) {
      contour.push([halfWidth(polys, sample) * SR / SQ, toY(y)]);
    }
  }
  contour.push([-.05, toY(rows.at(-1))]);
  return contour.slice(1).map((end, i) => [contour[i], end]);
}
// A turned profile's signed distance over its half plane.
export function profileField(polys, P = PROF) {
  const { w, h, cell, y0 } = P, mask = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) {
    const yw = y0 + (j + 0.5) * cell, R = yw <= 0 ? 0 : toR(AXIS + halfWidth(polys, fromY(yw)));
    for (let i = 0; i < w; i++) mask[j * w + i] = (i + 0.5) * cell < R ? 1 : 0;
  }
  return polishField(signedField(mask, w, h, cell), P, turnedContour(polys));
}
// The knight's head: its silhouette's signed distance over its face (even–odd inside).
export function headField(polys = headOf(), H = HEAD) {
  const { w, h, cell, x0, y0 } = H, mask = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) {
    const yw = y0 + (j + 0.5) * cell;
    if (yw <= 0) continue;
    const xs = crossings(polys, fromY(yw));
    for (let i = 0; i < w; i++) {
      const xs_ = fromR(x0 + (i + 0.5) * cell);
      let n = 0;
      for (const x of xs) if (x < xs_) n++;
      mask[j * w + i] = n & 1;
    }
  }
  const segments = polys.flatMap(poly => poly.map(([x, y], i) => {
    const [xx, yy] = poly[(i + 1) % poly.length];
    return [[toR(x), toY(y)], [toR(xx), toY(yy)]];
  }));
  return polishField(signedField(mask, w, h, cell), H, segments);
}

// Both the passage mesh and the live board sample this half-thickness along
// the knight's silhouette.
export function knightHalfThickness(x,y){
  const g=(cx,cy,sx,sy)=>Math.exp(-.5*(((x-cx)/sx)**2+((y-cy)/sy)**2));
  const neck=.080*g(-.105,.405,.175,.255);
  const cheek=.067*g(.075,.755,.125,.115);
  const muzzle=.037*g(.300,.625,.105,.067);
  const brow=.021*g(.095,.875,.100,.060);
  const mane=.022*g(-.270,.620,.055,.220);
  // Small, deliberately placed recesses articulate the eye and nostril;
  // there is no texture/noise displacement across the rest of the face.
  const eye=.009*g(.160,.815,.026,.021);
  const nostril=.006*g(.349,.607,.022,.014);
  const ears=1-.24*smooth((y-.93)/.12);
  return Math.max(.036,(.046+neck+cheek+muzzle+brow+mane-eye-nostril)*ears);
}

// The knight's head stores silhouette distance and smooth anatomical thickness.
export function sculptedHeadField() {
  const d = headField(), field = new Float32Array(d.length * 2);
  for (let row = 0; row < HEAD.h; row++) {
    const y = HEAD.y0 + (row + .5) * HEAD.cell;
    for (let col = 0; col < HEAD.w; col++) {
      const k = row * HEAD.w + col;
      field[2 * k] = d[k];
      field[2 * k + 1] = knightHalfThickness(HEAD.x0 + (col + .5) * HEAD.cell,y);
    }
  }
  return field;
}

// All non-lathed features are expressed once in square units for the GPU,
// the passage meshes and tools/site/staunton_sprite.mjs.
export const DETAIL = Object.freeze({
  cross: [.5 * (toY(5.1) + toY(6.5)), toR(26.2), toY(42.8), toY(42.72),
    toY(2.79), toR(23.43), toR(23.38), toY(8.4), .039],
  tines: [toR(30.3), toY(9.7), .023, toR(29.92), toY(12.0)],
  slit: [toR(21.5), toY(20.2), toR(28.9), toY(13.95), .029],
  crenel: [.114, .095, toR(31.25)],
});
// How tall each piece stands (for the camera and the dirty rectangles).
export const TALL = Object.freeze({ K: toY(2.79), Q: toY(5.8), B: toY(9.46), N: toY(10.4), R: toY(15.5), P: toY(19) });

// ---- the position ---------------------------------------------------------------------------------
export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';
export const FILES = 'abcdefgh';
export const squareOf = (file, rank) => `${FILES[file]}${rank}`;
export const worldOf = (file, rank) => [file - 3.5, 4.5 - rank];
// The 32 pieces at the start, in the order a FEN is read (rank 8 first): each keeps its slot all game.
// A knight faces the middle of the board (spin 0: toward +x).
export function startSlots(fen = START) {
  const out = [];
  fen.split('/').forEach((row, r) => {
    let f = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) { f += Number(ch); continue; }
      const rank = 8 - r, [x, z] = worldOf(f, rank), type = TYPES.indexOf(ch.toUpperCase());
      out.push({ type, black: ch === ch.toLowerCase(), file: f, rank, x, z, lift: 0, melt: 0, spin: type === 3 && f >= 4 ? Math.PI : 0 });
      f++;
    }
  });
  return out;
}

// ---- the Scotch, as a function of time -------------------------------------------------------------
// The homepage's game: a lead, each ply in turn (the piece glides, a knight leaps; a piece taken melts into
// a pool of ink that soaks away), a rest, and then the game runs back to the start (the pools gather and
// stand up again) and plays once more. t in ms.
export const PLIES = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'd2d4', 'e5d4', 'f3d4'];
export const SCOTCH = Object.freeze({ lead: 700, ply: 900, move: 520, melt: 1100, rest: 2600, back: 1200 });
export const scotchPeriod = (n = PLIES.length) => SCOTCH.lead + n * SCOTCH.ply + SCOTCH.rest + SCOTCH.back;
const fileOf = sq => FILES.indexOf(sq[0]), rankOf = sq => Number(sq[1]);
// The slots at time t; marks: the last move's squares and how long ago it landed (ms), for its wash.
// moving: whether any piece is between squares (or melting) now.
export function scotchAt(t, plies = PLIES) {
  const S = SCOTCH, n = plies.length, period = scotchPeriod(n);
  t = ((t % period) + period) % period;
  const slots = startSlots(), at = new Map(slots.map((s, i) => [squareOf(s.file, s.rank), i]));
  let marks = null, moving = false;
  for (let k = 0; k < n; k++) {
    const t0 = S.lead + k * S.ply;
    if (t < t0) break;
    const from = plies[k].slice(0, 2), to = plies[k].slice(2, 4), i = at.get(from), j = at.get(to);
    const u = clamp((t - t0) / S.move), e = smooth(u), s = slots[i];
    const [x0, z0] = worldOf(fileOf(from), rankOf(from)), [x1, z1] = worldOf(fileOf(to), rankOf(to));
    s.x = x0 + (x1 - x0) * e; s.z = z0 + (z1 - z0) * e;
    s.lift = (s.type === 3 ? 0.62 : 0.07) * Math.sin(Math.PI * u);
    if (u < 1) moving = true;
    if (j !== undefined) {
      // (Taken as the mover lands; it melts, then its pool soaks away: melt 0 → 1 → 2.)
      const m = clamp((t - t0 - S.move * 0.75) / S.melt) * 2;
      slots[j].melt = m;
      if (m > 0 && m < 2) moving = true;
    }
    if (u >= 1) { at.delete(from); at.set(to, i); s.file = fileOf(to); s.rank = rankOf(to); }
    marks = { from, to, age: Math.max(0, t - t0 - S.move) };
  }
  const tb = S.lead + n * S.ply + S.rest;
  if (t > tb) {
    // Back to the start, together.
    const u = clamp((t - tb) / S.back), e = smooth(u), home = startSlots();
    slots.forEach((s, i) => {
      // (Only the pieces that are away from home travel, and those lift a little as they go.)
      const h = home[i], away = Math.hypot(h.x - s.x, h.z - s.z);
      if (!away && !s.melt) return;
      s.x += (h.x - s.x) * e; s.z += (h.z - s.z) * e; s.melt *= 1 - e;
      s.lift = away ? 0.06 * Math.sin(Math.PI * u) : 0;
      if (u >= 1) { s.x = h.x; s.z = h.z; s.file = h.file; s.rank = h.rank; s.lift = 0; }
    });
    if (u < 1) moving = true;
    marks = marks && u < 0.5 ? { ...marks, age: marks.age + 1e6 } : null;
  }
  return { slots, marks, moving };
}
// When the game has been played out (its last piece taken has soaked away), and the position it then rests
// in (with motion paused, and as the DOM's board shows it).
export const builtAt = (n = PLIES.length) => SCOTCH.lead + (n - 1) * SCOTCH.ply + SCOTCH.move * 0.75 + SCOTCH.melt + 40;
export const scotchBuilt = (plies = PLIES) => scotchAt(builtAt(plies.length), plies);

// ---- the camera -------------------------------------------------------------------------------------
// The board's picture (board3d.js) reaches this share of its box past each side, so its shadow on the page
// fades out inside it.
export const MARGIN = 0.16;
// The board, its frame and its slab (world units), and the tallest a piece stands.
export const BOARD = Object.freeze({ half: 4, frame: 0.42, slab: 0.22, top: TALL.K });
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const addS = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
// From White's side, looking down at elev (radians above the board), with a vertical field of view fov.
// eye, right, up, fwd: the camera; tanY: tan(fov / 2); aspect: width over height.
export function cameraAt(target, dist, elev, fov, aspect) {
  const back = [0, Math.sin(elev), Math.cos(elev)];
  return { eye: addS(target, back, dist), right: [1, 0, 0], up: [0, Math.cos(elev), -Math.sin(elev)], fwd: [0, -Math.sin(elev), -Math.cos(elev)], tanY: Math.tan(fov / 2), aspect, target, dist, elev };
}
// A point's place on the view: −1 … 1 across and up.
export function project(cam, p) {
  const v = sub(p, cam.eye), z = dot(v, cam.fwd);
  return [dot(v, cam.right) / (z * cam.tanY * cam.aspect), dot(v, cam.up) / (z * cam.tanY), z];
}
// What the view must hold: the frame's corners, top and foot, and the far ranks' tallest pieces.
export function framePoints() {
  const E = BOARD.half + BOARD.frame, pts = [];
  for (const x of [-E, E]) for (const z of [-E, E]) pts.push([x, 0, z], [x, -BOARD.slab, z]);
  for (const x of [-3.5, -0.5, 0.5, 3.5]) for (const z of [-3.5, -2.5]) pts.push([x, BOARD.top, z]);
  return pts;
}
// The camera that holds the board in a view of this aspect, a margin round it (a share of the view).
export function frameCamera(aspect, { elev = 0.9, fov = 0.42, margin = 0.04 } = {}) {
  let target = [0, 0.25, 0], dist = 22, cam = null;
  const pts = framePoints();
  for (let it = 0; it < 24; it++) {
    cam = cameraAt(target, dist, elev, fov, aspect);
    const q = pts.map(p => project(cam, p));
    const x0 = Math.min(...q.map(v => v[0])), x1 = Math.max(...q.map(v => v[0]));
    const y0 = Math.min(...q.map(v => v[1])), y1 = Math.max(...q.map(v => v[1]));
    const zc = q.reduce((s, v) => s + v[2], 0) / q.length;
    // Centre it, then bring it to the margin.
    target = addS(addS(target, cam.up, (y0 + y1) / 2 * zc * cam.tanY), cam.right, (x0 + x1) / 2 * zc * cam.tanY * aspect);
    const span = Math.max((x1 - x0) / 2, (y1 - y0) / 2) / (1 - margin);
    dist = Math.max(4, dist * (1 + (span - 1) * 0.9));
  }
  return cameraAt(target, dist, elev, fov, aspect);
}
