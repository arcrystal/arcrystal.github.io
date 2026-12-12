import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gzipSync } from 'node:zlib';
import { DRY, FT, HIKED, PEAKS48, sample, toMap } from '../../../static/site/scene/terrain-plan.js';
import { decodeMountains, flightPeaks, pemiLoop } from '../../../static/site/scene/white-mountains.js';

const asset = n => readFileSync(new URL(`../../../static/site/scene/data/whites-v1-${n}.bin`, import.meta.url));

test('the Pemi Loop returns to Lincoln Woods and reaches the first ten summits', () => {
  assert.deepEqual(pemiLoop.at(-1), pemiLoop[0]);
  assert.deepEqual(pemiLoop[0], toMap(44.06413, -71.58791));
  for (const name of HIKED.slice(0, 10)) {
    const { p: [x, z] } = flightPeaks.find(peak => peak.name === name);
    const distances = pemiLoop.slice(1).map(([x1, z1], i) => {
      const [a, b] = pemiLoop[i], dx = x1 - a, dz = z1 - b;
      const t = Math.min(1, Math.max(0, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz)));
      return Math.hypot(x - a - t * dx, z - b - t * dz);
    });
    assert.ok(Math.min(...distances) <= .18, name);
  }
});

for (const n of [1024, 1536]) {
  test(`USGS White Mountains ${n}² field and flight markers`, async () => {
    const t = await decodeMountains(asset(n), n);
    assert.equal(t.N, n);
    assert.equal(t.size, 74);
    assert.ok(t.data instanceof Float32Array);
    assert.equal(t.data.length, 4 * n * n);
    let wet = 0, max = 0;
    for (let i = 0; i < t.data.length; i += 4) {
      const h = t.data[i], level = t.data[i + 1], flow = t.data[i + 2], hue = t.data[i + 3];
      if (!(h > .1 && h < 1.93 && level >= h - DRY - 1e-6 && level <= h + .005 &&
            flow >= 0 && flow <= 1 && hue >= 0 && hue <= 1)) assert.fail(`Bad terrain cell ${i / 4}`);
      if (level > h + .0004) wet++;
      max = Math.max(max, h);
    }
    assert.ok(wet > .006 * n * n && wet < .009 * n * n, 'NHD lake coverage');
    assert.ok(Math.abs(sample(t, ...toMap(44.27051, -71.30338)) - max) < .01, 'Washington is highest');
    assert.ok(Math.abs(sample(t, ...toMap(44.155, -71.6445)) - 1.474) < .01, 'Franconia Ridge saddle');
    assert.ok(Math.abs(sample(t, ...toMap(44.145, -71.684)) - .544) < .01, 'Franconia Notch floor');
    assert.deepEqual(flightPeaks.map(p => [p.name, p.ft]), PEAKS48.map(p => [p.name, p.ft]));
    for (const p of flightPeaks) {
      // The DEM averages 48 or 72 m cells. The hiking list predates the
      // newer survey as well, especially at South Hancock.
      const tolerance = (n === 1536 ? 80 : 110) + (p.name === 'South Hancock' ? 60 : 0);
      assert.ok(Math.abs(sample(t, ...p.p) / FT - p.ft) < tolerance, p.name);
    }
    // Independent NHD centres, including ponds on either side of the notch.
    for (const [name, lat, lon, km] of [
      ['Echo', 44.175361, -71.69254, .588], ['Profile', 44.163811, -71.67777, .588],
      ['Lonesome', 44.13985, -71.70124, .830],
    ]) {
      const p = toMap(lat, lon), level = sample(t, ...p, 1);
      assert.ok(Math.abs(level - km) < .002 && level > sample(t, ...p) + .001, name);
    }
    assert.ok(sample(t, ...toMap(44.103027, -71.563944), 2) > .85, 'East Branch Pemigewasset River');
    // The main branch passes through Franconia Notch here. Its sampled
    // cross-section should taper at both banks, even on the phone grid.
    const [x, z] = toMap(44.149546, -71.681252);
    assert.ok(sample(t, x, z, 2) > .9, 'Pemigewasset centreline');
    for (const step of [-74 / n, 74 / n]) {
      const bank = sample(t, x + step, z, 2), shore = sample(t, x + 2 * step, z, 2);
      assert.ok(.45 < bank && bank < .8 && .05 < shore && shore < .35, 'filtered river banks');
    }
  });
}

test('corrupt, stale and mis-sized mountain assets reject before drawing', async () => {
  const bytes = asset(1024);
  await assert.rejects(decodeMountains(bytes.subarray(0, bytes.length - 8), 1024));
  await assert.rejects(decodeMountains(bytes, 1536), /Invalid White Mountains DEM/);
  await assert.rejects(decodeMountains(gzipSync(new Uint8Array(8 + 5 * 4)), 2), /Invalid White Mountains DEM/);
});
