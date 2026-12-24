import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { ORDER_SECONDS } from '../../../static/site/lerp.js';
import { cast, DURATION, pose, view } from '../../../static/site/scene/order/passage.js';

// The reference digests cover the full underwater passage sampled at 60 Hz
// including both endpoints. Use WebGL float precision so native math library
// rounding in the last few bits of a double does not change the fixture.
function motion(sample) {
  const last = 60 * ORDER_SECONDS;
  const hash = createHash('sha256');
  for (let frame = 0; frame <= last; frame++) {
    const values = sample(frame / last * DURATION);
    hash.update(JSON.stringify(values.map(Math.fround)));
  }
  return hash.digest('hex');
}

function camera(...layout) {
  return motion(t => {
    const { eye, right, up, fwd, window } = view(t, ...layout);
    return [...eye, ...right, ...up, ...fwd, ...window];
  });
}

// Piece and tile paths are shared by the two layouts. Include both
// growth and travel clocks here because they also drive lean and yaw.
function paths(bodies) {
  return motion(t => bodies.flatMap(o => {
    const { pos, rot, size, g, f } = pose(o, t);
    return [...pos, ...rot, size, g, f];
  }));
}

test('the desktop and portrait fly-throughs match the knight pass and final projection at 60 Hz', () => {
  assert.equal(camera(1440, 900, [575, 155, 568, 475]),
    'f3a3b47ef995465925bff8b38004191c983dc243c12a76afb71da05e341c2013', 'desktop');
  assert.equal(camera(390, 844, [20, 345, 350, 294]),
    '79d163d7c3d9bb371b592392d429d9368175ba6111b03fc578eab6448eaac5fe', 'portrait');
});

test('all 32 pieces and 64 squares retrace their paths through assembly and landing', () => {
  assert.equal(paths(cast().filter(o => !o.tile)),
    '8ed65f353caf33cdde3f12319d4fac127bf8ad38ec6880160d70ac87ee2a156f', 'pieces');
  assert.equal(paths(cast().filter(o => o.tile)),
    '621b844f7c12dfb325f609d7611df76c2e4d959ecead60a0bec3bad72f73874f', 'squares');
});
