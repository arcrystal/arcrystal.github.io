import assert from 'node:assert/strict';
import test from 'node:test';
import { currents } from '../../../static/site/scene/order/currents.js';
import { BED, IMPACT, bedView, waveArrival } from '../../../static/site/scene/order/passage.js';

test('a separate fan of sediment rises at each corner and travels with the pressure front', () => {
  const flow = currents();
  function fans(dt) {
    const t = IMPACT + dt, w = 1440, h = 900;
    flow.prepare(t, bedView(w, h, [575, 155, 568, 475]), w, h);
    const { wash } = flow.buffers();
    const peaks = [0, 0, 0, 0];
    for (let i = 0; i < wash.length; i += 16) {
      const x = wash[i], y = wash[i + 1], z = wash[i + 2];
      // Sample the visible pale folds above the board plane, within
      // the middle of each quarter circle where two rails meet.
      if (y <= 0 || wash[i + 8] || wash[i + 9] < .08) continue;
      const dx = Math.abs(x) - BED.half, dz = Math.abs(z) - BED.half;
      if (Math.min(dx, dz) < .45 * Math.max(dx, dz)) continue;
      assert.ok(Math.abs(waveArrival(x, z) - dt) < .07, 'sediment follows the disturbed bed');
      const corner = (x > 0 ? 2 : 0) + (z > 0 ? 1 : 0);
      peaks[corner] = Math.max(peaks[corner], y);
    }
    return peaks;
  }
  assert.deepEqual(fans(0), [0, 0, 0, 0]);
  const lifted = fans(.15), settling = fans(.42);
  for (let i = 0; i < 4; i++) {
    assert.ok(lifted[i] > .8, 'the initial spray clears the rail');
    assert.ok(settling[i] > 0 && settling[i] < lifted[i] * .75, 'the fan subsides as it spreads');
  }
});
