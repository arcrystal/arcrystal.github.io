import assert from 'node:assert/strict';
import test from 'node:test';
import { ORDER_SECONDS } from '../../../static/site/lerp.js';
import { DURATION, IMPACT, leads, pose, view } from '../../../static/site/scene/order/passage.js';
import { currents, inlets, localPoint, transitTime } from '../../../static/site/scene/order/currents.js';
import {
  account,
  bankPosition,
  inventory,
  reservoirs,
  supplied,
  transferred,
} from '../../../static/site/scene/order/pigment.js';
import { deposition, rest } from '../../../static/site/scene/order/deposition.js';
import { KNOTS } from '../../../static/site/scene/order/anatomy.js';
import { sampler } from '../../../static/site/scene/order/condensation.js';
import { DENSITY, EXTENT, filaments, VARIANTS } from '../../../static/site/scene/order/filaments.js';
import { bodies, banks, fields, paths, receivers, ledger } from '../order-world.mjs';

const field = deposition();
for (const r of receivers) field.fill(r);
const independent = banks.filter(b => b.independent);
const pieces = receivers.filter(r => !r.o.tile);
const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, a + ' differs from ' + b);
const sum = (arr, f) => arr.reduce((total, item) => total + f(item), 0);
const portion = (r, t) => {
  const { travelling, liquid, solid } = account(r, t, field.locked);
  return { moving: travelling / r.mass, caught: (liquid + solid) / r.mass, solid: solid / r.mass };
};
const shot = (id, seconds) =>
  portion(
    pieces.find(r => r.o.id === id),
    (seconds * DURATION) / ORDER_SECONDS,
  );

test('all 96 receivers gather continuously and seat the last delivery before landing', () => {
  assert.equal(pieces.length, 32);
  let landing = 0;
  for (const r of receivers) {
    let previous = 0;
    for (let frame = 0; frame <= 900; frame++) {
      const t = (DURATION * frame) / 900;
      const g = sum(r.folds, f => transferred(f, t).caught) / r.mass;
      assert.ok(g >= previous - 1e-12 && g <= 1 + 1e-12 && g - previous < 0.025, r.o.id + ' at ' + t);
      if (t <= r.start) close(g, 0);
      if (t >= r.last) close(g, 1);
      previous = g;
    }
    assert.ok(r.last < r.stop && r.stop <= r.o.land);
    close(portion(r, r.o.land).solid, 1);
    if (!r.o.tile && portion(r, r.o.leave).solid < 0.999) landing++;
  }
  assert.ok(landing > 2 && landing < 32);
});

test('close passes overlap and the last two knights are still flowing through the low turn', () => {
  const early = shot('g1', 4.08),
    knight = shot('g1', 4.78),
    rook = shot('h8', 4.78);
  assert.ok(early.caught < 0.5 && early.moving > 0.2 && early.solid === 0);
  assert.ok(knight.caught > 0.6 && knight.solid < 0.05 && rook.caught < 0.5 && rook.solid === 0);
  assert.ok(shot('h8', 5.56).caught > knight.caught && shot('h8', 6.32).solid < 0.5);
  for (const id of ['e2', 'g1', 'h8', 'f1']) close(shot(id, 9.53).solid, 1);
  for (const id of ['d8', 'c7']) {
    const nearly = shot(id, 9.53);
    assert.ok(nearly.solid > 0.95 && nearly.solid < 1);
    close(shot(id, 10.2).solid, 1);
  }
  for (const id of ['c8', 'e1']) {
    const rise = shot(id, 9.53).solid,
      later = shot(id, 10.1).solid;
    assert.ok(rise > 0 && rise < later && later < 1);
  }
  for (const id of ['b8', 'b1']) {
    const across = shot(id, 9.53),
      above = shot(id, 10.1);
    assert.ok(across.caught > 0.4 && across.moving > 0.25 && across.solid < 0.1);
    assert.ok(above.caught > 0.82 && above.solid < 0.1);
  }
});

