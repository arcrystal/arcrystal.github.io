import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { formationElapsed, formationTime, inkSeconds, ORDER_SCENE, ORDER_SECONDS, orderElapsed as elapsed, orderTime } from '../../../static/site/lerp.js';
import { DURATION, IMPACT, leads, pose, view, boardView, fromChannel, ease } from '../../../static/site/scene/order/passage.js';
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
import { sampler, shellSamples } from '../../../static/site/scene/order/condensation.js';
import { sculpt } from '../../../static/site/scene/order/sculpt.js';
import { DENSITY, EXTENT, filaments, VARIANTS } from '../../../static/site/scene/order/filaments.js';
import {
  bodies,
  banks,
  fields,
  flight,
  paths,
  receivers,
  ledger,
  pathCenter,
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
const shot = (id, seconds) => portion(receiver(id), orderTime(seconds));

test('incoming curls through the queen keep their original timing and direction', () => {
  // The bend can depend on a future target, even before it enters the shot.
  // Compare all active folds to the original passage at WebGL precision.
  const hash = createHash('sha256');
  for (const r of receivers) {
    const stop = flowAt(r, ORDER_SCENE.queen);
    for (const f of r.folds) {
      if (f.depart > stop) continue;
      const values = [r.o.index, f.bank.id, f.depart, f.arrive, f.sweep, f.mass, f.run, +f.flip, ...f.bend];
      hash.update(JSON.stringify(values.map(Math.fround)));
    }
  }
  assert.equal(hash.digest('hex'), '717b3152826e6a1ed3dbfd94cf779ea8056118309177e2c3864bf4b84f5c6662');
});

test('all 96 receivers gather continuously and seat the last delivery before landing', () => {
  assert.equal(pieces.length, 32);
  let landing = 0;
  for (const r of receivers) {
    let previous = 0;
    for (let frame = 0; frame <= 60 * ORDER_SECONDS; frame++) {
      const t = orderTime(frame / 60), local = flowAt(r, t);
      const g = sum(r.folds, f => transferred(f, t, local).caught) / r.mass;
      // Keep the close passes at their original rate. The grid and
      // returning ranks collect more ink per frame as they catch up.
      const limit = t <= ORDER_SCENE.queen ? .025 : r.o.tile ? .037 : .03;
      assert.ok(g >= previous - 1e-12 && g <= 1 + 1e-12 && g - previous < limit, r.o.id + ' at ' + t);
      if (local <= r.start) close(g, 0);
      if (local >= r.last) close(g, 1);
      previous = g;
    }
    assert.ok(r.last < r.stop && sceneAt(r, r.stop) <= r.o.land + 1e-9);
    close(portion(r, r.o.land).solid, 1);
    if (!r.o.tile && portion(r, r.o.leave).solid < 0.999) landing++;
  }
  assert.ok(landing > 2 && landing < 32);
});

test('the intake clock reverses every branch and advances the outer supplies only after the queen', () => {
  const firstTile = Math.min(...receivers.filter(r => r.o.tile).map(r => r.o.land));
  for (const r of receivers) {
    const first = Math.min(...r.folds.map(f => f.depart));
    // Recover the unshifted clock from the endpoints of each featured
    // intake. The other supplies originally counted back from setting.
    const start = r.o.leg ? first : r.stop;
    const origin = formationElapsed(r.o.leg ? sceneAt(r, first) : r.stop);
    const rate = r.o.leg ? (inkSeconds(r.last) - inkSeconds(first)) /
      (formationElapsed(sceneAt(r, r.last)) - origin) : 1;
    const check = local => {
      const t = sceneAt(r, local);
      close(flowAt(r, t), local);
      const original = formationTime(origin + (inkSeconds(local) - inkSeconds(start)) / rate);
      if (r.o.leg || t <= ORDER_SCENE.queen) close(t, original);
      else if (t >= firstTile) close(original - t, r.o.advance);
      else assert.ok(original >= t - 1e-9 && original <= t + r.o.advance + 1e-9);
    };
    for (const f of r.folds) {
      assert.equal(f.clock, r.clock);
      for (const u of [0, .25, .5, .75, 1]) {
        const start = f.depart + u * f.peel, arrival = f.arrive + u * f.sweep;
        assert.ok(start < arrival, 'positive transit for every label');
        check(start);
        check((start + arrival) / 2);
        check(arrival);
      }
    }
    check(r.stop);
  }
});

test('nine withdrawals follow one cadence including the turns', () => {
  const route = flight.map(({ id }) => receiver(id));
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
    return formationElapsed(hi);
  };
  for (const share of [0, .01, .1]) {
    const starts = route.map(r => onset(r, share));
    const gaps = starts.slice(1).map((s, i) => s - starts[i]);
    assert.ok(Math.min(...gaps) > .76 && Math.max(...gaps) < 1.42, 'stagger at ' + share);
    assert.ok(Math.max(...gaps) - Math.min(...gaps) < .57);
  }
  // Check the whole passage between the first and last readable pulls.
  // At least one actual supply must be moving at every player frame.
  const start = elapsed(collectionTime(route[0], .1));
  const stop = elapsed(collectionTime(route.at(-1), .95));
  for (let i = Math.ceil(start * 60); i <= stop * 60; i++) {
    const t = orderTime(i / 60);
    assert.ok(route.some(r => sum(r.folds, f => transferred(f, t).travelling) > .045 * r.mass),
      'no moving supply at ' + i / 60);
  }
});

