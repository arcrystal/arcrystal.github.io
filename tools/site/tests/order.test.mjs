import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { frameCamera, framePoints, project, startSlots, TALL, TYPES } from '../../../static/site/scene/staunton.js';
import { cast, DURATION, IMPACT, leads, pose, tide, track, view } from '../../../static/site/scene/order/passage.js';
import { currents } from '../../../static/site/scene/order/currents.js';
import { waterline } from '../../../static/site/scene/order/prints.js';
import { playbackDistance } from '../../../static/site/player.js';

const bodies = cast();
const layouts = [
  [1440, 900, [575, 155, 568, 475]],
  [390, 844, [20, 345, 350, 294]],
  [844, 390, [358, 81, 325, 271]],
];

test('both routes load the same revision of the passage and its texture atlas', () => {
  const root = new URL('../../../', import.meta.url);
  const dir = 'static/site/scene/order/';
  const files = readdirSync(new URL(dir, root)).filter(name => /\.(js|webp)$/.test(name));
  assert.ok(files.includes('wash.webp'));
  for (const route of ['index.html', 'chess/chess.html']) {
    const html = readFileSync(new URL(route, root), 'utf8');
    const { imports } = JSON.parse(html.match(/<script type="importmap">([^<]+)<\/script>/)[1]);
    for (const name of files) {
      const path = dir + name;
      const hash = createHash('sha1').update(readFileSync(new URL(path, root))).digest('hex').slice(0, 10);
      assert.equal(imports['/' + path], '/' + path + '?v=' + hash, route + ' → ' + name);
    }
  }
});

function close(a, b, tol = 1e-6) {
  assert.ok(Math.abs(a - b) < tol, `${a} differs from ${b}`);
}

function ndc(cam, p) {
  const dot = v => v.reduce((s, x, i) => s + x * (p[i] - cam.eye[i]), 0);
  const [fx, fy, x, y] = cam.window;
  return [x + (fx * dot(cam.right)) / dot(cam.fwd), y + (fy * dot(cam.up)) / dot(cam.fwd)];
}

test('a single dolly, level across the two impacts, travelling between the caps by 3s', () => {
  close(playbackDistance(1000 / 60, 900) * 60 * DURATION, 10530);
  assert.ok(waterline(1.22) > waterline(1.42));
  close(waterline(2.12), 0);
  for (let t = 0; t <= 2.12; t += 0.02) {
    const [, , , yaw, pitch, bank] = track(t);
    close(yaw, 0, 0.01);
    close(pitch, 0, 0.011);
    close(bank, 0, 0.01);
  }
  assert.ok(track(3)[2] - leads[0][3] < 1);
  for (let t = 0.02; t < 15; t += 0.02) {
    const a = track(t - 0.02),
      b = track(t);
    const speed = Math.hypot(...b.slice(0, 3).map((x, i) => x - a[i])) / 0.02;
    assert.ok(speed > 0.68 && speed < 6, `camera speed ${speed} at ${t}`);
  }
});

test('the first two jets begin at the actual moving waterline on both layouts', () => {
  for (const [w, h, rect] of layouts.slice(0, 2))
    for (const [x, when] of leads.slice(0, 2)) {
      const t = when + 0.01;
      const cam = view(t, w, h, rect),
        flow = currents();
      flow.prepare(t, cam, w, h);
      const jet = flow.buffers().jets.slice(-16);
      const [u, v] = ndc(cam, jet);
      close((1 + u) / 2, x, 0.003);
      close((1 - v) / 2, waterline(t), 0.019);
    }
});

test('all 96 bodies have distinct histories, a supply line and a destination', () => {
  const pieces = bodies.filter(o => !o.tile),
    tiles = bodies.filter(o => o.tile);
  assert.equal(pieces.length, 32);
  assert.equal(tiles.length, 64);
  assert.equal(new Set(tiles.map(o => o.id)).size, 64);
  assert.equal(new Set(bodies.map(o => o.start)).size, 96);
  assert.ok(bodies.some(o => o.start + o.span > 15));
  for (const o of bodies) {
    assert.ok(o.start + o.span < o.land && o.land < IMPACT);
    assert.ok(o.span > 2.8);
    const t = o.start + 0.62 * o.span;
    const lines = [],
      flow = currents();
    flow.prepare(t, view(t, ...layouts[0]), 1440, 900);
    flow.supply(o, pose(o, t), t, lines);
    assert.ok(lines.length >= 32 && lines.every(Number.isFinite));
    assert.deepEqual(lines.slice(0, 3), pose(o, t).pos);
    const { pos, rot, size, g, f } = pose(o, DURATION);
    close(pos[0], o.x);
    close(pos[1], o.tile ? -0.064 : 0);
    close(pos[2], o.z);
    close(size, 1);
    close(g, 1);
    close(f, 1);
    close(rot[0], 0);
    close(rot[1], o.spin);
    close(rot[2], 0);
    if (o.tile) assert.equal(o.black, !!((o.file + 8 - o.rank) % 2));
  }
  assert.deepEqual(
    pieces.map(o => [o.kind, o.x, o.z, o.black, o.spin]),
    startSlots().map(o => [TYPES[o.type], o.x, o.z, o.black, o.spin])
  );
  assert.ok(tide(IMPACT - 0.05) > 0.1);
  close(tide(IMPACT), 0);
  close(tide(IMPACT + 0.55), 0);
});

test('the square, knight, queen and king are in frame as their contours form', () => {
  for (const o of bodies.filter(o => o.star))
    for (const layout of layouts.slice(0, 2)) {
      const t = o.start + o.span * (o.tile ? 0.84 : 0.79);
      const {
        pos: [x, y, z],
        size,
      } = pose(o, t);
      const uv = ndc(view(t, ...layout), [x, y + size * (TALL[o.kind] || 0) * 0.68, z]);
      assert.ok(
        uv.every(v => Math.abs(v) < 0.93),
        `${o.kind} outside the frame at ${t} (${uv})`
      );
    }
});

test('direct seeks and reverse reproduce the world including transparent depth order', () => {
  const flow = currents();
  function sample(t) {
    const cam = view(t, ...layouts[0]);
    flow.prepare(t, cam, 1440, 900);
    const lines = [],
      states = bodies.map(o => pose(o, t));
    bodies.forEach((o, i) => flow.supply(o, states[i], t, lines));
    return { cam, lines, states, ...flow.buffers() };
  }
  const times = [1.86, 2.9, 4.42, 6.2, 8.37, 10.63, 13.75, 16.8, 17.96, 19.24];
  const samples = times.map(sample);
  samples.reverse().forEach((s, i) => assert.deepEqual(sample(times[times.length - 1 - i]), s));
});

test('the last projection agrees with the live board right through the handoff', () => {
  for (const [w, h, rect] of layouts) {
    const [x, y, bw, bh] = rect,
      live = frameCamera(bw / bh);
    const samples = [...framePoints(), ...bodies.map(o => [o.x, TALL[o.kind] || 0, o.z])];
    for (const t of [IMPACT, 18.25, 19.1, DURATION]) {
      const cam = view(t, w, h, rect);
      for (const point of samples) {
        const [u, v] = ndc(cam, point),
          [a, b] = project(live, point);
        close((w * (1 + u)) / 2, x + (bw * (1 + a)) / 2, 0.001);
        close((h * (1 - v)) / 2, y + (bh * (1 - b)) / 2, 0.001);
      }
    }
  }
});
