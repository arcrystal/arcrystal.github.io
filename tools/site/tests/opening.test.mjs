import assert from 'node:assert/strict';
import test from 'node:test';
import { duration, release, crossing, cueTime, cuePhase, cueEnd, exposeCity, glassPhase, openingScreens, openingProgress, openingPose, openingPhase, openingScrollFollower, openingStartup } from '../../../static/site/scene/opening-plan.js';
import { facades, columns, rows, crest, airtime, segments, spacing, sheetSize, sheetStrips, sheetBend, foldPose, foldTime, ballAt, ballRadius, ballRotation, ballTrace, takeoff, ridgeTip, launchSpeed, contactLoad, trough } from '../../../static/site/scene/fold-plan.js';
import { hz, steps } from '../../../static/site/scene/roll-steps.js';
import { createOpening, OPENING_JOBS } from '../../../static/site/scene/opening.js';
import { descent, gradient, height, plate } from '../../../static/site/scene/fit-plan.js';
import { createCover } from '../../../static/site/cover.js';
import { SCREENS_PER_SECOND, stretch } from '../../../static/site/lerp.js';

const distance=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
// The printed cover is still a saddle. Its animated successor starts on
// this 180 × 120 plate and leaves the point in the top rule.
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
  const [x,y]=plate(...start);
  assert.ok(x>0 && x<180 && y>0 && y<120);
});

test('the bead rolls from the printed trace through the last ridge and unwinds on reversal',()=>{
  const route=descent();
  const pose=t=>{
    const bead=ballAt(t);
    return {bead,rotation:ballRotation(t)};
  };
  for(const [time,[x,y]] of [[0,route[0]],[.67,route[128]],[1.2,route.at(-1)]])
    assert.ok(distance(ballAt(time),[(x+.38)/1.125,y/.9])<1e-8);
  const path=Array.from({length:1321},(_,i)=>pose(i/100));
  let travel=0;
  for(let i=path.length-1;i>0;i--){
    const {bead,rotation}=path[i],prev=path[i-1];
    assert.deepEqual(pose(i/100),path[i]);
    assert.ok(bead.every(v=>Math.abs(v)<1));
    assert.ok(Math.abs(Math.hypot(...rotation)-1)<1e-10);
    const d=Math.hypot(1.53*(bead[0]-prev.bead[0]),bead[1]-prev.bead[1]);
    assert.ok(d<.026,'Marker jumped at '+i);
    travel+=d;
    assert.ok(dot(rotation,prev.rotation)>.90);
  }
  assert.ok(travel>4);
});

test('the bead rolls continuously across the crest, down the face and off the ridge',()=>{
  // Measure motion relative to the material. reel_check measures the projected path.
  const hz=120;
  let prev=ballAt(1.2),velocity=[0,0];
  for(let i=1.2*hz+1;i<=takeoff*hz;i++){
    const t=i/hz, p=ballAt(t), v=p.map((x,k)=>(x-prev[k])*hz);
    assert.ok(distance(v,velocity)*hz<3.4,'Kink in the roll at '+t);
    if(t>6.85 && t<9.46)assert.ok(v[1]<0,'Reversed on the descent at '+t);
    prev=p;
    velocity=v;
  }
  assert.ok(ballAt(6.85)[1]>.6 && ballAt(9.46)[1]<-.39);
  assert.ok(distance(velocity,[launchSpeed,0])<.001);
});

test('the bead rounds the left bank once, leaving the turn open at liftoff',()=>{
  const start=2.66, end=crest-airtime/2;
  const at=t=>ballAt(t).map((x,i)=>x*sheetSize[i]);
  let [x,y]=at(start),sweep=0,leaving=false;
  for(let i=Math.ceil(start*hz);i<=end*hz;i++){
    const [a,b]=at(i/hz);
    const turn=Math.atan2(a*y-b*x,x*a+y*b);
    assert.ok(turn>0 && turn<.035,'Turn reversed or skipped at '+i/hz);
    if(leaving)assert.ok(a>x,'Started a second loop at '+i/hz);
    else if(a>x){
      assert.ok(x<-.65 && Math.abs(y)<.17,'Missed the left wall');
      leaving=true;
    }
    sweep+=turn;
    x=a;
    y=b;
  }
  assert.ok(leaving);
  assert.ok(sweep>Math.PI && sweep<1.5*Math.PI);
  assert.ok(at(start)[1]<-.35 && x>.4 && y>.63);
});

