import assert from 'node:assert/strict';
import test from 'node:test';
import { openingScreens, openingProgress, openingPose, reelView, sealRadius, lakeCamera } from '../../../static/site/scene/opening-plan.js';
import { fingerprintPlan } from '../../../static/site/scene/fingerprint-plan.js';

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
        assert.ok(Math.abs(turn-prev[3])<.019);
        assert.ok(Math.abs(x-prev[0])<.005*w);
      }
      path.push(pose);
    }
    for(let i=267;i>=0;i--) assert.deepEqual(reelView(i/1000,w,h,dial),path[i]);
  }
});

test('the reel centre stays on axis and the seal covers every corner at the splice', () => {
  for (const [w,h] of [[1440,900],[390,844],[2200,900],[844,390],[320,568]]) {
    const dial=[.5*w,.24*h,Math.min(.31*w,.165*h)];
    for(let i=154;i<=216;i++){
      const [x,y,zoom,turn]=reelView(i/1000,w,h,dial);
      assert.ok(Math.abs(turn)<1e-10);
      assert.ok(Math.abs(x-w/2)<1e-6);
      assert.ok(Math.abs(y-h/2)<1e-6);
      if(i===216) assert.ok((sealRadius-3)*zoom>Math.hypot(w,h)/2);
    }
  }
});

test('the moving lake and its lifting ridges agree on the point of impact and the water plane', () => {
  for (const [w,h] of [[1440,900],[390,844],[2200,900],[844,390],[320,568]]) {
    for(let i=410;i<=775;i++){
      const p=i/1000;
      const {lens:[f,d,c,s],aim:[x,y,yaw,roll]}=lakeCamera(p,w,h);
      assert.ok([f,d,c,s,x,y,yaw,roll].every(Number.isFinite));
      assert.ok(f>0 && d>0 && c>0 && Math.abs(c*c+s*s-1)<1e-12);
      // Project a point on the rotated lake (before screen roll) and
      // reconstruct it with the inverse used for the reflected sky.
      for (const [a,b] of [[0,0],[-.31,.4],[.2,-.64]]) {
        const u=f*a/(d-s*b), v=f*b*c/(d-s*b);
        assert.ok(Math.abs(d*u*c/(c*f+v*s)-a)<1e-10);
        assert.ok(Math.abs(d*v/(c*f+v*s)-b)<1e-10);
      }
    }
  }
});

test('the entire print fits overhead before the paper arrives', () => {
  const print=fingerprintPlan();
  for (const [w,h] of [[1440,900],[390,844],[2200,900],[844,390],[320,568]]) {
    const {lens:[f,d,c,s],aim:[x,y,yaw]}=lakeCamera(.724,w,h);
    for(let i=0;i<print.length;i+=4) {
      const u=Math.cos(yaw)*print[i]-Math.sin(yaw)*print[i+1];
      const v=Math.sin(yaw)*print[i]+Math.cos(yaw)*print[i+1];
      const scale=f/(d-v*s);
      assert.ok(Math.abs(x+u*scale)*Math.min(w,h)<.46*w);
      assert.ok(Math.abs(y+v*c*scale)*Math.min(w,h)<.46*h);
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
