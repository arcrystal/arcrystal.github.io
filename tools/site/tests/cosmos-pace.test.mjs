import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HOLD, HELD, holdAt, holdFor, easeFor, holdEase, cosmosEase, cosmosRaw, cosmosStorm, transitP,
} from '../../../static/site/lerp.js';

const near = (x, y, error = 1e-7) => assert.ok(Math.abs(x - y) <= error, `${x} differs from ${y}`);

for (const [device, pin, seconds, height, extra] of [
  ['desktop', HOLD.pin, 8, 900, .30],
  ['touch', HOLD.pinTouch, 6, 844, .46],
]) {
  const config = holdFor('cosmos', pin), ease = easeFor('cosmos', pin);
  const total = config.leadIn + pin * config.pin + config.leadOut;
  const distance = P => cosmosRaw(P, pin) * total;

  test(`Science on ${device} spends the extra scroll in the full cube storm`, () => {
    near(total / .6, seconds);
    near(config.leadIn, .95);
    near(config.leadOut, .75);
    assert.equal(HELD.cosmos, undefined);
    const original = .95 + 1.6 * pin + .75;
    for (let i = 0; i <= 500; i++) {
      const raw = i / 500, P = transitP(holdEase(raw));
      const added = distance(P) - raw * original;
      if (P <= .09) near(added, 0);
      if (P >= .69) near(added, extra);
      near(added, cosmosStorm(P) * extra);
    }
  });

  test(`Science on ${device} seeks forward and backward from first lift to the departing wind`, () => {
    const top = 3000, span = height * (1 + pin * config.pin);
    assert.equal(ease(0), 0);
    assert.equal(ease(1), 1);
    for (let i = 0; i <= 2000; i++) {
      const time = Math.min(i, 2000 - i) / 1000, P = transitP(time);
      const sy = top + (distance(P) - config.leadIn) * height;
      const held = holdAt(sy, top, span, height, config.leadIn, config.leadOut);
      near(ease(held.p), time);
      near(cosmosEase(held.p, pin), time);
      if (P >= .09 && P <= .69) near(held.y, 0);
      if (time === 1) near(held.y, -.75 * height);
    }
  });

  test(`Science on ${device} eases continuously into the extra turns and back to the original exit`, () => {
    const step = 1e-5;
    for (const P of [.09, .22, .56, .69]) {
      const left = distance(P) - distance(P - step), right = distance(P + step) - distance(P);
      near(right / left, 1, 1e-4);
    }
    let previous = -1;
    for (let i = 0; i <= 1400; i++) {
      const P = i / 1000 - .2;
      assert.ok(distance(P) > previous);
      previous = distance(P);
    }
  });
}

test('the storm adds one smooth phase, confined to the full-height swarm', () => {
  for (const x of [-.2, -.1, 0, .09]) assert.equal(cosmosStorm(x), 0);
  for (const x of [.69, .86, 1, 1.2]) assert.equal(cosmosStorm(x), 1);
  near(cosmosStorm(.39), .5);
  let previous = 0;
  for (let i = 1; i <= 600; ++i) {
    const P = .09 + i / 1000, s = cosmosStorm(P);
    assert.ok(s > previous && s <= 1);
    if (P > .22 && P <= .56) near(s - previous, .001 / .47);
    previous = s;
  }
});
