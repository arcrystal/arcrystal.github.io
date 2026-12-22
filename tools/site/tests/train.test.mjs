import test from 'node:test';
import assert from 'node:assert/strict';
import { trip, atTime, profile, trainControls } from '../../../static/site/train.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);

test('a short run turns straight from acceleration to braking', () => {
  for (const rate of [1, 1.4]) {
    const t = trip(100, rate);
    near(t.time, 2 * Math.sqrt(100 / rate));
    assert.equal(t.cruise, 0);
    assert.ok(t.peak < t.limit);
    near(atTime(t, t.ramp).x, 50);
  }
});

test('the trip-time branches meet exactly at v²/a, then cruise time grows with distance', () => {
  for (const v of [18, 12]) for (const a of [1, 1.4]) {
    const edge = v * v / a;
    const t = trip(edge, a, v);
    near(t.peak, v);
    assert.equal(t.cruise, 0);
    near(t.time, 2 * Math.sqrt(edge / a));
    near(t.time, edge / v + v / a);
    const farther = trip(edge + 83, a, v);
    assert.equal(farther.peak, v);
    near(farther.time, (edge + 83) / v + v / a);
    near(farther.cruise, 83 / v);
  }
});

test('the examples and printed starting values come from the same two profiles', () => {
  for (const [d, expected] of [[300, ['34.6', '0.0', '29.5', '3.8']], [1600, ['106.9', '70.9', '101.7', '76.0']]]) {
    const journeys = [trip(d, 1), trip(d, 1.4)];
    assert.deepEqual(journeys.flatMap(t => [t.time, t.cruise].map(n => n.toFixed(1))), expected);
    if (d !== 300) continue;
    assert.match(trainControls, /type="range"[^>]*value="300"/);
    assert.deepEqual([...trainControls.matchAll(/<td>([\d.]+) s<\/td>/g)].map(m => m[1]), expected);
    for (const t of journeys) assert.ok(trainControls.includes(`d="${profile(t)}"`));
  }
});

test('animated positions lie on the speed versus distance plot for the whole slider', () => {
  for (let d = 100; d <= 1600; d += 10) for (const a of [1, 1.4]) {
    const journey = trip(d, a);
    assert.deepEqual(atTime(journey, -1), { x: 0, speed: 0 });
    assert.deepEqual(atTime(journey, journey.time + 1), { x: d, speed: 0 });
    let previous = 0;
    for (let step = 1; step < 100; ++step) {
      const t = step * journey.time / 100;
      const { x, speed } = atTime(journey, t);
      assert.ok(x > previous && x < d);
      near(speed, Math.min(18, Math.sqrt(2 * a * Math.min(x, d - x))));
      near(x + atTime(journey, journey.time - t).x, d);
      previous = x;
    }
  }
});
