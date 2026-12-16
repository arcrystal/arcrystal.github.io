// Integrate the compact plume kernel in its oriented ellipsoid to isolate
// responsive physical scaling from raster resolution and display exposure.
import { pigmentScale, headFrame, peakMass } from './ink_material_audit_fields.mjs';
import { CAMERA, PRECIPITATION, projectTank } from '../../static/site/scene/ink-tank.js';
import fs from 'node:fs';
import v8 from 'node:v8';
import crypto from 'node:crypto';
import {prepareInkMaterial,sampleInkMaterial,materialEase} from '../../static/site/scene/ink-material-plan.js';
import {headKernelSampling,HEAD_KERNEL_AXES} from '../../static/site/scene/ink-material-support.js';
import {coreInkExtinction} from '../../static/site/scene/glsl/ink-material-optics.js';
const clamp=x=>Math.max(0,Math.min(1,x)),smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const files=['static/site/scene/ink-material-plan.js','static/site/scene/ink-material-sampling.js','static/site/scene/ink-sculpture.js','static/site/scene/ink-assembly.js','static/site/scene/ink-material-config.js','static/site/scene/ink-material-support.js','static/site/scene/glsl/ink-material-optics.js','static/site/scene/glsl/ink-material-head.js','static/site/scene/ink-tank.js','static/site/scene/ink-tiles-plan.js','tools/site/ink_material_audit_fields.mjs'];
const hash=()=>Object.fromEntries(files.map(p=>[p,crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')]));
const hashes=hash(),results=[],stats=v=>{v.sort((a,b)=>a-b);return {p10:v[Math.floor(v.length*.1)],p50:v[Math.floor(v.length*.5)],p90:v[Math.floor(v.length*.9)],max:v.at(-1)};};
// Differentiate the production camera in physical (aspect*x, depth, z)
// coordinates. The cross product gives projected area per unit area normal
// to this ray. Converting each local Gaussian keeps near/far scaling distinct.
function projectionAt(p, aspect) {
 const screen = (x, depth, z) => {
  const uv = projectTank(x,depth,z,CAMERA.below,aspect);
  return [aspect*uv[0],uv[1]];
 };
 const projected=screen(...p.slice(0,3)),epsilon=.00001;
 const columns=[0,1,2].map(i=>{
  const a=p.slice(0,3),b=a.slice(),h=epsilon/(i===0?aspect:1);
  a[i]+=h;b[i]-=h;
  const A=screen(...a),B=screen(...b);
  return A.map((value,k)=>(value-B[k])/(2*epsilon));
 });
 const [x,y,z]=columns;
 const area=Math.hypot(y[0]*z[1]-z[0]*y[1],z[0]*x[1]-x[0]*z[1],x[0]*y[1]-y[0]*x[1]);
 return {projected,columns,area};
}
for(const [label,aspect,mobile]of [['desktop',1.6,false],['phone',390/844,true]]){
 const plan=process.argv[3]?v8.deserialize(fs.readFileSync(process.argv[3])).plans.find(p=>p.label===label).plan:prepareInkMaterial(aspect,mobile),m=plan.meta,n=m.nodeData,a=Math.min(1,aspect),aspectScale=Math.max(1,aspect),samples=[];
 for(const P of [.4,.56,.65]){
  const groups=Array.from({length:m.plumeCount},()=>[]),scale=pigmentScale(m,P),frames=groups.map((_,i)=>headFrame(plan,P,i));
  for(let id=0;id<m.count;id++){
   const k=id*16;if(n[k+14]!==id||n[k+15]!==id)continue;
   const drop=PRECIPITATION[n[k+3]].plume,age=Math.max(0,P-n[k+8]),born=smooth(age/.006),attached=materialEase((P-n[k+9])/(n[k+10]-n[k+9])),mass=n[k]*scale[drop]*born*(1-attached);if(mass<=0)continue;
   const p=sampleInkMaterial(plan,P,id),f=frames[drop],alpha=2*Math.PI*n[k+12]+.18*Math.sin(age*3+n[k+11]),theta=2*Math.PI*n[k+13]+age*3.2+.45*Math.sin(2*alpha+n[k+11]);
   const c=Math.cos(alpha),s=Math.sin(alpha),u=-Math.sin(theta),v=1.15*Math.cos(theta),L=Math.hypot(u,v),B=[u*c/L,v/L,u*s/L],T=[-s,0,c],N=[B[1]*T[2],B[2]*T[0]-B[0]*T[2],-B[1]*T[0]],basis=[N,B,T],scales=HEAD_KERNEL_AXES;
   const axis=[0,1,2].map(i=>Math.sqrt(basis.reduce((sum,b,j)=>sum+(scales[j]*b[i])**2,0)));
   const base=n[k+7]*(.18+.82*materialEase(age/.075))*(1-.45*attached),sampling=headKernelSampling(mobile,m.headCells)*Math.max(...axis.map((x,i)=>2*f[4+i]*(i===0?aspectScale:1)/(m.headCells*x))),safe=Math.cbrt(peakMass(m,drop)*born/(20000*15.74961*HEAD_KERNEL_AXES.reduce((a,b)=>a*b,1)*a)),sigma=Math.max(base,sampling,safe);
   const {projected,columns,area}=projectionAt(p,aspect),C=[0,0,0];
   basis.forEach((b,j)=>{
    const delta=[b[0]*a,b[1],b[2]],r=sigma*scales[j];
    const [dx,dy]=[0,1].map(k=>r*delta.reduce((sum,v,i)=>sum+v*columns[i][k],0));
    C[0]+=dx*dx;C[1]+=dx*dy;C[2]+=dy*dy;
   });
   // All three diagnostic times precede collection and use the fully compact kernel.
   const axial=.5+.5*(p[1]-f[1])/f[5],radius=1.86+.54*smooth((axial-.46)/(.83-.46));
   const det=C[0]*C[2]-C[1]*C[1];groups[drop].push({mass,p,projected,C,det,basis,scales,sigma,radius,phase:p[3],coefficient:area*mass/(Math.sqrt(det)*1.59572960*radius**2),densityCoefficient:mass/(1.59572960*radius**3*sigma**3*HEAD_KERNEL_AXES.reduce((a,b)=>a*b,1)*a)});
  }
  const sources=[];
  for(let drop=0;drop<m.plumeCount;drop++){
   const kernels=groups[drop];if(!kernels.length)continue;
   const mass=kernels.reduce((s,k)=>s+k.mass,0),phase=kernels.reduce((s,k)=>s+k.mass*k.phase,0)/mass,kappa=coreInkExtinction(phase);
   const column=p=>kernels.reduce((sum,k)=>{const x=p[0]-k.projected[0],y=p[1]-k.projected[1],q=(k.C[2]*x*x-2*k.C[1]*x*y+k.C[0]*y*y)/k.det;const s=Math.min(1,q/k.radius**2),edge=1-s;return sum+k.coefficient*edge**2.5*(16/15*(1+2*s)+32/105*edge);},0);
   const density=p=>kernels.reduce((sum,k)=>{const delta=[(p[0]-k.p[0])*aspectScale,p[1]-k.p[1],p[2]-k.p[2]],q=k.basis.reduce((v,b,j)=>v+(b.reduce((sum,x,i)=>sum+x*delta[i],0)/(k.sigma*k.scales[j]))**2,0);const s=Math.min(1,q/k.radius**2);return sum+k.densityCoefficient*(1-s)**2*(1+2*s);},0);
   const lo=[0,1].map(i=>Math.min(...kernels.map(k=>k.projected[i]-k.radius*Math.sqrt(k.C[i===0?0:2])))),hi=[0,1].map(i=>Math.max(...kernels.map(k=>k.projected[i]+k.radius*Math.sqrt(k.C[i===0?0:2]))));
   let peakColumn=0,opaque=0;
   for(let y=0;y<32;y++)for(let x=0;x<24;x++){const value=column([lo[0]+(x+.5)/24*(hi[0]-lo[0]),lo[1]+(y+.5)/32*(hi[1]-lo[1])]);peakColumn=Math.max(peakColumn,value);opaque+=Number(kappa*value>Math.log(10));}
   for(const k of kernels)peakColumn=Math.max(peakColumn,column(k.projected));
   const center=[0,1].map(i=>kernels.reduce((sum,k)=>sum+k.mass*k.projected[i],0)/mass),peakDensity=Math.max(...kernels.map(k=>density(k.p)));
   sources.push({plume:drop,white:plan.headFrames[drop*8+3],mass,phase,kappa,kernels:kernels.length,screenWidthInHeights:hi[0]-lo[0],screenHeightInHeights:hi[1]-lo[1],peakDensity,peakColumn,peakTau:kappa*peakColumn,centerTau:kappa*column(center),opaqueAreaFraction:opaque/(24*32)});
  }
  samples.push({P,sources,summary:{peakDensity:stats(sources.map(s=>s.peakDensity)),peakTau:stats(sources.map(s=>s.peakTau)),centerTau:stats(sources.map(s=>s.centerTau))}});
 }
 results.push({label,aspect,samples});console.log(JSON.stringify({label,samples:samples.map(s=>({P:s.P,summary:s.summary,source0:s.sources.find(s=>s.plume===0),source1:s.sources.find(s=>s.plume===1)}))}));
}
const ratios=results[0].samples.map((desktop,i)=>{const phone=results[1].samples[i],pairs=desktop.sources.map(d=>[d,phone.sources.find(p=>p.plume===d.plume)]).filter(([,p])=>p);return {P:desktop.P,matchedSources:pairs.length,phoneOverDesktop:{mass:stats(pairs.map(([d,p])=>p.mass/d.mass)),peakDensity:stats(pairs.map(([d,p])=>p.peakDensity/d.peakDensity)),peakTau:stats(pairs.map(([d,p])=>p.peakTau/d.peakTau)),screenWidthInHeights:stats(pairs.map(([d,p])=>p.screenWidthInHeights/d.screenWidthInHeights)),screenHeightInHeights:stats(pairs.map(([d,p])=>p.screenHeightInHeights/d.screenHeightInHeights))}};});
const after=hash();for(const p of files)if(hashes[p]!==after[p])throw Error('Source changed during core optics audit: '+p);
const path=process.argv[2]||'scene-shots/ink-sixteen/core-optics.json';fs.mkdirSync(new URL('.',new URL(path,'file://'+process.cwd()+'/')),{recursive:true});fs.writeFileSync(path,JSON.stringify({hashes,method:'Analytic unwarped compact kernel marginal, locally linearized in the production submerged perspective camera, using actual finite free core mass, sampled rotated covariance and frame sampling floor. Peak estimated on24x32 grid plus every kernel center; rho at kernel centers. Small volume-preserving folds and GPU discretization omitted to isolate physical responsive scaling. Extinction uses transported cloud phase. This is diagnostic, not a rendered performance or appearance claim.',ratios,results},null,2)+'\n');console.log(JSON.stringify(ratios));