test('one ridge runs ahead from the loaded wall, catches the ball and lifts the arch',()=>{
  const catchTime=crest+airtime/2;
  const separation=t=>{
    const {bendAxis:[a,b],fan,ridge}=sheetBend(t);
    const [x,y]=ballAt(t).map((q,i)=>q*sheetSize[i]);
    return Math.atan2(fan*(a*x-b*y),1-fan*(b*x+a*y))/fan-ridge;
  };
  assert.ok(Math.abs(separation(3.85))<ballRadius && contactLoad(3.85)>2);
  assert.ok(separation(5.5)<-.7 && separation(crest)<-.13);
  assert.ok(Math.abs(separation(catchTime))<ballRadius*.25);
  assert.ok(Math.abs(separation(catchTime+.3))<ballRadius);
  for(const [from,to,sign] of [[3.5,6.69,1],[6.69,10.88,-1],[10.88,takeoff,1]]){
    let previous=sheetBend(from).ridge;
    for(let i=Math.floor(from*hz)+1;i<=to*hz;i++){
      const t=i/hz, {ridge}=sheetBend(t);
      assert.ok(sign*(ridge-previous)>=0 && Math.abs(ridge-previous)<.013);
      assert.equal(sheetStrips(t),rows+4);
      previous=ridge;
    }
  }
  assert.ok(Math.abs(sheetBend(takeoff).ridge)<1e-8);
});

test('the roll keeps crossing the grid while the sheet turns beneath it',()=>{
  // Arc lengths in the tangent frame exclude movement of the surface.
  for(const [from,to] of [[2,3.6],[3.6,5.6],[6.3,8.6],[9.5,10.6],[10.7,12.1]]){
    let angle=0;
    for(let i=from*hz;i<to*hz;i++){
      const turn=Math.hypot(steps[2*i],steps[2*i+1])*1e-5/ballRadius;
      // The deep well covers more arc length. Even at the fastest
      // point it takes at least 16 frames to complete one revolution.
      const limit=i/hz>2.36 && i/hz<6.4 ? 2*Math.PI/16 : .26;
      assert.ok(turn<limit,'Inlay strobes at '+i/hz);
      angle+=turn;
    }
    assert.ok(angle>2*Math.PI,'Lost the roll at '+from);
  }
});

test('the fading mark stays on the last six contacts after an arbitrary seek',()=>{
  const trace=new Float32Array(12);
  for(const t of [3.8,9.4,11.8,12.9,11.8,4.5,3.8]){
    assert.ok(ballTrace(t,trace));
    for(let i=0;i<6;i++)
      assert.ok(distance(trace.slice(2*i,2*i+2),ballAt(t-.114*(i+1)))<1e-6);
  }
  assert.equal(ballTrace(1,trace),false);
  assert.equal(ballTrace(14,trace),false);
});

test('the sheet unloads at the crest, compresses at the trough and recovers before release',()=>{
  assert.ok(contactLoad(7.49)<.25);
  assert.ok(contactLoad(trough)>2);
  assert.equal(contactLoad(takeoff-.005),1);
  assert.equal(contactLoad(takeoff),1);
  for(let i=1;i<takeoff*hz;i++){
    const t=i/hz;
    assert.ok(contactLoad(t)>0 && Math.abs(contactLoad(t)-contactLoad(t-1/hz))<.08);
    assert.ok(foldTime(t)>foldTime(t-1/hz));
  }
});

test('the inlay turns by the folded arc length and keeps spinning in flight',()=>{
  assert.equal(steps.length,2*takeoff*hz);
  assert.ok(distance(ballAt(takeoff),ridgeTip)<1e-8);
  // The last tangent carries through free flight until the disc lights.
  const last=ballRotation(takeoff);
  const turn=dot(last,ballRotation(takeoff-1/hz));
  assert.ok(turn<.99999);
  for(let i=1;i<=24;i++)
    assert.ok(Math.abs(dot(ballRotation(takeoff+(i-1)/hz),ballRotation(takeoff+i/hz))-turn)<1e-9);
  const forward=Array.from({length:steps.length/2+1},(_,i)=>ballRotation(i/hz));
  const edge=Math.round((crest-airtime/2)*hz);
  const spin=dot(forward[edge-1],forward[edge]);
  for(let i=forward.length-2;i>=0;i--){
    const d=Math.hypot(steps[2*i],steps[2*i+1])*1e-5;
    const [a,b]=[forward[i],forward[i+1]];
    if(i>=edge && i/hz<crest+airtime/2-.08)
      assert.ok(Math.abs(dot(a,b)-spin)<1e-9,'Changed spin over the crest');
    else if(i<edge || i/hz>=crest+airtime/2+.2)
      assert.ok(Math.abs(dot(a,b)-Math.cos(d/(2*ballRadius)))<1e-9);
    else assert.ok(Math.abs(dot(a,b)-dot(forward[i-1],a))<.002,'Abrupt touchdown');
    const mid=ballRotation((i+.5)/hz);
    assert.ok(Math.abs(dot(a,mid)-Math.sqrt((1+dot(a,b))/2))<1e-9);
    assert.deepEqual(ballRotation(i/hz),a);
  }
});

