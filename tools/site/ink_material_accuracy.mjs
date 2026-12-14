// Full parcel/interval audit; separate from interactive worker preparation so
// exhaustive numerical evidence does not delay page loading.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { prepareInkMaterial,sampleInkMaterial } from '../../static/site/scene/ink-material-plan.js';
import { PRECIPITATION, PLUMES } from '../../static/site/scene/ink-tank.js';
const results=[],cases=[['desktop',1440,900,false],['narrow',1024,900,false],['phone',390,844,true]];
const narrowFirst=process.argv.includes('--narrow-first');if(narrowFirst)cases.unshift(cases.splice(1,1)[0]);
for(const [label,width,height,mobile] of cases){
 const start=performance.now(),plan=prepareInkMaterial(width/height,mobile,()=>{},{allParcels:true,dense:true}),d=plan.diagnostics;
 const node=plan.meta.nodeData,groups=PLUMES.map(()=>[]);
 for(let i=0;i<plan.meta.count;i++)groups[PRECIPITATION[node[16*i+3]].plume].push(i);
 const cap=Array.from(plan.meta.headFractions,(v,i)=>v+plan.meta.sheetFractions[i]);
 const plume={atProgress:.67,sourceCount:groups.length,minHeightToWidth:Infinity,minHeadHeight:Infinity,minHeadHeightToWidth:Infinity,minHeadColumnFraction:Infinity,minHeadMassFraction:Math.min(...plan.meta.headFractions),maxHeadMassFraction:Math.max(...plan.meta.headFractions),minSheetMassFraction:Math.min(...plan.meta.sheetFractions),maxSheetMassFraction:Math.max(...plan.meta.sheetFractions),minCapMassFraction:Math.min(...cap),maxCapMassFraction:Math.max(...cap),minSourceParcels:Math.min(...plan.meta.sourceCounts),minCoreParcels:Math.min(...plan.meta.headCounts),minSheetParcels:Math.min(...plan.meta.sheetCounts)};
 for(const drop of PLUMES){
  const all=groups[drop.id].map(id=>({id,p:sampleInkMaterial(plan,.67,id)})),head=all.filter(({id})=>node[16*id+14]===id&&node[16*id+15]===id);
  const bounds=points=>{const lo=[0,1,2].map(c=>Math.min(...points.map(({p})=>p[c]))),hi=[0,1,2].map(c=>Math.max(...points.map(({p})=>p[c])));return {height:hi[1]-lo[1],width:Math.max((hi[0]-lo[0])*Math.max(1,plan.meta.aspect),hi[2]-lo[2])};};
  const column=bounds(all),cloud=bounds(head);plume.minHeightToWidth=Math.min(plume.minHeightToWidth,column.height/column.width);plume.minHeadHeight=Math.min(plume.minHeadHeight,cloud.height);plume.minHeadHeightToWidth=Math.min(plume.minHeadHeightToWidth,cloud.height/cloud.width);plume.minHeadColumnFraction=Math.min(plume.minHeadColumnFraction,cloud.height/column.height);
 }
 const result={label,width,height,mobile,parcels:plan.meta.count,elapsedMs:performance.now()-start,maxCssPixels:d.maxHermiteError*height,p99CssPixels:d.p99HermiteError*height,plume,headFrameBytes:plan.headFrames.byteLength,completed:plan.meta.sites.filter((s,i)=>plan.ledger[(plan.meta.keys-1)*32+i]>=1-1e-7).length,...d};
 results.push(result);console.log(label,{maxCssPixels:result.maxCssPixels,p99CssPixels:result.p99CssPixels,probes:d.hermiteProbeCount,elapsedMs:result.elapsedMs});
 if(narrowFirst&&result.maxCssPixels>=.5)throw Error(`${label} trajectory exceeds 0.5 CSS pixels; remaining viewports were not baked.`);
}
const hashes={};for(const name of ['ink-tank.js','ink-tiles-plan.js','ink-material-plan.js','ink-material-sampling.js','ink-sculpture.js','ink-assembly.js','ink-material-config.js','ink-material-anatomy.js','ink-material-support.js','ink-material-membrane.js'])hashes[name]=crypto.createHash('sha256').update(fs.readFileSync('static/site/scene/'+name)).digest('hex');
const path=process.argv[2]||'scene-shots/ink-sixteen/material-accuracy.json';fs.mkdirSync(new URL('.',new URL(path,'file://'+process.cwd()+'/')),{recursive:true});fs.writeFileSync(path,JSON.stringify({hashes,method:'Every parcel in every interval at seven equally spaced interior positions, compared with the independently evaluated continuous source and the shared C1 guide. Positions and derivatives are quantized exactly as production.',results},null,2)+'\n');
if(results.some(r=>r.maxCssPixels>=.5))throw Error('The prepared trajectory exceeds the 0.5 CSS pixel error budget.');
