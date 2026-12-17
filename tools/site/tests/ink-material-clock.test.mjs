import test from 'node:test';
import assert from 'node:assert/strict';
import { INK_BREATH,SCULPTURE_PERIOD,createInkMaterialClock,materialTimeAt,materialTimeFor,breathAmplitude,massAt } from '../../../static/site/scene/ink-material-clock.js';
import { CAMERA,PLUMES,plumeBend,plumeCapRadius,plumeLength,plumeRingDepth,plumeRollClock,projectTank,tankCamera } from '../../../static/site/scene/ink-tank.js';
import {inkLens,inkScreenPoint,KNIGHT_SHOT} from '../../../static/site/scene/ink-assembly.js';
import { HOLD,holdFor,inkRaw,inkEase,transitP } from '../../../static/site/lerp.js';
const near=(a,b,e=1e-9)=>assert.ok(Math.abs(a-b)<=e,`${a} != ${b}`);
const run=(clock,P,start,end,dt=1/120,options={})=>{let result;for(let t=start;t<=end+dt*.01;t+=dt)result=clock.sample(P,t,options);return result;};

test('idle starts after a quarter second and returns to precisely the same prepared material each cycle',()=>{
  const clock=createInkMaterialClock();
  near(run(clock,.82,0,.24).envelope,0);
  assert.ok(run(clock,.82,.25,1).envelope>.99);
  for(let t=0;t<9;t+=.031){
    const a=materialTimeAt(.82,t),b=materialTimeAt(.82,t+9);
    near(a.material,b.material);assert.ok(Math.abs(a.material-.82)<=.008+1e-10);
  }
});

test('turning points change direction continuously rather than jumping phases',()=>{
  const e=1e-4,t=INK_BREATH.period/4;
  const before=materialTimeAt(.82,t-e).material,at=materialTimeAt(.82,t).material,after=materialTimeAt(.82,t+e).material;
  assert.ok(at>=before&&at>=after);near(before,after);
  assert.ok(Math.abs(at-before)/e<1e-5);
});

test('starting and stopping input does not reset the oscillator or snap its envelope',()=>{
  const c=createInkMaterialClock();run(c,.82,0,2);
  const a=c.sample(.82,2),b=c.sample(.82001,2.00001,{input:true});
  assert.ok(Math.abs(a.offset-b.offset)<1e-6);
  assert.ok(b.phase>a.phase);
  const moving=run(c,.82001,2.01,3,1/120,{input:true});assert.ok(moving.envelope<.001);
});

test('idle envelope is frame-rate independent across its activation boundary',()=>{
  const c60=createInkMaterialClock(),c120=createInkMaterialClock();
  near(run(c60,.8,0,1,1/60).envelope,run(c120,.8,0,1,1/120).envelope,1e-10);
});

test('fine folds travel downward through a whole held breath and freeze while hidden',()=>{
  for(const hz of [30,60,120]){
    const clock=createInkMaterialClock();
    let previous=run(clock,.65,0,.25,1/hz).heldSeconds;
    near(previous,0);
    for(let i=Math.floor(.25*hz)+1;i<=10*hz;i++){
      const {heldSeconds}=clock.sample(.65,i/hz);
      assert.ok(heldSeconds>=previous);
      previous=heldSeconds;
    }
    near(previous,10-.25-2*INK_BREATH.response/4.744,1e-8);
    near(clock.sample(.65,11,{hidden:true}).heldSeconds,previous);
    near(clock.sample(.65,20).heldSeconds,previous);
  }
});

test('hidden and disabled playback freezes and resumes without catch-up',()=>{
  const c=createInkMaterialClock();const a=run(c,.82,0,2);
  c.sample(.82,2.01,{hidden:true});const b=c.sample(.82,40);
  near(a.phase,b.phase);near(a.material,b.material);
  c.sample(.82,40.01,{enabled:false});const d=c.sample(.82,100);
  near(b.phase,d.phase);
  const afterGap=c.sample(.82,400);near(d.phase,afterGap.phase);
});

test('mass excursion is capped using the actual collected-mass curve',()=>{
  const curve={times:Float32Array.from([.7,.8,.81,.9]),values:Float32Array.from([0,0,1,1])};
  near(massAt(curve,.805),(.805-curve.times[1])/(curve.times[2]-curve.times[1]),1e-8);
  const sites=[{impact:.3,depart:1.05}],A=breathAmplitude(.805,sites,[curve]);
  assert.ok(A<.001);
  const peak=materialTimeAt(.805,2.25,{sites,massCurves:[curve]}),trough=materialTimeAt(.805,6.75,{sites,massCurves:[curve]});
  assert.ok(massAt(curve,peak.bodyTimes[0])-massAt(curve,trough.bodyTimes[0])<=.06001);
});

