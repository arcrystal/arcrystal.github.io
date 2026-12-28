// The renderer can prepare its immutable geometry off the main thread.
// Cross that boundary here before comparing against the independent study.
import assert from 'node:assert/strict';
import test from 'node:test';
import { TYPES } from '../../../static/site/scene/staunton.js';
import { KNOTS } from '../../../static/site/scene/order/anatomy.js';
import { compilePassage, transferList } from '../../../static/site/scene/order/prepare.js';
import { prepareFields } from '../../../static/site/scene/order/fields.js';
import { pose, random } from '../../../static/site/scene/order/passage.js';
import { deposition } from '../../../static/site/scene/order/deposition.js';
import { skylight } from '../../../static/site/scene/order/illumination.js';
import { EXTENT, VARIANTS } from '../../../static/site/scene/order/filaments.js';
import { banks, receivers, fields, paths } from '../order-world.mjs';

test('a transferable preparation reconstructs the full population, folds and setting field', () => {
  const work = compilePassage();
  let step;
  do step = work.next();
  while (!step.done);
  const transfer = transferList(step.value);
  assert.equal(transfer.length, new Set(transfer).size);
  assert.ok(transfer.reduce((v, b) => v + b.byteLength, 0) < 12 * 1024 * 1024, 'bounded preparation buffers');
  const plan = structuredClone(step.value, { transfer });
  assert.ok(
    transfer.every(b => !b.byteLength),
    'arrays moved without a second copy',
  );
  assert.equal(plan.all.length, receivers.length);
  assert.equal(plan.banks.length, banks.length);
  assert.equal(plan.receivers.length, receivers.length);
  assert.deepEqual(plan.openings, skylight().data);
  const rng = random(613);
  assert.deepEqual(plan.noise, Uint8Array.from({ length: 256 * 256 }, () => rng() * 256));
  assert.equal(plan.micro.length, EXTENT * EXTENT * VARIANTS);
  for (const kind of TYPES) assert.deepEqual(plan.fields[kind], fields[kind]);
  let row = 0;
  const addresses = new Map();
  for (const kind of [...TYPES, 'S']) {
    for (const g of paths[kind]) {
      addresses.set(g, row);
      for (let i = 0; i < KNOTS; i++) {
        const pixel = 4 * (row * KNOTS + i);
        for (let j = 0; j < 12; j++) {
          const actual = plan.atlas[pixel + 4 * KNOTS * Math.floor(j / 3) + (j % 3)];
          assert.equal(actual, j < 9 ? g.points[9 * i + j] : g.landing[3 * i + j - 9]);
        }
        assert.equal(plan.atlas[pixel + 3], g.freedom[i]);
      }
      row += 4;
    }
  }
  assert.equal(plan.rows, row);
  const deposits = deposition();
  for (const [i, r] of receivers.entries()) {
    deposits.fill(r);
    const body = plan.receivers[i];
    assert.equal(body.o, plan.all[i]);
    assert.equal(body.firstSet, r.firstSet);
    assert.equal(body.lastSet, r.lastSet);
    assert.equal(body.mass, r.mass);
    assert.equal(body.folds.length, r.folds.length);
    for (const t of [1.2, 4, 7.5, 10.82, 12.03, 13.43, 15.26]) assert.deepEqual(pose(body.o, t), pose(r.o, t));
    for (const [j, f] of r.folds.entries()) {
      const g = body.folds[j];
      assert.equal(g.bank, plan.banks[f.bank.id]);
      assert.ok(g.bank.folds.includes(g));
      assert.equal(g.guide.row, addresses.get(f.guide));
      assert.equal(g.guide.time, f.guide.time);
      assert.equal(g.guide.edges, undefined);
      assert.equal(g.guide.points, undefined);
      for (const key of ['mass', 'depart', 'peel', 'arrive', 'sweep', 'run', 'laps', 'pulse']) {
        assert.equal(g[key], f[key]);
      }
    }
  }
  assert.deepEqual(plan.deposits, deposits.atlas);
});

test('the local preparation yields and releases a cancelled visit', async () => {
  let calls = 0;
  const result = await prepareFields(
    () => calls > 0,
    async () => calls++,
  );
  assert.equal(calls, 1);
  assert.equal(result, undefined);
});
