// A material coordinate runs from one end of a current to the other.
// The three rows for a current store its spine and two scaled transverse
// vectors, in board squares, before deformation, projection or lighting.
import { DETAIL, TALL, PATHS, parsePath, toR, toY, knightHalfThickness } from '../staunton.js';
import { wispPaths, SEGMENTS, TIP_STRAND } from './wisps.js';
import { seats } from './condensation.js';
import { volume } from './volume.js';
import { clamp, mix } from './passage.js';

const { sin, cos, PI, hypot } = Math;
const TAU = 2 * PI;
export const KNOTS = 192;
const polar = (r, y, a) => [r * cos(a), y, r * sin(a)];
const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scaled = (v, r) => {
  const k = r / Math.max(0.000001, hypot(...v));
  return [k * v[0], k * v[1], k * v[2]];
};
const cross = ([x, y, z], [a, b, c]) => [y * c - z * b, z * a - x * c, x * b - y * a];

function spline(knots) {
  const n = knots.length - 1;
  const at = s => {
    const p = clamp(s) * n,
      i = Math.min(n - 1, Math.floor(p)),
      u = p - i;
    const a = knots[Math.max(0, i - 1)],
      b = knots[i],
      c = knots[i + 1],
      d = knots[Math.min(n, i + 2)];
    return b.map(
      (v, j) => mix(v, c[j], u * u * (3 - 2 * u)) + 0.5 * u * (1 - u) * ((1 - u) * (c[j] - a[j]) - u * (d[j] - v)),
    );
  };
  // Space knots by the distance travelled, including through a tight
  // bend. Otherwise a short final segment collects as much as a flank.
  const d = [0];
  let last = knots[0];
  const count = 16 * n;
  for (let i = 1; i <= count; i++) {
    const p = at(i / count);
    d.push(d[i - 1] + hypot(...minus(p, last)));
    last = p;
  }
  return s => {
    const target = clamp(s) * d[count];
    let lo = 0,
      hi = count;
    while (hi - lo > 1) {
      const mid = (hi + lo) >> 1;
      if (d[mid] < target) lo = mid;
      else hi = mid;
    }
    return at((lo + (target - d[lo]) / Math.max(0.000001, d[hi] - d[lo])) / count);
  };
}

