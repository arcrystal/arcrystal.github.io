// node --test tools/site/tests/trappist*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { arrivalDay, lightAt, nextCrossing, transitDepth } from '../../../science/page/sims/trappist.js';
import { PLANETS, COMPACT_START_DAY, trappistLayout, trappistPlanets } from '../../../static/site/scene/trappist-layout.js';

test('the final turn and the first dip run on one reversible clock', () => {
  const active = [];
  assert.equal(arrivalDay(0), COMPACT_START_DAY);
  assert.equal(lightAt(arrivalDay(0), active), 1);
  assert.deepEqual(active, []);
  const frames = Array.from({length: 101}, (_, i) => arrivalDay(i / 100));
  for (let i = 1; i < frames.length; ++i) {
    assert.ok(frames[i] > frames[i - 1]);
    assert.ok(lightAt(frames[i]) <= lightAt(frames[i - 1]));
  }
  for (let i = 100; i >= 0; --i) assert.equal(arrivalDay(i / 100), frames[i]);
  assert.equal(frames.at(-1), nextCrossing(COMPACT_START_DAY));
  assert.equal(lightAt(frames.at(-1), active), 1 - transitDepth(PLANETS[0].radius));
  assert.deepEqual(active, [0]);
});

test('the first two crossings match the still and the next button, with no dip on the far side', () => {
  const active = [];
  let day = COMPACT_START_DAY;
  for (const [i, percent] of [[0, '0.74'], [1, '0.71']]) {
    day = nextCrossing(day);
    assert.equal((100 * (1 - lightAt(day, active))).toFixed(2), percent);
    assert.deepEqual(active, [i]);
    lightAt(day - PLANETS[i].period / 2, active);
    assert.ok(!active.includes(i));
  }
});

test('every jump lands on a foreground planet on the same sightline in the small and full diagrams', () => {
  const seen = new Set(), active = [];
  const layouts = [trappistLayout(280, 240), trappistLayout(762, 489), trappistLayout(741, 576, false)];
  for (let i = 0, day = -4; i < 100; ++i) {
    const next = nextCrossing(day);
    assert.ok(next > day && next <= day + PLANETS[0].period + 1e-9);
    day = next;
    assert.ok(lightAt(day, active) < 1);
    const bodies = layouts.map(l => trappistPlanets(l, day));
    const k = active.find(k => bodies.every((b, j) =>
      b[k].y > layouts[j].cy && Math.abs(b[k].x - layouts[j].cx) < 1e-8));
    assert.notEqual(k, undefined);
    seen.add(k);
  }
  assert.equal(seen.size, PLANETS.length);
});
