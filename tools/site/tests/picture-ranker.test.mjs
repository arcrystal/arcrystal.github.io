import test from 'node:test';
import assert from 'node:assert/strict';
import { matchup, session } from '../../../image portfolio/page/ranker.js';

test('all photographs enter the draw and the final three are distinct', () => {
  for (let n = 4; n <= 65; n++) {
    const ids = Array.from({length: n}, (_, i) => i);
    const game = session(ids);
    const faced = new Set(), pairs = new Set();
    for (let i = 0; i < n; i++) {
      const { pair } = matchup(game);
      assert.equal(pair.length, 2);
      assert.notEqual(pair[0], pair[1]);
      pair.forEach(id => faced.add(id));
      pairs.add([...pair].sort().join('-'));
      game.picks.push(pair[0] < pair[1] ? 0 : 1);
    }
    const { results } = matchup(game);
    assert.deepEqual(faced, new Set(ids));
    assert.equal(pairs.size, n);
    assert.equal(results[0], 0);
    assert.equal(new Set(results).size, 3);
  }
});

test('the semifinal losers play for third before the final, with exact undo and resume', () => {
  const game = { order: ['A', 'B', 'C', 'D'], picks: [0, 1] };
  assert.deepEqual(matchup(game), { stage: 'Third place', pair: ['B', 'C'] });
  game.picks.push(1);
  const final = matchup(game);
  assert.deepEqual(final, { stage: 'Final', pair: ['A', 'D'] });
  game.picks.push(1);
  const restored = session(game.order, JSON.parse(JSON.stringify(game)));
  assert.deepEqual(matchup(restored).results, ['D', 'A', 'C']);
  restored.picks.pop();
  assert.deepEqual(matchup(restored), final);
});

test('a changed album or an invalid saved vote starts a fresh draw', () => {
  const order = ['A', 'B', 'C', 'D'];
  for (const old of [
    {order, picks: [2]}, {order, picks: [1, 1, 1, 1, 1]},
    {order: ['A', 'A', 'C', 'D'], picks: [1]}, {order: ['A', 'B', 'C', 'X'], picks: [1]},
  ]) {
    const fresh = session(order, old);
    assert.deepEqual(new Set(fresh.order), new Set(order));
    assert.deepEqual(fresh.picks, []);
  }
});
