import { edge, walk } from './circulation.js';

// A sweeping S from the back of the foot through the shoulder, across
// the poll and around the jaw. Some excursions leave the volume before
// coming back through the same fork, well below the outermost fibres.
export function knight(send) {
  const heel = [-0.206, 0.084, 0.095, 0.063],
    toe = [0.187, 0.137, -0.087, 0.058],
    root = [-0.155, 0.195, -0.012, 0.067],
    heart = [-0.022, 0.36, 0.057, 0.088],
    breast = [0.165, 0.396, -0.025, 0.069],
    bend = [-0.117, 0.506, -0.02, 0.068],
    neck = [-0.043, 0.707, 0.055, 0.076],
    poll = [0.07, 0.876, 0.016, 0.042],
    orbit = [0.154, 0.794, 0.043, 0.051],
    nose = [0.315, 0.61, 0.018, 0.037],
    chin = [0.253, 0.568, -0.017, 0.035],
    cheek = [0.049, 0.672, -0.024, 0.041];

  const skirt = edge(
    heel,
    [-0.114, 0.04, 0.25, 0.041],
    [0.048, 0.051, 0.283, 0.039],
    [0.216, 0.052, 0.157, 0.041],
    [0.277, 0.087, 0.008, 0.053],
    toe,
  );
  const bowl = edge(
    toe,
    [0.21, 0.067, -0.17, 0.049],
    [0.1, 0.059, -0.272, 0.046],
    [-0.07, 0.076, -0.261, 0.044],
    [-0.234, 0.084, -0.186, 0.048],
    [-0.273, 0.066, -0.011, 0.044],
    heel,
  );
  const lap = edge(heel, [-0.097, 0.143, 0.142, 0.069], [0.038, 0.113, 0.063, 0.117], toe);
  const lip = edge(
    toe,
    [0.213, 0.16, 0.067, 0.043],
    [0.13, 0.17, 0.164, 0.046],
    [-0.053, 0.169, 0.199, 0.047],
    [-0.178, 0.169, 0.109, 0.047],
    root,
  );
  const spine = edge(root, [-0.214, 0.255, 0.061, 0.063], [-0.087, 0.314, 0.079, 0.051], heart);
  const eddy = edge(heart, [0.098, 0.282, 0.038, 0.061], [0.147, 0.182, -0.035, 0.043], toe);
  const foot = edge(root, [-0.096, 0.18, -0.109, 0.054], [-0.03, 0.093, -0.057, 0.087], heel);
  const lift = edge(
    heel,
    [-0.214, 0.167, 0.139, 0.055],
    [-0.221, 0.246, 0.056, 0.05],
    [-0.109, 0.308, -0.065, 0.059],
    heart,
  );
  const sail = edge(
    toe,
    [0.102, 0.16, -0.131, 0.036],
    [0.029, 0.195, -0.113, 0.047],
    [-0.006, 0.213, -0.086, 0.048],
    [-0.003, 0.244, -0.064, 0.054],
    [0.074, 0.297, -0.041, 0.061],
    [0.142, 0.345, -0.02, 0.036],
    breast,
  );
  // Broad sheets cut across the turns at the foot. The tight
  // return through the breast stays inside this slower rising wave.
  const flank = edge(
    root,
    [-0.123, 0.218, 0.032, 0.089],
    [-0.029, 0.258, 0.079, 0.069],
    [0.068, 0.307, 0.051, 0.059],
    [0.067, 0.345, -0.023, 0.079],
    [0.114, 0.38, -0.044, 0.048],
    breast,
  );
  const flood = edge(
    bend,
    [-0.063, 0.436, -0.073, 0.064],
    [0.064, 0.385, -0.056, 0.071],
    [0.05, 0.329, -0.018, 0.068],
    [-0.053, 0.273, 0.018, 0.072],
    [-0.126, 0.205, 0.079, 0.051],
    [-0.101, 0.175, 0.127, 0.048],
    [0.04, 0.165, 0.131, 0.035],
    [0.132, 0.182, 0.06, 0.041],
    toe,
  );
  const breastbone = edge(heart, [0.063, 0.407, 0.09, 0.075], [0.132, 0.416, 0.069, 0.074], breast);
  const sweep = edge(
    breast,
    [0.117, 0.447, -0.017, 0.08],
    [0.036, 0.469, -0.046, 0.08],
    [-0.047, 0.477, -0.059, 0.072],
    bend,
  );
  const up = edge(heart, [-0.068, 0.395, 0.073, 0.073], [-0.122, 0.439, 0.069, 0.079], bend);
  const arch = edge(bend, [-0.129, 0.562, 0.019, 0.071], [-0.115, 0.626, 0.061, 0.079], neck);
  const deep = edge(bend, [-0.12, 0.572, -0.079, 0.083], [-0.096, 0.635, -0.059, 0.089], neck);
  const forehead = edge(neck, [-0.009, 0.81, 0.069, 0.067], poll);
  const brow = edge(
    poll,
    [0.092, 0.841, -0.048, 0.047],
    [0.033, 0.794, -0.036, 0.077],
    [0.045, 0.693, 0.036, 0.068],
    [0.112, 0.672, 0.05, 0.052],
    [0.098, 0.65, 0.021, 0.039],
    cheek,
  );
  // The tips of the ears and the sparse folds under the chin are
  // shallower than the broad wave that goes through the cheek.
  const ear = edge(
    poll,
    [0.061, 0.927, 0.039, 0.027],
    [0.097, 1.014, 0.071, 0.005],
    [0.102, 0.95, 0.07, 0.013],
    [0.088, 0.879, 0.065, 0.033],
    orbit,
  );
  const farEar = edge(
    neck,
    [0.044, 0.852, -0.061, 0.037],
    [0.117, 0.91, -0.079, 0.012],
    [0.155, 0.972, -0.081, 0.004],
    [0.132, 0.89, -0.069, 0.015],
    orbit,
  );
  const face = edge(poll, [0.111, 0.854, -0.031, 0.046], orbit);
  const blaze = edge(
    orbit,
    [0.202, 0.755, 0.036, 0.035],
    [0.247, 0.704, 0.023, 0.045],
    [0.293, 0.668, 0.026, 0.039],
    nose,
  );
  const bridge = edge(
    orbit,
    [0.173, 0.716, -0.053, 0.047],
    [0.214, 0.676, -0.047, 0.056],
    [0.279, 0.618, -0.03, 0.045],
    nose,
  );
  const muzzle = edge(
    nose,
    [0.329, 0.582, 0.018, 0.023],
    [0.309, 0.562, 0.025, 0.026],
    [0.285, 0.566, -0.021, 0.019],
    [0.264, 0.579, -0.036, 0.019],
    chin,
  );
  const nostril = edge(
    nose,
    [0.302, 0.616, 0.039, 0.027],
    [0.316, 0.642, 0.029, 0.023],
    [0.345, 0.625, 0.004, 0.023],
    [0.325, 0.59, -0.049, 0.032],
    chin,
  );
  const jaw = edge(
    chin,
    [0.205, 0.611, -0.049, 0.027],
    [0.168, 0.637, -0.049, 0.041],
    [0.118, 0.63, -0.058, 0.053],
    cheek,
  );
  const jawline = edge(
    chin,
    [0.228, 0.606, 0.027, 0.027],
    [0.169, 0.659, 0.051, 0.038],
    [0.126, 0.668, 0.038, 0.044],
    cheek,
  );
  const eye = edge(
    cheek,
    [0.04, 0.732, 0.019, 0.057],
    [0.074, 0.755, 0.059, 0.042],
    [0.129, 0.756, 0.09, 0.033],
    orbit,
  );
  const temple = edge(
    orbit,
    [0.143, 0.838, 0.079, 0.029],
    [0.076, 0.811, 0.071, 0.053],
    [0.018, 0.808, 0.082, 0.044],
    neck,
  );
  const throat = edge(
    cheek,
    [0.004, 0.59, 0.046, 0.04],
    [0.013, 0.522, 0.049, 0.05],
    [0.076, 0.481, 0.052, 0.063],
    [0.153, 0.448, 0.047, 0.059],
    breast,
  );
  const inside = edge(cheek, [0.022, 0.622, -0.041, 0.077], [-0.026, 0.546, -0.078, 0.076], bend);
  const plunge = edge(
    bend,
    [-0.08, 0.421, -0.06, 0.051],
    [-0.085, 0.376, -0.042, 0.063],
    [-0.171, 0.324, 0.049, 0.059],
    [-0.288, 0.246, 0.022, 0.037],
    root,
  );
  const returnFlow = edge(
    breast,
    [0.113, 0.381, 0.033, 0.032],
    [0.076, 0.375, 0.068, 0.049],
    [0.047, 0.342, 0.079, 0.053],
    [-0.015, 0.311, 0.042, 0.041],
    [-0.079, 0.284, 0.009, 0.061],
    [-0.149, 0.238, -0.03, 0.054],
    root,
  );

  // Split the high plume into thin lips that take different routes
  // under the same rolling crest. The outermost lip comes back above
  // the shoulder. A low one slips through the gap in the jaw.
  const plume = (...p) => ({ ...edge(...p), fringe: true });
  const lock = plume(
    poll,
    [-0.035, 0.932, -0.023, 0.035],
    [-0.113, 0.935, -0.029, 0.031],
    [-0.182, 0.87, -0.031, 0.042],
    [-0.199, 0.841, 0.012, 0.028],
    [-0.253, 0.859, 0.039, 0.025],
    [-0.302, 0.885, 0.019, 0.022],
    [-0.384, 0.865, -0.015, 0.015],
    [-0.33, 0.845, -0.032, 0.017],
    [-0.283, 0.809, -0.039, 0.018],
    [-0.216, 0.787, 0.037, 0.035],
    [-0.143, 0.82, 0.058, 0.042],
    neck,
  );
  const curl = plume(
    poll,
    [-0.033, 0.915, 0.046, 0.043],
    [-0.113, 0.956, 0.047, 0.027],
    [-0.167, 0.93, 0.015, 0.034],
    [-0.19, 0.917, -0.012, 0.019],
    [-0.222, 0.87, 0.002, 0.027],
    [-0.174, 0.857, 0.026, 0.038],
    [-0.096, 0.861, 0.031, 0.051],
    neck,
  );
  const veil = plume(
    neck,
    [-0.141, 0.747, 0.059, 0.078],
    [-0.219, 0.731, 0.017, 0.058],
    [-0.286, 0.709, -0.016, 0.059],
    [-0.328, 0.733, -0.057, 0.033],
    [-0.369, 0.749, -0.029, 0.017],
    [-0.398, 0.701, 0.028, 0.008],
    [-0.308, 0.673, 0.044, 0.044],
    [-0.268, 0.611, 0.042, 0.044],
    [-0.142, 0.587, 0.056, 0.055],
    bend,
  );
  const mane = plume(
    neck,
    [-0.103, 0.741, 0.071, 0.025],
    [-0.158, 0.717, 0.036, 0.029],
    [-0.206, 0.667, -0.012, 0.031],
    [-0.235, 0.639, -0.032, 0.03],
    [-0.271, 0.588, -0.018, 0.027],
    [-0.319, 0.565, 0.018, 0.019],
    [-0.363, 0.543, 0.024, 0.027],
    [-0.383, 0.508, 0.041, 0.008],
    [-0.331, 0.52, 0.044, 0.024],
    [-0.246, 0.447, 0.062, 0.031],
    [-0.17, 0.485, 0.033, 0.033],
    bend,
  );
  const crest = plume(
    bend,
    [-0.181, 0.548, -0.019, 0.046],
    [-0.229, 0.583, -0.042, 0.049],
    [-0.193, 0.653, -0.054, 0.032],
    [-0.134, 0.725, -0.074, 0.026],
    [-0.051, 0.794, -0.072, 0.022],
    [0.016, 0.819, -0.046, 0.025],
    poll,
  );
  const tail = plume(
    heart,
    [-0.127, 0.387, -0.057, 0.066],
    [-0.233, 0.337, -0.041, 0.037],
    [-0.294, 0.327, 0.03, 0.014],
    [-0.303, 0.299, 0.042, 0.011],
    [-0.279, 0.315, 0.022, 0.022],
    [-0.214, 0.339, 0.043, 0.046],
    [-0.155, 0.373, 0.042, 0.062],
    [-0.107, 0.379, 0.021, 0.064],
    [-0.107, 0.438, 0.019, 0.046],
    bend,
  );
  const tassel = plume(
    bend,
    [-0.188, 0.462, 0.039, 0.041],
    [-0.247, 0.429, -0.025, 0.047],
    [-0.318, 0.479, -0.013, 0.026],
    [-0.36, 0.47, 0.017, 0.012],
    [-0.391, 0.485, -0.003, 0.003],
    [-0.35, 0.535, 0.005, 0.014],
    [-0.282, 0.574, 0.05, 0.033],
    [-0.246, 0.63, 0.065, 0.03],
    [-0.193, 0.712, 0.078, 0.04],
    neck,
  );
  const drip = plume(
    chin,
    [0.261, 0.553, -0.009, 0.017],
    [0.242, 0.523, 0.026, 0.02],
    [0.274, 0.516, 0.041, 0.013],
    [0.267, 0.48, 0.028, 0.006],
    [0.283, 0.467, 0.005, 0.016],
    [0.289, 0.446, 0.008, 0.01],
    [0.26, 0.427, 0.001, 0.005],
    [0.234, 0.418, -0.008, 0.017],
    [0.239, 0.407, -0.027, 0.018],
    [0.211, 0.396, -0.013, 0.021],
    [0.184, 0.396, 0.026, 0.041],
    breast,
  );
  // A straying lip folds back by way of the cheek. Taking the nearest
  // point on the carving instead would tear this return in two across
  // the opening between the chin and the breast.
  drip.drain = walk(
    [
      edge(
        chin,
        [0.205, 0.635, -0.011, 0.032],
        [0.109, 0.651, 0.02, 0.035],
        [0.042, 0.618, 0.026, 0.043],
        [0.026, 0.54, 0.027, 0.048],
        [0.069, 0.47, 0.002, 0.043],
        [0.15, 0.427, -0.032, 0.039],
        breast,
      ),
    ],
    1,
  ).sample;
  const flare = plume(
    breast,
    [0.227, 0.418, -0.057, 0.051],
    [0.264, 0.37, -0.035, 0.021],
    [0.292, 0.384, 0.0, 0.014],
    [0.276, 0.403, 0.052, 0.017],
    [0.242, 0.38, 0.049, 0.053],
    [0.171, 0.339, 0.018, 0.064],
    [0.071, 0.327, -0.046, 0.082],
    heart,
  );
  flare.drain = walk(
    [
      edge(
        breast,
        [0.201, 0.394, -0.045, 0.04],
        [0.205, 0.365, -0.024, 0.038],
        [0.196, 0.326, 0.013, 0.026],
        [0.147, 0.318, 0.018, 0.058],
        [0.082, 0.32, -0.044, 0.064],
        heart,
      ),
    ],
    1,
  ).sample;
  const hollow = plume(
    heart,
    [0.046, 0.293, 0.063, 0.052],
    [0.074, 0.222, 0.09, 0.043],
    [0.144, 0.221, 0.069, 0.038],
    [0.152, 0.264, 0.038, 0.042],
    [0.178, 0.225, 0.041, 0.015],
    [0.163, 0.205, -0.036, 0.056],
    [0.151, 0.208, -0.037, 0.06],
    toe,
  );
  const pool = edge(
    toe,
    [0.255, 0.084, 0.049, 0.034],
    [0.081, 0.09, 0.216, 0.066],
    [-0.049, 0.051, 0.231, 0.039],
    [-0.099, 0.083, 0.175, 0.028],
    [-0.068, 0.106, 0.083, 0.026],
    [0.038, 0.063, 0.047, 0.037],
    [0.109, 0.032, -0.127, 0.026],
    [-0.052, 0.025, -0.235, 0.022],
    [-0.248, 0.056, -0.128, 0.049],
    [-0.245, 0.102, 0.031, 0.049],
    heel,
  );
  const roll = edge(
    heel,
    [-0.237, 0.062, 0.112, 0.045],
    [-0.126, 0.066, 0.225, 0.048],
    [0.032, 0.125, 0.241, 0.044],
    [0.157, 0.118, 0.203, 0.041],
    [0.151, 0.049, 0.169, 0.037],
    [-0.044, 0.044, 0.143, 0.027],
    [-0.124, 0.086, 0.067, 0.046],
    [0.059, 0.105, -0.032, 0.057],
    toe,
  );

  // A sparse first circuit. The inbound crest forks behind the ear,
  // sends one arm to the muzzle, then rejoins under the cheek.
  send(
    0.46,
    0.261,
    [
      [3, arch, forehead, ear, blaze, muzzle, jaw],
      [2, arch, forehead, lock, mane],
    ],
    0.58,
    1.87,
  );
  send(0.39, 0.269, [[1, skirt, lip, spine, breastbone, sweep]], 0.42, 1.61);
  send(0.36, 0.277, [[1, throat, returnFlow, foot, lap]], 0.47, 1.62);
  send(
    0.41,
    0.282,
    [
      [4, plunge, foot, skirt, bowl],
      [1, plunge, foot, skirt, pool],
    ],
    0.48,
    1.75,
  );
  send(
    0.183,
    0.298,
    [
      [2, farEar, bridge, nostril, jawline],
      [1, farEar, bridge, muzzle, drip, flare],
    ],
    0.71,
    1.53,
  );
  send(0.244, 0.303, [[1, curl, veil]], 0.61, 1.81);
  send(
    0.354,
    0.307,
    [
      [1, spine, up, arch, forehead, face],
      [1, spine, tail, crest, face],
    ],
    0.74,
    1.53,
  );
  send(0.33, 0.318, [[1, bowl, lift, hollow]], 0.56, 1.69, 1);
  send(0.28, 0.332, [[1, sail, sweep, tassel]], 0.45, 1.35);
  send(0.245, 0.343, [[1, eye, blaze, muzzle, jaw, inside]], 0.63, 1.36);
  send(0.32, 0.354, [[1, lap, lip, spine, tail]], 0.86, 1.44);
  send(0.309, 0.361, [[1, deep, forehead, ear, temple, veil]], 0.81, 1.45);
  send(0.35, 0.371, [[1, up, flood, lip, flank]], 0.65, 1.31);
  send(
    0.46,
    0.387,
    [
      [2, crest, face, bridge],
      [1, crest, curl],
    ],
    0.83,
    1.66,
  );
  send(0.27, 0.395, [[1, blaze, nostril, jawline, throat]], 0.84, 1.25);
  send(
    0.66,
    0.406,
    [
      [2, lip, foot, skirt, sail],
      [1, lip, flank, sweep],
    ],
    0.92,
    1.49,
  );
  send(0.39, 0.412, [[1, temple, forehead, ear, bridge, muzzle, drip]], 0.91, 1.42);
  send(0.56, 0.424, [[1, tail, arch, forehead, brow, eye, blaze, muzzle, drip, flare]], 0.96, 1.44, 1);
  send(0.49, 0.431, [[1, throat, sweep, arch, mane]], 0.94, 1.31);
  send(0.47, 0.448, [[1, lift, eddy, bowl]], 0.98, 1.4, 1);
  // Neck and breast flow in counter-rotation on different depth planes.
  send(
    0.96,
    0.47,
    [
      [3, spine, breastbone, sweep, arch],
      [2, spine, breastbone, flare, up],
    ],
    0.88,
  );
  // One concentrated arrival goes around twice. The first visit
  // divides at the poll. The second leaves its wake in both arms.
  send(
    2.72,
    0.48,
    [
      [5, arch, forehead, face, blaze, nostril, jaw, inside],
      [3, arch, forehead, curl, veil],
    ],
    0.88,
    0.875,
    1,
  );
  send(0.91, 0.502, [[1, lock, veil, crest]], 0.94, 1.16, 1);
  send(1.22, 0.515, [[1, roll, sail, returnFlow, foot]], 0.93, 1.27, 1);
  send(0.74, 0.523, [[1, inside, tassel, forehead]], 0.92);
  send(
    1.24,
    0.538,
    [
      [1, lap, bowl, lift, hollow],
      [1, lap, pool, skirt, lip],
    ],
    1.06,
  );
  send(1.18, 0.554, [[1, arch, farEar, blaze, muzzle, jawline, throat]], 0.95, 1.13);
  send(
    1.34,
    0.567,
    [
      [1, breastbone, sweep, plunge, foot],
      [2, breastbone, sweep, flood, lip],
    ],
    1.1,
  );
  send(0.84, 0.577, [[1, tail, crest, curl]], 1.12);
  send(
    1.31,
    0.59,
    [
      [2, eye, bridge, nostril, jaw, inside, arch, forehead, brow],
      [1, eye, temple, veil, arch, forehead, brow],
    ],
    1.06,
    1,
    1,
  );
  send(1.07, 0.602, [[1, lip, spine, eddy, bowl, lap]], 0.96, 1.18, 1);
  send(
    1.64,
    0.615,
    [
      [1, lift, up, deep, forehead, face, blaze],
      [1, lift, up, deep, forehead, brow, eye],
    ],
    1.15,
    1.08,
  );
  send(1.4, 0.624, [[1, throat, returnFlow, flank, sweep, arch, forehead, brow]], 1.03, 1, 1);
  send(0.88, 0.637, [[1, crest, ear, temple, mane]], 1.15, 1.05, 1);
  // The heavy lower return comes back up through the shoulder. These
  // paths revisit the *same* connections after taking different turns.
  send(
    1.54,
    0.648,
    [
      [2, sail, sweep, arch, forehead, brow, inside, flood],
      [1, sail, sweep, crest, brow, inside, flood],
    ],
    1.09,
    1.2,
    1,
  );
  send(1.65, 0.659, [[1, bowl, skirt, lip, flank]], 1.11);
  send(1.03, 0.665, [[1, curl, veil, tassel, forehead]], 1.1, 1, 1);
  send(
    1.36,
    0.679,
    [
      [1, face, blaze, muzzle, jawline, eye, bridge, nostril, jaw, inside, arch, forehead],
    ],
    0.753,
    1,
    1,
  );
  send(1.53, 0.694, [[1, spine, up, plunge]], 1.23, 0.91, 1);
  send(1.47, 0.705, [[1, arch, forehead, ear, bridge, nostril, jaw, throat, sweep]], 1.08, 0.94, 1);
  send(1.61, 0.718, [[1, returnFlow, foot, roll, bowl]], 1.18, 1.2);
  send(1.28, 0.729, [[1, mane, crest, face, temple]], 1.21, 1.1, 1);
  send(
    1.83,
    0.743,
    [
      [2, lift, breastbone, sweep, plunge, foot],
      [1, lift, up, deep, forehead, ear, blaze, muzzle, drip, returnFlow, foot],
    ],
    1.11,
    1,
    1,
  );
  send(1.47, 0.756, [[1, lip, foot, lap, pool]], 1.1);
  send(
    1.42,
    0.764,
    [
      [2, throat, sweep, arch, farEar],
      [1, throat, flare, hollow],
    ],
    1.19,
  );
  send(1.63, 0.774, [[1, arch, forehead, face, blaze, nostril, jawline, inside]], 1.11, 0.91, 1);
  send(1.55, 0.781, [[1, skirt, sail, returnFlow, spine, eddy, bowl]], 1.02, 1, 1);
  send(1.59, 0.798, [[1, up, crest, lock, veil, plunge, spine]], 1.23, 1, 1);
  send(1.67, 0.805, [[1, bowl, lift, eddy, lip, spine, hollow]], 1.16, 1, 1);
  send(1.62, 0.812, [[1, tail, deep, forehead, brow, eye, blaze, muzzle, drip, flare]], 1.19, 1, 1);
  send(1.89, 0.825, [[1, throat, sweep, flood, bowl]], 1.21);
  send(1.81, 0.832, [[1, breastbone, returnFlow, foot, skirt, lip, spine]], 1.17, 1, 1);
  // The last concentrated wave enters below the crest. Carry it
  // up the rising arch before dividing it at the nostril.
  send(
    1.46,
    0.849,
    [
      [3, forehead, face, blaze, muzzle, jaw, eye, bridge, muzzle, jawline, inside, arch],
      [1, forehead, face, blaze, muzzle, drip, flare, up, arch],
    ],
    1.26,
    1,
    1,
  );
  send(1.55, 0.864, [[1, forehead, curl, mane, plunge]], 1.21, 0.92);
  send(
    1.78,
    0.875,
    [
      [1, returnFlow, spine, up, tassel],
      [1, returnFlow, flank, sweep, flood],
    ],
    0.91,
  );
  send(1.62, 0.889, [[1, sail, sweep, arch, forehead, ear, blaze]], 1.26);
  send(1.27, 0.902, [[1, pool, roll, bowl]], 1.18);
  send(1.23, 0.914, [[1, crest, curl, veil, plunge]], 1.11, 0.93);
  send(1.32, 0.933, [[1, lap, lip, spine, eddy]], 1.18);
}
