import { random } from './passage.js';
import { DETAIL } from '../staunton.js';

export const role = { K: 1, Q: 2, B: 3, N: 4, R: 5, P: 6, S: 7 };

// The liquid squares retain equal-area droplets. The shuffled prefix
// also covers all six faces when a distant square uses fewer samples.
export function shellSamples({ vertices: v, indices: ix }, count, seed) {
  const rand = random(seed),
    areas = new Float64Array(ix.length / 3);
  let sum = 0;
  for (let i = 0; i < ix.length; i += 3) {
    const a = 6 * ix[i],
      b = 6 * ix[i + 1],
      c = 6 * ix[i + 2];
    const x = v[b] - v[a],
      y = v[b + 1] - v[a + 1],
      z = v[b + 2] - v[a + 2];
    const u = v[c] - v[a],
      w = v[c + 1] - v[a + 1],
      r = v[c + 2] - v[a + 2];
    sum += Math.hypot(y * r - z * w, z * u - x * r, x * w - y * u);
    areas[i / 3] = sum;
  }
  const out = new Float32Array(6 * count);
  for (let i = 0, j = 0; i < count; i++) {
    const s = (sum * (i + rand())) / count;
    while (areas[j] < s) j++;
    const a = 6 * ix[j * 3],
      b = 6 * ix[j * 3 + 1],
      c = 6 * ix[j * 3 + 2];
    const u = Math.sqrt(rand()),
      w = u * rand();
    const k = Math.floor(rand() * (i + 1)) * 6;
    for (let m = 0; m < 6; m++) {
      out[6 * i + m] = out[k + m];
      out[k + m] = (1 - u) * v[a + m] + (u - w) * v[b + m] + w * v[c + m];
    }
  }
  return out;
}

// Each parcel keeps both its address on the carving (a) and a resting
// place in the volume (n). Sample the whole cross section of a turned
// body. Across a cut or undercut go in through the cheek instead, so we
// never bridge the mitre, the throat of the knight or the king's arms.
export function cageSamples(mesh, kind, count, seed) {
  const points = shellSamples(mesh, count, seed);
  const rand = random(seed + 909);
  const floor = Math.fround(mesh.height - DETAIL.crenel[1]);
  const cheek = { N: 0.25, B: 0.6, K: DETAIL.cross[7] }[kind] ?? Infinity;
  for (let j = 0; j < points.length; j += 6) {
    const x = points[j],
      y = points[j + 1],
      z = points[j + 2];
    const u = rand();
    let v = Math.sqrt(u),
      w = v;
    if (y > cheek) {
      v = 1;
      w = u;
    } else if (kind === 'R' && y > floor) {
      // The centre of the tower is open between the six walls.
      v = w = u + ((1 - u) * 0.19) / Math.hypot(x, z);
    } else if (kind === 'Q' && y > DETAIL.tines[4]) {
      v = w = 0.95 + 0.05 * u;
    }
    points[j + 3] = x * v;
    points[j + 4] = y;
    points[j + 5] = z * w;
  }
  return points;
}

// Return the free crest to the tool path. Both the folds and emerging
// skin pass through this same moving volume, including through the ears.
export const contour = `
vec3 crest(vec3 p,float role,float g) {
  if(role==${role.N}.) {
    float lift=1.-smoothstep(.688,.946,g);
    float face=smoothstep(.226,.41,p.y);
    vec2 throat=(p.xy-vec2(.093,.487))/vec2(.141,.127);
    p.x+=lift*face*( .038+.072*smoothstep(.849,1.121,p.y)
        -.039*smoothstep(.12,.4,p.x)-.016*exp(-dot(throat,throat)));
    p.y+=lift*(.141*smoothstep(.195,.441,p.y)*(1.-smoothstep(.574,1.165,p.y))
      -.006*smoothstep(-.055,.152,p.x)*exp(-112.*(p.y-.41)*(p.y-.41)));
  }
  return p;
}
`;

