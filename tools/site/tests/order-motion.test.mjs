import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { orderEase, ORDER_SECONDS } from '../../../static/site/lerp.js';
import { cast, DURATION, pose, view } from '../../../static/site/scene/order/passage.js';

// The reference digests cover the full underwater passage sampled at 60 Hz
// including both endpoints. Use WebGL float precision so native math library
// rounding in the last few bits of a double does not change the fixture.
function motion(sample, pace = orderEase) {
  // Keep the same 1,200 intervals for the independent path fixtures
  // independently of the duration of the player.
  const last = pace === linear ? 1200 : 60 * ORDER_SECONDS;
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
  assert.equal(camera(desktop), '4b7accdf2f246ab22b9c7799e6872932cf0f6881b3d4d32a44ca8f701086b9d5');
  assert.equal(camera(phone), 'efc2e5eb69515edb3dcf93eab15cce0048fe00c08c2bf49d40f9e461523f6633');
  assert.equal(camera(desktop, linear), '687caf28b6bd4a2818c07df3a487e64fae3cdce1b040560759fa655cccbea587');
  assert.equal(camera(phone, linear), '15bc06735900f9c80cbb4791e5e69612e83012aabeca32a23a5814ab88fb6ae6');
});

test('all 32 pieces and 64 squares retrace their paths through assembly and landing', () => {
  assert.equal(paths(pieces), '76f68f01d34f0d32be0a7f4a7fb4fa8c7cb242f383b68754980892ec8d6439b7');
  assert.equal(paths(squares), 'e50e8afcabf25b4dba529114ce5ffa02fe10c71fd54bd516016ef494563a64c1');
  assert.equal(paths(pieces, linear), '58e8fd13bc2210685f2109e0cc4b175b147477d9b379c7c5aa971a21c542392d');
  assert.equal(paths(squares, linear), '64ae98511be3508c2e11754007bbb56535186df4da114783526dbdf9c7aa78dc');
});