test('early breath cannot undo impact and departure is exactly stable',()=>{
  const site={impact:.24,depart:.96};
  for(let P=.24;P<.30;P+=.0001)assert.ok(materialTimeFor(P,-.008,site)>=site.impact);
  for(const P of [.952,.96,1.04])near(materialTimeFor(P,.008,site),P);
  const a=materialTimeAt(.82,2.25,{sites:[site,{impact:.3,depart:1.1}]});
  assert.equal(a.bodyTimes.length,2);
});

test('reset reconstructs a fresh clock deterministically',()=>{
  const a=createInkMaterialClock(),b=createInkMaterialClock();run(a,.76,0,2);a.reset();
  const x=run(a,.8,3,5),y=run(b,.8,3,5);near(x.material,y.material);near(x.phase,y.phase);
});

test('one current circulates at a steady rate through the bank and first landings',()=>{
  for(const pin of [HOLD.pin,HOLD.pinTouch]){
    const hold=holdFor('ink',pin),seconds=(hold.pin*pin+hold.leadIn)/.6;
    const clock=createInkMaterialClock(),rates=[];
    const sample=p=>clock.sample(p,seconds*inkRaw(p,pin)).sculptureSeconds;
    let prev=sample(.68);
    for(let i=681;i<=1050;i++){
      const next=sample(i/1000),dt=seconds*(inkRaw(i/1000,pin)-inkRaw((i-1)/1000,pin));
      rates.push(360*(next-prev)/(SCULPTURE_PERIOD*dt));
      prev=next;
    }
    assert.ok(Math.min(...rates)>=20 && Math.max(...rates)<=40);
    assert.ok(Math.max(...rates)<1.10*Math.min(...rates),'no burst as the lens widens');
  }
});

test('a forming ridge retraces its phase on reverse and circulates through a long pause',()=>{
  const clock=createInkMaterialClock(),forward=[];
  const angle=seconds=>2*Math.PI*seconds/SCULPTURE_PERIOD;
  for(let i=0;i<=240;i++)forward.push(clock.sample(.76+i*.001,i/60));
  for(let i=239;i>=120;i--){
    const reverse=clock.sample(.76+i*.001,(480-i)/60);
    near(reverse.sculptureSeconds,forward[i].sculptureSeconds);
    near(reverse.flowSeconds,forward[i].flowSeconds);
  }
  const pausedFrame=165,at=forward[pausedFrame].anchor;
  const hold=run(clock,at,6.01,9.01),later=run(clock,at,9.02,25.02);
  near(later.sculptureSeconds-hold.sculptureSeconds,16.01,.012);
  near(later.flowSeconds,hold.flowSeconds);
  const first=clock.sample(at-.000001,25.02001),delta=angle(first.sculptureSeconds-later.sculptureSeconds);
  assert.ok(Math.abs(Math.sin(delta))<.001 && Math.cos(delta)>.999,'resuming from a long pause retains its wet ridge');
  for(let i=1;i<=120;i++){
    const original=forward[pausedFrame-i];
    const moving=clock.sample(original.anchor,25.02+i/60);
    if(i===120)near(angle(moving.sculptureSeconds),angle(original.sculptureSeconds),1e-9);
  }
});

test('scroll resumes in the intended direction after any length of hold',()=>{
  for(const duration of [1,3.6,5.25,8,9.5,13,19,38]){
    for(const direction of [-1,1]){
      const clock=createInkMaterialClock();
      let prev=run(clock,.92,0,duration,1/60);
      for(let frame=1;frame<=300;frame++){
        const next=clock.sample(.92+direction*frame*.0006,duration+frame/60);
        const delta=next.sculptureSeconds-prev.sculptureSeconds;
        const turn=delta-SCULPTURE_PERIOD*Math.round(delta/SCULPTURE_PERIOD);
        assert.ok(direction*turn>=-1e-8,`ridge reversed after a ${duration}-second pause`);
        prev=next;
      }
    }
  }
});

