// node --test tools/site/tests/*.test.mjs    The Science experiments' maths (science/page/sims/) and
// the data behind Racing and Outdoors.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULT_VIEW, HOME_VIEW, HOME_PHASE, ROTATION, FLOW_RATE, TAU, RAD, pulsarPose, gatherPulsar, jetFronts, jetOnScreen, poleOnScreen, signal } from '../../../static/site/scene/pulsar-model.js';
import { CORE } from '../../../static/site/scene/pulsar-field.js';
import { HOLD, cosmosEase, transitP } from '../../../static/site/lerp.js';
import { arrivals, positionFix, TARGET } from '../../../science/page/sims/timing.js';

const json = rel => JSON.parse(readFileSync(new URL(`../../../${rel}`, import.meta.url), 'utf8'));

test('One, two or zero pulses for the same rotation frequency', () => {
  const peaks=(a,b)=>Array.from({length:360},(_,i)=>signal(i*Math.PI/180,a,b))
    .filter((v,i,arr)=>v>arr[(i+359)%360]&&v>arr[(i+1)%360]).length;
  assert.equal(peaks(54,54),1);
  assert.equal(peaks(90,90),2);
  assert.equal(peaks(24,54),0);
  assert.equal(signal(0,54,54),1);
});

test('A seekable pulsar lands exactly on the observer and retains its orientation', () => {
  for(const [w,h] of [[1440,900],[390,844],[844,390]]) {
    const v={...DEFAULT_VIEW,angle:63,phase:5.81,flow:5.7};
    const box=[.33*w,.27*h,.66*w,.54*h];
    const a=pulsarPose(1.2,w,h,box,v),b=pulsarPose(1.2,box[2],box[3],undefined,v);
    assert.ok(Math.abs(a.centre[0]-box[0]-b.centre[0])<1e-7);
    assert.ok(Math.abs(a.centre[1]-box[1]-b.centre[1])<1e-7);
    for(const k of ['size','phase','flow','angle','tilt'])assert.ok(Math.abs(a[k]-b[k])<1e-7);
    assert.ok(Math.abs(Math.sin(a.phase)-Math.sin(v.phase))<1e-7);
    assert.ok(Math.cos(a.flow-v.flow)>1-1e-10);
    assert.equal(pulsarPose(.23,w,h).birth,0);
    const shots=Array.from({length:241},(_,i)=>pulsarPose(i/200,w,h,box,v));
    for(let i=240;i>0;i--) assert.deepEqual(pulsarPose(i/200,w,h,box,v),shots[i]);
  }
});

test('Gravity draws the jets in before the core and rewinds to the live Science field', () => {
  for(const [w,h] of [[824,495],[350,287],[430,183]]) {
    const live=Object.freeze(pulsarPose(1.2,w,h,undefined,HOME_VIEW));
    assert.equal(gatherPulsar(live,0),live);
    const shots=Array.from({length:61},(_,i)=>gatherPulsar(live,i/60));
    // Follow a parcel as place() contracts its height over the poles.
    const radius=(pose,r)=>pose.size*(CORE+(r-CORE)/(1+(pose.infall?.[0]??0)*(r-CORE)));
    assert.equal(shots[24].size,live.size);
    assert.ok(radius(shots[24],2)<.55*radius(live,2));
    let spin=0;
    for(let i=1;i<=60;i++){
      const a=shots[i-1],b=shots[i];
      assert.deepEqual(b.centre,live.centre);
      assert.ok(b.phase-a.phase>spin);
      spin=b.phase-a.phase;
      assert.ok(Math.abs(spin-4*(b.flow-a.flow))<1e-10);
      assert.ok(b.infall[1]>(a.infall?.[1]??0));
      for(const r of [CORE,.2,1,3.7])assert.ok(radius(b,r)<=radius(a,r));
    }
    assert.equal(shots[54].infall[2],1);
    assert.equal(shots[54].birth,1);
    assert.ok(shots[60].size>0 && shots[60].size*CORE<1.1);
    assert.equal(shots[60].birth,0);
    for(let i=60;i>=0;i--)assert.deepEqual(gatherPulsar(live,i/60),shots[i]);
  }
});

