import test from 'node:test';
import assert from 'node:assert/strict';
import { collectionTime, pathCenter, pathProgress, paths, receiver, receivers } from '../order-world.mjs';
import { depositionTime } from '../../../static/site/scene/order/circulation.js';
import { transferred } from '../../../static/site/scene/order/pigment.js';
import { deposition } from '../../../static/site/scene/order/deposition.js';

const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const close = (a, b, eps = 1e-10) => assert.ok(Math.abs(a - b) < eps, a + ' differs from ' + b);
const kinds = ['P', 'N', 'S', 'B', 'R', 'Q', 'K'];

test('junctions are connected at depth, with shared edges and a path back from every fork', () => {
  for (const kind of kinds) {
    const joints = new Map(),
      visits = new Map();
    for (const guide of paths[kind]) {
      const { edges, points } = guide;
      assert.ok(edges.length > 0 && points.every(Number.isFinite));
      for (const [i, e] of edges.entries()) {
        const a = e.points[0],
          b = e.points.at(-1);
        if (i) assert.equal(a, edges[i - 1].points.at(-1));
        if (!joints.has(a)) joints.set(a, new Set());
        joints.get(a).add(b);
        visits.set(e, 1 + (visits.get(e) || 0));
        assert.ok(e.clock.every((t, j) => (j === 0 ? t === 0 : t > e.clock[j - 1])));
      }
      if (guide.pulse.laps) {
        // The entire transported basis must close. A centreline alone
        // could leave the return twisted or torn at the entrance.
        assert.equal(edges[0].points[0], edges.at(-1).points.at(-1));
        assert.deepEqual(points.slice(0, 9), points.slice(-9));
      }
    }
    assert.ok([...joints.values()].filter(x => x.size > 1).length >= 2, kind + ' has several forks');
    assert.ok([...visits.values()].filter(x => x > 1).length > visits.size * 0.45, kind + ' shares edges');
    for (const start of joints.keys()) {
      const reached = new Set([start]);
      for (const p of reached) for (const q of joints.get(p) || []) reached.add(q);
      assert.equal(reached.size, joints.size, kind + ' joint ' + start);
    }
  }
});

test('branch weights partition one departure and one continuous velocity at the fork', () => {
  for (const r of receivers.filter(r => kinds.includes(r.o.kind))) {
    const groups = Map.groupBy(r.folds, f => f.pulse);
    let splits = 0;
    for (const group of groups.values()) {
      const root = group[0];
      const sum = group.reduce((n, f) => n + f.mass, 0);
      for (const f of group) {
        assert.ok(f.run > 0);
        for (const key of ['bank', 'arrive', 'depart', 'sweep', 'peel', 'phase', 'flip', 'turn', 'laps'])
          assert.equal(f[key], root[key]);
        close(f.mass / sum, f.guide.weight / root.weight);
        if (f === root || f.guide.edges[0] !== root.guide.edges[0]) continue;
        splits++;
        close(f.run, root.run);
        const first = f.guide.edges[0];
        const t = f.arrive + 0.3 * f.sweep + (0.39 * f.run * first.time) / f.guide.time;
        assert.ok(distance(pathCenter(root, 0.3, t), pathCenter(f, 0.3, t)) < 1e-5);
      }
    }
    assert.ok(splits >= 2, r.o.kind + ' has delayed splits');
  }
});

test('labels move forward without overtaking one another and cannot lock before completing their route', () => {
  const d = deposition();
  for (const r of receivers.filter(r => kinds.includes(r.o.kind))) {
    d.fill(r);
    for (const f of r.folds) {
      let latest = 0;
      for (let i = 0; i < 24; i++) {
        const u = (i + 0.5) / 24,
          t = depositionTime(f, u);
        assert.ok(t < r.stop && t > f.arrive + u * f.sweep);
        assert.equal(d.locked(r, f, u, t - 0.0001), 0);
        close(pathProgress(f, u, t), 1 + f.laps - u);
        latest = Math.max(t, latest);
      }
      for (let i = 1; i <= 30; i++) {
        const t = f.arrive + ((latest - f.arrive) * i) / 30;
        let ahead = Infinity;
        for (let j = 0; j < 24; j++) {
          const s = pathProgress(f, j / 24, t);
          assert.ok(s >= 0 && s <= ahead + 1e-12);
          ahead = s;
        }
      }
    }
  }
});

test('one pulse traverses the neck twice with distinct simultaneous deliveries to the muzzle and mane', () => {
  const r = receiver('b8');
  const pair = r.folds.filter(f => f.pulse === 21);
  assert.equal(pair.length, 2);
  const [face, mane] = pair;
  assert.ok((face.mass + mane.mass) / r.mass > 0.03);
  const incoming = 0.401;
  const start = face.arrive + incoming * face.sweep;
  const lap = 0.82 * face.run;
  const at = (f, s) => pathCenter(f, incoming, start + lap * s);
  assert.ok(lap > 0.6);
  assert.ok(at(face, 0.01)[1] < 0.55);
  assert.ok(at(face, 0.23)[1] > 0.78);
  assert.ok(distance(at(face, 0.19), at(mane, 0.19)) < 1e-5);
  const firstTurn = at(mane, 0.55);
  assert.ok(at(face, 0.55)[0] > 0.29 && firstTurn[0] < -0.045);
  assert.ok(at(face, 0.8)[2] < 0 && at(mane, 0.8)[0] < -0.26);
  assert.ok(distance(at(face, 1.06), at(mane, 1.06)) < 1e-5);
  assert.ok(distance(at(face, 0.13), at(face, 1.13)) < 0.012);
  assert.ok(at(face, 1.45)[0] > 0.22);
  assert.deepEqual(at(mane, 0.55), firstTurn);
});

test('formation plates use the received fraction of each individual pigment budget', () => {
  for (const r of receivers)
    for (const part of [0.1, 0.35, 0.6, 0.85, 0.95, 1]) {
      const t = collectionTime(r, part);
      close(r.folds.reduce((m, f) => m + transferred(f, t).caught, 0) / r.mass, part);
    }
});
