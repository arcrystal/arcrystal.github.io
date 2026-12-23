import test from 'node:test';
import assert from 'node:assert/strict';
import { vortexPlan, vortexPlanTexels, vortexSharp, VORTEX, transitP, cosmosEase, cosmosStorm, HOLD, holdFor } from '../../../static/site/lerp.js';
import { GIANTS } from '../../../static/site/scene/giants.js';
import {
  stormPlan, stormTurns, stormCurrents, stormFormation, CONTACT, IGNITION, stormRelease, waveDistance,
} from '../../../static/site/scene/vortex-plan.js';

for (const [w, h, touch, count] of [
  [1440,900,false,4000], [390,844,true,684], [320,568,true,390],
  [844,390,true,684], [1920,810,false,4815],
]) {
  const pitch=touch?22:18, cols=Math.round(w/pitch), rows=Math.round(h/pitch);
  const plan=vortexPlan(cols,rows);

  test(`The ${w}×${h} vortex lifts the centre before both edges at each height`, () => {
    // Compare quarters within each height band so the upward sweep cancels
    // out and neighbouring tiles can still peel away in irregular groups.
    for (let band=0; band<3; band++) {
      const sums=[0,0,0,0], counts=[0,0,0,0];
      for (let r=Math.floor(band*rows/3); r<Math.floor((band+1)*rows/3); r++) {
        for (let c=0; c<cols; c++) {
          const q=Math.floor(4*(c+.5)/cols);
          sums[q]+=plan.leave[r*cols+c];
          counts[q]++;
        }
      }
      const [left,innerLeft,innerRight,right]=sums.map((sum,i)=>sum/counts[i]);
      assert.ok(innerLeft<left, `Left edge lifted too early in band ${band}`);
      assert.ok(innerRight<right, `Right edge lifted too early in band ${band}`);
    }
  });

  test(`The ${w}×${h} sky ignites at the actual destination of every carrier`, () => {
    const tex=vortexPlanTexels(plan);
    const s=stormPlan(w,h,plan);
    assert.equal(cols*rows,count);
    assert.equal(s.stars.length,w<700?8:14);
    assert.equal(s.primary,s.stars.length);
    assert.deepEqual(s,stormPlan(w,h,vortexPlan(cols,rows)));
    const covered=new Set();
    for(let i=0;i<s.wakes;i++){
      const id=s.data[2*i+1];
      assert.ok(id>=0 && id<count && !covered.has(id));
      covered.add(id);
      if(i>=s.primary)assert.ok(s.data[2*id] > 0 && s.data[2*id]<.5);
    }
    for(const [k,star] of s.stars.entries()){
      const {x,y,source,dest,leave,land}=star;
      assert.equal(x,w*GIANTS[k].x);
      assert.equal(y,h*GIANTS[k].y);
      assert.equal(s.data[2*source],1);
      assert.equal(s.data[2*k+1],source);
      assert.equal(Math.floor(y/h*rows)*cols+Math.floor(x/w*cols),dest);
      assert.equal(tex[source*4],dest);
      assert.equal(tex[source*4+1],Math.fround(leave));
      assert.equal(tex[dest*4+2],Math.fround(land));
      assert.ok(Math.abs(land-leave-VORTEX.d)<1e-7);
      assert.equal(vortexSharp([x,y],tex[dest*4+3],land,[w,h]),0);
      assert.equal(vortexSharp([x,y],tex[dest*4+3],1.2,[w,h]),1);
    }
  });

  test(`The ${w}×${h} pressure front starts at contact and clears every corner in either direction`, () => {
    const [x, y, radius, unit] = stormRelease(IGNITION.start, w, h);
    assert.equal(radius, 0);
    assert.equal(unit, Math.min(w,h));
    assert.equal(x, w/2);
    assert.equal(y, h/2);
    const sample = i => stormRelease(transitP(cosmosEase(i / frames, touch ? HOLD.pinTouch : HOLD.pin)), w, h);
    const frames = 60 * (touch ? 6 : 8);
    const forward = Array.from({ length: frames + 1 }, (_, i) => sample(i));
    const finish = stormRelease(IGNITION.end, w, h);
    assert.deepEqual(forward[0], [x, y, 0, unit]);
    assert.deepEqual(forward.at(-1), finish);
    for (const u of [0, w]) for (const v of [0, h])
      assert.ok(finish[2] - waveDistance(u - x, v - y) > .265 * unit);
    for (let i = frames; i > 0; --i) {
      assert.deepEqual(sample(i), forward[i]);
      const advance = forward[i][2] - forward[i - 1][2];
      assert.ok(advance >= 0 && advance < .08 * finish[2]);
    }
  });
}

