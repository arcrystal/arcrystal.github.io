import assert from 'node:assert/strict';
import test from 'node:test';
import { fields, receivers, collectionTime } from '../order-world.mjs';
import { IMPACT, pose, boardView } from '../../../static/site/scene/order/passage.js';
import { localPoint } from '../../../static/site/scene/order/currents.js';
import { sculpt } from '../../../static/site/scene/order/sculpt.js';
import { shellSamples, sampler } from '../../../static/site/scene/order/condensation.js';

const axes = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const tolerance = 0.001; // in board squares, also allows faces to touch on landing

// Two oriented tiles separate on a face normal or on one of the
// nine perpendiculars to a pair of edges. Test all fifteen axes.
function separate(a, b) {
  const delta = sub(a.pos, b.pos);
  function extent(s, u) {
    return (
      s.size * (0.5 * (Math.abs(dot(s.axes[0], u)) + Math.abs(dot(s.axes[2], u))) + 0.064 * Math.abs(dot(s.axes[1], u)))
    );
  }
  function gap(u) {
    const length = Math.sqrt(dot(u, u));
    return length > 1e-9 && extent(a, u) + extent(b, u) <= Math.abs(dot(delta, u)) + tolerance * length;
  }
  if (a.axes.some(gap) || b.axes.some(gap)) return true;
  return a.axes.some(x => b.axes.some(y => gap(cross(x, y))));
}

// Bring the actual sampled carving into the other's local distance
// field. Precompose the two transforms once for each close pair.
function outside(a, b) {
  if (a.o.tile) return true;
  const delta = sub(a.pos, b.pos);
  const [x, y, z] = b.axes.map(u => [...a.axes.map(v => (dot(u, v) * a.size) / b.size), dot(u, delta) / b.size]);
  const p = a.points;
  const project = (row, i) => row[0] * p[i] + row[1] * p[i + 1] + row[2] * p[i + 2] + row[3];
  for (let i = 0; i < p.length; i += 6) {
    const u = project(x, i);
    if (Math.abs(u) >= 0.5) continue;
    const w = project(z, i);
    if (Math.abs(w) >= 0.5) continue;
    const v = project(y, i);
    const depth = b.o.tile ? Math.min(0.5 - Math.abs(u), 0.064 - Math.abs(v), 0.5 - Math.abs(w)) : b.inside(u, v, w);
    if (depth * b.size > tolerance) return false;
  }
  return true;
}

test('carvings and tumbling squares clear each other from 20% intake through impact', () => {
  const hz = process.env.ORDER_DENSE ? 240 : 60;
  const samples = process.env.ORDER_DENSE ? 1850 : 512;
  const shapes = {};
  const cast = receivers.map(r => {
    const { o, height } = r;
    if (!o.tile) shapes[o.kind] ??= shellSamples(sculpt(o.kind), samples, 9813);
    return {
      o,
      id: (o.tile ? '#' : '') + o.id,
      visible: collectionTime(r, 0.2),
      inside: !o.tile && sampler(fields[o.kind], height),
      points: shapes[o.kind],
      midpoint: [0, o.tile ? 0 : height / 2, 0],
      radius: o.tile ? 0.72 : Math.hypot(height / 2, 0.5),
    };
  });
  const layouts = [[1440, 900, [707, 99, 560, 467]], [390, 844, [20, 374, 350, 292]]];
  if (process.env.ORDER_DENSE) layouts.push([740, 360, [447, 74, 163, 136]], [768, 1024, [104, 384, 560, 467]]);
  for (const layout of layouts) for (let frame = 0; frame <= Math.ceil(hz * IMPACT); frame++) {
    const t = Math.min(IMPACT, frame / hz);
    const camera = boardView(t, ...layout);
    const active = [];
    for (const a of cast) {
      if (a.visible > t) continue;
      const p = pose(a.o, t, camera);
      if (p.size <= .001) continue; // Matches the renderer's geometry threshold.
      active.push(a);
      a.pos = p.pos;
      a.size = p.size;
      a.center = localPoint(a.midpoint, p);
      a.axes = axes.map(u => localPoint(u, { rot: p.rot, size: 1, pos: [0, 0, 0] }));
    }
    for (let i = 0; i < active.length; i++)
      for (let j = i + 1; j < active.length; j++) {
        const a = active[i],
          b = active[j];
        const d = sub(a.center, b.center);
        if (dot(d, d) > (a.radius * a.size + b.radius * b.size) ** 2) continue;
        const clear = a.o.tile && b.o.tile ? separate(a, b) : outside(a, b) && outside(b, a);
        if (!clear) assert.fail(a.id + ' crossed ' + b.id + ' at ' + t + ' on ' + layout[0]);
      }
  }
});
