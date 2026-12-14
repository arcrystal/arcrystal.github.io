import test from 'node:test';
import assert from 'node:assert/strict';
import {HEAD_KERNEL_AXES,HEAD_KERNEL_SHEARS,HEAD_KERNEL_SUPPORT} from '../../../static/site/scene/ink-material-support.js';
import {projectTank,tankCamera} from '../../../static/site/scene/ink-tank.js';

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const camera=tankCamera(.7);
const corners=Array.from({length:8},(_,i)=>[i&1?1:-1,i&2?1:-1,i&4?1:-1]);
function projectedBox(center,half,aspect,view=camera){
 const p=corners.map(c=>projectTank(...center.map((v,i)=>v+c[i]*half[i]),view,aspect));
 return {lo:[0,1].map(i=>Math.min(...p.map(v=>v[i]))),hi:[0,1].map(i=>Math.max(...p.map(v=>v[i])))};
}
function basis(alpha,theta){
 const s=Math.sin(alpha),c=Math.cos(alpha),u=-Math.sin(theta),v=1.15*Math.cos(theta),L=Math.hypot(u,v),B=[u*c/L,v/L,u*s/L],T=[-s,0,c];
 return [[B[1]*T[2],B[2]*T[0]-B[0]*T[2],-B[1]*T[0]],B,T];
}
function warpedDensity(point,center,metric,B,sigma,seed){
 const d=point.map((p,c)=>(p-center[c])*metric[c]);
 const q=B.map((axis,i)=>axis.reduce((s,v,c)=>s+v*d[c],0)/(sigma*HEAD_KERNEL_AXES[i]));
 q[0]+=HEAD_KERNEL_SHEARS[0]*Math.sin(2.4*q[1]+seed);
 q[1]+=HEAD_KERNEL_SHEARS[1]*Math.sin(2.1*q[0]-seed);
 q[2]+=HEAD_KERNEL_SHEARS[2]*Math.sin(2.6*q[1]+.7*seed);
 return q.reduce((sum,v)=>sum+v*v,0)<=9;
}

test('projected mask contains every warped nonzero voxel and its trilinear reconstruction support',()=>{
 assert.ok(3+Math.hypot(...HEAD_KERNEL_SHEARS)<HEAD_KERNEL_SUPPORT,'Analytic sheared sphere must fit the declared finite support');
 let nonzero=0,reconstructedCorners=0;
 for(const aspect of [390/844,1.6,2.1])for(const cells of [8,20,28,40])for(let variant=0;variant<8;variant++){
  const maskCells=cells<=16?16:32,frame=[.46,.52,.5],half=[.17,.26,.19],cell=half.map(h=>2*h/cells),metric=[Math.max(1,aspect),1,1];
  const center=frame.map((v,c)=>v+half[c]*.24*Math.sin(variant*1.7+c)),sigma=.018+.002*variant,seed=.61+variant*.73,B=basis(variant*.41+.1,variant*.67+.2);
  const support=[0,1,2].map(c=>HEAD_KERNEL_SUPPORT*sigma*Math.sqrt(B.reduce((sum,axis,i)=>sum+(axis[c]*HEAD_KERNEL_AXES[i])**2,0))/metric[c]);
  const expanded=support.map((v,c)=>v+cell[c]+2e-6),lo3=frame.map((v,c)=>Math.max(v-half[c],center[c]-expanded[c])),hi3=frame.map((v,c)=>Math.min(v+half[c],center[c]+expanded[c]));
  const frameBox=projectedBox(frame,half,aspect),occupied=projectedBox(lo3.map((v,c)=>(v+hi3[c])/2),lo3.map((v,c)=>(hi3[c]-v)/2),aspect),span=frameBox.hi.map((v,c)=>v-frameBox.lo[c]);
  const lo=occupied.lo.map((v,c)=>clamp(Math.floor((v-frameBox.lo[c])/span[c]*maskCells)-1,0,maskCells)),hi=occupied.hi.map((v,c)=>clamp(Math.ceil((v-frameBox.lo[c])/span[c]*maskCells)+1,0,maskCells));
  for(let z=0;z<cells;z++)for(let y=0;y<cells;y++)for(let x=0;x<cells;x++){
   const at=[x,y,z],p=frame.map((v,c)=>v-half[c]+(at[c]+.5)*cell[c]);if(!warpedDensity(p,center,metric,B,sigma,seed))continue;nonzero++;
   for(let c=0;c<3;c++)assert.ok(Math.abs(p[c]-center[c])<=support[c]+1e-12,'Finite kernel bound must enclose actual nonzero sample');
   // A trilinear tent can reach one cell from its nonzero sample. Testing
   // all eight corners encloses every point in that tent under this perspective
   // camera; clipping to the frame matches inkVolumeDensity's domain.
   for(const sign of corners){
    const point=p.map((v,c)=>clamp(v+sign[c]*cell[c],frame[c]-half[c],frame[c]+half[c]));
    const screen=projectTank(...point,camera,aspect),index=[0,1].map(c=>clamp(Math.floor((screen[c]-frameBox.lo[c])/span[c]*maskCells),0,maskCells-1));
    assert.ok(index.every((v,c)=>v>=lo[c]&&v<hi[c]),`Mask missed reconstructed support: ${aspect}/${cells}/${variant}`);reconstructedCorners++;
   }
  }
 }
 assert.ok(nonzero>1000);assert.equal(reconstructedCorners,nonzero*8);
});

test('outward mask rounding remains conservative at cell boundaries and Float32 projection rounding',()=>{
 for(const N of [16,32])for(let cell=0;cell<N;cell++)for(const delta of [-1e-7,0,1e-7]){
  const value=(cell+delta)/N,lo=Math.max(0,Math.floor(Math.fround(value)*N)-1),hi=Math.min(N,Math.ceil(Math.fround(value)*N)+1);
  for(const perturb of [-2e-7,0,2e-7]){const lookup=clamp(Math.floor(Math.fround(value+perturb)*N),0,N-1);assert.ok(lookup>=lo&&lookup<hi);}
 }
});

test('the projected box encloses its contents through immersion and descent',()=>{
 const center=[.4,.5,.5],half=[.12,.2,.1];
 for(const P of [.12,.46,.50,.54,.70,1.07,1.12,1.18]){
  const view=tankCamera(P),bounds=projectedBox(center,half,1.6,view);
  for(let i=0;i<100;i++){
   const p=center.map((v,c)=>v+half[c]*Math.sin(i*(1.17+c))),q=projectTank(...p,view,1.6);
   assert.ok(q.slice(0,2).every((v,c)=>v>=bounds.lo[c]-1e-14&&v<=bounds.hi[c]+1e-14));
  }
 }
});