test('the plunge starts during the dive and can finish at fixed scroll',()=>{
  const c=createInkMaterialClock();
  const parked=.48;
  let entry;
  const at=frame=>CAMERA.start+(parked-CAMERA.start)*frame/120;
  for(let frame=0;frame<=120;frame++)entry=c.sample(at(frame),frame/60);
  assert.ok(entry.precipitation>.42 && entry.precipitation<.45,'the foreground curls are spreading below the surface');
  let prior=entry;
  for(let frame=1;frame<=900;frame++){
    const sample=c.sample(parked,2+frame/60);
    assert.equal(sample.anchor,parked);
    assert.ok(sample.precipitation>=prior.precipitation-1e-12);
    assert.ok(sample.flowSeconds>prior.flowSeconds);
    prior=sample;
  }
  near(prior.precipitation,.675);
  // Scrolling into collection rejoins its original perspective and clock.
  near(c.sample(.751,17.02).precipitation,.751);
  c.sample(CAMERA.start-.01,17.04);
  let replay;
  for(let frame=0;frame<=120;frame++)replay=c.sample(at(frame),17.06+frame/60);
  near(replay.precipitation,entry.precipitation,1e-10);
});

test('stopping just beyond the waterline advances the ink before camera travel resumes',()=>{
  const parked=(CAMERA.start+CAMERA.end)/2+.015;
  const c=createInkMaterialClock(),entry=c.sample(parked,0);
  const held=run(c,parked,1/60,9,1/60);
  assert.ok(held.precipitation>entry.precipitation+.30);
  near(held.anchor,parked);
});

test('a slow continuous approach arrives at the same point in the plunge',()=>{
  const c=createInkMaterialClock();
  let arrival;
  for(let frame=0;frame<=1800;frame++)arrival=c.sample(CAMERA.start+(CAMERA.end-CAMERA.start)*frame/1800,frame/30);
  near(arrival.precipitation,createInkMaterialClock().sample(CAMERA.end,0).precipitation);
});

test('the steady surface feed picks up smoothly with the lens during the descent',()=>{
  for(const pin of [HOLD.pin,HOLD.pinTouch]){
    const hold=holdFor('ink',pin),span=hold.pin*pin+hold.leadIn;
    const clock=createInkMaterialClock(),rates=[];
    const time=x=>inkRaw(x,pin)*span/.6;
    let prev=clock.sample(.33,time(.33));
    for(let i=331;i<=CAMERA.end*1000;i++){
      const P=i/1000,next=clock.sample(P,time(P));
      const speed=(next.precipitation-prev.precipitation)/(time(P)-time(prev.anchor));
      if(rates.length){
        const ratio=speed/rates.at(-1);
        assert.ok(ratio>.978&&ratio<1.017,'no sudden change in the feed');
      }
      rates.push(speed);
      prev=next;
    }
    // Across the surface the mist should keep a steady pace. A second
    // surge here reads as a separate beat before the first intake.
    const peak=Math.max(...rates);
    assert.ok(peak<.43&&Math.min(...rates)>.36);
    assert.ok(peak<1.10*Math.min(...rates));
    let easing=false;
    for(let i=1;i<rates.length;i++){
      if(rates[i]<rates[i-1]-1e-5)easing=true;
      if(easing)assert.ok(rates[i]<rates[i-1]+1e-5,'a single smooth acceleration and release');
    }
  }
});

test('the lens follows the poured ink into a turn that begins above the waterline',()=>{
  const {follow,start,end}=CAMERA;
  const clock=createInkMaterialClock();
  const at=p=>clock.sample(p,0);
  const first=at(start),crossing=at((start+end)/2),clear=at(end);
  assert.ok(follow<start && inkLens(start)[2]>inkLens(follow)[2]);
  assert.ok(inkLens(crossing.anchor)[2]>1.06 && inkLens(clear.anchor)[2]>1.2);
  for(const plume of PLUMES.slice(0,2)){
    const turn=s=>plumeRollClock(plume,s.material,s.flowSeconds);
    const depth=s=>plumeLength(plume,s.material);
    assert.ok(turn(crossing)-turn(first)>.5 && turn(crossing)-turn(first)<.85,'the crest is already curling at the surface');
    assert.ok(turn(clear)>turn(crossing) && depth(clear)>depth(crossing));
    assert.ok(turn(at(.69))-turn(clear)<Math.PI/4,'no extra spin between immersion and the first deposits');
  }
});

