// The optical integrator draws the actual folds. This smaller local
// field has a separate job: find out when each part of the carving has
// enough neighbours to compress, then to hold a coherent surface.
// Bake quantiles of the deposited mass, not a playback animation.
import { clamp, mix, ease } from './passage.js';
import { KNOTS } from './anatomy.js';

export const NX = 12,
  NY = 18,
  NZ = 12;
const CELLS = NX * NY * NZ,
  BINS = 72,
  N = 32;
// A square is only .128 units thick. Four vertical layers resolve
// the two faces and the fold between them in the same atlas slot.
const TILE_ROWS = 4;
const rows = h => (h < 0.25 ? TILE_ROWS : NY);
export const dims = [4 * NX, 6 * NY, 4 * NZ];

export function address(index) {
  return [(index % 4) * NX, (Math.floor(index / 4) % 6) * NY, Math.floor(index / 24) * NZ];
}
export function rest(f, u, out = [0, 0, 0]) {
  const s = (f.reverse ? 1 - u : u) * (KNOTS - 1);
  const i = Math.min(KNOTS - 2, Math.floor(s)),
    p = f.guide.landing;
  for (let j = 0; j < 3; j++) out[j] = mix(p[3 * i + j], p[3 * i + j + 3], s - i);
  return out;
}

function coords(h, p) {
  p[0] = clamp(p[0] + 0.5) * (NX - 1);
  p[1] = clamp((p[1] + 0.08) / (h + 0.16)) * (rows(h) - 1);
  p[2] = clamp(p[2] + 0.5) * (NZ - 1);
  return p;
}
const cell = (x, y, z) => x + NX * (y + NY * z);

