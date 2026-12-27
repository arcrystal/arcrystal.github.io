import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { ORDER_SECONDS } from '../../../static/site/lerp.js';
import { cast, DURATION, pose, view, glide, ease } from '../../../static/site/scene/order/passage.js';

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
  const desktop = [1440, 900, [575, 155, 568, 475]];
  const phone = [390, 844, [20, 345, 350, 294]];
  assert.equal(camera(...desktop),
    'a4bc7a45171e02127b04acf2e4a0e5e749510bfb1a821a6663d38fb677e893bf', 'desktop');
  assert.equal(camera(...phone),
    '1ba0d2aaa5b186d1edb3cf9bfa1bc22e34ae3fcb0b760a91348b4d10fdd63ed5', 'portrait');

  // Remove just the paired pass's change in framing. The original
  // position, aim, roll and lens must survive across all 901 samples.
  function original(w, h, box) {
    return motion(t => {
      const { eye, right, up, fwd, window: [x,y,u,v] } = view(t,w,h,box);
      const pair = glide(9.97,11.01,t) * glide(11.86,11.15,t);
      const group = 1 - ease(11.28,12.93,t);
      const portrait = Math.min(1.64+.38*group, Math.max(1,(h/w)**(.67+.255*group)));
      const crop = h / (w*portrait);
      const width = 1 + (.061+.415*glide(.405,1.132,crop)) * pair;
      return [...eye, ...right, ...up, ...fwd, x*width, y*width,
        u - .114*glide(.38,.68,crop)*pair, v + .049*pair/portrait];
    });
  }
  assert.equal(original(...desktop),
    'f3a3b47ef995465925bff8b38004191c983dc243c12a76afb71da05e341c2013', 'original desktop dolly');
  assert.equal(original(...phone),
    '79d163d7c3d9bb371b592392d429d9368175ba6111b03fc578eab6448eaac5fe', 'original portrait dolly');
});

test('all 32 pieces and 64 squares retrace their paths through assembly and landing', () => {
  const pieces = cast().filter(o => !o.tile);
  assert.equal(paths(pieces),
    'ba771930e24716716e2f91e2bea168a6f8966159f2db6b76cf894d9759f3affa', 'wider queen return');
  // Undo just the queen's local clearance. Preserve the original
  // digest for every other motion, including her arrival and landing.
  const old = pieces.map(o => o.id === 'd8'
    ? {...o, detour: [9.6, 13.84, 1.68, .83, -.63]} : o);
  assert.equal(paths(old),
    '8ed65f353caf33cdde3f12319d4fac127bf8ad38ec6880160d70ac87ee2a156f', 'pieces');
  assert.equal(paths(cast().filter(o => o.tile)),
    '621b844f7c12dfb325f609d7611df76c2e4d959ecead60a0bec3bad72f73874f', 'squares');
});