test('the bank stays upright, with the same curvature and bead position on both layouts',()=>{
  let last=sheetBend(0);
  for(let i=1;i<=takeoff*hz;i++){
    const t=i/hz, shape=sheetBend(t);
    const {bendAxis,fan,profile}=shape;
    assert.ok(Math.abs(Math.hypot(...bendAxis)-1)<1e-10);
    assert.ok(distance(bendAxis,last.bendAxis)<.02 && Math.abs(fan-last.fan)<.02);
    // The virtual apex cannot enter the sheet. Bound its angular
    // extent in the same units as the sampled profile.
    const reach=Math.hypot(...sheetSize);
    assert.ok(Math.abs(fan)*reach<.6 && 1.25*reach<spacing*segments/2);
    let changes=0;
    for(let k=0;k<profile.length;k+=8){
      const [x,y,z,bend,tx,ty,tz]=profile.subarray(k,k+7);
      const g=[fan*x,fan*y,1+fan*z], tangent=[tx,ty,tz];
      assert.ok(Math.abs(Math.hypot(...g)-1)<1e-5 && Math.abs(Math.hypot(...tangent)-1)<1e-5);
      assert.ok(Math.abs(dot(tangent,g))<1e-5);
      assert.ok(g[2]*tx-g[0]*tz>.2,'Overturned bank at '+t);
      if(k && Math.abs(k/8-segments/2)*spacing<1.5 && bend*profile[k-5]<0)changes++;
    }
    if(t>4 && t<10.8)assert.ok(changes>=2,'Lost the ridges at '+t);
    for(const aspect of [.4,1.6]){
      const pose=foldPose(t,aspect);
      for(const key in shape)assert.deepEqual(pose[key],shape[key]);
      assert.deepEqual(pose.bead,ballAt(t));
    }
    last=shape;
  }
  assert.equal(sheetStrips(1),rows);
  assert.equal(sheetStrips(3.6),rows+4);
  assert.equal(sheetStrips(13.58),rows);
});

test('the last folds follow the two engraved Boston rooflines',()=>{
  const data=facades();
  assert.deepEqual(data,facades());
  assert.equal(data.length,columns*16);
  assert.ok(data.every(Number.isFinite));
  for(let i=0;i<columns;i++){
    const j=i*16;
    assert.deepEqual(data.slice(j,j+8),data.slice(j+8,j+16),'Strip ends have different profiles');
    assert.equal(data[j],data[j+4]);
    assert.equal(data[j],2*i-148);
    assert.ok(data[j+2]<data[j+6],'Rear elevation in front of the near roof');
    assert.ok(data[j+1]>0 && data[j+5]>0);
  }
  for(const [x,y] of [[216,193],[386,124],[476,60],[490,19],[502,66],[650,145],[706,176]]){
    assert.equal(data[8*(x+148)+1],328-y,'Far landmark at '+x);
  }
  for(const [x,y] of [[278,246],[392,222],[540,226],[640,233]]){
    assert.equal(data[8*(x+148)+5],328-y,'Near roof at '+x);
  }
});

test('the high bank stays at 7.49 seconds and writing takes three seconds',()=>{
  assert.equal(foldTime(cueTime(7.49/duration)),7.49);
  assert.ok(Math.abs((release-cuePhase(16.1))*duration-3)<1e-12);
});

test('the roll borrows time continuously and rejoins the skyline at full speed',()=>{
  for(const t of [7.49,8.23,14.46,cueEnd]) assert.equal(foldTime(t),t);
  const dt=.001, speed=t=>(foldTime(t+dt)-foldTime(t-dt))/(2*dt);
  assert.ok(speed(9)<.86 && speed(10.7)<.86 && speed(12.5)>1.15);
  for(let i=8100;i<14500;i++){
    const t=i*dt;
    assert.ok(speed(t)>.8 && speed(t)<1.2);
    assert.ok(Math.abs(speed(t+dt)-speed(t))<.0005);
  }
});