export function deposition() {
  const atlas = new Uint8Array(dims[0] * dims[1] * dims[2] * 4);
  const histogram = new Float32Array(CELLS * BINS);
  const total = new Float32Array(CELLS);
  const kernel = Float32Array.from({ length: 512 }, (_, i) => Math.exp(-i / 64));
  const offset = (x, y, z) => 4 * (x + dims[0] * (y + dims[1] * z));
  const q = [0, 0, 0];
  const visited = new Uint16Array(CELLS);

  // The kernel does not reach the corners of the extent around a
  // curved piece. Extend its measured dates into the empty margin for
  // trilinear filtering on cut faces. Never set a void on a preset cue.
  function extend(count, height, base) {
    const layer = NX * NY;
    const location = id => base + offset(id % NX, Math.floor(id / NX) % NY, Math.floor(id / layer));
    for (let i = 0; i < count && count < NX * height * NZ; i++) {
      const id = visited[i],
        x = id % NX,
        y = Math.floor(id / NX) % NY;
      function visit(neighbour) {
        if (total[neighbour]) return;
        total[neighbour] = -1;
        visited[count++] = neighbour;
        const to = location(neighbour),
          from = location(id);
        for (let j = 0; j < 4; j++) atlas[to + j] = atlas[from + j];
      }
      if (x) visit(id - 1);
      if (x < NX - 1) visit(id + 1);
      if (y) visit(id - NX);
      if (y < height - 1) visit(id + NX);
      if (id >= layer) visit(id - layer);
      if (id < CELLS - layer) visit(id + layer);
    }
  }

  function fill(body) {
    const { o, start, end, stop, folds, height: h } = body;
    const span = stop - start,
      clock = (end - start) / span,
      tile = o.tile;
    const [bx, by, bz] = address(o.index);
    const ny = rows(h),
      distY = tile ? (0.114 * (NY - 1)) / (ny - 1) : ((h + 0.16) * NX) / NY;
    const rad = tile ? ny : 3;
    let filled = 0;
    total.fill(0);
    histogram.fill(0);
    // Splat equal sections of the *incoming* strips before evaluating
    // any percentile. Several branches can land in the very same cell.
    for (const f of folds)
      for (let i = 0; i < N; i++) {
        const u = (i + 0.5) / N;
        const m = f.mass * (ease(0, 1, (i + 1) / N) - ease(0, 1, i / N));
        const bin = Math.floor(((f.arrive + u * f.sweep - start) / span) * BINS);
        const [x, y, z] = coords(h, rest(f, u, q));
        for (let k = Math.max(0, Math.ceil(z - 3)); k <= Math.min(NZ - 1, z + 3); k++) {
          const dz = (k - z) ** 2;
          for (let j = Math.max(0, Math.ceil(y - rad)); j <= Math.min(ny - 1, y + rad); j++) {
            const dy = dz + ((j - y) * distY) ** 2;
            for (let l = Math.max(0, Math.ceil(x - 3)); l <= Math.min(NX - 1, x + 3); l++) {
              const d = dy + (l - x) ** 2;
              if (d >= 8) continue;
              const id = cell(l, j, k),
                w = m * kernel[Math.min(511, Math.floor(79 * d))];
              total[id] += w;
              histogram[id * BINS + bin] += w;
            }
          }
        }
      }
    // Hold the dense fluid for longer on the two close horse passes.
    // A late curl cannot set earlier merely because an adjacent crease
    // is already packed. The final men close before they seat on the board.
    const hold = o.guard ? 0.061 : tile ? 0.024 : o.star ? 0.037 : 0.016;
    let earliest = 1,
      last = 0;
    for (let k = 0; k < NZ; k++)
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < NX; i++) {
          const id = cell(i, j, k),
            base = id * BINS;
          if (!total[id]) continue;
          visited[filled++] = id;
          let acc = 0,
            bin = 0;
          function quantile(p) {
            const level = p * total[id];
            while (bin < BINS - 1 && acc + histogram[base + bin] < level) acc += histogram[base + bin++];
            return (bin + clamp((level - acc) / Math.max(1e-14, histogram[base + bin]))) / BINS;
          }
          const light = quantile(0.16),
            full = quantile(0.73);
          const dense = quantile(0.84),
            late = quantile(0.989);
          // A crossing of dense currents squeezes out water quickly.
          // Airier, rarely visited hollows keep circulating for longer.
          const thin = 1 - ease(0.002, 0.039, total[id] / body.mass);
          const dwell = hold * (0.74 + 0.62 * thin);
          const begin = dense + Math.min(dwell, 0.46 * (1 - dense));
          const finish = Math.min(
            1,
            Math.max(begin + (tile ? 0.156 : 0.135), late + dwell + 0.044 + (0.263 + 0.352 * thin) * (1 - clock)),
          );
          const p = offset(bx + i, by + j, bz + k);
          atlas[p] = Math.round(light * 255);
          atlas[p + 1] = Math.round(full * 255);
          atlas[p + 2] = Math.min(254, Math.round(begin * 255));
          atlas[p + 3] = Math.round(finish * 255);
          earliest = Math.min(earliest, atlas[p + 2] / 255);
          last = Math.max(last, atlas[p + 3] / 255);
        }
    extend(filled, ny, offset(bx, by, bz));
    body.firstSet = mix(start, stop, earliest);
    body.lastSet = mix(start, stop, last);
  }

  function sample(body, point) {
    const base = address(body.o.index);
    const p = coords(body.height, [...point]).map((v, i) => v + base[i]);
    const lo = p.map(Math.floor),
      out = [0, 0, 0, 0];
    for (let k = 0; k < 8; k++) {
      const d = [k & 1, (k >> 1) & 1, k >> 2];
      let w = 1 / 255;
      for (let j = 0; j < 3; j++) w *= 1 - Math.abs(p[j] - lo[j] - d[j]);
      if (!w) continue;
      const index = offset(lo[0] + d[0], lo[1] + d[1], lo[2] + d[2]);
      for (let i = 0; i < 4; i++) out[i] += atlas[index + i] * w;
    }
    return out;
  }
  function locked(body, f, u, t) {
    const d = sample(body, rest(f, u));
    const span = body.stop - body.start;
    const start = Math.max((f.arrive + u * f.sweep - body.start) / span, d[2]);
    return ease(start, Math.min(1, Math.max(start + 0.04, d[3])), (t - body.start) / span);
  }
  return { atlas, fill, sample, locked };
}

export const dose = `
uniform highp sampler3D deposits;
vec4 milestones(vec3 p, float h, float index) {
  vec3 offset=vec3(mod(index,4.),mod(floor(index*.25),6.),floor(index/24.));
  vec3 grid=vec3(${NX}.,${NY}.,${NZ}.);
  vec3 q=vec3(p.x+.5,(p.y+.08)/(h+.16),p.z+.5);
  vec3 extent=grid;
  if(h<.25) extent.y=${TILE_ROWS}.;
  vec3 uv=offset*grid+clamp(q,0.,1.)*(extent-1.)+.5;
  return textureLod(deposits,uv/vec3(${dims[0]}.,${dims[1]}.,${dims[2]}.),0.);
}
`;
