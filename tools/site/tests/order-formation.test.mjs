import assert from 'node:assert/strict';
import test from 'node:test';
import { inkSeconds, orderEase, ORDER_SECONDS, orderRaw, orderTime, transitP } from '../../../static/site/lerp.js';
import { DURATION, IMPACT, leads, pose, view } from '../../../static/site/scene/order/passage.js';
import { currents, inlets, INLET_SAMPLES, localPoint, transitTime } from '../../../static/site/scene/order/currents.js';
import {
  account,
  flowAt,
  sceneAt,
  bankPosition,
  inventory,
  inletStudy,
  reservoirs,
  supplied,
  transferred,
} from '../../../static/site/scene/order/pigment.js';
import { deposition, rest } from '../../../static/site/scene/order/deposition.js';
import { KNOTS } from '../../../static/site/scene/order/anatomy.js';
import { sampler } from '../../../static/site/scene/order/condensation.js';
import { DENSITY, EXTENT, filaments, VARIANTS } from '../../../static/site/scene/order/filaments.js';
import {
  bodies,
  banks,
  fields,
  flight,
  paths,
  receivers,
  ledger,
  closestApproach,
  collectionTime,
  receiver,
} from '../order-world.mjs';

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
const elapsed = t => ORDER_SECONDS * orderRaw(transitP(t / DURATION));
const shot = (id, seconds) =>
  portion(
    pieces.find(r => r.o.id === id),
    DURATION * orderEase(seconds / ORDER_SECONDS),
  );

test('all 96 receivers gather continuously and seat the last delivery before landing', () => {
  assert.equal(pieces.length, 32);
  let landing = 0;
  for (const r of receivers) {
    let previous = 0;
    for (let frame = 0; frame <= 60 * ORDER_SECONDS; frame++) {
      const t = DURATION * orderEase(frame / (60 * ORDER_SECONDS));
      const g = sum(r.folds, f => transferred(f, t).caught) / r.mass;
      assert.ok(g >= previous - 1e-12 && g <= 1 + 1e-12 && g - previous < 0.025, r.o.id + ' at ' + t);
      if (flowAt(r, t) <= r.start) close(g, 0);
      if (flowAt(r, t) >= r.last) close(g, 1);
      previous = g;
    }
    assert.ok(r.last < r.stop && sceneAt(r, r.stop) <= r.o.land + 1e-9);
    close(portion(r, r.o.land).solid, 1);
    if (!r.o.tile && portion(r, r.o.leave).solid < 0.999) landing++;
  }
  assert.ok(landing > 2 && landing < 32);
});

test('each label peels and reaches its inlet at 0.7 of its native rate in player time', () => {
  for (const r of receivers) {
    const first = Math.min(...r.folds.map(f => f.depart));
    const origin = elapsed(sceneAt(r, first));
    const check = local => {
      const seconds = origin + (inkSeconds(local) - inkSeconds(first)) / .7;
      close(flowAt(r, orderTime(seconds)), local);
      close(elapsed(sceneAt(r, local)), seconds);
    };
    for (const f of r.folds) {
      assert.equal(f.clock, r.clock);
      for (const u of [0, .25, .5, .75, 1]) {
        const start = f.depart + u * f.peel, end = f.arrive + u * f.sweep;
        check(start);
        check((start + end) / 2);
        check(end);
      }
    }
  }
});

test('featured intakes take 1/0.7 of their previous playback durations', () => {
  // Measured from first withdrawal to last arrival on the 20 s player.
  // Independent of the current pace table and the intake clock helpers.
  const original = {
    e2: 3.35355, g1: 2.72159, h8: 1.83529,
    f1: 2.03483, c7: 2.07466, d8: 1.87890,
    b8: 2.65269, b1: 2.97725, e1: 2.49675,
  };
  for (const [id, seconds] of Object.entries(original)) {
    const r = receiver(id);
    const first = Math.min(...r.folds.map(f => f.depart));
    const span = elapsed(sceneAt(r, r.last)) - elapsed(sceneAt(r, first));
    assert.ok(Math.abs(.7 * span - seconds) < .00001, id);
  }
});