test('The two spirals accelerate from a slow drift to three turns a second at contact',()=>{
  for(const [touch,pin,duration] of [[false,HOLD.pin,8],[true,HOLD.pinTouch,6]]){
    const frames=60*duration;
    const P=Array.from({length:frames+1},(_,i)=>transitP(cosmosEase(i/frames,pin)));
    const angles=P.map(p=>stormTurns(p,touch));
    assert.equal(angles[0],0);
    let peak=0, atPeak=0, previous=0;
    for(let i=1;i<=frames;i++){
      // Include the ambient 1.4 radians/s that plays during a scroll.
      const speed=60*(angles[i]-angles[i-1])+1.4/(2*Math.PI);
      assert.ok(speed>0 && speed<3.3);
      if(P[i]<0)assert.ok(speed<.45);
      if(P[i]>.075 && P[i]<CONTACT)assert.ok(speed>previous);
      if(P[i]<.41 && speed>peak){peak=speed;atPeak=P[i];}
      assert.ok(Math.abs(speed-previous)<.1 || i===1);
      previous=speed;
    }
    assert.ok(peak>2.9 && peak<3.1 && Math.abs(atPeak-CONTACT)<.01);
    for(let i=frames;i>0;i--){
      assert.equal(stormTurns(transitP(cosmosEase(i/frames,pin)),touch),angles[i]);
      if(P[i]>=.38){
        const original=(P[i]+.2)*50/(2*Math.PI)+cosmosStorm(P[i]);
        assert.ok(Math.abs(original-angles[i]-(touch?2:1))<1e-8);
      }
    }
  }
});

for (const [device, pin] of [['desktop', HOLD.pin], ['phone', HOLD.pinTouch]]) {
  test(`The ${device} spirals approach from opposite ends and join smoothly in either direction`, () => {
    const hold = holdFor('cosmos', pin);
    const screens = hold.leadIn + pin * hold.pin + hold.leadOut;
    const frames = Math.round(60 * screens / .6);
    const sample = i => {
      const raw = i / frames;
      // The leading scissor follows the strip in raw scroll distance.
      const clip = Math.max(0, hold.leadIn - raw * screens);
      const P = transitP(cosmosEase(raw, pin));
      const [bottom, top, light, bridge] = stormFormation(P, clip, pin === HOLD.pinTouch);
      if (clip >= .05) assert.equal(light, 0);
      if (P < CONTACT) assert.ok(top < .5 && bottom > .5 && bridge === 0);
      else assert.ok(top === .5 && bottom === .5);
      return [bottom, top, light, bridge];
    };
    const run = Array.from({length: frames + 1}, (_, i) => sample(i));
    assert.ok(run.some(([bottom, top, light]) => light > .9 && bottom < 1 && bottom - top > .15),
      'Both tips should be visible with open space between them');
    // The crown can still be in shadow, but the two eyes are already
    // moving when the ripples leave the bridge. Neither waits to catch up.
    for (let i = Math.ceil(.86 * frames / screens); i < frames; i++) {
      const [bottom, top] = run[i - 1], [b, t] = run[i];
      if (b === .5) break;
      assert.ok(b < bottom && t > top, 'A current stalled before contact');
      assert.ok(bottom - b < .006 && t - top < .006, 'A tip jumped during its approach');
    }
    assert.deepEqual(stormFormation(CONTACT), [.5, .5, 1, 0]);
    assert.equal(run.at(-1)[3], 1);
    for (let i = frames; i > 0; i--) {
      const [bottom, top, light, bridge] = run[i - 1];
      const [b, t, l, joined] = run[i];
      assert.ok(b <= bottom && t >= top && l >= light && l - light < .15);
      assert.ok(joined >= bridge && joined - bridge < .1);
      assert.deepEqual(sample(i - 1), run[i - 1]);
    }
  });
}

test('The crown and cube crest shed sparks in sequence and clear before the sky', () => {
  const current = P => stormCurrents(P, 7);
  assert.deepEqual(current(-.2), []);
  assert.deepEqual(current(1.2), []);
  for (const [P, kind] of [[.05, 0], [.37, 1]]) {
    const arcs = current(P);
    assert.equal(arcs.length, 1);
    assert.equal(arcs[0].kind, kind);
    assert.ok(arcs[0].heat > .5);
  }
  for (const P of [.95, 1, 1.05, 1.1, 1.15]) {
    assert.ok(current(P).every(arc => arc.heat === 0));
  }
});

test('Spark clocks follow their moving filaments smoothly and are seekable in either direction', () => {
  for (const [touch,pin,seconds] of [[false,HOLD.pin,8], [true,HOLD.pinTouch,6]]) {
    const frames = seconds * 60;
    const sample = i => {
      const P = transitP(cosmosEase(i / frames, pin));
      const turn = stormTurns(P, touch) * 2 * Math.PI - 10 + 1.4 * i / 60;
      const arcs = stormCurrents(P, turn);
      for (const arc of arcs) {
        assert.ok(arc.heat >= 0 && arc.heat <= arc.light && arc.light <= 1);
        if (arc.kind === 1) {
          const height = (P - .13) * 1.83;
          assert.ok(Math.abs(arc.phase + 9 * height - turn) < 1e-10);
        }
      }
      return arcs;
    };
    const run = Array.from({length:frames + 1}, (_, i) => sample(i));
    for (let i = frames; i > 0; --i) {
      assert.deepEqual(sample(i), run[i]);
      for (let kind = 0; kind < 3; ++kind) {
        const a = run[i-1].find(x => x.kind === kind);
        const b = run[i].find(x => x.kind === kind);
        if (a && b) assert.ok(b.phase > a.phase && b.phase - a.phase < .4);
        assert.ok(Math.abs((b?.heat ?? 0) - (a?.heat ?? 0)) < .08);
        assert.ok(Math.abs((b?.light ?? 0) - (a?.light ?? 0)) < .08);
      }
    }
  }
});
