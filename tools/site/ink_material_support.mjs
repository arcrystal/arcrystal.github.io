// CPU parity audit for the final material reference cache. No browser/GPU is
// needed; this reproduces the renderer's cubic B-spline deposits and linear
// reconstruction, then probes the complete final anatomy's zero surface.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { prepareInkMaterial,sampleInkMaterial,tankToFigure,MATERIAL } from '../../static/site/scene/ink-material-plan.js';
import { materialAnatomyField } from '../../static/site/scene/ink-material-anatomy.js';
import { BODY_KERNEL_EXTENT_SCALE } from '../../static/site/scene/ink-material-support.js';
import { TALL,TYPES,DETAIL } from '../../static/site/scene/staunton.js';

const mix=(a,b,t)=>a+(b-a)*t,clamp=(a,l,h)=>Math.max(l,Math.min(h,a));
const weights=f=>[(1-f)**3/6,(4-6*f*f+3*f*f*f)/6,(1+3*f+3*f*f-3*f*f*f)/6,f*f*f/6];
function deposit(plan,cells,actual=false){
 const volumes=Array.from({length:32},()=>new Float64Array(cells**3)),n=plan.meta.nodeData;
 for(let i=0;i<plan.meta.count;i++){
  const offset=16*i,owner=n[offset+2],site=plan.meta.sites[owner],height=TALL[TYPES[site.piece.type]],extent=[1.5,Math.max(1.4,height*1.4),1.5].map(x=>x*BODY_KERNEL_EXTENT_SCALE),scale=site.size/height*Math.min(1,plan.meta.aspect);
  const point=actual?tankToFigure(site,plan.meta.aspect,sampleInkMaterial(plan,MATERIAL.end,i)):Array.from(n.slice(offset+4,offset+7));
  const at=[0,1,2].map(c=>(point[c]/extent[c]+.5)*cells-.5),base=at.map(x=>Math.floor(x)-1),w=at.map(x=>weights(x-Math.floor(x)));
  const density=n[offset]/((plan.meta.denseDensity??1)*extent.reduce((a,b)=>a*b,1)/cells**3*scale**3);
  for(let z=0;z<4;z++)for(let y=0;y<4;y++)for(let x=0;x<4;x++){
   const a=base[0]+x,b=base[1]+y,c=base[2]+z;if(a<0||b<0||c<0||a>=cells||b>=cells||c>=cells)continue;
   volumes[owner][a+cells*(b+cells*c)]+=density*w[0][x]*w[1][y]*w[2][z];
  }
 }
 return volumes;
}
function sample(volume,cells,height,p){
 const extent=[1.5,Math.max(1.4,height*1.4),1.5].map(x=>x*BODY_KERNEL_EXTENT_SCALE),v=p.map((x,c)=>(x/extent[c]+.5)*cells-.5),base=v.map(Math.floor),f=v.map((x,c)=>x-base[c]);let sum=0;
 for(let z=0;z<2;z++)for(let y=0;y<2;y++)for(let x=0;x<2;x++){
  const a=base[0]+x,b=base[1]+y,c=base[2]+z;if(a<0||b<0||c<0||a>=cells||b>=cells||c>=cells)continue;
  sum+=volume[a+cells*(b+cells*c)]*(x?f[0]:1-f[0])*(y?f[1]:1-f[1])*(z?f[2]:1-f[2]);
 }
 return sum;
}
const surfaceCache=new Map();
function surface(type){
 if(surfaceCache.has(type))return surfaceCache.get(type);
 const height=TALL[TYPES[type]],step=.014,extent=[.94,height+.032,.94],dims=extent.map(x=>Math.ceil(x/step)+1),origin=[-.47,-.016,-.47],grid=new Float32Array(dims.reduce((a,b)=>a*b,1));
 const id=(x,y,z)=>x+dims[0]*(y+dims[1]*z),position=(x,y,z)=>[origin[0]+x*step,origin[1]+y*step,origin[2]+z*step];
 for(let z=0;z<dims[2];z++)for(let y=0;y<dims[1];y++)for(let x=0;x<dims[0];x++)grid[id(x,y,z)]=materialAnatomyField(type,...position(x,y,z),true);
 const points=[];
 for(let z=0;z<dims[2]-1;z++)for(let y=0;y<dims[1]-1;y++)for(let x=0;x<dims[0]-1;x++){
  const p=position(x,y,z),a=grid[id(x,y,z)];
  for(let axis=0;axis<3;axis++){
   const other=[x,y,z];other[axis]++;const b=grid[id(...other)];if((a<0)===(b<0))continue;
   let lo=0,hi=step;
   for(let j=0;j<6;j++){const m=.5*(lo+hi),q=p.slice();q[axis]+=m;const value=materialAnatomyField(type,...q,true);if((value<0)===(a<0))lo=m;else hi=m;}
   const q=p.slice();q[axis]+=.5*(lo+hi);
   const gradient=[0,1,2].map(c=>{const l=q.slice(),r=q.slice();l[c]-=.002;r[c]+=.002;return materialAnatomyField(type,...r,true)-materialAnatomyField(type,...l,true);});
   const norm=Math.hypot(...gradient)||1,weight=step*step/(gradient.reduce((s,v)=>s+Math.abs(v),0)/norm||1);
   let feature='body';if(type===0&&q[1]>DETAIL.cross[7])feature='cross';if(type===1&&q[1]>DETAIL.tines[4])feature='coronet';if(type===2&&q[1]>.5)feature='mitre';if(type===3&&q[1]>.5)feature='head';if(type===4&&q[1]>height-DETAIL.crenel[0])feature='battlements';
   points.push({p:[q[0],q[1]-height*.5,q[2]],weight,feature});
  }
 }
 surfaceCache.set(type,points);return points;
}
function audit(plan,cells,label){
 const volumes=deposit(plan,cells),actualVolumes=deposit(plan,cells,true),pieces=[];
 for(let owner=0;owner<32;owner++){
  const site=plan.meta.sites[owner],type=site.piece.type,height=TALL[TYPES[type]],points=surface(type),features={};let area=0,empty=0,low=0,min=Infinity,minActual=Infinity,minRatio=Infinity,maxRatio=0,ratioFailureArea=0;const worst=[];
  for(const point of points){
   const d=sample(volumes[owner],cells,height,point.p),actual=sample(actualVolumes[owner],cells,height,point.p),ratio=actual/Math.max(.00001,d),f=features[point.feature]??={area:0,empty:0,low:0,min:Infinity};
   area+=point.weight;f.area+=point.weight;min=Math.min(min,d);minActual=Math.min(minActual,actual);minRatio=Math.min(minRatio,ratio);maxRatio=Math.max(maxRatio,ratio);if(actual<.00002||ratio<.68)ratioFailureArea+=point.weight;f.min=Math.min(f.min,d);
   if(d<2e-5){empty+=point.weight;f.empty+=point.weight;if(worst.length<12)worst.push({p:point.p,density:d,feature:point.feature});}
   if(d<2e-3){low+=point.weight;f.low+=point.weight;}
  }
  for(const f of Object.values(features)){f.emptyFraction=f.empty/f.area;f.lowFraction=f.low/f.area;}
  pieces.push({owner,slot:site.slot,type:TYPES[type],black:site.piece.black,surfaceSamples:points.length,area,emptyFraction:empty/area,lowFraction:low/area,minDensity:min,minActualDensity:minActual,minRatio,maxRatio,ratioFailureFraction:ratioFailureArea/area,features,worst});
 }
 const area=pieces.reduce((s,p)=>s+p.area,0),empty=pieces.reduce((s,p)=>s+p.emptyFraction*p.area,0),low=pieces.reduce((s,p)=>s+p.lowFraction*p.area,0);
 return {label,cells,parcels:plan.meta.count,denseDensity:plan.meta.denseDensity??1,totalSurfaceSamples:pieces.reduce((s,p)=>s+p.surfaceSamples,0),emptyFraction:empty/area,lowFraction:low/area,minRatio:Math.min(...pieces.map(p=>p.minRatio)),maxRatio:Math.max(...pieces.map(p=>p.maxRatio)),ratioFailureFraction:pieces.reduce((s,p)=>s+p.ratioFailureFraction*p.area,0)/area,pieces};
}
const sourceFiles=['ink-material-plan.js','ink-material-sampling.js','ink-sculpture.js','ink-assembly.js','ink-material-config.js','ink-material-anatomy.js','ink-material-support.js','ink-material-membrane.js'];
function sourceHashes(){
 const hashes={};
 for(const file of sourceFiles){
  const bytes=fs.readFileSync(new URL('../../static/site/scene/'+file,import.meta.url));
  if(!bytes.length)throw Error(`Cannot audit empty material source: ${file}`);
  hashes[file]=crypto.createHash('sha256').update(bytes).digest('hex');
 }
 if(Object.keys(hashes).length!==sourceFiles.length||Object.values(hashes).some(h=>!/^[0-9a-f]{64}$/.test(h)))throw Error('Material audit source hashes are incomplete.');
 return hashes;
}
const output=process.argv[2]||'scene-shots/ink-material/membrane-v2/material-support.json',hashesBefore=sourceHashes();
const results=[audit(prepareInkMaterial(1440/900,false),24,'desktop'),audit(prepareInkMaterial(390/844,true),20,'phone')];
const hashes=sourceHashes();
for(const file of sourceFiles)if(hashesBefore[file]!==hashes[file])throw Error(`Material source changed during support audit: ${file}`);
fs.mkdirSync(new URL('.',new URL(output,'file://'+process.cwd()+'/')),{recursive:true});
fs.writeFileSync(output,JSON.stringify({hashAlgorithm:'sha256',hashesBefore,hashes,sourceStable:true,method:'CPU reproduction of shader cubic B-spline deposits and trilinear reconstruction, expressed relative to the declared denseDensity unit; area-weighted zero-surface crossings on a .014 world-unit grid, refined six times. Dimensionless support thresholds 2e-5 (missing) and 2e-3 (low support).',results},null,2)+'\n');
for(const r of results)console.log(r.label,{empty:r.emptyFraction,low:r.lowFraction,minRatio:r.minRatio,maxRatio:r.maxRatio,ratioFailure:r.ratioFailureFraction},r.pieces.filter(p=>p.emptyFraction||p.lowFraction).map(({owner,type,emptyFraction,lowFraction,minDensity,features})=>({owner,type,emptyFraction,lowFraction,minDensity,features})));

if(results.some(r=>r.emptyFraction>0||r.lowFraction>0||r.ratioFailureFraction>0))throw Error('Final chess anatomy has unsupported surface material; see support report.');
