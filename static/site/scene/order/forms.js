// Knots are [x,y,z,span] in the piece's local frame. A send assigns
// relative mass and mean time of arrival to a family of paths. Its
// branches are walks on the same graph, each prefixed by its share.
// The optional last three arguments scale span, speed and extra laps.
import { edge, network } from './circulation.js';
import { knight } from './knight.js';

function pawn(send) {
  // The descending return rejoins the foot on the opposite side from
  // the fast ascending vortex. One arm rolls under the bead and back
  // through the stem, the other turns in on itself inside the head.
  const port = [-0.139, 0.168, 0.022, 0.059],
    heel = [0.156, 0.087, -0.047, 0.075],
    rise = [0.068, 0.229, 0.045, 0.067],
    neck = [-0.032, 0.424, 0.024, 0.038],
    bead = [0.027, 0.509, -0.021, 0.033],
    top = [0.021, 0.694, 0.054, 0.058],
    centre = [-0.014, 0.573, 0.017, 0.042];
  const outer = edge(
    port,
    [-0.221, 0.09, 0.091, 0.056],
    [-0.072, 0.034, 0.204, 0.034],
    [0.129, 0.072, 0.142, 0.08],
    heel,
  );
  const low = edge(port, [-0.181, 0.092, -0.12, 0.063], [0.021, 0.056, -0.187, 0.069], heel);
  const back = edge(heel, [0.075, 0.094, -0.11, 0.059], [-0.044, 0.135, -0.065, 0.11], port);
  const crosscut = edge(
    port,
    [-0.209, 0.072, 0.001, 0.061],
    [-0.13, 0.056, -0.084, 0.073],
    [-0.146, 0.091, -0.158, 0.053],
    [-0.035, 0.052, -0.211, 0.072],
    [0.074, 0.035, -0.122, 0.051],
    [0.013, 0.09, 0.028, 0.108],
    [-0.047, 0.167, 0.073, 0.082],
    rise,
  );
  const drain = edge(
    neck,
    [-0.024, 0.315, -0.046, 0.044],
    [-0.061, 0.256, -0.022, 0.073],
    [0.029, 0.183, 0.079, 0.048],
    [0.172, 0.113, 0.096, 0.058],
    [0.186, 0.06, -0.088, 0.073],
    [0.033, 0.052, -0.14, 0.059],
    [-0.092, 0.06, -0.099, 0.081],
    [-0.167, 0.088, 0.017, 0.058],
    [-0.101, 0.063, 0.103, 0.061],
    [0.075, 0.071, 0.057, 0.077],
    heel,
  );
  const root = edge(
    heel,
    [0.085, 0.11, 0.11, 0.089],
    [-0.08, 0.162, 0.063, 0.052],
    [-0.038, 0.205, -0.044, 0.081],
    rise,
  );
  const crest = edge(
    rise,
    [0.06, 0.272, -0.038, 0.061],
    [-0.02, 0.334, -0.047, 0.037],
    [-0.055, 0.399, -0.011, 0.061],
    neck,
  );
  const inner = edge(
    rise,
    [-0.027, 0.262, 0.083, 0.045],
    [-0.06, 0.302, -0.008, 0.067],
    [0.038, 0.37, -0.037, 0.056],
    [0.032, 0.404, 0.032, 0.046],
    neck,
  );
  const rim = edge(
    neck,
    [-0.116, 0.466, 0.034, 0.057],
    [-0.025, 0.488, 0.094, 0.024],
    [0.097, 0.464, 0.03, 0.052],
    bead,
  );
  const lip = edge(neck, [-0.055, 0.458, -0.098, 0.046], [0.067, 0.469, -0.079, 0.063], bead);
  const crown = edge(
    bead,
    [0.007, 0.542, -0.029, 0.029],
    [-0.084, 0.601, -0.008, 0.037],
    [-0.073, 0.702, 0.033, 0.067],
    top,
  );
  const high = edge(
    bead,
    [0.033, 0.566, 0.005, 0.035],
    [0.085, 0.658, -0.048, 0.064],
    [0.019, 0.733, -0.042, 0.043],
    top,
  );
  const roll = edge(
    top,
    [0.081, 0.656, 0.027, 0.053],
    [0.026, 0.647, -0.061, 0.06],
    [-0.032, 0.621, -0.023, 0.045],
    centre,
  );
  const fall = edge(
    centre,
    [-0.023, 0.53, 0.021, 0.039],
    [0.031, 0.467, 0.029, 0.064],
    [0.008, 0.354, 0.03, 0.045],
    [-0.013, 0.266, -0.021, 0.081],
    port,
  );
  // Long exploratory paths, then the darker creases in their wake.
  send(0.71, 0.348, [[3, lip, crown, roll], [2, lip, high, roll]], 0.73, 1.42);
  send(0.68, 0.381, [[1, outer, root, crest, rim], [1, low, root, crest, rim]], 0.81, 1.26);
  send(0.53, 0.417, [[3, roll, fall, low, back], [1, roll, fall, outer, back]], 0.91, 1.28);
  send(1.26, 0.466, [[1, root, inner, rim, high, roll, fall, low]], 1.13, 1.54, 1);
  send(1.47, 0.493, [[2, crest, rim, crown, roll], [1, crest, lip, high, roll]], 1.07);
  send(1.31, 0.531, [[1, outer, root, inner], [2, outer, back, crosscut]], 1.21);
  send(1.21, 0.564, [[1, high, roll, fall]], 1.04);
  send(1.57, 0.603, [[1, crosscut, inner, drain, back]], 1.16, 1.18, 1);
  send(
    1.12,
    0.619,
    [
      [2, inner, lip, crown, roll, fall, crosscut],
      [1, inner, rim, crown, roll, fall, crosscut],
    ],
    1.27,
    1,
    1,
  );
  send(1.49, 0.638, [[1, crown, roll, fall, outer, root, crest, lip]], 1.14, 1, 1);
  send(1.69, 0.657, [[1, outer, root, crest, rim], [1, outer, back, crosscut]], 1.12, 0.9);
  send(1.29, 0.692, [[1, rim, crown, roll, fall, crosscut, crest]], 1.1, 1, 1);
  send(1.14, 0.715, [[1, roll, fall, low, root, crest, lip, crown]], 1.28, 1, 1);
  send(
    1.39,
    0.744,
    [
      [1, root, inner, lip, crown, roll, fall, low],
      [1, root, crest, rim, crown, roll, fall, low],
    ],
    1.26,
    1,
    1,
  );
  send(
    1.71,
    0.769,
    [
      [2, lip, high, roll, fall, crosscut, crest],
      [1, lip, crown, roll, fall, crosscut, crest],
    ],
    1.27,
    1,
    1,
  );
  send(1.27, 0.797, [[1, fall, outer, back]], 1.29);
  send(
    1.41,
    0.824,
    [
      [1, inner, rim, crown, roll, fall, crosscut],
      [1, inner, lip, high, roll, fall, crosscut],
    ],
    1.27,
    1,
    1,
  );
  send(1.32, 0.856, [[1, drain, back, outer]], 1.18);
  send(1.26, 0.886, [[1, high, roll, fall]], 1.35);
  send(1.12, 0.919, [[1, low, back, outer]], 1.22);
}

