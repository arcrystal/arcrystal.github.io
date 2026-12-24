import test from 'node:test';
import assert from 'node:assert/strict';
import { galleryLayout } from '../../../static/site/mountain-print.js';
import { leads } from '../../../static/site/scene/order/passage.js';
import { entryRadius, filmOrder } from '../../../static/site/scene/order/prints.js';

const aspects = [4/3, 1.5, .75, 1.6, 4/3, 4/3, 2/3, 1.6, 4/3, 1.6, 1.5, .75];
for (const [w, h] of [[1440, 900], [390, 844], [844, 390]]) {
  test(`${w}×${h} the emulsion flows down each column and reaches the four visible inlets`, () => {
    const prints = galleryLayout(w, h, aspects).map(({ rect: [x, y, width, height] }, id) => ({
      id, x: x + width/2, y: y + height,
    }));
    const paths = filmOrder(prints, w < h);
    const columns = w < h ? 4 : 6;
    assert.equal(new Set(paths.map(p => p.id)).size, 12);
    for (let i = 0; i < paths.length - columns; i++) {
      const { next, dark, y } = paths[i];
      assert.equal(next, paths[i + columns]);
      assert.ok(next.y > y);
      assert.equal(next.dark, dark);
    }
    const feeds = paths.filter(p => p.inlet);
    assert.deepEqual(feeds.map(p => p.inlet), [leads[2], leads[0], leads[1], leads[3]]);
    assert.equal(feeds[1].id, 5);
    assert.equal(feeds[2].id, w < h ? 4 : 7);
  });
}

test('the pigment meets the water from rest and keeps a continuous neck', () => {
  for (const dark of [false, true]) {
    assert.equal(entryRadius(dark, -.1), 0);
    assert.equal(entryRadius(dark, 0), 0);
    assert.ok(entryRadius(dark, .001) < .00002);
    let r = entryRadius(dark, .12);
    for (let i = 13; i <= 180; i++) {
      const next = entryRadius(dark, i / 100);
      assert.ok(next > .02 && next < .07);
      assert.ok(Math.abs(next - r) < .0015);
      r = next;
    }
  }
});
