// node --test tools/site/tests/*.test.mjs    The Science experiments' maths (science/page/sims/) and
// the data behind Racing and Outdoors.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULT_VIEW, pulsarPose, signal } from '../../../static/site/scene/pulsar-model.js';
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
    const v={...DEFAULT_VIEW,angle:63,phase:5.81};
    const box=[.33*w,.27*h,.66*w,.54*h];
    const a=pulsarPose(1.2,w,h,box,v),b=pulsarPose(1.2,box[2],box[3],undefined,v);
    assert.ok(Math.abs(a.centre[0]-box[0]-b.centre[0])<1e-7);
    assert.ok(Math.abs(a.centre[1]-box[1]-b.centre[1])<1e-7);
    for(const k of ['size','phase','angle','tilt','roll'])assert.ok(Math.abs(a[k]-b[k])<1e-7);
    assert.ok(Math.abs(Math.sin(a.phase)-Math.sin(v.phase))<1e-7);
    assert.equal(pulsarPose(.23,w,h).birth,0);
    const shots=Array.from({length:241},(_,i)=>pulsarPose(i/200,w,h,box,v));
    for(let i=240;i>0;i--) assert.deepEqual(pulsarPose(i/200,w,h,box,v),shots[i]);
  }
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
