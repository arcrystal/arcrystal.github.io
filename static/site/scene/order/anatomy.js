// The four atlas rows for a current hold the spine with a free-edge
// weight, two transverse vectors and the bed beneath it. Keep this
// final row in full precision on the CPU for the deposition ledger.
import { circuits } from './forms.js';
import { seats } from './condensation.js';
import { volume } from './volume.js';

export const KNOTS = 256;

export function guides(kind, mesh, field = kind === 'S' ? null : volume(mesh)) {
  const rows = [],
    rest = seats(kind, mesh, field);
  circuits(kind, (weight, arrival, sample, { fringe, pulse, edges, time }) => {
    const points = new Float32Array(KNOTS * 9);
    const freedom = new Float32Array(KNOTS);
    const path = new Float32Array(points.length);
    let length = 0;
    for (let j = 0; j < KNOTS; j++) {
      const v = sample(j / (KNOTS - 1));
      const i = j * 9;
      for (let k = 0; k < 9; k++) points[i + k] = v[k];
      freedom[j] = v[9];
      for (let k = 0; k < 3; k++) path[i + k] = v[k + 10];
      if (i)
        length += Math.hypot(points[i] - points[i - 9], points[i + 1] - points[i - 8], points[i + 2] - points[i - 7]);
    }
    rows.push({ weight, arrival, points, freedom, landing: rest(path), fringe, length, pulse, edges, time });
  });
  return rows;
}