for (const [view, touch, h] of [['desktop',false,900],['phone',true,844]]) {
  const w = touch ? 390 : 1440, length = openingScreens(touch) * h;
  const poseAt = y => openingPose(openingProgress(y,length,0),y,h);
  test(view + ' wheel steps settle, reverse and leave seeks and live controls exact',()=>{
    const follow=openingScrollFollower(touch);
    const dt=1/60, start=.63, next=start+110/length;
    assert.equal(follow(start,dt),start);
    let last=start;
    for(let i=0;i<4;i++){
      const p=follow(next,dt);
      assert.ok(p>last && p<next && (p-last)*length<35);
      last=p;
    }
    for(let i=0;i<30;i++){
      const p=follow(start,dt);
      assert.ok(p<=last && p>=start);
      last=p;
    }
    assert.equal(last,start);
    assert.equal(follow(.71,0),.71,'Playback applied the wheel filter');
    assert.equal(follow(.9,dt),.9,'A large seek should be immediate');
    assert.equal(follow(release,dt),release);
    assert.equal(follow(1,dt),1);
    assert.equal(follow(.005,dt),.005);
    assert.equal(follow(.01,dt),.01);
    assert.equal(follow(.08,0),.08);
    const lift=follow(.09,dt);
    assert.ok(lift>.08 && lift<.084,'Wheel notch jumped through the expanding frame');
    for(let i=0;i<10;i++)follow(.09,dt);
    assert.equal(follow(.09,dt),.09);
  });
  test(view + ' quick reversals brake during catch-up and settle on the exact scroll sample',()=>{
    for(const hz of [30,60,120])for(const sign of [-1,1]){
      const dt=1/hz, follow=openingScrollFollower(touch);
      let target=.62, shown=follow(target,0);
      for(let i=0;i<2;i++) shown=follow(target+=sign*85/length,dt);
      // The first reversed input is smaller than the pending travel.
      assert.ok((target-shown)*sign*length>20);
      for(const pixels of [20,45,65,100,110,110,110]){
        const next=follow(target-=sign*pixels/length,dt);
        assert.ok((next-shown)*sign<=0,'Continued in the old direction at '+hz+' Hz');
        shown=next;
      }
      for(let i=0;i<hz*.15;i++) shown=follow(target,dt);
      assert.equal(shown,target);
      // A fast swipe followed by a much slower reverse drag should move
      // on the very first reversed sample, even on a high-refresh display.
      for(let i=0;i<hz*.3;i++) shown=follow(target+=sign*4*h*dt/length,dt);
      const turn=follow(target-sign*h*dt/length,dt);
      assert.ok((turn-shown)*sign<0,'Stalled at the turn at '+hz+' Hz');
    }
    const follow=openingScrollFollower(touch);
    const start=.47, end=start+h/length;
    follow(start,0);
    const late=follow(end,.077);
    assert.ok(late>start && late<(start+end)/2,'A dropped frame turned a flick into a seek');
    assert.equal(follow(end,.4),end);
  });
  test(view + ' a slower wheel cannot restart the camera between reversed samples',()=>{
    for(const hz of [30,60,120])for(const sign of [-1,1]){
      const follow=openingScrollFollower(touch);
      const at=x=>follow(.37+sign*x/length,1/hz);
      at(0);
      let shown=at(160);
      for(const x of [120,110,90,45,0]){
        for(let n=0;n<=hz/30;n++){
          const next=at(x);
          assert.ok(sign*(next-shown)<=1e-10,'Drift at '+hz+' Hz');
          shown=next;
        }
      }
      for(let i=0;i<hz*.2;i++)shown=at(0);
      assert.equal(shown,.37);
    }
  });
  test(view + ' opening gives a tall cover room before the flight', () => {
    assert.equal(duration,19.5);
    assert.ok(Math.abs(release*duration-19.1)<1e-12);
    assert.ok(Math.abs(length/(h*SCREENS_PER_SECOND)-(touch ? duration*10/14 : duration)) < 1e-8);
    for (const excess of [0,100,320]) {
      const top = length+excess;
      assert.equal(openingProgress(top,top,excess),0);
      assert.equal(openingProgress(length,top,excess),0);
      assert.equal(openingProgress(length/2,top,excess),.5);
      assert.equal(openingProgress(-h,top,excess),1);
    }
  });

  test(view + ' the tile, crest and train share the same scroll clock',()=>{
    for(let i=0;i<=640;i++){
      const cue=cueEnd*i/640;
      const pose=poseAt(length*(1-cuePhase(cue)));
      assert.ok(Math.abs(pose.glass-cue/14)<1e-12);
      assert.equal(pose.glass,glassPhase(pose.phase));
    }
    assert.ok(Math.abs(cuePhase(7.49)*duration-7.49)<1e-10);
    assert.ok(Math.abs(cuePhase(crossing)-.8)<1e-12);
  });

  test(view + ' opening can be sought in either direction', () => {
    const poses = Array.from({length:501}, (_, i) => poseAt(i*length/500));
    for (let i=500; i>=0; i--) {
      const actual = poseAt(i*length/500);
      assert.deepEqual(actual, poses[i]);
      for (const [k,v] of Object.entries(actual)) {
        assert.ok(Number.isFinite(v));
        if (k !== 'shift') assert.ok(v >= 0 && v <= (k==='glass'?cueEnd/14:1));
      }
    }
    assert.equal(poses[500].cover,1);
    assert.equal(poses[500].write,0);
    assert.ok(poses[440].night > .36);
    assert.equal(poses[215].night,1);
    assert.equal(poses[360].caption,1);
    assert.equal(poses[215].write,0);
    assert.equal(poses[0].write,1);
    assert.equal(poses[0].dock,1);
    assert.equal(poses[0].cover,0);
    assert.equal(poses[0].caption,0);
  });

  test(view + ' the city docks as one sweep writes every line', () => {
    const at = t => poseAt(length*(1-cuePhase(t)));
    assert.equal(at(.84).cover,1);
    assert.equal(at(2.66).cover,0);
    assert.equal(at(1).night,0);
    assert.equal(at(2).night,1);
    assert.equal(at(15.6).night,1);
    assert.equal(at(16.8).night,0);
    const stages=['dock','write','controls'];
    for(const key of stages){
      assert.ok(at(15.6)[key]<1e-12);
      assert.equal(at(19.1)[key],1,key+' unfinished at release');
    }
    assert.ok(at(16.1).dock>0 && at(16.1).write===0);
    assert.equal(at(16.1).rays,1);
    assert.equal(at(17.5).controls,0);
    assert.equal(at(17.6).dock,1);
    assert.ok(at(17.6).write>.5 && at(17.6).write<.52);
    assert.equal(at(17.6).rays,1);
    assert.equal(at(19.1).rays,0);
    for (let i=1; i<=1000; i++) {
      const pose=at(cueEnd*i/1000), before=at(cueEnd*(i-1)/1000);
      assert.ok(pose.write<=pose.dock+1e-8,'The city occluded the text');
      if (pose.phase>.74) assert.ok(pose.night<=before.night);
      for (const key of stages) assert.ok(pose[key]>=before[key]);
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

  test(view + ' camera descends once, holds through the catch and levels with Boston',()=>{
    const at=t=>foldPose(foldTime(cueTime(t/duration)),w/h);
    const start=at(0);
    assert.ok(distance(start.right,[.8,0,.6])<1e-6);
    assert.ok(distance(start.up,[.3,Math.sqrt(.75),-.4])<1e-6);
    assert.ok(at(cuePhase(7.49)*duration).up[1]>.95);
    const range=t=>-dot(at(t).eye,at(t).forward);
    for(let i=2*hz;i<=9*hz;i++)
      assert.ok(range(i/hz)<=range((i-1)/hz),'Unexpected pullback at '+i/hz);
    assert.ok(range(9.35)<range(13.34)-.25);
    assert.ok(distance(at(6.92).up,at(8.3).up)<.024);
    assert.ok(at(1.8).up[1]<start.up[1]);
    let prev=start;
    for(let i=1;i<=duration*100;i++){
      const pose=at(i/100);
      assert.deepEqual(pose,at(i/100));
      assert.equal(openingPhase(i/(duration*100)),i/(duration*100));
      assert.ok(pose.right[2]<=prev.right[2],'Camera reversed at '+i);
      if(i>308)assert.ok(pose.up[1]>=prev.up[1],'Horizon rose twice at '+i);
      assert.ok(pose.focal>=prev.focal,'Lens pulled back at '+i);
      for(const key of ['eye','forward','right','up'])
        assert.ok(distance(pose[key],prev[key])<.05,'Camera jumped at '+i);
      prev=pose;
    }
    assert.deepEqual(at(cuePhase(crossing)*duration),at(duration),'Sun and camera should remain registered with the train');
  });

  test(view + ' the launch lights the sheet before the waterfront rises',()=>{
    const at=t=>foldPose(t,w/h);
    for(const [key,start,end] of [['bloom',10.42,takeoff],['shore',12.66,14.46],
        ['river',13.75,15.05],['rise',13.21,crossing]]){
      assert.equal(at(start)[key],0,key);
      assert.equal(at(end)[key],1,key);
    }
    assert.ok(at(13.8).shore>0 && at(13.8).rise>0);
    assert.ok(at(14.46).rise<.6,'Sun cleared the skyline before it rose');
  });

  test(view + ' a continuous camera frame retraces the entire fold',()=>{
    const sample=i=>foldPose(foldTime(9+i/100),w/h);
    const yaw=p=>Math.atan2(p.right[2],p.right[0]);
    const poses=Array.from({length:(cueEnd-9)*100+1},(_,i)=>sample(i));
    assert.ok(yaw(poses[0])>0 && yaw(poses[0])<yaw(foldPose(0,w/h)));
    assert.equal(yaw(poses.at(-1)),0);
    for(let i=poses.length-1;i>=0;i--){
      const pose=sample(i);
      assert.deepEqual(pose,poses[i]);
      assert.ok(Object.values(pose).every(v=>typeof v==="number"?Number.isFinite(v):v.every(Number.isFinite)));
      assert.ok(pose.focal>0);
      const axes=[pose.forward,pose.right,pose.up];
      for(const a of axes)for(const b of axes)
        assert.ok(Math.abs(dot(a,b)-(a===b?1:0))<1e-10,'Camera basis lost orthonormality at '+i);
      if(!i)continue;
      const prev=poses[i-1];
      // The horizontal angle closes continuously on the skyline, even
      // while the camera follows the bank and descends again.
      assert.ok(yaw(pose)>=0 && yaw(pose)<=yaw(prev),'Camera turned back at '+i);
      for(const key of ['eye','forward','right','up'])
        assert.ok(distance(pose[key],prev[key])<.05,'Camera jumped at '+i);
      for(const k of ['bloom','shore','river','rise'])
        assert.ok(pose[k]>=prev[k] && pose[k]-prev[k]<.02,k+' discontinuity');
    }
  });
}

test('a cold seek keeps moving before the river is ready and follows a reversal through compilation',()=>{
  for(const hz of [30,60,120]){
    const startup=openingStartup(), dt=1/hz;
    let p=0;
    for(const t of [1,3,7.49,8.49,9.9,10.5,11,12,14,15.6,16,16.2,17.9,19.1,cueEnd-.001]){
      const next=startup(cuePhase(t),dt,false);
      if(t<=10.5)assert.equal(next,cuePhase(t));
      assert.ok(next>p && foldTime(cueTime(next))<13.59);
      p=next;
    }
    for(const t of [17.84,17.78,17.6,17,16.2,16,15.8,15.7,15.6]){
      const next=startup(cuePhase(t),dt,t<=17.6);
      assert.ok(next<p,'Compilation pushed the pose against the gesture');
      p=next;
    }
    for(let i=0;i<hz*.25;i++)p=startup(cuePhase(crossing),dt,true);
    assert.equal(p,cuePhase(crossing));
    assert.equal(startup(.94,dt,true),.94);
    assert.equal(startup(1,dt,false),1,'A jump to the next section must release');
  }
});

test('the rays track the same columns at half speed on both layouts',()=>{
  for(const stacked of [false,true]){
    const at=t=>openingPose(cuePhase(t),0,844,stacked);
    const start=stacked ? 16.7 : 16.1;
    const original=stacked ? [16.4,16.62,17.33,17.6] : [16.1,16.39,17.27,17.6];
    assert.equal(at(crossing).write,0);
    assert.equal(at(start).write,0);
    if(stacked)assert.equal(at(start).lower,1,'Stacked skyline still covers the first column');
    for(let i=1;i<300;i++){
      const dt=(19.1-start)*i/300;
      const {write,rays}=at(start+dt);
      assert.ok(write>0 && write<1 && rays>0);
      assert.ok(Math.abs(write-stretch(original[0]+dt/2,...original))<1e-12);
    }
    assert.equal(at(19.1).write,1);
  }
});

test('the final frame is retained until the train changes position',()=>{
  const calls=[],copies=[];
  const renderer={draw({opening},view){calls.push({opening,view});return true;}};
  const surface={width:1280,height:800};
  const canvas={width:0,getContext:()=>({drawImage:(...args)=>copies.push(args)})};
  const print={canvas,offset:0};
  const refresh=()=>exposeCity(renderer,surface,print,{now:100});
  refresh();refresh();
  assert.equal(calls.length,1);
  assert.deepEqual(copies[0],[surface,0,0,1280,768]);
  const {opening,view}=calls[0];
  assert.equal(opening.phase,cuePhase(crossing));
  assert.equal(view.vpW/view.vpH,5/3);
  print.offset=-254;
  refresh();refresh();
  assert.deepEqual(calls[1].opening,{...opening,trainShift:-254});
  print.offset=0;
  refresh();
  assert.deepEqual(calls[0],calls[2]);
  assert.equal(copies.length,3);
});

test('an empty landing releases normally and follows a mid-turn CSS colour change', t => {
  // No heading, inner wrapper, control or illustration. A tall cover
  // still supplies the starting rectangle after its natural overrun.
  function element(){
    const classes=new Set();
    return {
      classList:{add:k=>classes.add(k), remove:(...keys)=>keys.forEach(k=>classes.delete(k)),
        toggle:(k,on)=>on ? classes.add(k) : classes.delete(k), contains:k=>classes.has(k)},
      style:{setProperty(k,v){this[k]=v;}, removeProperty(k){delete this[k];}},
      dataset:{}, querySelector:()=>null, querySelectorAll:()=>[], setAttribute(){}, removeAttribute(){},
      append(){}, remove(){},
    };
  }
  const hero=element(), band=element(), canvas=element(), sheet=element();
  const field={getBoundingClientRect:()=>({left:32,top:268+(parseFloat(sheet.style.translate?.split(' ')[1])||0),width:120,height:80})};
  let colour='rgb(20, 75, 124)', themechange;
  globalThis.document={createElement:element, createElementNS:element, querySelector:()=>canvas};
  globalThis.getComputedStyle=(node,pseudo)=>{
    assert.equal(node,band);
    return {backgroundColor:pseudo ? colour : 'rgba(0, 0, 0, 0)'};
  };
  t.after(()=>{delete globalThis.document; delete globalThis.getComputedStyle;});
  hero.clientWidth=390;
  hero.querySelector=k=>({'.plot-field':field,'.fit-cover':sheet,'.plot-title':{textContent:'First'}}[k]);
  hero.after=spacer=>{hero.spacer=spacer;};
  const cover=createCover(hero,band,null,{
    add:cleanup=>t.after(cleanup),
    on(_,event,listener){if(event==='themechange')themechange=listener;},
  });
  const h=844, excess=126, travel=h*openingScreens(true);
  cover.enable(true);
  cover.size(h,true);
  assert.equal(hero.spacer.style.height,Math.round(travel-h)+'px');
  cover.measure({top:travel+excess},{top:0,height:h+excess},h,0);
  const seek=p=>cover.frame(excess+p*travel,h);
  assert.deepEqual(seek(cuePhase(.06*14)).frame,[32,142,120,80]);
  assert.ok(canvas.classList.contains('plot-window'));
  assert.deepEqual(seek(.535).paper,[20,75,124].map(v=>v/255));
  assert.ok(!canvas.classList.contains('plot-window'));
  const wheelY=excess+.535*travel+110;
  const start=cover.frame(wheelY,h,1/60);
  cover.measure({top:travel+excess},{top:0,height:h+excess},h,0);
  const next=cover.frame(wheelY,h,1/60);
  assert.ok(start.phase<next.phase && next.phase<.535+110/travel);
  for(let i=0;i<30;i++)cover.frame(wheelY,h,1/60);
  const still=cover.frame(wheelY,h,1/60);
  assert.equal(still,cover.frame(wheelY,h,1/60),'Redrew a stationary frame');
  assert.ok(Math.abs(still.phase-(.535+110/travel))<1e-10);
  assert.ok(Math.abs(cover.frame(wheelY,h,1/60,.75).phase-still.phase-.75/travel)<1e-10);
  colour='rgb(243, 208, 96)';
  themechange();
  assert.deepEqual(seek(.535).paper,[243,208,96].map(v=>v/255));
  assert.deepEqual(seek(.94).paper,[243,208,96].map(v=>v/255));
  assert.ok(band.classList.contains('in-flight'));
  assert.ok(!band.classList.contains('pressing'),'Nothing to pin in an empty section');
  assert.equal(seek(1),null);
  assert.ok(!band.classList.contains('in-flight'));
  // Centering the rail under the header can rewind the scroll by 98px.
  seek(1-98/travel);
  assert.ok(!band.classList.contains('in-flight'),'Centering the rail must leave it draggable');
  assert.deepEqual(seek(.535).frame,[32,142,120,80]);
  assert.ok(band.classList.contains('in-flight'));
  cover.enable(false);
  assert.equal(seek(.535),null);
  assert.ok(!band.classList.contains('from-cover'));
});

test('the sheet, city and landing share one reusable WebGL target', () => {
  const live = new Set(), noop = () => {};
  const allocate = () => { const handle = {}; live.add(handle); return handle; };
  const release = handle => assert.ok(live.delete(handle),'Releasing a stale WebGL handle');
  const draws = [], uploads = [];
  let mask=[true,true,true,true];
  let uniforms, program, depth=false, blending=false, factors, vao=null, texture=null, framebuffer=null;
  const draw=(_,first,count,instances)=>{
    draws.push({program,first,count,instances,depth,mask,blend:blending?factors:null});
  };
  const record = (key,value) => { uniforms[key]=value; };
  const gl = {
    drawingBufferWidth:1440, drawingBufferHeight:900, DEPTH_TEST:1, FRAMEBUFFER_COMPLETE:2,
    BLEND:3, ONE:1, ONE_MINUS_SRC_ALPHA:4, ONE_MINUS_DST_ALPHA:5, SRC_ALPHA:6,
    createFramebuffer:allocate, createRenderbuffer:allocate, deleteFramebuffer:release, deleteRenderbuffer:release,
    createTexture:allocate, createBuffer:allocate, createVertexArray:allocate,
    deleteTexture:release, deleteBuffer:release, deleteVertexArray:release,
    bindFramebuffer(_,handle){framebuffer=handle;}, bindTexture(_,handle){texture=handle;},
    bindVertexArray(handle){vao=handle;}, bindBuffer:noop, bufferData(_,data){uploads.push(data);},
    enableVertexAttribArray:noop, vertexAttribPointer:noop, vertexAttribDivisor:noop,
    activeTexture:noop, texStorage2D:noop, texParameteri:noop, framebufferTexture2D:noop,
    checkFramebufferStatus:()=>2, bindRenderbuffer:noop, framebufferRenderbuffer:noop,
    renderbufferStorage:noop, blitFramebuffer:noop, useProgram(name){program=name;}, viewport:noop, clear:noop, clearColor:noop,
    colorMask(...rgba){mask=rgba;}, depthMask:noop, depthFunc:noop, blendFunc(...args){factors=args;},
    uniform1i:record, uniform1f:record, uniform2f:noop, uniform2fv:record, uniform3fv:record, uniform4fv:record, uniform4f:noop,
    enable(key){if(key===this.DEPTH_TEST)depth=true; if(key===this.BLEND)blending=true;},
    disable(key){if(key===this.DEPTH_TEST)depth=false; if(key===this.BLEND)blending=false;},
    drawArrays:draw, drawArraysInstanced:draw,
  };
  const U=new Proxy({},{get:(_,key)=>key});
  const programs=Object.fromEntries(OPENING_JOBS.map(({name})=>[name,{p:name,U}]));
  const renderer=createOpening(gl,programs);
  const frame=[370,184,180,120], paper=[.23,.79,.62];
  const seek=seconds=>{
    const phase=cuePhase(seconds);
    draws.length=0;
    uniforms={};
    const opening=new Proxy({phase,frame,paper,box:undefined,beam:null,lines:null,trainShift:0},{get(source,key){
      assert.ok(Object.hasOwn(source,key),'Renderer read a page-specific field: '+String(key));
      return source[key];
    }});
    assert.ok(renderer.draw({opening},{now:100,vpW:1440,vpH:900,night:0}));
    assert.deepEqual(mask,[true,true,true,true],'Stale colour mask');
    assert.equal(depth,false,'Depth testing leaked into the next pass');
    assert.equal(blending,false,'Blending leaked into the next pass');
    assert.deepEqual([vao,texture,framebuffer],[null,null,null]);
    assert.deepEqual(uniforms.frame,frame);
    if(seconds>=8.5)assert.deepEqual(uniforms.paper,paper);
    assert.equal(uniforms.seconds,foldTime(cueTime(phase)));
    for(const [k,v] of Object.entries(foldPose(uniforms.seconds,1440/900)))assert.deepEqual(uniforms[k],v);
    return draws.map(d=>d.program);
  };
  uniforms={};
  renderer.warm();
  assert.deepEqual(new Set(draws.map(d=>d.program)),new Set(OPENING_JOBS.map(j=>j.name)));
  assert.equal(live.size,5);
  assert.deepEqual(seek(.1),['dawn','fold','plot']);
  assert.deepEqual(draws.map(d=>d.depth),[false,true,true]);
  assert.deepEqual(draws[2].blend,[gl.ONE,gl.ONE_MINUS_SRC_ALPHA]);
  assert.deepEqual(seek(7.49),['dawn','fold','plot']);
  assert.equal(draws[2].count,4);
  assert.equal(draws[2].first,74);
  assert.ok(draws[2].depth);
  assert.ok(distance(uniforms.attitude,ballRotation(7.49))<1e-10);
  assert.ok(draws[1].depth);
  assert.equal(live.size,5,'One framebuffer, colour and depth attachments, and the warmed mesh');
  gl.drawingBufferHeight=720;
  seek(.565*14);
  assert.equal(live.size,5,'Resize must release the old attachments while retaining the mesh');
  assert.equal(uploads.length,1,'Resize must preserve the warm mesh');
  renderer.sweep(5100);
  assert.equal(live.size,0);
  uploads.length=0;
  for(const seconds of [9.08,9.95,11.4,12.68,13.78,14.3]){
    const bead=seconds<14.14;
    assert.deepEqual(seek(seconds),bead?['dawn','fold','plot','charles']:['dawn','fold','charles']);
    assert.deepEqual(draws.map(d=>d.depth),bead?[false,true,true,false]:[false,true,false]);
    assert.equal(draws[1].blend,null);
    assert.equal(draws[1].instances,sheetStrips(foldTime(seconds)));
    assert.equal(draws[1].count,columns*2);
    assert.equal(live.size,5,'The surface adds a vertex array and its buffer');
  }
  const folded=uniforms;
  for(const seconds of [14.65,15.8,16.81]){
    assert.deepEqual(seek(seconds),['dawn','fold','fold','charles']);
    assert.equal(draws[1].count,columns*2);
    assert.equal(draws[1].instances,rows);
    assert.equal(draws[2].count,draws[1].count);
    assert.deepEqual(draws[2].mask,[false,false,false,true]);
  }
  assert.deepEqual(uploads,[facades()],'Turning the grid must not rebuild its mesh');
  assert.deepEqual(seek(17.6),['dawn','fold','fold','charles']);
  renderer.sweep(5100);
  assert.equal(live.size,0);
  seek(14.3);
  assert.deepEqual(uniforms,folded);
  assert.deepEqual(uploads[0],uploads[1]);
  renderer.sweep(5100);
  assert.deepEqual(seek(8.4),['dawn','fold','plot']);
  assert.deepEqual(draws.map(d=>d.depth),[false,true,true]);
  assert.equal(live.size,5);
  renderer.dispose();
  renderer.dispose();
  assert.equal(live.size,0);
});
