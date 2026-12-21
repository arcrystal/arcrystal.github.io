import assert from 'node:assert/strict';
import test from 'node:test';
import { openingScreens, openingProgress, openingPose, reelView, sealRadius, ribbonCamera } from '../../../static/site/scene/opening-plan.js';
import { printSketch } from '../../../static/site/cover.js';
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

test('the camera looks down the hollow shaft, then clears the open seam before it closes', () => {
  for (const [w,h] of screens) {
    const dial=[.75*w,.48*h,Math.min(.195*w,.33*h,316)];
    const yaw=[], inside=[];
    for(let i=90;i<=410;i++){
      const {lens:[,d,c,s],aim:[x,y,pitch]}=ribbonCamera(i/1000,w,h,dial);
      yaw.push(Math.atan2(s,c));
      // Invert the two camera rotations to recover the eye in seal radii.
      // Through the opening the lips straddle y = 0. Cross the barrel
      // at its tail, travel towards the point, then exit on the near side.
      const z=d*c*Math.cos(pitch);
      if (z<.68) {
        assert.ok(Math.abs(y+d*Math.sin(pitch))<.05);
        inside.push({phase:i/1000,x:x+d*s*Math.cos(pitch),z});
      }
      if (i>=290) assert.ok(z>1.);
    }
    assert.ok(inside.length>=75 && inside.every(v=>v.phase>=.19 && v.phase<.285));
    assert.ok(inside[0].x>1.2 && inside.at(-1).x<0);
    assert.ok(inside.some(v=>v.z<.15));
    const peak=Math.max(...yaw), turn=yaw.indexOf(peak);
    assert.ok(peak>Math.PI*.46 && peak<Math.PI/2);
    assert.ok(turn+90>=220 && turn+90<=240);
    assert.ok(Math.abs(yaw[0])<1e-6 && Math.abs(yaw.at(-1))<1e-6);
    for(let i=1;i<yaw.length;i++){
      const speed=yaw[i]-yaw[i-1];
      assert.ok(i<=turn ? speed>=-1e-10 : speed<=1e-10);
      // In radians per .001 of opening phase, including both ends of the turn.
      assert.ok(Math.abs(speed)<.023);
      if(i>1) assert.ok(Math.abs(speed-(yaw[i-1]-yaw[i-2]))<.0009);
    }
  }
});

test('the completed lettering clears both edges in portrait and landscape', () => {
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
    assert.ok(Math.abs(length/(h*.6)-(touch ? 7.35 : 10.5)) < 1e-8);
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
    assert.equal(poses[0].train,1);
    assert.equal(poses[0].cover,0);
    assert.equal(poses[0].caption,0);
  });

  test(view + ' the underline becomes the rail before the copy arrives', () => {
    const poses = Array.from({length:1001}, (_, i) => poseAt(length*(1-i/1000)));
    const at = phase => poses.find(pose => pose.phase >= phase);
    assert.equal(at(.077).night,0);
    assert.equal(at(.122).night,1);
    assert.equal(at(.775).sketch,0);
    assert.equal(at(.84).night,1);
    assert.equal(at(.84).shade,1);
    assert.equal(at(.88).night,0);
    assert.ok(at(.86).sketch > 0 && at(.86).sketch < 1);
    assert.equal(at(.88).title,0);
    assert.ok(at(.93).title > .4 && at(.93).title < .8);
    assert.equal(at(.968).title,1);
    assert.equal(at(.99).train,1);
    const width = touch ? 390 : 1440, rect = [width*.2, h*.46, width*.58, width*.348];
    const style = {setProperty: () => {}, removeProperty: () => {}};
    const frame = pose => printSketch(style,pose,null,rect,0,width,h);
    const [x,y,w,ht] = frame(at(.837));
    assert.ok(Math.abs(x+.5*w-.5*width) < 1e-5);
    assert.ok(Math.abs(y+.6*ht-.539*h) < 1e-5);
    assert.deepEqual(frame(at(.95)),rect);
    for (let i=1; i<poses.length; i++) {
      const pose=poses[i], before=poses[i-1];
      assert.equal(pose.title,pose.body);
      if (pose.phase>.74) assert.ok(pose.night<=before.night);
      for (const key of ['title','rail','train','sketch']) assert.ok(pose[key]>=before[key]);
    }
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
  test(view + ' the rail has settled when the header stops a direct link early', () => {
    const padding = 80;
    const lead = (padding + 1)/length;
    const linked = openingPose(1 - padding/length,padding,h,lead,touch);
    assert.equal(linked.phase,1);
    assert.equal(linked.train,1);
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
