import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { orderEase, ORDER_SECONDS } from '../../../static/site/lerp.js';
import { cast, DURATION, pose, view } from '../../../static/site/scene/order/passage.js';

// The reference digests cover the full underwater passage sampled at 60 Hz
// including both endpoints. Use WebGL float precision so native math library
// rounding in the last few bits of a double does not change the fixture.
function motion(sample, pace = orderEase) {
  // Sample each path in 1,200 intervals regardless of playback duration.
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
  assert.equal(camera(desktop), '03ef88d233139c625047fea50afdc111cccc1c9a9b10783a6890214117e622b3');
  assert.equal(camera(phone), '5015e3aba25f0e355754aa9dda650bbb500cfa0796ed3fac37a950f58b736662');
  assert.equal(camera(desktop, linear), '3f67022f5cf0439a85c09bfdeca3dd7827388918a7c8bd3b01d27ac98aa4317c');
  assert.equal(camera(phone, linear), '4909e1c7b21a52836b569d14a41d186ddb3f44534f3bc5e5fd28a2a7c4d4752d');
});

test('all 32 pieces and 64 squares retrace their paths through assembly and landing', () => {
  assert.equal(paths(pieces), '29b43854939d6dde8e3b2850abf4269912b0abb6f444ad41dca60cdb9adca111');
  assert.equal(paths(squares), 'c4d985d9650827abb830029685ae3a5056b90cc16f561af308322ec96cc5dfbc');
  assert.equal(paths(pieces, linear), '7c75ddb0af13887c307725b54f6a0d11621d9b9f7d875185befca959726b2112');
  assert.equal(paths(squares, linear), '59bfe5257dc0e8409ff90114974b89cfefb7c6ce29468e147497ad422a35eae3');
});
