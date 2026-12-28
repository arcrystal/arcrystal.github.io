// A route through the carving is a walk on a directed graph. Its edges
// have a common local clock, so the two sides of a fork share *motion*
// as well as geometry. The walk can revisit an edge from a different
// direction. Nothing here depends on the eye or the last frame.
import { clamp, mix } from './passage.js';

const { hypot, min, max } = Math;
const cross = ([x, y, z], [a, b, c]) => [y * c - z * b, z * a - x * c, x * b - y * a];
const unit = v => {
  const k = 1 / max(0.000001, hypot(...v));
  return v.map(x => k * x);
};
const delta = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

// Integrate ds / velocity once for each edge. A throat accelerates
// the current, a wide eddy stores it. The last coordinate is the local
// reach of a pleat, not a radius to draw around the line.
export function edge(...nodes) {
  const steps = 12;
  let direction;
  const points = [nodes[0]],
    clock = [0];
  for (let i = 0; i < nodes.length - 1; i++) {
    const a = nodes[max(0, i - 1)],
      b = nodes[i],
      c = nodes[i + 1],
      d = nodes[min(i + 2, nodes.length - 1)];
    for (let j = 1; j <= steps; j++) {
      const t = j / steps,
        u = 1 - t;
      const p =
        j === steps
          ? c
          : b.map((x, k) => mix(x, c[k], t * t * (1 + 2 * u)) + 0.5 * t * u * (u * (c[k] - a[k]) - t * (d[k] - x)));
      const last = points.at(-1);
      const v = delta(p, last),
        axis = unit(v);
      // A very sharp turn delays even the thinnest crest. Integrate
      // angular change as well as length so it remains well sampled.
      const turn = direction ? hypot(...delta(axis, direction)) : 0;
      const dt = hypot(...v) * (0.56 + 2.94 * (last[3] + p[3])) + 0.0081 * turn;
      direction = axis;
      clock.push(clock.at(-1) + dt);
      points.push(p);
    }
  }
  return { points, clock, time: clock.at(-1) };
}

// Invert the travel-time integral. Transport a frame along the spine
// instead of taking a cross product with a fixed up vector at each
// sample. This avoids the sudden flip at the top of a rising loop.
export function walk(edges, span, rate = 1, joint = 0, laps = 0) {
  let time = 0;
  const path = [];
  for (let k = 0; k < edges.length; k++) {
    const e = edges[k];
    const scale = k < joint ? 1 : rate;
    for (let j = path.length ? 1 : 0; j < e.clock.length; j++) {
      const free = e.fringe ? clamp(min(e.clock[j], e.time - e.clock[j]) * 7) : 0;
      const p = e.points[j];
      path.push({ p, t: time + e.clock[j] * scale, free, rest: e.drain?.(e.clock[j] / e.time) || p });
    }
    time += e.time * scale;
  }
  const n = path.length - 1;
  if (laps && hypot(...delta(path[0].p, path[n].p)) > 1e-6) throw Error('Open return');
  let normal;
  for (let i = 0; i < path.length; i++) {
    const a = path[i ? i - 1 : laps ? n - 1 : 0],
      b = path[i < n ? i + 1 : laps ? 1 : n];
    const dir = unit(delta(b.p, a.p));
    normal ??= Math.abs(dir[2]) < 0.83 ? [0, 0, 1] : [1, 0, 0];
    const side = unit(cross(dir, normal));
    normal = unit(cross(side, dir));
    const { p } = path[i],
      w = p[3] * span;
    path[i].section = [
      p[0],
      p[1],
      p[2],
      ...side.map(x => w * x),
      ...normal.map(x => 0.76 * w * x),
      path[i].free,
      ...path[i].rest.slice(0, 3),
    ];
  }
  if (laps) {
    // Parallel transport can wind up with a twist after a complete
    // circuit. Distribute the opposite twist around the return edge
    // so every point of the transverse section meets itself exactly.
    const a = path[0].section,
      b = path[n].section;
    const dot = j => a[3] * b[j] + a[4] * b[j + 1] + a[5] * b[j + 2];
    const twist = Math.atan2(dot(6) / 0.76, dot(3));
    const start = edges.slice(0, joint).reduce((t, e) => t + e.time, 0);
    for (const v of path) {
      const a = twist * clamp((v.t - start) / (time - start)),
        s = Math.sin(a),
        c = Math.cos(a);
      const row = v.section;
      for (let k = 3; k < 6; k++) {
        const x = row[k],
          y = row[k + 3] / 0.76;
        row[k] = c * x + s * y;
        row[k + 3] = 0.76 * (c * y - s * x);
      }
    }
  }
  function at(t) {
    if (t < 0) t += time;
    if (t > time) t -= time;
    let i = 0,
      j = path.length - 1;
    while (j - i > 1) {
      const mid = (i + j) >> 1;
      if (path[mid].t < t) i = mid;
      else j = mid;
    }
    const f = (t - path[i].t) / (path[j].t - path[i].t);
    return path[i].section.map((v, k) => mix(v, path[j].section[k], f));
  }
  // Convolve the transported basis and the centre together. This
  // rounds the turn between adjacent edges while preserving the fine
  // turns drawn into either side of the junction.
  function sample(s) {
    const t = clamp(s) * time;
    const w = laps ? 0.024 : min(0.024, t, time - t);
    const a = at(t - w),
      b = at(t - 0.5 * w),
      c = at(t),
      d = at(t + 0.5 * w),
      e = at(t + w);
    return c.map((x, i) => (a[i] + 4 * b[i] + 6 * x + 4 * d[i] + e[i]) / 16);
  }
  return { time, sample };
}

// Debit the source once for all branches of a pulse. Each
// route receives a fraction of its mass and keeps the same birth labels.
export function network(add) {
  return (mass, arrival, branches, span = 1, speed = 1, laps = 0) => {
    const sum = branches.reduce((n, [weight]) => n + weight, 0);
    // The common inlet runs at native speed. Balance the two outlet
    // impedances after a fork so both keep the same label at the split,
    // even while braking. No overlap upstream can see two clocks.
    const times = branches.map(([, ...edges]) => edges.reduce((t, e) => t + e.time, 0));
    const longest = max(...times);
    const pulse = { speed, longest, laps };
    let joint = 0,
      prefix = 0;
    while (
      branches.length > 1 &&
      branches[0][joint + 1] &&
      branches.every(r => r[joint + 1] === branches[0][joint + 1])
    ) {
      prefix += branches[0][++joint].time;
    }
    for (const [i, [part, ...edges]] of branches.entries()) {
      for (let j = 1; j < edges.length; j++) {
        if (hypot(...delta(edges[j - 1].points.at(-1), edges[j].points[0])) > 1e-5)
          throw Error('Open junction at ' + arrival);
      }
      const scale = joint && times[i] < longest ? (longest - prefix) / (times[i] - prefix) : 1;
      const { time, sample } = walk(edges, span, scale, joint, laps);
      add((mass * part) / sum, arrival, sample, { pulse, edges, time, fringe: edges.some(e => e.fringe) });
    }
  };
}

// Time to the end of the internal journey of a material label. The
// leading edge travels furthest. Later parcels close the gaps behind it.
export const depositionTime = (f, u) => f.arrive + f.sweep * u + (f.run || 0) * (1 + (f.laps || 0) - u);