test('the internal current continues after the supply runs out', () => {
  for (const r of pieces) {
    const last = portion(r, r.last);
    close(last.caught, 1);
    close(last.moving, 0);
    const later = portion(r, r.last + 0.23 * (r.stop - r.last));
    assert.ok(last.solid > 0 && last.solid < 0.99 && later.solid > last.solid && later.solid < 1);
  }
});

test('photographic pigment cannot enter the cap before it has crossed the waterline and travelled down the jet', () => {
  const feeds = banks.filter(b => b.cap >= 0);
  assert.equal(feeds.length, 4);
  for (const bank of feeds) {
    const i = bank.cap,
      birth = leads[i][1],
      inlet = inlets[i];
    assert.equal(bank.black, leads[i][4]);
    let previous = 0;
    for (let frame = 0; frame <= 480; frame++) {
      const t = frame / 120,
        age = t - birth;
      const stock = inventory(bank, t);
      assert.ok(stock.pending >= 0 && stock.jet >= 0 && stock.unclaimed >= 0);
      if (age <= 0) {
        close(stock.pending, bank.initial);
        close(stock.jet + stock.unclaimed + stock.share, 0);
      } else {
        close(inlet.received(t), inlet.released(t - transitTime(age)));
      }
      assert.ok(stock.share >= previous && stock.share <= 1);
      previous = stock.share;
      close(
        sum(bank.folds, f => f.mass * supplied(f, stock.share)),
        stock.share * bank.take,
      );
      close(stock.pending + stock.jet + stock.unclaimed + bank.take * stock.share, bank.initial);
    }
    close(previous, 1);
    for (const f of bank.folds) {
      assert.ok(f.depart > inlet.ready((f.offset + f.mass) / bank.initial));
      close(transferred(f, f.depart).free, f.mass);
    }
  }
});

test('on the dive the four photographed reservoirs originate at the actual jet tips in both directions', () => {
  const flow = currents(),
    shots = [2.2, 2.28, 2.32, 2.38];
  const sample = t => {
    flow.prepare(t, view(t, 1440, 900, [575, 155, 568, 475]), 1440, 900);
    const { jets } = flow.buffers();
    return banks
      .filter(b => b.cap >= 0)
      .map(b => {
        const first = b.cap * 6 * 16;
        const p = bankPosition(b, t, flow.caps);
        assert.equal(jets[first + 8], +b.black);
        p.forEach((v, j) => close(v, jets[first + 12 + j], 1e-6));
        return p;
      });
  };
  const forward = shots.map(sample);
  for (let i = shots.length - 1; i >= 0; i--) assert.deepEqual(sample(shots[i]), forward[i]);
  assert.notDeepEqual(forward[0], forward.at(-1));
});

test('shared supplies conserve each colour through release, departure, circulation and setting', () => {
  assert.ok(banks.filter(b => new Set(b.folds.map(f => f.owner)).size > 1).length >= 20);
  for (const black of [true, false]) {
    const sources = banks.filter(b => b.black === black),
      destinations = receivers.filter(r => r.o.black === black);
    const initial = sum(sources, b => b.initial);
    assert.ok(initial > 0);
    close(initial, (17 / 4) * sum(destinations, r => r.mass));
    for (const b of sources) {
      assert.ok(b.free > 0 && b.take > 0);
      close(b.free + b.take, b.initial);
      close(
        sum(b.folds, f => f.mass),
        b.take,
      );
    }
    const state = t => {
      let pending = 0,
        jet = 0,
        free = 0,
        travelling = 0,
        liquid = 0,
        solid = 0;
      for (const b of sources) {
        const stock = inventory(b, t);
        pending += stock.pending;
        jet += stock.jet;
        free += stock.unclaimed;
        // Check the source debit separately. The receiver may share a
        // bank, but it may never count another destination's cargo.
        const removed = sum(b.folds, f => {
          const p = transferred(f, t);
          return p.travelling + p.caught;
        });
        const left = stock.unclaimed + sum(b.folds, f => transferred(f, t).free);
        close(b.initial - stock.pending - stock.jet - removed, left);
        if (t >= Math.max(...b.folds.map(f => f.depart + f.peel))) close(left, b.free);
      }
      for (const r of destinations) {
        const s = account(r, t, field.locked);
        assert.ok(Object.values(s).every(x => x >= -1e-11 && x <= r.mass + 1e-11));
        free += s.free;
        travelling += s.travelling;
        liquid += s.liquid;
        solid += s.solid;
      }
      close(pending + jet + free + travelling + liquid + solid, initial);
      return { pending, jet, free, travelling, liquid, solid };
    };
    const times = [
      0,
      1.23,
      1.42,
      1.84,
      2.35,
      2.85,
      3.4,
      4.1,
      5,
      5.9,
      7.64,
      8.44,
      9.37,
      10.2,
      11.67,
      12.8,
      13.27,
      14.4,
      15.61,
      DURATION,
    ];
    const forward = times.map(state);
    assert.ok(forward[0].pending > 0 && forward.some(s => s.jet > 0 && s.travelling > 0));
    for (let i = times.length - 1; i >= 0; --i) {
      if (i) assert.ok(forward[i].solid >= forward[i - 1].solid - 1e-9);
      assert.deepEqual(state(times[i]), forward[i]);
    }
    const end = forward.at(-1);
    close(end.solid, (4 / 17) * initial);
    close(end.free, (13 / 17) * initial);
    close(end.jet + end.pending + end.travelling + end.liquid, 0);
  }
});

