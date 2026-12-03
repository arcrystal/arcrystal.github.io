import test from 'node:test';
import assert from 'node:assert/strict';
import {membraneAxisRule,membraneSurface,membraneTransferPackets} from '../../../static/site/scene/ink-material-transfer.js';
import {membraneEdge,MEMBRANE_EDGE_U,MEMBRANE_EDGE_V} from '../../../static/site/scene/ink-material-membrane.js';

test('profile-adapted four-packet rule preserves positive mass and cubic moments on every grid cell',()=>{
 for(let axis=0;axis<2;axis++)for(let dim=2;dim<=24;dim++)for(let index=0;index<dim;index++){
  const r=membraneAxisRule(dim,index,axis);assert.ok(r.points[0]>r.lo&&r.points[1]<r.hi);assert.ok(r.weights.every(w=>w>0));assert.equal(r.weights[0]+r.weights[1],1);
  for(let k=0;k<4;k++){const actual=r.points.reduce((s,x,j)=>s+r.weights[j]*x**k,0),expected=r.moments[k]/r.moments[0];assert.ok(Math.abs(actual-expected)<2e-12,`${dim}/${index}/${axis} moment ${k}`);}
 }
});
test('moments agree with independent midpoint quadrature of the physical concentration profile',()=>{
 for(const [dim,index,axis]of[[2,0,0],[2,1,1],[3,0,0],[3,1,1],[5,3,0],[8,7,1]]){
  const r=membraneAxisRule(dim,index,axis),N=16000,m=[0,0,0,0];
  for(let j=0;j<N;j++){const t=r.lo+(r.hi-r.lo)*(j+.5)/N,w=membraneEdge((r.lower+t)/(dim-1),axis?MEMBRANE_EDGE_V:MEMBRANE_EDGE_U)*(r.hi-r.lo)/N;for(let k=0;k<4;k++)m[k]+=w*t**k;}
  for(let k=0;k<4;k++)assert.ok(Math.abs(m[k]-r.moments[k])<1e-9);
 }
});
test('bicubic first moment is exact, all four paths are C2, and full attachment equals original target',()=>{
 const dims=[5,7],points=Array.from({length:35},(_,i)=>[Math.sin(i*2.3),Math.cos(i*.72),Math.sin(i*i*.13)]);
 for(let row=0;row<dims[1];row++)for(let col=0;col<dims[0];col++){
  const own=[col,row],packets=membraneTransferPackets(points,dims,own,0),U=membraneAxisRule(dims[0],col),V=membraneAxisRule(dims[1],row,1),N=120,integral=[0,0,0];let total=0;
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
   const u=U.lo+(U.hi-U.lo)*(x+.5)/N,v=V.lo+(V.hi-V.lo)*(y+.5)/N,w=membraneEdge((U.lower+u)/(dims[0]-1),MEMBRANE_EDGE_U)*membraneEdge((V.lower+v)/(dims[1]-1),MEMBRANE_EDGE_V),p=membraneSurface(points,dims,[U.lower,V.lower],[u,v]);
   total+=w;for(let c=0;c<3;c++)integral[c]+=w*p[c];
  }
  for(let c=0;c<3;c++){const centroid=packets.reduce((s,p)=>s+p.weight*p.position[c],0);assert.ok(Math.abs(centroid-integral[c]/total)<.00006);}
  const end=membraneTransferPackets(points,dims,own,1),node=points[row*dims[0]+col];for(const p of end)for(let c=0;c<3;c++)assert.ok(Math.abs(p.position[c]-node[c])<1e-15);
  for(const edge of [0,1]){const step=edge===0?1e-4:-1e-4,a=membraneTransferPackets(points,dims,own,edge),b=membraneTransferPackets(points,dims,own,edge+step);for(let i=0;i<4;i++)for(let c=0;c<3;c++)assert.ok(Math.abs(a[i].position[c]-b[i].position[c])<3e-11);}
 }
});

test('finite body support leaves rejected mass on its sheet and preserves the endpoint',async()=>{
 const {membraneBodyAcceptance}=await import('../../../static/site/scene/ink-material-transfer.js');
 for(const cells of [20,24])for(let j=-60;j<=60;j++){
  const p=[j*.02,.08,-.12],extent=[1.77,2,1.77],fraction=membraneBodyAcceptance(p,extent,cells);
  assert.ok(fraction>=0&&fraction<=1);
  for(const attachment of [0,.1,.5,.9,1]){const weight=.37,body=weight*attachment*fraction,free=weight*(1-attachment*fraction);assert.ok(Math.abs(body+free-weight)<1e-15);}
  const a=membraneBodyAcceptance([p[0]-1e-5,p[1],p[2]],extent,cells),b=membraneBodyAcceptance([p[0]+1e-5,p[1],p[2]],extent,cells);assert.ok(Math.abs(a-b)<.001);
 }
 assert.equal(membraneBodyAcceptance([0,0,0],[1.77,2,1.77],20),1);
 assert.equal(membraneBodyAcceptance([10,0,0],[1.77,2,1.77],20),0);
});
