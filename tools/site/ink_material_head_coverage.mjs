// Canonical-time CPU counterpart of oriented headSigma/headSupport/headShare.
// This measures how much finite free pigment remains in a real local volume.
import fs from 'node:fs';
import crypto from 'node:crypto';
import v8 from 'node:v8';
import {prepareInkMaterial,sampleInkMaterial,materialEase} from '../../static/site/scene/ink-material-plan.js';
import {headKernelSampling,HEAD_SHARE_EDGE,HEAD_KERNEL_AXES,HEAD_KERNEL_SUPPORT} from '../../static/site/scene/ink-material-support.js';
import { pigmentScale, headFrame, peakMass } from './ink_material_audit_fields.mjs';
import {PRECIPITATION, PLUMES, plumeWidth} from '../../static/site/scene/ink-tank.js';
const clamp=x=>Math.max(0,Math.min(1,x)),smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const files=['static/site/scene/ink-material-plan.js','static/site/scene/ink-material-sampling.js','static/site/scene/ink-sculpture.js','static/site/scene/ink-assembly.js','static/site/scene/ink-material-config.js','static/site/scene/ink-material-support.js','static/site/scene/glsl/ink-material-head.js','static/site/scene/ink-tank.js','static/site/scene/ink-tiles-plan.js','tools/site/ink_material_audit_fields.mjs'];
const hash=()=>Object.fromEntries(files.map(p=>[p,crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')]));
const hashes=hash(),results=[];
const weighted=(values,q)=>{values.sort((a,b)=>a.value-b.value);const sum=values.reduce((s,v)=>s+v.weight,0);let mass=0;for(const v of values){mass+=v.weight;if(mass>=sum*q)return v.value;}return 0;};
const quantiles=values=>{values.sort((a,b)=>a-b);return {p50:values[Math.floor(values.length*.5)],p90:values[Math.floor(values.length*.9)],maximum:values.at(-1)};};
for(const [label,aspect,mobile]of [['desktop',1.6,false],['phone',390/844,true]]){
 const plan=process.argv[3]?v8.deserialize(fs.readFileSync(process.argv[3])).plans.find(p=>p.label===label).plan:prepareInkMaterial(aspect,mobile),m=plan.meta,n=m.nodeData,owners=Array.from({length:m.plumeCount},()=>new Set());
 for(let id=0;id<m.count;id++)if(n[id*16+14]===id&&n[id*16+15]===id)owners[PRECIPITATION[n[id*16+3]].plume].add(n[id*16+2]);
 const ownerDistribution={};for(const s of owners)ownerDistribution[s.size]=(ownerDistribution[s.size]||0)+1;
 const samples=[];
 for(const P of [.56,.65,.76]){
  const F=PLUMES.map(plume=>headFrame(plan,P,plume.id)),scale=pigmentScale(m,P),sources=Array.from({length:m.plumeCount},(_,drop)=>({drop,mass:0,volumeMass:0,absentMass:0})),floorRatios=[];let mass=0,volumeMass=0,absentMass=0,samplingMass=0,safeMass=0;
  for(let id=0;id<m.count;id++){
   const k=id*16;if(n[k+14]!==id||n[k+15]!==id)continue;
   const drop=PRECIPITATION[n[k+3]].plume,born=smooth((P-n[k+8])/.006),attached=materialEase((P-n[k+9])/(n[k+10]-n[k+9])),free=n[k]*scale[drop]*born*(1-attached);if(!free)continue;
   const p=sampleInkMaterial(plan,P,id),f=F[drop],age=Math.max(0,P-n[k+8]),alpha=2*Math.PI*n[k+12]+.18*Math.sin(age*3+n[k+11]),theta=2*Math.PI*n[k+13]+age*3.2+.45*Math.sin(2*alpha+n[k+11]);
   const c=Math.cos(alpha),s=Math.sin(alpha),u=-Math.sin(theta),v=1.15*Math.cos(theta),L=Math.hypot(u,v),B=[u*c/L,v/L,u*s/L],T=[-s,0,c],N=[B[1]*T[2],B[2]*T[0]-B[0]*T[2],-B[1]*T[0]];
   const axis=[0,1,2].map(i=>Math.sqrt((HEAD_KERNEL_AXES[0]*N[i])**2+(HEAD_KERNEL_AXES[1]*B[i])**2+(HEAD_KERNEL_AXES[2]*T[i])**2));
   const sigma=n[k+7]*(.18+.82*materialEase(age/.075))*(1-.45*attached),cell=f.slice(4,7).map((h,i)=>2*h*(i===0?Math.max(1,aspect):1)/m.headCells);
   const sampling=headKernelSampling(mobile,m.headCells)*Math.max(...cell.map((v,i)=>v/axis[i])),sourceMass=peakMass(m,drop),safe=Math.cbrt(sourceMass*born/(20000*15.74961*HEAD_KERNEL_AXES.reduce((a,b)=>a*b,1)*Math.min(1,aspect)));
   const effective=Math.max(sigma,sampling,safe),support=axis.map((x,i)=>HEAD_KERNEL_SUPPORT*effective*x/(i===0?Math.max(1,aspect):1));
   floorRatios.push({value:effective/Math.max(sigma,safe),weight:free});
   if(sampling>Math.max(sigma,safe))samplingMass+=free;else if(safe>sigma)safeMass+=free;
   const edge=Math.max(...support.map((x,i)=>(Math.abs(p[i]-f[i])+x)/f[i+4])),share=1-smooth((edge-HEAD_SHARE_EDGE)/(1-HEAD_SHARE_EDGE)),src=sources[drop];
   mass+=free;volumeMass+=free*share;absentMass+=share===0?free:0;src.mass+=free;src.volumeMass+=free*share;src.absentMass+=share===0?free:0;
  }
  const summarize=s=>({plume:s.drop,freeCoreMass:s.mass,volumeShare:s.mass?s.volumeMass/s.mass:0,fullyOutside:s.mass?s.absentMass/s.mass:0});
  const activeFrames=F.filter((f,i)=>sources[i].mass>0),footprints=activeFrames.map(f=>4*f[4]*f[5]);
  const mature=F.map((f,drop)=>({f,drop})).filter(({drop})=>sources[drop].mass>0&&P-PLUMES[drop].hit>=.075),voxelWidth=({f})=>2*Math.max(f[4]*Math.max(1,aspect),f[6])/m.headCells,neckWidth=({drop})=>2*plumeWidth(PLUMES[drop],aspect);
  const resolution={matureSources:mature.length,halfExtents:[4,5,6].map(c=>quantiles(mature.map(({f})=>f[c]))),voxelToColumnDiameter:quantiles(mature.map(x=>voxelWidth(x)/neckWidth(x))),headXY:quantiles(mature.map(({f})=>4*f[4]*f[5]))};
  samples.push({P,freeCoreMass:mass,volumeShare:volumeMass/mass,fullyOutside:absentMass/mass,samplingDominatedMassFraction:samplingMass/mass,safetyFloorDominatedMassFraction:safeMass/mass,samplingInflation:{p50:weighted(floorRatios,.5),p90:weighted(floorRatios,.9),maximum:Math.max(...floorRatios.map(v=>v.value))},fieldFootprint:{sumXY:footprints.reduce((s,v)=>s+v,0),maxXY:Math.max(...footprints),maximumHalfExtents:[4,5,6].map(c=>Math.max(...activeFrames.map(f=>f[c])))},resolution,source0:{...summarize(sources[0]),frame:F[0]},source1:summarize(sources[1]),sources:sources.map(summarize)});
 }
 const result={label,headCells:m.headCells,headSampling:m.headSampling,ownerDistribution,samples,maxFrameIterations:plan.diagnostics.maxHeadFrameIterations,maxFrameResidual:plan.diagnostics.maxHeadFrameResidual,maxFrameTail:plan.diagnostics.maxHeadFrameTail,trajectoryMaxCssPixels:plan.diagnostics.maxHermiteError*(mobile?844:900)};results.push(result);console.log(JSON.stringify({...result,samples:samples.map(({sources,...s})=>s)}));
}
const after=hash();for(const p of files)if(hashes[p]!==after[p])throw Error('Source changed during volume coverage audit: '+p);
const path=process.argv[2]||'scene-shots/ink-sixteen/head-volume-coverage.json';fs.mkdirSync(new URL('.',new URL(path,'file://'+process.cwd()+'/')),{recursive:true});fs.writeFileSync(path,JSON.stringify({hashes,method:'Current production trajectories at canonical time, production convex source frames and matching oriented GPU kernel support, sampling floor and share. All 128 impact times feed their own 16 shared volumes. Their available pigment shares include undrawn board-square reserves.',results},null,2)+'\n');
