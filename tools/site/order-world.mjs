// Rebuild the same population as ocean(), without a canvas. Keep
// references to the carvings so tests can sample the actual 3D fields.
import { TYPES } from '../../static/site/scene/staunton.js';
import { localPoint } from '../../static/site/scene/order/currents.js';
import { cast, pose, boardView } from '../../static/site/scene/order/passage.js';
import { sculpt } from '../../static/site/scene/order/sculpt.js';
import { volume } from '../../static/site/scene/order/volume.js';
import { guides } from '../../static/site/scene/order/anatomy.js';
import { deposition } from '../../static/site/scene/order/deposition.js';
import { reservoirs, sceneAt, inventory, supplied, transferred, account } from '../../static/site/scene/order/pigment.js';

export const paths = {},
  fields = {};
for (const kind of TYPES) {
  const mesh = sculpt(kind);
  fields[kind] = volume(mesh);
  paths[kind] = guides(kind, mesh, fields[kind]);
}
paths.S = guides('S');
export const bodies = cast();
export const { banks, receivers } = reservoirs(bodies, paths);

// Independent shot marks in scene seconds. Hold the approach camera
// to compare the same water before and after each pass. Check the
// silhouette while it is visible, before the point of least distance
// where a piece can be behind the eye.
export const flight = [
  { leg: 1, id: 'e2', approach: 3.03, pass: 4.17, exit: 4.40 },
  { leg: 2, id: 'h8', approach: 3.73, pass: 4.78, exit: 5.04 },
  { leg: 3, id: 'g1', approach: 4.52, pass: 5.47, exit: 5.76 },
  { leg: 4, id: 'c7', approach: 5.63, pass: 6.92, exit: 7.19 },
  { leg: 5, id: 'f1', approach: 6.69, pass: 8.08, exit: 8.41 },
  { leg: 6, id: 'd8', approach: 7.75, pass: 8.87, exit: 9.16 },
  { leg: 7, id: 'b1', approach: 9.15, pass: 10.83, exit: 11.16 },
  { leg: 8, id: 'b8', approach: 9.86, pass: 11.29, exit: 11.57 },
  { leg: 9, id: 'e1', approach: 10.58, pass: 11.65, exit: 11.91 },
];

// Percentages in the review are actual mass through the intake. At
// 100% the last returning wave may still be travelling inside the piece.
export function receiver(square) {
  const body = receivers.find(({ o }) => (o.tile ? '#' : '') + o.id === square);
  if (!body) throw Error('No starting piece or tile ' + square);
  return body;
}

export function collectionTime(r, share) {
  if (!(share >= 0 && share <= 1)) throw RangeError('Expected a mass fraction between 0 and 1');
  if (share === 1) return sceneAt(r, r.last);
  let low = sceneAt(r, r.start),
    high = sceneAt(r, r.last);
  for (let i = 0; i < 38; i++) {
    const t = (low + high) / 2;
    const mass = r.folds.reduce((n, f) => n + transferred(f, t).caught, 0);
    if (mass < r.mass * share) low = t;
    else high = t;
  }
  return high;
}

// Find the first close approach to the physical centre of the subject.
// Use the projection of the carving, including its travel into depth.
export function closestApproach(r, { w, h, box }) {
  const mid = [0, r.o.tile ? 0 : r.height / 2, 0];
  const start = collectionTime(r, 0.35);
  let distance = Infinity,
    t;
  // A long arc can keep closing after collection. Stop at the first
  // minimum, before the piece makes its final approach to the board.
  for (let s = start; s <= 12.95; s += 1 / 240) {
    const camera = boardView(s, w, h, box);
    const p = localPoint(mid, pose(r.o, s, camera));
    const { eye } = camera;
    const d = Math.hypot(...p.map((v, i) => v - eye[i]));
    if (d > distance) break;
    distance = d;
    t = s;
  }
  return { t, distance };
}

// This report follows only labels assigned to one owner. Its four
// stocks and the two inlet states partition that owner's supply.
// Per-bank free columns are a breakdown of free, not additional dye.
export function ledger(square) {
  const r = receiver(square);
  const field = deposition();
  field.fill(r);
  const stores = r.pools.map(b => b.folds.filter(f => f.owner === r.o.index));
  function sample(t) {
    const { free, travelling, liquid, solid } = account(r, t, field.locked);
    let pending = 0,
      jet = 0;
    const sources = stores.map(folds => {
      let suspended = 0;
      for (const fold of folds) {
        const { bank, mass } = fold;
        suspended += transferred(fold, t).free;
        if (bank.cap < 0) continue;
        const stock = inventory(bank, t);
        const released = supplied(fold, (bank.initial - stock.pending) / bank.take);
        pending += (1 - released) * mass;
        jet += (released - supplied(fold, stock.share)) * mass;
      }
      return suspended;
    });
    return { pending, jet, free, travelling, liquid, solid, sources };
  }
  return { sample, mass: r.mass, ids: r.pools.map(b => b.id) };
}

// This pair of guide probes works in the fold's local time. Pass
// flowAt(f, t) for a scene sample. Unwrap the travel of one material
// coordinate including extra circuits, before transverse displacement.
export function pathProgress(f, u, t) {
  const start = f.arrive + u * f.sweep;
  if (t <= start) return 0;
  const extent = 1 + f.laps - u;
  const q = Math.min(1, (t - start) / (f.run * extent));
  return extent * (q < 0.64 ? q / 0.82 : 1 - (1 - q) ** 2 / 0.5904);
}

export function pathCenter(f, u, t) {
  const travel = pathProgress(f, u, t);
  const s = f.laps ? travel % 1 : travel;
  const { points } = f.guide;
  const last = points.length / 9 - 1;
  const i = Math.min(last - 1, Math.floor(s * last));
  return [0, 1, 2].map(k => {
    const a = points[9 * i + k];
    return a + (points[9 * (i + 1) + k] - a) * (s * last - i);
  });
}
