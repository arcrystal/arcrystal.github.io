import test from 'node:test';
import assert from 'node:assert/strict';
import {occupancyLayout,occupancyIndex,occupancyPoint,acceptedShare,pairWetting,OCCUPANCY} from '../../../static/site/scene/ink-occupancy.js';

const near=(a,b,e=1e-12)=>assert.ok(Math.abs(a-b)<=e,`${a} != ${b}`);

test('every piece owns a distinct bounded object-space volume, with a finer featured knight',()=>{
 for(const mobile of [false,true]){
  const a=occupancyLayout(32,mobile),b=occupancyLayout(32,mobile);assert.deepEqual(a,b);
  assert.equal(a.slots.length,32);assert.equal(a.width,OCCUPANCY.width);
  let end=0;
  for(const [i,s]of a.slots.entries()){
   assert.equal(s.id,i);assert.ok(s.offset>=end);assert.equal(s.offset%256,0);assert.equal(s.count,s.n**3);
   assert.equal(occupancyIndex(s,0,0,0),s.offset);
   assert.equal(occupancyIndex(s,s.n-1,s.n-1,s.n-1),s.offset+s.count-1);
   end=s.offset+s.count;
  }
  assert.ok(a.count>=end);assert.ok(a.width*a.height>=a.count);
  assert.ok(a.slots[0].n>a.slots[1].n);
 }
});

test('voxel centers stay inside the same model frame used by the production cavity ray',()=>{
 const slot=occupancyLayout(1).slots[0],h=1.3;
 for(const [x,y,z]of [[0,0,0],[slot.n-1,slot.n-1,slot.n-1],[8,17,21]]){
  const p=occupancyPoint(slot,x,y,z,h);
  assert.ok(p[0]>-.55&&p[0]<.55&&p[1]>0&&p[1]<h&&p[2]>-.55&&p[2]<.55);
  near((p[0]+.55)/1.1*slot.n-.5,x);near(p[1]/h*slot.n-.5,y);near((p[2]+.55)/1.1*slot.n-.5,z);
 }
});

test('material acceptance cannot create ink or overfill exhausted receivers',()=>{
 for(const [offer,cap,mass]of [[0,1,0],[.2,1,0],[2,1,.8],[.5,1,1],[3,0,0]]){
  const a=acceptedShare(offer,cap,mass),gain=offer*a;
  assert.ok(a>=0&&a<=1&&gain>=0&&gain<=offer);
  assert.ok(mass+gain<=Math.max(cap,mass)+1e-12);
  near(offer-gain+mass+gain,offer+mass);
 }
 assert.equal(acceptedShare(1,1,1),0);
 assert.equal(acceptedShare(0,1,0),0);
 near(acceptedShare(2,1,.8),.1);
});

test('neighbor wetting is equal and opposite, including capillary guidance',()=>{
 for(const [a,b,ca,cb,pa,pb]of [[.7,.1,1,1,0,0],[.01,.8,.3,1.2,.3,.1],[0,.2,1,1,.2,0],[1,1,1,1,0,.7]]){
  const f=pairWetting(a,b,ca,cb,1/60,pa,pb),opposite=pairWetting(b,a,cb,ca,1/60,pb,pa);
  near(f,-opposite);near((a+f)+(b-f),a+b);
  assert.ok(a+6*f>=-1e-12&&a+6*f<=ca+1e-12);
  assert.ok(b-6*f>=-1e-12&&b-6*f<=cb+1e-12);
 }
 assert.equal(pairWetting(.5,.5,0,1,1/60),0);
});

test('stopped supply permits connected redistribution without increasing occupied mass',()=>{
 const n=27,capacity=Float64Array.from({length:n},()=>1),mass=new Float64Array(n);mass[13]=.95;
 const total=a=>a.reduce((s,x)=>s+x,0),initial=total(mass);
 for(let t=0;t<240;t++){
  const next=mass.slice();
  for(let i=0;i<n-1;i++){
   const f=pairWetting(mass[i],mass[i+1],capacity[i],capacity[i+1],1/60);
   next[i]+=f;next[i+1]-=f;
  }
  mass.set(next);near(total(mass),initial,1e-12);
  assert.ok(mass.every((m,i)=>m>=0&&m<=capacity[i]));
 }
 assert.ok(mass[12]>0&&mass[14]>0,'available ink can enter neighboring cells');
 assert.ok(mass[13]<.95,'the original filament thickens adjacent volume');
});
