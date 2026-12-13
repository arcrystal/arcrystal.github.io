import assert from 'node:assert/strict';
import test from 'node:test';
import { openingScreens, openingProgress, openingPose, reelView, slideAngle, slideRadius, slideSize } from '../../../static/site/scene/opening-plan.js';

test('the reel starts on the actual cover, turns smoothly and retraces every pose', () => {
  for (const [w,h] of [[1440,900],[390,844],[2200,900],[844,390]]) {
    const dial=[.75*w,.48*h,Math.min(.195*w,.33*h,316)];
    const path=[];
    for(let i=0;i<=267;i++){
      const pose=reelView(i/1000,w,h,dial);
      const [x,y,zoom,turn]=pose;
      assert.ok(pose.every(Number.isFinite));
      if(i===0) assert.deepEqual([x,y,zoom],[dial[0],dial[1],dial[2]/500]);
      if(i>0){
        const prev=path.at(-1);
        assert.ok(zoom>=prev[2] && zoom/prev[2]<1.04);
        assert.ok(turn<=prev[3] && prev[3]-turn<.019);
        assert.ok(Math.abs(x-prev[0])<.005*w);
      }
      path.push(pose);
    }
    for(let i=267;i>=0;i--) assert.deepEqual(reelView(i/1000,w,h,dial),path[i]);
  }
});

test('the selected slide stays centred through magnification and covers every viewport at the splice', () => {
  for (const [w,h] of [[1440,900],[390,844],[2200,900],[844,390],[320,568]]) {
    const dial=[.5*w,.24*h,Math.min(.31*w,.165*h)];
    for(let i=187;i<=267;i++){
      const [x,y,zoom,turn]=reelView(i/1000,w,h,dial);
      assert.equal(turn,-slideAngle);
      assert.ok(Math.abs(x-w/2)<1e-6);
      assert.ok(Math.abs(y-slideRadius*zoom-h/2)<1e-6);
      if(i===267) assert.ok(slideSize[0]*zoom>w && slideSize[1]*zoom>h);
    }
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
