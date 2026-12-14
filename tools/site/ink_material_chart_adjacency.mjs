// Metadata-only audit of chart coherence; no trajectories are integrated.
import fs from 'node:fs';
import crypto from 'node:crypto';
import {prepareInkMaterial} from '../../static/site/scene/ink-material-plan.js';
import {TALL,TYPES} from '../../static/site/scene/staunton.js';
const stats=values=>{values.sort((a,b)=>a-b);const q=f=>values[Math.floor((values.length-1)*f)];return {count:values.length,median:q(.5),p90:q(.9),max:values.at(-1)};};
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const results=[];
for(const [label,aspect,mobile] of [['desktop',1.6,false],['phone',390/844,true]]){
 let meta;const stop=Error('metadata-only');
 try{prepareInkMaterial(aspect,mobile,e=>{if(e.meta){meta=e.meta;throw stop;}});}catch(e){if(e!==stop)throw e;}
 const n=meta.nodeData,charts=new Map();
 for(let id=0;id<meta.count;id++){
  const k=id*16;if(n[k+14]>=0)continue;
  const u=-n[k+14]-1,v=n[k+15],nx=Math.round(1/Math.abs(n[16*u+12]-n[k+12]))+1,ny=Math.round(1/Math.abs(n[16*v+13]-n[k+13]))+1,base=id-Math.round(n[k+13]*(ny-1))*nx-Math.round(n[k+12]*(nx-1));
  charts.set(base,{base,nx,ny,owner:n[k+2],drop:n[k+3]});
 }
 const capture=[],arrive=[],edges=[],orderedEdges=[],sweptCapture=[];let swaps=0,weightChanged=0;
 for(const c of charts.values()){
  const count=c.nx*c.ny,points=Array.from({length:count},(_,i)=>Array.from(n.slice(16*(c.base+i)+4,16*(c.base+i)+7))),weights=Array.from({length:count},(_,i)=>n[16*(c.base+i)]),adj=Array.from({length:count},()=>[]),pairs=[],height=TALL[TYPES[meta.sites[c.owner].piece.type]];
  for(let y=0;y<c.ny;y++)for(let x=0;x<c.nx;x++){const i=y*c.nx+x;for(const j of [x+1<c.nx?i+1:-1,y+1<c.ny?i+c.nx:-1])if(j>=0){pairs.push([i,j]);adj[i].push(j);adj[j].push(i);}}
  for(const [i,j] of pairs){const a=16*(c.base+i),b=16*(c.base+j);capture.push(Math.abs(n[a+9]-n[b+9]));arrive.push(Math.abs(n[a+10]-n[b+10]));edges.push(distance(points[i],points[j])/height);sweptCapture.push(.018*Math.abs(n[a+13]-n[b+13]));}
  // An evidence-only permutation restricted to EXACTLY equal packed masses.
  // Therefore the weighted final target point set and its coverage are intact.
  for(let pass=0;pass<3;pass++)for(let i=0;i<count;i++)for(let j=i+1;j<count;j++){
   if(weights[i]!==weights[j])continue;
   let before=0,after=0;
   for(const k of adj[i])if(k!==j){before+=distance(points[i],points[k])**2;after+=distance(points[j],points[k])**2;}
   for(const k of adj[j])if(k!==i){before+=distance(points[j],points[k])**2;after+=distance(points[i],points[k])**2;}
   if(after<before*.999){[points[i],points[j]]=[points[j],points[i]];swaps++;}
  }
  for(const [i,j] of pairs)orderedEdges.push(distance(points[i],points[j])/height);
 }
 const result={label,charts:charts.size,captureDeltaP:stats(capture),arriveDeltaP:stats(arrive),targetEdgeInBodyHeights:stats(edges),equalMassTargetOrdering:{swaps,weightedTargetPointSetChanged:weightChanged,edges:stats(orderedEdges)},hypothetical18MilliProgressVSweep:stats(sweptCapture)};
 results.push(result);console.log(JSON.stringify(result));
}
const hashes={};for(const name of ['ink-material-plan.js','ink-material-sampling.js','ink-sculpture.js','ink-assembly.js','ink-material-config.js','ink-material-support.js','ink-material-membrane.js'])hashes[name]=crypto.createHash('sha256').update(fs.readFileSync('static/site/scene/'+name)).digest('hex');
const path=process.argv[2]||'scene-shots/ink-material/membrane-v2/chart-adjacency.json';fs.mkdirSync(new URL('.',new URL(path,'file://'+process.cwd()+'/')),{recursive:true});fs.writeFileSync(path,JSON.stringify({hashes,method:'Unique chart u/v edges; source/owner schedules and anatomy targets read from production metadata. Equal-mass target swaps and .018-progress v sweeps are hypothetical measurements only; the planner is not changed.',results},null,2)+'\n');
