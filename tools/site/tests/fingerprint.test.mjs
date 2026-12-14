import assert from 'node:assert/strict';
import test from 'node:test';
import { fingerprintPlan } from '../../../static/site/scene/fingerprint-plan.js';

const count = 224, steps = 64;
const print = fingerprintPlan();

test('one reproducible texture row per date, ordered by horizontal centre', () => {
  assert.ok(print instanceof Float32Array);
  assert.deepEqual(print, fingerprintPlan(count, steps));
  for (const [rows, samples, data] of [[count, steps, print], [128, 32, fingerprintPlan(128, 32)]]) {
    const stride = 4*(samples+1);
    assert.equal(data.length, rows*stride);
    assert.ok(data.every(Number.isFinite));
    let previous = -Infinity;
    for (let base=0; base<data.length; base+=stride) {
      let total = 0;
      for (let i=base; i<base+stride; i+=4) total += data[i];
      assert.ok(data[base+1]<=data[base+stride-3], 'unfold each piece from top to bottom');
      assert.ok(total >= previous);
      previous = total;
    }
  }
});

test('the print fills a thumb-shaped envelope and the light reaches its edge from the core', () => {
  let left = 0, right = 0, top = 0, bottom = 0, latest = 0, core, crossings = 0;
  for (let i=0; i<print.length; i+=4) {
    const x = print[i], y = print[i+1], width = print[i+2], arrival = print[i+3];
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
    assert.ok(width > .85 && width < 1.15);
    assert.ok(arrival >= 0 && arrival <= 1);
    latest = Math.max(latest, arrival);
    if (arrival === 0) core = [x,y];
    if (i % (4*(steps+1)) && (y < -.03) !== (print[i-3] < -.03)) crossings++;
  }
  assert.ok(left < -.72 && left > -.79 && right > .72 && right < .79);
  assert.ok(top < -.95 && top > -1.02 && bottom > .95 && bottom < 1.02);
  assert.ok(crossings >= 38 && crossings <= 44);
  assert.ok(latest > .95 && core && Math.hypot(...core) < .12);
  for (let i=0; i<print.length; i+=4) {
    const radius = Math.hypot((print[i]-core[0])/.76, print[i+1]-core[1]);
    assert.ok(Math.abs(print[i+3] - radius/1.1) < 1e-6);
  }
});

test('ridge samples travel smoothly at even speed and never bridge a cut', () => {
  for (let row=0; row<count; row++) {
    let dx = 0, dy = 0, length = 0, min = Infinity, max = 0;
    for (let j=1; j<=steps; j++) {
      const i = 4*(row*(steps+1)+j);
      const x = print[i]-print[i-4], y = print[i+1]-print[i-3];
      const distance = Math.hypot(x,y);
      length += distance;
      min = Math.min(min,distance);
      max = Math.max(max,distance);
      if (j > 1) assert.ok(Math.abs(Math.atan2(dx*y-dy*x, dx*x+dy*y)) < .3);
      dx = x;
      dy = y;
    }
    assert.ok(min > .95*max);
    assert.ok(length > .12 && length < .4);
  }
});
