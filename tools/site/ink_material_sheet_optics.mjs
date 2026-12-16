// Read the actual finite sheet material through the renderer's bicubic
// tessellation. This reports face-on absorption, before its grazing correction.
import fs from 'node:fs';
import { pigmentScale } from './ink_material_audit_fields.mjs';
import { PRECIPITATION } from '../../static/site/scene/ink-tank.js';
import crypto from 'node:crypto';
import {prepareInkMaterial,sampleInkMaterial,materialEase,MATERIAL} from '../../static/site/scene/ink-material-plan.js';
import {membraneProfile,membraneCellIntegral} from '../../static/site/scene/ink-material-membrane.js';
import {sheetInkExtinction} from '../../static/site/scene/glsl/ink-material-optics.js';
const clamp=x=>Math.max(0,Math.min(1,x)),smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const cubic=(a,b,c,d,t)=>a.map((_,i)=>.5*(2*b[i]+(-a[i]+c[i])*t+(2*a[i]-5*b[i]+4*c[i]-d[i])*t*t+(-a[i]+3*b[i]-3*c[i]+d[i])*t*t*t));
const sub=(a,b)=>a.map((x,c)=>x-b[c]);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const files=['static/site/scene/ink-material-plan.js','static/site/scene/ink-material-sampling.js','static/site/scene/ink-sculpture.js','static/site/scene/ink-assembly.js','static/site/scene/ink-material-config.js','static/site/scene/ink-material-membrane.js','static/site/scene/ink-tank.js','static/site/scene/ink-tiles-plan.js','tools/site/ink_material_audit_fields.mjs','static/site/scene/glsl/ink-material.js','static/site/scene/glsl/ink-material-optics.js'];
const hash=()=>Object.fromEntries(files.map(p=>[p,crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')]));
const hashes=hash(),results=[],depths=(process.argv.find(x=>x.startsWith('--depths='))?.split('=')[1]||'2,3,5').split(',').map(Number);
if(!depths.length||depths.some(x=>!Number.isFinite(x)||x<=0))throw Error('Water depth multipliers must be positive and finite');
function summary(samples,key){
 const sorted=samples.slice().sort((a,b)=>a[key]-b[key]),total=sorted.reduce((s,p)=>s+p.area,0);
 const at=q=>{let sum=0;for(const p of sorted){sum+=p.area;if(sum>=q*total)return p[key];}return sorted.at(-1)?.[key]||0;};
 return {p10:at(.1),p50:at(.5),p90:at(.9),p99:at(.99)};
}
for(const [label,aspect,mobile] of [['desktop',1.6,false],['phone',390/844,true]]){
 const plan=prepareInkMaterial(aspect,mobile),n=plan.meta.nodeData,divisions=mobile?2:4;
 for(const P of [.56,.65]){
  const scale=pigmentScale(plan.meta,P),positions=Array.from({length:plan.meta.count},(_,id)=>sampleInkMaterial(plan,P,id).slice(0,4)),samples=[];
  let freeMass=0,analyticIntegratedMass=0,sampledIntegratedMass=0,cells=0;
  for(let id=0;id<plan.meta.count;id++){
   const k=id*16;if(n[k+14]>=0)continue;
   const born=smooth((P-n[k+8])/.006),attached=materialEase((P-n[k+9])/(n[k+10]-n[k+9])),mass=n[k]*scale[PRECIPITATION[n[k+3]].plume]*born*(1-attached);
   if(mass<=0)continue;freeMass+=mass;cells++;
   const uid=-n[k+14]-1,vid=n[k+15],step=[n[uid*16+12]-n[k+12],n[vid*16+13]-n[k+13]],dims=step.map(x=>Math.round(1/Math.abs(x))+1),own=[Math.round(n[k+12]*(dims[0]-1)),Math.round(n[k+13]*(dims[1]-1))],base=id-own[1]*dims[0]-own[0];
   const span=[own[0]>=dims[0]-2?.5:1,own[1]>=dims[1]-2?.5:1];
   const globalUV=(x,y)=>[(own[0]+Math.sign(step[0])*x*span[0])/(dims[0]-1),(own[1]+Math.sign(step[1])*y*span[1])/(dims[1]-1)];
   const lo=globalUV(0,0),hi=globalUV(1,1),ownedArea=Math.abs((hi[0]-lo[0])*(hi[1]-lo[1])),integral=membraneCellIntegral(lo[0],hi[0],lo[1],hi[1]),profileScale=ownedArea/integral;
   analyticIntegratedMass+=mass*profileScale*integral/ownedArea;
   function surface(x,y){
    const at=[own[0]+Math.sign(step[0])*x*span[0],own[1]+Math.sign(step[1])*y*span[1]],lower=at.map(Math.floor),f=at.map((v,c)=>v-lower[c]),rows=[];
    for(let j=0;j<4;j++){const points=[];for(let i=0;i<4;i++){const a=Math.max(0,Math.min(dims[0]-1,lower[0]+i-1)),b=Math.max(0,Math.min(dims[1]-1,lower[1]+j-1));points.push(positions[base+b*dims[0]+a]);}rows.push(cubic(...points,f[0]));}
    const p=cubic(...rows,f[1]);
    if(dims[0]===2){
     const u=at[0],bow=(1-smooth((P-.665)/.074))*.88*4*u*(1-u);
     for(let axis=0;axis<3;axis++){
      const root=positions[base][axis]*(1-u)+positions[base+1][axis]*u;
      p[axis]+=bow*(p[axis]-root)*(axis===1?.18:1);
     }
    }
    p[0]*=aspect;p[3]=clamp(p[3]);return p;
   }
   const grid=Array.from({length:divisions+1},(_,y)=>Array.from({length:divisions+1},(_,x)=>({p:surface(x/divisions,y/divisions),uv:globalUV(x/divisions,y/divisions)})));
   for(let y=0;y<divisions;y++)for(let x=0;x<divisions;x++)for(const tri of [[grid[y][x],grid[y][x+1],grid[y+1][x]],[grid[y+1][x],grid[y][x+1],grid[y+1][x+1]]]){
    const area=.5*Math.hypot(...cross(sub(tri[1].p,tri[0].p),sub(tri[2].p,tri[0].p))),J=area*2*divisions*divisions;
    if(area<=1e-14)continue;
    for(let corner=0;corner<3;corner++){
     const uv=[0,1].map(axis=>tri.reduce((sum,v,i)=>sum+v.uv[axis]*(i===corner?2/3:1/6),0));
     const phase=clamp(tri.reduce((sum,v,i)=>sum+v.p[3]*(i===corner?2/3:1/6),0));
     const column=mass/J*profileScale*membraneProfile(...uv),rho=column/Math.max(.00012,n[k+7]),tau=column*sheetInkExtinction(phase,column);
     samples.push({area:area/3,column,rho,phase,tau});sampledIntegratedMass+=column*area/3;
    }
   }
  }
  const area=samples.reduce((s,p)=>s+p.area,0),alternatives=depths.map(scale=>{
   const values=samples.map(p=>({...p,rho:p.rho*MATERIAL.sheetWaterDepth/scale}));
   return {scale,rho:summary(values,'rho'),faceOnTau:summary(values,'tau'),opaqueAreaFraction:values.reduce((s,p)=>s+(p.tau>Math.log(10)?p.area:0),0)/area};
  });
  const result={label,P,cells,triangles:samples.length/3,quadraturePoints:samples.length,physicalArea:area,freeMass,analyticIntegratedMass,sampledIntegratedMass,relativeMassError:Math.abs(analyticIntegratedMass/freeMass-1),quadratureRelativeMassError:Math.abs(sampledIntegratedMass/freeMass-1),trajectoryMaxCssPixels:plan.diagnostics.maxHermiteError*(mobile?844:900),areaWeighted:{column:summary(samples,'column'),rho:summary(samples,'rho'),phase:summary(samples,'phase'),faceOnTau:summary(samples,'tau')},opaqueAreaFraction:samples.reduce((s,p)=>s+(p.tau>Math.log(10)?p.area:0),0)/area,alternatives};
  results.push(result);console.log(JSON.stringify(result));
 }
}
const after=hash();for(const p of files)if(hashes[p]!==after[p])throw Error('Source changed during optical audit: '+p);
const path=process.argv[2]||'scene-shots/ink-sixteen/sheet-optics.json';fs.mkdirSync(new URL('.',new URL(path,'file://'+process.cwd()+'/')),{recursive:true});fs.writeFileSync(path,JSON.stringify({hashes,method:'Same 4x4 desktop/2x2 phone bicubic triangles and interpolated transported phase as the renderer, sampled at canonical progress without idle offset. Three-point triangle quadrature estimates concentration and face-on tau with the production extinction law. Water-depth alternatives change concentration only, not material phase. Exact analytic profile integrals prove cell mass closure separately from quadrature approximation error. Grazing angles can increase absorption.',results},null,2)+'\n');
