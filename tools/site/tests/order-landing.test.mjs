import assert from 'node:assert/strict';
import test from 'node:test';
import { orderElapsed, orderTime, ORDER_SCENE, ORDER_SECONDS } from '../../../static/site/lerp.js';
import { TALL } from '../../../static/site/scene/staunton.js';
import { cast, IMPACT, pose, tide, boardView } from '../../../static/site/scene/order/passage.js';
import { localPoint } from '../../../static/site/scene/order/currents.js';
import { traceWake, WAKE_START, WAKE_STRIDE } from '../../../static/site/scene/order/wake.js';

const castList = cast();
const men = castList.filter(o => !o.tile);
const squares = castList.filter(o => o.tile);
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, a + ' vs ' + b);

test('individual arrivals interleave colours and ranks as the grid closes', () => {
  const order = [...men].sort((a, b) => a.land - b.land);
  const beats = order.map(o => orderElapsed(o.land));
  assert.equal(beats.length, 32);
  assert.ok(beats.at(-1) - beats[0] > 2.1);
  for (let i = 1; i < beats.length; i++) {
    const gap = beats[i] - beats[i - 1];
    assert.ok(gap > .04 && gap < .17, order[i].id + ' after ' + order[i - 1].id);
  }
  const grid = squares.map(o => orderElapsed(o.land));
  assert.ok(Math.min(...grid) > 12 && Math.min(...grid) < 12.5);
  assert.ok(beats[0] < Math.max(...grid) && beats[0] < 13.65);
  assert.ok(beats.at(-1) > 16 && orderElapsed(IMPACT) - beats.at(-1) > .16);
  const changes = key => order.slice(1).filter((o, i) => key(o) !== key(order[i])).length;
  assert.ok(changes(o => o.black) >= 15);
  assert.ok(changes(o => o.kind === 'P') >= 14);
  assert.deepEqual(order.slice(-2).map(o => o.kind), ['K', 'K']);
});

test('the board forms behind the queen as the pieces leave the foreground and the tray descends', () => {
  const { assembly } = ORDER_SCENE;
  close(orderTime(12), assembly);
  close(orderElapsed(IMPACT), 16.2);
  close(ORDER_SECONDS, 17);
  const queen = men.find(o => o.id === 'd8');
  for (const layout of [[1440, 900, [707, 99, 560, 467]], [390, 844, [20, 374, 350, 292]]]) {
    const frame = t => boardView(t, ...layout);
    const depth = (o, t) => {
      const camera = frame(t);
      const p = localPoint([0, o.tile ? 0 : TALL[o.kind] / 2, 0], pose(o, t, camera));
      return camera.fwd.reduce((sum, v, i) => sum + v * (p[i] - camera.eye[i]), 0);
    };
    const opening = orderTime(12.25);
    const visible = t => squares.filter(o => pose(o, t, frame(t)).size > .1);
    assert.equal(visible(assembly).length, 0);
    assert.ok(visible(opening).length > 4);
    assert.ok(visible(opening).every(o => depth(o, opening) > 2 * depth(queen, opening)));
    // A second motion must already be in progress while the grid fills.
    const moving = men.filter(o => depth(o, orderTime(12.6)) > depth(o, assembly) + .5);
    assert.ok(moving.includes(queen) && moving.length >= 5);
    for (const o of men) {
      assert.ok(depth(o, o.land) > depth(o, assembly) + 3, o.id + ' must travel away from the viewer');
    }
    assert.ok(tide(opening) < tide(assembly) && tide(orderTime(14)) < tide(opening));
    close(tide(IMPACT), 0);
  }
});

test('pieces travel both ways around the centre throughout the final approach', () => {
  for (const seconds of [12.75, 13, 13.25, 13.5, 13.75, 14, 14.25, 14.5, 14.75]) {
    const t = orderTime(seconds);
    // Measure tangential speed in board space so the camera turn cannot mask a shared twist.
    const speeds = men.map(o => {
      const { pos: [x, , z], size } = pose(o, t);
      if (size < .01) return 0;
      const [u, , v] = pose(o, t + 1 / 60).pos;
      return 60 * (x * v - z * u) / Math.hypot(x, z);
    });
    assert.ok(speeds.filter(s => s > .1).length >= 6, 'clockwise at ' + t);
    assert.ok(speeds.filter(s => s < -.1).length >= 6, 'counterclockwise at ' + t);
  }
});

test('each piece finishes upright and drops straight onto its square without sliding', () => {
  for (const o of men) {
    let previous = Infinity;
    for (let i = 0; i <= 30; i++) {
      const t = o.land - .15 + i / 150;
      const { pos, rot } = pose(o, t);
      close(pos[0], o.x);
      close(pos[2], o.z);
      close(rot[0], 0);
      close(rot[1], o.spin);
      close(rot[2], 0);
      const gap = pos[1] - tide(t);
      if (i === 0) assert.ok(gap > 0, o.id + ' already seated');
      assert.ok(gap <= previous + 1e-8, o.id + ' rose during touchdown');
      if (t >= o.land) close(gap, 0);
      previous = gap;
    }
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
      const camera = boardView(t, w, h, rect), p = pose(o, t, camera);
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
    for (const t of [11.61, 12.24, o.land - .19, o.land]) {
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