// Stagger the light first circuits, heavier interior and last peripheral
// curls. Each pair specifies relative mass and mean arrival. The four
// values of a knot are local x, y, z and cross-section radius.
function anatomy(kind, mesh, add) {
  const h = TALL[kind];
  function arc(mass, time, path, normal = [0, 0, 1], options = {}) {
    const sample = spline(path);
    add(
      mass,
      time,
      s => {
        const [x, y, z, w] = sample(s);
        const tangent = minus(sample(s + 0.001), sample(s - 0.001));
        const side = scaled(cross(tangent, normal), w);
        const reach = kind === 'N' && y > 0.24 ? Math.min(0.87 * knightHalfThickness(x, y), w * 0.87) : 0.88 * w;
        return [x, y, z, ...side, ...scaled(cross(side, tangent), reach)];
      },
      options,
    );
  }
  if (kind === 'S') {
    // Each sheet curls around two opposite corners. Pressure at a
    // bend rolls a crest over the lip, feeding the vertical faces.
    for (let i = 0; i < 4; i++) {
      const phase = i * 1.62;
      add(i ? 0.94 : 0.42, [0.378, 0.524, 0.69, 0.861][i], s => {
        const a = phase + TAU * s * (i % 2 ? -1.27 : 1.19);
        const box = (cos(a) ** 8 + sin(a) ** 8) ** (-1 / 8);
        const r = box * (0.439 + 0.028 * sin(3 * a + phase) + 0.019 * sin(6 * a - 1.3 * phase));
        const y = 0.022 * sin(a + phase) + 0.026 * cos(4 * a - 0.53 * phase);
        return [...polar(r, y, a), ...polar(0.114, 0, a), 0, 0.063, 0];
      });
    }
    // Interleaved currents reach the pad from different edges. Turn
    // back through the centre under the following wave.
    for (let i = 0; i < 8; i++) {
      const phase = 2.11 * i;
      const a = (i % 4) * PI * 0.5,
        side = i < 4 ? -1 : 1;
      add(i < 2 ? 0.57 : 1.21, [0.386, 0.489, 0.55, 0.618, 0.72, 0.767, 0.82, 0.895][i], s => {
        const y = 0.029 * sin(s * 9.2 + phase);
        const x = 0.473 * cos(PI * s) + 0.089 * sin(s * TAU + phase) * sin(PI * s);
        const z = 0.31 * sin(1.36 * PI * s + phase) + 0.099 * side;
        const roll = a + 0.48 * PI + 0.43 * sin(6.4 * s + phase);
        return [x * cos(a) - z * sin(a), y, z * cos(a) + x * sin(a), ...polar(0.214, 0, roll), 0, 0.066, 0];
      });
    }
    return;
  }
  const profile = parsePath(PATHS[kind], 12)[0];
  const edge = profile.slice(0, profile.length / 2).map(([x, y]) => [toR(x), toY(y)]);
  function radius(y) {
    for (let j = 2; j < edge.length; j++) {
      if (edge[j][1] >= y) {
        const [r0, y0] = edge[j - 1],
          [r1, y1] = edge[j];
        return mix(r0, r1, clamp((y - y0) / Math.max(0.00001, y1 - y0)));
      }
    }
    return edge.at(-1)[0];
  }
  function orbit(mass, time, base, turns, start, reach, width, wave, depth = width) {
    add(mass, time, s => {
      const a = start + TAU * turns * s;
      const r = reach * (0.994 + 0.021 * cos(2 * a + start) + 0.017 * sin(5 * a - 0.36));
      const y = base + wave * (0.68 * sin(a + start) + 0.36 * sin(2 * a - start) + 0.31 * (s - 0.5));
      return [...polar(r, y, a), ...polar(width, 0, a), 0, depth, 0];
    });
  }
  // Two opposing vortices turn the rolled foot, with a smaller one
  // circulating inside the plinth. Leave material in the core from above.
  const foot = radius(0.035);
  orbit(1.43, 0.323, 0.067, 2.41, 0.45, foot * 0.924, 0.033, 0.007, 0.041);
  orbit(0.91, 0.334, 0.179, -2.11, 2.63, foot * 0.69, 0.032, 0.006, 0.039);
  orbit(2.19, 0.57, 0.043, -2.29, 4.7, foot * 0.89, 0.051, 0.009, 0.037);
  orbit(1.66, 0.598, 0.119, 1.97, -1.1, foot * 0.77, 0.038, 0.009, 0.057);
  orbit(1.84, 0.771, 0.083, -1.73, 2.14, foot * 0.62, 0.093, 0.023, 0.052);
  orbit(1.29, 0.75, 0.144, 1.79, 2.2, foot * 0.58, 0.041, 0.009, 0.061);
  orbit(1.31, 0.831, 0.041, 1.68, -0.29, foot * 0.86, 0.043, 0.009, 0.031);

  if (kind === 'N') {
    orbit(1.99, 0.484, 0.201, -2.07, 0.57, 0.213, 0.026, 0.003, 0.021);
    orbit(1.28, 0.783, 0.198, 2.1, 3.21, 0.205, 0.046, 0.009, 0.023);
    // Adjacent layers share a route at different depths. The early
    // lap opens a thin cut through the water. Each subsequent return
    // turns over it with a wider cross section and more pigment.
    function laps(loose, drain, forward = false) {
      return (entries, ...points) =>
        entries.forEach(([weight, arrival], i) => {
          const knots = points.map(([x, y, z, r], j) => {
            const w = i > 1 ? 1.21 : i ? 1 : 0.88;
            const side = i % 2 ? -1 : 1;
            const bend = (0.003 + i * 0.009) * sin(0.837 * j + 4 * arrival);
            return [x - bend, y + bend, side * z + 0.016 * sin(7 * arrival + j * 0.57), r * w];
          });
          arc(weight, arrival, knots, undefined, { fringe: loose, drain, forward });
        });
    }
    const loop = laps(false),
      tips = laps(true),
      outward = laps(false, null, true);
    // The returning crest. The neck forks under the cheek. One portion
    // flows up into the muzzle, another rolls down into the breast.
    loop(
      [[0.6, 0.323], [1.11, 0.672], [2.12, 0.882]],
      [-0.194, 0.21, -0.02, 0.052], [-0.132, 0.306, -0.049, 0.073], [-0.124, 0.357, 0.014, 0.079],
      [-0.164, 0.455, 0.047, 0.051], [-0.107, 0.578, 0.033, 0.091], [-0.045, 0.75, -0.023, 0.082],
      [0.05, 0.858, -0.034, 0.055], [0.167, 0.786, -0.016, 0.036], [0.355, 0.597, 0.015, 0.029],
      [0.305, 0.553, 0.021, 0.023],
    );
    loop(
      [[0.47, 0.383], [1.48, 0.63], [1.29, 0.811]],
      [0.315, 0.616, -0.021, 0.031], [0.15, 0.681, -0.074, 0.067], [0.07, 0.663, -0.057, 0.061],
      [0.018, 0.653, 0.007, 0.052], [-0.017, 0.598, 0.074, 0.057], [0.009, 0.518, 0.059, 0.031],
      [0.102, 0.462, 0.022, 0.052], [0.178, 0.407, -0.018, 0.037], [0.091, 0.346, -0.053, 0.048],
    );
    loop(
      [[0.45, 0.364], [1.32, 0.607], [1.72, 0.87]],
      [-0.116, 0.676, -0.023, 0.062], [-0.14, 0.558, 0.036, 0.054], [-0.168, 0.459, 0.084, 0.058],
      [-0.116, 0.502, 0.08, 0.052], [-0.01, 0.467, 0.048, 0.071], [0.119, 0.448, -0.003, 0.063],
      [0.176, 0.407, -0.036, 0.039], [0.089, 0.388, -0.079, 0.059], [-0.015, 0.344, -0.059, 0.08],
      [-0.029, 0.281, 0.035, 0.088], [0.117, 0.21, 0.068, 0.051],
    );
    loop(
      [[0.52, 0.398], [1.12, 0.66], [1.78, 0.827]],
      [-0.163, 0.188, 0.045, 0.061], [-0.221, 0.273, 0.09, 0.073], [-0.238, 0.31, 0.061, 0.079],
      [-0.15, 0.322, 0.017, 0.063], [-0.017, 0.35, -0.056, 0.079], [0.044, 0.339, -0.063, 0.039],
      [0.053, 0.319, -0.033, 0.025], [0.074, 0.354, 0.052, 0.057], [0.131, 0.391, 0.019, 0.089],
    );
    loop(
      [[1.68, 0.546], [1.52, 0.785]],
      [0.079, 0.893, -0.044, 0.025], [-0.033, 0.757, -0.018, 0.077], [-0.073, 0.659, 0.051, 0.073],
      [-0.094, 0.58, 0.073, 0.052], [-0.137, 0.503, 0.069, 0.043], [-0.154, 0.456, 0.023, 0.059],
      [-0.115, 0.405, -0.012, 0.057], [-0.14, 0.349, -0.047, 0.057], [-0.221, 0.304, -0.034, 0.052],
      [-0.234, 0.28, 0.051, 0.055], [-0.166, 0.218, 0.068, 0.059], [-0.071, 0.186, 0.116, 0.038],
    );
    loop(
      [[1.5, 0.678], [1.87, 0.85]],
      [-0.256, 0.294, 0.019, 0.033], [-0.145, 0.305, 0.052, 0.071], [-0.018, 0.341, 0.077, 0.074],
      [0.109, 0.388, 0.032, 0.07], [0.187, 0.408, -0.038, 0.04], [0.085, 0.346, -0.064, 0.055],
      [0.048, 0.282, 0.01, 0.058], [0.082, 0.222, 0.066, 0.047], [0.179, 0.193, 0.072, 0.03],
    );
    // The nose doubles back under the jaw. The two ears sit at different
    // depths. Dense arches behind them break into the loose tip curls.
    outward(
      [[0.31, 0.414], [0.87, 0.558], [1.18, 0.802]],
      [-0.118, 0.615, -0.023, 0.057], [-0.018, 0.798, 0.021, 0.067], [0.024, 0.89, 0.041, 0.046],
      [0.147, 0.802, 0.079, 0.039], [0.197, 0.749, 0.053, 0.044], [0.3, 0.63, 0.049, 0.035],
      [0.364, 0.589, 0.051, 0.021], [0.328, 0.556, 0.039, 0.023],
    );
    loop(
      [[1.18, 0.568], [0.8, 0.824]],
      [0.007, 0.574, 0.012, 0.045], [0.034, 0.65, 0.051, 0.047], [0.096, 0.634, 0.062, 0.042],
      [0.157, 0.6, 0.026, 0.049], [0.208, 0.583, 0.003, 0.017], [0.241, 0.551, -0.021, 0.012],
      [0.304, 0.569, -0.031, 0.027], [0.348, 0.578, -0.049, 0.023], [0.323, 0.634, -0.033, 0.042],
      [0.164, 0.682, -0.013, 0.038],
    );
    loop(
      [[1.39, 0.633], [1.67, 0.827]],
      [-0.19, 0.459, 0.008, 0.072], [-0.118, 0.64, -0.063, 0.091], [-0.031, 0.792, -0.047, 0.124],
      [0.084, 0.788, -0.018, 0.084], [0.137, 0.705, 0.063, 0.069], [0.304, 0.619, 0.029, 0.051],
      [0.329, 0.589, -0.032, 0.031], [0.176, 0.622, -0.053, 0.061], [0.104, 0.712, -0.074, 0.07],
      [-0.007, 0.717, -0.014, 0.061],
    );
    loop(
      [[0.38, 0.391], [0.71, 0.58], [0.91, 0.81]],
      [-0.16, 0.588, 0.009, 0.062], [-0.052, 0.771, 0.048, 0.071], [0.018, 0.866, 0.045, 0.056],
      [0.037, 1.06, 0.055, 0.007], [0.039, 0.934, 0.061, 0.031], [0.093, 0.854, 0.053, 0.023],
      [0.19, 0.715, 0.036, 0.037],
    );
    tips(
      [[0.38, 0.61]],
      [-0.282, 0.626, -0.014, 0.041], [-0.097, 0.839, -0.045, 0.083], [0.026, 0.925, -0.061, 0.052],
      [0.115, 1.024, -0.066, 0.006], [0.096, 0.909, -0.045, 0.019], [0.215, 0.726, -0.032, 0.025],
    );
    // The free edge of the mane folds over itself behind the neck.
    // Each tip turns back through an adjacent layer under compression.
    tips(
      [[0.19, 0.399], [0.68, 0.627]],
      [-0.416, 0.899, 0.037, 0.003], [-0.411, 0.957, 0.038, 0.021], [-0.284, 0.903, 0.021, 0.041],
      [-0.211, 0.969, -0.035, 0.061], [-0.096, 0.985, -0.013, 0.039], [0.055, 0.905, 0.021, 0.044],
      [0.148, 0.821, 0.045, 0.034],
    );
    tips(
      [[0.36, 0.352], [1.33, 0.611], [1.31, 0.819]],
      [-0.364, 0.458, -0.031, 0.013], [-0.342, 0.497, -0.058, 0.043], [-0.262, 0.523, -0.067, 0.073],
      [-0.122, 0.67, -0.032, 0.076], [0.012, 0.829, 0.034, 0.057], [0.085, 0.854, 0.062, 0.043],
      [0.166, 0.805, 0.021, 0.021],
    );
    tips(
      [[0.42, 0.432], [0.74, 0.793]],
      [-0.389, 0.85, 0.002, 0.001], [-0.39, 0.958, -0.013, 0.024], [-0.285, 0.884, -0.045, 0.041],
      [-0.221, 0.839, -0.055, 0.041], [-0.277, 0.717, -0.037, 0.065], [-0.361, 0.691, 0.014, 0.039],
      [-0.32, 0.626, 0.026, 0.051], [-0.335, 0.531, 0.045, 0.07], [-0.364, 0.48, 0.034, 0.037],
      [-0.262, 0.435, 0.021, 0.056], [-0.142, 0.426, 0.008, 0.051],
    );
    tips(
      [[0.7, 0.603], [0.78, 0.87]],
      [-0.398, 0.471, 0.009, 0.001], [-0.392, 0.515, -0.026, 0.022], [-0.282, 0.574, -0.056, 0.091],
      [-0.32, 0.639, -0.024, 0.039], [-0.258, 0.726, 0.024, 0.058], [-0.113, 0.778, 0.055, 0.087],
      [-0.062, 0.934, 0.027, 0.067], [0.043, 0.903, -0.013, 0.041],
    );
    tips(
      [[0.76, 0.69], [0.72, 0.89]],
      [-0.352, 0.534, 0.029, 0.002], [-0.363, 0.632, 0.032, 0.044], [-0.305, 0.726, 0.044, 0.039],
      [-0.235, 0.697, 0.042, 0.094], [-0.15, 0.803, 0.027, 0.066], [-0.209, 0.866, -0.018, 0.064],
      [-0.14, 0.945, -0.052, 0.083], [0.035, 0.897, -0.031, 0.056],
    );
    tips(
      [[0.72, 0.661], [1.25, 0.855]],
      [0.041, 0.919, -0.027, 0.029], [-0.051, 0.823, -0.041, 0.081], [-0.186, 0.654, 0.009, 0.091],
      [-0.301, 0.513, 0.041, 0.066], [-0.359, 0.47, 0.022, 0.044], [-0.307, 0.426, -0.009, 0.066],
      [-0.203, 0.43, -0.077, 0.065], [-0.154, 0.389, -0.046, 0.073], [-0.175, 0.325, 0.034, 0.081],
    );
    // The longest pendant must return along the inside of the throat.
    // Nearest-point projection alone would jump the gap from chin to
    // breast and leave a straight chord between the two.
    const pendant = laps(
      true,
      spline([
        [0.219, 0.643, 0.008],
        [0.092, 0.629, 0.041],
        [0.012, 0.59, 0.047],
        [-0.014, 0.486, 0.035],
        [0.035, 0.382, -0.048],
        [0.098, 0.285, -0.062],
        [0.12, 0.212, 0.02],
      ]),
    );
    pendant(
      [[0.128, 0.491], [0.358, 0.683]],
      [0.242, 0.583, 0.021, 0.022], [0.226, 0.51, 0.014, 0.012], [0.259, 0.44, 0.014, 0.008],
      [0.266, 0.385, 0.026, 0.013], [0.322, 0.342, -0.006, 0.028], [0.185, 0.357, -0.013, 0.054],
      [0.112, 0.339, -0.054, 0.061], [0.074, 0.278, -0.002, 0.071], [0.12, 0.212, 0.02, 0.029],
    );
    tips(
      [[0.48, 0.574], [0.49, 0.837]],
      [-0.349, 0.356, 0.044, 0.002], [-0.281, 0.373, 0.03, 0.034], [-0.221, 0.351, -0.009, 0.034],
      [-0.292, 0.316, -0.018, 0.068], [-0.33, 0.294, -0.042, 0.061], [-0.289, 0.268, -0.034, 0.059],
      [-0.222, 0.249, 0.008, 0.046], [-0.145, 0.221, 0.042, 0.028],
    );
    // In the lower curl a radial turn takes a piece of the neck
    // through the upper bead of the pedestal and into the skirt.
    for (let i = 0; i < 4; i++) {
      const k = i * 2.29;
      add(i ? 1.27 : 0.74, [0.435, 0.59, 0.788, 0.871][i], s => {
        const a = k + (1.09 * s + 0.36 * s * s) * TAU;
        const y = mix(0.055, 0.301, s) + 0.019 * cos(4.6 * s + k);
        const r = 0.032 + 0.059 * sin(PI * s);
        const radius = 0.265 - 0.071 * s - 0.11 * s * s + 0.016 * sin(13 * s + k);
        return [...polar(radius, y, a), ...polar(r, 0, a), 0, 0.62 * r, 0];
      });
    }
    orbit(1.75, 0.611, 0.041, -1.63, -0.96, foot * 0.639, 0.11, 0.012, 0.043);
    orbit(1.06, 0.83, 0.091, -1.53, 4.91, foot * 0.83, 0.054, 0.007, 0.043);
    // A short recirculation marks each cheek, eye and nostril.
    for (const sign of [1, -1]) {
      for (const [x, y, z, r, w, m, time] of [
        [0.106, 0.683, 0.061, 0.052, 0.071, 0.36, 0.582],
        [0.15, 0.804, 0.068, 0.015, 0.011, 0.071, 0.502],
        [0.323, 0.618, 0.052, 0.019, 0.019, 0.141, 0.595],
      ])
        add(m, time + 0.021 * sign, s => {
          const a = s * TAU * 1.32 + 0.45 * sign,
            b = r * (1.49 - 0.99 * s);
          return [
            x + b * cos(a),
            y + b * sin(a),
            sign * z + 0.21 * b * cos(a + 1.51),
            w * cos(a),
            w * sin(a),
            0,
            0,
            0,
            w * 0.63,
          ];
        });
    }
    // The lifted ribs spiral past the crest of the foot, recrossing in
    // depth before the upper roll swells around the front of the breast.
    loop(
      [[0.42, 0.397], [1.18, 0.565], [1.45, 0.807]],
      [0.183, 0.206, 0.067, 0.026], [0.079, 0.216, 0.083, 0.042], [-0.046, 0.237, 0.091, 0.057],
      [-0.08, 0.269, 0.081, 0.045], [-0.041, 0.319, 0.037, 0.056], [0.046, 0.359, -0.022, 0.071],
      [0.163, 0.412, -0.064, 0.035], [0.116, 0.436, -0.032, 0.062], [0.003, 0.452, 0.029, 0.057],
      [-0.103, 0.49, 0.058, 0.057], [-0.148, 0.466, 0.071, 0.038], [-0.099, 0.411, 0.018, 0.057],
    );
    tips(
      [[0.21, 0.435], [0.71, 0.634]],
      [-0.396, 0.492, -0.006, 0.008], [-0.362, 0.461, -0.012, 0.025], [-0.316, 0.45, -0.023, 0.033],
      [-0.236, 0.417, -0.036, 0.065], [-0.191, 0.433, -0.047, 0.047], [-0.148, 0.487, -0.039, 0.055],
      [-0.168, 0.58, 0.019, 0.046], [-0.223, 0.673, 0.069, 0.067], [-0.263, 0.795, 0.046, 0.057],
      [-0.126, 0.94, 0.011, 0.074], [0.022, 0.953, -0.027, 0.025],
    );
    // Under the bead the returning lip encloses a narrow pocket of water.
    orbit(0.91, 0.555, 0.143, -1.72, 1.91, 0.201, 0.048, 0.016, 0.042);
    orbit(1.36, 0.666, 0.088, 1.29, 1.45, foot * 0.874, 0.038, 0.013, 0.047);
  } else {
    // Long, sloping meridians wind through the lathe. Some turn down
    // again past others which are still rising.
    const shoulder = { P: 0.469, B: 0.571, R: 0.712, Q: 0.746, K: 0.756 }[kind];
    const height = kind === 'R' ? h - DETAIL.crenel[1] : kind === 'B' ? 0.74 : edge.at(-1)[1];
    for (let i = 0; i < 10; i++) {
      const k = 2.4 * i + h * 7;
      const r = i % 3 === 0 ? 0.44 : 0.76;
      const twist = (i % 2 ? -1 : 1) * (kind === 'R' ? 2.2 : 4.7 + 0.76 * cos(k));
      add(i < 3 ? 0.57 : 1.25, i < 3 ? 0.381 + 0.061 * i : 0.453 + 0.049 * i, s => {
        let v = i % 3 === 1 ? 1 - s : s;
        v += 0.078 * sin(7 * v + k) * sin(PI * v);
        const y = mix(0.118 + 0.049 * sin(k), height, v);
        const a = k + twist * v + 0.44 * sin(7 * v + 1.31 * k);
        const R = radius(y),
          w = R * (0.55 + 0.12 * sin(a * 0.57));
        return [
          ...polar(R * (r + 0.095 * cos(4 * v + k)), y, a),
          ...polar(w, 0.25 * w * sin(a), a + PI * 0.5),
          ...polar(0.83 * w, 0, a),
        ];
      });
    }
    // A broad return flows down the stem and around the upper bead.
    // The widest part of the skirt meets the angular current of the foot.
    for (let i = 0; i < 4; i++) {
      const k = 1.35 + i * 1.87 + h * 4;
      add(i === 0 ? 0.54 : 1.03, [0.434, 0.551, 0.686, 0.824][i], s => {
        const theta = k + (i % 2 ? 1 : -1) * (6.83 * s + 0.23 * sin(s * 11 + k));
        const y = 0.155 + 0.058 * sin(4 * s + k) + (0.42 - 0.12 * cos(k)) * s * s;
        const r = radius(y);
        return [
          ...polar(r * (0.59 + 0.19 * cos(7 * s + k)), y, theta),
          ...polar(0.41 * r, 0, theta),
          ...polar(0.18 * r, 0.07, theta + 1.57),
        ];
      });
    }
    const collar = radius(shoulder);
    orbit(0.59, 0.48, shoulder, 0.94, 0.14, 0.83 * collar, 0.043, 0.025, 0.032);
    orbit(0.76, 0.817, shoulder, -1.23, 1.8, 0.66 * collar, 0.052, 0.051, 0.037);
    if (kind === 'R') {
      const [gap, depth, edge] = DETAIL.crenel;
      const r = edge - 0.048;
      orbit(1.17, 0.588, 0.697, -1.59, 0.91, 0.198, 0.071, 0.035, 0.069);
      orbit(0.97, 0.824, 0.756, 1.34, -1.38, 0.182, 0.077, 0.027, 0.039);
      for (let i = 0; i < 6; i++) {
        const theta = (i * TAU) / 6,
          half = PI / 6 - Math.asin((0.5 * gap) / r);
        arc(
          0.69,
          0.488 + 0.069 * ((i * 5) % 6),
          [
            [...polar(0.16, 0.63, theta - 0.53), 0.055],
            [...polar(r, h - depth, theta - half * 0.81), 0.049],
            [...polar(r, h - 0.025, theta - half * 0.58), 0.039],
            [...polar(r, h - 0.031, theta + half * 0.62), 0.041],
            [...polar(0.18, h - depth - 0.056, theta + half), 0.036],
          ],
          polar(1, 0, theta),
        );
      }
    } else if (kind === 'K') {
      const [cy, w, dy, , top, sx, , low] = DETAIL.cross;
      // A pair of vortices fill the cap and feed both arms. Return on
      // the opposite side of the vertical, crossing in depth at the foot.
      orbit(1.45, 0.537, 0.972, 1.46, 0.82, 0.167, 0.042, 0.036, 0.071);
      orbit(1.34, 0.798, 1.007, -1.26, 3.12, 0.124, 0.089, 0.029, 0.049);
      for (const side of [-1, 1]) {
        arc(0.56, 0.437 + 0.072 * side, [
          [side * 0.13, 0.747, 0.014, 0.053],
          [side * 0.165, 0.962, -0.047, 0.074],
          [side * 0.062, 1.046, -0.017, 0.063],
          [0, low, 0.009, 0.036],
          [0, cy, 0.009, 0.027],
          [side * w, cy, 0.002, 0.019],
          [0, cy + 0.004, -0.013, 0.023],
          [0, top, 0.009, 0.018],
        ]);
        arc(0.57, 0.765 + 0.092 * side, [
          [0.001, top - 0.01, 0.001, sx],
          [side * 0.006, cy + 0.012, side * 0.011, 0.026],
          [side * (w - 0.009), cy, 0.012, dy],
          [0, cy - 0.008, -0.015, 0.031],
          [0, low, -0.014, 0.033],
          [side * 0.041, 1.063, 0.011, 0.052],
          [side * 0.159, 0.988, 0.023, 0.055],
          [side * 0.093, 0.872, 0.052, 0.064],
        ]);
      }
      orbit(0.46, 0.858, 1.083, 1.46, 0, 0.023, 0.025, 0.061, 0.033);
    } else if (kind === 'Q') {
      const [tip, y, , , base] = DETAIL.tines;
      orbit(1.02, 0.541, 0.971, -1.37, -1.2, 0.172, 0.041, 0.021, 0.061);
      orbit(1.05, 0.701, 0.924, 1.57, 1.4, 0.128, 0.065, 0.067, 0.048);
      orbit(0.47, 0.798, 1.132, 1.23, 0.34, 0.039, 0.026, 0.035, 0.029);
      for (let i = 0; i < 8; i++) {
        const a = (i * PI) / 4;
        arc(
          0.215,
          0.53 + 0.042 * ((3 * i) % 8),
          [
            [...polar(0.13, base - 0.103, a - 0.61), 0.039],
            [...polar(0.19, base, a - 0.16), 0.026],
            [...polar(tip, y, a), 0.018],
            [...polar(0.202, base, a + 0.13), 0.019],
          ],
          polar(1, 0, a),
        );
      }
    } else if (kind === 'B') {
      // Route the mitre along both lips of its diagonal. The stream
      // through the bead comes round the blind end of the opening.
      const [x, y, ex, ey, gap] = DETAIL.slit;
      const a = Math.atan2(ey - y, ex - x);
      const lip = (side, t, z, r) => {
        const w = gap + r;
        return [x + t * cos(a) - side * w * sin(a), y + t * sin(a) + side * w * cos(a), z, r];
      };
      for (const side of [-1, 1]) {
        arc(
          0.94,
          0.49 + 0.058 * side,
          [
            [0.096, 0.525, 0.022, 0.035], [-0.03, 0.636, -0.065, 0.054], [-0.128, 0.754, -0.024, 0.051],
            [-0.096, 0.858, 0.016, 0.068], [-0.038, 0.94, 0.021, 0.051], [0.001, 1, -0.012, 0.029],
            [0, h - 0.016, 0.004, 0.02],
          ].map(([x, y, z, r]) => [x, y, z * side, r]),
        );
        arc(1.13, 0.647 + 0.069 * side, [
          [-0.103, 0.61, 0.007, 0.036],
          [-0.055, 0.699, -0.067 * side, 0.055],
          lip(-1, 0.04, 0.006, 0.044),
          lip(-1, 0.124, 0.05 * side, 0.036),
          lip(-1, 0.185, 0.012, 0.024),
          [0.122, 0.754, -0.052 * side, 0.039],
          [0.048, 0.656, -0.067 * side, 0.058],
          [0.067, 0.561, 0.044, 0.039],
        ]);
        arc(1.02, 0.808 + 0.071 * side, [
          [0.118, 0.536, 0.021, 0.041],
          [-0.051, 0.679, 0.051 * side, 0.049],
          [-0.096, 0.761, 0.012, 0.049],
          lip(1, 0.062, -0.057 * side, 0.045),
          lip(1, 0.156, -0.016, 0.044),
          [0.003, 0.951, 0.03 * side, 0.042],
          [0, 1.04, 0.003, 0.027],
        ]);
      }
      orbit(0.29, 0.7, 1.029, 1.14, 0.47, 0.031, 0.017, 0.018, 0.025);
    } else if (kind === 'P') {
      orbit(0.83, 0.575, 0.676, 1.3, 0.47, 0.091, 0.073, 0.064);
      orbit(0.97, 0.73, 0.628, -1.42, -0.56, 0.062, 0.059, 0.058);
      orbit(0.87, 0.46, 0.642, -1.45, -1.14, 0.088, 0.048, 0.05, 0.071);
      orbit(0.77, 0.83, 0.683, 1.61, -2.5, 0.067, 0.052, 0.052);
      for (let i = 0; i < 3; i++) {
        const angle = i * 2.29;
        add(0.89, 0.56 + i * 0.135, s => {
          const a = angle + 6.94 * s,
            y = 0.649 + 0.101 * cos(a + 0.7);
          const b = 1.41 * s + angle;
          return [
            ...polar(0.095 * sin(a + 0.7), y, b),
            ...polar(0.047, 0, b + PI * 0.5),
            ...polar(0.039, 0.03 * sin(a), b),
          ];
        });
      }
    }
  }

  // Let a little of the pigment follow the carved undercuts themselves.
  // Each path is traced over connected triangle edges, including the cut
  // of the mitre, both loops of the foot and the top of the cross.
  const { vertices } = wispPaths(mesh, kind);
  for (const [j, index] of (kind === 'N' ? [0, 2] : [0, TIP_STRAND, 1, 2, 5, 8, 12, 14]).entries()) {
    const stride = 6 * (SEGMENTS + 1);
    add(kind === 'N' ? (j === 0 ? 0.22 : 0.071) : j < 2 ? 0.28 : 0.38, 0.402 + 0.068 * j, s => {
      const p = s * SEGMENTS,
        k = Math.min(SEGMENTS - 1, Math.floor(p));
      const n = index * stride + k * 6;
      const v = new Array(6);
      for (let i = 0; i < 6; i++) v[i] = mix(vertices[n + i], vertices[n + i + 6], p - k);
      const normal = v.slice(3);
      const tangent = minus(vertices.subarray(n + 6, n + 9), vertices.subarray(n, n + 3));
      const r = 0.028 + 0.012 * sin(s * 8 + index);
      return [
        v[0] - 0.009 * v[3],
        v[1] - 0.009 * v[4],
        v[2] - 0.009 * v[5],
        ...scaled(cross(normal, tangent), r),
        ...scaled(normal, r * 0.67),
      ];
    });
  }
  if (kind === 'N') {
    // The forward edge returns under the jaw. Its light, first loop
    // is still almost all water between the eye and the nose.
    arc(0.287, 0.343, [
      [-0.124, 0.714, -0.017, 0.033], [-0.006, 0.87, 0.015, 0.041], [0.078, 0.857, 0.041, 0.029],
      [0.139, 0.803, 0.066, 0.031], [0.178, 0.723, 0.056, 0.036], [0.239, 0.668, 0.055, 0.037],
      [0.314, 0.637, 0.046, 0.04], [0.346, 0.596, 0.032, 0.038], [0.337, 0.568, -0.012, 0.027],
      [0.314, 0.549, -0.033, 0.027], [0.265, 0.584, -0.036, 0.042], [0.233, 0.622, -0.056, 0.041],
      [0.124, 0.673, -0.062, 0.058], [0.074, 0.71, -0.042, 0.048], [0.139, 0.733, -0.012, 0.016],
    ]);
    arc(0.236, 0.362, [
      [0.012, 0.631, -0.064, 0.034], [0.102, 0.812, -0.047, 0.034], [0.115, 0.902, -0.057, 0.029],
      [0.089, 1.027, -0.052, 0.008], [0.045, 0.931, -0.036, 0.028], [-0.037, 0.873, -0.016, 0.022],
      [-0.133, 0.696, 0.051, 0.061], [-0.167, 0.536, 0.051, 0.024], [-0.224, 0.499, 0.017, 0.006],
    ]);
    // One broad ascending fold joins the upper bead of the plinth to
    // the breast. The returning exterior lip throws a much finer curl.
    arc(0.35, 0.339, [
      [-0.244, 0.059, 0.1, 0.028], [-0.183, 0.18, 0.128, 0.043], [-0.227, 0.249, 0.08, 0.049],
      [-0.203, 0.301, 0.047, 0.063], [-0.103, 0.319, -0.027, 0.046], [0.006, 0.378, -0.059, 0.064],
      [0.153, 0.388, -0.051, 0.037], [0.178, 0.418, -0.019, 0.032], [0.118, 0.452, 0.03, 0.046],
      [0.037, 0.461, 0.03, 0.076], [-0.063, 0.53, 0.089, 0.042], [-0.073, 0.61, 0.077, 0.022],
    ]);
    arc(
      0.302,
      0.379,
      [
        [0.256, 0.33, 0.009, 0.006], [0.302, 0.337, -0.01, 0.023], [0.197, 0.399, -0.016, 0.026],
        [0.108, 0.353, 0.038, 0.044], [0.04, 0.294, 0.028, 0.041], [0.1, 0.232, 0.018, 0.036],
        [0.207, 0.192, 0.032, 0.043], [0.19, 0.153, 0.097, 0.036], [0.073, 0.119, 0.195, 0.023],
        [-0.08, 0.096, 0.23, 0.057], [-0.224, 0.091, 0.16, 0.02],
      ],
      undefined,
      { fringe: true },
    );
    // Deep return around the far surface of the mane. These broad
    // membranes arrive before the long, very light strays have caught up.
    arc(
      1.83,
      0.813,
      [
        [-0.117, 0.441, -0.03, 0.043], [-0.223, 0.478, -0.025, 0.065], [-0.274, 0.558, -0.047, 0.048],
        [-0.288, 0.689, -0.006, 0.071], [-0.216, 0.798, 0.052, 0.056], [-0.118, 0.824, 0.087, 0.067],
        [-0.024, 0.905, 0.049, 0.07], [0.052, 0.91, 0.041, 0.05], [0.089, 0.861, -0.008, 0.023],
      ],
      undefined,
      { fringe: true },
    );
    arc(
      1.61,
      0.821,
      [
        [-0.362, 0.475, 0.024, 0.009], [-0.293, 0.496, 0.014, 0.027], [-0.246, 0.558, 0.047, 0.068],
        [-0.218, 0.675, 0.024, 0.059], [-0.263, 0.791, -0.038, 0.081], [-0.214, 0.87, -0.054, 0.054],
        [-0.213, 0.904, -0.011, 0.029], [-0.266, 0.885, 0.028, 0.013], [-0.381, 0.919, 0.05, 0.004],
      ],
      undefined,
      { fringe: true },
    );
    arc(1.83, 0.842, [
      [0.171, 0.18, 0.02, 0.027], [0.044, 0.233, -0.047, 0.047], [0.051, 0.314, -0.058, 0.064],
      [0.162, 0.39, -0.04, 0.077], [0.136, 0.436, 0.018, 0.056], [0.012, 0.42, 0.049, 0.064],
      [-0.095, 0.339, 0.05, 0.056], [-0.218, 0.303, 0.033, 0.071], [-0.26, 0.265, -0.028, 0.069],
      [-0.133, 0.186, -0.063, 0.037], [-0.018, 0.174, -0.126, 0.058],
    ]);
    arc(
      0.94,
      0.774,
      [
        [0.039, 0.165, -0.092, 0.047], [-0.119, 0.217, -0.041, 0.064], [-0.212, 0.309, 0.013, 0.048],
        [-0.276, 0.332, 0.037, 0.044], [-0.334, 0.3, 0.03, 0.062], [-0.308, 0.271, -0.039, 0.052],
        [-0.175, 0.238, -0.05, 0.049], [-0.082, 0.302, -0.032, 0.046], [0.038, 0.365, 0.015, 0.017],
      ],
      undefined,
      { fringe: true },
    );
    // The long return down the other side of the neck splits under
    // the breast. One wall curls out into water, the other joins the
    // advancing rim of the pedestal.
    arc(1.36, 0.541, [
      [-0.297, 0.352, -0.051, 0.006], [-0.333, 0.305, -0.048, 0.025], [-0.3, 0.293, -0.019, 0.051],
      [-0.202, 0.296, 0.032, 0.059], [-0.108, 0.342, 0.076, 0.076], [-0.04, 0.385, 0.079, 0.058],
      [0.078, 0.419, 0.046, 0.073], [0.137, 0.396, 0.005, 0.037], [0.101, 0.361, -0.029, 0.042],
      [0.027, 0.308, -0.066, 0.061], [0.072, 0.239, -0.09, 0.078], [0.151, 0.2, -0.124, 0.035],
      [0.194, 0.154, -0.072, 0.026], [0.212, 0.117, 0.047, 0.042],
    ]);
    arc(0.878, 0.556, [
      [0.194, 0.39, 0.012, 0.011], [0.184, 0.436, 0.043, 0.04], [0.1, 0.453, 0.076, 0.057],
      [0.016, 0.429, 0.042, 0.077], [-0.068, 0.498, 0.004, 0.042], [-0.056, 0.569, -0.043, 0.041],
      [0.005, 0.646, -0.063, 0.074], [0.073, 0.701, -0.052, 0.046], [0.141, 0.685, 0.005, 0.061],
      [0.217, 0.639, 0.049, 0.042], [0.299, 0.596, 0.053, 0.041], [0.319, 0.558, 0.03, 0.012],
    ]);
    // A single continuous return over the forehead, into the soft lip
    // and along the underside of the cheek, behind the first circuit.
    arc(0.79, 0.536, [
      [-0.199, 0.674, 0.009, 0.028], [-0.119, 0.822, 0.039, 0.053], [-0.052, 0.869, 0.071, 0.069],
      [0.036, 0.874, 0.077, 0.057], [0.128, 0.854, 0.06, 0.037], [0.188, 0.796, 0.058, 0.03],
      [0.258, 0.676, 0.059, 0.051], [0.329, 0.624, 0.031, 0.049], [0.341, 0.571, 0.018, 0.034],
      [0.308, 0.553, -0.001, 0.029], [0.265, 0.567, -0.029, 0.044], [0.241, 0.545, -0.041, 0.035],
      [0.197, 0.605, -0.061, 0.045], [0.152, 0.643, -0.056, 0.082], [0.063, 0.691, -0.026, 0.051],
      [0.019, 0.745, 0.004, 0.047],
    ]);
    // The wave splits at the lip of the foot. A short, flatter roll
    // returns against the torus and disappears behind it.
    arc(1.18, 0.561, [
      [-0.263, 0.092, 0.055, 0.032], [-0.212, 0.13, 0.126, 0.047], [-0.062, 0.116, 0.242, 0.06],
      [0.091, 0.074, 0.234, 0.05], [0.068, 0.039, 0.193, 0.021], [-0.098, 0.037, 0.158, 0.022],
      [-0.169, 0.068, 0.129, 0.028], [-0.105, 0.089, 0.11, 0.031], [0.061, 0.086, 0.149, 0.032],
      [0.192, 0.065, 0.117, 0.052], [0.274, 0.08, 0.033, 0.042], [0.214, 0.109, -0.127, 0.038],
      [0.082, 0.126, -0.209, 0.044], [-0.122, 0.154, -0.164, 0.045], [-0.171, 0.21, -0.024, 0.035],
    ]);
  }
}