// A common weighted foot. The two shallow rolls carry pigment across
// one another beneath the deeper return. The rising side meets a
// different column for each role.
function pedestal(scale, bearing) {
  const c = scale * Math.cos(bearing),
    s = scale * Math.sin(bearing);
  const at = (x, y, z, w) => [c * x - s * z, y, s * x + c * z, w * scale];
  const heel = at(-0.226, 0.064, 0.093, 0.076),
    toe = at(0.212, 0.082, -0.032, 0.061),
    core = at(0.018, 0.189, -0.051, 0.094),
    rise = at(-0.081, 0.255, 0.067, 0.076);
  const roll = edge(
    heel,
    at(-0.074, 0.048, 0.252, 0.053),
    at(0.123, 0.046, 0.24, 0.05),
    at(0.26, 0.069, 0.129, 0.047),
    toe,
  );
  const bowl = edge(
    toe,
    at(0.184, 0.044, -0.192, 0.065),
    at(-0.01, 0.09, -0.263, 0.044),
    at(-0.176, 0.064, -0.191, 0.068),
    at(-0.254, 0.091, -0.061, 0.059),
    heel,
  );
  const inlet = edge(
    heel,
    at(-0.146, 0.111, 0.041, 0.074),
    at(-0.079, 0.051, -0.013, 0.103),
    at(0.063, 0.045, 0.108, 0.098),
    at(0.156, 0.071, 0.123, 0.07),
    toe,
  );
  const lift = edge(
    toe,
    at(0.154, 0.135, -0.098, 0.072),
    at(-0.007, 0.138, -0.177, 0.051),
    at(-0.152, 0.171, -0.097, 0.044),
    at(-0.062, 0.179, 0.035, 0.049),
    at(0.071, 0.164, 0.109, 0.053),
    at(0.12, 0.181, 0.011, 0.062),
    core,
  );
  const surge = edge(
    heel,
    at(-0.162, 0.129, 0.081, 0.074),
    at(0.007, 0.157, 0.161, 0.069),
    at(0.107, 0.172, 0.119, 0.048),
    at(0.093, 0.197, -0.017, 0.066),
    core,
  );
  const low = edge(
    core,
    at(0.144, 0.096, -0.109, 0.071),
    at(0.04, 0.045, -0.158, 0.046),
    at(-0.092, 0.041, -0.148, 0.052),
    at(-0.035, 0.097, -0.046, 0.081),
    at(-0.152, 0.134, 0.123, 0.052),
    heel,
  );
  const upper = edge(core, at(-0.059, 0.193, -0.114, 0.063), at(-0.119, 0.198, -0.018, 0.066), rise);
  const fall = edge(
    rise,
    at(0.023, 0.206, 0.118, 0.063),
    at(0.127, 0.165, 0.09, 0.072),
    at(0.041, 0.125, -0.013, 0.103),
    toe,
  );
  return { heel, toe, core, rise, roll, bowl, inlet, lift, surge, low, upper, fall };
}

