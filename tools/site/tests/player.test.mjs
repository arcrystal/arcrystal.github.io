import test from 'node:test';
import assert from 'node:assert/strict';
import { chapterAt, playbackDistance } from '../../../static/site/player.js';

test('playback preserves real-time pace but never skips a shot after a stall', () => {
  for (const hz of [24, 30, 60, 90, 120, 144]) {
    const frame = playbackDistance(1000 / hz, 900);
    assert.ok(Math.abs(frame * hz - 540) < 1e-8);
  }
  assert.equal(playbackDistance(0, 900), 0);
  assert.equal(playbackDistance(6800, 900), playbackDistance(1000 / 24, 900));
});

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

test('the tour stops on the composition once, including the adjacent print and ink frames', async () => {
  const {landingBetween}=await import('../../../static/site/player.js');
  const list=[{end:900,rest:900},{end:1800,rest:1999.9},{end:2900,rest:2900},{start:2900,end:4400,rest:4400}];
  assert.equal(landingBetween([{ end: 900 }],880,910),null,'plain sections have no reading stop');
  assert.equal(landingBetween(list,880,910),900);
  assert.equal(landingBetween(list,900,910),null);
  assert.equal(landingBetween(list,1792,1810),null);
  assert.equal(landingBetween(list,1988,2001),2000);
  assert.equal(landingBetween(list,2898,2900),2900);
  assert.equal(landingBetween(list,2900,2909),null);
});
