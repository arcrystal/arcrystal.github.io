import test from 'node:test';
import assert from 'node:assert/strict';
import { HOLD, holdFor, holdAt, easeFor, folioEase, folioRaw, transitP } from '../../../static/site/lerp.js';
import { PAINT, paintClock, paintHoldP } from '../../../static/site/scene/paint-plan.js';
import { EASEL } from '../../../static/site/scene/easel-plan.js';

const near = (actual, expected, tolerance = 1e-7) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} differs from ${expected}`);

// Distances from the track to .32, and from .90 to the end of the glass.
for (const [device, pin, flight, opening, ending] of [
  ['desktop', HOLD.pin, 3.43218056, 2.82787843, 1.65335040],
  ['touch', HOLD.pinTouch, 2.18611575, 2.39199140, .97133511],
]) {
  const phone = pin === HOLD.pinTouch, hold = holdFor('folio', pin), ease = easeFor('folio', pin);
  const total = hold.leadIn + hold.pin * pin + hold.leadOut;
  const distance = P => folioRaw(P, pin) * total;

  test(`Outdoors on ${device} overlaps the last joint with the first paint and gives the flight ${flight.toFixed(2)} screens`, () => {
    near(distance(0.32), opening);
    near(distance(0.76) - distance(0.42), flight);
    near(total - distance(0.90), ending);
    const [first, last] = paintClock(phone);
    near(first, -.04);
    assert.ok(EASEL.push <= first - PAINT.fall);
    assert.ok(first < EASEL.set && first + PAINT.pinch <= EASEL.set);
    assert.ok(EASEL.set < EASEL.close && EASEL.close < PAINT.heave[0]);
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
    for (const P of [-.115, -.06, .08, .15, 0.32, 0.42, 0.76, .78, .88, 0.90, 1.1, 1.18]) {
      const before = distance(P) - distance(P - h), after = distance(P + h) - distance(P);
      near(after / before, 1, 0.005);
    }
  });
}
