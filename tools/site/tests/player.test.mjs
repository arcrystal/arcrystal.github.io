import test from 'node:test';
import assert from 'node:assert/strict';
import { ORDER_SCREENS, ORDER_SECONDS } from '../../../static/site/lerp.js';
import { chapterAt, playbackDistance, timedEntryBetween } from '../../../static/site/player.js';

test('playback preserves real-time pace but never skips a shot after a stall', () => {
  for (const hz of [24, 30, 60, 90, 120, 144]) {
    const frame = playbackDistance(1000 / hz, 900);
    assert.ok(Math.abs(frame * hz - 540) < 1e-8);
  }
  assert.equal(playbackDistance(0, 900), 0);
  assert.equal(playbackDistance(6800, 900), playbackDistance(1000 / 24, 900));
});

test('a timed chapter traverses its measured span, including the board lift', () => {
  for (const height of [390, 844, 900]) for (const shift of [0, 121]) {
    const span = Math.round(ORDER_SCREENS * height) + shift;
    const track = { start: 572.5, end: 572.5 + span, seconds: ORDER_SECONDS };
    for (const hz of [24, 60, 120]) {
      const distance = playbackDistance(1000 / hz, height, track);
      assert.ok(Math.abs(distance * hz * track.seconds - span) < 1e-8);
      assert.equal(playbackDistance(500, height, track), playbackDistance(1000 / 24, height, track));
    }
  }
});

const chapters = [
  { start: 50, end: 1000 },
  { start: 1300.4, end: 2500 },
  { start: 2500, end: 6100 },
];

test('a timed shot can wait at the gallery before either a short or long step past its start', () => {
  for (const fraction of [0, .16, .5, .84]) {
    const start = 2500 + fraction;
    const list = [...chapters.slice(0, 2), { ...chapters[2], start, seconds: ORDER_SECONDS }];
    const entry = Math.round(start);
    assert.equal(timedEntryBetween(list, 1280, 1320), -1, 'plain chapter');
    assert.equal(timedEntryBetween(list, 2440, entry), -1, 'allowed to reach the live photographs');
    assert.equal(timedEntryBetween(list, entry, entry + 1), 2);
    assert.equal(timedEntryBetween(list, Math.ceil(start), 2505), 2, 'release from a reading stop');
    assert.equal(timedEntryBetween(list, 2494, 2511), 2, 'one frame crosses the join');
    assert.equal(timedEntryBetween(list, 2506, 2514), -1, 'already in the water');
    assert.equal(timedEntryBetween(list, 2506, 2494), -1, 'reverse');
  }
});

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