test('nine withdrawals follow one cadence including the turns', () => {
  const route = flight.flatMap(leg => leg.pieces.map(receiver));
  // Test both the leading label and a measurable draw. Advancing a
  // stray filament must not hide a cluster in the rest of the supply.
  const onset = (r, share) => {
    let lo = sceneAt(r, r.start), hi = sceneAt(r, r.last);
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      const drawn = sum(r.folds, f => {
        const { travelling, caught } = transferred(f, mid);
        return travelling + caught;
      });
      if (drawn > share * r.mass) hi = mid;
      else lo = mid;
    }
    return elapsed(hi);
  };
  for (const share of [0, .01, .1]) {
    const starts = route.map(r => onset(r, share));
    const gaps = starts.slice(1).map((s, i) => s - starts[i]);
    const between = gaps.filter((_, i) => i % 3 === 2);
    const within = gaps.filter((_, i) => i % 3 !== 2);
    assert.ok(Math.min(...within) > 2.1 && Math.max(...within) < 2.7);
    assert.ok(Math.max(...within) < Math.min(...between));
    assert.ok(Math.max(...between) < 3.85 && Math.abs(between[1] - between[0]) < .25);
    assert.ok(Math.max(...within) - Math.min(...within) < .52);
  }
});

test('each bend has three staggered arrivals and the last intake closes in view', () => {
  for (const { pieces: trio, pass, exit } of flight) {
    const [front, middle, back] = trio.map(receiver);
    const [a, b, c] = pass;
    const early = portion(front, a);
    assert.ok(early.caught > 0.35 && early.caught < 0.45 && early.moving > 0.45 && early.solid === 0);
    assert.ok(portion(middle, a).caught < 0.3 && portion(back, a).caught < 0.16);
    const later = portion(middle, b);
    assert.ok(later.caught > 0.70 && later.caught < 0.85 && later.moving > 0.15 && later.solid === 0);
    assert.ok(portion(front, b).caught > 0.85 && portion(back, b).caught < later.caught);
    const half = r => elapsed(collectionTime(r, 0.5));
    assert.ok(half(middle) - half(front) > 0.18 && half(back) - half(middle) > 0.12);
    assert.ok(elapsed(b) - elapsed(a) > 0.55 && elapsed(c) - elapsed(b) > 0.65);
    // At full framing the rear silhouette already holds nearly all its
    // mass. Its last strands have to arrive before the turn clears it.
    assert.ok(portion(back, c).caught > .93);
    for (const r of [front, middle, back]) {
      close(portion(r, exit).caught, 1);
      close(portion(r, exit).moving, 0);
    }
    // The rear piece is full but can still be circulating internally.
    assert.ok(portion(back, exit).solid < 0.05);
  }
});

test('a turn separates the last arrival from the first withdrawal in the next bend', () => {
  const local = banks.filter(b => b.leg);
  assert.deepEqual(flight.map(({ leg }) => local.filter(b => b.leg === leg).length), [45, 32, 51]);
  let previous = 0;
  for (const { leg, pieces: trio, approach, pass, exit } of flight) {
    const group = banks.filter(b => b.leg === leg);
    const owners = [...trio, ...(leg === 1 ? ['#e5'] : [])].map(receiver);
    const folds = group.flatMap(b => b.folds);
    const initial = sum(group, b => b.initial);
    close(initial, sum(owners, r => r.mass));
    for (const b of group) {
      assert.equal(b.free, 0);
      assert.ok(b.folds.every(f => bodies[f.owner].leg === leg));
    }
    for (const r of owners) assert.ok(r.pools.every(b => b.leg === leg));
    const first = Math.min(...folds.map(f => sceneAt(f, f.depart)));
    const last = Math.max(...folds.map(f => sceneAt(f, f.arrive + f.sweep)));
    const remaining = t => sum(folds, f => transferred(f, t).free);
    if (leg > 1) {
      // The loose lips around the previous corner carry both colours.
      // They obey the same withdrawal clock as the rest of this group.
      const lips = group.filter(b => b.reach);
      assert.deepEqual(new Set(lips.map(b => b.black)), new Set([true, false]));
      assert.ok(lips.every(b => b.independent && b.reach > b.radius && b.take > 0));
      const gap = elapsed(first) - elapsed(previous);
      assert.ok(first > approach && gap > .5 && gap < 1);
      for (const t of [0, previous, approach, first]) close(remaining(t), initial);
    }
    const [a, b] = pass;
    assert.ok(last > b && last <= exit);
    assert.ok(remaining(b) < remaining(a));
    for (const t of [exit, IMPACT, DURATION]) {
      close(remaining(t), 0);
      close(sum(folds, f => transferred(f, t).caught), initial);
      close(sum(folds, f => transferred(f, t).travelling), 0);
    }
    // A backward seek after the crane restores undisturbed ink.
    if (leg > 1) close(remaining(approach), initial);
    previous = last;
  }
});