// Two streams braid around the shaft. They part below the oblique
// cut, one rising to the finial, the other curling back inside the
// short lip. They meet again below the slit on the far side.
function bishop(send) {
  const { core, rise, toe, roll, bowl, inlet, lift, surge, low, upper, fall } = pedestal(0.947, 0.34);
  // The returning current doubles back under the crest of the base.
  const scoop = edge(
    toe,
    [0.128, 0.13, 0.104, 0.069],
    [0.045, 0.089, 0.126, 0.060],
    [0.084, 0.066, -0.056, 0.072],
    [-0.062, 0.091, -0.136, 0.07],
    [-0.11, 0.149, 0.011, 0.073],
    [-0.039, 0.153, 0.084, 0.071],
    core,
  );
  const throat = [-0.025, 0.516, -0.028, 0.047],
    fork = [0.009, 0.668, 0.022, 0.054],
    small = [0.114, 0.795, -0.023, 0.047],
    high = [-0.026, 0.918, 0.031, 0.051],
    crest = [-0.008, 1.018, -0.006, 0.024],
    back = [-0.051, 0.667, -0.039, 0.045];
  const near = edge(rise, [0.047, 0.323, 0.085, 0.063], [0.065, 0.431, -0.03, 0.061], throat);
  const far = edge(
    core,
    [0.083, 0.26, -0.049, 0.083],
    [-0.017, 0.34, -0.081, 0.042],
    [-0.065, 0.43, 0.027, 0.071],
    throat,
  );
  const collar = edge(
    throat,
    [-0.122, 0.57, 0.034, 0.058],
    [0.007, 0.589, 0.117, 0.043],
    [0.118, 0.565, 0.026, 0.041],
    [0.058, 0.604, -0.024, 0.058],
    fork,
  );
  const well = edge(
    throat,
    [0.005, 0.559, -0.102, 0.052],
    [0.12, 0.571, -0.009, 0.066],
    [0.012, 0.611, 0.047, 0.052],
    fork,
  );
  const up = edge(
    fork,
    [-0.066, 0.683, 0.037, 0.028],
    [-0.116, 0.768, 0.054, 0.058],
    [-0.093, 0.869, 0.012, 0.041],
    high,
  );
  const seam = edge(
    fork,
    [-0.051, 0.673, -0.022, 0.032],
    [-0.102, 0.74, -0.021, 0.039],
    [-0.039, 0.824, 0.087, 0.038],
    high,
  );
  const tip = edge(high, [0.051, 0.932, 0.021, 0.03], [0.012, 0.983, -0.014, 0.018], crest);
  const curl = edge(
    crest,
    [0.034, 1.031, -0.003, 0.015],
    [0.004, 1.061, 0.019, 0.022],
    [-0.025, 1.035, 0.006, 0.015],
    [-0.005, 0.99, 0.016, 0.021],
    [-0.008, 0.891, -0.045, 0.053],
    [-0.098, 0.776, -0.05, 0.066],
    back,
  );
  const crown = edge(
    high,
    [0.046, 0.859, -0.018, 0.044],
    [-0.022, 0.819, -0.049, 0.064],
    [-0.083, 0.746, -0.024, 0.046],
    back,
  );
  const lowLip = edge(fork, [0.061, 0.742, 0.082, 0.048], [0.144, 0.741, 0.019, 0.032], small);
  const highLip = edge(
    fork,
    [0.062, 0.747, -0.04, 0.049],
    [0.13, 0.82, -0.029, 0.033],
    [0.148, 0.796, 0.004, 0.034],
    small,
  );
  const hook = edge(
    small,
    [0.076, 0.757, 0.044, 0.048],
    [0.064, 0.684, -0.041, 0.047],
    [0.033, 0.668, -0.083, 0.039],
    back,
  );
  const reverse = edge(
    back,
    [-0.078, 0.605, 0.017, 0.046],
    [-0.021, 0.572, 0.096, 0.053],
    [-0.021, 0.468, 0.056, 0.052],
    [0.012, 0.378, 0.017, 0.062],
    [-0.066, 0.339, -0.051, 0.064],
    rise,
  );
  const inside = edge(
    back,
    [-0.073, 0.603, -0.013, 0.049],
    [-0.021, 0.544, -0.073, 0.054],
    [0.055, 0.486, -0.014, 0.044],
    [0.023, 0.359, 0.033, 0.071],
    [-0.018, 0.267, 0.049, 0.066],
    core,
  );
  send(0.43, 0.324, [[2, near, well, up, tip, curl], [1, near, well, lowLip, hook]], 0.71, 1.92);
  send(0.31, 0.333, [[1, bowl, surge, upper, near]], 0.74, 1.52);
  send(0.42, 0.351, [[1, roll, lift, far, collar]], 0.71, 1.57);
  send(0.47, 0.374, [[1, curl, reverse, fall]], 0.72, 1.55);
  send(0.39, 0.419, [[2, highLip, hook, inside], [1, highLip, hook, reverse]], 0.83, 1.28);
  send(0.68, 0.451, [[1, lift, upper, fall, bowl, roll]], 0.96, 1, 1);
  send(0.91, 0.486, [[1, crown, inside, far]], 0.83);
  send(1.28, 0.512, [[1, low, inlet, lift]], 1, 1.04, 1);
  send(1.17, 0.525, [[2, well, seam, tip], [1, well, highLip]], 0.99);
  send(0.87, 0.542, [[1, hook, reverse, near, collar, lowLip]], 0.89, 1.42, 1);
  send(1.19, 0.555, [[1, roll, scoop, upper, near]], 0.88);
  send(1.43, 0.59, [[1, far, collar, up, tip, curl, inside]], 1.03, 1.16, 1);
  send(1.41, 0.612, [[1, bowl, surge, low], [1, bowl, inlet, scoop]], 1.12);
  send(1.31, 0.616, [[1, crown, reverse, fall]], 1.17);
  send(1.34, 0.632, [[1, near, well, lowLip, hook, reverse]], 1.14, 1, 1);
  send(
    1.23,
    0.654,
    [
      [2, collar, seam, tip, curl, reverse, near],
      [1, collar, highLip, hook, reverse, near],
    ],
    1.01,
    1,
    1,
  );
  send(1.59, 0.669, [[1, inlet, scoop, low]], 1.19, 1, 1);
  send(1.46, 0.68, [[1, scoop, low, roll]], 1.04, 0.99, 1);
  send(1.48, 0.706, [[1, inside, far, well, lowLip, hook]], 1.18, 1, 1);
  send(1.37, 0.733, [[1, seam, crown, inside, far, well], [1, seam, tip, curl, reverse, near, well]], 1.12, 1, 1);
  send(1.21, 0.745, [[1, reverse, fall, lift, far, well, lowLip, hook]], 1.22, 1, 1);
  send(1.72, 0.772, [[1, surge, low, inlet], [1, surge, upper, near]], 1.14);
  send(1.41, 0.784, [[1, up, crown, reverse, near, well]], 1.17, 1, 1);
  send(1.56, 0.81, [[1, highLip, hook, inside, low, surge, far, well]], 1.18, 1, 1);
  send(1.61, 0.837, [[1, near, collar, up, crown, reverse], [1, near, well, lowLip, hook, reverse]], 1.18, 1, 1);
  send(1.61, 0.856, [[1, scoop, upper, fall, bowl, roll]], 1.21, 1, 1);
  send(1.29, 0.872, [[1, surge, far, collar]], 1.26);
  send(1.32, 0.905, [[1, tip, curl, reverse, fall]], 1.13);
  send(1.22, 0.919, [[1, low, inlet, scoop]], 1.17);
}

