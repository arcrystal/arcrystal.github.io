// Verify the landing and its offline diagram against the authoritative chess
// replay, including early seeks and a browser tab falling asleep mid-move.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { scotchFrame } from '../../../static/site/previews.js';
import { squareOf, TYPES, PLIES } from '../../../static/site/scene/staunton.js';
import { readGame } from '../../../chess/page/lib/pgn.js';
import { OPENINGS } from '../../../chess/page/lib/openings.js';
import { D4, rememberScotch, sendScotch, takeScotch } from '../../../chess/page/lib/scotch.js';

const file = path => readFileSync(new URL('../../../chess/page/' + path, import.meta.url), 'utf8');
const { preview } = JSON.parse(file('meta.json'));
const game = readGame(OPENINGS.find(o => o.key === 'scotch').line);
const squares = frame => Object.fromEntries(frame.position.slots.filter(s => s.melt < 2)
  .map(s => [squareOf(s.file, s.rank), (s.black ? 'b' : 'w') + TYPES[s.type]]));

test('the question on paper, in 3D and in the local replay is the same position', () => {
  assert.equal(preview.fen, game.fens[D4].split(' ')[0]);
  assert.equal(game.fens[D4].split(' ')[1], 'b');
  assert.deepEqual(preview.plies.map(move => move.join('')), PLIES);
  const source = file('content.html').split('id="opening-scotch"')[1].split('</article>')[0];
  const uses = source.matchAll(/<use href="[^"]+#(\w\w)" x="(\d+)" y="(\d+)"/g);
  const diagram = Object.fromEntries([...uses].map(([, code, x, y]) => [squareOf(x / 45, 8 - y / 45), code]));
  assert.deepEqual(diagram, game.boards[D4]);
  for (let index = 0; index <= PLIES.length; index++) {
    const frame = scotchFrame(PLIES, 0, index, Infinity);
    assert.equal(frame.index, index);
    assert.deepEqual(squares(frame), game.boards[index]);
  }
});

test('the board starts intact, plays once, then waits for a deliberate reply', () => {
  assert.deepEqual(squares(scotchFrame(PLIES, 0, D4, 0)), game.boards[0]);
  for (const [start, end] of [[0, D4], [D4, 7]]) {
    const steps = new Set();
    for (let ms = 0; ms < 3300; ms += 15) steps.add(scotchFrame(PLIES, start, end, ms).index);
    assert.deepEqual([...steps], Array.from({ length: end - start + 1 }, (_, i) => start + i));
    const idle = scotchFrame(PLIES, start, end, 3300);
    assert.ok(idle.done);
    assert.deepEqual(squares(idle), game.boards[end]);
    assert.deepEqual(scotchFrame(PLIES, start, end, 300000), idle);
    assert.equal(idle.position.marks.to, 'd4');
  }
});

test('only the explicit link transfers a position and history keeps independent entries', () => {
  globalThis.location = { hash: '#opening-scotch' };
  globalThis.history = { state: { summit: 'Hale', y: 75 }, replaceState(s) { this.state = s; } };
  try {
    sendScotch({ hash: '#opening-scotch' }, 7);
    const previous = history.state;
    assert.equal(previous.summit, 'Hale');
    assert.equal(previous.y, 75);
    history.state = { y: 0 };
    assert.deepEqual(takeScotch(), { index: 7, flipped: false });
    assert.equal(takeScotch(), null);
    rememberScotch(4, true);
    assert.deepEqual(takeScotch(), { index: 4, flipped: true });
    history.state = previous;
    assert.deepEqual(takeScotch(), { index: 7, flipped: false });
    sendScotch({ hash: '' }, 5);
    history.state = null;
    assert.equal(takeScotch(), null);
  } finally {
    delete globalThis.location;
    delete globalThis.history;
  }
});
