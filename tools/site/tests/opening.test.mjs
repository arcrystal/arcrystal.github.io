import assert from 'node:assert/strict';
import test from 'node:test';
import { openingScreens, openingProgress, openingPose, reelView, sealRadius, ribbonCamera } from '../../../static/site/scene/opening-plan.js';
import { signaturePlan } from '../../../static/site/scene/signature-plan.js';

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

const screens=[[1440,900],[390,844],[2200,900],[844,390],[320,568]];
test('the ribbons start at the size, rotation and position of the actual print', () => {
  for (const [w,h] of screens) {
    const dial=[.5*w,.24*h,Math.min(.31*w,.165*h)],side=Math.min(w,h);
    for(let i=61;i<=85;i++){
      const p=i/1000;
      const [x,y,zoom,turn]=reelView(p,w,h,dial);
      const {lens:[f,d,c,s],aim,frame}=ribbonCamera(p,w,h,dial);
      assert.ok(c===1 && s===0);
      assert.ok(aim[0]===0 && aim[1]===0 && aim[2]===0 && aim[3]===turn);
      assert.ok(Math.abs(x-w/2-frame[0]*side)<1e-6);
      assert.ok(Math.abs(y-h/2-frame[1]*side)<1e-6);
      assert.ok(Math.abs(zoom*sealRadius-side*f/d)<1e-6);
    }
  }
});

test('the camera retraces its close pass and stays continuous as the cloth separates', () => {
  for (const [w,h] of screens) {
    const dial=[.75*w,.48*h,Math.min(.195*w,.33*h,316)];
    const at=i=>ribbonCamera(i/1000,w,h,dial);
    const poses=Array.from({length:489},(_,i)=>at(i));
    for(let i=488;i>=61;i--){
      const {lens:[f,d,c,s],aim:[x,y,pitch,roll]}=at(i);
      assert.deepEqual(at(i),poses[i]);
      assert.ok([f,d,c,s,x,y,pitch,roll].every(Number.isFinite));
      assert.ok(f>1 && d>1 && c>0 && Math.abs(c*c+s*s-1)<1e-12);
      assert.ok(Math.abs(d/poses[i-1].lens[1]-1)<.042);
      assert.ok(Math.abs(roll-poses[i-1].aim[3])<.018);
    }
  }
});

test('the camera turns once to look into the loop and settles on the pen without a snap', () => {
  for (const [w,h] of screens) {
    const dial=[.75*w,.48*h,Math.min(.195*w,.33*h,316)];
    const yaw=[];
    for(let i=90;i<=410;i++){
      const {lens:[,,c,s]}=ribbonCamera(i/1000,w,h,dial);
      yaw.push(Math.atan2(s,c));
    }
    const peak=Math.max(...yaw), turn=yaw.indexOf(peak);
    assert.ok(peak>Math.PI/3 && peak<Math.PI/2);
    assert.ok(yaw.at(-1)<Math.PI/12);
    for(let i=1;i<yaw.length;i++){
      const speed=yaw[i]-yaw[i-1];
      assert.ok(i<=turn ? speed>=-1e-10 : speed<=1e-10);
      // In radians per .001 of opening phase, including both ends of the turn.
      assert.ok(Math.abs(speed)<.02);
      if(i>1) assert.ok(Math.abs(speed-(yaw[i-1]-yaw[i-2]))<.0009);
    }
  }
});

test('the lettering fits on the sheet and clears both edges in portrait and landscape', () => {
  const pen=signaturePlan();
  for (const [w,h] of screens) {
    const {frame:[,,size]}=ribbonCamera(.741,w,h,[w/2,h/2,200]);
    const scale=size*Math.min(w,h);
    for(let i=0;i<pen.length;i+=4) {
      const radius=.009*pen[i+3];
      assert.ok((Math.abs(pen[i])+radius)*scale<.46*w);
      assert.ok((Math.abs(pen[i+1])+radius)*scale<.41*h);
    }
  }
});

for (const [view, touch, h] of [['desktop',false,900],['phone',true,844]]) {
  const length = openingScreens(touch) * h;
  const poseAt = y => openingPose(openingProgress(y,length,0),y,h,0,touch);
  test(view + ' opening gives a tall cover room before the flight', () => {
    assert.ok(Math.abs(length/(h*.6)-(touch ? 8.5 : 12)) < 1e-8);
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
    assert.equal(poses[250].caption,1);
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
    const linked = openingPose(1 - padding/length,padding,h,lead,touch);
    assert.equal(linked.phase,1);
    assert.equal(linked.ink,1);
    assert.equal(linked.body,1);
  });
  test(view + ' keeps the reel, ribbon and pen on their original scroll distances', () => {
    for(let i=0; i<=740; i++) {
      const travelled=h*(touch ? 3.9 : 6)*i/1000;
      const pose=openingPose(travelled/length,length-travelled,h,80/length,touch);
      assert.ok(Math.abs(pose.phase-i/1000)<1e-8);
    }
    for (let i=1; i<=1000; i++) {
      const before=poseAt(length*(1-(i-1)/1000)).phase;
      const after=poseAt(length*(1-i/1000)).phase;
      assert.ok(after>before && after-before<.00131);
    }
  });
}