test('alternating pieces finish their draws during the close passes and the held shot', () => {
  assert.equal(flight.length, 9);
  for (const [i, { id, leg, approach, pass, exit }] of flight.entries()) {
    const r = receiver(id);
    assert.equal(r.o.leg, leg);
    assert.equal(r.o.black, i % 2 === 1);
    const first = sceneAt(r, Math.min(...r.folds.map(f => f.depart)));
    const last = sceneAt(r, r.last);
    const duration = formationElapsed(last) - formationElapsed(first);
    assert.ok(duration > 1.87 && duration < 3.2, id);
    const early = portion(r, approach);
    assert.ok(first < approach && early.moving > .43 && early.caught < .46 && early.solid === 0, id);
    assert.ok(approach < collectionTime(r, .5) && portion(r, pass - .26).caught < .98, id);
    close(last, pass, .015);
    for (const [w, h, box] of [[1440, 900, [707, 99, 560, 467]], [390, 844, [20, 345, 350, 294]]]) {
      if (leg <= 6) {
        const nearest = closestApproach(r, { w, h, box });
        const lead = elapsed(nearest.t) - elapsed(last);
        assert.ok(lead > .08 && lead < 1.5, id + ' pass at ' + w);
      } else {
        // The knights and king finish drawing at a distance. Measure
        // the actual carving in its board frame on the final delivery.
        const frame = boardView(last, w, h, box);
        const p = pose(r.o, last, frame);
        const centre = localPoint([0, .5 * r.height, 0], p);
        const distance = Math.hypot(...centre.map((v, j) => v - frame.eye[j]));
        assert.ok(distance > 2 * r.height * p.size, id + ' at ' + w);
      }
    }
    assert.ok(portion(r, exit).solid < .015);
    if (i + 1 < flight.length) {
      const next = portion(receiver(flight[i + 1].id), pass);
      assert.ok(next.moving > .15 && next.caught > .12 && next.caught < .85, 'handoff from ' + id);
    }
  }
});

