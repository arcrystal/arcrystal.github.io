import assert from 'node:assert/strict';
import test from 'node:test';
import { TALL, TYPES, DETAIL } from '../../../static/site/scene/staunton.js';
import { sculpt } from '../../../static/site/scene/order/sculpt.js';
import { volume } from '../../../static/site/scene/order/volume.js';

const fields = Object.fromEntries([...TYPES].map(k => [k, volume(sculpt(k))]));

// Match trilinear filtering of the R8 texture at a point in board units.
function distance(kind, x, y, z = 0) {
  const { width, height, depth, data } = fields[kind];
  const u = (x + .5) * width - .5;
  const v = (y + .12) * height / (TALL[kind] + .24) - .5;
  const w = (z + .5) * depth - .5;
  let sample = 0;
  for (let i = Math.floor(u); i <= Math.ceil(u); i++)
    for (let j = Math.floor(v); j <= Math.ceil(v); j++)
      for (let k = Math.floor(w); k <= Math.ceil(w); k++)
        sample += data[i + width*(j + height*k)] *
          (1-Math.abs(i-u)) * (1-Math.abs(j-v)) * (1-Math.abs(k-w));
  return .24 * (sample/255 - .5);
}

test('signed distance crosses the foot at zero and increases into the piece', () => {
  for (const kind of TYPES) {
    const { width, height, depth, data } = fields[kind];
    assert.ok(data instanceof Uint8Array);
    assert.equal(data.length, width*height*depth);
    for (const y of [-.08, 0, .08]) assert.ok(Math.abs(distance(kind,0,y)-y) < .005, kind);
    // A missed crossing would leave a streak all the way out of the box.
    assert.ok(data.subarray(-width*height).every(x => x === 0), kind);
  }
});

test('the volume fills out the head and cheeks but leaves the undercuts open', () => {
  assert.ok(distance('N',.30,.63) > .05);
  assert.ok(distance('N',-.08,.49) > .09);
  assert.ok(distance('N',.23,.49) < -.06);
  assert.ok(distance('P',0,.65) > .09);
  assert.ok(distance('P',.09,.65) > .01);
  assert.ok(distance('P',.09,.53) < -.01);
  const [x0,y0,x1,y1] = DETAIL.slit;
  for (const t of [.1,.3,.5]) assert.ok(distance('B',x0+t*(x1-x0),y0+t*(y1-y0)) < -.02);
  assert.ok(distance('B',.03,.86) > .015);
});

test('overlapping beams stay solid and the gaps between raised details stay clear', () => {
  const [y, w, h] = DETAIL.cross;
  assert.ok(distance('K',0,y) > .01);
  assert.ok(distance('K',.75*w,y) > .01);
  assert.ok(distance('K',.75*w,y+2*h) < -.01);
  assert.ok(distance('R',0,TALL.R-.04) < -.04);
  for (const [kind, n, r, level] of [
    ['R', 6, .8*DETAIL.crenel[2], TALL.R-.04],
    ['Q', 8, DETAIL.tines[0], DETAIL.tines[1]],
  ]) {
    for (let i = 0; i < 2*n; i++) {
      const a = Math.PI*i/n;
      const d = distance(kind,r*Math.cos(a),level,r*Math.sin(a));
      assert.ok(i%2 ? d < -.02 : d > .005, kind + ' at ' + i);
    }
  }
});
