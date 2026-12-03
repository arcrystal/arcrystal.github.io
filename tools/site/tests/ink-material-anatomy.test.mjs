import test from 'node:test';
import assert from 'node:assert/strict';
import { materialAnatomyField,materialAnatomyTable,prepareAnatomyStream,sampleAnatomyStream } from '../../../static/site/scene/ink-material-anatomy.js';
import { DETAIL,TYPES,TALL } from '../../../static/site/scene/staunton.js';
import { seeded } from '../../../static/site/scene/ink-tank.js';

test('destinations include the king cross and all eight queen pearls',()=>{
 const c=DETAIL.cross;assert.ok(materialAnatomyField(0,0,c[4]-.018,0)<0);
 assert.ok(materialAnatomyField(0,c[1]*.85,c[0],0)<0);
 const q=DETAIL.tines;
 for(let i=0;i<8;i++){const a=i*Math.PI/4;assert.ok(materialAnatomyField(1,q[0]*Math.cos(a),q[1],q[0]*Math.sin(a))<0);}
});

test('anatomy volume quadrature converges and agrees with the board profile resolution',()=>{
 for(let type=0;type<6;type++){
  const low=materialAnatomyTable(type),high=materialAnatomyTable(type,96,256);
  assert.ok(Math.abs(low.volume-high.volume)/high.volume<.01,`${TYPES[type]} volume changes by less than 1% with refinement`);
  const rng=seeded(881+type);let reference=0,different=0;
  for(let i=0;i<40000;i++){
   const x=(rng()-.5)*.92,y=rng()*TALL[TYPES[type]],z=(rng()-.5)*.92;
   const a=materialAnatomyField(type,x,y,z)<0,b=materialAnatomyField(type,x,y,z,true)<0;
   reference+=b;different+=a!==b;
  }
  assert.ok(different/reference<.002,`${TYPES[type]} shared lookup shape disagreement is below 0.2%`);
 }
});

test('a jaw-bound fold rises through the knight and turns toward the muzzle inside the carved neck',()=>{
 const h=TALL.N,stream=prepareAnatomyStream(3,[.335,.11*h,.03],.94,1);
 const at=t=>{const p=sampleAnatomyStream(stream,t);p[1]+=.5*h;return p;};
 const entry=at(0),poll=at(.5),jaw=at(1);
 assert.ok(entry[0]<-.10 && poll[1]>entry[1]+.15 && poll[1]>jaw[1]+.11);
 assert.ok(jaw[0]>poll[0]+.27);
 for(let i=0;i<=64;i++)assert.ok(materialAnatomyField(3,...at(i/64))<=0);
});

test('rook folds circle the barrel and align with their own crenellations before reaching the notches',()=>{
 const h=TALL.R,reach=.225;
 for(let j=0;j<6;j++){
  const angle=(j+.5)*Math.PI/3,target=[reach*Math.cos(angle),h*.5-.014,reach*Math.sin(angle)];
  const stream=prepareAnatomyStream(4,target,.94,j%2?1:-1);
  for(let i=0;i<=64;i++){
   const p=sampleAnatomyStream(stream,i/64);p[1]+=.5*h;
   if(p[1]>h-DETAIL.crenel[0])assert.ok(materialAnatomyField(4,...p)<.002,'crown stream follows the occupied tooth');
  }
  assert.ok(Math.hypot(...Array.from(stream.slice(0,3),(x,k)=>x-target[k]))>.3);
 }
});
