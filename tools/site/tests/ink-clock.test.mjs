import test from 'node:test';
import assert from 'node:assert/strict';
import { createInkClock,INK_CLOCK,playPace,leadLimit } from '../../../static/site/scene/ink-clock.js';
import { HOLD } from '../../../static/site/lerp.js';

const FRAME=1/60;
// Plays a clock through a list of [seconds, scroll speed in screens/s] segments,
// moving P at the Play-the-page pace times the speed. Returns every frame.
function play(segments,{P=.3,pin=HOLD.pin,clock=createInkClock()}={}){
  const frames=[];let now=0;
  for(const [seconds,speed] of segments){
    for(let t=0;t<seconds;t+=FRAME){
      P=Math.max(-.2,Math.min(1.2,P+speed/INK_CLOCK.play*playPace(P,pin)*FRAME));
      now+=1000*FRAME;
      frames.push({P,...clock.update({P,dt:FRAME,vel:speed,pin,now})});
    }
  }
  return frames;
}

test('the Play-the-page pace covers the whole hold in its own duration',()=>{
  for(const [pin,seconds] of [[HOLD.pin,26.9],[HOLD.pinTouch,14.6]]){
    let P=-.2,t=0;
    while(P<1.2&&t<120){P+=playPace(P,pin)*.01;t+=.01;}
    assert.ok(Math.abs(t-seconds)<.6,`hold ${pin}: ${t.toFixed(2)} s`);
  }
  assert.ok(playPace(.8,HOLD.pinTouch)>playPace(.8,HOLD.pin),'touch plays faster');
});

test('the story never falls behind the scroll and leads it by at most its limit',()=>{
  const frames=play([[4,.6],[12,0],[3,.6],[8,0],[2,1.8],[6,0],[3,-.6],[5,0],[30,.6]],{P:.2});
  for(const f of frames){
    assert.ok(f.Q>=f.P-1e-9,`Q ${f.Q} behind P ${f.P}`);
    assert.ok(f.Q<=f.P+leadLimit(f.Q)+1e-9,`Q ${f.Q} too far ahead of ${f.P}`);
    assert.ok(f.F>=f.Q-1e-9,'formation never trails the story');
  }
  const end=frames.at(-1);assert.ok(end.P>1.03);assert.ok(Math.abs(end.Q-end.P)<1e-9,'the band takes over on scroll');
});

test('at rest the film runs in slow motion and the story creeps on',()=>{
  const frames=play([[3,.6],[10,0]],{P:.6});
  const resting=frames.slice(-120);
  for(const f of resting)assert.ok(Math.abs(f.rho-INK_CLOCK.rest)<.01,`rest rate ${f.rho}`);
  const dTau=resting.at(-1).tau-resting[0].tau,dt=(resting.length-1)*FRAME;
  assert.ok(Math.abs(dTau/dt-INK_CLOCK.water*INK_CLOCK.rest)<.01,'tau runs at the rest rate');
  const moving=frames.slice(60,180);
  for(const f of moving)assert.ok(Math.abs(f.rho-1)<.05,`Play rate ${f.rho}`);
  const restStart=frames[180],last=frames.at(-1);
  assert.ok(last.Q>restStart.Q,'the story creeps at rest');
  assert.ok(last.F>last.Q,'formation creeps past the story at rest');
  for(let i=1;i<frames.length;i++)assert.ok(frames[i].Q>=frames[i-1].Q-1e-12&&frames[i].F>=frames[i-1].F-1e-12&&frames[i].tau>frames[i-1].tau);
});

