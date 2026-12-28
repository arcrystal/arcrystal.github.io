// The live set is specified by silhouettes in 45-unit diagram space. Turn those
// paths into deformable surfaces, one mesh per role, in board-square units.
import { DETAIL, PATHS, TALL, knightHalfThickness, parsePath, toR, toY } from '../staunton.js';

const TAU = 2 * Math.PI;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const polar = (r, y, theta) => [r * Math.cos(theta), y, r * Math.sin(theta)];

export function sculpt(type, close = false) {
  const pawn = type === 'P';
  const points = [], indices = [];
  const height = TALL[type];
  const vertex = (x, y, z) => points.push(x, y, z, 0, 0, 0) / 6 - 1;

  // Accumulate one area-weighted normal per quad, independent of its diagonal.
  function quad(a, b, c, d) {
    const i = a * 6, j = b * 6, k = c * 6, l = d * 6;
    const x = points[k] - points[i], y = points[k + 1] - points[i + 1], z = points[k + 2] - points[i + 2];
    const u = points[l] - points[j], v = points[l + 1] - points[j + 1], w = points[l + 2] - points[j + 2];
    for (const id of [i, j, k, l]) {
      points[id + 3] += y * w - z * v;
      points[id + 4] += z * u - x * w;
      points[id + 5] += x * v - y * u;
    }
    if (a !== b && b !== c) indices.push(a, b, c);
    if (c !== d && d !== a) indices.push(c, d, a);
  }

  function patch(cols, rows, point, wrap = false) {
    let previous;
    for (let j = 0; j <= rows; j++) {
      const row = [];
      const count = wrap ? cols : cols + 1;
      for (let i = 0; i < count; i++) {
        const [x, y, z] = point(i / cols, j / rows, j);
        // Share the axial vertices at the poles.
        const k = i && row[0] * 6;
        const pole = wrap && i && Math.abs(x - points[k]) + Math.abs(z - points[k + 2]) < 1e-9;
        row.push(pole ? row[0] : vertex(x, y, z));
      }
      if (j) for (let i = 0; i < cols; i++) {
        const k = (i + 1) % row.length;
        quad(previous[i], previous[k], row[k], row[i]);
      }
      previous = row;
    }
  }

  const [body, horse] = parsePath(PATHS[type], pawn ? (close ? 15 : 6) : 8);
  const meridian = body.slice(0, body.length / 2).map(([x, y]) => [toR(x), toY(y)]);
  const [gap, depth, outer] = DETAIL.crenel;
  const floor = height - depth;
  const shoulder = type === 'B' ? toY(23.85) : type === 'R' ? floor : Infinity;
  const profile = [[0, 0]];
  // Shorten the straight spans too. Every ring can take a different pose
  // during deposition, even along the shaft, the foot and the flat caps.
  function extend(r, y) {
    const [x0, y0] = profile.at(-1);
    const n = Math.ceil(Math.hypot(r - x0, y - y0) / .038);
    for (let k = 1; k <= n; k++) profile.push([x0 + (r - x0) * k / n, y0 + (y - y0) * k / n]);
  }
  for (const [r, y] of meridian) {
    if (y > shoulder) {
      const [x0, y0] = profile.at(-1);
      extend(x0 + (r - x0) * (shoulder - y0) / (y - y0), shoulder);
      break;
    }
    extend(r, y);
  }
  extend(0, profile.at(-1)[1]);
  patch(pawn ? (close ? 60 : 32) : 48, profile.length - 1, (u, v, i) => polar(...profile[i], -TAU * u), true);

  if (type === 'K') {
    const [y, w, h, d, top, sx, sz, foot] = DETAIL.cross;
    // A small round-over catches the light along the arms of the cross.
    function beam(cy, X, Y, Z) {
      const size = [X, Y, Z], bevel = .005;
      for (let i = 0; i < 3; i++) for (const sign of [-1, 1]) {
        const j = (i + 1) % 3, k = (i + 2) % 3;
        patch(8, 8, (u, v) => {
          const p = [];
          p[i] = sign * size[i];
          p[j] = sign * size[j] * (2 * u - 1);
          p[k] = size[k] * (2 * v - 1);
          const q = p.map((x, a) => clamp(x, bevel - size[a], size[a] - bevel));
          const f = bevel / Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
          return q.map((x, a) => x + (p[a] - x) * f + (a === 1 ? cy : 0));
        });
      }
    }
    beam((top + foot) / 2, sx, (top - foot) / 2, sz);
    beam(y, w, h, d);
  }

  if (type === 'Q') {
    const [tip, y, bead, r, base] = DETAIL.tines;
    const rim = [[-.017,-.022,0], [-.005,-.009,.42], [0,-.008,.84], [0,.001,1],
      [-.005,.005,1], [-.014,.005,1], [-.019,.001,1], [-.024,-.007,.66], [-.032,-.012,0]];
    patch(128, rim.length - 1, (u, v, i) => {
      const a = -TAU * u, t = ((1 + Math.cos(8 * a)) / 2) ** 1.7;
      const [dr, dy, f] = rim[i];
      return polar(r + (tip - r) * t * f + dr, base + (y - base) * t * f + dy, a);
    }, true);
    for (let i = 0; i < 8; i++) {
      const [x, , z] = polar(tip, y, TAU * i / 8);
      patch(14, 8, (u, v) => {
        const a = Math.PI * v, radius = bead * Math.sin(a);
        return [x + radius * Math.cos(TAU * u), y - bead * Math.cos(a), z - radius * Math.sin(TAU * u)];
      }, true);
    }
  }

  if (type === 'R') {
    // Parallel-sided embrasures, with a hollow centre visible from above.
    const wall = [[outer-.001,floor-.005], [outer,floor+.04], [outer,height-.011],
      [outer-.003,height-.003], [outer-.011,height], [.193,height], [.149,height],
      [.143,height-.006], [.143,height-.011], [.143,floor+.04], [.143,floor-.005]];
    for (let i = 0; i < 6; i++) {
      const theta = TAU * i / 6;
      const point = (u, [r, y]) => polar(r, y, theta + (1 - 2 * u) * (TAU / 12 - Math.asin(gap / (2 * r))));
      patch(10, wall.length - 1, (u, v, j) => point(u, wall[j]));
      // End caps share the positions of the wall, but keep their sharp normals.
      for (const side of [0, 1]) {
        const edge = wall.map(p => vertex(...point(side, p)));
        if (side) edge.reverse();
        const mid = vertex(...point(side, [.193,floor+.04]));
        const lower = vertex(...point(side, [.193,floor-.005]));
        const upper = vertex(...point(side, [.193,height-.011]));
        quad(edge[0], edge[1], mid, lower);
        quad(edge[1], edge[2], upper, mid);
        quad(edge[2], edge[3], edge[4], upper);
        quad(upper, edge[4], edge[5], edge[6]);
        quad(edge[6], edge[7], edge[8], upper);
        quad(edge[8], edge[9], mid, upper);
        quad(edge[9], edge[10], lower, mid);
      }
    }
  }

  if (type === 'B' || type === 'N') {
    const head = points.length / 6;
    const faces = [];
    const face = (a, b, c, d) => faces.push(a, b, c, d);
    if (horse) {
      const contour = horse.map(([x, y]) => [toR(x), toY(y)]);
      carve(.0178, .43, .21, height, .17, (x, y) => {
        const dist = distanceToOutline(contour, x, y);
        if (dist > .03) return () => dist;
        // Compensate for smoothing at the two small recessed features.
        const width = knightHalfThickness(x, y)
          - .015 * Math.exp(-(((x - .160) / .027) ** 2 + ((y - .815) / .018) ** 2))
          - .009 * Math.exp(-(((x - .349) / .020) ** 2 + ((y - .607) / .016) ** 2));
        return z => rounded(dist, Math.abs(z) - width, .03);
      }, vertex, face);
    } else {
      const [x0, y0, x1, y1, width] = DETAIL.slit;
      carve(1 / 64, .2, .58, height, .2, (x, y) => {
        // Carry the neck down inside the collar instead of turning it twice.
        const h = Math.max(shoulder, y);
        const last = meridian.findIndex(p => p[1] >= h);
        if (last < 0) return () => y - height;
        const [r1, high] = meridian[last], [r0, low] = meridian[last - 1];
        const radius = r0 + (r1 - r0) * (h - low) / (high - low);
        const dx = x1 - x0, dy = y1 - y0;
        const t = clamp(((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy), 0, 1);
        const cut = width - Math.hypot(x - x0 - dx * t, y - y0 - dy * t);
        return z => Math.max(.60 - y, rounded(Math.sqrt(x * x + z * z) - radius, cut, .017));
      }, vertex, face);
    }
    // A half-step toward neighbouring vertices rounds the tool marks along
    // the mitre and the mane. Evaluate the final normals after this pass.
    const sums = new Float32Array(points.length);
    for (let j = 0; j < faces.length; j++) {
      const a = faces[j] * 6, b = faces[j % 4 === 3 ? j - 3 : j + 1] * 6;
      for (let k = 0; k < 3; k++) sums[a + k] += points[b + k] - points[a + k];
      sums[a + 3]++;
    }
    let top = 0;
    for (let i = head * 6; i < points.length; i += 6) {
      for (let k = 0; k < 3; k++) points[i + k] += .5 * sums[i + k] / sums[i + 3];
      top = Math.max(top, points[i + 1]);
    }
    for (let i = head * 6 + 1; i < points.length; i += 6) points[i] *= height / top;
    for (let j = 0; j < faces.length; j += 4) quad(faces[j], faces[j + 1], faces[j + 2], faces[j + 3]);
  }

  for (let i = 3; i < points.length; i += 6) {
    const len = Math.sqrt(points[i] ** 2 + points[i + 1] ** 2 + points[i + 2] ** 2);
    for (let j = i; j < i + 3; j++) points[j] /= len;
  }
  return { vertices: new Float32Array(points), indices: new Uint32Array(indices), height };
}

function rounded(a, b, r) {
  if (a <= -r || b <= -r) return Math.max(a, b);
  return Math.sqrt((a + r) ** 2 + (b + r) ** 2) - r;
}

function distanceToOutline(path, x, y) {
  let inside = false, d = Infinity;
  let [a, b] = path.at(-1);
  for (let i = 0; i < path.length; i++) {
    const c = path[i][0], e = path[i][1];
    const dx = c - a, dy = e - b;
    if ((b > y) !== (e > y) && (x < a + dx * (y - b) / dy)) inside = !inside;
    const t = clamp(((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy), 0, 1);
    d = Math.min(d, (x - a - t * dx) ** 2 + (y - b - t * dy) ** 2);
    a = c; b = e;
  }
  return (inside ? -1 : 1) * Math.sqrt(d);
}

// Surface nets for the two undercut shapes. Sample their profiles once per
// (x,y) column. Only cells straddling the skin produce geometry.
function carve(s, halfX, base, top, halfZ, column, vertex, quad) {
  const X = Math.ceil(halfX / s), Y = Math.ceil((top - base) / s) + 2, Z = Math.ceil(halfZ / s);
  const w = X * 2 + 1, layer = w * Y;
  const grid = new Float32Array(layer * (2 * Z + 1)), ids = new Uint32Array(grid.length);
  for (let y = 0; y < Y; y++) for (let x = 0; x < w; x++) {
    const sample = column((x - X) * s, base + y * s);
    for (let z = 0; z <= Z; z++) {
      grid[x+y*w+(Z+z)*layer] = grid[x+y*w+(Z-z)*layer] = sample(z * s);
    }
  }
  const step = [1, w, layer], offsets = [0,1,w,w+1,layer,layer+1,layer+w,layer+w+1];
  for (let z = 0; z < Z * 2; z++) for (let y = 0; y < Y - 1; y++) for (let x = 0; x < w - 1; x++) {
    const k = x + y * w + z * layer;
    let mask = 0;
    for (let i = 0; i < 8; i++) if (grid[k + offsets[i]] < 0) mask |= 1 << i;
    if (!mask || mask === 255) continue;
    const p = [0,0,0];
    let n = 0;
    for (let a = 0; a < 3; a++) for (let i = 0; i < 8; i++) {
      if (i & (1 << a)) continue;
      const j = k + offsets[i], d = grid[j], e = grid[j + step[a]];
      if ((d < 0) === (e < 0)) continue;
      p[0] += i & 1; p[1] += i >> 1 & 1; p[2] += i >> 2;
      p[a] += d / (d - e);
      n++;
    }
    const id = ids[k] = vertex((x - X + p[0] / n) * s, base + (y + p[1] / n) * s, (z - Z + p[2] / n) * s);
    for (let a = 0; a < 3; a++) {
      if ((grid[k] < 0) === (grid[k + step[a]] < 0)) continue;
      const b = step[(a + 1) % 3], c = step[(a + 2) % 3];
      if (grid[k] < 0) quad(id, ids[k-b], ids[k-b-c], ids[k-c]);
      else quad(id, ids[k-c], ids[k-b-c], ids[k-b]);
    }
  }
}
