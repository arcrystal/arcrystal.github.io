import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { frameCamera, framePoints, project, startSlots, TALL, TYPES } from '../../../static/site/scene/staunton.js';
import { BED, CROSSING, DURATION, IMPACT, leads, pose, tide, track, view, waveArrival } from '../../../static/site/scene/order/passage.js';
import { currents, INLET_SAMPLES, transitTime } from '../../../static/site/scene/order/currents.js';
import { entryRadius, waterline } from '../../../static/site/scene/order/prints.js';
import { sculpt } from '../../../static/site/scene/order/sculpt.js';
import { ORDER_SECONDS } from '../../../static/site/lerp.js';
import { playbackDistance } from '../../../static/site/player.js';
import { bodies, banks, receivers } from '../order-world.mjs';
import { bankPosition, inventory, suspended, transferred } from '../../../static/site/scene/order/pigment.js';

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
  close(ORDER_SECONDS, 15);
  close(playbackDistance(1000 / 60, 900) * 60 * ORDER_SECONDS, 8100);
  const rate = DURATION / ORDER_SECONDS;
  close(rate, 1.16);
  close(CROSSING / rate, 1.83, .005);
  close(IMPACT / rate, 13.47, .005);
  assert.ok(waterline(1.22) > waterline(1.42));
  close(waterline(CROSSING), 0);
  for (let t = 0; t <= CROSSING; t += 0.02) {
    const [, , , yaw, pitch, bank] = track(t);
    close(yaw, 0, 0.01);
    close(pitch, 0, 0.011);
    close(bank, 0, 0.01);
  }
  assert.ok(track(3 * rate)[2] - leads[0][3] < 1);
  // Measure the actual distance covered per playback frame. The source
  // animation advances by slightly more than 1/60 s at this speed.
  for (const layout of layouts) {
    let prev = view(0, ...layout).eye;
    for (let t = rate / 60; t < IMPACT; t += rate / 60) {
      const eye = view(t, ...layout).eye;
      const speed = Math.hypot(...eye.map((v, i) => v - prev[i])) * 60;
      assert.ok(speed < 6.1 && (t > IMPACT - .4 || speed > .68), `camera speed ${speed} at ${t / rate}s`);
      prev = eye;
    }
  }
});