test('each plume has a finite local supply and drains independently of the ones ahead', () => {
  const local = banks.filter(b => b.leg);
  assert.deepEqual(flight.map(({ leg }) => local.filter(b => b.leg === leg).length),
    [18, 14, 14, 11, 9, 14, 20, 20, 13]);
  for (const { id, leg, approach, pass, exit } of flight) {
    const group = local.filter(b => b.leg === leg);
    const owners = leg === 1 ? [receiver(id), receiver('#e5')] : [receiver(id)];
    const folds = group.flatMap(b => b.folds);
    const initial = sum(group, b => b.initial);
    close(initial, sum(owners, r => r.mass));
    for (const b of group) {
      assert.equal(b.free, 0);
      assert.equal(new Set(b.folds.map(f => f.owner)).size, 1);
      assert.ok(b.folds.every(f => bodies[f.owner].leg === leg));
      if (b.reach) assert.ok(b.independent && b.reach > b.radius && b.take > 0);
    }
    for (const r of owners) assert.ok(r.pools.length >= 8 && r.pools.every(b => b.leg === leg));
    const first = Math.min(...folds.map(f => sceneAt(f, f.depart)));
    const last = Math.max(...folds.map(f => sceneAt(f, f.arrive + f.sweep)));
    const remaining = t => sum(folds, f => transferred(f, t).free);
    assert.ok(first < approach && last <= exit);
    assert.ok(remaining(pass) < remaining(approach));
    for (const t of [exit, IMPACT, DURATION]) {
      close(remaining(t), 0);
      close(sum(folds, f => transferred(f, t).caught), initial);
      close(sum(folds, f => transferred(f, t).travelling), 0);
    }
    // Seek backwards. The photographic columns also have pending stock.
    if (leg > 1) for (const t of [first, 0]) close(remaining(t), initial);
  }
});

test('the two knights and king finish circulating behind the queen', () => {
  for (const id of ['e2', 'g1', 'h8', 'f1', 'd8', 'c7']) close(shot(id, 12.86).solid, 1);
  const profiles = 13.2, release = 13.55, away = 14.2;
  for (const id of ['b8', 'b1', 'e1']) {
    close(shot(id, profiles).caught, 1);
    assert.ok(shot(id, profiles).solid < .01);
    const setting = shot(id, release).solid;
    assert.ok(setting > .14 && setting < .6);
    close(shot(id, away).solid, 1);
  }
  // The bishop sets earlier as it leaves for the back rank.
  assert.ok(shot('c8', 12.3).solid > 0 && shot('c8', profiles).solid < 1);
  close(shot('c8', release).solid, 1);
});

test('the seven late pawns set over several frames during flight', () => {
  const pawns = pieces.filter(({ o }) => o.kind === 'P' && o.rank === 7 && !o.leg);
  assert.equal(pawns.length, 7);
  // Sample the same surface milestones as the vertex shader. The
  // outer skin can appear before the last liquid in the core sets.
  const points = shellSamples(sculpt('P'), 256, 124);
  for (const r of pawns) {
    assert.ok(sceneAt(r, r.start) > ORDER_SCENE.queen);
    const patches = Array.from({ length: points.length / 6 }, (_, i) =>
      field.sample(r, points.slice(i * 6, i * 6 + 3)));
    const start = elapsed(sceneAt(r, r.firstSet)), end = elapsed(sceneAt(r, r.stop));
    let skin = 0, solid = 0;
    for (let i = Math.floor(start * 60); i <= Math.ceil(end * 60); i++) {
      const t = orderTime(i / 60), g = (flowAt(r, t) - r.start) / (r.stop - r.start);
      const surface = sum(patches, ([, , a, b]) => ease(a, b, g)) / patches.length;
      const mass = portion(r, t).solid;
      assert.ok(surface >= skin && surface - skin < .18, r.o.id + ' surface at ' + t);
      assert.ok(mass >= solid && mass - solid < .22, r.o.id + ' core at ' + t);
      skin = surface;
      solid = mass;
    }
    close(skin, 1);
    close(solid, 1);
  }
});

test('a substantial share of the collected pigment keeps travelling in the local 3D carving', () => {
  for (const { id } of flight) {
    const r = receiver(id);
    const returning = sum(r.folds, f => f.laps ? f.mass : 0) / r.mass;
    assert.ok(returning > .4 && returning < .65, id);
    // Compare the same interval of the internal current at every
    // playback speed. All nine of these intakes keep their cues.
    const end = formationElapsed(sceneAt(r, r.last));
    for (const seconds of [end, end + .4]) {
      const t = flowAt(r, formationTime(seconds));
      const later = flowAt(r, formationTime(seconds + .045));
      let active = 0;
      // Weight parcel labels by the derivative of the cubic supply.
      // Distance is local, independent of camera and object motion.
      for (const f of r.folds) {
        for (let i = 0; i < 20; i++) {
          const u = (i + .5) / 20;
          const a = pathCenter(f, u, t), b = pathCenter(f, u, later);
          const speed = Math.hypot(...b.map((v, j) => v - a[j])) / (.045 * r.height);
          if (speed > .16) active += 6 * u * (1 - u) / 20 * f.mass;
        }
      }
      assert.ok(active > r.mass * (seconds === end ? .49 : .38), id + ' at ' + seconds);
    }
  }
});