// A fast upwelling spreads under the parapet. Each pair of merlons
// has a different lift, but all six returns feed the same downpour.
function rook(send) {
  const { core, rise, roll, bowl, inlet, lift, surge, low, upper, fall } = pedestal(1, -0.55);
  const gate = [-0.015, 0.626, 0.035, 0.111],
    well = [-0.022, 0.681, -0.05, 0.09],
    ledge = [0.087, 0.491, -0.022, 0.079];
  const up = edge(core, [0.132, 0.306, -0.038, 0.081], [0.101, 0.413, 0.071, 0.091], ledge);
  const swell = edge(
    rise,
    [-0.126, 0.359, 0.091, 0.069],
    [-0.069, 0.441, -0.013, 0.109],
    [-0.092, 0.529, -0.091, 0.09],
    [-0.096, 0.597, -0.003, 0.063],
    gate,
  );
  const lance = edge(rise, [0.044, 0.327, 0.066, 0.122], [0.012, 0.418, 0.113, 0.062], ledge);
  const thrust = edge(ledge, [0.119, 0.546, 0.067, 0.09], [0.081, 0.606, 0.092, 0.071], gate);
  const cross = edge(ledge, [0.047, 0.544, -0.089, 0.107], [-0.072, 0.584, -0.084, 0.069], gate);
  const pool = edge(
    well,
    [0.021, 0.706, 0.106, 0.083],
    [0.163, 0.725, 0.084, 0.054],
    [0.176, 0.69, -0.091, 0.067],
    [0.044, 0.655, -0.128, 0.076],
    gate,
  );
  const brim = edge(
    gate,
    [-0.126, 0.675, 0.103, 0.085],
    [-0.199, 0.724, 0.024, 0.056],
    [-0.16, 0.739, -0.121, 0.054],
    [-0.032, 0.68, -0.142, 0.09],
    well,
  );
  const plunge = edge(
    well,
    [0.033, 0.582, 0.009, 0.107],
    [-0.065, 0.458, 0.024, 0.075],
    [-0.097, 0.362, -0.07, 0.088],
    [0.016, 0.272, -0.091, 0.089],
    core,
  );
  const inside = edge(
    well,
    [-0.016, 0.57, -0.099, 0.089],
    [-0.052, 0.447, -0.04, 0.078],
    [0.029, 0.341, 0.086, 0.054],
    rise,
  );
  const crest = edge(
    gate,
    [0.087, 0.698, 0.149, 0.081],
    [0.044, 0.758, 0.213, 0.061],
    [-0.069, 0.753, 0.21, 0.049],
    [-0.188, 0.704, 0.094, 0.065],
    [-0.197, 0.681, -0.093, 0.051],
    [-0.107, 0.694, -0.173, 0.073],
    well,
  );
  const outer = edge(
    well,
    [0.096, 0.742, -0.181, 0.075],
    [0.195, 0.75, -0.093, 0.068],
    [0.198, 0.692, 0.039, 0.064],
    [0.156, 0.689, 0.114, 0.069],
    [0.08, 0.728, 0.182, 0.054],
    [-0.021, 0.669, 0.139, 0.091],
    gate,
  );
  const eddy = edge(
    gate,
    [0.125, 0.624, 0.064, 0.098],
    [0.145, 0.53, -0.022, 0.062],
    [0.104, 0.409, -0.079, 0.066],
    [-0.024, 0.331, -0.115, 0.068],
    [-0.075, 0.312, -0.069, 0.056],
    [0.009, 0.348, 0.02, 0.084],
    [0.069, 0.315, 0.1, 0.052],
    [0.095, 0.274, 0.047, 0.055],
    [0.061, 0.211, -0.069, 0.081],
    core,
  );
  const turns = edge(
    core,
    [-0.127, 0.161, -0.085, 0.061],
    [-0.168, 0.097, -0.123, 0.072],
    [-0.063, 0.04, 0.026, 0.083],
    [-0.029, 0.077, 0.139, 0.064],
    [-0.124, 0.064, 0.21, 0.057],
    [-0.171, 0.082, 0.124, 0.065],
    [-0.064, 0.044, 0.031, 0.051],
    [0.117, 0.097, -0.024, 0.067],
    [0.119, 0.063, -0.162, 0.061],
    core,
  );
  const merlon = Array.from({ length: 6 }, (_, i) => {
    const a = (i * Math.PI) / 3,
      wind = i % 2 ? -1 : 1;
    const at = (r, y, d, w) => [r * Math.cos(a + d * wind), y, r * Math.sin(a + d * wind), w];
    const shift = 0.014 * Math.cos(2.14 * i);
    return edge(
      gate,
      at(0.129, 0.705, -0.66, 0.081),
      at(0.214, 0.746, -0.268, 0.061),
      at(0.217, 0.833 + shift, -0.182, 0.051),
      at(0.208, 0.855 + shift, 0.059, 0.064),
      at(0.169, 0.838, 0.14, 0.046),
      at(0.168, 0.801, 0.012, 0.05),
      at(0.191, 0.754, 0.296, 0.077),
      at(0.145, 0.716, 0.742, 0.081),
      well,
    );
  });
  const [east, ne, north, west, sw, south] = merlon;
  send(0.46, 0.31, [[1, swell, east], [1, swell, west]], 0.81, 1.57);
  send(0.43, 0.324, [[1, lift, up, cross, brim], [2, lift, up, thrust, crest]], 0.79, 1.49);
  send(0.54, 0.341, [[1, inside, fall, bowl, surge]], 0.72, 1.66);
  send(0.46, 0.364, [[1, roll, lift, upper, swell]], 0.78, 1.72);
  send(0.42, 0.385, [[2, thrust, north, plunge], [1, thrust, sw, inside]], 0.78, 1.41);
  send(0.55, 0.403, [[1, low, inlet, lift, turns]], 0.83, 1.49, 1);
  send(0.44, 0.418, [[1, ne, pool], [1, south, pool]], 0.81, 1.57, 1);
  send(0.81, 0.438, [[1, lance, cross, brim, inside]], 0.93, 1, 1);
  send(0.84, 0.467, [[1, plunge, upper, fall, bowl, surge, up, thrust, brim]], 1.13, 1, 1);
  send(1.36, 0.501, [[1, roll, bowl, surge, up], [1, roll, lift, turns]], 1.05);
  send(1.19, 0.527, [[1, swell, north, inside], [2, swell, west, inside]], 1.07, 1, 1);
  send(1.21, 0.538, [[1, plunge, up, thrust, east]], 1.14, 1.31, 1);
  send(1.29, 0.563, [[1, lance, cross, ne, inside]], 1.04, 1.18, 1);
  send(1.42, 0.577, [[1, lift, low, roll], [1, lift, up, cross]], 1.17);
  send(1.12, 0.592, [[2, pool, south], [1, pool, sw]], 1);
  send(1.28, 0.603, [[1, fall, bowl, surge, upper]], 1.17, 1.09, 1);
  send(1.61, 0.623, [[1, inside, lance, thrust, crest], [1, inside, lance, cross, eddy]], 1.19);
  send(1.17, 0.639, [[1, up, cross, west, plunge], [1, up, cross, crest, outer]], 1.11);
  send(1.38, 0.661, [[1, bowl, surge, turns, low, roll]], 1.09, 1, 1);
  send(1.49, 0.678, [[1, brim, plunge, low], [1, brim, outer, ne]], 1.14);
  send(1.3, 0.694, [[1, surge, upper, swell, east, plunge, low]], 1.23, 1, 1);
  send(1.42, 0.71, [[1, cross, sw, inside, fall, lift, up]], 1.13, 1, 1);
  send(1.46, 0.739, [[1, roll, lift, up, thrust, eddy, low]], 1.21, 1, 1);
  send(1.37, 0.749, [[1, plunge, upper, swell, south], [1, plunge, up, cross, eddy]], 1.15);
  send(1.46, 0.761, [[2, inside, swell, brim], [1, inside, lance, cross, north]], 1.16);
  send(1.49, 0.781, [[1, low, inlet, lift, upper]], 1.26);
  send(1.68, 0.813, [[1, ne, outer, east, plunge, up, thrust]], 1.19, 1, 1);
  send(1.52, 0.827, [[1, up, thrust, south, plunge], [1, up, cross, north, plunge]], 1.22, 1, 1);
  send(1.58, 0.852, [[1, roll, bowl, surge, turns, low]], 1.21, 1, 1);
  send(1.47, 0.872, [[1, west, inside, fall]], 1.27);
  send(1.29, 0.898, [[1, lance, cross, sw]], 1.15);
  send(1.13, 0.919, [[1, brim, pool, brim], [2, brim, outer, crest]], 1.24);
}