test('formation waits at rest for the last drop before the seeds may gather',()=>{
  const early=play([[1,.6],[90,0]],{P:.55}).at(-1);
  assert.ok(early.Q<INK_CLOCK.landed,'the story is still among the drops');
  assert.ok(early.F<=INK_CLOCK.formFloor+.012,`F ${early.F} crept past the floor`);
  assert.ok(play([[1,.6],[60,0]],{P:.67}).at(-1).F>.75,'once every drop is in, formation creeps on');
});
test('per film second, formation runs at rest as it does in Play',()=>{
  const f=play([[3,.6],[12,0]],{P:.80});
  const rate=(a,b)=>(b.F-a.F)/(b.tau-a.tau)*INK_CLOCK.water/playPace((a.F+b.F)/2);
  assert.ok(Math.abs(rate(f[60],f[150])-1)<.06&&Math.abs(rate(f.at(-300),f.at(-1))-1)<.06);
});

test('the film rate eases and never more than doubles in a tenth of a second',()=>{
  const frames=play([[2,0],[2,3],[2,0],[1,.6],[1,0],[2,2]],{P:.4});
  const per=Math.round(.1/FRAME);
  for(let i=per;i<frames.length;i++)assert.ok(frames[i].rho<=2.0001*frames[i-per].rho,`surge at ${i}`);
  assert.ok(Math.max(...frames.map(f=>f.rho))<=INK_CLOCK.fast+1e-9);
});

test('a reverse responds at once and sheds the lead; the water stays slow',()=>{
  const clock=createInkClock();
  const a=play([[2,.6],[6,0]],{P:.7,clock}),before=a.at(-1);
  assert.ok(before.Q-before.P>.01,'a lead built up at rest');
  const b=play([[1,-.6]],{P:before.P,clock});
  assert.ok(b[2].Q<before.Q,'the story moves back within two frames');
  assert.ok(b.at(-1).Q-b.at(-1).P<.25*(before.Q-before.P),'the lead is shed');
  for(const f of b)assert.ok(f.rho<=INK_CLOCK.rest+.001,'reverse does not run the water fast');
});

test('pausing the page resumes the film without restarting it',()=>{
  const clock=createInkClock();
  const a=play([[2,.6],[4,0]],{P:.75,clock}),last=a.at(-1);
  // Unseen for five seconds at the same scroll position.
  const r=clock.update({P:last.P,dt:5,vel:0,now:a.length*1000*FRAME+5000});
  assert.ok(Math.abs(r.Q-last.Q)<.002,'no jump back to the scroll');
  // Unseen, and the page moved: it starts afresh at the scroll.
  const s=clock.update({P:last.P+.2,dt:5,vel:0,now:a.length*1000*FRAME+11000});
  assert.equal(s.Q,last.P+.2);assert.ok(Math.abs(s.F-s.Q)<.002);
});

test('on a phone the story and the formation creep at the phone\'s own Play pace',()=>{
  const pin=HOLD.pinTouch,frames=play([[2,.6],[8,0]],{P:.78,pin});
  const a=frames.at(-120),b=frames.at(-1),dt=(119)*FRAME;
  const rate=(b.F-a.F)/dt,expected=INK_CLOCK.rest*playPace((a.F+b.F)/2,pin);
  assert.ok(Math.abs(rate/expected-1)<.05,`F creeps at ${rate} P/s, expected ${expected}`);
});

test('a 30 Hz display still runs the water at full speed',()=>{
  const clock=createInkClock();let P=.5,tau0=null,now=0;
  for(let i=0;i<150;i++){P+=playPace(P)/30;now+=1000/30;const c=clock.update({P,dt:1/30,vel:.6,now});if(i===60)tau0=c.tau;}
  assert.ok(Math.abs((clock.tau-tau0)/(89/30)/INK_CLOCK.water-1)<.03);
});

test('the test hook reproduces the old full-speed water and the scroll-locked story',()=>{
  globalThis.window={__inkClock:{lead:0,rest:1}};
  try{
    const frames=play([[2,.6],[6,0]],{P:.8});
    for(const f of frames.slice(-120)){assert.ok(Math.abs(f.rho-1)<1e-3);assert.equal(f.Q,f.P);}
  }finally{delete globalThis.window;}
});
