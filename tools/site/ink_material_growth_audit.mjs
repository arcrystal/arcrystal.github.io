// Actual prepared attachment history, not the nominal site formStart/formEnd.
import {intakeFrame} from '../../static/site/scene/ink-material-sampling.js';
import fs from 'node:fs';
import {dirname} from 'node:path';
import {loadAuditPlans} from './ink_material_fixture.mjs';
import {materialEase,sampleInkMaterial,tankToFigure} from '../../static/site/scene/ink-material-plan.js';
import {membraneTransferPackets,membraneBodyAcceptance} from '../../static/site/scene/ink-material-transfer.js';
import {BODY_KERNEL_EXTENT_SCALE} from '../../static/site/scene/ink-material-support.js';
import {TALL,TYPES} from '../../static/site/scene/staunton.js';
const snapshot=loadAuditPlans(process.argv[2]);
const output=process.argv[3]||'scene-shots/ink-material/membrane-v2/connected-growth.json';
const results=[];
for(const {label,plan}of snapshot.plans){
 const m=plan.meta,n=m.nodeData,groups=Array.from({length:32},()=>[]),extents=m.sites.map(site=>[1.5,Math.max(1.4,TALL[TYPES[site.piece.type]]*1.4),1.5].map(v=>v*BODY_KERNEL_EXTENT_SCALE)),cells=m.mobile?20:24;
 for(let id=0;id<m.count;id++)groups[n[id*16+2]].push(id);
 const total=groups.map(g=>g.reduce((sum,id)=>sum+n[id*16],0)),charts=new Map();
 for(let id=0;id<m.count;id++){
  const k=id*16;if(n[k+14]>=0)continue;
  const uid=-n[k+14]-1,vid=n[k+15],dims=[Math.round(1/Math.abs(n[uid*16+12]-n[k+12]))+1,Math.round(1/Math.abs(n[vid*16+13]-n[k+13]))+1],own=[Math.round(n[k+12]*(dims[0]-1)),Math.round(n[k+13]*(dims[1]-1))],base=id-own[1]*dims[0]-own[0];
  charts.set(id,{dims,own,base});
 }
 const massAt=(owner,P)=>groups[owner].reduce((sum,id)=>sum+n[id*16]*materialEase((P-n[id*16+9])/(n[id*16+10]-n[id*16+9])),0)/total[owner];
 const owners=groups.map((g,owner)=>{
  const times={};for(const fraction of [.005,.01,.05,.1,.25,.5,.75,.9,.95,.99,.995]){let lo=0,hi=m.end;for(let j=0;j<40;j++){const middle=(lo+hi)/2;if(massAt(owner,middle)<fraction)lo=middle;else hi=middle;}times[fraction]=(lo+hi)/2;}
  return {owner,slot:m.sites[owner].slot,type:TYPES[m.sites[owner].piece.type],earlyMassFraction:g.reduce((sum,id)=>sum+(n[id*16+8]<=.5?n[id*16]:0),0)/total[owner],times,halfToNinetyNineHalf:times[.995]-times[.005],tenToNinety:times[.9]-times[.1],fiveToNinetyFive:times[.95]-times[.05],maxAcceptedShortfall:0};
 });
 let maxGlobalShortfall=0,maxNonSheetLoss=0;const samples=[];
 for(let index=0;index<=72;index++){
  const P=.58+index*(1.04-.58)/72,points=Array.from({length:m.count},(_,id)=>sampleInkMaterial(plan,P,id).slice(0,3)),accepted=new Float64Array(32),prepared=new Float64Array(32);let nonSheetLoss=0;
  const frames=m.sites.map(s=>intakeFrame(s,P));
  for(let id=0;id<m.count;id++){
   const k=id*16,owner=n[k+2],a=materialEase((P-n[k+9])/(n[k+10]-n[k+9]));if(a<=0)continue;
   let retention=0;
   if(charts.has(id)){
    const c=charts.get(id),chartPoints=points.slice(c.base,c.base+c.dims[0]*c.dims[1]),packets=membraneTransferPackets(chartPoints,c.dims,c.own,a);
    for(const packet of packets)retention+=packet.weight*membraneBodyAcceptance(tankToFigure(frames[owner],m.aspect,packet.position),extents[owner],cells);
   }else{retention=membraneBodyAcceptance(tankToFigure(frames[owner],m.aspect,points[id]),extents[owner],cells);nonSheetLoss+=n[k]*a*(1-retention);}
   prepared[owner]+=n[k]*a;accepted[owner]+=n[k]*a*retention;
  }
  const totalMass=total.reduce((a,b)=>a+b,0),shortfall=prepared.reduce((sum,v,i)=>sum+v-accepted[i],0)/totalMass;
  maxGlobalShortfall=Math.max(maxGlobalShortfall,shortfall);maxNonSheetLoss=Math.max(maxNonSheetLoss,nonSheetLoss/totalMass);
  owners.forEach((owner,i)=>owner.maxAcceptedShortfall=Math.max(owner.maxAcceptedShortfall,(prepared[i]-accepted[i])/total[i]));
  samples.push({P,preparedFractions:Array.from(prepared,(v,i)=>v/total[i]),acceptedFractions:Array.from(accepted,(v,i)=>v/total[i]),globalShortfall:shortfall,nonSheetLoss:nonSheetLoss/totalMass});
 }
 results.push({label,owners,minimumHalfToNinetyNineHalf:Math.min(...owners.map(o=>o.halfToNinetyNineHalf)),minimumTenToNinety:Math.min(...owners.map(o=>o.tenToNinety)),minimumFiveToNinetyFive:Math.min(...owners.map(o=>o.fiveToNinetyFive)),minimumEarlyMassFraction:Math.min(...owners.map(o=>o.earlyMassFraction)),maxGlobalShortfall,maxNonSheetLoss,samples});
 console.log(JSON.stringify({label,minHalfTo99Half:results.at(-1).minimumHalfToNinetyNineHalf,min10to90:results.at(-1).minimumTenToNinety,min5to95:results.at(-1).minimumFiveToNinetyFive,minEarly:results.at(-1).minimumEarlyMassFraction,maxGlobalShortfall,maxNonSheetLoss}));
}
fs.mkdirSync(dirname(output),{recursive:true});
fs.writeFileSync(output,JSON.stringify({snapshotHashes:snapshot.hashes,method:'Per-owner quantile times from actual per-parcel quintic attachment and immutable masses.73 global progress states additionally reconstruct packed trajectories, four profile-adapted membrane packets and finite cubic body-atlas acceptance. This measures receiving mass, not visible pixel occupancy or shader level-set coverage.',results},null,2)+'\n');