test('Axial jets hold steady through a fast, smooth bank over slower plasma', () => {
  const observer = HOME_VIEW;
  for (const [w,h,seconds,pin,min,max] of [[1440,900,8,HOLD.pin,3.4,3.7],[390,844,6,HOLD.pinTouch,4.2,4.7]]) {
    let prev, speed, turns=0, wind=0;
    for(let i=0;i<=seconds*60;i++){
      const p=transitP(cosmosEase(i/(seconds*60),pin));
      if(p<.29)continue;
      const pose=pulsarPose(p,w,h,undefined,observer);
      const [x,y]=jetOnScreen(pose);
      assert.equal(x,0);
      assert.ok(y<-.8,'jet turned towards the camera at '+p);
      if(prev){
        const drift=pose.flow-prev.flow, spin=pose.phase-prev.phase;
        assert.ok(drift>0 && drift<spin && spin<Math.PI/6);
        const rate=spin*60/TAU;
        if(speed!==undefined)assert.ok(Math.abs(rate-speed)<.15,'abrupt spin change at '+p);
        if(p>=.46 && p<=.55)assert.ok(rate>=min && rate<=max,'close pass at '+rate+' turns/s');
        if(p>1.17)assert.ok(Math.abs(spin-4*drift)<1e-9);
        speed=rate;
        turns+=spin;wind+=drift;
      }
      prev=pose;
    }
    assert.ok(turns>10*TAU && wind>2*TAU && wind<turns/2);
  }
  assert.equal(ROTATION,1.45*TAU);
  assert.equal(FLOW_RATE,ROTATION/4);
});

test('Three separate surges clear the jets before landing and retrace on rewind', () => {
  const launches = [.277, .466, .672];
  assert.ok(jetFronts(.25).every(x => x < 0));
  launches.forEach((p, j) => assert.equal(jetFronts(p)[j], 0));
  for (const [seconds, pin] of [[8, HOLD.pin], [6, HOLD.pinTouch]]) {
    const frames = seconds * 60;
    const at = i => jetFronts(transitP(cosmosEase(i / frames, pin)));
    const track = Array.from({length: frames + 1}, (_, i) => at(i));
    let cleared = -1;
    for (let j = 0; j < launches.length; j++) {
      const start = track.findIndex(f => f[j] >= 0);
      assert.ok(start > cleared);
      cleared = track.findIndex(f => f[j] >= 1);
      assert.ok(cleared > start);
      assert.ok(track[frames][j] > 5);
      for (let i = start; i <= cleared; i++) assert.ok(track[i][j] > track[i-1][j]);
    }
    for (let i = frames; i >= 0; i--) assert.deepEqual(at(i), track[i]);
  }
});

test('Only the magnetic caps cross the sightline when a pulse arrives', () => {
  for(const angle of [0,24,54,90,126,180]){
    const pose=phase=>pulsarPose(1.2,390,844,undefined,{...DEFAULT_VIEW,angle,phase});
    const jet=jetOnScreen(pose(0));
    for(let i=0;i<=120;i++){
      const p=pose(i*TAU/120);
      assert.deepEqual(jetOnScreen(p),jet);
      const [x,y]=poleOnScreen(p);
      const z=Math.cos(p.angle)*Math.cos(p.tilt)+Math.sin(p.angle)*Math.sin(p.tilt)*Math.cos(p.phase);
      assert.ok(Math.abs(x*x+y*y+z*z-1)<1e-8);
      if (signal(p.phase,angle,54)>.71)assert.ok(Math.hypot(x,y)<.18);
    }
  }
  const hit=pulsarPose(1.2,390,844,undefined,{...DEFAULT_VIEW,phase:0});
  assert.ok(Math.hypot(...poleOnScreen(hit))<1e-6);
  assert.ok(Math.hypot(...jetOnScreen(hit))>.8);
});

test('The homepage sweep misses once and reaches the observer one turn later before landing', () => {
  const observer = HOME_VIEW;
  const received = pose => signal(pose.phase, pose.angle/RAD, pose.tilt/RAD);
  for (const [w,h] of [[1440,900], [390,844]]) {
    const pose = (p, view = observer) => pulsarPose(p,w,h,undefined,view);
    const miss = pose(.800), hit = pose(.910);
    for (let i=249; i<=900; i++)assert.equal(received(pose(i/1000)),0,'early pulse at P '+i/1000);
    const [x,y] = poleOnScreen(miss);
    assert.ok(Math.abs(x) < .001 && y < -.3, 'The last missed sweep should pass above the observer');
    assert.equal(received(miss), 0);
    assert.ok(Math.abs(hit.phase-miss.phase-TAU) < .001);
    assert.ok(hit.dock < .05 && Math.hypot(...poleOnScreen(hit)) < .001);
    assert.ok(received(hit) > .99);
    const landed = pose(1.2);
    assert.equal(landed.angle, Math.PI/2);
    assert.equal(received({...landed, phase:0}),1);
    assert.equal(received({...landed, phase:Math.PI}),.72);

    const away = pose(.910, {...observer, angle: 15});
    assert.equal(away.phase, hit.phase);
    assert.ok(Math.abs(away.angle/RAD-15) < 1e-7);
    assert.equal(received(away), 0);
  }
});