test('four times the original capture comes from the same inventory, independently for each pigment', () => {
  // Measured from the original 32 pieces and 64 squares, before the
  // fourfold enlargement of the four unclaimed shares.
  for (const [black, original] of [
    [true, 96.20123734778838],
    [false, 58.63965483600951],
  ]) {
    const sources = banks.filter(b => b.black === black);
    close(
      sum(sources, b => b.initial),
      17 * original,
    );
    close(
      sum(sources, b => b.take),
      4 * original,
    );
    close(
      sum(sources, b => b.free),
      13 * original,
    );
    const rolls = independent.filter(b => b.black === black);
    assert.equal(rolls.length, 40);
    assert.ok(sum(rolls, b => b.take) > 1.2 * original);
  }
  const outgoing = banks.flatMap(b => b.folds);
  const assigned = new Set(outgoing);
  assert.equal(assigned.size, outgoing.length);
  for (const r of receivers) {
    for (const f of r.folds) {
      assert.equal(f.bank.black, r.o.black);
      close(Math.hypot(...f.bend), 1);
      assert.ok(f.depart < f.arrive && f.depart + f.peel < f.arrive + f.sweep);
      assert.ok(assigned.delete(f));
    }
    if (!r.o.star && !r.o.guard) continue;
    const crossing = r.folds.filter(f => f.bank.independent);
    assert.ok(sum(crossing, f => f.mass) > 0.35 * r.mass, r.o.id);
    assert.ok(crossing.some(f => f.peel - f.sweep > 0.3));
  }
  assert.equal(assigned.size, 0);
});

