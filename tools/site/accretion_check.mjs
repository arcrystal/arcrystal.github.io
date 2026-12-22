#!/usr/bin/env node
// Production-size numerical acceptance; deliberately separate from the fast unit suite.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {makeDewPlan,makeSystem,packDew,forDewCard,SHARD_TEXELS} from '../../static/site/scene/dew-plan.js';
import {prepareAccretion,bakeClock,historyAt,hermite,orbitStep,omega,potential,ACCRETION} from '../../static/site/scene/accretion-plan.js';
import {BAKE} from '../../static/site/scene/dew-config.js';
import {TRACK} from '../../static/site/scene/track-plan.js';
// Every run is a process of its own, so they share the machine's cores: accretion_check.mjs --run WxH@dt.
import {execFile} from 'node:child_process';
import {fileURLToPath} from 'node:url';
async function run(W,H,dt){
 const plan=makeSystem(makeDewPlan(W,H,{samplePaths:false})),{bodies,plane}=plan.worlds;
 await prepareAccretion(plan,{dt});const ac=plan.accretion,stats=ac.stats,swarm=plan.swarm;
 assert.ok(stats.collectedMass>=.85&&stats.collectedCount>=.8,`${stats.collectedCount}, ${stats.collectedMass}`);
 assert.ok(Math.abs(stats.finalL-stats.initialL)<1e-10,'total angular momentum including absorption');
 assert.ok(Math.abs(stats.dissipated-stats.radiated-stats.retainedHeat)<1e-12,'heat ledger');
 const packed=packDew(plan);assert.ok(packed.data.every(Number.isFinite));
 assert.ok(packed.data.byteLength<=(plan.phone?16:32)*1024**2,'within the texture budget');
 // Read the exact clocks and facet ID used by the two shader passes.
 const cell=i=>packed.data.subarray(4*i,4*i+4);
 const k=cell(10)[3]-1,mirror=bodies.find(b=>b.drop===0),facet=swarm[k],R=mirror.hitR*plane.scale;
 assert.ok(facet&&facet.world===mirror.i&&facet.facet&&!facet.absorbed);
 const split=cell(10)[1],turn=cell(22)[3];
 assert.ok(split<=facet.t0+1e-6&&turn>facet.t0&&turn<.86,`${split}, ${facet.t0}, ${turn}`);
 const h=facet.acHistory,finish=historyAt(h,BAKE.rate*bakeClock(turn));
 assert.ok(Math.abs(h[2]-finish[2]-2*Math.PI)<.02,'light handed to the disc after a full physical turn');
 for(const [i,x] of facet.start.entries()){
  assert.ok(x>0&&x<(i?plan.H:plan.W),'reflection is visible in the crop');
  assert.ok(Math.abs(cell(cell(2)[1]+k*SHARD_TEXELS+3)[i]-x)<.001,'same reflection centre before and after the cut');
 }
 assert.ok(Math.hypot(facet.start[0]-facet.c[0],facet.start[1]-facet.c[1])<=R);
 const worlds=new Set(),lanes=Array(8).fill(0);let maxFractureError=0,maxFitError=0,maxBin=0;
 for(const s of swarm){
  worlds.add(s.world);
  const h=s.acHistory,start=historyAt(h,h[0]);
  // The belt is already going round when the bake begins; the rest starts where its world broke.
  const x=start[1]*Math.cos(start[2])*ac.scale,y=start[1]*Math.sin(start[2])*ac.scale*Math.cos(ACCRETION.inclination);
  const pixel=[ac.center[0]+Math.cos(TRACK.tilt)*x-Math.sin(TRACK.tilt)*y,ac.center[1]+Math.sin(TRACK.tilt)*x+Math.cos(TRACK.tilt)*y];
  maxFractureError=Math.max(maxFractureError,Math.hypot(pixel[0]-s.start[0],pixel[1]-s.start[1]));
  for(const b of s.acFit.bins)maxBin=Math.max(maxBin,b[1]);
  for(const [a,b] of s.acFit.segments)for(const u of [.125,.375,.625,.875]){
   const t=a[0]+(b[0]-a[0])*u,q=historyAt(h,t),p=hermite(a,b,t);
   maxFitError=Math.max(maxFitError,Math.hypot(p[0]*Math.cos(p[1])-q[1]*Math.cos(q[2]),p[0]*Math.sin(p[1])-q[1]*Math.sin(q[2]))*ac.scale);
  }
  if(!s.absorbed)lanes[Math.round(s.lane)]++;
  else assert.ok(s.t1<=.86+1e-6,'absorbed shards never return');
 }
 assert.equal(worlds.size,bodies.length,'every world but the sun is represented, and the belt');
 // (The fit is held to a share of the disc on the largest screens, whose pixels are finer than it needs.)
 assert.ok(maxFractureError<.5&&maxFitError<.6*Math.max(1,ac.scale/62),`${maxFractureError}, ${maxFitError}`);
 assert.ok(maxBin<=256,'the shader halves a bin eight times');
 assert.ok(Math.max(...lanes)-Math.min(...lanes)<=1);
 const order=swarm.filter(s=>!s.absorbed).sort((a,b)=>a.guideRadius-b.guideRadius);
 for(let i=1;i<order.length;i++)assert.ok(order[i].lane>=order[i-1].lane,'radial order');
 const card=[10.75,20.125,400,300],moved=forDewCard(packed,card);
 const bytes=data=>Buffer.from(data.buffer,data.byteOffset,data.byteLength);
 assert.notEqual(moved.data.buffer,packed.data.buffer,'transferring a card must preserve the template');
 assert.ok(bytes(packed.data).equals(bytes(packDew(plan).data)),'the original texture still targets the default card');
 moved.data.set(packed.data.subarray(19*4,20*4),19*4);
 assert.ok(bytes(moved.data).equals(bytes(packed.data)),'a card changes its own cell and nothing else');
 return {size:[W,H],dt,...stats,reflection:{k,split,start:facet.t0,turn},bytes:packed.data.byteLength,shards:swarm.length,lanes,maxFractureError,maxFitError,maxBin};
}
if(process.argv[2]==='--run'){
 const [size,dt]=process.argv[3].split('@');
 console.log(JSON.stringify(await run(...size.split('x').map(Number),+dt)));
 process.exit(0);
}
const out=process.argv[2]||'/tmp/accretion-numerics.json',self=fileURLToPath(import.meta.url);
const spawn=arg=>new Promise((resolve,reject)=>execFile(process.execPath,[self,'--run',arg],{maxBuffer:1<<24},(e,o,err)=>e?reject(Error(`${arg}: ${err||e}`)):resolve(JSON.parse(o))));
const jobs=[...[[1440,900],[390,844]].flatMap(([W,H])=>[ACCRETION.dt,ACCRETION.dt/2].map(dt=>`${W}x${H}@${dt}`)),
 // The larger screens the site is opened on: the same physics, held to the same budget.
 `1920x1080@${ACCRETION.dt}`,`2560x1440@${ACCRETION.dt}`,`3440x1440@${ACCRETION.dt}`,`3840x2160@${ACCRETION.dt}`];