test('The last bank approaches the reading position without a dip or rebound', () => {
  // Representative resting rectangles on desktop, phone and phone landscape.
  for (const [w,h,box] of [[1440,900,[568,201,824,495]], [390,844,[20,108,350,287]], [844,390,[382,123,430,183]]]) {
    const [x,y,width,height] = box;
    let distance = Infinity;
    for (let i=160; i<=240; i++) {
      const {centre:[cx,cy]} = pulsarPose(i/200,w,h,box);
      const remaining = Math.hypot(cx-x-width/2, cy-y-height/2);
      assert.ok(remaining <= distance, 'leaving the target at P ' + i/200 + ' on ' + w);
      distance = remaining;
    }
    assert.ok(distance < 1e-7);
  }
});

test('Even a saved observer half a turn away keeps the star and wind moving forward', () => {
  for (const phase of [HOME_PHASE, HOME_PHASE-Math.PI, HOME_PHASE+Math.PI]) {
    for (const flow of [DEFAULT_VIEW.flow, DEFAULT_VIEW.flow-Math.PI, DEFAULT_VIEW.flow+Math.PI]) {
      const observer = {...HOME_VIEW, phase, flow};
      const pose = p => pulsarPose(p,1440,900,undefined,observer);
      assert.equal(pose(.69).phase, pulsarPose(.69,1440,900).phase);
      for (const [seconds,pin] of [[8,HOLD.pin],[6,HOLD.pinTouch]]) {
        let previous = pose(.25);
        for (let i=0; i<=seconds*60; i++) {
          const p = transitP(cosmosEase(i/(seconds*60),pin));
          if (p<=.25) continue;
          const current = pose(p);
          const drift = current.flow-previous.flow, spin = current.phase-previous.phase;
          assert.ok(drift>0 && spin>drift, 'spin or wind stalled at P ' + p);
          assert.ok(spin<Math.PI/6, 'saved phase advanced too far at P ' + p);
          previous = current;
        }
        assert.ok(Math.cos(previous.phase-phase) > 1-1e-10);
        assert.ok(Math.cos(previous.flow-flow) > 1-1e-10);
      }
    }
  }
  const firstPrimaryPulse = (TAU-HOME_PHASE)/ROTATION;
  assert.ok(Math.abs(firstPrimaryPulse-.36) < 1e-10);
});

test('The same arrival stream folds into a pulse only on the beam', () => {
  const hits=arrivals(54,54,80);
  assert.deepEqual(hits.filter(p=>p.turn<10),arrivals(54,54,10));
  const fraction=arr=>arr.filter(p=>Math.abs(p.fraction-.5)<.06).length/arr.length;
  assert.ok(fraction(hits)>.4);
  assert.ok(fraction(arrivals(14,54,80))<.2);
});

test('One sightline gives a band, additional sources improve the two-dimensional fix', () => {
  assert.equal(positionFix(1,5).major,undefined);
  const short=positionFix(4,1),long=positionFix(4,36);
  assert.ok(Math.abs(short.major/long.major-6)<1e-8);
  assert.ok(positionFix(2,1).major>short.major);
  const error=p=>Math.hypot(p.x-TARGET[0],p.y-TARGET[1]);
  assert.ok(error(long)<error(short));
});

test('every race on record is listed once, newest first', () => {
  const { races } = json('athletics/page/races.json');
  assert.equal(races.length, 37);
  assert.equal(races.reduce((n, r) => n + (r.legs ? r.legs.length : 1), 0), 39, 'the 39 competition activities, the half Ironman as one race of three legs');
  for (let i = 1; i < races.length; i++) assert.ok(races[i - 1].date >= races[i].date);
  const birkie = races.find(r => r.date === '2026-02-21');
  assert.equal(birkie.official, '2:28:49.04');
  assert.ok(races.every(r => ['ski', 'run', 'tri', 'endurance'].includes(r.sport)));
});

test('the 48: every summit once, in the order climbed, from the hikes behind them', () => {
  const { peaks, hikes } = json('outdoors/page/peaks.json');
  assert.equal(peaks.length, 48);
  assert.equal(new Set(peaks.map(p => p.name)).size, 48);
  assert.ok(peaks.every(p => p.ft >= 4000 && p.ft <= 6288));
  for (let i = 1; i < 48; i++) assert.ok(peaks[i - 1].date <= peaks[i].date);
  assert.equal(peaks.at(-1).date, '2026-08-01');
  assert.equal(hikes.reduce((n, h) => n + h.peaks.length, 0), 48);
});
