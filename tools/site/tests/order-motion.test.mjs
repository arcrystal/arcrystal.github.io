import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { ORDER_SECONDS } from '../../../static/site/lerp.js';
import { cast, DURATION, pose, view } from '../../../static/site/scene/order/passage.js';

// The reference digests cover the full pre-redesign shot sampled at 60 Hz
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

// Piece and tile paths are shared by the two layouts. Keep the original
// growth and travel clocks here because they also drive lean and yaw.
function paths(bodies) {
  return motion(t => bodies.flatMap(o => {
    const { pos, rot, size, g, f } = pose(o, t);
    return [...pos, ...rot, size, g, f];
  }));
}

test('the desktop and portrait fly-throughs retain the original view and projection at 60 Hz', () => {
  assert.equal(camera(1440, 900, [575, 155, 568, 475]),
    '080cd865416d8edb23e930917b355c6a730fcf7b0773ed711f9bb0c3f60f5d3a', 'desktop');
  assert.equal(camera(390, 844, [20, 345, 350, 294]),
    '9e8f1d1cb67543f097788f1b32b2989d0d11f255c7e60358813f9077351f69e3', 'portrait');
});

test('all 32 pieces and 64 squares retain their original motion through assembly and landing', () => {
  assert.equal(paths(cast().filter(o => !o.tile)),
    '7c2005dac1e1d9f1c9339328833de460de2ba233c110f9272836715ab29fd040', 'pieces');
  assert.equal(paths(cast().filter(o => o.tile)),
    'dfa8b53ae6962f3e2457c7e5478f2678a5bc141d5b3c82e5a4eae44d33df533c', 'squares');
});
