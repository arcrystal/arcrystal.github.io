import test from 'node:test';
import assert from 'node:assert/strict';
import {CARRIER,layeredFluidSize,layeredFluidBytes,slabDepth} from '../../../static/site/scene/ink-sim.js';
import {INK_SIM_PROGRAMS,INK_SIM_ARRAYS} from '../../../static/site/scene/glsl/ink-sim.js';

test('the carrier is one three-dimensional volume at the planned resolutions',()=>{
 for(const [w,h]of [[1440,900],[390,844],[800,800],[2560,1080]])for(const mobile of [false,true]){
  const size=layeredFluidSize(w,h,mobile),{nx,ny,dx,dy,ax,ay,gx,gy,layers}=size,plan=CARRIER[mobile?'mobile':'desktop'];
  assert.equal(layers,mobile?4:8,'distinct depth layers resolve a fat head through the depth');
  const wide=Math.max(w,h)/Math.min(w,h)>=1.6;
  assert.ok(Math.max(dx,dy)<=(mobile?256:448)&&(!wide||Math.max(dx,dy)===(mobile?256:448)),'pigment long edge');
  assert.ok(Math.max(nx,ny)<=(mobile?64:96)&&(!wide||Math.max(nx,ny)===(mobile?64:96)),'XYZ velocity long edge');
  assert.ok(dx*dy<=(mobile?256:448)**2*.65&&nx*ny<=(mobile?64:96)**2*.65,'no more cells than a 16:10 screen');
  assert.deepEqual([ax,ay],[nx,ny],'advected attributes ride the velocity grid');
  assert.equal(Math.max(gx,gy),mobile?96:128,'body drift grid');
  assert.equal(plan.pressure,mobile?12:16,'warm-started pressure iterations');
  assert.ok(Math.abs(dx/dy-w/h)<.02*Math.max(1,w/h)&&Math.abs(nx/ny-w/h)<.05*Math.max(1,w/h),'square cells');
  assert.ok([nx,ny,dx,dy,gx,gy].every(x=>Number.isInteger(x)&&x>=16));
  const slab=slabDepth(size);
  assert.ok(slab>.1&&slab<.45,'a shallow slab a few velocity cells per layer deep');
 }
});

test('simulation storage stays inside its budget through wide, narrow and square resizes',()=>{
 for(const [w,h]of [[8000,800],[80,800],[800,800],[1440,900],[390,844]])for(const mobile of [false,true]){
  const bytes=layeredFluidBytes(layeredFluidSize(w,h,mobile));
  assert.ok(Number.isInteger(bytes)&&bytes>0);
  // The occupied piece volumes (about 6.6 MiB until stage S7 retires them) share the 32 MiB
  // desktop / 16 MiB phone simulation budget.
  assert.ok(bytes<(mobile?6:25)*1024*1024,`${w}x${h} ${mobile?'phone':'desktop'}: ${(bytes/1048576).toFixed(2)} MiB`);
 }
});

test('no planar solver or whole-plume source survives',()=>{
 const names=INK_SIM_PROGRAMS.map(p=>p.name);
 for(const pass of ['inkSimVelPressure','inkSimVelProject','inkSimVelForce','inkSimLayerSplat','inkSimAttributeSplat','inkSimBodyDrift','inkSimBodyDriftV'])assert.ok(names.includes(pass),pass);
 // The fat plumes keep their heft: the gathering into ribbons (cohesion) and the texel-scale
 // uphill exchange (axis-aligned blocks) are gone.
 for(const gone of ['inkSimForces','inkSimPressure','inkSimProject','inkSimAdvect','inkSimCorrect','inkSimLayerSeed','inkSimLayerCondense','inkSimAttributeCondense','inkSimCohesionField','inkSimCohesionDrift',
   ])assert.ok(!names.includes(gone),gone);
 // The seeds (ink-bodies.js) turn and gather the ink; the planar sinks are gone. The contour
 // flood stays as the pieces' supply until stage S7's capture.
 for(const {fs} of INK_SIM_PROGRAMS)assert.ok(!/uSinks|uSinkMotion/.test(fs),'no planar sinks');
 for(const {fs} of INK_SIM_PROGRAMS)assert.ok(!/uSourceLayers|uSourceScale/.test(fs),'pigment enters only as released packets');
 assert.ok(INK_SIM_ARRAYS.has('uVel')&&INK_SIM_ARRAYS.has('uPressure'),'velocity and pressure are layered volumes');
 assert.ok(INK_SIM_ARRAYS.has('uDriftH')&&INK_SIM_ARRAYS.has('uDriftV'),'the seeds pull per slab');
 assert.ok(layeredFluidBytes(layeredFluidSize(1440,900,false))<18.5*1048576,'the per-slab pull costs about a mebibyte');
});
