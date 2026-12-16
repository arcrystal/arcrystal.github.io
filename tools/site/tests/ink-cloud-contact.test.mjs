import test from 'node:test';
import assert from 'node:assert/strict';
import {turnInkWake} from '../../../static/site/scene/ink-wake.js';
import {cloudContacts} from '../../../static/site/scene/ink-cloud-contact.js';
import {PLUMES,plumeBend,plumeLength,plumeCapRadius,plumeRingDepth} from '../../../static/site/scene/ink-tank.js';

test('the moving lip follows the tangent of its own current from impact through the turn',()=>{
 const step=1e-5;
 for(const plume of PLUMES)for(const [time,aspect] of [[.15,1.6],[.45,.46],[.51,1.6],[.68,2.4],[.89,1.6]]){
  assert.ok(plumeBend(plume,0,true,time,aspect).every(x=>x===0));
  const end=plumeLength(plume,.69);
  for(let i=1;i<=64;i++){
   const depth=end*i/64;
   const left=plumeBend(plume,depth-step,false,time,aspect),right=plumeBend(plume,depth+step,false,time,aspect);
   const direction=plumeBend(plume,depth,true,time,aspect);
   for(let k=0;k<2;k++)assert.ok(Math.abs((right[k]-left[k])/(2*step)-direction[2+k])<1e-7);
  }
 }
});

test('the converging plumes turn past each other in depth before the carbon rises',()=>{
 for(const aspect of [.46,1.6,2.4]){
  function lips(time){
   return PLUMES.slice(0,2).map(p=>{
    const r=plumeCapRadius(p,time,aspect),y=plumeRingDepth(plumeLength(p,time),r,p,time);
    const [dx,dz]=plumeBend(p,y,false,time,aspect);
    return {x:p.x*Math.max(1,aspect)+dx,y,z:p.z+dz,r};
   });
  }
  const entering=lips(.25),meeting=lips(.48),leaving=lips(.66);
  const gap=pair=>pair[1].x-pair[0].x;
  assert.ok(gap(entering)-gap(meeting)>1.45*meeting[0].r,'real travel toward each other');
  assert.ok(gap(leaving)-gap(meeting)>.55*meeting[0].r,'the two fronts part');
  assert.ok(meeting[0].z-meeting[1].z>.09,'carbon passes on the near side');
  assert.ok(meeting[0].y>meeting[1].y+.06,'carbon undercuts the milk');
  assert.ok(leaving[0].y<leaving[1].y-.02,'the leading carbon turns back up');
  assert.deepEqual(lips(.48),meeting,'the stroke retraces on reverse');
 }
});

test('the two smaller plumes pass in front of their neighbours in turn and recede on the return stroke',()=>{
 for(const aspect of [.46,1.6,2.4]){
  const field=cloudContacts(aspect,1);
  const incoming=field.at(.28),first=field.at(.48),second=field.at(.57),returning=field.at(.705);
  for(const [small,large,pass] of [[2,1,first],[3,0,second]]){
   const gap=frame=>frame.heads[small][2]-frame.heads[large][2];
   assert.ok(gap(incoming)<-.02&&gap(pass)>.005&&gap(returning)<-.01);
   const dx=frame=>Math.abs(frame.heads[small][0]-frame.heads[large][0]);
   assert.ok(dx(incoming)-dx(first)>.05,'the neighbours converge before the second turn');
   const impulse=id=>Array.from(first.flow.slice(id*12,id*12+12)).filter((v,k)=>k%4===0&&v>.02);
   assert.ok(impulse(small).some(v=>impulse(large).includes(v)),'the pair share a pressure impulse');
  }
  assert.deepEqual(field.at(.48),first,'the meeting repeats after rewinding past the return');
 }
});

test('contact faces are reciprocal in tank space and activate only as both heads reach them',()=>{
 for(const aspect of [.47,1.6,2.4]){
  const field=cloudContacts(aspect);
  assert.ok(field.at(.05).flow.every((v,i)=>i%4!==0||v===0));
  const {face,flow}=field.at(.59);
  let active=0;
  for(let i=0;i<flow.length;i+=4){
   if(flow[i]<=0)continue;
   active++;
   assert.ok(face[i+3]<1.55);
   const partner=flow.findIndex((v,j)=>j%4===0&&j!==i&&v===flow[i]&&flow[j+1]===-flow[i+1]&&flow[j+2]===flow[i+2]);
   assert.ok(partner>=0);
   for(let k=0;k<3;k++)assert.ok(Math.abs(face[i+k]+face[partner+k])<1e-6);
   assert.ok(Math.abs(flow[i+3]+flow[partner+3]-1)<1e-6);
  }
  assert.ok(active>=4);
 }
});

test('a meeting drives coherent lateral motion into the intake and leaves entry and landed pigment anchored',()=>{
 const field=cloudContacts(1.6);
 const trail=t=>{const p=[.4,.34,.76];field.carry(p,3,t,.85,2.94,1.07,-.11);return p;};
 const p=trail(.59),next=trail(.5901);
 assert.ok(Math.hypot(p[0]-.4,p[1]-.34,p[2]-.76)>.005);
 assert.ok(Math.hypot(...next.map((v,i)=>v-p[i]))<.0005);
 for(let i=0;i<12;i++)trail(i/10);
 assert.deepEqual(trail(.59),p);
 assert.deepEqual(trail(1.04),[.4,.34,.76]);
 const hit=[.4,0,.76];field.carry(hit,3,.59,0,2.94,1.07,-.11);
 assert.deepEqual(hit,[.4,0,.76]);
});

test('the shed sheet rolls out of plane while retaining its local pigment volume',()=>{
 const p=[1.34,-.27,.37],sample=q=>turnInkWake(q.slice(),0,.51);
 const bent=sample(p);
 assert.ok(Math.abs(bent[2]-p[2])>.02);
 const step=.00001;
 const [a,b,c]=p.map((_,axis)=>{
  const left=p.slice(),right=p.slice();left[axis]-=step;right[axis]+=step;
  const lo=sample(left);
  return sample(right).map((x,k)=>(x-lo[k])/(2*step));
 });
 const jacobian=a[0]*(b[1]*c[2]-b[2]*c[1])-b[0]*(a[1]*c[2]-a[2]*c[1])+c[0]*(a[1]*b[2]-a[2]*b[1]);
 assert.ok(Math.abs(jacobian-1)<1e-6);
 assert.deepEqual(turnInkWake(p.slice(),0,.20),p);
 assert.deepEqual(sample([0,0,0]),[0,0,0]);
});