test('the visible sources drain before the lens passes each featured piece or square', () => {
  // Scene seconds along the existing flight, including the two overlapping
  // encounters at the queen and the final turn between the knights.
  for (const [id, pull, clear, pass] of [
    ['e5', 3.32, 4.45, 4.75],
    ['e2', 3.92, 4.92, 5.26],
    ['g1', 4.95, 5.85, 6.15],
    ['h8', 5.88, 6.89, 7.23],
    ['f1', 7.45, 8.08, 8.4],
    ['d8', 7.89, 8.79, 9.1],
    ['c7', 8.11, 8.88, 9.19],
    ['c8', 9.31, 10.48, 10.84],
    ['e1', 9.76, 10.94, 11.45],
    ['b8', 10.82, 11.49, 11.7],
    ['b1', 10.91, 11.54, 11.84],
  ]) {
    const r = receivers.find(({ o }) => (o.star || o.guard) && o.id === id);
    assert.ok(portion(r, pull).moving > 0.3, id);
    assert.ok(portion(r, clear).caught > 0.74, id);
    assert.ok(portion(r, pass).caught > 0.87, id);
    assert.ok(sum(r.folds, f => transferred(f, clear).free) < 0.01 * r.mass, id);

    // Count whole sources including their unclaimed skins and any
    // material reserved for later pieces. Inlet jets are still filling
    // on the dive. Their release schedule is checked separately.
    const pools = r.pools.filter(b => b.cap < 0);
    const remaining = b => b.free + sum(b.folds, f => transferred(f, clear).free);
    const residual = sources => sum(sources, remaining) / sum(sources, b => b.initial);
    assert.ok(residual(pools) < 0.35, id);

    // Require several distinct source centres in the frustum for at
    // least three samples before or during the first part of their pull.
    for (const [w, h] of [
      [1440, 900],
      [390, 844],
    ]) {
      const visible = new Set();
      for (const f of r.folds) {
        if (f.bank.cap >= 0 || visible.has(f.bank)) continue;
        let samples = 0;
        for (let j = 0; j <= 10; j++) {
          const t = f.depart + 0.35 * f.peel - j / 10;
          const camera = view(t, w, h, [575, 155, 568, 475]);
          const delta = bankPosition(f.bank, t).map((v, i) => v - camera.eye[i]);
          const dot = axis => axis.reduce((s, x, i) => s + x * delta[i], 0);
          const depth = dot(camera.fwd);
          if (depth < 0.6 || depth > 9) continue;
          const [sx, sy, ox, oy] = camera.window;
          if (Math.abs((dot(camera.right) * sx) / depth + ox) >= 1) continue;
          if (Math.abs((dot(camera.up) * sy) / depth + oy) >= 1) continue;
          if (++samples >= 3) {
            visible.add(f.bank);
            break;
          }
        }
      }
      assert.ok(visible.size >= 3, id + ' at width ' + w);
      assert.ok(residual([...visible]) < 0.35, id + ' at width ' + w);
    }
  }
});

test('the dense centres of the 80 currents stay clear of the forming pieces', () => {
  assert.equal(independent.length, 80);
  assert.equal(new Set(independent.map(b => b.seed)).size, independent.length);
  // Sample the segment from the lens to each carving during its close
  // pass. Outer membranes can frame the figure while the core of each
  // roll (the inner half of its radius) stays out of this corridor.
  const passes = [
    ['e2', 3.85, 5.25],
    ['g1', 4.98, 6.14],
    ['h8', 5.32, 7.17],
    ['f1', 7.4, 8.69],
    ['d8', 7.36, 8.94],
    ['c7', 7.72, 8.98],
    ['c8', 9.23, 10.58],
    ['e1', 9.26, 11.92],
    ['b1', 10.64, 11.56],
    ['b8', 10.64, 11.56],
  ];
  for (const [id, from, to] of passes) {
    const { o, height } = pieces.find(r => r.o.id === id);
    for (let t = from; t <= to; t += 1 / 30) {
      const { eye } = view(t, 1440, 900, [575, 155, 568, 475]);
      const centre = localPoint([0, 0.54 * height, 0], pose(o, t));
      const ray = centre.map((v, i) => v - eye[i]);
      const length = Math.hypot(...ray);
      for (const b of independent) {
        const delta = bankPosition(b, t).map((v, i) => v - eye[i]);
        const along = delta.reduce((dot, v, i) => dot + v * ray[i], 0) / (length * length);
        if (along < 0 || along > 1) continue;
        const distance = Math.hypot(...delta.map((v, i) => v - along * ray[i]));
        assert.ok(distance > b.radius * 0.5, id + ' at ' + t);
      }
    }
  }
});

test('independent currents retrace their paths and settle below the board', () => {
  const sample = t => independent.map(b => bankPosition(b, t));
  const turn = sample(8.2);
  const rise = sample(11.4);
  const settled = sample(IMPACT);
  for (const [i, b] of independent.entries()) {
    assert.ok(b.free > 0 && b.take > 0 && b.folds.length && b.cap < 0);
    assert.notDeepEqual(turn[i], rise[i]);
    assert.ok(settled[i][1] + b.radius < 0);
  }
  assert.deepEqual(sample(8.2), turn);
});