test('the leading plume slows progressively while its lip keeps turning through submersion',()=>{
  for(const pin of [HOLD.pin,HOLD.pinTouch]){
    const hold=holdFor('ink',pin),seconds=(hold.pin*pin+hold.leadIn)/.6;
    const plume=PLUMES[0],clock=createInkMaterialClock();
    const pose=P=>{
      const t=seconds*inkRaw(P,pin),s=clock.sample(P,t);
      return {t,depth:plumeLength(plume,s.material),turn:plumeRollClock(plume,s.material,s.flowSeconds)};
    };
    const speeds=[];
    let prev=pose(CAMERA.end-.046);
    for(let i=-45;i<=0;i++){
      const next=pose(CAMERA.end+i*.001),dt=next.t-prev.t;
      speeds.push([(next.depth-prev.depth)/dt,(next.turn-prev.turn)/dt]);
      prev=next;
    }
    for(let i=1;i<speeds.length;i++){
      const ratio=speeds[i][0]/speeds[i-1][0];
      assert.ok(ratio>.975&&ratio<1,'the head loses downward speed gradually');
    }
    const turns=speeds.map(pair=>pair[1]);
    assert.ok(turns[0]<2.4 && turns.at(-1)>.94*turns[0]);
    for(let i=1;i<turns.length;i++)assert.ok(turns[i]<turns[i-1] && turns[i]>.997*turns[i-1]);
  }
});

test('the projected lips, local turn and lens stay smooth from first impact through intake',()=>{
  for(const [pin,aspect] of [[HOLD.pin,1.6],[HOLD.pinTouch,390/844]]){
    const h=holdFor('ink',pin),seconds=(h.pin*pin+h.leadIn)/.6;
    const clock=createInkMaterialClock(),dt=1/60,touch=pin===HOLD.pinTouch;
    let previous,zoomRate=0;
    // Measure the projected lips at equal playback intervals, including
    // the angular motion of the folds within each descending plume.
    for(let time=seconds*inkRaw(CAMERA.follow,pin);time<seconds*inkRaw(KNIGHT_SHOT.near,pin);time+=dt){
      const P=transitP(inkEase(time/seconds,pin)),view=tankCamera(P);
      const {material:q,flowSeconds}=clock.sample(P,time),zoom=inkLens(P)[2];
      const turn=plumeRollClock(PLUMES[0],q,flowSeconds);
      const angularRate=previous?(turn-previous.turn)/dt:0;
      if(previous && time>=2.1 && time<=2.95){
        assert.ok(angularRate>0 && angularRate<2.4);
        assert.ok((angularRate-previous.angularRate)/dt<1.1,'no kick as mist fills the frame');
      }
      const lips=PLUMES.slice(0,2).map(p=>{
        const y=plumeRingDepth(plumeLength(p,q),plumeCapRadius(p,q,aspect),p,q);
        const [dx,dz]=plumeBend(p,y,false,q,aspect);
        const [x,v]=projectTank(p.x+dx/Math.max(1,aspect),y,p.z+dz,view,aspect);
        return inkScreenPoint(P,1,1,x,v);
      });
      if(previous){
        const rate=(zoom-previous.zoom)/dt;
        assert.ok(rate>=-1e-10 && Math.abs(rate-zoomRate)/dt<(touch?.92:.62),'one continuous push into the knight');
        zoomRate=rate;
        for(const [i,[x,y]] of lips.entries()){
          const [u,v]=previous.lips[i];
          // The waterline moves up through the lens here. Bound both
          // that motion and the sideways swing of the two lips.
          assert.ok(Math.hypot(x-u,y-v)/dt<(touch?.65:.56),'the lips glide through their turn');
          assert.ok(Math.abs(x-u)/dt<(P<=.69?.11:touch?.61:.43),'no sudden sideways sweep');
        }
      }
      previous={zoom,lips,turn,angularRate};
    }
  }
});

test('a late foreground jet never overtakes the dive in a single burst',()=>{
  for(const pin of [HOLD.pin,HOLD.pinTouch]){
    const hold=holdFor('ink',pin),seconds=(hold.pin*pin+hold.leadIn)/.6;
    const clock=createInkMaterialClock();
    const foreground=PLUMES.filter(p=>p.depthBand==='front');
    const peaks=foreground.map(()=>0);
    let previous=clock.sample(CAMERA.start,0);
    for(let i=1;i<=700;i++){
      const P=CAMERA.start+(.69-CAMERA.start)*i/700;
      const dt=(inkRaw(P,pin)-inkRaw(previous.anchor,pin))*seconds;
      const next=clock.sample(P,inkRaw(P,pin)*seconds);
      foreground.forEach((p,j)=>{
        const speed=(plumeLength(p,next.material)-plumeLength(p,previous.material))/dt;
        assert.ok(speed>=0);
        peaks[j]=Math.max(peaks[j],speed);
      });
      previous=next;
    }
    const median=peaks.sort((a,b)=>a-b)[1];
    assert.ok(median>0 && peaks.at(-1)<1.6*median,'later drops match the pace of the leading plumes');
  }
});

