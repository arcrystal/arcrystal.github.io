import assert from 'node:assert/strict';
import test from 'node:test';
import { formation, maySet, maySeal, setFraction } from '../../../static/site/scene/order/condensation.js';
import { currents } from '../../../static/site/scene/order/currents.js';
import { cast, DURATION, pose, view } from '../../../static/site/scene/order/passage.js';
import { ORDER_SECONDS } from '../../../static/site/lerp.js';

const bodies = cast();
const pieces = bodies.filter(o => !o.tile);
const at = (o, t) => formation(o, t, pose(o, t).g);
const shot = (id, seconds) => at(pieces.find(o => o.id === id), seconds * DURATION / ORDER_SECONDS);

test('all 32 pieces gather continuously, stay set and arrive solid on the existing clock', () => {
  assert.equal(pieces.length, 32);
  let landing = 0;
  for (const o of bodies) {
    let previous = 0;
    for (let frame = 0; frame <= 900; frame++) {
      const t = DURATION * frame / 900;
      const g = at(o,t);
      assert.ok(g >= previous && g <= 1 && g - previous < .025, o.id + ' at ' + t);
      if (o.tile) assert.equal(g, pose(o,t).g);
      if (t <= o.start) assert.equal(g, 0);
      if (t >= o.land) assert.equal(g, 1);
      previous = g;
    }
    if (!o.tile && at(o,o.leave) < 1) landing++;
    assert.equal(at(o,o.land), 1);
  }
  assert.ok(landing > 2 && landing < 32);
});

test('the close passes have distinct amounts of liquid left', () => {
  assert.equal(maySet(shot('g1', 4.08)), false);
  const knight = shot('g1', 4.78), rook = shot('h8', 4.78);
  assert.ok(knight > .6 && maySet(knight) && !maySeal(knight));
  assert.ok(rook < .5 && !maySet(rook));
  assert.ok(shot('h8', 5.56) > knight && shot('h8', 6.32) < 1);
  for (const id of ['e2','g1','h8','f1','d8','c7']) assert.equal(shot(id, 9.53), 1);
  for (const id of ['c8','e1']) {
    const rise = shot(id, 9.53);
    assert.ok(maySeal(rise) && setFraction(rise,[1,1,1]) < 1);
    assert.ok(shot(id,10.1) > rise && shot(id,10.1) < 1);
  }
});

test('crossing streams harden before cavities and a reverse seek restores the same pocket', () => {
  const dense = [-1,-1,-1], neck = [.52,-.86,.29], hollow = [1,1,1];
  const result = g => [dense,neck,hollow].map(point => setFraction(g,point));
  const forward = Array.from({length:1001}, (_,i) => result(i/1000));
  for (let i=1000; i>=0; i--) {
    const g=i/1000, [crest,mid,last] = forward[i];
    assert.ok(crest >= mid && mid >= last);
    assert.equal(maySet(g), crest>0);
    assert.equal(maySeal(g), crest>=.999);
    if (i) assert.ok(forward[i].every((v,j) => v>=forward[i-1][j]));
    assert.deepEqual(result(g), forward[i]);
  }
  assert.deepEqual(forward[0], [0,0,0]);
  assert.deepEqual(forward.at(-1), [1,1,1]);
  const direct = result(.76);
  assert.equal(direct[0], 1);
  assert.ok(direct[1] > 0 && direct[1] < 1);
  assert.equal(direct[2], 0);
  assert.deepEqual(direct, forward[760]);
});

test('each first current starts at its own moving cap on the way down and back', () => {
  const flow = currents(bodies);
  const shots = [2.12, 2.36, 2.68, 2.85];
  for (const o of bodies.filter(o => o.star && (o.id === 'e5' || o.id === 'e2'))) {
    const sample = t => {
      const camera = view(t,1440,900,[575,155,568,475]);
      flow.prepare(t,camera,1440,900);
      flow.supply(o,pose(o,t),t,[]);
      const { wash, jets } = flow.buffers();
      // Six skins per stream. Their tip and the first section of
      // travelling wash share a position, but have different tangents.
      const first = o.black ? 0 : 6*16;
      const tip = jets.slice(first+12, first+15);
      let joined = false;
      for (let i=0; i<wash.length; i+=16) {
        if (wash[i+15] !== 1.5 || wash[i+8] !== +o.black) continue;
        if (tip.every((v,j) => Math.abs(wash[i+j]-v)<1e-5)) joined = true;
      }
      assert.ok(joined, o.id + ' follows the plume at ' + t);
      return wash;
    };
    const forward = shots.map(sample);
    for (let i=shots.length-1; i>=0; i--) assert.deepEqual(sample(shots[i]),forward[i]);
  }
});