test('the cubic ledger agrees with the moving lip of each labelled surface', () => {
  // Directly sample the same travelling interval as the vertex shader,
  // integrating mass in u independently of the analytic cumulative curve.
  for (const r of receivers)
    for (const f of r.folds) {
      for (const fraction of [0.2, 0.43, 0.71, 0.91]) {
        const t = f.depart + fraction * (f.arrive + f.sweep - f.depart);
        const accumulated = [0, 0, 0],
          n = 256;
        for (let j = 0; j < n; j++) {
          const u = (j + 0.5) / n,
            order = f.flip ? 1 - u : u,
            departure = f.depart + order * f.peel,
            arrival = f.arrive + order * f.sweep,
            travel = (t - departure) / (arrival - departure);
          assert.ok(arrival > departure);
          accumulated[travel <= 0 ? 0 : travel >= 1 ? 2 : 1] += (6 * u * (1 - u)) / n;
        }
        const { free, travelling, caught } = transferred(f, t);
        [free, travelling, caught].forEach((m, i) => close(m / f.mass, accumulated[i], 0.006));
      }
    }
});

test('the isolated pull follows its own share of every bank, including the photographic inlets', () => {
  for (const id of ['b8', 'e2', 'c1']) {
    const { sample, mass, ids } = ledger(id);
    if (id === 'b8') assert.equal(ids.length, 20);
    const previous = sample(0).sources;
    close(sum(previous, v => v) + sample(0).pending, mass);
    for (let j = 0; j <= 92; j++) {
      const t = (DURATION * j) / 92;
      const { pending, jet, free, travelling, liquid, solid, sources } = sample(t);
      const parts = [pending, jet, free, travelling, liquid, solid];
      assert.ok(parts.every(n => n >= -1e-12));
      close(
        sum(parts, v => v),
        mass,
      );
      close(
        sum(sources, v => v),
        free,
      );
      for (const [i, n] of sources.entries()) {
        if (banks[ids[i]].cap < 0) assert.ok(n <= previous[i] + 1e-10);
        previous[i] = n;
      }
    }
    close(sample(DURATION).solid, mass);
  }
});

test('fine translucent pleats redistribute the same mass in every cross section', () => {
  const layers = Array.from(filaments());
  assert.equal(layers.length, VARIANTS);
  const data = layers.at(-1);
  for (let k = 0; k < VARIANTS; k++)
    for (let x = 0; x < EXTENT; x++) {
      let n = 0,
        peak = 0;
      for (let y = 0; y < EXTENT; y++) {
        const value = (data[(k * EXTENT + y) * EXTENT + x] * DENSITY) / 255;
        n += value;
        peak = Math.max(peak, value);
      }
      close(n / EXTENT, 1, 1e-4);
      assert.ok(peak > 2);
    }
});

test('the centre of every delivered fold ultimately lies inside its own carving, including between guide samples', () => {
  for (const kind of Object.keys(paths)) {
    const r = receivers.find(r => r.o.kind === kind);
    const distance = r.o.tile
      ? (x, y, z) => Math.min(0.5 - Math.abs(x), 0.064 - Math.abs(y), 0.5 - Math.abs(z))
      : sampler(fields[kind], r.height);
    for (const f of r.folds) {
      assert.equal(f.guide.points.length, KNOTS * 9);
      assert.equal(f.guide.landing.length, KNOTS * 3);
      for (let j = 0; j <= 2 * (KNOTS - 1); j++) {
        const p = rest(f, j / (2 * (KNOTS - 1)));
        assert.ok(distance(...p) >= 0, kind + ' escaped at ' + p.join(','));
      }
    }
  }
});

test('late material cannot set before arriving even when an adjoining current is already packed', () => {
  for (const r of receivers)
    for (const f of r.folds)
      for (const u of [0.02, 0.25, 0.49, 0.77, 0.98]) {
        const delivered = f.arrive + f.sweep * u;
        const [light, full, start, end] = field.sample(r, rest(f, u));
        assert.ok(light > 0 && light <= full && full <= start && start < end && end <= 1 + 1e-12);
        close(field.locked(r, f, u, delivered), 0);
        let before = 0;
        for (let j = 0; j <= 16; j++) {
          const t = delivered + ((r.stop - delivered) * j) / 16;
          const fraction = field.locked(r, f, u, t);
          assert.ok(fraction >= before && fraction <= 1);
          before = fraction;
        }
        close(before, 1);
      }
});

