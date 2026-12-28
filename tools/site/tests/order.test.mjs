import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { DETAIL, frameCamera, framePoints, project, startSlots, TALL, TYPES } from '../../../static/site/scene/staunton.js';
import { BED, CROSSING, DURATION, IMPACT, leads, pose, tide, track, view, waveArrival } from '../../../static/site/scene/order/passage.js';
import { currents, INLET_SAMPLES, localPoint, transitTime } from '../../../static/site/scene/order/currents.js';
import { entryRadius, waterline } from '../../../static/site/scene/order/prints.js';
import { sculpt } from '../../../static/site/scene/order/sculpt.js';
import { deposition } from '../../../static/site/scene/order/deposition.js';
import { orderEase, orderRaw, ORDER_SECONDS, ORDER_SCREENS, transitP } from '../../../static/site/lerp.js';
import { playbackDistance } from '../../../static/site/player.js';
import { bodies, banks, collectionTime, flight, receiver, receivers } from '../order-world.mjs';
import { bankPosition, inventory, sceneAt, suspended, transferred } from '../../../static/site/scene/order/pigment.js';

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

const scene = seconds => DURATION * orderEase(seconds / ORDER_SECONDS);
const elapsed = t => ORDER_SECONDS * orderRaw(transitP(t / DURATION));
const delivered = (o, t) => {
  const r = receivers[o.index];
  return r.folds.reduce((n, f) => n + transferred(f, t).caught, 0) / r.mass;
};

test('the player holds alongside the first current without adding any manual scroll distance', () => {
  close(ORDER_SECONDS, 35);
  close(ORDER_SCREENS, 9);
  const chapter = { start: 3200, end: 3200 + 900 * ORDER_SCREENS, seconds: ORDER_SECONDS };
  close(playbackDistance(1000 / 60, 900, chapter) * 60 * ORDER_SECONDS, 8100);
  close(elapsed(CROSSING), 2.02, 0.005);
  close(ORDER_SECONDS - elapsed(IMPACT), 1.974, 0.005);
  assert.ok(waterline(1.22) > waterline(1.42));
  close(waterline(CROSSING), 0);
  for (let t = 0; t <= CROSSING; t += 0.02) {
    const [, , , yaw, pitch, bank] = track(t);
    close(yaw, 0, 0.01);
    close(pitch, 0, 0.011);
    close(bank, 0, 0.01);
  }
  // Let the shoulders leave drawn-out wakes before travelling through
  // their original planes. These bounds are in real player seconds.
  for (const [, , , z] of leads.slice(0, 2)) {
    assert.ok(track(scene(4.1))[2] > z + 1.2);
    assert.ok(track(scene(8.9))[2] < z);
  }
});

test('the eye turns right, clears the rook, descends diagonally left and cranes around the king', () => {
  const rook = bodies.find(o => o.kind === 'R' && o.id === 'h8');
  for (const layout of layouts) {
    const camera = t => view(t, ...layout);
    const at = t => camera(t).eye;
    const right = at(4.25), crest = at(6.33), low = at(9.67);
    assert.ok(right[0] - at(3.1)[0] > 1.2 && camera(4.36).fwd[0] > .75);
    assert.ok(crest[1] - right[1] > 2.9 && camera(4.92).fwd[1] > .27);
    const { pos, size } = pose(rook, 6.33);
    assert.ok(crest[1] > pos[1] + TALL.R * size && Math.abs(crest[0] - pos[0]) < .7);
    assert.ok(low[0] < crest[0] - 7 && low[1] < crest[1] - 3.4 && low[2] < crest[2] - 2.1);
    const [x, y] = camera(6.90).fwd;
    assert.ok(x < -.85 && y < -.4);
    assert.ok(at(11.9)[1] > low[1] + 4 && camera(11.6).fwd[0] > .5);

    // Sample the actual eased passage. Check acceleration, gaze,
    // change in angular velocity and relative zoom rate independently.
    const hz = 120;
    const delta = (a, b) => a.map((v, i) => hz * (v - b[i]));
    let prev = camera(0),
      velocity,
      turn;
    for (let i = 1; i < hz * ORDER_SECONDS; i++) {
      const t = scene(i / hz);
      if (t >= IMPACT) break;
      const next = camera(t),
        v = delta(next.eye, prev.eye),
        gaze = delta(next.fwd, prev.fwd);
      const speed = Math.hypot(...v);
      const gathering = flight.some(({ approach, exit }) => t >= approach && t <= exit);
      assert.ok(speed < 5.85 && (t > IMPACT - 0.4 || speed > (gathering ? .39 : .9)), 'camera speed at ' + t);
      if (velocity) assert.ok(Math.hypot(...delta(v, velocity)) < 6.6, 'abrupt turn at ' + t);
      assert.ok(Math.hypot(...gaze) < 1.2, 'gaze jumped at ' + t);
      if (turn) assert.ok(Math.hypot(...delta(gaze, turn)) < 2.25, 'angular acceleration at ' + t);
      assert.ok(hz * Math.abs(Math.log(next.window[1] / prev.window[1])) < 0.91, 'zoom at ' + t);
      prev = next;
      velocity = v;
      turn = gaze;
    }
  }
});