test('the two knights and king finish their internal circulation on the crane', () => {
  for (const id of ['e2', 'g1', 'h8', 'f1', 'd8', 'c7']) close(shot(id, 21).solid, 1);
  for (const id of ['b8', 'b1', 'e1']) {
    const above = portion(receiver(id), flight[2].exit);
    assert.ok(above.caught > 0.99 && above.solid < 0.1);
    assert.ok(shot(id, ORDER_SECONDS - 5.1).solid > 0.5);
    close(shot(id, ORDER_SECONDS - 4.4).solid, 1);
  }
  assert.ok(shot('c8', 26).solid > 0 && shot('c8', 28).solid < 1);
});

test('the internal current continues after the supply runs out', () => {
  for (const r of pieces) {
    const last = portion(r, sceneAt(r, r.last));
    close(last.caught, 1);
    close(last.moving, 0);
    if (r.o.leg && r.o.kind === 'P') assert.ok(last.solid < .05, 'keep the pawn crown fluid through collection');
    const later = portion(r, sceneAt(r, r.last + 0.23 * (r.stop - r.last)));
    assert.ok(last.solid > 0 && last.solid < 0.99 && later.solid > last.solid && later.solid < 1);
  }
});

test('seeking through the last arrival and setting never freezes or skips an intake', () => {
  for (const r of receivers) {
    let previous = sceneAt(r, r.last);
    for (let i = 1; i <= 32; i++) {
      const local = r.last + (r.stop - r.last) * i / 32;
      const t = sceneAt(r, local);
      assert.ok(t > previous && t <= r.o.land + 1e-9);
      close(flowAt(r, t), local);
      previous = t;
    }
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
      assert.ok(sceneAt(f, f.depart) > inlet.ready((f.offset + f.mass) / bank.initial));
      close(transferred(f, sceneAt(f, f.depart)).free, f.mass);
    }
  }
});

test('the four GPU flux histories integrate to the inventory in flight, including individual pulses', () => {
  const pool = currents();
  const width = 1440,
    height = 900;
  const selected = new Float64Array(4 * INLET_SAMPLES);
  const feeds = banks.filter(b => b.cap >= 0);
  const groups = feeds.map(b => [...new Set(b.folds.map(f => f.owner))]);
  assert.equal(feeds.length, 4);
  assert.equal(new Set(feeds.map(b => b.cap)).size, 4);
  assert.ok(groups.every(ids => ids.length === 1));
  assert.ok(feeds.some(b => new Set(b.folds.map(f => f.pulse)).size > 1));
  for (let frame = 0; frame <= 490; frame++) {
    const t = frame / 120;
    pool.prepare(t, view(t, width, height, [575, 155, 568, 475]), width, height);
    const { flux } = pool.buffers();
    for (const [k, bank] of feeds.entries()) {
      const i = bank.cap;
      const age = t - leads[i][1];
      const seconds = age <= 0 ? 0 : transitTime(age);
      function mass(values) {
        let n = 0;
        for (let j = 0; j < INLET_SAMPLES; j++) {
          const rate = values[4 * j + i];
          assert.ok(Number.isFinite(rate) && rate >= 0);
          n += rate * (j > 0 && j < INLET_SAMPLES - 1 ? 1 : 0.5);
        }
        return (n * bank.initial * seconds) / (INLET_SAMPLES - 1);
      }
      const aloft = inventory(bank, t).jet;
      close(mass(flux), aloft, 1e-7);
      inletStudy(bank, t, selected, { ambient: true, reserveOnly: true });
      let claimed = mass(selected);
      close(claimed, 0);
      for (const index of groups[k]) {
        inletStudy(bank, t, selected, { index });
        const share = mass(selected);
        const labels = bank.folds.filter(f => f.owner === index);
        const released = (inlets[i].released(t) * bank.initial) / bank.take;
        const { share: received } = inventory(bank, t);
        close(
          share,
          sum(labels, f => f.mass * (supplied(f, released) - supplied(f, received))),
        );
        let pulses = 0;
        for (const pulse of new Set(labels.map(f => f.pulse))) {
          inletStudy(bank, t, selected, { index, pulse });
          pulses += mass(selected);
        }
        close(pulses, share);
        claimed += share;
      }
      close(claimed, aloft);
    }
  }
});

