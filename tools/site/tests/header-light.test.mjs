import test from 'node:test';
import assert from 'node:assert/strict';
import { easeFor, HOLD, ORDER_SECONDS, transitP } from '../../../static/site/lerp.js';
import { headerLight } from '../../../static/site/scene/header-light.js';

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
  const probe = seconds => headerLight('ink', transitP(seconds/ORDER_SECONDS), false, false);
  assert.equal(probe(.62).strength, 0);
  assert.equal(probe(1.67).shade, 1);
  assert.equal(probe(7.95).shade, 1);
  assert.equal(probe(14.36).shade, 0);
  assert.equal(probe(16).strength, 0);
});