test('two full turns travel through clear water when the dive pauses below the surface',()=>{
  const parked=.43;
  const clock=createInkMaterialClock(),plumes=PLUMES.filter(p=>p.depthBand==='front');
  const phase=(p,s)=>plumeRollClock(p,s.material,s.flowSeconds);
  const row=(p,s)=>1-projectTank(p.x,plumeLength(p,s.material),p.z,tankCamera(parked),1.6)[1];
  const start=clock.sample(parked,0);
  const tracks=plumes.map(p=>({angle:phase(p,start),row:row(p,start),turns:0}));
  for(let i=1;i<=60*12;i++){
    const s=clock.sample(parked,i/60);
    for(const [id,p] of plumes.entries()){
      const track=tracks[id];
      if(track.turns===2||phase(p,s)<track.angle+2*Math.PI)continue;
      assert.ok(row(p,s)-track.row>.04,'the tip visibly advances during each turn in the fixed view');
      track.row=row(p,s);track.angle+=2*Math.PI;track.turns++;
    }
  }
  assert.ok(tracks.every(t=>t.turns===2));
});

test('rolling folds retrace the submerged scrub through the first deposits at any playback speed',()=>{
  const clock=createInkMaterialClock(),frames=[];
  for(let i=0;i<=450;i++){
    const P=.5+.001*i,s=clock.sample(P,i/90);
    if(i>0)assert.ok(s.precipitation>frames[i-1].precipitation);
    if(P>=.69)near(s.precipitation,P);
    if(i>0 && P<=.913)assert.ok(s.flowSeconds>frames[i-1].flowSeconds);
    if(P>.913)near(s.flowSeconds,frames[i-1].flowSeconds);
    frames.push(s);
  }
  for(let i=449;i>=0;i--){
    const reverse=clock.sample(frames[i].anchor,450/90+(450-i)/30);
    near(reverse.flowSeconds,frames[i].flowSeconds);
    near(reverse.material,frames[i].material);
    near(reverse.sculptureSeconds,frames[i].sculptureSeconds);
  }
});

test('a held roll continues into the first deposits and resumes scrolling without a phase reset',()=>{
  for(const P of [.58,.65,.69,.71,.735,.765,.80,.825,.86,.89]){
    for(const direction of [-1,1]){
      const clock=createInkMaterialClock(),held=run(clock,P,0,8,1/60);
      const moving=clock.sample(P+direction*.0001,8+1/60);
      assert.ok(direction*(moving.flowSeconds-held.flowSeconds)>0);
      assert.ok(Math.abs(moving.flowSeconds-held.flowSeconds)<.006);
      assert.ok(direction*(moving.precipitation-held.precipitation)>0);
      near(moving.precipitation,held.precipitation,.0002);
    }
  }
});

test('the foreground plumes carry a gentle turn into the passing sculptures',()=>{
  for(const pin of [HOLD.pin,HOLD.pinTouch]){
    const hold=holdFor('ink',pin),span=hold.pin*pin+hold.leadIn;
    const clock=createInkMaterialClock(),plumes=PLUMES.filter(p=>p.depthBand==='front');
    const start=inkRaw(CAMERA.end,pin)*span,finish=inkRaw(.735,pin)*span;
    const entry=clock.sample(CAMERA.end,0);
    let s=entry;
    for(let frame=1;start+.6*frame/60<finish;frame++){
      const P=transitP(inkEase((start+.6*frame/60)/span,pin));
      s=clock.sample(P,frame/60);
    }
    for(const plume of plumes){
      const turns=(plumeRollClock(plume,s.material,s.flowSeconds)-plumeRollClock(plume,entry.material,entry.flowSeconds))/(2*Math.PI);
      assert.ok(turns>.13&&turns<.18,`plume ${plume.id} completes ${turns} turns`);
    }
  }
});
