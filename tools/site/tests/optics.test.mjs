import test from 'node:test';
import assert from 'node:assert/strict';
import { exposure, intensity } from '../../../science/page/sims/interference.js';
import { backproject, histogram, knightSurface, pointCloud } from '../../../science/page/sims/imaging-scan.js';
import { CENTER, DENSITY, PRECISION, PS_PER_RADIUS, VOLUME, scanPath } from '../../../science/page/sims/imaging-model.js';

const near = (a,b,tolerance=1e-10) => assert.ok(Math.abs(a-b)<tolerance,a+' differs from '+b);

test('orthogonal path labels remove the cross term, diagonal projections recover complementary fringes', () => {
  const angle=Math.PI/4;
  for(let i=-128;i<=128;i++) {
    const x=i/128;
    const [p,q]=intensity(x,false);
    const [h,v]=intensity(x,true);
    const [plus,minus]=intensity(x,true,angle);
    assert.ok(Math.min(p,q,h,v,plus,minus)>=0);
    near(h,v);
    near(plus+minus,h+v);
    near(plus,(p+q)/2);
    const [a,b]=intensity(x,true,.19);
    near(a+b,h+v);
  }
  near(intensity(0,true,angle)[1],0);
  near(intensity(1/11,true,angle)[0],0);
  assert.ok(intensity(1/11,true,angle)[1]>.45);
});

test('sorted photons retain both coordinates and polarization while the exposure grows', () => {
  let seed=73;
  const camera=exposure(true,true,8000,()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
  camera.expose(500);
  const entries=()=>Array.from({length:camera.count},(_,i)=>[camera.x[i],camera.y[i],camera.output[i]]);
  const first=entries();
  camera.expose(9000);
  assert.equal(camera.count,8000);
  assert.deepEqual(entries().slice(0,500),first);
  const visibility=[0,0], counts=[0,0];
  for(const [x,y,tag] of entries()) {
    assert.ok(x>=0 && x<=1 && y>=0 && y<=1);
    counts[tag]++;
    visibility[tag]+=Math.cos(22*Math.PI*(x-.5));
  }
  near(counts[0]/camera.count,.5,.025);
  near(visibility[0]/counts[0],.5,.04);
  near(visibility[1]/counts[1],-.5,.04);
  near((visibility[0]+visibility[1])/camera.count,0,.03);
});

test('one confocal return encodes a round trip and contributes a full shell of possible positions', () => {
  const source=[.4,.3], depth=.13;
  const radius=Math.hypot(source[0],source[1],CENTER-depth);
  near(PS_PER_RADIUS,.40/299792458*1e12);
  for(const ps of PRECISION) {
    const bins=histogram([0,0,depth],source,ps);
    near(bins.reduce((s,n)=>s+n,0),1,1e-6);
    near(bins.reduce((s,n,i)=>s+n*i*ps,0),radius*PS_PER_RADIUS,.001);
  }
  const volume=new Float32Array(5*5*5);
  const ps=25, step=ps/PS_PER_RADIUS;
  const bins=new Float32Array(32);
  bins[2]=1;
  backproject(volume,bins,[0,0],ps,{w:5,h:5,d:5,x:-2*step,y:-2*step,z:0,step});
  const indices=[2,10,14,22,62];
  for(const i of indices)near(volume[i],2);
  assert.ok(volume[12]<0);
});

test('the scan covers the full wall once, independent of timer precision', () => {
  for(const n of DENSITY) {
    const points=scanPath(n);
    assert.equal(new Set(points.map(String)).size,n*n);
    assert.deepEqual(points,scanPath(n));
    for (const [x,y] of points)assert.ok(Math.abs(x)<=.91 && y>=-.16 && y<=1.23);
  }
});

test('measured echoes resolve the knight, with real missing or stray voxels at every setting', () => {
  const {w,h,d,x,y,step}=VOLUME;
  const index=(u,v)=>Math.round((u-x)/step)+w*Math.round((v-y)/step);
  const object=knightSurface();
  const target=new Set();
  for(let i=0;i<object.length;i+=3)target.add(index(object[i],object[i+1]));
  function overlap(n,ps) {
    const voxels=new Float32Array(w*h*d);
    for(const spot of scanPath(n))backproject(voxels,histogram(object,spot,ps),spot,ps);
    assert.ok(voxels.every(Number.isFinite));
    const image=pointCloud(voxels), measured=new Set();
    for(let i=0;i<image.length;i+=4) {
      if(image[i+3]>=3)measured.add(index(image[i],image[i+1]));
    }
    const shared=[...measured].filter(p=>target.has(p)).length;
    return shared/(measured.size+target.size-shared);
  }
  const normal=overlap(16,25);
  assert.ok(normal>.79 && normal<.98);
  assert.ok(overlap(4,25)<normal-.22);
  assert.ok(overlap(11,200)<normal-.25);
  assert.ok(overlap(22,12.5)>.80);
});
