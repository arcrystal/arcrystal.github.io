import test from 'node:test';
import assert from 'node:assert/strict';
import { HOLD, holdFor, holdAt, easeFor, folioEase, folioRaw, transitP } from '../../../static/site/lerp.js';
import { paintClock, paintHoldP } from '../../../static/site/scene/paint-plan.js';

const near = (actual, expected, tolerance = 1e-7) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} differs from ${expected}`);

// Original distances from the opening to .32, and from .90 to the end of the glass.
for (const [device, pin, flight, opening, ending, firstDrop] of [
  ['desktop', HOLD.pin, 4, 3.00680273, 1.72080248, -0.04],
  ['touch', HOLD.pinTouch, 2.5, 1.76951023, 1.01269616, -0.01050343],
]) {
  const phone = pin === HOLD.pinTouch, hold = holdFor('folio', pin), ease = easeFor('folio', pin);
  const total = hold.leadIn + hold.pin * pin + hold.leadOut;
  const distance = P => folioRaw(P, pin) * total;

  test(`Outdoors on ${device} leaves paint and glass in place and gives the flight ${flight} screens`, () => {
    near(distance(0.32), opening);
    near(distance(0.76) - distance(0.42), flight);
    near(total - distance(0.90), ending);
    const [first, last] = paintClock(phone);
    near(first, firstDrop);
    near(last, 0.15);
    near(paintHoldP(phone), transitP(ease(hold.leadIn / total)));
    assert.ok(first > paintHoldP(phone));
  });

  test(`Outdoors on ${device} can seek either way through the measured hold`, () => {
    const vh = phone ? 844 : 900, top = 3000, height = (1 + hold.pin * pin) * vh;
    assert.equal(ease(0), 0);
    assert.equal(ease(1), 1);
    let previous = -1;
    for (let i = 0; i <= 700; ++i) {
      const P = -0.2 + i / 500, d = distance(P);
      assert.ok(d > previous);
      previous = d;
      const { p, y } = holdAt(top + (d - hold.leadIn) * vh, top, height, vh, hold.leadIn, hold.leadOut);
      near(transitP(ease(p)), P);
      near(transitP(folioEase(p, pin)), P);
      if (P >= 0.32 && P <= 0.90) assert.equal(y, 0);
    }
    for (const P of [0.90, 0.86, 0.76, 0.59, 0.42, 0.32, 0.15, -0.2]) near(transitP(ease(folioRaw(P, pin))), P);
  });

  test(`Outdoors on ${device} eases into and out of the flight without a speed jump`, () => {
    const h = 0.0001;
    for (const P of [0.32, 0.42, 0.76, 0.90]) {
      const before = distance(P) - distance(P - h), after = distance(P + h) - distance(P);
      near(after / before, 1, 0.005);
    }
  });
}
