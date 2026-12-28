import assert from 'node:assert/strict';
import test from 'node:test';
import { orderElapsed, orderTime } from '../../../static/site/lerp.js';
import { TALL } from '../../../static/site/scene/staunton.js';
import { cast, IMPACT, pose, tide, view } from '../../../static/site/scene/order/passage.js';
import { localPoint } from '../../../static/site/scene/order/currents.js';
import { traceWake, WAKE_START, WAKE_STRIDE } from '../../../static/site/scene/order/wake.js';

const castList = cast();
const men = castList.filter(o => !o.tile);
const squares = castList.filter(o => o.tile);
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, a + ' vs ' + b);

test('the pawn waves start before the grid closes and run through the returning back ranks', () => {
  const beats = men.map(o => orderElapsed(o.land)).sort((a, b) => a - b);
  assert.ok(beats.at(-1) - beats[0] > 1.78);
  for (let i = 1; i < beats.length; i++) assert.ok(beats[i] - beats[i - 1] < .17);
  assert.ok(beats[0] < orderElapsed(Math.max(...squares.map(o => o.land))) - .71);
  assert.ok(orderElapsed(IMPACT) - beats.at(-1) > .18);
  for (const black of [true, false]) {
    const side = men.filter(o => o.black === black).sort((a, b) => a.land - b.land);
    const files = side.filter(o => o.kind === 'P').map(o => o.file);
    assert.deepEqual(files, black ? [7,6,5,4,3,2,1,0] : [0,1,2,3,4,5,6,7]);
    assert.equal(side.at(-1).kind, 'K');
    assert.equal(side.at(-2).kind, 'Q');
  }
});

// The interactive board has an off-axis projection. Check the actual
// swept silhouettes up to contact, including the space above the black king
// on a landscape phone. A centre that passes through frame once is not enough.
test('every returning piece has a clear approach inside the screen and below the header', () => {
  const layouts = [
    [1440, 900, [707, 99, 560, 467]],
    [1280, 720, [596, 80, 560, 467]],
    [1024, 628, [487, 74, 485, 404]],
    [915, 915, [371, 101, 512, 427]],
    [844, 390, [505, 74, 199, 166]],
    [740, 360, [447, 74, 163, 136]],
    [768, 1024, [104, 384, 560, 467]],
    [390, 844, [20, 374, 350, 292]],
    [360, 932, [20, 384, 320, 267]],
    [320, 568, [35, 332, 250, 208]],
  ];
  for (const [w, h, rect] of layouts) for (const o of men) {
    for (let frame = 0; frame <= 36; frame++) {
      const t = orderTime(orderElapsed(o.land) - frame / 60);
      const camera = view(t, w, h, rect), p = pose(o, t);
      const [fx, fy, x, y] = camera.window;
      for (const level of [0, TALL[o.kind]]) {
        const point = localPoint([0, level, 0], p);
        const delta = v => v.reduce((sum, q, i) => sum + q * (point[i] - camera.eye[i]), 0);
        const d = delta(camera.fwd);
        const u = .5 * w * (1 + x + fx * delta(camera.right) / d);
        const v = .5 * h * (1 - y - fy * delta(camera.up) / d);
        const margin = .28 * p.size * .5 * h * fy / d;
        assert.ok(d > 0 && Math.min(u, w - u, v - 64, h - v) > margin + 4, o.id + ' at ' + t + ' in ' + w + '×' + h);
      }
    }
  }
});

test('wakes start at the moving carving, follow the common tide and retrace on a reverse seek', () => {
  function trace(o, t) {
    const out = [];
    traceWake(out, { o, height: TALL[o.kind] }, pose(o, t), t);
    return out;
  }
  for (const tile of squares) assert.deepEqual(trace(tile, 13.6), []);
  for (const o of men) {
    for (const t of [WAKE_START, o.land + .14, IMPACT]) assert.deepEqual(trace(o, t), []);
    const height = TALL[o.kind];
    const span = .288 + .181 * height + .036 * Math.sin(o.seed);
    for (const t of [13.1, 13.91, o.land - .19, o.land]) {
      const out = trace(o, t);
      assert.equal(out.length, WAKE_STRIDE);
      assert.ok(out.every(Number.isFinite));
      for (let i = 0; i <= 4; i++) {
        const at = t - span * i / 4;
        const [x, y, z] = localPoint([0, .28 * height, 0], pose(o, at));
        close(out[4 * i], x);
        close(out[4 * i + 1] - tide(t), y - tide(at));
        close(out[4 * i + 2], z);
      }
      trace(o, IMPACT);
      assert.deepEqual(trace(o, t), out);
    }
  }
});
