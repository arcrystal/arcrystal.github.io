import test from 'node:test';
import assert from 'node:assert/strict';
import { EASEL, easelPose } from '../../../static/site/scene/easel-plan.js';
import { TRACK, trackFrame, trackToWorld } from '../../../static/site/scene/track-plan.js';

const near = (a,b) => assert.ok(Math.abs(a-b)<.001, `${a} differs from ${b}`);
const screens = [
  [320,568,[0,167,320,200]],
  [390,844,[0,240,390,243.75]],
  [844,390,[446,70,273,170]],
  [1280,800,[174,181,912,684]],
  [1920,1080,[464,207,992,744]],
];
const piece = (pose,i) => pose.slice(16+8*i,24+8*i);

test('the four turns and five straights meet at the original lane boundaries in CSS pixels', () => {
  for (const [w,h,card] of screens) {
    const pose = easelPose(w,h,card,EASEL.start), frame = trackFrame(w,h,card,1.2);
    const [cx,cy,roll,squash] = pose;
    function check(x,y,X,Y) {
      const [px,py] = trackToWorld([X,Y],frame);
      near(cx*w + h*(Math.cos(roll)*x - Math.sin(roll)*y*squash),px);
      near(cy*h + h*(Math.sin(roll)*x + Math.cos(roll)*y*squash),py);
    }
    const {inner,lane,straight} = TRACK;
    check(pose[8],0,straight+inner,0);
    check(0,pose[9],0,inner);
    for(const [i,side,lo,hi] of [[0,-1,0,3],[1,-1,3,6],[8,-1,6,8],[7,1,0,5],[6,1,5,8]]) {
      const [x,y,L,B] = piece(pose,i);
      check(x-L,y-side*B,-straight,side*(inner+lo*lane));
      check(x+L,y+side*B,straight,side*(inner+hi*lane));
    }
    for(const [i,side,lo,hi] of [[2,-1,0,6],[3,1,0,6],[4,-1,6,8],[5,1,6,8]]) {
      const [x,y,L,B,,,phi] = piece(pose,i);
      const r=L/phi;
      // Apex and both tangencies. Test the bends at scales other than
      // one height per unit to catch a second accidental scale factor.
      check(x+side*B,y,side*(straight+inner+hi*lane),0);
      for (const end of [-1,1]) check(x-side*r,y+end*(r-B),side*straight,end*(inner+lo*lane));
    }
  }
});

test('each timber unrolls continuously and seeks back to the same pose', () => {
  for (const [w,h,card] of screens) {
    const sample = i => easelPose(w,h,card,EASEL.start+i*(EASEL.set-EASEL.start)/200);
    const samples=Array.from({length:201},(_,i)=>sample(i));
    for (let i=200;i>0;i--) {
      const pose=sample(i);
      assert.deepEqual(pose,samples[i]);
      assert.ok(pose.every(Number.isFinite));
      for(let j=0;j<EASEL.parts;j++) {
        const [x,y,L,B,,,phi]=piece(pose,j), previous=piece(samples[i-1],j);
        assert.ok(L>0 && B>0);
        assert.ok(phi<=previous[6] && phi>=0);
        assert.ok(Math.hypot(x-previous[0],y-previous[1]) < .016);
        if(i===200) near(phi,0);
      }
    }
  }
});

test('the canvas turns over, fills the viewport and matches the aerial projection', () => {
  for(const [w,h,card] of screens) {
    const pose=easelPose(w,h,card,EASEL.close);
    const [x,y,roll,squash,zoom,keystone,,,width,height,,,turn,lift,finalZoom]=pose;
    near(turn,Math.PI); near(lift,0);
    near(x,.5); near(y,.5); near(roll,0); near(keystone,0); near(squash,1);
    near(zoom,finalZoom);
    assert.ok(width*zoom*h > w*.53 && height*zoom > .53);
  }
});

test('the raised stripe stays continuous through the pull and the linen turns once', () => {
  for (const [w,h,card] of screens) {
    let last = 0;
    for (let i=0;i<=100;i++) {
      const t=i/100;
      const pose=easelPose(w,h,card,EASEL.start+t*(EASEL.set-EASEL.start));
      assert.ok(pose[12]>=last && pose[12]<=Math.fround(Math.PI));
      last=pose[12];
      if(t>.17) continue;
      const [inner,middle,outer]=[0,1,8].map(j=>piece(pose,j));
      near(inner[1]-inner[3],middle[1]+middle[3]);
      near(middle[1]-middle[3],outer[1]+outer[3]);
      const x=b=>b[0]+b[2]*TRACK.start/TRACK.straight;
      near(x(inner),x(middle)); near(x(middle),x(outer));
      if(i===17) assert.ok(outer[3] > 1.20 * TRACK.lane*pose[15]);
    }
  }
});
