import test from 'node:test';
import assert from 'node:assert/strict';
import { PLANETS, trappistLayout, trappistPlanets, COMPACT_START_DAY } from '../../../static/site/scene/trappist-layout.js';

function close(a, b) {
  assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);
}

test('compact orbit geometry fits the caption-free area and all seven planets follow their own orbits', () => {
  for (const [w, h] of [[284, 158], [347.5, 221], [703, 351.5], [950.5, 392]]) {
    const layout = trappistLayout(w, h);
    const { cx, cy, radii, plotH, starR } = layout;
    close(cx, w / 2);
    assert.ok(cy > radii[6] && cy + radii[6] < h - plotH);
    assert.ok(plotH >= 58);
    for (const d of [-42.1, 0, 0.1, COMPACT_START_DAY, 12.37]) {
      const planets = trappistPlanets(layout, d);
      assert.equal(planets.length, 7);
      for (const [i, b] of planets.entries()) {
        const p = PLANETS[i];
        close(Math.hypot(b.x - cx, b.y - cy), radii[i]);
        close(radii[i] / radii[6], p.a / PLANETS[6].a);
        assert.ok(radii[i] > starR + b.r);
        assert.equal(b.habitable, !!p.habitable);
        const next = trappistPlanets(layout, d + p.period)[i];
        close(b.x, next.x);
        close(b.y, next.y);
        close(next.angle - b.angle, Math.PI * 2);
      }
    }
    const bodies = trappistPlanets(layout, COMPACT_START_DAY);
    for (const [i, a] of bodies.entries()) for (const b of bodies.slice(i + 1)) {
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > a.r + b.r, 'initial planet positions are distinct');
    }
  }
});

test('the full Science page retains its original diagram and illustrative phases', () => {
  const { cx, cy, radii, starR, plotH } = trappistLayout(1000, 400, false);
  assert.deepEqual([cx, cy, plotH], [500, 160, 88]);
  close(radii[6], (400 - plotH) * .46);
  close(starR, Math.max(9, radii[6] / PLANETS[6].a * .0035));
  const phases = [.12, .47, .81, .33, .62, .05, .9];
  const planets = trappistPlanets(trappistLayout(1000, 400, false), 0);
  for (const [i, body] of planets.entries()) {
    close(body.angle, phases[i] * Math.PI * 2);
    close(body.r, 2.4 + PLANETS[i].radius * 3.4);
  }
});

test('the compact plot can collapse during a resize and recover at a running phase', () => {
  const sample = trappistPlanets(trappistLayout(1, 1), 8.3);
  const slots = [...sample];
  for (const body of sample) close(body.r, 0);
  const view = trappistLayout(272, 168);
  const restored = trappistPlanets(view, 8.3, sample);
  assert.deepEqual(restored, trappistPlanets(view, 8.3));
  for (const [i, body] of restored.entries()) {
    assert.equal(body, slots[i]);
    assert.ok(body.r > 0);
  }
});
