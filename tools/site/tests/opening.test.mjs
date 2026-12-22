import assert from 'node:assert/strict';
import test from 'node:test';
import { openingScreens, openingProgress, openingPose, openingPhase } from '../../../static/site/scene/opening-plan.js';
import { printSketch } from '../../../static/site/cover.js';
import {beadAt,descent,gradient,height,lens,levelY,params,plate,CRITICAL,S,PERIOD,ridgePairs,cancellation} from '../../../static/site/scene/fit-plan.js';

test('the sample starts on the saddle and follows the negative gradient to a minimum',()=>{
  const path=descent(),start=path[0],finish=path.at(-1);
  assert.deepEqual(start,[-1,0]);
  for(const v of [start,finish])assert.ok(Math.hypot(...gradient(...v))<1e-8);
  for(let i=0;i<20;i++){
    const a=Math.PI*i/10;
    assert.ok(height(finish[0]+.001*Math.cos(a),finish[1]+.001*Math.sin(a))>height(...finish));
  }
  assert.ok(height(-1,.001)>height(...start));
  assert.ok(height(-.999,.00068)<height(...start));
  const length=([x,y],i)=>Math.hypot(x-path[i][0],y-path[i][1]);
  const lengths=path.slice(1).map(length);
  assert.ok(Math.max(...lengths)/Math.min(...lengths)<1.002);
  for(let i=1;i<path.length;i++)assert.ok(height(...path[i])<height(...path[i-1]));
  assert.deepEqual(beadAt(0).slice(0,2),start);
  assert.ok(Math.hypot(...gradient(...beadAt(.66).slice(0,2),params(.66)))<1e-6);
});
test('surface derivatives agree with finite differences through the change in topology',()=>{
  for(let x=-1.7;x<1.7;x+=.13)for(let y=-1;y<=1;y+=.11)for(let p of [.24,.552,.626,.7,.763,.82]){
    const c=params(p),[dx,dy]=gradient(x,y,c),e=1e-6;
    assert.ok(Math.abs(dx-(height(x+e,y,c)-height(x-e,y,c))/(2*e))<1e-7);
    assert.ok(Math.abs(dy-(height(x,y+e,c)-height(x,y-e,c))/(2*e))<1e-7);
  }
});
test('the minimum and saddle merge at s√e before the last closed contour opens',()=>{
  assert.ok(Math.abs(CRITICAL-.560565)<1e-5);
  const slope=(y,a)=>gradient(0,y,[0,a,1])[1];
  assert.ok(Math.abs(slope(-S,CRITICAL))<1e-14);
  assert.ok(slope(-S,CRITICAL+.01)<0&&slope(-2*S,CRITICAL+.01)>0&&slope(0,CRITICAL+.01)>0);
  for(let y=-2;y<=2;y+=.002)assert.ok(slope(y,.9999*CRITICAL)>0);
});
test('paired phase defects cancel before the solver threshold',()=>{
  for(const phone of [false,true]){
    const set=ridgePairs(phone);
    assert.deepEqual(ridgePairs(phone),set);
    assert.equal(set.length*2,phone?14:24);
    for(const [x,y,dx,dy] of set)assert.ok(Math.hypot(x,y)<1 && Math.hypot(dx,dy)>.02);
  }
  for(let i=700;i<=805;i++)if(params(i/1000)[1]<=.8*CRITICAL)assert.equal(cancellation(i/1000),0);
  assert.equal(cancellation(.66),1);
});
test('all 61 levels have an accurate, ordered solution across the full width',()=>{
  for(let j=0;j<=24;j++){
    const a=.8*CRITICAL*j/24;
    for(let k=-100;k<=100;k++){
      const x=k*.032;
      let previous=-Infinity;
      for(let i=-24;i<=36;i++){
        const h=PERIOD*i,y=levelY(x,h,a);
        assert.ok(Math.abs(height(x,y,[0,a,1])-h)<1e-7);
        assert.ok(y>previous);
        previous=y;
      }
    }
  }
});
for (const [view, touch, h] of [['desktop',false,900],['phone',true,844]]) {
  const length = openingScreens(touch) * h;
  const poseAt = y => openingPose(openingProgress(y,length,0),y,h,0,touch);
  test(view + ' opening gives a tall cover room before the flight', () => {
    assert.ok(Math.abs(length/(h*.6)-(touch ? 10 : 14)) < 1e-8);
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
    assert.equal(poses[300].caption,1);
    assert.equal(poses[215].title,0);
    assert.equal(poses[0].body,1);
    assert.equal(poses[0].train,1);
    assert.equal(poses[0].cover,0);
    assert.equal(poses[0].caption,0);
  });

  test(view + ' the bead reaches the rail before the copy arrives', () => {
    const poses = Array.from({length:1001}, (_, i) => poseAt(length*(1-i/1000)));
    const at = phase => poses.find(pose => pose.phase >= phase);
    assert.equal(at(.077).night,0);
    assert.equal(at(.125).night,1);
    assert.equal(at(.775).sketch,0);
    assert.equal(at(.777).night,1);
    assert.equal(at(.777).shade,1);
    assert.equal(at(.88).night,0);
    assert.ok(at(.893).sketch > 0 && at(.893).sketch < 1);
    assert.equal(at(.88).title,0);
    assert.ok(at(.93).title > .4 && at(.93).title < .8);
    assert.equal(at(.968).title,1);
    assert.equal(at(.99).train,1);
    const width = touch ? 390 : 1440, rect = [width*.2, h*.46, width*.58, width*.348];
    const style = {head:{setProperty(){}},plate:{setProperty(){}},sketch:{},cars:{},info:{}};
    const frame = pose => printSketch(style,pose,null,rect,0,width,h);
    const [x,y,w,ht] = frame(at(.837));
    assert.ok(Math.abs(x+.5*w-.5*width) < 1e-5);
    assert.ok(Math.abs(y+.6*ht-.539*h) < 1e-5);
    assert.match(style.sketch.transform,/scale/);
    assert.match(style.cars.transform,/translateX\(-/);
    assert.deepEqual(frame(at(.979)),rect);
    assert.equal(style.sketch.transform,'');
    assert.equal(style.sketch.opacity,1);
    assert.equal(style.info.opacity,1);
    assert.equal(style.cars.transform,'translateX(0%)');
    for (let i=1; i<poses.length; i++) {
      const pose=poses[i], before=poses[i-1];
      assert.ok(pose.title>=pose.body);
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
    assert.ok(Math.abs(poseAt(.001).shift) < 1.3e-7);
    const last = length/1000;
    assert.ok(last + poseAt(last).shift < 2, 'The last .001 must register with the live plate');
  });
  test(view+' starts at the printed saddle point and retraces the lens at every .001 step',()=>{
    const w=touch?390:1440,src=[.04*w,.12*h,w*.2,w*.2*2/3];
    const at=i=>lens(i/1000,w,h,src);
    const all=Array.from({length:1001},(_,i)=>at(i));
    const v=all[0],[x,y]=plate(-1,0),[a,b]=v.lens;
    assert.ok(Math.abs(a-.62*.8*v.center[3]-src[0]-x*src[2]/180)<.001);
    assert.ok(Math.abs(b+.62*.3*v.center[3]-.8660254*v.bead[2]*v.center[3]-src[1]-y*src[3]/120)<.001);
    for(let i=1000;i>=0;i--){
      assert.deepEqual(at(i),all[i]);
      assert.equal(openingPhase(i/1000),i/1000);
      if(!i)continue;
      for(const k of ['bead','view','lens','center'])all[i][k].forEach((v,j)=>{
        const pixels=(k==='center'&&j===3)||(k==='lens'&&j<2);
        assert.ok(Math.abs(v-all[i-1][k][j])<(pixels?Math.max(w,h)*.025:.043),k+' at '+i);
      });
    }
  });
}
