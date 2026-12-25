import test from 'node:test';
import assert from 'node:assert/strict';
import {potential,omega,bakeClock,epicyclic2,orbitStep,dissipativeImpulse,fitHistory,hermite,ACCRETION} from '../../../static/site/scene/accretion-plan.js';
import {makeOptics,referenceRay,impactAt,impactIndex,OPTICS} from '../../../static/site/scene/accretion-optics.js';
import {capsulePoint,trackPoint,TRACK,RUBBER,PAINT,orbitDrift} from '../../../static/site/scene/track-plan.js';
import {GRAVITY_SECONDS,glassRaw,glassEase,HOLD,holdFor,transitP,DISC_CLOCK,integratedRamp,racingScrollFollower} from '../../../static/site/lerp.js';
import {BAKE} from '../../../static/site/scene/dew-config.js';
const close=(a,b,e=1e-10)=>assert.ok(Math.abs(a-b)<e,`${a} versus ${b}`);
test('Paczyński–Wiita orbits: frequency, ISCO, ten-orbit conservation',()=>{
 assert.ok(epicyclic2(2.9)<0&&epicyclic2(3.1)>0);close(epicyclic2(3),0);
 for(const r of [3.6,6,12]){
  const dt=ACCRETION.dt,period=2*Math.PI/omega(r);let s=[r,0,0,-r*omega(r)];
  const E=q=>.5*(q[2]**2+q[3]**2)+potential(Math.hypot(q[0],q[1])),L=q=>q[0]*q[3]-q[1]*q[2],e=E(s),l=L(s);let errE=0,errL=0;
  for(let t=0;t<period*10;t+=dt){s=orbitStep(s,dt);errE=Math.max(errE,Math.abs((E(s)-e)/e));errL=Math.max(errL,Math.abs((L(s)-l)/l));}
  assert.ok(errE<.001&&errL<.001,`${r}: energy ${errE}, angular momentum ${errL}`);
 }
});
test('pair dissipation: symmetric impulse, nonpositive mechanical work, exact heat',()=>{
 const mi=.2,mj=.7,vi=1.4,vj=-.3,result=dissipativeImpulse(mi,mj,vi-vj,5,.8,.12);
 const a=vi+result.impulse/mi,b=vj-result.impulse/mj;
 close(mi*a+mj*b,mi*vi+mj*vj);
 const before=.5*(mi*vi*vi+mj*vj*vj),after=.5*(mi*a*a+mj*b*b);
 assert.ok(after<before);close(before-after,result.heat);
});
test('Schwarzschild table resolves the shadow and far-side arc against reference rays',()=>{
 const optics=makeOptics();close(OPTICS.shadow,3*Math.sqrt(3)/2);
 for(const b of [2.601,2.62,2.7,3,5,12])for(const angle of [1.4,2.6,4,5.4]){
  const a=optics.sample(b,angle),b0=referenceRay(b,angle,.0004);
  if(a>0&&b0>0)assert.ok(Math.abs(1/a-1/b0)*50<.5,`ray ${b}/${angle}`);
 }
 for(let i=0;i<OPTICS.impact;i+=3)close(impactIndex(impactAt(i)),i,1e-8);
});
test('capsule morph stays nested and finishes at the exact shared track',()=>{
 for(let s=0;s<=1;s+=.05)for(let phase=0;phase<1;phase+=.017){
  const m=s*s*s*(s*(s*6-15)+10),a=.25*m;let prev=-1;
  for(let q=0;q<=1;q+=.125){const p=capsulePoint(phase,q,s),r=Math.hypot(Math.max(Math.abs(p[0])-a,0),p[1]);assert.ok(r>prev);prev=r;}
 }
 for(let lane=0;lane<8;lane++)for(let phase=0;phase<1;phase+=.017){const a=capsulePoint(phase,(lane+.5)/8,1),b=trackPoint(phase,lane);close(a[0],b[0]);close(a[1],b[1]);}
});
test('the rubber chart stays on the same lane across both bends, including the phase wrap',()=>{
 for(let lane=0;lane<TRACK.lanes;lane++){
  for(let row=0;row<RUBBER.rowsPerLane;row++){
   for(const offset of [.31,.5,.69]){
    const radial=lane+(row+offset)/RUBBER.rowsPerLane;
    for(const cell of [0,127,255,383,RUBBER.columns-1]){
     const phase=(cell+offset)/RUBBER.columns;
     const [x,y]=capsulePoint(phase,radial/TRACK.lanes,1);
     const r=Math.hypot(Math.max(0,Math.abs(x)-TRACK.straight),y);
     close((r-TRACK.inner)/TRACK.lane,radial);
     const wrapped=trackPoint(phase-1,radial-.5);
     close(x,wrapped[0]);close(y,wrapped[1]);
    }
   }
  }
 }
});
test('the last grains seat and all nine wakes cool before the resting track takes over',()=>{
 const latest=RUBBER.first+RUBBER.spread+RUBBER.scatter;
 assert.ok(RUBBER.brake>.86&&RUBBER.brake<RUBBER.first);
 assert.ok(latest+.072<1.11,'the final grain has merged before its draw pass retires');
 for(let j=0;j<=TRACK.lanes;j++){
  const start=PAINT.ignition+PAINT.stagger*j/TRACK.lanes;
  assert.ok(start<1.02&&start+PAINT.lap>1.02,'each lap crosses the camera lift');
  const u=(1.13-start)/PAINT.lap;
  assert.ok(u>1.125&&u*(1.22-.22*u)-PAINT.delay>=1,'the spark is out and the paint wraps');
  for(const pin of [HOLD.pin,HOLD.pinTouch]){
   const seconds=(glassRaw(start+PAINT.lap,pin)-glassRaw(start,pin))*(holdFor('glass',pin).pin*pin+HOLD.leadIn)/.6;
   assert.ok(seconds>1.2&&seconds<3,'a visible lap within the existing scroll distance');
  }
 }
});
test('polar Hermite cache preserves unwrapped revolutions and stationary pre-birth',()=>{
 const h=[];for(let t=2;t<=30;t+=.1)h.push(t,8+.1*Math.sin(t),-t*3,.1*Math.cos(t),-3,0);
 const f=fitHistory(h,30,50);
 for(const [a,b] of f.segments){assert.ok(b[0]>a[0]);const p=hermite(a,b,(a[0]+b[0])/2);assert.ok(Number.isFinite(p[0])&&Number.isFinite(p[1]));}
 assert.ok(h.at(-4)<-80,'angle never wraps');
});
test('Gravity follows the same reversible 20.75-second score on desktop and touch',()=>{
 close(GRAVITY_SECONDS,20.75);
 for (const pin of [HOLD.pin,HOLD.pinTouch]) {
  const h=holdFor('glass',pin);
  const seconds=(h.pin*pin+h.leadIn)/.6;
  close(seconds,GRAVITY_SECONDS);
  const t=P=>seconds*glassRaw(P,pin);
  for(const [p,time] of [[.18,3.37],[.24,4.24],[.318,5.65],[.385,6.87],[.43,7.55],[.488,8.40],
                         [.518,8.91],[.530,9.34],[.535,9.67],[.540,9.93],[.548,10.18],
                         [.564,10.60],[.582,11.04],[.599,11.46],[.62,11.98],[.667,13.23],
                         [.86,16.75],[1.037,19.05],[1.135,20.29],[1.2,20.75]]) close(t(p),time,1e-5);
  close(t(.530)-t(.522),.314,.01); // the sky bends while there is still light
  close(t(.54)-t(.530),.59,.01); // the shadow grows before the first collision
  close(t(.552)-t(.532),.83,.01); // one ripple before the rocky pair breaks
  close(t(.5689)-t(.564),.122,.005); // limbs compress before fracture
  close(t(.599)-t(.582),.42,.01);
  close(t(.667)-t(.63),.98,.01); // ice fans out and starts turning before the push in
  close(seconds-t(.86),4,1e-5);
  const steps=Array.from({length:72},(_,i)=>t(.549+i/1000)-t(.548+i/1000));
  assert.ok(Math.max(...steps)<1.18*Math.min(...steps),'no pause in the run of impacts');
  close(seconds-t(PAINT.ignition),3.08,.01);
  close(t(1.14)-t(1.02),1.50,.01); // lifting the camera and unfolding the straights
  close(t(PAINT.ignition+PAINT.lap)-t(PAINT.ignition),1.91,.01);
  let previous=-1;
  for(let i=0;i<=1400;i++){
   const P=(i-200)/1000,raw=glassRaw(P,pin);
   assert.ok(raw>previous);
   close(transitP(glassEase(raw,pin)),P,1e-7);
   previous=raw;
  }
 }
});
test('the launch times and full simulation duration survive the change in display speed',()=>{
 const old=P=>BAKE.slow*(P-BAKE.from)+(1-BAKE.slow)*integratedRamp(P,...BAKE.ramp);
 for(let i=530;i<=640;i++)close(bakeClock(i/1000),old(i/1000));
 close(bakeClock(BAKE.to),old(BAKE.to));
});
test('the motion clock advances uniformly through formation, eclipse, impacts and landing',()=>{
 const {from,steady,radius}=DISC_CLOCK, seconds=GRAVITY_SECONDS;
 const speed=(bakeClock.phase(.86)-bakeClock.phase(from))/(seconds*(glassRaw(.86)-glassRaw(from)));
 assert.ok(speed>2 && speed<4);
 for(const pin of [HOLD.pin,HOLD.pinTouch]){
  let previous,step;
  for(let i=0;i<=seconds*60;i++){
   const P=transitP(glassEase(i/(seconds*60),pin));
   if(previous>.2 && P<.94){
    // The underlying scene score still changes speed smoothly.
    const ratio=(P-previous)/step;
    assert.ok(ratio>1/1.07 && ratio<1.07, `P ${P}, speed ratio ${ratio}`);
   }
   close(bakeClock.seconds(P),i/60,.000001);
   if(previous>=from){
    close((bakeClock.phase(P)-bakeClock.phase(previous))*60,speed,.0002);
    if(previous>=steady && P<RUBBER.brake){
     close((bakeClock(P)-bakeClock(previous))*BAKE.rate*omega(radius)*60,speed,.0002);
    }
   }
   step=P-previous;
   previous=P;
  }
 }
});
test('a long look at the disc cannot amplify the next scroll or change the seated grains',()=>{
 let angle=0;
 for(let i=0;i<7200;i++)angle=orbitDrift(angle,.81,1/60);
 assert.ok(Math.abs(angle)<=Math.PI);
 close(orbitDrift(angle,.82,1/60)-angle,.51/60);
 close(orbitDrift(angle,RUBBER.brake,1/60),angle);
 close(orbitDrift(angle,.62,1/60),0);
});
test('Racing absorbs small wheel steps without overshooting and responds immediately to seeks',()=>{
 for(const pin of [HOLD.pin,HOLD.pinTouch]){
  const follow=racingScrollFollower(pin),dt=1/60,start=glassRaw(.76,pin);
  const end=start+.02;
  close(follow(start,dt),start);
  const first=follow(end,dt);
  assert.ok(first>start && first<start+.005);
  let last=first;
  for(let i=0;i<10;i++){
   const p=follow(end,dt);
   assert.ok(p>=last && p<=end);
   last=p;
  }
  close(last,end,.0001);
  const back=follow(start,dt);
  assert.ok(back<last && back>start);
  close(follow(start,0),start);
  close(follow(.98,dt),.98);
  close(follow(.2,dt),.2);
 }
});
// The fragment shader inverts a partly released lens during the handoff.
// Exercise every painted lane against the worker's actual primary image table.
test('lane paint stays registered to the same rays as the cooling debris',()=>{
 const {forward}=makeOptics(),{forwardR:n,forwardAngle:m,minR,maxR}=OPTICS;
 let worst=0;
 for(let row=0;row<m;row++){
  const psi=.001+(Math.PI-.002)*row/(m-1),k=Math.sin(psi);
  if(k<Math.cos(ACCRETION.inclination))continue;
  const impact=r=>{
   const x=Math.log(r/minR)/Math.log(maxR/minR)*(n-1),i=Math.floor(x),a=2*(row*n+i);
   return forward[a]+(forward[a+2]-forward[a])*(x-i);
  };
  for(let t=1;t<20;t++){
   const project=r=>r*k+(impact(r)-r*k)*t/20;
   const lo=project(3.6),slope=8.4/(project(12)-lo);
   for(let j=0;j<=16;j++){
    const target=3.6+8.4*j/16,b=project(target);
    let r=3.6+(b-lo)*slope;
    for(let i=0;i<2;i++)r+=(b-project(r))*slope;
    worst=Math.max(worst,Math.abs(project(r)-b)*90);
   }
  }
 }
 assert.ok(worst<.25,`projection mismatch of ${worst} CSS px`);
});
