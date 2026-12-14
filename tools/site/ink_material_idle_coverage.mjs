// Independent CPU audit of the production idle clock against the moving head
// atlas. A core which leaves its atlas goes to the complementary splat pass;
// this measures loss of volumetric coverage, not disappearance of pigment.
import { pigmentScale, headFrame, peakMass } from './ink_material_audit_fields.mjs';
import { PRECIPITATION } from '../../static/site/scene/ink-tank.js';
import fs from 'node:fs';
import crypto from 'node:crypto';
import v8 from 'node:v8';
import {prepareInkMaterial,sampleInkMaterial,materialEase} from '../../static/site/scene/ink-material-plan.js';
import {materialTimeAt,INK_BREATH} from '../../static/site/scene/ink-material-clock.js';
import {headKernelSampling,HEAD_SHARE_EDGE,HEAD_KERNEL_AXES,HEAD_KERNEL_SUPPORT} from '../../static/site/scene/ink-material-support.js';

const clamp=x=>Math.max(0,Math.min(1,x)),smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const files=['ink-material-plan.js','ink-material-sampling.js','ink-sculpture.js','ink-assembly.js','ink-material-config.js','ink-material-clock.js','ink-tank.js','ink-tiles-plan.js','ink-material-support.js','ink-material-membrane.js','ink-material-anatomy.js','glsl/ink-material.js','glsl/ink-material-head.js'];
const hashes=()=>Object.fromEntries(files.map(p=>[p,crypto.createHash('sha256').update(fs.readFileSync(new URL('../../static/site/scene/'+p,import.meta.url))).digest('hex')]));
const before=hashes(),results=[];

