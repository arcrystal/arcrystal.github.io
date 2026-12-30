import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { orderEase, ORDER_SECONDS } from '../../../static/site/lerp.js';
import { cast, DURATION, pose, view, boardView } from '../../../static/site/scene/order/passage.js';
import { collection } from '../../../static/site/scene/order/pigment.js';

// The reference digests cover the full underwater passage sampled at 60 Hz
// including both endpoints. Use WebGL float precision so native math library
// rounding in the last few bits of a double does not change the fixture.
function motion(sample, pace = orderEase) {
  // Sample each path in 1,200 intervals regardless of playback duration.
  const last = pace === orderEase ? 60 * ORDER_SECONDS : 1200;
  const hash = createHash('sha256');
  for (let frame = 0; frame <= last; frame++) {
    const values = sample(pace(frame / last) * DURATION);
    hash.update(JSON.stringify(values.map(Math.fround)));
  }
  return hash.digest('hex');
}

function camera(layout, pace, lens = boardView) {
  return motion(t => {
    const { eye, right, up, fwd, window } = lens(t, ...layout);
    return [...eye, ...right, ...up, ...fwd, ...window];
  }, pace);
}

// After the queen, the departure points depend on the viewport. Cover
// both crops as well as the growth and travel clocks.
function paths(bodies, pace, layout = desktop) {
  return motion(t => {
    const camera = boardView(t, ...layout);
    return bodies.flatMap(o => {
      const { pos, rot, size, g, f } = pose(o, t, camera);
      return [...pos, ...rot, size, g, f];
    });
  }, pace);
}

const desktop = [1440, 900, [575, 155, 568, 475]];
const phone = [390, 844, [20, 345, 350, 294]];

// Independently sample the world clock and the actual player. A
// retiming can change what the player sees without moving a single
// control point. A change to a physical path should change both.
const linear = u => u;
const pieces = cast().filter(o => !o.tile);
const squares = cast().filter(o => o.tile);

test('the camera follows the original channel through the queen on both layouts', () => {
  const approach = u => u * 8.87 / DURATION;
  for (const layout of [desktop, phone]) assert.equal(camera(layout, approach, view), camera(layout, approach));
  assert.equal(camera(desktop, approach), '690a245d7d3df5eaf53dd83fbd8574907cd9b9dfbccdbc7ac35235032d1b9fed');
  assert.equal(camera(phone, approach), 'f86735ed1b238a00a44ef870c3cd79c1b8fd472b665f60d96f251048a5eef1f1');
});

test('the cast moves from the channel into the live board projection at 60 Hz', () => {
  assert.equal(camera(desktop), '10213d9b044ebdd2719133eedfe96b7005148c342a0135076fef14850a09cebb');
  assert.equal(camera(phone), '6cd514a683714b9c6b0d62cb302467f11f790e53e0703685d9a4291352853998');
  assert.equal(camera(desktop, linear), '4cc2db5549696d29e417d5b0f1c64cb2d202154948c92168e58d928b1df2d9af');
  assert.equal(camera(phone, linear), '62146856c1f3b4c2ce22b1930d4ea27aef7dd779459792217f48b3b47294c513');
});

test('all 96 original paths hold through the queen', () => {
  const approach = u => u * 8.87 / DURATION;
  assert.equal(paths(pieces, approach), 'db953d0d6cd23e7470c43fbd20501fd621835a3de02db6a9d1bd4cd190cbd353');
  assert.equal(paths(squares, approach), '0d9a6db0ddbafe1bc7825e0072121119287346e77c13c171ec2ea62adb1062e0');
  // An early landing can shorten intake and retime a plume long before the climb.
  for (const o of pieces) {
    assert.deepEqual(collection(o), collection({ ...o, land: o.driftEnd }), o.id);
  }
});

test('all 32 pieces and 64 squares retrace their paths through assembly and landing', () => {
  assert.equal(paths(pieces), '1f10f267231612a3445f61e08b0f76878dd48695456f4fb74c92aeec3b312e5d');
  assert.equal(paths(pieces, orderEase, phone), '5ca448fbe1eefda5d2cd9cd2f7c70cd40420e5d6704a7877681ab8678ad54a9b');
  assert.equal(paths(squares), '970d4cb1c512d77a6e1d3b5dd253f767a6c14abe259108c02e186874fe7c785f');
  assert.equal(paths(pieces, linear), 'f5b7e4df792a97eb808906e9960334de61e97a1f430460a5704a7ae470b83653');
  assert.equal(paths(squares, linear), 'b3e42cfd91114743bcd24dd033860cb6c1a3d59653195c4d219584c0e3cecb63');
});
