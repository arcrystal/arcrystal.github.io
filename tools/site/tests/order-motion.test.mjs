import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { orderEase, ORDER_SECONDS } from '../../../static/site/lerp.js';
import { cast, DURATION, pose, view } from '../../../static/site/scene/order/passage.js';

// The reference digests cover the full underwater passage sampled at 60 Hz
// including both endpoints. Use WebGL float precision so native math library
// rounding in the last few bits of a double does not change the fixture.
function motion(sample, pace = orderEase) {
  const last = 60 * ORDER_SECONDS;
  const hash = createHash('sha256');
  for (let frame = 0; frame <= last; frame++) {
    const values = sample(pace(frame / last) * DURATION);
    hash.update(JSON.stringify(values.map(Math.fround)));
  }
  return hash.digest('hex');
}

function camera(layout, pace) {
  return motion(t => {
    const { eye, right, up, fwd, window } = view(t, ...layout);
    return [...eye, ...right, ...up, ...fwd, ...window];
  }, pace);
}

// Piece and tile paths are shared by the two layouts. Include both
// growth and travel clocks here because they also drive lean and yaw.
function paths(bodies, pace) {
  return motion(t => bodies.flatMap(o => {
    const { pos, rot, size, g, f } = pose(o, t);
    return [...pos, ...rot, size, g, f];
  }), pace);
}

const desktop = [1440, 900, [575, 155, 568, 475]];
const phone = [390, 844, [20, 345, 350, 294]];

// Independently sample the world clock and the actual player. A
// retiming can change what the player sees without moving a single
// control point. A change to a physical path should change both.
const linear = u => u;
const pieces = cast().filter(o => !o.tile);
const squares = cast().filter(o => o.tile);

test('desktop and portrait follow the reviewed dolly from immersion to docking at 60 Hz', () => {
  assert.equal(camera(desktop), 'd5eeef758f138f092db4cf07825f1817bce5b7fa98ea8a61e04c0927ac12b04c');
  assert.equal(camera(phone), 'e254c62b1a6deb3c52001b2a41d25e14238780b25c0116fa4b9ca76ffefb7dca');
  assert.equal(camera(desktop, linear), '0beb03c47da212bf8b50ee05f7db70a742908c3a86bca6bb66dfabf6a0486459');
  assert.equal(camera(phone, linear), 'b986f268391f19a4a9511219f4c0ed9ad43d8c3f5d725118113d143f3ca7ea7f');
});

test('all 32 pieces and 64 squares retrace their paths through assembly and landing', () => {
  assert.equal(paths(pieces), 'b4d452823ea1b213ed95314982b78073042080bbd00cb5d54d6c2954a090d8e0');
  assert.equal(paths(squares), '91f066a9467629d5dffcb4360991f870503f1f7fd36914f4761a55631f866a2c');
  assert.equal(paths(pieces, linear), '1946f4075b51454a8d11fa92b8bf0f6cd30071797d4c9ee950e72a9580189eec');
  assert.equal(paths(squares, linear), '03ad8b1056b3500c7d88c6a6ce1239e31fc061ffd81a078ff994eebfa93ba52b');
});