// The centre opens like a fountain. The outermost eight streams turn
// at the beads and spiral back under the cup. The longer, thinner
// return through the finial moves independently of the fan.
function queen(send) {
  const { core, rise, roll, bowl, inlet, lift, surge, low, upper, fall } = pedestal(1.037, -1.24);
  const throat = [0.036, 0.674, -0.027, 0.059],
    breast = [0.011, 0.794, 0.041, 0.071],
    lip = [-0.035, 0.941, -0.008, 0.085],
    jewel = [0.021, 1.109, 0.003, 0.028],
    returnPoint = [0.009, 0.848, -0.061, 0.072];
  const up = edge(
    core,
    [-0.126, 0.284, -0.045, 0.071],
    [-0.052, 0.402, 0.058, 0.086],
    [0.063, 0.538, 0.047, 0.056],
    throat,
  );
  const inside = edge(
    core,
    [0.087, 0.3, 0.081, 0.084],
    [0.062, 0.417, -0.069, 0.053],
    [-0.06, 0.517, -0.051, 0.066],
    [-0.038, 0.591, 0.034, 0.037],
    throat,
  );
  const right = edge(
    rise,
    [0.042, 0.317, 0.103, 0.059],
    [0.074, 0.438, -0.043, 0.071],
    [0.029, 0.539, -0.071, 0.057],
    [-0.019, 0.61, -0.038, 0.057],
    throat,
  );
  const collar = edge(
    throat,
    [0.125, 0.739, -0.056, 0.038],
    [0.059, 0.753, 0.118, 0.063],
    [-0.082, 0.757, 0.097, 0.044],
    [-0.111, 0.726, 0.047, 0.059],
    breast,
  );
  const orient = edge(
    throat,
    [-0.055, 0.703, -0.085, 0.051],
    [-0.134, 0.746, -0.036, 0.057],
    [-0.074, 0.76, 0.079, 0.053],
    breast,
  );
  const fan = edge(breast, [-0.031, 0.84, 0.056, 0.047], [-0.078, 0.896, 0.066, 0.063], lip);
  const fanBack = edge(
    breast,
    [0.076, 0.84, -0.012, 0.042],
    [0.116, 0.903, 0.034, 0.069],
    [0.031, 0.957, 0.077, 0.057],
    lip,
  );
  const pin = edge(
    lip,
    [0.053, 0.976, 0.029, 0.051],
    [0.033, 1.025, -0.012, 0.052],
    [-0.012, 1.066, -0.016, 0.021],
    jewel,
  );
  const pearl = edge(
    jewel,
    [0.017, 1.15, -0.026, 0.031],
    [-0.033, 1.151, -0.006, 0.023],
    [0.003, 1.15, 0.031, 0.024],
    [0.041, 1.144, 0.003, 0.017],
    [0.015, 1.17, -0.003, 0.014],
    [-0.022, 1.128, -0.022, 0.029],
    [0.006, 1.051, 0.016, 0.028],
    [-0.029, 0.986, -0.067, 0.063],
    returnPoint,
  );
  const wave = edge(
    lip,
    [-0.164, 0.974, -0.031, 0.064],
    [-0.109, 0.948, 0.109, 0.049],
    [-0.03, 0.907, 0.091, 0.058],
    returnPoint,
  );
  const curl = edge(
    returnPoint,
    [0.053, 0.902, -0.103, 0.044],
    [0.121, 0.949, -0.073, 0.063],
    [0.118, 0.978, 0.058, 0.059],
    [-0.021, 0.976, 0.118, 0.043],
    lip,
  );
  const back = edge(
    returnPoint,
    [-0.062, 0.804, -0.046, 0.044],
    [-0.055, 0.728, 0.064, 0.077],
    [0.016, 0.649, 0.063, 0.047],
    [0.042, 0.535, -0.008, 0.066],
    [-0.006, 0.403, -0.066, 0.053],
    [0.063, 0.316, -0.08, 0.084],
    core,
  );
  const reverse = edge(
    returnPoint,
    [0.046, 0.771, 0.047, 0.067],
    [-0.032, 0.716, 0.047, 0.071],
    [-0.044, 0.62, -0.009, 0.064],
    [0.008, 0.455, -0.045, 0.041],
    [-0.098, 0.371, 0.017, 0.078],
    rise,
  );
  const tine = Array.from({ length: 8 }, (_, i) => {
    const a = (i * Math.PI) / 4,
      side = i % 2 ? 1 : -1;
    const at = (r, y, d, w) => [r * Math.cos(a + side * d), y, r * Math.sin(a + side * d), w];
    const lead = 0.52 + 0.25 * Math.cos(a * 3);
    return edge(
      lip,
      at(0.104, 0.912, -lead, 0.065),
      at(0.16, 0.951, -0.18, 0.042),
      at(0.192, 0.988, -0.064, 0.021),
      at(0.204, 1.024, -0.022, 0.016),
      at(0.226, 1.069, -0.012, 0.018),
      at(0.214, 1.068, 0.043, 0.019),
      at(0.198, 1.021, 0.024, 0.014),
      at(0.188, 0.984, 0.067, 0.027),
      at(0.159, 0.96, 0.279, 0.043),
      at(0.093, 0.909, 0.7, 0.059),
      returnPoint,
    );
  });
  send(0.46, 0.307, [[1, up, orient, fan, wave], [1, up, orient, fanBack, tine[4]]], 0.68, 1.93);
  send(0.28, 0.328, [[1, bowl, surge, inside]], 0.74, 1.67);
  send(0.36, 0.339, [[1, roll, lift, upper, right]], 0.78, 1.54);
  send(0.26, 0.352, [[1, back, low, roll]], 0.84, 1.67);
  send(0.38, 0.367, [[2, fan, pin, pearl], [1, fan, tine[0]]], 0.77, 1.74);
  send(0.37, 0.379, [[1, collar, fanBack, tine[6], reverse]], 0.73, 1.78);
  send(0.61, 0.417, [[1, inlet, bowl, surge, upper]], 0.89);
  send(0.54, 0.431, [[1, curl, tine[2]], [1, curl, tine[7]]], 0.86, 1.25, 1);
  send(0.84, 0.464, [[1, inside, orient, fanBack]], 0.92);
  send(0.82, 0.477, [[1, reverse, fall, lift, low]], 0.94);
  send(0.76, 0.489, [[1, fan, tine[3]], [1, fan, tine[1]], [0.7, fan, tine[5]]], 0.96, 1.22);
  send(1.16, 0.518, [[1, upper, right, collar, fan, pin, pearl, back]], 0.96, 1.46, 1);
  send(1.08, 0.527, [[1, low, roll, lift], [1, low, surge]], 1.04, 1.23, 1);
  send(1.18, 0.54, [[2, inside, collar, fanBack, tine[6], back], [1, inside, collar, fan, tine[1], back]], 0.92, 1, 1);
  send(1.34, 0.565, [[1, up, orient, fan, wave, back]], 1.07, 1.24, 1);
  send(1.27, 0.576, [[1, inlet, lift, upper, fall, bowl]], 1.13, 1.34, 1);
  send(1.32, 0.592, [[1, tine[2], curl, tine[0], back]], 1.08);
  send(1.44, 0.607, [[1, reverse, fall, lift, up]], 1.12);
  send(1.39, 0.622, [[2, pin, pearl, curl], [1, pin, pearl, reverse]], 1.03);
  send(1.51, 0.635, [[1, roll, lift, low], [1, roll, bowl, inlet]], 1.23);
  send(1.22, 0.654, [[1, wave, reverse, right, orient, fan]], 1.14, 1, 1);
  send(1.41, 0.662, [[1, fanBack, tine[7], curl, tine[3]]], 1.09);
  send(1.51, 0.677, [[1, surge, inside, collar]], 1.03);
  send(1.67, 0.696, [[1, low, inlet, bowl, surge]], 1.24, 1, 1);
  send(1.51, 0.721, [[1, back, up, orient, fan, wave], [1, back, inside, collar, fanBack, wave]], 1.11, 1, 1);
  send(1.59, 0.729, [[1, tine[4], curl, tine[5], back]], 1.14);
  send(1.64, 0.741, [[1, lift, upper, fall, bowl, roll]], 1.27, 1, 1);
  send(
    1.42,
    0.761,
    [
      [1, collar, fan, pin, pearl, reverse, right],
      [1, collar, fanBack, tine[2], reverse, right],
    ],
    1.12,
    1,
    1,
  );
  send(1.54, 0.776, [[1, reverse, right, orient, fanBack, wave]], 1.21, 1, 1);
  send(1.76, 0.793, [[1, roll, lift, low, roll]], 1.26);
  send(1.63, 0.804, [[1, fan, tine[5], reverse, right, orient], [1, fan, tine[1], back, up, orient]], 1.07, 1, 1);
  send(1.41, 0.83, [[1, bowl, surge, inside, collar]], 1.19);
  send(1.26, 0.851, [[1, wave, curl, tine[0], curl], [2, wave, curl, tine[4], curl]], 1.2, 1, 1);
  send(1.49, 0.869, [[1, up, orient, fan, pin]], 1.18);
  send(1.62, 0.883, [[1, pearl, reverse, fall]], 1.22);
  send(1.36, 0.902, [[1, inlet, lift, low]], 1.17);
  send(1.17, 0.928, [[1, fanBack, tine[7]], [1, fanBack, tine[6]]], 1.11);
}

