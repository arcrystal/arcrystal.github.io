import test from 'node:test';
import assert from 'node:assert/strict';
import { chapterAt } from '../../../static/site/player.js';

const chapters = [
  { start: 50, end: 1000 },
  { start: 1300.4, end: 2500 },
  { start: 2500, end: 6100 },
];

test('chapter progress follows scroll until each landing, including reverse seeks', () => {
  assert.deepEqual(chapterAt(chapters, 0), { index: 0, progress: 0 });
  assert.deepEqual(chapterAt(chapters, 525), { index: 0, progress: .5 });
  assert.deepEqual(chapterAt(chapters, 1100), { index: 0, progress: 1 });
  assert.deepEqual(chapterAt(chapters, 7150), { index: 2, progress: 1 });
  assert.deepEqual(chapterAt(chapters, 2500), { index: 2, progress: 0 });
  assert.deepEqual(chapterAt(chapters, 1300), { index: 1, progress: 0 });
  assert.deepEqual(chapterAt(chapters, 1299), { index: 0, progress: 1 });
});