// Lay the guides out as rows for linear sampling, also retaining the
// exact rest coordinates for calculating local delivery on the CPU.
export function guides(kind, mesh, field = kind === 'S' ? null : volume(mesh)) {
  const rows = [],
    rest = seats(kind, mesh, field);
  anatomy(kind, mesh, (weight, arrival, sample, { fringe = false, drain, forward = false } = {}) => {
    const points = new Float32Array(KNOTS * 9);
    for (let j = 0; j < KNOTS; j++) points.set(sample(j / (KNOTS - 1)), 9 * j);
    let length = 0;
    for (let i = 9; i < points.length; i += 9) {
      length += hypot(points[i] - points[i - 9], points[i + 1] - points[i - 8], points[i + 2] - points[i - 7]);
    }
    // Airy exploratory routes, then two heavier surges. The last
    // inward roll carries the greatest share of the knight's mass.
    if (kind === 'N') {
      weight *= 0.098 + 0.583 * clamp((arrival - 0.41) / 0.166) + 1.01 * clamp((arrival - 0.684) / 0.147);
      if (fringe && arrival > 0.83) weight *= 0.83;
      const size = 0.735 + 0.265 * clamp((arrival - 0.433) / 0.122);
      for (let i = 0; i < points.length; i += 9) {
        for (let j = 3; j < 9; j++) points[i + j] *= size;
      }
      let low = 0,
        mid = 0;
      for (let i = 1; i < points.length; i += 9) {
        if (points[i] < 0.244) low++;
        else if (points[i] < 0.59) mid++;
      }
      const surge = clamp((arrival - 0.65) / 0.148);
      weight *= 1 + ((0.779 - 0.067 * surge) * mid - (0.442 - 0.16 * surge) * low) / KNOTS;
    }
    const path = drain ? new Float32Array(points.length) : points;
    if (drain) for (let i = 0; i < KNOTS; i++) path.set(drain(i / (KNOTS - 1)), i * 9);
    rows.push({ weight, arrival, points, landing: rest(path), fringe, length, forward });
  });
  return rows;
}
