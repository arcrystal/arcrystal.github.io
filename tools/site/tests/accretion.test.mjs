import test from 'node:test';
import assert from 'node:assert/strict';
import {potential,omega,epicyclic2,orbitStep,dissipativeImpulse,fitHistory,hermite,ACCRETION} from '../../../static/site/scene/accretion-plan.js';
import {makeOptics,referenceRay,impactAt,impactIndex,OPTICS} from '../../../static/site/scene/accretion-optics.js';
import {capsulePoint,trackPoint,TRACK,RUBBER,PAINT,orbitDrift} from '../../../static/site/scene/track-plan.js';
import {glassRaw,glassEase,HOLD,holdFor,transitP,DISC_TURN,integratedRamp,racingScrollFollower} from '../../../static/site/lerp.js';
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
test('planet formation gives time to the luminous disc while impacts, debris and lap keep their spacing',()=>{
 for (const [pin,seconds,gather,contact,orbit,disc,finish] of [
  [HOLD.pin,18.5,1.42,6.21,3.38,1.89,4.33],
  [HOLD.pinTouch,13.5,.97,4.24,2.44,1.32,3.51],
 ]) {
  const h=holdFor('glass',pin);
  close((h.pin*pin+h.leadIn)/.6,seconds);
  const t=P=>seconds*glassRaw(P,pin);
  close(t(.43)-t(.226),gather,.01);
  close(t(.54),contact,.01);
  close(t(.62)-t(.54),pin===HOLD.pin?1.79:1.24,.01);
  close(t(.80)-t(.62),orbit,.01);
  close(t(.86)-t(.80),disc,.01);
  close(seconds-t(PAINT.ignition),finish,.01);
  let previous=-1;
  for(let i=0;i<=1400;i++){
   const P=(i-200)/1000,raw=glassRaw(P,pin);
   assert.ok(raw>previous);
   close(transitP(glassEase(raw,pin)),P,1e-7);
   previous=raw;
  }
 }
});
const [a,b,d]=DISC_TURN;
const phase=P=>(integratedRamp(P,a,b)-integratedRamp(P,b,d))*4*Math.PI/(d-a);
test('the extra disc turn starts in the debris and coasts into the pressure wave',()=>{
 assert.ok(a<.80 && .80<b && b<.86 && .86<d && d<RUBBER.first);
 close(phase(a),0);
 close(phase(d),2*Math.PI);
 for(const P of [a,d]) close((phase(P+1e-6)-phase(P-1e-6))/2e-6,0,1e-5);
 for(let i=1;i<=500;i++) assert.ok(phase(a+(d-a)*i/500)>phase(a+(d-a)*(i-1)/500));
});
test('steady playback keeps adjacent frames close in speed through the collisions and the extra turn',()=>{
 for(const [pin,seconds] of [[HOLD.pin,18.5],[HOLD.pinTouch,13.5]]){
  let drift=0,previous,steps;
  for(let i=0;i<=seconds*60;i++){
   const P=transitP(glassEase(i/(seconds*60),pin));
   drift=orbitDrift(drift,P,1/60);
   const angle=phase(P)+drift;
   const frame=[P,19*P+angle];
   if(previous){
    const delta=frame.map((v,k)=>v-previous[k]);
    if(P>.20 && P<.94){
     // A fixed scroll used to change speed by over 30% in one frame.
     for(const k of P>.73?[0,1]:[0]){
      const ratio=delta[k]/steps[k];
      assert.ok(ratio>1/1.07 && ratio<1.07, `P ${P}, speed ratio ${ratio}`);
     }
    }
    steps=delta;
   }
   previous=frame;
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