test('retiming or moving one incoming current changes its landing region and leaves distant deliveries alone', () => {
  // Two sites, three deliveries. Only the second delivery changes.
  const patch = (x, mass, arrive) => {
    const landing = new Float32Array(3 * KNOTS);
    for (let i = 0; i < landing.length; i += 3) landing.set([x, 0.4, 0], i);
    return { guide: { landing }, reverse: false, mass, arrive, sweep: 0.12 };
  };
  const bake = (x, t) => {
    const r = {
      o: { index: 0 },
      height: 1,
      mass: 4,
      start: 0,
      end: 4.5,
      stop: 5,
      folds: [patch(-0.36, 0.5, 1), patch(x, 1.5, t), patch(0.36, 2, 2)],
    };
    const d = deposition();
    d.fill(r);
    return [-0.36, 0.36].map(x => d.sample(r, [x, 0.4, 0]));
  };
  const [left, right] = bake(-0.36, 2.2);
  const [later, same] = bake(-0.36, 3.8);
  assert.deepEqual(same, right);
  close(left[0], later[0]);
  assert.ok(later[2] > left[2] + 0.25 && later[3] > left[3]);
  const [without, withMore] = bake(0.36, 3.8);
  assert.ok(without[2] < left[2] && withMore[2] > right[2]);
});

test('the neck, muzzle and crest of the same knight can be liquid, setting and set at once', () => {
  const r = pieces.find(r => r.o.id === 'b8');
  const p = [
    [0.045, 0.43, 0.03],
    [0.35, 0.61, 0],
    [-0.25, 0.49, -0.024],
  ];
  const distance = sampler(fields.N, r.height);
  assert.ok(
    p.every(q => distance(...q) > 0),
    'sample inside the actual carving',
  );
  const at = t =>
    p.map(point => {
      const [, , start, stop] = field.sample(r, point);
      const g = (t - r.start) / (r.stop - r.start);
      return Math.min(1, Math.max(0, (g - start) / (stop - start)));
    });
  const forward = Array.from({ length: 501 }, (_, i) => at(r.start + ((r.stop - r.start) * i) / 500));
  assert.deepEqual(forward[0], [0, 0, 0]);
  assert.deepEqual(forward.at(-1), [1, 1, 1]);
  const [throat, muzzle, mane] = at(12.88);
  assert.ok(throat === 1 && muzzle > 0 && muzzle < 1 && mane === 0);
  // Check the material itself as well as the interpolated field.
  const observed = new Set();
  for (const f of r.folds)
    for (let i = 0; i < 32; i++) {
      const u = (i + 0.5) / 32;
      if (f.arrive + u * f.sweep > 12.88) continue;
      const q = field.locked(r, f, u, 12.88);
      observed.add(q === 0 ? 'liquid' : q < 1 ? 'setting' : 'solid');
    }
  assert.equal(observed.size, 3);
  for (let j = 500; j >= 0; j--) {
    assert.deepEqual(forward[j], at(r.start + ((r.stop - r.start) * j) / 500));
    if (j) assert.ok(forward[j].every((x, k) => x >= forward[j - 1][k]));
  }
});

test('the shader inputs and local deposition atlas survive a rebuild and reversed evaluation order', () => {
  const again = reservoirs(bodies, paths);
  const d = deposition();
  for (const r of again.receivers.slice().reverse()) {
    d.fill(r);
    const packet = b =>
      b.folds.map(f => [
        f.bank.id,
        f.bank.seed,
        f.guide.length,
        f.phase,
        f.turn,
        f.depart,
        f.peel,
        f.flip,
        ...f.bend,
        f.arrive,
        f.sweep,
        f.mass,
        f.reverse,
        ...rest(f, 0.14),
        ...rest(f, 0.78),
      ]);
    assert.deepEqual(packet(r), packet(receivers[r.o.index]));
  }
  assert.deepEqual(d.atlas, field.atlas);
});