// A slower, heavier roll double-backs under the head. The current
// reaching the cross is the last to leave the broad central eddy.
function king(send) {
  const { core, rise, roll, bowl, inlet, lift, surge, low, upper, fall } = pedestal(1.072, 0.68);
  const heart = [0.038, 0.473, 0.008, 0.109],
    throat = [-0.039, 0.667, 0.034, 0.072],
    base = [0.034, 0.801, -0.039, 0.086],
    crown = [-0.049, 0.941, 0.014, 0.093],
    ridge = [0.026, 1.013, 0.023, 0.063],
    stem = [-0.006, 1.093, -0.012, 0.028],
    fork = [0.003, 1.182, 0.009, 0.023],
    joint = [0.001, 1.2, -0.01, 0.021];
  const surgeUp = edge(core, [0.137, 0.284, -0.047, 0.104], [0.091, 0.372, 0.067, 0.087], heart);
  const left = edge(rise, [-0.091, 0.328, -0.062, 0.081], [-0.01, 0.399, -0.086, 0.091], heart);
  const up = edge(heart, [0.077, 0.544, -0.013, 0.062], [0.028, 0.605, 0.074, 0.051], throat);
  const deep = edge(heart, [-0.039, 0.523, -0.072, 0.079], [-0.048, 0.581, -0.011, 0.049], throat);
  const collar = edge(
    throat,
    [-0.142, 0.741, 0.042, 0.078],
    [-0.027, 0.761, 0.157, 0.049],
    [0.126, 0.749, 0.053, 0.052],
    [0.119, 0.77, -0.073, 0.07],
    base,
  );
  const arc = edge(
    throat,
    [0.073, 0.748, 0.103, 0.041],
    [0.148, 0.745, 0.037, 0.058],
    [0.067, 0.755, -0.116, 0.044],
    base,
  );
  const hold = edge(
    base,
    [-0.082, 0.858, -0.076, 0.063],
    [-0.156, 0.951, -0.041, 0.079],
    [-0.059, 0.999, -0.061, 0.073],
    [0.018, 0.976, 0.061, 0.081],
    crown,
  );
  const rush = edge(base, [0.056, 0.887, 0.063, 0.107], [-0.037, 0.927, 0.101, 0.054], crown);
  const turn = edge(
    crown,
    [-0.036, 0.928, -0.124, 0.046],
    [0.111, 0.932, -0.124, 0.061],
    [0.174, 0.958, -0.016, 0.074],
    [0.068, 0.965, 0.136, 0.049],
    [-0.048, 0.929, 0.126, 0.067],
    [-0.11, 0.946, 0.048, 0.053],
    ridge,
  );
  const peak = edge(
    crown,
    [-0.108, 0.968, -0.086, 0.068],
    [-0.025, 0.998, -0.134, 0.043],
    [0.096, 0.998, -0.057, 0.052],
    ridge,
  );
  const inward = edge(ridge, [0.023, 1.043, -0.031, 0.049], [-0.024, 1.049, -0.021, 0.046], stem);
  const spire = edge(stem, [-0.008, 1.145, 0.013, 0.017], fork);
  const top = edge(
    fork,
    [-0.011, 1.212, 0.008, 0.019],
    [-0.009, 1.259, -0.001, 0.016],
    [0.009, 1.273, 0.001, 0.011],
    [0.011, 1.231, -0.007, 0.02],
    joint,
  );
  const west = edge(
    fork,
    [-0.054, 1.183, 0.007, 0.023],
    [-0.09, 1.196, -0.011, 0.018],
    [-0.062, 1.199, -0.008, 0.015],
    joint,
  );
  const east = edge(
    fork,
    [0.032, 1.181, -0.009, 0.021],
    [0.087, 1.184, -0.004, 0.019],
    [0.093, 1.197, 0.007, 0.014],
    [0.035, 1.201, 0.011, 0.021],
    joint,
  );
  const sink = edge(
    joint,
    [0.009, 1.142, -0.008, 0.023],
    [0.009, 1.085, 0.018, 0.029],
    [-0.049, 1.01, 0.079, 0.064],
    crown,
  );
  const inside = edge(
    stem,
    [0.041, 1.02, 0.036, 0.039],
    [0.072, 0.961, -0.017, 0.077],
    [0.015, 0.873, -0.079, 0.079],
    base,
  );
  const down = edge(
    ridge,
    [-0.049, 0.978, 0.049, 0.076],
    [-0.059, 0.889, 0.044, 0.058],
    [0.042, 0.791, 0.073, 0.063],
    [0.066, 0.696, 0.018, 0.066],
    [-0.036, 0.56, 0.021, 0.07],
    heart,
  );
  const rest = edge(
    crown,
    [0.063, 0.885, -0.031, 0.072],
    [-0.048, 0.795, -0.051, 0.063],
    [-0.128, 0.75, -0.073, 0.056],
    [-0.042, 0.724, 0.026, 0.09],
    throat,
  );
  const drop = edge(
    base,
    [0.036, 0.716, -0.097, 0.072],
    [0.026, 0.629, -0.042, 0.065],
    [0.062, 0.492, 0.023, 0.074],
    [-0.051, 0.416, 0.052, 0.081],
    [-0.112, 0.303, 0.017, 0.106],
    rise,
  );
  const lower = edge(
    heart,
    [-0.067, 0.405, 0.013, 0.081],
    [-0.104, 0.318, 0.083, 0.079],
    [0.006, 0.283, 0.123, 0.063],
    [0.044, 0.23, 0.061, 0.074],
    core,
  );
  send(0.52, 0.313, [[1, left, up, collar, rush, turn], [1, left, up, arc, hold, peak]], 0.73, 1.64);
  send(0.37, 0.339, [[1, roll, lift, surgeUp, deep]], 0.69, 1.82);
  send(0.43, 0.357, [[1, down, lower, low, inlet]], 0.78, 1.49);
  send(0.51, 0.369, [[1, turn, inward, inside, drop]], 0.71, 1.56);
  send(0.63, 0.391, [[1, bowl, surge, upper, left]], 0.84, 1.39);
  send(0.58, 0.406, [[1, deep, arc, rush, rest]], 0.79, 1.34);
  send(0.62, 0.417, [[1, lift, low, roll], [1, lift, upper, fall]], 0.9, 1.26, 1);
  send(0.82, 0.446, [[1, hold, peak, inward, inside]], 0.93, 1.12, 1);
  send(1.11, 0.473, [[1, drop, fall, lift, surgeUp]], 1, 0.88);
  send(1.04, 0.504, [[1, rush, rest, arc], [2, rush, turn, inward, inside]], 0.93, 1.16, 1);
  send(0.37, 0.511, [[2, inward, spire, top, sink], [1, inward, spire, west, sink]], 0.73, 1.38);
  send(1.34, 0.523, [[1, surge, surgeUp, lower, low]], 0.94, 1, 1);
  send(1.37, 0.55, [[1, roll, bowl, surge, upper]], 1.21);
  send(1.26, 0.563, [[1, up, collar, hold, peak, down]], 1.12, 0.98, 1);
  send(1.31, 0.574, [[1, inlet, lift, low], [2, inlet, bowl, surge]], 1.23);
  send(1.29, 0.604, [[1, turn, down, lower, low]], 1.05, 0.9);
  send(1.58, 0.617, [[1, upper, left, deep, collar, rush, peak, down, lower]], 1.17, 0.76, 1);
  send(1.13, 0.629, [[1, arc, rush, turn, inward, spire, east, sink, rest]], 1.03, 1.15, 1);
  send(1.36, 0.648, [[1, bowl, inlet, lift, surgeUp]], 1.26);
  send(1.25, 0.668, [[1, drop, fall, bowl], [1, drop, left, deep]], 1.19, 0.87);
  send(1.47, 0.693, [[1, rush, turn, down, lower, surgeUp, up, arc]], 1.26, 0.72, 1);
  send(1.58, 0.708, [[1, surge, low, roll, lift, upper]], 1.22);
  send(1.36, 0.719, [[1, collar, hold, rest], [2, collar, rush, peak, down]], 1.19, 0.79);
  send(
    0.97,
    0.736,
    [
      [2, inward, spire, top, sink, peak],
      [1, inward, spire, east, sink, peak],
      [1, inward, spire, west, sink, peak],
    ],
    1.11,
    0.94,
    1,
  );
  send(1.52, 0.745, [[1, bowl, surge, surgeUp, up]], 1.14, 0.89);
  send(1.64, 0.765, [[1, inside, drop, left, deep, arc, rush, peak, inward]], 1.21, 1, 1);
  send(1.38, 0.778, [[1, turn, inward, inside, rush]], 1.22, 0.91, 1);
  send(1.65, 0.797, [[1, lower, upper, fall, bowl, surge, surgeUp]], 1.26, 1, 1);
  send(1.27, 0.816, [[1, spire, west, sink, rest], [1, spire, top, sink, peak]], 1.09);
  send(1.72, 0.832, [[1, surgeUp, deep, arc, hold, peak, down, lower]], 1.21, 0.92, 1);
  send(1.51, 0.844, [[1, roll, lift, low]], 1.26, 1, 1);
  send(1.49, 0.867, [[1, peak, down, lower, surgeUp]], 1.19, 0.92);
  send(1.29, 0.883, [[1, up, collar, rush, rest]], 1.22);
  send(1.12, 0.911, [[1, turn, inward, spire, east, sink]], 1.06);
  send(1.21, 0.923, [[1, fall, bowl, surge]], 1.19);
}