// Same sign and texel centres as the distance field in the vertex
// shader. This is used only while preparing the currents.
export function sampler(field, top) {
  const { data, width, height } = field;
  const layer = width * height;
  const lerp = (a, b, f) => a + f * (b - a);
  return (x, y, z) => {
    x = (x + 0.5) * width - 0.5;
    y = ((y + 0.12) * height) / (top + 0.24) - 0.5;
    z = (z + 0.5) * width - 0.5;
    if (x < 0 || x >= width - 1 || y < 0 || y >= height - 1 || z < 0 || z >= width - 1) return -0.12;
    const i = Math.floor(x),
      j = Math.floor(y),
      k = Math.floor(z);
    const a = i + width * j + layer * k,
      b = a + layer;
    x -= i;
    y -= j;
    z -= k;
    return (
      (lerp(
        lerp(lerp(data[a], data[a + 1], x), lerp(data[a + width], data[a + width + 1], x), y),
        lerp(lerp(data[b], data[b + 1], x), lerp(data[b + width], data[b + width + 1], x), y),
        z,
      ) /
        255 -
        0.5) *
      0.24
    );
  };
}

// A loose path can extend outside even the margin of the field. Carry
// each point to a physical address inside the corresponding cut. This
// separate rest position is shared by the capture ledger and the shader.
export function seats(kind, mesh, field) {
  const dist = field && sampler(field, mesh.height);
  let shell;
  const step = 0.009;
  return points => {
    const dst = new Float32Array(points.length / 3);
    for (let i = 0; i < points.length; i += 9) {
      let x = points[i],
        y = points[i + 1],
        z = points[i + 2];
      if (kind === 'S') {
        x = Math.max(-0.493, Math.min(0.493, x));
        z = Math.max(-0.493, Math.min(0.493, z));
        y = Math.max(-0.06, Math.min(0.06, y));
      } else {
        // At a crown tip the whole tooth can be narrower than two
        // projection steps. Keep the deepest point we reach instead
        // of oscillating out through the other side of the tooth.
        let depth = -Infinity, px, py, pz;
        for (let pass = 0; pass <= 5; pass++) {
          const d = dist(x, y, z);
          if (d > depth) {
            depth = d;
            px = x;
            py = y;
            pz = z;
          }
          if (d > 0.006 || pass === 5) break;
          const a = dist(x + step, y, z) - dist(x - step, y, z);
          const b = dist(x, y + step, z) - dist(x, y - step, z);
          const c = dist(x, y, z + step) - dist(x, y, z - step);
          const length = Math.sqrt(a * a + b * b + c * c);
          if (length > 0.002 && d > -0.101) {
            const stride = (0.011 - d) / length;
            x += stride * a;
            y += stride * b;
            z += stride * c;
          } else {
            // Beyond the truncated distances a nearby sample of the
            // actual carving gives a direction back into the field.
            shell ??= cageSamples(mesh, kind, 1536, 943);
            let best = Infinity,
              hit = 0;
            for (let j = 0; j < shell.length; j += 6) {
              const d2 = (x - shell[j]) ** 2 + (y - shell[j + 1]) ** 2 + (z - shell[j + 2]) ** 2;
              if (d2 < best) {
                best = d2;
                hit = j;
              }
            }
            const f = pass === 0 ? 0.31 : 0;
            x = f * x + (1 - f) * (0.84 * shell[hit] + 0.16 * shell[hit + 3]);
            y = f * y + (1 - f) * shell[hit + 1];
            z = f * z + (1 - f) * (0.84 * shell[hit + 2] + 0.16 * shell[hit + 5]);
          }
        }
        x = px;
        y = py;
        z = pz;
      }
      dst[i / 3] = x;
      dst[i / 3 + 1] = y;
      dst[i / 3 + 2] = z;
    }
    return dst;
  };
}
