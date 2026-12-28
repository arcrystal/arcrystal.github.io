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
  // even when the player takes longer to travel through them.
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
  assert.equal(camera(desktop), '5757c3fabfc504a43e634e71b0ccc856e6252e2f78299a10a52ba8b609f1eb69');
  assert.equal(camera(phone), '43e2c198e3bd2a77efe453339e94ed53716ac41ae33dd38c7a63299ec0f7e291');
  assert.equal(camera(desktop, linear), 'e774f485799998f961756b4054accc3623255608bb8ec1cae4c7f6cf09d43098');
  assert.equal(camera(phone, linear), 'ffba466d215110bf17565abce688b4c236579a804f1bec5dcd68cfa39eddd086');
});

test('all 32 pieces and 64 squares retrace their paths through assembly and landing', () => {
  assert.equal(paths(pieces), '8fe7c569f53a6283ff8c58236d9236348a6b981341140d145b20283cca91f640');
  assert.equal(paths(squares), '30d4675f08f0d85ff504bd7d9fa8f1fba84beff8f87f0247d06c78bc04fae275');
  assert.equal(paths(pieces, linear), '1946f4075b51454a8d11fa92b8bf0f6cd30071797d4c9ee950e72a9580189eec');
  assert.equal(paths(squares, linear), '03ad8b1056b3500c7d88c6a6ce1239e31fc061ffd81a078ff994eebfa93ba52b');
});
