import assert from 'node:assert/strict';
import test from 'node:test';
import { openingScreens, openingProgress, openingPose, palaceView } from '../../../static/site/scene/opening-plan.js';
import { palaceMesh } from '../../../static/site/scene/palace-mesh.js';

test('the flight keeps the sun above the pool, advances smoothly and retraces the same view', () => {
  for (const [w,h] of [[1440,900],[390,844],[2200,900],[844,390]]) {
    const path = [];
    for (let i=302; i<=893; i++) {
      const view = palaceView(i/1000,w,h);
      const { eye:[x,y,z,horizon], lens:[focal,squeeze,sx,sy], radius } = view;
      assert.ok(Math.abs(x) < .58 && y >= .689 && y < 1.54);
      assert.ok(radius > 0 && sy > radius && sy + radius < horizon && horizon < h);
      assert.ok(sx > radius && sx + radius < w && focal > 0 && squeeze > 0);
      if (path.length) {
        const prev = path.at(-1).eye;
        assert.ok(z-prev[2] > .062 && z-prev[2] < .093);
        assert.ok(Math.abs(x-prev[0]) < .011 && Math.abs(y-prev[1]) < .006);
      }
      path.push(view);
    }
    for (let i=893; i>=302; i--) assert.deepEqual(palaceView(i/1000,w,h), path[i-302]);
  }
});

test('the instanced palace has complete draw ranges, valid normals and no geometry below the mirror', () => {
  const { vertices, bay, sides, courtyard } = palaceMesh();
  for (const count of [bay,sides,courtyard]) assert.ok(count > 0 && count % 6 === 0);
  assert.equal(vertices.length, 9*(bay+sides+courtyard));
  assert.ok(vertices.every(Number.isFinite));
  for (let i=0; i<vertices.length; i+=9) {
    assert.ok(vertices[i+1] >= 0);
    assert.ok(Math.abs(Math.hypot(vertices[i+3],vertices[i+4],vertices[i+5])-1) < 1e-6);
    const material = vertices[i+8];
    assert.ok(Number.isInteger(material) && material >= 0 && material <= 8);
  }
});

for (const [view, touch, h] of [['desktop',false,900],['phone',true,844]]) {
  const length = openingScreens(touch) * h;
  const poseAt = y => openingPose(openingProgress(y,length,0),y,h);
  test(view + ' opening gives a tall cover room before the flight', () => {
    assert.equal(length/(h*.6), touch ? 6.5 : 10);
    for (const excess of [0,100,320]) {
      const top = length+excess;
      assert.equal(openingProgress(top,top,excess),0);
      assert.equal(openingProgress(length,top,excess),0);
      assert.equal(openingProgress(length/2,top,excess),.5);
      assert.equal(openingProgress(-h,top,excess),1);
    }
  });

  test(view + ' opening can be sought in either direction', () => {
    const poses = Array.from({length:501}, (_, i) => poseAt(i*length/500));
    for (let i=500; i>=0; i--) {
      const actual = poseAt(i*length/500);
      assert.deepEqual(actual, poses[i]);
      for (const [k,v] of Object.entries(actual)) {
        assert.ok(Number.isFinite(v));
        if (k !== 'shift') assert.ok(v >= 0 && v <= 1);
      }
    }
    assert.equal(poses[500].cover,1);
    assert.equal(poses[500].body,0);
    assert.ok(poses[440].night > .36);
    assert.equal(poses[215].night,1);
    assert.equal(poses[215].caption,1);
    assert.equal(poses[215].title,0);
    assert.equal(poses[0].body,1);
    assert.equal(poses[0].ink,1);
    assert.equal(poses[0].cover,0);
    assert.equal(poses[0].caption,0);
  });

  test(view + ' About rises continuously and releases at the natural scrolling speed', () => {
    let previous = Infinity;
    for (let y=Math.round(length); y>=-h; y--) {
      const position = y + poseAt(y).shift;
      assert.ok(position < previous, 'About reversed at '+y);
      if (y <= 0) assert.equal(position, y);
      if (y > 0 && y < .12*length) assert.ok(position < .07*h);
      previous = position;
    }
    assert.ok(Math.abs(poseAt(.001).shift) < 1e-7);
  });
  test(view + ' dates are readable when the header stops a direct link early', () => {
    const padding = 80;
    const lead = (padding + 1)/length;
    const linked = openingPose(1 - padding/length,padding,h,lead);
    assert.equal(linked.phase,1);
    assert.equal(linked.ink,1);
    assert.equal(linked.body,1);
    assert.equal(openingPose(.58,length*.42,h,lead).phase,.58);
  });
}