// A sheet arriving almost edge-on doubles back across the centre.
// The low parts of the waves roll outward toward the corners. Their
// high returns run obliquely over the crests, without drawing a box.
function square(send) {
  const a = [-0.362, 0.013, -0.284, 0.121],
    b = [0.314, 0.012, -0.348, 0.107],
    c = [0.381, -0.038, 0.217, 0.145],
    d = [-0.274, 0.022, 0.341, 0.141],
    west = [-0.21, -0.006, -0.031, 0.157],
    east = [0.103, 0.017, 0.048, 0.184];
  const low = edge(a, [-0.208, -0.05, -0.416, 0.082], [0.077, -0.008, -0.337, 0.168], b);
  const left = edge(
    d,
    [-0.42, 0.021, 0.264, 0.103],
    [-0.393, -0.04, 0.094, 0.117],
    [-0.33, 0.012, -0.142, 0.104],
    [-0.45, 0.04, -0.26, 0.095],
    a,
  );
  const right = edge(b, [0.444, 0.042, -0.226, 0.099], [0.329, 0.003, 0.036, 0.134], c);
  const front = edge(c, [0.23, 0.01, 0.398, 0.146], [-0.104, -0.024, 0.301, 0.139], d);
  const wake = edge(b, [0.247, -0.01, -0.24, 0.104], [-0.028, 0.014, -0.142, 0.17], west);
  const roll = edge(west, [-0.168, 0.034, 0.137, 0.169], [0.001, -0.041, 0.208, 0.103], east);
  const back = edge(
    east,
    [0.296, -0.028, -0.079, 0.136],
    [0.113, 0.013, -0.267, 0.128],
    [-0.074, 0.008, -0.296, 0.168],
    a,
  );
  const surge = edge(
    east,
    [0.347, 0.02, 0.084, 0.103],
    [0.397, 0.04, 0.318, 0.147],
    [0.169, -0.017, 0.321, 0.116],
    [-0.099, 0.016, 0.434, 0.116],
    d,
  );
  const returnFlow = edge(d, [-0.167, 0.035, 0.196, 0.119], [-0.279, -0.04, 0.072, 0.127], west);
  const deep = edge(a, [-0.221, 0.037, -0.21, 0.128], [0.004, -0.039, 0.041, 0.17], [0.276, 0.024, 0.207, 0.122], c);
  send(0.56, 0.37, [[1, wake, roll, back], [1, wake, roll, surge]], 0.84, 1.48);
  send(0.87, 0.439, [[1, front, left, deep]], 0.87, 1.58, 1);
  send(0.91, 0.493, [[1, low, right, front]], 0.91, 1.36);
  send(1.36, 0.543, [[1, roll, surge, returnFlow]], 1.13, 1.31, 1);
  send(1.01, 0.585, [[1, front, returnFlow, roll], [1, front, left, low]], 1.14);
  send(1.33, 0.624, [[1, low, wake, roll, back]], 1.01);
  send(1.29, 0.693, [[1, deep, front, left]], 1.21);
  send(1.16, 0.729, [[1, right, front, returnFlow]], 1.04);
  send(1.24, 0.787, [[1, back, low, right]], 1.16);
  send(1.28, 0.847, [[1, roll, back, deep], [1, roll, surge, left]], 1.11);
  send(1.12, 0.909, [[1, returnFlow, roll, surge]], 1.2);
}

const forms = { N: knight, P: pawn, B: bishop, R: rook, Q: queen, K: king, S: square };
export function circuits(kind, add) {
  forms[kind]?.(network(add));
}