function sourceContract(plan){
 const m=plan.meta,owners=Array.from({length:m.plumeCount},()=>new Set()),hits=m.plumeHits;
 for(let id=0;id<m.count;id++){const k=id*16;if(m.nodeData[k+14]!==id||m.nodeData[k+15]!==id)continue;const source=PRECIPITATION[m.nodeData[k+3]].plume;owners[source].add(m.nodeData[k+2]);}
 const inferred=Int16Array.from(owners,set=>set.size===1?[...set][0]:-1);
 if(m.headFrameOwners)for(let source=0;source<m.plumeCount;source++)if(m.headFrameOwners[source]>=0&&m.headFrameOwners[source]!==inferred[source])throw Error(`Incorrect source frame owner ${source}: ${m.headFrameOwners[source]} versus ${inferred[source]}`);
 return {owners:m.headFrameOwners??new Int16Array(m.plumeCount).fill(-1),hits,inferred};
}
const contracts=new WeakMap();
function frameAt(plan,P,anchor,bodyTimes){
 const m=plan.meta;let contract=contracts.get(plan);if(!contract){contract=sourceContract(plan);contracts.set(plan,contract);}
 return Array.from({length:m.plumeCount},(_,drop)=>{
  const owner=contract.owners[drop],hit=contract.hits[drop],birth=materialEase((anchor-hit)/.035);
  let frameTime=owner>=0?anchor+(bodyTimes[owner]-anchor)*birth:P;if(owner>=0&&anchor>=hit)frameTime=Math.max(hit,frameTime);
  const values=headFrame(plan,frameTime,drop);
  values.time=frameTime;return values;
 });
}
function inspect(plan,anchor,frameP,bodyTimes){
  const m=plan.meta,n=m.nodeData,scale=pigmentScale(m,frameP,bodyTimes),F=frameAt(plan,frameP,anchor,bodyTimes),sources=Array.from({length:m.plumeCount},(_,source)=>({source,mass:0,volumeMass:0,outsideMass:0}));
  let mass=0,volumeMass=0,outsideMass=0,maxTimeDifference=0,maxEdge=0;
  for(let id=0;id<m.count;id++){
    const k=id*16;if(n[k+14]!==id||n[k+15]!==id)continue;
    const source=PRECIPITATION[n[k+3]].plume,hit=n[k+8],birth=materialEase((anchor-hit)/.035),requested=bodyTimes[n[k+2]],sampleTime=anchor+(requested-anchor)*birth,q=anchor>=hit?Math.max(hit,sampleTime):sampleTime;
    const born=smooth((anchor-hit)/.006),attached=materialEase((q-n[k+9])/(n[k+10]-n[k+9])),free=n[k]*scale[source]*born*(1-attached);if(!free)continue;
    maxTimeDifference=Math.max(maxTimeDifference,Math.abs(q-F[source].time));
    const p=sampleInkMaterial(plan,q,id),f=F[source],age=Math.max(0,q-hit),alpha=6.283185*n[k+12]+.18*Math.sin(age*3+n[k+11]),theta=6.283185*n[k+13]+age*3.2+.45*Math.sin(2*alpha+n[k+11]);
    const c=Math.cos(alpha),s=Math.sin(alpha),u=-Math.sin(theta),v=1.15*Math.cos(theta),length=Math.hypot(u,v),B=[u*c/length,v/length,u*s/length],T=[-s,0,c];
    const N=[B[1]*T[2]-B[2]*T[1],B[2]*T[0]-B[0]*T[2],B[0]*T[1]-B[1]*T[0]],normalLength=Math.hypot(...N);for(let i=0;i<3;i++)N[i]/=normalLength;
    const axis=[0,1,2].map(i=>Math.sqrt((HEAD_KERNEL_AXES[0]*N[i])**2+(HEAD_KERNEL_AXES[1]*B[i])**2+(HEAD_KERNEL_AXES[2]*T[i])**2));
    const sigma=n[k+7]*(.18+.82*materialEase(age/.075))*(1-.45*attached),cell=f.slice(4,7).map((h,i)=>2*h*(i===0?Math.max(1,m.aspect):1)/m.headCells);
    const sampling=headKernelSampling(m.mobile,m.headCells)*Math.max(...cell.map((v,i)=>v/axis[i]));
    const sourceMass=peakMass(m,source),safe=Math.cbrt(Math.max(0,sourceMass*born)/(20000*15.74961*HEAD_KERNEL_AXES.reduce((a,b)=>a*b,1)*Math.min(1,m.aspect)));
    const effective=Math.max(sigma,sampling,safe),support=axis.map((x,i)=>HEAD_KERNEL_SUPPORT*effective*x/(i===0?Math.max(1,m.aspect):1));
    const edge=Math.max(...support.map((v,i)=>(Math.abs(p[i]-f[i])+v)/Math.max(.001,f[i+4]))),share=1-smooth((edge-HEAD_SHARE_EDGE)/(1-HEAD_SHARE_EDGE)),src=sources[source];
    maxEdge=Math.max(maxEdge,edge);mass+=free;volumeMass+=free*share;outsideMass+=share===0?free:0;
    src.mass+=free;src.volumeMass+=free*share;src.outsideMass+=share===0?free:0;
  }
  const details=sources.filter(s=>s.mass>0).map(s=>({source:s.source,freeCoreMass:s.mass,volumeShare:s.volumeMass/s.mass,fullyOutside:s.outsideMass/s.mass,unrepresentedShareOfAllCore:(s.mass-s.volumeMass)/mass}));
  const meaningful=details.filter(s=>s.freeCoreMass>mass*1e-5),worst=details.slice().sort((a,b)=>b.unrepresentedShareOfAllCore-a.unrepresentedShareOfAllCore);
  return{freeCoreMass:mass,volumeShare:mass?volumeMass/mass:1,fullyOutside:mass?outsideMass/mass:0,maxTimeDifference,maxEdge,
    minimumSourceShare:meaningful.length?Math.min(...meaningful.map(s=>s.volumeShare)):1,badSourceIds:meaningful.filter(s=>s.volumeShare<.99).map(s=>s.source),worstSources:worst.slice(0,8),sources:details};
}
const short=({sources,...s})=>s;
for(const [label,aspect,mobile]of [['desktop',1.6,false],['phone',390/844,true]]){
  const plan=process.argv[3]?v8.deserialize(fs.readFileSync(process.argv[3])).plans.find(p=>p.label===label).plan:prepareInkMaterial(aspect,mobile),m=plan.meta,curves=Array.from({length:32},(_,owner)=>({times:m.times,values:Float32Array.from({length:m.keys},(_,k)=>plan.ledger[k*32+owner])})),anchors=[];
  for(const P of [.56,.65,.76,.84,.93]){
    const canonical=inspect(plan,P,P,new Float32Array(32).fill(P)),samples=[];let worst=null,maxCanonicalDelta=0,amplitude=0,maxMassExcursion=0;
    const minMass=new Float64Array(32).fill(Infinity),maxMass=new Float64Array(32).fill(-Infinity);
    for(let step=0;step<=72;step++){
      const elapsed=step*INK_BREATH.period/72,sample=materialTimeAt(P,elapsed,{envelope:1,sites:m.sites,massCurves:curves});amplitude=sample.amplitude;
      const actual=inspect(plan,P,sample.material,sample.bodyTimes),matched=inspect(plan,P,sample.material,new Float32Array(32).fill(sample.material));
      maxCanonicalDelta=Math.max(maxCanonicalDelta,Math.abs(actual.volumeShare-matched.volumeShare));
      for(let owner=0;owner<32;owner++){
        const c=curves[owner],x=clamp(sample.bodyTimes[owner]/m.end)*(m.keys-1),lo=Math.floor(x),hi=Math.min(m.keys-1,lo+1),v=c.values[lo]+(c.values[hi]-c.values[lo])*(x-lo);
        minMass[owner]=Math.min(minMass[owner],v);maxMass[owner]=Math.max(maxMass[owner],v);
      }
      const record={elapsed,materialP:sample.material,offset:sample.offset,...short(actual),matchedCanonicalShare:matched.volumeShare};samples.push(record);
      if(!worst||actual.volumeShare<worst.volumeShare)worst={...record,sources:actual.sources};
    }
    maxMassExcursion=Math.max(...Array.from(minMass,(v,i)=>maxMass[i]-v));
    const result={P,amplitude,maxMassExcursion,canonical:short(canonical),minimumVolumeShare:worst.volumeShare,maximumFullyOutside:Math.max(...samples.map(s=>s.fullyOutside)),maxCanonicalDelta,worst,samples};anchors.push(result);
    console.log(JSON.stringify({label,P,amplitude,maxMassExcursion,canonicalShare:canonical.volumeShare,minimumVolumeShare:worst.volumeShare,maxCanonicalDelta,worstElapsed:worst.elapsed,badSourceIds:worst.badSourceIds,worstSources:worst.worstSources.slice(0,3)}));
  }
  results.push({label,aspect,headCells:m.headCells,frameVersion:m.headFrameVersion,singleOwnerSources:Array.from(sourceContract(plan).owners).filter(x=>x>=0).length,mixedOwnerSources:Array.from(sourceContract(plan).owners).filter(x=>x<0).length,anchors});
}
const after=hashes();for(const file of files)if(before[file]!==after[file])throw Error('Source changed during idle coverage audit: '+file);
const output=process.argv[2]||'scene-shots/ink-sixteen/idle-volume-coverage.json';
fs.mkdirSync(new URL('.',new URL(output,'file://'+process.cwd()+'/')),{recursive:true});
fs.writeFileSync(output,JSON.stringify({sourceStable:true,hashes:before,method:'73 samples over each full nine-second idle cycle. Parcel clocks use their individual impact and owner schedule. Each shared volume uses the global material time. The free pigment denominator includes the current undrawn tile reserve. We compare the oriented finite support against the atlas at the scroll anchor and again at the global idle time. Outside volume mass goes to the complementary splat. Minimum source share omits groups carrying less than 1e-5 of all free core mass.',results},null,2)+'\n');