test('the internal current continues after the supply runs out', () => {
  for (const r of pieces) {
    const last = portion(r, sceneAt(r, r.last));
    close(last.caught, 1);
    close(last.moving, 0);
    assert.ok(last.solid < (r.o.leg ? .01 : .99));
    const progress = [.23, .5, .8, .95, 1].map(u => portion(r, sceneAt(r, r.last + u * (r.stop - r.last))).solid);
    assert.ok(progress.some(v => v > last.solid && v < 1), r.o.id);
    for (let i = 1; i < progress.length; i++) assert.ok(progress[i] >= progress[i - 1] - 1e-10);
    close(progress.at(-1), 1);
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
    assert.equal(rolls.length, black ? 42 : 38);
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
    assert.ok(crossing.some(f =>
      formationElapsed(sceneAt(f, f.depart + f.peel)) - formationElapsed(sceneAt(f, f.depart + f.sweep)) > 0.3));
  }
  assert.equal(assigned.size, 0);
});

test('the visible sources drain during each close pass and the final three formations', () => {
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
      // The knights and king finish drawing deep in the held shot.
      // Measure their supply against the last delivery.
      const pass = r.o.leg > 6 ? sceneAt(r, r.last) : closestApproach(r, { w, h, box }).t;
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
          if (depth < 0.6 || depth > (r.o.leg > 6 ? 14 : 9)) continue;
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
  const passes = flight.map(({ id, pass }) => [id, pass - .12, pass + .26]);
  for (const [w, h, rect] of [
    [1440, 900, [707, 99, 560, 467]],
    [390, 844, [20, 374, 350, 292]],
  ]) {
    for (const [id, from, to] of passes) {
      const { o, height } = pieces.find(r => r.o.id === id);
      for (let t = from; t <= to; t += 1 / 30) {
        const room = view(t, w, h);
        const frame = boardView(t, w, h, rect, room);
        const { eye } = frame;
        const centre = localPoint([0, 0.54 * height, 0], pose(o, t, frame));
        const ray = centre.map((v, i) => v - eye[i]);
        const length = Math.hypot(...ray);
        for (const b of independent) {
          // A drained roll has a centre coordinate but no remaining core.
          if (b.free + sum(b.folds, f => transferred(f, t).free) < 1e-8) continue;
          const position = bankPosition(b, t);
          fromChannel(position, room, frame);
          const delta = position.map((v, i) => v - eye[i]);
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

test('the base, brow and neck of the same knight can be set, setting and liquid at once', () => {
  const r = receiver('b8');
  const p = [
    [-.125, .204, .081],
    [.135, .822, .004],
    [.027, .562, .028],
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
  const t = 13.26;
  const [base, brow, neck] = at(t);
  assert.ok(base === 1 && brow > 0 && brow < 1 && neck === 0);
  // A pressure threshold supports the first facet. A parcel beds in
  // later, after it has completed any return loops. Check real labels
  // close to those three sites, all at the same instant.
  const lock = (pulse, u, point) => {
    const fold = r.folds.find(f => f.pulse === pulse);
    assert.ok(fold.arrive + u * fold.sweep < t);
    const site = rest(fold, u);
    assert.ok(distance(...site) >= 0);
    assert.ok(Math.hypot(...site.map((x, i) => x - point[i])) < .002);
    return field.locked(r, fold, u, t);
  };
  assert.equal(lock(50, .485, p[0]), 1);
  const forehead = lock(31, .24, p[1]);
  assert.ok(forehead > .2 && forehead < .9);
  assert.equal(lock(16, .11, p[2]), 0);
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