const done=[];
await Promise.all(Array.from({length:4},async()=>{while(jobs.length){const job=jobs.shift();done.push([job,await spawn(job)]);}}));
const of=(W,H)=>done.map(d=>d[1]).filter(r=>r.size[0]===W&&r.size[1]===H).sort((a,b)=>b.dt-a.dt),reports=[];
for(const size of [[1440,900],[390,844]]){
 const [a,b]=of(...size),convergence={countDifference:Math.abs(a.collectedCount-b.collectedCount),massDifference:Math.abs(a.collectedMass-b.collectedMass)};
 assert.ok(convergence.countDifference<.03&&convergence.massDifference<.03,JSON.stringify(convergence));
 reports.push({size,runs:[a,b],convergence});console.log(size,convergence);
}
const large=done.map(d=>d[1]).filter(r=>r.size[0]>1440).map(({lanes,...r})=>r);
for(const r of large)console.log(r.size.join('x'),`${(r.bytes/1048576).toFixed(1)} MB, collected ${r.collectedMass.toFixed(3)}, fit ${r.maxFitError.toFixed(2)} px`);
const orbits=[];
for(const r of [3.6,6,12]){
 let s=[r,0,0,-r*omega(r)],E=q=>.5*(q[2]**2+q[3]**2)+potential(Math.hypot(q[0],q[1])),L=q=>q[0]*q[3]-q[1]*q[2],e=E(s),l=L(s),energy=0,angular=0;
 for(let t=0;t<20*Math.PI/omega(r);t+=ACCRETION.dt){s=orbitStep(s,ACCRETION.dt);energy=Math.max(energy,Math.abs((E(s)-e)/e));angular=Math.max(angular,Math.abs((L(s)-l)/l));}
 orbits.push({radius:r,energyRelativeDrift:energy,angularRelativeDrift:angular});
}
fs.writeFileSync(out,JSON.stringify({production:reports,large,tenOrbitConservation:orbits},null,2));console.log(out);
