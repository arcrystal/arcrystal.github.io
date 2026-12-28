import test from 'node:test';
import assert from 'node:assert/strict';
import { easeFor, HOLD, orderEase, ORDER_SECONDS, transitP } from '../../../static/site/lerp.js';
import { headerLight, trackLight } from '../../../static/site/scene/header-light.js';

const scenes = ['cosmos', 'glass', 'folio', 'darkroom', 'ink'];

for (const touch of [false, true]) {
  const pin = touch ? HOLD.pinTouch : HOLD.pin;
  const layout = touch ? 'portrait' : 'desktop';
  test(layout + ' header light is continuous, reversible and clear of the live sections', () => {
    for (const scene of scenes) {
      const ease = easeFor(scene, pin);
      for (const night of [false, true]) {
        const sample = i => headerLight(scene, transitP(ease(i/1000)), night, touch);
        const states = Array.from({length:1001}, (_, i) => sample(i));
        assert.equal(states[0].strength, 0, scene);
        assert.equal(states.at(-1).strength, 0, scene);
        for (let i=1000; i>0; i--) {
          const { strength, shade } = states[i];
          assert.ok(strength >= 0 && strength <= 1 && shade >= 0 && shade <= 1, scene);
          assert.deepEqual(sample(i), states[i]);
          if (night) assert.equal(shade, 1, scene);
          // The background under the words has its own falloff, even
          // on the exact frame that lettering changes polarity.
          assert.ok(Math.abs(shade-states[i-1].shade) < .25, scene + ' at ' + i);
        }
      }
    }
  });
}

test('the gallery gives way to pale lettering over the ink, then dark lettering over the sand', () => {
  const probe = seconds => headerLight('ink', transitP(orderEase(seconds/ORDER_SECONDS)), false, false);
  assert.equal(probe(.55).strength, 0);
  assert.ok(probe(1.13).strength > .2 && probe(1.13).shade === 0);
  assert.ok(probe(1.53).shade > .5, 'pale type before entering the water');
  assert.equal(probe(2.12).shade, 1);
  assert.equal(probe(7.95).shade, 1);
  assert.equal(probe(ORDER_SECONDS - 2.4).shade, 0);
  assert.equal(probe(ORDER_SECONDS).strength, 0);
});

test('the lettering is held clear of the running track from its first touch until its lanes are timber', () => {
  const H = 64, tall = 586;
  for (const night of [false, true]) {
    const full = night ? .5 : .86, at = (top, easel = null) => trackLight(top, top + tall, H, easel, night);
    assert.equal(at(H + 60), 0, 'clear below the navigation');
    assert.ok(Math.abs(at(-20) - full) < 1e-9, 'under it');
    assert.equal(at(-tall - 40), 0, 'gone above it');
    assert.ok(Math.abs(at(-tall, -.2) - full) < 1e-9 && at(-tall, -.03) === 0, "held on Outdoors' clock");
    for (let top = H + 60; top > -tall - 40; top -= 4) assert.ok(Math.abs(at(top) - at(top - 4)) < .12, 'no jump');
  }
});