test('the eye turns right, clears the rook, descends diagonally left and cranes around the king', () => {
  const rook = bodies.find(o => o.kind === 'R' && o.id === 'h8');
  for (const layout of layouts) {
    const camera = t => view(t, ...layout);
    const at = t => camera(t).eye;
    const right = at(5.4), crest = at(7.33), low = at(10.2);
    assert.ok(right[0] - at(3.1)[0] > 2.5 && camera(4.92).fwd[0] > .7);
    assert.ok(crest[1] - right[1] > 3 && camera(5.6).fwd[1] > .35);
    const { pos, size } = pose(rook, 7.33);
    assert.ok(crest[1] > pos[1] + TALL.R * size && Math.abs(crest[0] - pos[0]) < .7);
    assert.ok(low[0] < crest[0] - 5 && low[1] < crest[1] - 3.4 && low[2] < crest[2] - 3);
    const [x, y] = camera(8.43).fwd;
    assert.ok(x < -.65 && y < -.4);
    assert.ok(at(11.9)[1] > low[1] + 4 && camera(11.6).fwd[0] > .5);

    // Check acceleration as well as speed. A sharp corner can have
    // constant speed yet still be uncomfortable during fast scrolling.
    const dt = 1 / 60;
    const delta = (a, b) => a.map((v, i) => (v - b[i]) / dt);
    let prev = camera(2), velocity;
    for (let t = 2 + dt; t < 12.8; t += dt) {
      const next = camera(t), v = delta(next.eye, prev.eye);
      if (velocity) assert.ok(Math.hypot(...delta(v, velocity)) < 8, `abrupt turn at ${t}`);
      assert.ok(Math.hypot(...delta(next.fwd, prev.fwd)) < 1.25, `gaze jumped at ${t}`);
      prev = next;
      velocity = v;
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
    for (const [x, arrival, , z, dark] of leads.slice(2)) {
      function front(age) {
        const t = arrival + age, cam = view(t, ...layout);
        flow.prepare(t, cam, layout[0], layout[1]);
        const { jets } = flow.buffers();
        for (let j = 0; j < jets.length; j += 16) {
          if (jets[j + 2] !== z || jets[j + 15] !== 0) continue;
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

test('the diver leaves all four jets behind before they are removed', () => {
  const flow = currents();
  for (const layout of layouts) {
    let previous;
    for (let t = 2.65; t < 7; t += 1 / 60) {
      const cam = view(t, ...layout);
      flow.prepare(t, cam, layout[0], layout[1]);
      const { jets } = flow.buffers();
      if (!previous) assert.equal(jets.length, 4 * 6 * 16);
      assert.ok(jets.every(x => Math.abs(x) < 40), 'no unbounded ray near the bend');
      if (!jets.length && previous?.length) {
        for (let i = 0; i < previous.length; i += 16) {
          for (const start of [i, i + 12]) {
            const depth = cam.fwd.reduce((d, v, j) => d + v * (previous[start + j] - cam.eye[j]), 0);
            assert.ok(depth < -1, 'current released in front of camera');
          }
        }
      }
      previous = jets.slice();
    }
    assert.equal(previous.length, 0);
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
    assert.ok(o.span > 2.8);
    const { folds, start, end, mass } = receivers[o.index];
    const t = start + .62 * (end - start);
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

test('the featured square and all six types of pieces form in frame on both layouts', () => {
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

test('the featured pieces draw from multiple elevations and depths and leave moving banks behind', () => {
  const featured = receivers.filter(({ o }) => o.star || o.guard);
  assert.equal(featured.length, 11);
  for (const { o, start, end, stop, mass, folds, pools } of featured) {
    assert.ok(pools.length >= 4);
    const centers = pools.map(b => bankPosition(b, start));
    assert.ok(centers.some(p => p[1] < o.y0) && centers.some(p => p[1] > o.y0));
    const z = centers.map(p => p[2]);
    assert.ok(Math.max(...z) - Math.min(...z) > 2.2);
    const loose = t => folds.reduce((sum, f) => sum + transferred(f, t).free, 0);
    const early = start + .41 * (end - start), late = start + .8 * (end - start);
    assert.ok(loose(early) > .28 * mass && loose(late) < .18 * mass, o.id);
    const active = folds.filter(f => transferred(f, early).travelling > 0);
    assert.ok(new Set(active.map(f => f.bank)).size >= 3);
    for (const bank of pools) {
      const drawn = folds.filter(f => f.bank === bank);
      assert.ok(drawn.length > 0 && drawn.every(f => f.arrive + f.sweep < stop));
      const at = bankPosition(bank, stop), after = bankPosition(bank, stop + .4);
      assert.ok(Math.hypot(...at.map((x, j) => x - after[j])) > .01, 'residual ink still turns');
      close(inventory(bank, stop).unclaimed, bank.free);
    }
  }
});

test('each piece and square receives an exclusive, finite share of its own pigment', () => {
  const allocated = new Set();
  for (const { o, mass, start, end, stop, folds } of receivers) {
    const t = start + .78 * (end - start);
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
        const { free } = transferred(f, f.depart + i / 40 * f.peel);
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
  const ratio = DURATION/ORDER_SECONDS;
  let prev = 1;
  for (let i=0; i<=960; i++) {
    const amount = suspended(i*DURATION/960);
    assert.ok(amount>=0 && amount<=prev);
    prev = amount;
  }
  assert.ok(suspended(8*ratio)>.5);
  assert.ok(suspended(12*ratio)<.1);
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

test('the dolly passes between two real tiles and cranes between the opposing knights', () => {
  const tiles = ['e1', 'f1'].map(id => bodies.find(o => o.tile && o.id === id));
  const knights = ['b8', 'b1'].map(id => bodies.find(o => o.kind === 'N' && o.id === id));
  const shell = sculpt('N').vertices;
  for (const layout of layouts) {
    const cam = view(6.7, ...layout);
    for (const [i, tile] of tiles.entries()) {
      const { pos, g } = pose(tile, 6.7);
      const side = ndc(cam, pos)[0] * (i ? 1 : -1);
      assert.ok(g > .97 && side > .5 && side < 1.3, tile.id);
      assert.ok(cam.eye[2] > pos[2] && view(8.9, ...layout).eye[2] < pose(tile, 8.9).pos[2]);
    }
    // Both inner contours remain in view and leave a clear channel. The
    // lens starts below the muzzles and rises above them as the gap narrows.
    for (const t of [10.95, 11.35, 11.54, 11.7]) {
      const camera = view(t, ...layout);
      const [left, right] = knights.map(o => contour(camera, t, o, shell));
      assert.ok(left.right < -.05 && left.right > -.7);
      assert.ok(right.left > .05 && right.left < .7);
      if (t === 11.7) assert.ok(left.height > 2 && right.height > .8);
      if (t === 10.95 || t === 11.7) for (const o of knights) {
        const { pos, size, g } = pose(o, t);
        close(g, 1);
        assert.equal(camera.eye[1] > pos[1] + size * .66, t === 11.7);
      }
    }
  }
});

test('the returning queen clears the opposing knight until the camera rises past its shoulder', () => {
  const queen = bodies.find(o => o.id === 'd8' && !o.tile);
  const { vertices } = sculpt('Q');
  for (const layout of layouts) {
    for (let t=11.13; t<=11.6; t+=DURATION/900) {
      const box = contour(view(t,...layout), t, queen, vertices);
      // On short, wide displays the lens can see further past the
      // knight. The returning crown may enter at the extreme right.
      assert.ok(box.left > (layout[0] > 2*layout[1] ? .76 : 1), 'queen at '+t);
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

test('the knight clears the frame before the rook seals, with water between their outlines', () => {
  const knight = bodies.find(o => o.star && o.kind === 'N');
  const rook = bodies.find(o => o.star && o.kind === 'R');
  const shells = [knight, rook].map(o => sculpt(o.kind).vertices);
  // Measure the entire target contour, including the muzzle and the back
  // edge of the battlements. The projected centres alone can hide overlap.
  for (const layout of layouts) {
    const portrait = layout[0] < layout[1];
    for (const t of [5.3,5.55,5.75]) {
      const cam = view(t,...layout);
      const horse = contour(cam,t,knight,shells[0]), tower = contour(cam,t,rook,shells[1]);
      assert.ok(horse.g > .78 && tower.g < .64, 'the horse takes shape first');
      assert.ok(horse.left > -.94 && tower.right < .94);
      assert.ok(tower.left - horse.right > .14, 'leave an open channel between the two pieces');
      assert.ok(horse.height < .46 && tower.height < .32, 'no oversized foreground pair');
      assert.ok(horse.height > (portrait ? .1 : .24));
    }
    const cam = view(6.45,...layout);
    const tower = contour(cam,6.45,rook,shells[1]);
    assert.ok(tower.g > .8 && tower.g < .9 && tower.left > -1 && tower.right < 1);
    assert.ok(tower.height > (portrait ? .14 : .36) && tower.height < .49);
    assert.ok(contour(cam,6.45,knight,shells[0]).right < -1);
  }
});

test('the descent picks out the bishop, queen, pawn and finally the king in turn', () => {
  const pieces = Object.fromEntries(bodies.filter(o => !o.tile).map(o => [o.id, o]));
  const pairs = [[7.88, 'f1', 'd8'], [8.63, 'c7', 'd8'], [9.82, 'c8', 'e1']];
  for (const layout of layouts.slice(0, 2)) {
    function sight(id, t) {
      const o = pieces[id], { pos, size, g } = pose(o, t);
      const cam = view(t, ...layout);
      const [x, y, z] = pos;
      const [u, top] = ndc(cam, [x, y + size * TALL[o.kind], z]);
      const [, foot] = ndc(cam, pos);
      assert.ok(o.star && g > .69 && Math.abs(u) < .85 && top < 1 && foot > -1, `${id} framed at ${t}`);
      return { u, height: (top - foot) / 2, g };
    }
    for (const [t, a, b] of pairs) {
      const left = sight(a, t), right = sight(b, t);
      assert.ok(right.u - left.u > .43 && Math.min(left.height, right.height) > (a === 'c7' ? .1 : .13));
      assert.ok(Math.max(left.g,right.g) > .82 && Math.min(left.g,right.g) < .81,
        'one piece is settling while the next is still gathering');
    }
    for (const [id, t] of [['e2', 4.83], ['f1', 7.86], ['e1', 10.3]]) {
      assert.ok(sight(id, t).height > (layout[0] > layout[1] ? .4 : .17), id);
    }
  }
});

// Unclaimed residue and undrawn allocations occupy the same bank.
function suspendedMass(bank, t) {
  return inventory(bank, t).unclaimed + bank.folds.reduce((sum, f) => sum + transferred(f, t).free, 0);
}

test('the bank and descent pass one world-space curl from different depths', () => {
  // A single source under the king is visible through the preceding
  // turn, before the lens is pointed at the king itself.
  const king = receivers.find(r => r.o.kind === 'K' && !r.o.black);
  const bank = king.pools.find(b => b.pos[1] < 0 && b.pos[2] > 0);
  const shot = ([w,h,r], seconds) => {
    const t = seconds * DURATION / ORDER_SECONDS, cam = view(t,w,h,r);
    const p = bankPosition(bank, t), [x,y] = ndc(cam,p);
    assert.ok(Math.abs(x)<.66 && Math.abs(y)<.62, 'curl stays in the crop');
    assert.ok(suspendedMass(bank, t) > .2);
    return {p, depth:cam.fwd.reduce((v,k,i)=>v+k*(p[i]-cam.eye[i]),0)};
  };
  for(const layout of layouts.slice(0,2)) {
    const first = shot(layout,6.60), second = shot(layout,7.82);
    assert.ok(second.depth > 0 && second.depth < first.depth*.6, 'the camera closes on the roll');
    assert.deepEqual(first.p, shot(layouts[0],6.60).p, 'same world point across layouts and reverse seeks');
  }
});

test('both pigments remain at multiple depths behind the flight and landing', () => {
  const flow = currents();
  for (const layout of layouts.slice(0, 2)) {
    // Sample only the atmosphere, before the pieces add their local ink.
    for (const t of [2.6, 3.5, 6, 8.5, 9.5, 11.5, 13.6, 14.7, IMPACT - .025]) {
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
