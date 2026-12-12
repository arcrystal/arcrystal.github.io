// White Mountains flight. The local assets are built from USGS 3DEP and NHD
// by tools/site/white_mountains.py. Rows run south to north, as in toMap().
import { autumnAt, DRY, FT, PEAKS48, TERRAIN, toMap } from './terrain-plan.js';

// Mark the actual high points, including the subsidiary summits that have
// no separate federal name. Local maxima of the original 1/3 arc-second
// 3DEP tiles, checked against the November 2026 New Hampshire GNIS extract
// (https://www.usgs.gov/us-board-on-geographic-names/download-gnis-data).
// Retain the hiker's names, listed heights and order. Leave the glass's
// illustrative marker layout intact, including its outgoing transition.
const summits = {
  Washington: [44.27051, -71.30338], Adams: [44.32060, -71.29162],
  Jefferson: [44.30421, -71.31681], Monroe: [44.25505, -71.32134],
  Madison: [44.32875, -71.27690], Eisenhower: [44.24069, -71.35032],
  Pierce: [44.22690, -71.36569], Jackson: [44.20319, -71.37532],
  Isolation: [44.21486, -71.30931], Lafayette: [44.16069, -71.64440],
  Lincoln: [44.14884, -71.64458], Liberty: [44.11579, -71.64227],
  Flume: [44.10884, -71.62810], Garfield: [44.18718, -71.61079],
  Galehead: [44.18514, -71.57329], 'South Twin': [44.18782, -71.55440],
  'North Twin': [44.20264, -71.55829], Bond: [44.15282, -71.53125],
  'West Bond': [44.15477, -71.54366], Bondcliff: [44.14079, -71.54069],
  Zealand: [44.18005, -71.52162], Hale: [44.22171, -71.51218],
  'Owl’s Head': [44.14440, -71.60495], Willey: [44.18347, -71.42079],
  Field: [44.19644, -71.43319], Tom: [44.21042, -71.44644],
  Carrigain: [44.09356, -71.44690], Hancock: [44.08338, -71.49394],
  'South Hancock': [44.07329, -71.48690], 'North Tripyramid': [43.97319, -71.44282],
  'Middle Tripyramid': [43.96477, -71.43995], Whiteface: [43.93708, -71.40773],
  Passaconaway: [43.95477, -71.38097], Tecumseh: [43.96653, -71.55653],
  Osceola: [44.00153, -71.53616], 'East Osceola': [44.00606, -71.52060],
  Moosilauke: [44.02347, -71.83134], 'North Kinsman': [44.13347, -71.73681],
  'South Kinsman': [44.12301, -71.73653], Cannon: [44.15681, -71.69875],
  Wildcat: [44.25912, -71.20181], 'Wildcat D': [44.24940, -71.22356],
  'Carter Dome': [44.26745, -71.17921], 'South Carter': [44.28995, -71.17625],
  'Middle Carter': [44.30310, -71.16782], Moriah: [44.34051, -71.13181],
  Cabot: [44.50616, -71.41449], Waumbek: [44.43264, -71.41708],
};
export const flightPeaks = Object.freeze(PEAKS48.map(({ name, ft }) => {
  const [lat, lon] = summits[name];
  return Object.freeze({ name, lat, lon, ft, p: toMap(lat, lon) });
}));

// The loop from Lincoln Woods, with the Galehead and West Bond spurs. US Forest Service
// National Forest System Trails, simplified to 180 m for the overhead view. This is a
// schematic of the trail network, not an individual hiker's GPS recording.
// https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_TrailNFSPublishWithDataStatus_01/MapServer/0
export const pemiLoop = Object.freeze([
  [44.06413, -71.58791], [44.08263, -71.58161], [44.10293, -71.60734],
  [44.10171, -71.62523], [44.10775, -71.62799], [44.11393, -71.63154],
  [44.11585, -71.64206], [44.12147, -71.64480], [44.12908, -71.64859],
  [44.14417, -71.64347], [44.16084, -71.64443], [44.16730, -71.64505],
  [44.17786, -71.63633], [44.18689, -71.61996], [44.19018, -71.60395],
  [44.19406, -71.58732], [44.18830, -71.56856], [44.18495, -71.57363],
  [44.18830, -71.56856], [44.18764, -71.55476], [44.17860, -71.54867],
  [44.16862, -71.53562], [44.16040, -71.53761], [44.15892, -71.53713],
  [44.15415, -71.54482], [44.15892, -71.53713], [44.15294, -71.53135],
  [44.13850, -71.54291], [44.13840, -71.53517], [44.14421, -71.53263],
  [44.14105, -71.52915], [44.13414, -71.52501], [44.12278, -71.52612],
  [44.11652, -71.53523], [44.11090, -71.53801], [44.10227, -71.57215],
  [44.08920, -71.58211], [44.08263, -71.58161], [44.06413, -71.58791],
].map(([lat, lon]) => toMap(lat, lon)));

export async function loadMountains(N) {
  const url = new URL(`./data/whites-v1-${N}.bin`, import.meta.url);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`White Mountains DEM HTTP ${response.status}`);
    return decodeMountains(new Uint8Array(await response.arrayBuffer()), N);
  } finally {
    clearTimeout(timeout);
  }
}

// Worker and Node tests use the same decoder. Gzip includes a CRC. Verify
// the header and length too, so a stale asset can't be read at the wrong scale.
export async function decodeMountains(bytes, N) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  const buffer = await new Response(stream).arrayBuffer();
  const count = N * N, header = new DataView(buffer);
  if (buffer.byteLength !== 8 + count * 5 || header.getUint32(0) !== 0x574d3031 ||
      header.getUint32(4, true) !== N) throw new Error('Invalid White Mountains DEM');

  const lo = new Uint8Array(buffer, 8, count), hi = new Uint8Array(buffer, 8 + count, count);
  const water = new DataView(buffer, 8 + 2 * count, 2 * count);
  const flow = new Uint8Array(buffer, 8 + 4 * count, count);
  const size = TERRAIN.size, cell = size / N, data = new Float32Array(4 * count);
  const metres = new Int32Array(N);
  for (let j = 0; j < N; j++) {
    let delta = 0;
    for (let i = 0; i < N; i++) {
      const k = j * N + i, u = lo[k] | (hi[k] << 8);
      delta += (u >>> 1) ^ -(u & 1);
      metres[i] += delta;
      const h = metres[i] * .001, level = water.getUint16(2 * k, true);
      data[4 * k] = h;
      data[4 * k + 1] = level ? Math.max(level * .001, h - DRY) : h - DRY;
      data[4 * k + 2] = flow[k] / 255;
      data[4 * k + 3] = autumnAt((i + .5) * cell, (j + .5) * cell, h / FT);
    }
  }
  return { N, size, data };
}