test('on the dive the four photographed reservoirs originate at the actual jet tips in both directions', () => {
  const flow = currents(),
    shots = [2.2, 2.28, 2.32, 2.38, 2.75, 3, 3.25, 3.40, ...inlets.map(i => i.drained)].sort((a, b) => a - b);
  const sample = t => {
    flow.prepare(t, view(t, 1440, 900, [575, 155, 568, 475]), 1440, 900);
    const { jets } = flow.buffers();
    return banks
      .filter(b => b.cap >= 0 && t <= inlets[b.cap].drained)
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
      assert.ok(b.take > 0 && (b.leg ? b.free === 0 : b.free > 0));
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
        if (t >= Math.max(...b.folds.map(f => sceneAt(f, f.depart + f.peel)))) close(left, b.free);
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

test('the 17-share stock, its withdrawals and its remainder all quadruple for each pigment', () => {
  // Use the original board as a fixed unit. The preceding inventory
  // held 17 such units, of which 4 were captured and 13 stayed free.
  for (const [black, original] of [
    [true, 96.20123734778838],
    [false, 58.63965483600951],
  ]) {
    const sources = banks.filter(b => b.black === black);
    close(
      sum(sources, b => b.initial),
      68 * original,
    );
    close(
      sum(sources, b => b.take),
      16 * original,
    );
    close(
      sum(sources, b => b.free),
      52 * original,
    );
    const rolls = independent.filter(b => b.black === black);
    assert.equal(rolls.length, 40);
    assert.ok(sum(rolls, b => b.take) > 4.8 * original);
  }
  // Check the two main inlets too. A change confined to the remote
  // reserves can satisfy a global stock check without filling a plume.
  close(banks.find(b => b.cap === 0).initial, 4 * 1.3522564537510304);
  close(banks.find(b => b.cap === 1).initial, 4 * 1.6983878563019148);
  close(banks.find(b => b.cap === 2).initial, 4 * 0.3548577265102033);
  close(banks.find(b => b.cap === 3).initial, 4 * 0.5552950702476653);
  const outgoing = banks.flatMap(b => b.folds);
  const assigned = new Set(outgoing);
  assert.equal(assigned.size, outgoing.length);
  for (const r of receivers) {
    for (const f of r.folds) {
      assert.equal(f.bank.black, r.o.black);
      // On the named approaches this is a shared inlet position, in
      // the piece frame. A free curl needs a unit direction instead.
      if (f.inlet < 0) {
        const [x, y, z] = f.bend;
        assert.ok(sampler(fields[r.o.kind], r.height)(x, y, z) < 0);
        assert.ok(Math.hypot(x, y - 0.5 * r.height, z) < 1);
      } else close(Math.hypot(...f.bend), 1);
      assert.ok(f.depart < f.arrive && f.depart + f.peel < f.arrive + f.sweep);
      assert.ok(assigned.delete(f));
    }
    if (!r.o.star && !r.o.guard) continue;
    const crossing = r.folds.filter(f => f.bank.independent);
    assert.ok(sum(crossing, f => f.mass) > 0.35 * r.mass, r.o.id);
    assert.ok(crossing.some(f => elapsed(sceneAt(f, f.depart + f.peel)) - elapsed(sceneAt(f, f.depart + f.sweep)) > 0.3));
  }
  assert.equal(assigned.size, 0);
});

test('the visible sources drain before the lens passes each featured piece or square', () => {
  for (const r of receivers.filter(({ o }) => o.leg)) {
    const id = r.o.id;
    assert.ok(portion(r, collectionTime(r, 0.35)).moving > 0.4, id);

    // Sample the centre and the inner 60% of each curling bank. A
    // plume at the edge of a portrait can show its shoulder for a
    // long time without ever presenting its centre. order_optics
    // measures the actual visible pixels, including all four inlets.
    for (const [w, h, box] of [
      [1440, 900, [707, 432, 560, 467]],
      [390, 844, [20, 686, 350, 292]],
    ]) {
      const { t: pass } = closestApproach(r, { w, h, box });
      // Sample a quarter of a player second before the closest view.
      const clear = orderTime(elapsed(pass) - .25);
      assert.ok(portion(r, clear).caught > 0.8, id);
      assert.ok(portion(r, pass).caught > 0.89, id);
      assert.ok(sum(r.folds, f => transferred(f, clear).free) < 0.01 * r.mass, id);
      // Count whole sources including the skin, pigment reserved
      // for other pieces and any remaining photographic supply.
      const remaining = b =>
        b.initial -
        sum(b.folds, f => {
          const { travelling, caught } = transferred(f, clear);
          return travelling + caught;
        });
      const residual = sources => sum(sources, remaining) / sum(sources, b => b.initial);
      assert.ok(residual(r.pools) < 0.35, id);
      const centres = new Set();
      const visible = new Set();
      for (const f of r.folds) {
        if (f.bank.cap >= 0 || centres.has(f.bank)) continue;
        let samples = 0,
          partial = 0;
        for (let j = 0; j <= 10; j++) {
          const t = sceneAt(f, f.depart + 0.35 * f.peel) - j / 10;
          const camera = view(t, w, h, box);
          const delta = bankPosition(f.bank, t).map((v, i) => v - camera.eye[i]);
          const dot = axis => axis.reduce((s, x, i) => s + x * delta[i], 0);
          const depth = dot(camera.fwd);
          if (depth < 0.6 || depth > 9) continue;
          const [sx, sy, ox, oy] = camera.window;
          const x = Math.abs((dot(camera.right) * sx) / depth + ox);
          const y = Math.abs((dot(camera.up) * sy) / depth + oy);
          const rim = (0.6 * f.bank.radius) / depth;
          if (x < 1 + sx * rim && y < 1 + sy * rim && ++partial >= 3) visible.add(f.bank);
          if (x < 1 && y < 1 && ++samples >= 3) {
            centres.add(f.bank);
            break;
          }
        }
      }
      assert.ok(visible.size >= 3, id + ' at width ' + w);
      assert.ok(centres.size >= 1 && residual([...centres]) < 0.25, id + ' at width ' + w);
      assert.ok(residual([...visible]) < 0.25, id + ' at width ' + w);
    }
  }
});

test('the dense centres of the 80 currents stay clear of the forming pieces', () => {
  assert.equal(independent.length, 80);
  assert.equal(new Set(independent.map(b => b.seed)).size, independent.length);
  // Sample the segment from the lens to each carving during its close
  // pass. Outer membranes can frame the figure while the core of each
  // roll (the inner half of its radius) stays out of this corridor.
  const passes = flight.flatMap(({ pieces, pass }) =>
    pieces.map((id, i) => [id, pass[i] - 0.12, pass[i] + 0.26]),
  );
  for (const [w, h] of [
    [1440, 900],
    [390, 844],
  ]) {
    for (const [id, from, to] of passes) {
      const { o, height } = pieces.find(r => r.o.id === id);
      for (let t = from; t <= to; t += 1 / 30) {
        const { eye } = view(t, w, h, [575, 155, 568, 475]);
        const centre = localPoint([0, 0.54 * height, 0], pose(o, t));
        const ray = centre.map((v, i) => v - eye[i]);
        const length = Math.hypot(...ray);
        for (const b of independent) {
          // A drained roll has a centre coordinate but no remaining core.
          if (b.free + sum(b.folds, f => transferred(f, t).free) < 1e-8) continue;
          const delta = bankPosition(b, t).map((v, i) => v - eye[i]);
          const along = delta.reduce((dot, v, i) => dot + v * ray[i], 0) / (length * length);
          if (along < 0 || along > 1) continue;
          const distance = Math.hypot(...delta.map((v, i) => v - along * ray[i]));
          assert.ok(distance > b.radius * 0.5, id + ' at ' + t + ' width ' + w + ' bank ' + b.id);
        }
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
    assert.ok(b.take > 0 && b.folds.length && b.cap < 0);
    assert.ok(b.leg ? b.free === 0 : b.free > 0);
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
        const { free, travelling, caught } = transferred(f, sceneAt(f, t));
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
    return { guide: { landing }, mass, arrive, sweep: 0.12 };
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
    [-0.23, 0.585, 0.095],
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
  const t = 11.99;
  const [throat, muzzle, mane] = at(t);
  assert.ok(throat === 1 && muzzle > 0 && muzzle < 1 && mane === 0);
  // A pressure threshold supports the first facet. A parcel beds in
  // later, after it has completed any return loops. Check real labels
  // close to those three sites, all at the same instant.
  const lock = (pulse, u, point) => {
    const fold = r.folds.find(f => f.pulse === pulse);
    assert.ok(fold.arrive + u * fold.sweep < t);
    const site = rest(fold, u);
    assert.ok(distance(...site) >= 0);
    assert.ok(Math.hypot(...site.map((x, i) => x - point[i])) < 0.055);
    return field.locked(r, fold, u, t);
  };
  assert.equal(lock(32, 0.825, p[0]), 1);
  const cheek = lock(39, 0.39, p[1]);
  assert.ok(cheek > 0.2 && cheek < 0.9);
  // The crest takes a different route. Follow its return to the same patch.
  assert.equal(lock(57, 0.299, p[2]), 0);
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
        f.pace,
        f.pulse,
        f.run,
        f.laps,
        f.inlet,
        f.guide.time,
        ...rest(f, 0.14),
        ...rest(f, 0.78),
      ]);
    assert.deepEqual(packet(r), packet(receivers[r.o.index]));
  }
  assert.deepEqual(d.atlas, field.atlas);
});