test('the centre ray turns smoothly as the lens widens and tightens', () => {
  // The direction through the middle of a shifted crop can move quite
  // differently from the dolly's forward axis. Include aspect ratios on
  // both sides of the focal length limit, especially on very tall phones.
  const hz = 120;
  const delta = (a, b) => a.map((v, i) => (v - b[i]) * hz);
  const sizes = [[1440, 900], [960, 960], [768, 1024], [390, 680], [390, 844], [412, 960], [320, 900], [280, 880]];
  for (const [w, h] of sizes) {
    let previous, velocity;
    for (let i = 0; i < hz * ORDER_SECONDS; i++) {
      const t = scene(i / hz);
      if (t >= IMPACT) break;
      const { fwd, right, up, window: [fx, fy, x, y] } = view(t, w, h, layouts[1][2]);
      const ray = fwd.map((v, k) => v - right[k] * x / fx - up[k] * y / fy);
      const norm = Math.hypot(...ray);
      const sample = [...ray.map(v => v / norm), Math.log(fy)];
      if (previous) {
        const rate = delta(sample, previous);
        const at = ` at ${t}s in ${w}×${h}`;
        // From the first knight through the approach to the pair,
        // bound the actual player's turn rate and acceleration. A
        // smooth world path can still lurch if the clock surges.
        const turning = t >= flight[0].pass[1] && t <= flight[2].approach;
        assert.ok(Math.hypot(...rate.slice(0, 3)) < (turning ? 1.15 : 1.56), 'pan' + at);
        assert.ok(Math.abs(rate[3]) < 0.91, 'magnification' + at);
        if (velocity) {
          const acceleration = delta(rate, velocity);
          assert.ok(Math.hypot(...acceleration.slice(0, 3)) < (turning ? 1.6 : 2.85), 'pan acceleration' + at);
          assert.ok(Math.abs(acceleration[3]) < 2.5, 'zoom acceleration' + at);
        }
        velocity = rate;
      }
      previous = sample;
    }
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

test('the two plumes keep their volume and glide through the waterline crossing', () => {
  const flow = currents();
  const dt = DURATION / (60 * ORDER_SECONDS);
  for (const layout of layouts) {
    for (const [i, [, arrival]] of leads.slice(0, 2).entries()) {
      function sample(age) {
        const t = arrival + age, cam = view(t, ...layout);
        flow.prepare(t, cam, layout[0], layout[1]);
        const { jets } = flow.buffers();
        const start = i * 6 * 16;
        const cap = jets.slice(start + 12, start + 15);
        const depth = cam.fwd.reduce((s, x, j) => s + x * (cap[j] - cam.eye[j]), 0);
        const width = jets[start + 6];
        const y = (1 - ndc(cam, cap)[1]) / 2;
        return { y, width, radius: .5 * width * cam.window[1] / depth };
      }
      // Measure in screen heights. A clamp at the crossing used to add
      // a whole screen per second of vertical speed in a single frame.
      let prev = sample(.15), vy, vr;
      for (let age = .15 + dt; arrival + age < CROSSING + .61; age += dt) {
        const next = sample(age);
        const dy = (next.y - prev.y) / dt, dr = (next.radius - prev.radius) / dt;
        assert.ok(dy < .8, 'the nose drifts down without shooting past the lens');
        if (vy !== undefined) {
          assert.ok(Math.abs(dy - vy) / dt < 3, 'steady descent across the surface');
          assert.ok(Math.abs(dr - vr) / dt < 5, 'the shoulders open gradually');
        }
        prev = next;
        vy = dy;
        vr = dr;
      }
      // World-space size is independent of the lens. Preserve the full
      // spread on either side of the point where the cap stops widening.
      close(sample(.8).width, 1.03 * .8);
      close(sample(1.1).width, 1.03 * 1.1);
      close(sample(1.4).width, 1.03 * 1.4 / (1 + .79 * .15));
    }
  }
});

test('the diameter at the surface travels down each jet with a positive transit time', () => {
  const flow = currents();
  for (const [w,h,rect] of layouts.slice(0,2)) {
    for (const [i, [, arrival, , z, dark]] of leads.slice(0,2).entries()) {
      close(entryRadius(dark, 0), 0);
      const times = [.045, .12, .25, .34, .55, .74];
      let last = 0;
      for (const age of times) {
        const t = arrival + age, cam = view(t,w,h,rect);
        flow.prepare(t,cam,w,h);
        const { jets, history } = flow.buffers();
        const first = i * 6 * 16;
        const delay = jets[first+3];
        const unit = 2 * (cam.eye[2]-z) / cam.window[1] * Math.min(w/h,1);
        close(delay,transitTime(age));
        assert.ok(delay > 0 && delay < age);
        assert.ok(age-delay > last, 'the trailing ink keeps moving through the cap');
        last = age-delay;
        close(history[i],jets[first+7]);
        for (let j=0; j<INLET_SAMPLES; j++) {
          close(history[2*j+i],unit * entryRadius(dark, age - delay*j/(INLET_SAMPLES-1)));
        }
      }
    }
  }
});

test('each flanking current starts at rest outside the frame, grows a nose, then rolls out', () => {
  const flow = currents();
  for (const layout of layouts.slice(0, 2)) {
    for (const [index, [x, arrival, , , dark]] of leads.entries()) {
      if (index < 2) continue;
      function front(age) {
        const t = arrival + age, cam = view(t, ...layout);
        flow.prepare(t, cam, layout[0], layout[1]);
        const { jets } = flow.buffers();
        for (let j = 0; j < jets.length; j += 16) {
          if (jets[j + 10] !== index || jets[j + 15] !== 0) continue;
          const head = jets.slice(j + 12, j + 15);
          const [u, v] = ndc(cam, head);
          assert.equal(jets[j + 8], +dark);
          assert.ok(Math.abs((1 + u) / 2 - x) < .1, 'head enters on its own side');
          return { travel: jets[j + 1] - head[1], y: (1 - v) / 2, width: jets[j + 6] };
        }
      }
      assert.equal(front(0), undefined);
      const first = front(.001), next = front(.002);
      assert.ok(first.y < 0 && first.travel < .0001);
      assert.ok(next.travel / first.travel > 3.9, 'initial travel is quadratic');
      assert.equal(front(.15).width, 0, 'the solid tip precedes the folds');
      let last = first.y;
      for (let i = 1; i <= 30; i++) {
        const { y } = front(i / 60);
        assert.ok(y > last && y - last < .029, `advance at frame ${i}: ${last} → ${y}`);
        last = y;
      }
      assert.ok(last > .16 && front(.5).width > .1);
    }
  }
});

test('the last inlet parcel arrives before jet geometry is retired, even in front of the lens', () => {
  const flow = currents();
  const feeds = banks.filter(b => b.cap >= 0);
  for (const [w, h, box] of layouts) {
    let hadFlow = false,
      drained = false,
      retired = false;
    for (let t = 2.65; t < 7; t += 1 / 60) {
      flow.prepare(t, view(t, w, h, box), w, h);
      const { jets, flux, falling } = flow.buffers();
      assert.ok(jets.every(x => Math.abs(x) < 40), 'no unbounded ray near the bend');
      if (falling) {
        assert.ok(!drained);
        assert.equal(jets.length, 4 * 6 * 16);
        assert.ok(flux.some(x => x > 0));
        hadFlow = true;
      } else {
        for (const b of feeds) {
          const { jet, pending } = inventory(b, t);
          close(jet + pending, 0);
        }
        assert.ok(flux.every(x => x === 0));
        if (jets.length && !retired) drained = true;
        else {
          assert.equal(jets.length, 0);
          retired = true;
        }
      }
    }
    assert.ok(hadFlow && drained && retired);
  }
});

test('all 96 bodies have distinct histories, a supply line and a destination', () => {
  const pieces = bodies.filter(o => !o.tile),
    tiles = bodies.filter(o => o.tile);
  assert.equal(pieces.length, 32);
  assert.equal(tiles.length, 64);
  assert.equal(new Set(tiles.map(o => o.id)).size, 64);
  assert.equal(new Set(bodies.map(o => o.start)).size, 96);
  assert.ok(bodies.some(o => o.start + o.span > IMPACT - .7));
  for (const o of bodies) {
    assert.ok(o.start + o.span < o.land && o.land < IMPACT);
    const { folds, start, end, last, mass } = receivers[o.index];
    assert.ok(o.span > (o.leg ? 1.28 : 2.8));
    assert.ok(elapsed(sceneAt(receivers[o.index], last)) - elapsed(sceneAt(receivers[o.index], start)) > 2);
    const t = sceneAt(receivers[o.index], start + .62 * (end - start));
    assert.ok(folds.length >= (o.tile ? 10 : 30));
    const cargo = folds.map(f => transferred(f, t));
    assert.ok(cargo.some(c => c.caught > 0) && cargo.some(c => c.free > 0));
    const travelling = cargo.reduce((sum, c) => sum + c.travelling, 0);
    assert.ok(travelling > mass * .2 && travelling < mass * .8, o.id);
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

test('the featured square and all six types stay in frame through the middle of the intake', () => {
  for (const r of receivers.filter(({ o }) => o.leg)) {
    const { o } = r;
    for (const layout of layouts.slice(0, 2)) {
      for (const part of [0.5, 0.6, 0.7]) {
        const t = collectionTime(r, part);
        const p = localPoint([0, o.tile ? 0 : 0.68 * TALL[o.kind], 0], pose(o, t));
        const cam = view(t, ...layout);
        const uv = ndc(cam, p);
        assert.ok(cam.fwd.reduce((d, v, i) => d + v * (p[i] - cam.eye[i]), 0) > 0);
        assert.ok(
          uv.every(v => Math.abs(v) < 0.84),
          o.id + ' outside the frame at ' + t,
        );
      }
    }
  }
});

test('the nine pieces and the first square gather every local source from several depths', () => {
  const featured = receivers.filter(({ o }) => o.leg);
  assert.equal(featured.length, 10);
  assert.equal(new Set(featured.filter(r => !r.o.tile).map(r => r.o.kind)).size, 6);
  for (const { o, start, end, stop, mass, folds, pools } of featured) {
    assert.ok(pools.length >= 4);
    const atStart = sceneAt(receivers[o.index], start);
    const centers = pools.map(b => bankPosition(b, atStart));
    assert.ok(centers.some(p => p[1] < o.y0) && centers.some(p => p[1] > o.y0));
    const z = centers.map(p => p[2]);
    assert.ok(Math.max(...z) - Math.min(...z) > 2.2);
    const loose = t => folds.reduce((sum, f) => sum + transferred(f, t).free, 0);
    const early = sceneAt(receivers[o.index], start + 0.33 * (end - start)),
      late = sceneAt(receivers[o.index], start + 0.8 * (end - start));
    assert.ok(loose(early) > 0.45 * mass && loose(late) < 0.04 * mass, o.id);
    const active = folds.filter(f => transferred(f, early).travelling > 0);
    assert.ok(new Set(active.map(f => f.bank)).size >= 3);
    for (const bank of pools) {
      const drawn = folds.filter(f => f.bank === bank);
      assert.ok(drawn.length > 0 && drawn.every(f => f.arrive + f.sweep < stop));
      const at = bankPosition(bank, atStart), after = bankPosition(bank, atStart + .4);
      assert.ok(Math.hypot(...at.map((x, j) => x - after[j])) > .01, 'the loose ink drifts');
      close(suspendedMass(bank, sceneAt(receivers[o.index], stop)), 0);
    }
  }
});

test('each piece and square receives an exclusive, finite share of its own pigment', () => {
  const allocated = new Set();
  for (const { o, mass, start, end, stop, folds } of receivers) {
    const t = sceneAt(receivers[o.index], start + .78 * (end - start));
    let total = 0, travelling = 0;
    for (const f of folds) {
      assert.equal(f.bank.black, o.black);
      assert.equal(f.owner, o.index);
      assert.ok(f.bank.folds.includes(f) && !allocated.has(f));
      allocated.add(f);
      assert.ok(f.mass > 0 && f.sweep > 0 && f.depart >= start && f.arrive > f.depart);
      assert.ok(f.arrive + f.sweep < stop && f.guide.points.every(Number.isFinite));
      total += f.mass;
      travelling += transferred(f, t).travelling;
      let reserve = f.mass;
      for (let i = 0; i <= 40; ++i) {
        const { free } = transferred(f, sceneAt(f, f.depart + i / 40 * f.peel));
        assert.ok(free >= -1e-12 && free <= reserve + 1e-12, 'withdrawals never refill a bank');
        reserve = free;
      }
      close(reserve, 0);
    }
    close(total, mass);
    assert.ok(travelling > .1 * mass && travelling < .7 * mass, o.id);
  }
  assert.equal(allocated.size, banks.flatMap(b => b.folds).length);
});

test('the main suspension lasts through the close views, drains before the strike and leaves only the low shoals', () => {
  let prev = 1;
  for (let i=0; i<=960; i++) {
    const amount = suspended(i*DURATION/960);
    assert.ok(amount>=0 && amount<=prev);
    prev = amount;
  }
  assert.ok(suspended(scene(25)) > .95);
  assert.ok(suspended(scene(ORDER_SECONDS - 3.5)) < .1);
  close(suspended(IMPACT-.03),0);
  for (const bank of banks) {
    const [, y] = bankPosition(bank, IMPACT);
    assert.ok(y + bank.radius < -5, 'the remaining plumes have moved below the camera');
  }
  for (const layout of layouts.slice(0,2)) {
    const flow = currents(bodies);
    flow.prepare(IMPACT,view(IMPACT,...layout),layout[0],layout[1]);
    const {wash} = flow.buffers();
    assert.ok(wash.length>0);
    for (let i=0; i<wash.length; i+=16) {
      assert.ok(wash[i+1]<0 && wash[i+5]<.46 && wash[i+9]<=.23, 'loose mist stays low and thin');
    }
  }
});

function contour(cam, t, o, vertices) {
  const { pos, rot: [a,b,c], size, g } = pose(o,t);
  const { sin, cos } = Math;
  let left = Infinity, right = -Infinity, top = -Infinity, bottom = Infinity;
  for (let i = 0; i < vertices.length; i += 6) {
    const x = vertices[i], y = vertices[i+1], z = vertices[i+2];
    const v = cos(a)*y - sin(a)*z, w = sin(a)*y + cos(a)*z;
    const u = cos(b)*x + sin(b)*w;
    const [sx,sy] = ndc(cam, [
      pos[0] + size*(cos(c)*u - sin(c)*v),
      pos[1] + size*(sin(c)*u + cos(c)*v),
      pos[2] + size*(cos(b)*w - sin(b)*x),
    ]);
    left = Math.min(left,sx);
    right = Math.max(right,sx);
    top = Math.max(top,sy);
    bottom = Math.min(bottom,sy);
  }
  return { left, right, top, bottom, height:(top-bottom)/2, g };
}

test('one square hints at the board, then the other 63 close in staggered groups on the crane', () => {
  const tiles = receivers.filter(r => r.o.tile);
  const field = deposition();
  for (const r of tiles) field.fill(r);
  const begun = t => tiles.filter(r => sceneAt(r, r.firstSet) < t);
  const closed = t => tiles.filter(r => sceneAt(r, r.stop) <= t);
  assert.deepEqual(
    begun(11.39).map(r => r.o.id),
    ['e5'],
  );
  assert.equal(closed(5.1).length, 1);
  assert.equal(closed(12.5).length, 1);
  assert.ok(begun(12.0).length > 20 && begun(12.0).length < 48);
  assert.ok(closed(13.4).length > 12 && closed(13.4).length < 32);
  assert.equal(closed(IMPACT - 0.8).length, 64);
  for (const r of tiles.filter(({ o }) => ['e1', 'f1'].includes(o.id))) {
    for (const layout of layouts) {
      const cam = view(6.14, ...layout);
      const { pos, g } = pose(r.o, 6.14);
      // The dolly still crosses their depth, now above two empty
      // sites. An early rectangle here would obscure the tower.
      close(g, 0);
      assert.ok(pos[1] < cam.eye[1] - 5 && cam.eye[2] > pos[2]);
      assert.ok(view(9.7, ...layout).eye[2] < pose(r.o, 9.7).pos[2]);
    }
  }
});

test('the king and both opposing knight profiles share the frame before the crane passes the muzzles', () => {
  const knights = ['b8', 'b1'].map(id => bodies.find(o => o.kind === 'N' && o.id === id));
  const king = bodies.find(o => o.id === 'e1' && o.kind === 'K');
  const shell = sculpt('N').vertices,
    cross = sculpt('K').vertices;
  const start = 10.79,
    end = 11.42;
  assert.ok(elapsed(end) - elapsed(start) > 1.1);
  for (const layout of layouts) {
    const narrow = layout[0] < layout[1];
    for (let i = 0; i <= 24; i++) {
      const t = start + ((end - start) * i) / 24;
      const cam = view(t, ...layout);
      const [left, right] = knights.map(o => contour(cam, t, o, shell));
      const middle = contour(cam, t, king, cross);
      for (const box of [left, right, middle]) {
        assert.ok(box.left > -1 && box.right < 1 && box.top < 1 && box.bottom > -1, 'profile clipped at ' + t);
      }
      assert.ok(left.right < -0.08 && right.left > 0.08);
      assert.ok(middle.left > left.right && middle.right < right.left, 'overlap at ' + t);
      assert.ok(Math.min(left.height, right.height) > (narrow ? 0.14 : 0.48));
    }
    for (const o of knights) {
      assert.ok(delivered(o, start) < 0.58 && delivered(o, end) > 0.78);
      for (const t of [start, 11.7]) {
        const { pos, size } = pose(o, t);
        assert.equal(view(t, ...layout).eye[1] > pos[1] + size * 0.66, t === 11.7);
      }
    }
    const [large, far] = knights.map(o => contour(view(11.7, ...layout), 11.7, o, shell));
    assert.ok(large.height > (narrow ? 0.4 : 1.2) && far.height > (narrow ? 0.28 : 0.78));
    assert.ok(large.right < 0 && far.left > 0.05);
  }
});

test('both manes have room beside the king on tablets and narrow split screens', () => {
  const shapes = ['b8', 'e1', 'b1'].map(id => {
    const body = bodies.find(o => !o.tile && o.id === id);
    return [body, sculpt(body.kind).vertices];
  });
  const sizes = [[960, 960], [768, 1024], [820, 1180], [360, 800], [320, 760], [320, 900], [280, 880]];
  for (const [w, h] of sizes) {
    for (let i = 0; i <= 24; i++) {
      const t = 10.79 + 0.63 * i / 24;
      const cam = view(t, w, h, layouts[1][2]);
      const [left, king, right] = shapes.map(([o, vertices]) => contour(cam, t, o, vertices));
      const at = ` at ${t}s in ${w}×${h}`;
      assert.ok(left.left < 0 && left.left > -0.95 && right.right > 0 && right.right < 0.95, 'edges' + at);
      assert.ok(king.left - left.right > 0.025 && right.left - king.right > 0.025, 'space' + at);
      // Use the short side of the view. A very wide field could fit all
      // three by reducing the horses to distant specks.
      assert.ok(Math.min(left.height, right.height) * h > 0.35 * w, 'scale' + at);
    }
  }
});

test('the returning queen clears the opposing knight until the camera rises past its shoulder', () => {
  const queen = bodies.find(o => o.id === 'd8' && !o.tile);
  const { vertices } = sculpt('Q');
  for (const layout of layouts) {
    for (let t=11.13; t<=11.6; t+=DURATION/900) {
      // The crown crosses the eye plane under the black knight. Test
      // the two frustum planes before dividing by a depth near zero.
      const cam = view(t, ...layout), p = pose(queen, t);
      const [fx, fy, cx, cy] = cam.window;
      let outsideLeft = true, below = true;
      for (let i = 0; i < vertices.length; i += 6) {
        const point = localPoint(vertices.subarray(i, i + 3), p);
        const dot = axis => axis.reduce((s, x, j) => s + x * (point[j] - cam.eye[j]), 0);
        const d = dot(cam.fwd);
        outsideLeft &&= fx * dot(cam.right) + (1 + cx) * d < 0;
        below &&= fy * dot(cam.up) + (1 + cy) * d < 0;
      }
      assert.ok(below || outsideLeft, 'returning queen at ' + t);
    }
  }
});

test('opposing diagonals alternate before two overlapping sets of ranks descend', () => {
  const tiles = bodies.filter(o => o.tile), pieces = bodies.filter(o => !o.tile);
  const beats = [...new Set(tiles.map(o => o.land))].sort((a, b) => a - b);
  assert.equal(beats.length, 15);
  for (const [i, t] of beats.entries()) {
    const diagonal = tiles.filter(o => o.land === t);
    assert.equal(diagonal.length, 8 - Math.abs(7 - i));
    for (const tile of diagonal) {
      assert.equal(tile.black, i % 2 === 1);
      assert.equal(tile.file + 8 - tile.rank, tile.black ? 14 - i : i);
    }
  }
  for (const o of pieces) {
    assert.ok(o.land > tiles.find(tile => tile.id === o.id).land && o.land < IMPACT);
  }
  for (const black of [false, true]) {
    const army = pieces.filter(o => o.black === black);
    const pawns = army.filter(o => o.kind === 'P').map(o => o.land);
    const back = army.filter(o => o.kind !== 'P').map(o => o.land);
    assert.ok(Math.min(...pawns) < Math.min(...back) && Math.min(...back) < Math.max(...pawns));
    assert.ok(Math.max(...pawns) < Math.max(...back));
  }
  for (const o of bodies) {
    for (const t of [o.land, (o.land + IMPACT) / 2, IMPACT]) {
      const { pos, rot, size, g } = pose(o, t);
      close(pos[0], o.x);
      close(pos[1], tide(t) - (o.tile ? .064 : 0));
      close(pos[2], o.z);
      close(rot[0], 0);
      close(rot[1], o.spin);
      close(rot[2], 0);
      close(size, 1);
      close(g, 1);
    }
  }
});

test('the full silhouette of each of the nine pieces fits at its flyby', () => {
  const sizes = [[1080, 940], [960, 960], [880, 1024], [768, 1024], [820, 1180], [412, 960], [320, 920]];
  const screens = [...layouts, ...sizes.map(([w, h]) => [w, h, layouts[1][2]])];
  for (const { pieces, pass } of flight) {
    for (const [i, id] of pieces.entries()) {
      const { o } = receiver(id);
      const { vertices } = sculpt(o.kind);
      for (const layout of screens) {
        const [w, h] = layout;
        for (const dt of [-0.12, -0.06, 0, 0.06]) {
          const t = pass[i] + dt;
          const box = contour(view(t, ...layout), t, o, vertices);
          const at = id + ' at ' + t + ' in ' + w + '×' + h;
          assert.ok(box.left > -1 && box.right < 1 && box.top < 1 && box.bottom > -1, at);
          assert.ok(box.height * h > 0.26 * Math.min(w, h), 'scale of ' + at);
        }
      }
    }
  }
});

test('water stays visible between the knight and rook as they finish their intake', () => {
  const [knight, rook] = ['g1', 'h8'].map(id => receiver(id).o);
  const shells = [knight, rook].map(o => sculpt(o.kind).vertices);
  for (const layout of layouts) {
    const portrait = layout[0] < layout[1];
    for (let i = 0; i <= 16; i++) {
      const t = 4.41 + i / 60;
      const cam = view(t, ...layout);
      const horse = contour(cam, t, knight, shells[0]), tower = contour(cam, t, rook, shells[1]);
      assert.ok(delivered(knight, t) > delivered(rook, t) + .05);
      assert.ok(horse.left > -.94 && tower.right < .94);
      assert.ok(tower.left - horse.right > .18, 'open channel between the two silhouettes');
      assert.ok(horse.height < .60 && tower.height < .34);
      assert.ok(horse.height > (portrait ? .17 : .38));
    }
    const t = flight[0].pass[2], cam = view(t, ...layout);
    const tower = contour(cam, t, rook, shells[1]);
    const horse = contour(cam, t, knight, shells[0]);
    assert.ok(delivered(rook, t) > .93);
    close(delivered(rook, flight[0].exit), 1);
    assert.ok(tower.left > 0 && tower.right < .9 && tower.height > (portrait ? .2 : .5));
    assert.ok(horse.left < -1 && horse.right < 0);
  }
});

test('the bishop and pawn part either side of the queen on the descent', () => {
  const trio = flight[1].pieces.map(id => receiver(id).o);
  const shells = trio.map(o => sculpt(o.kind).vertices);
  for (const layout of layouts) {
    const sight = t => trio.map((o, i) => contour(view(t, ...layout), t, o, shells[i]));
    for (let i = 0; i <= 12; i++) {
      const first = 7.33 + i / 60;
      const [bishop, pawn] = sight(first);
      assert.ok(bishop.left > -1 && bishop.right < 0 && pawn.right < .92);
      assert.ok(pawn.left - bishop.right > .15);
      assert.ok(delivered(trio[0], first) > delivered(trio[1], first) + .24);
      const second = 7.77 + i / 60;
      const [, middle, queen] = sight(second);
      assert.ok(middle.left > 0 && middle.right < .98 && queen.left > -.8);
      assert.ok(middle.left - queen.right > .08);
      assert.ok(delivered(trio[1], second) > delivered(trio[2], second) + .1);
    }
    const [, pawn, queen] = sight(flight[1].pass[2]);
    assert.ok(queen.right < 0 && queen.left > -.94 && pawn.left > .25 && pawn.right > 1);
  }
});

test('the bishop presents its open diagonal as the second bank parts', () => {
  const [x, y, endX, endY, radius] = DETAIL.slit;
  const length = Math.hypot(endY - y, endX - x);
  // A ray through the slit can drift at most the width of the cut
  // while crossing the two cheeks (roughly .3 board units).
  const normal = [(endY - y) / length, (x - endX) / length, 0];
  const id = 'f1', start = 7.33;
  const o = bodies.find(o => !o.tile && o.id === id);
  for (const layout of layouts.slice(0, 2)) {
    for (let i = 0; i <= 16; i++) {
      const t = start + i / 60;
      const camera = view(t, ...layout),
        p = pose(o, t);
      const axis = localPoint(normal, { rot: p.rot, size: 1, pos: [0, 0, 0] });
      const centre = localPoint([(x + endX) / 2, (y + endY) / 2, 0], p);
      const ray = centre.map((v, j) => v - camera.eye[j]);
      const sine = Math.abs(ray.reduce((sum, v, j) => sum + v * axis[j], 0)) / Math.hypot(...ray);
      assert.ok(.3 * sine / Math.sqrt(1 - sine * sine) < 2 * radius, id + ' at ' + t);
      assert.ok(ndc(camera, centre).slice(0, 2).every(v => Math.abs(v) < .93));
    }
  }
});

// Unclaimed residue and undrawn allocations occupy the same bank.
function suspendedMass(bank, t) {
  return inventory(bank, t).unclaimed + bank.folds.reduce((sum, f) => sum + transferred(f, t).free, 0);
}

test('a roll approaches the lens on the last turn and peels into the black knight', () => {
  const bank = receiver('b8').pools.find(b => b.drift);
  const shot = (layout, t) => {
    const cam = view(t, ...layout);
    const p = bankPosition(bank, t), [x, y] = ndc(cam, p);
    assert.ok(Math.abs(x) < .4 && Math.abs(y) < .45, 'curl stays in the crop');
    assert.ok(suspendedMass(bank, t) > .2);
    return { p, depth: cam.fwd.reduce((v, k, i) => v + k * (p[i] - cam.eye[i]), 0) };
  };
  for (const layout of layouts) {
    const first = shot(layout, 9.42), second = shot(layout, 10.32);
    close(suspendedMass(bank, 9.42), bank.initial);
    assert.ok(second.depth > 0 && second.depth < first.depth * .6, 'the camera closes on the roll');
    assert.deepEqual(first.p, shot(layouts[0], 9.42).p, 'same world point across layouts and reverse seeks');
  }
});

test('the upper current to the king stays ahead of the lens between the knights', () => {
  const king = receiver('e1');
  const roll = king.pools.find(b => b.drift && b.pos[1] > 0);
  const first = Math.min(...roll.folds.map(f => sceneAt(f, f.depart)));
  const last = Math.max(...roll.folds.map(f => sceneAt(f, f.arrive + f.sweep)));
  for (const layout of layouts) {
    for (let i = 0; i <= 120; i++) {
      const t = first + (last - first) * i / 120;
      const { eye, fwd } = view(t, ...layout);
      const delta = bankPosition(roll, t).map((p, j) => p - eye[j]);
      assert.ok(fwd.reduce((d, v, j) => d + v * delta[j], 0) > 0);
      assert.ok(Math.hypot(...delta) > 1.25 * roll.radius, 'keep the camera outside the unfurling roll');
    }
  }
});

test('both pigments occupy several depths at the approaches and the landing', () => {
  const flow = currents();
  for (const layout of layouts.slice(0, 2)) {
    // Sample only the atmosphere, before the pieces add their local ink.
    for (const t of [2.6, 3.5, 6, 6.38, 9.5, 9.9, 10.16, 13.6, 14.7, IMPACT - .025]) {
      const cam = view(t, ...layout);
      flow.prepare(t, cam, layout[0], layout[1]);
      const { wash } = flow.buffers();
      const depths = [[], []];
      for (const bank of banks) {
        const center = bankPosition(bank, t, flow.caps);
        if (center[1] < -5 || suspendedMass(bank, t) < .04 * bank.radius ** 2) continue;
        if (ndc(cam, center).some(v => Math.abs(v) > 1)) continue;
        const depth = cam.fwd.reduce((d, v, j) => d + v * (center[j] - cam.eye[j]), 0);
        if (depth > .35 && depth < 16) depths[+bank.black].push(depth);
      }
      for (let i = 0; i < wash.length; i += 16) {
        if (wash[i + 9] < .08) continue;
        const center = wash.slice(i, i + 3);
        if (ndc(cam, center).some(v => Math.abs(v) > 1)) continue;
        const depth = cam.fwd.reduce((d, v, j) => d + v * (center[j] - cam.eye[j]), 0);
        depths[wash[i + 8]].push(depth);
      }
      for (const samples of depths) {
        assert.ok(Math.max(...samples) - Math.min(...samples) > 4, `flat backdrop at ${t}s on ${layout[0]}px`);
      }
    }
  }
});

test('the pressure wave leaves all four rails together and rounds their corners', () => {
  const r = BED.half;
  close(waveArrival(0, 0), 0);
  for (const sign of [-1, 1]) {
    close(waveArrival(sign*r, r), 0);
    for (const d of [.05, .23, .51, .89]) {
      const travelled = BED.speed * d / (1 - BED.spread * d);
      const corner = r + travelled / Math.SQRT2;
      close(waveArrival(sign*(r+travelled), 0), d);
      close(waveArrival(0, sign*(r+travelled)), d);
      close(waveArrival(sign*corner, corner), d);
    }
  }
});

test('the front gathers both pigments into four hills before the live game', () => {
  const flow = currents();
  assert.deepEqual(flow.grains, currents().grains, 'same launch points after remount');
  for (const layout of layouts) {
    const banks = new Set(), inks = new Set();
    for (const dt of [-.01, 0, .24, .4, .58, .77, .94, 1.35]) {
      const t = IMPACT + dt;
      flow.prepare(t, view(t, ...layout), layout[0], layout[1]);
      const { wash } = flow.buffers();
      if (dt >= 1.35) assert.equal(wash.length, 0, 'no loose mist at the handoff');
      for (let i = 0; i < wash.length; i += 16) {
        const pull = wash[i+12];
        if (dt <= 0) close(pull, 0);
        if (pull > .1 && pull < .99) {
          banks.add(wash[i+13]);
          inks.add(wash[i+8]);
        }
      }
    }
    assert.deepEqual(inks, new Set([0, 1]));
    assert.deepEqual(banks, new Set([0, 1, 2, 3]));
  }
});

test('direct seeks and reverse reproduce the world including transparent depth order', () => {
  const flow = currents();
  function sample(t) {
    const cam = view(t, ...layouts[0]);
    flow.prepare(t, cam, 1440, 900);
    const states = bodies.map(o => pose(o, t));
    const centers = banks.map(b => bankPosition(b, t, flow.caps));
    const cargo = receivers.map(b => b.folds.map(f => transferred(f, t)));
    // The inlet buffers are deliberately reused between frames.
    const buffers = structuredClone(flow.buffers());
    assert.ok(buffers.depths.every((d, i, a) => i === 0 || d <= a[i-1]));
    return { cam, centers, cargo, states, ...buffers };
  }
  const times = [1.86, 2.25, 2.54, 2.9, 4.42, 5.88, 6.41, 7.33, 7.88, 8.43, 10.2, 11.6, 13.75,
    IMPACT, IMPACT + .18, IMPACT + .49, IMPACT + .81, DURATION];
  const samples = times.map(sample);
  samples.reverse().forEach((s, i) => assert.deepEqual(sample(times[times.length - 1 - i]), s));
});

test('the last projection agrees with the live board right through the handoff', () => {
  for (const [w, h, rect] of layouts) {
    const [x, y, bw, bh] = rect,
      live = frameCamera(bw / bh);
    const samples = [...framePoints(), ...bodies.map(o => [o.x, TALL[o.kind] || 0, o.z])];
    for (const t of [IMPACT, IMPACT + .53, DURATION - .4, DURATION]) {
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
