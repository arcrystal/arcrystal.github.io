import { turnInkWake } from './ink-wake.js';
import { sculptureAngle, sculptureHand, TURNED_DRAW } from './ink-sculpture.js';
import { cloudContacts } from './ink-cloud-contact.js';
// A finite, reversible material history. Only this worker preparation evolves;
// display frames sample the same parcels in either direction.
import { INK_ASSEMBLY, inkOwners } from './ink-assembly.js';
import * as chess from './staunton.js';
import { TILE_RESERVE, TILE_SCHEDULES, TILE_FLOW_SPAN, tileTransfer } from './ink-tiles-plan.js';
import { INK_MATERIAL_APPROACH, INK_FREE_PLUNGE, INK_MIN_APPROACH, materialApproachStart, INK_ROLL_RADIAL_REACH, INK_ROLL_AXIAL_REACH } from './ink-material-config.js';
import { rollParcelPoint, rollMaterialMark, INK_FOLD_REACH, ROLL_SECOND_FOLD } from './ink-roll-flow.js';
import { repairMaterialSupport,headKernelSampling,HEAD_FRAME_EDGE,HEAD_KERNEL_AXES,HEAD_KERNEL_SUPPORT } from './ink-material-support.js';
import { membraneCellIntegral,MEMBRANE_TOTAL_INTEGRAL } from './ink-material-membrane.js';
import { materialAnatomyTable, sampleMaterialAnatomy, prepareAnatomyStream, sampleAnatomyStream, MATERIAL_ANATOMY_BYTES } from './ink-material-anatomy.js';
import { carrierToTank, sampleInkMaterial, materialEase, ease, intakeFrame } from './ink-material-sampling.js';
export { carrierToTank, sampleInkMaterial, materialEase };
export { materialGrowth, materialPoses } from './ink-material-sampling.js';
import { PRECIPITATION, PLUMES, PLUME_CAP_GAIN, plumeCapRadius, CAMERA, projectTank, mix, plumeLength, plumeWidth, plumeBend, plumeRingDepth, plumeRollClock, seeded, smooth } from './ink-tank.js';

export const MATERIAL = Object.freeze({keys:96,end:1.196,desktop:8192,mobile:4096,stride:8,nodeStride:16,sheetWaterDepth:6,sheetPigmentFraction:.072,approach:INK_MATERIAL_APPROACH,
  boundsMin:Object.freeze([-.31,-.12,-.33]),boundsMax:Object.freeze([1.31,1.35,1.33]),tangentScale:64});
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),TAU=2*Math.PI;
// The same bounded C2 clock joins both the source and receiving geometry.
export const materialGather=materialEase;
const norm=v=>{const n=Math.hypot(...v)||1;return v.map(x=>x/n);};

export function figureToTank(site,aspect,p){
  const yaw=site.piece.spin+site.turn,roll=.45*site.turn,scale=site.size/chess.TALL[chess.TYPES[site.piece.type]];
  const wx=p[0]*Math.cos(yaw)+p[2]*Math.sin(yaw),wz=-p[0]*Math.sin(yaw)+p[2]*Math.cos(yaw);
  const dx=wx*Math.cos(roll)+p[1]*Math.sin(roll),dy=-wx*Math.sin(roll)+p[1]*Math.cos(roll);
  const depth=-dy*Math.sin(.28)-wz*Math.cos(.28),mag=5/(5+depth);
  const u=site.x+scale*mag*(dx-(site.x-.5)*.19*depth)/Math.max(1,aspect);
  const v=site.y+scale*mag*(dy*Math.cos(.28)-wz*Math.sin(.28)-(site.y-.5)*.12*depth)*Math.min(1,aspect);
  return carrierToTank(u,v,site.z-.021*depth,aspect);
}
export function tankToFigure(site,aspect,p){
  const uv=projectTank(p[0],p[1],p[2],CAMERA.below,aspect),D=(site.z-uv[2])/.021,mag=5/(5+D);
  const scale=site.size/chess.TALL[chess.TYPES[site.piece.type]],yaw=site.piece.spin+site.turn,roll=.45*site.turn;
  const dx=(uv[0]-site.x)*Math.max(1,aspect)/(scale*mag)+(site.x-.5)*.19*D;
  const v=(uv[1]-site.y)/(scale*mag*Math.min(1,aspect))+(site.y-.5)*.12*D;
  const dy=v*Math.cos(.28)-D*Math.sin(.28),wz=-v*Math.sin(.28)-D*Math.cos(.28);
  const wx=dx*Math.cos(roll)-dy*Math.sin(roll),y=dx*Math.sin(roll)+dy*Math.cos(roll);
  return [wx*Math.cos(yaw)-wz*Math.sin(yaw),y,wx*Math.sin(yaw)+wz*Math.cos(yaw)];
}

// Both the incoming matter and the board use the complete carved anatomy,
// including the cross, eight coronet tines, mitre slit and rook battlements.
const shapeTable=materialAnatomyTable,sampleVolume=sampleMaterialAnatomy;

// Each receiver starts in a curl of the parent plume. The next two
// numbers bend its route to the board and the last two adjust that
// arc for portrait. Values are in thousandths of the frame, indexed
// by chess slot. Each path curves independently from its own eddy.
const eddies=[
  [356,543,-1,244,-90,-10], [218,529,-187,179,-47,-80], [377,670,58,249,-54,-3], [318,589,-223,-444,330,190],
  [611,662,-169,-432,-125,124], [732,379,248,-369,-308,27], [504,588,33,171,-209,162], [788,744,133,167,116,-111],
  [188,655,-169,207,139,-348], [435,423,417,-277,-467,-81], [192,758,-298,-428,299,70], [469,612,389,-318,-554,-88],
  [442,499,-141,459,85,105], [556,543,200,-335,-381,-28], [565,689,385,-193,-344,526], [875,677,70,166,-438,117],
  [389,527,-264,-243,121,35], [162,719,-87,316,67,0], [455,415,-305,263,116,-110], [462,722,24,-376,-267,494],
  [673,235,241,353,-53,-155], [673,810,-109,20,454,136], [677,258,130,127,-386,-162], [807,336,2,428,-137,-433],
  [191,213,-24,-291,-66,101], [316,547,-8,59,-78,-148], [300,652,-275,421,718,-193], [493,405,-123,145,466,-47],
  [318,272,102,-328,-132,31], [561,494,134,-404,-171,235], [642,464,35,-149,103,-51], [867,262,303,445,-618,-33],
];

// Depth along the original viewing ray. Higher values approach the lens.
// The first opening is b8/a2, the crest passes d8/d2, and the dive
// threads past d7, e7 and f1. Unfeatured sites retain the plume depth.
const opticalDepth=[
  .351,.858,.516,.721,.555,.274,.446,null,
  .590,.505,null,.548,.554,.543,.550,.155,
  .802,.155,.317,.663,null,null,null,null,
  .155,.422,.512,.502,null,.544,.385,.155,
];

export function materialSites(aspect){
  const sites=inkOwners(),rng=seeded(56483);
  for(const s of sites){
    const schedule=INK_ASSEMBLY.pieces[s.slot];
    const plume=PLUMES.find(d=>d.file===s.piece.x+3.5&&d.white===Number(!s.piece.black));
    s.plume=plume.id;
    s.formStart=schedule.start;
    s.formEnd=schedule.full;
    s.formPeak=s.formEnd-.026;s.birth=s.formEnd;s.duration=.012;
    s.depart=schedule.depart;s.land=schedule.land;
    s.seed=TAU*rng();s.axis=norm([.24+.5*rng(),.3+.3*rng(),.65+.3*rng()]);
    const kind=chess.TYPES[s.piece.type],pawn=kind==='P';
    const [x,y,arcX,arcY,dxPort,dyPort]=eddies[s.slot];
    s.x=.001*x;s.y=.001*y;
    const narrow=1-ease(.63,1.06,aspect);
    s.arcX=.001*(arcX+narrow*dxPort);s.arcY=.001*(arcY+narrow*dyPort);
    const portrait=1-smooth(.56,1.38,aspect);
    const scale=pawn?.124:kind==='N'?.185:.155;
    const width=Math.min(scale/Math.max(1,aspect),mix(pawn?.081:.098,pawn?.111:.144,portrait));
    s.size=width*Math.max(1,aspect)*chess.TALL[kind];
    // Vary the optical distance across the tank, retaining enough water
    // behind each foot for its plinth and in front for the curling lip.
    s.z=opticalDepth[s.slot]??(.313+.081*Math.sin(1.7*s.seed)+.035*Math.cos(.83*plume.seed));
    const lean=kind==='N'?.31:kind==='B'?.265:pawn?.245:.19;
    s.turn=lean*Math.sin(2.17*s.seed);

    if(s.slot===1){
      s.turn=-.16;
      s.size=(.135+.028*portrait)*chess.TALL.N;
    }
    // Each jet has two mouths. The branch lifting toward the surface
    // feeds the higher pocket, independent of its final rank. Its twin
    // peels off the opposite side of the nose, rotating the other way.
    const upper=y>eddies[s.slot^8][1];
    const depth=plumeRingDepth(plumeLength(plume,s.formStart),plumeCapRadius(plume,s.formStart,aspect),plume,s.formStart)*(upper?.59:1);
    const [dx,dz]=plumeBend(plume,depth,false,s.formStart,aspect);
    const [u,v,z]=projectTank(plume.x+dx/Math.max(1,aspect),depth,plume.z+dz,CAMERA.below,aspect);
    const hand=(upper?1:-1)*(Math.sin(plume.seed)>0?1:-1);
    s.wake={
      x:clamp(u,.174,.826)-s.x,y:v-s.y,z:z-s.z,hand,upper,
      start:s.formStart-.120+.015*Math.sin(s.seed),
      end:s.formStart+.078+.013*Math.cos(1.41*s.seed),
      bank:hand*(.071-.046*((s.x-.5)/.39)**2)-.08*(s.x-.5),
      rise:hand*.043*Math.sin(1.6*plume.seed)+(upper?.006:-.068),
      phase:s.seed*2.34,
      width:s.slot===1?.032:s.slot===3||s.slot===4?.016:(.045+.012*Math.sin(s.seed))*Math.min(1.2,1.55/aspect),
      height:s.slot===1?.044:.058+.012*Math.cos(1.54*s.seed),
    };
    // The near pawn and bishop separate sooner in a narrow field.
    if(s.slot===2)s.wake.width-=.013*narrow;
  }
  return sites;
}

// A membrane keeps one connected receiving patch. Reorder only existing
// same-owner target positions: no new matter, anatomy sample or source is added.
function arrangeMaterialPatches(groups){
  const dot=(a,b)=>a.reduce((sum,x,c)=>sum+x*b[c],0),distance=(a,b)=>a.reduce((sum,x,c)=>sum+(x-b[c])**2,0);
  for(let owner=0;owner<groups.length;owner++){
    const group=groups[owner],charts=Array.from(new Set(group.filter(n=>n.sheet).map(n=>n.sheet))).sort((a,b)=>b.nodes.length-a.nodes.length||a.phase-b.phase);
    const pool=group.map((n,id)=>({p:n.target,id}));
    for(const chart of charts){
      const seed=chart.nodes[0].target;
      pool.sort((a,b)=>distance(a.p,seed)-distance(b.p,seed)||a.id-b.id);
      const patch=pool.splice(0,chart.nodes.length),center=[0,1,2].map(c=>patch.reduce((sum,q)=>sum+q.p[c],0)/patch.length);
      const C=Array.from({length:3},()=>[0,0,0]);
      for(const q of patch)for(let a=0;a<3;a++)for(let b=0;b<3;b++)C[a][b]+=(q.p[a]-center[a])*(q.p[b]-center[b]);
      const multiply=v=>C.map(row=>dot(row,v));
      let V=norm([.3,1,.17]);for(let k=0;k<16;k++)V=norm(multiply(V));
      let U=norm([V[1],-V[0],.23]);for(let k=0;k<16;k++){const v=multiply(U),along=dot(v,V);U=norm(v.map((x,c)=>x-along*V[c]));}
      patch.sort((a,b)=>dot(a.p,V)-dot(b.p,V)||a.id-b.id);
      const arranged=[];
      for(let y=0;y<chart.rows;y++)arranged.push(...patch.slice(y*chart.columns,(y+1)*chart.columns).sort((a,b)=>dot(a.p,U)-dot(b.p,U)||a.id-b.id));
      const adjacent=Array.from({length:arranged.length},()=>[]);
      for(let j=0;j<arranged.length;j++)for(const k of [j%chart.columns?j-1:-1,j>=chart.columns?j-chart.columns:-1])if(k>=0){adjacent[j].push(k);adjacent[k].push(j);}
      // A bounded local permutation removes avoidable long diagonals while
      // preserving the complete target point set and rectangular topology.
      for(let pass=0;pass<3;pass++)for(let i=0;i<arranged.length;i++)for(let j=i+1;j<arranged.length;j++){
        let before=0,after=0;
        for(const k of adjacent[i])if(k!==j){before+=distance(arranged[i].p,arranged[k].p);after+=distance(arranged[j].p,arranged[k].p);}
        for(const k of adjacent[j])if(k!==i){before+=distance(arranged[j].p,arranged[k].p);after+=distance(arranged[i].p,arranged[k].p);}
        if(after<before*.999)[arranged[i],arranged[j]]=[arranged[j],arranged[i]];
      }
      chart.nodes.forEach((n,j)=>{n.target=arranged[j].p;});
    }
    const remainder=group.filter(n=>!n.sheet);pool.sort((a,b)=>a.id-b.id);
    remainder.forEach((n,j)=>{n.target=pool[j].p;});
  }
}

// The same fronts steer the incoming parcels and the optical meniscus
// (glsl/ink-material.js sculptureRise). Split around the king's cross,
// sweep the coronet and mitre from one side, turn around the rook's
// battlements and roll over the pawn's round head from underneath.
function sculptureRise(type,h,x,z){
  if(type===3)return (1-h)*(1-.96*smooth(.23,.51,h)*smooth(-.12,.36,x));
  const top=smooth(.39,.75,h);
  const delay=type===0?.76*Math.abs(x)-.045:
    type===1?.37*x+.18*z:
    type===2?-.54*x:
    type===4?1.55*x*z+.15*z:.41*z-.18*x;
  return h+top*delay;
}

// A narrow current advances along the exposed bend of each turn. Its
// trickle carries enough dye to connect the next fold, while the thicker
// return still has to travel there. Keep the membranes in the main flow.
function firstWash(folds,type,tall){
  const support=type===3?[.16,.27,0]:[0,.15,.15];
  const bands=[[],[],[]];
  for(const f of folds){
    const h=f.n.target[1]/tall+.5;
    bands[h<.20?0:h<.63?1:2].push(f);
  }
  const feeders=[];
  for(let i=0;i<3;i++){
    const band=bands[i];
    const ahead=band.filter(f=>f.n.head&&f.ready);
    ahead.sort((a,b)=>b.lead-a.lead);
    let left=band.reduce((sum,f)=>sum+f.n.mass,0)*support[i];
    for(const f of ahead){
      if(left<=0)break;
      feeders.push(f);
      left-=f.n.mass;
    }
  }
  feeders.sort((a,b)=>a.station-b.station);
  for(const [i,f] of feeders.entries())f.station=.04+.15*i/feeders.length;
  return folds.sort((a,b)=>a.station-b.station);
}

// Landmarks in the camera's bank. Start the tall d1 spiral below its
// close pass so the tines are drawing in when the eye reaches the crown.
const passes=new Map([[3,.830],[4,.840],[14,.845],[19,.834],[5,.851],[27,.827],[11,.857],[23,.861],[13,.865],[25,.871]]);
const halfTurn=.023;
function passDeposit(site,centre,rank){
  // Advance the thick turn further ahead of each successive encounter.
  // Keep d7 and h2 flowing through their passes while the late splash dives.
  const bank=ease(.830,.869,centre);
  const advance=site.slot===11?.015:site.slot===23?.027:.014+.022*bank;
  const middle=centre-advance;
  const spread=site.slot===27?.051:site.slot===23?.039:.033;
  const remaining=spread>.033?.13:.16-.035*bank;
  const lead=clamp((.32-rank)/.32),tail=clamp(1-(1-rank)/remaining);
  // Pin the first and last deposits to their individual wave boundaries.
  return middle+spread*(rank-.5)+(site.formStart+halfTurn-middle+.5*spread)*lead*lead
    +(site.formEnd-halfTurn-middle-.5*spread)*tail*tail;
}

function feedSculpture(group,site,mobile){
  const type=site.piece.type,tall=chess.TALL[chess.TYPES[type]];
  const span=site.formEnd-site.formStart;
  const hand=sculptureHand(site.seed);
  const focus=passes.get(site.slot);
  const folds=group.map(n=>{
    const drop=PRECIPITATION[n.drop];
    const along=n.head?n.headAlong:n.v;
    const [x,y,z]=n.target,h=y/tall+.5;
    const rise=sculptureRise(type,h,x,z);
    // A broad advancing tongue reaches each section before its sheltered
    // side. Reduce the angular lead in the horse's branching jaw.
    const azimuth=sculptureAngle(site.seed,h);
    const lead=(x*Math.cos(azimuth)+z*Math.sin(azimuth))/Math.hypot(.11,x,z);
    // Reserve the last, still-diving splash for the closing turn.
    // The early cores rise up the neck and split across the finials.
    const late=focus&&n.hit+INK_FREE_PLUNGE+INK_MIN_APPROACH>focus-.022;
    // Donors still diving cannot feed the advancing edge. The angular
    // bias groups the rest into curls offset from one collector to the
    // next. On the knight, branch from the socket into the muzzle and
    // allow the other side to keep running down the mane.
    const ready=!late&&n.hit+INK_FREE_PLUNGE+INK_MIN_APPROACH<site.formStart+.30*span;
    const roll=.04*Math.sin(15*h+site.seed+3*x+6*z);
    const socket=type===3?.34*Math.exp(-43*((x-.16)**2+(h-.815)**2)):0;
    const muzzle=type===3?.205*smooth(.17,.32,x)*smooth(.36,.58,h):0;
    const station=.87*rise+.06*drop.round/7+.06*along-lead*(type===3?.10:.165)
      +roll+(late?2:0)-socket+muzzle;
    // Anatomy streams are parameterized backwards from their destination.
    // An occasional returning pulse curls under the main spiral.
    const winding=drop.round%5===1?hand:-hand;
    n.stream=prepareAnatomyStream(type,n.target,.47+.50*((drop.round*3)%8)/7,winding);
    n.intakeAngle=azimuth+hand*(.43*drop.round+.52*along);
    return {n,station,lead,ready};
  });
  const total=group.reduce((sum,n)=>sum+n.mass,0);
  const order=firstWash(folds,type,tall),first=order[0],last=order.at(-1);
  let mass=0;
  for(const {n} of order){
    const quantile=(mass+.5*(n.mass-first.n.mass))/(total-.5*(first.n.mass+last.n.mass));
    const orderRank=mix(quantile,materialEase(quantile),mobile?.23:.14);
    // Lead with the b8 jaw, then stretch the lower folds through the bank.
    const rank=site.slot===1?orderRank*orderRank*(2-orderRank):orderRank;
    // Let the last splash finish its own dive before drawing it in. All
    // intakes close on the scheduled beat, even in the very first wave.
    // A long, narrow stream feeds the horse's jaw while the chest sets.
    const intake=type===3?.60:.67;
    const midpoint=focus?passDeposit(site,focus,quantile):0;
    const start=focus?midpoint-halfTurn:site.formStart+span*intake*rank;
    n.capture=Math.max(start,n.hit+INK_FREE_PLUNGE+INK_MIN_APPROACH);
    // Ease the spin on late splashes so they can round a tight approach
    // without making a full-sized turn in fewer trajectory samples.
    const available=n.capture-n.hit-INK_FREE_PLUNGE;
    n.turnSpan=mix(.72,1,ease(INK_MIN_APPROACH,INK_MATERIAL_APPROACH,available))*(1.4*Math.PI+.78*Math.sin(site.seed));
    const finish=focus?midpoint+halfTurn:site.formEnd-span*.62*(1-rank);
    n.arrive=Math.max(n.capture+.04,finish);
    if(n.arrive>site.formEnd+1e-10)throw Error(`Slot ${site.slot} intake ${n.arrive} overlaps completion ${site.formEnd}, splash ${n.hit}`);
    n.arrive=Math.min(n.arrive,site.formEnd);
    mass+=n.mass;
  }
}

function makeNodes(aspect,mobile,sites){
  const cap=MATERIAL[mobile?'mobile':'desktop'];
  const counts=new Int32Array(32).fill(mobile?48:96),targetMass=new Float64Array(32),sourceMass=new Float64Array(PRECIPITATION.length);
  counts[0]*=3;counts[1]*=2;
  const colorMass=[0,0],groupVolume=PLUMES.map(plume=>PRECIPITATION.filter(d=>d.plume===plume.id).reduce((sum,d)=>sum+d.volume,0));
  const nodes=[],rng=seeded(91841),sourceNodes=PRECIPITATION.map(()=>[]),ownerNodes=sites.map(()=>[]);
  function append(owner,drop,mass,target){
    const n={owner,drop,mass,white:PRECIPITATION[drop].white,target};
    nodes.push(n);sourceNodes[drop].push(n);ownerNodes[owner].push(n);return n;
  }
  sites.forEach((site,owner)=>{
    const scale=site.size/chess.TALL[chess.TYPES[site.piece.type]]*Math.min(1,aspect);
    site.materialMass=targetMass[owner]=shapeTable(site.piece.type).volume*scale**3;
    colorMass[Number(!site.piece.black)]+=targetMass[owner];
    for(const d of PRECIPITATION.filter(drop=>drop.plume===site.plume)){
      const mass=targetMass[owner]*d.volume/groupVolume[d.plume],count=counts[owner]/8;
      sourceMass[d.id]+=mass;
      for(let k=0;k<count;k++)append(owner,d.id,mass/count,sampleVolume(site.piece.type,rng));
    }
  });
  // Geometry needs a real column for even the smallest repeated drip. Split
  // finite parcels instead of creating extra pigment or dropping small sources.
  // This enforces both a minimum anatomy budget and a minimum plume budget.
  function split(n){
    n.mass*=.5;return append(n.owner,n.drop,n.mass,sampleVolume(sites[n.owner].piece.type,rng));
  }
  const minimum=mobile?28:40;
  for(const group of sourceNodes)while(group.length<minimum){
    let largest=group[0];for(const n of group)if(n.mass>largest.mass)largest=n;split(largest);
  }
  if(nodes.length>cap)throw Error(`ink plume minimum exceeds parcel budget: ${nodes.length}/${cap}`);
  while(nodes.length<cap){
    let selected=nodes[0],score=-1;
    for(const n of nodes){const importance=n.owner===0?5:n.owner===1?2:1;
      const value=importance*n.mass/targetMass[n.owner];if(value>score){selected=n;score=value;}}
    split(selected);
  }
  // The last d-file surge is still descending as we pass the queen.
  // Divert part of it to her later pawn, trading equal amounts of the
  // first seven surges back. Each drop and each receiver keeps its full
  // inventory and even the youngest splash still feeds both bodies.
  const queen=sites.findIndex(s=>s.slot===3),pawn=sites.findIndex(s=>s.slot===11);
  const feeds=PRECIPITATION.filter(d=>d.plume===sites[queen].plume);
  const last=feeds.at(-1),early=groupVolume[last.plume]-last.volume;
  const exchange=Math.min(.035*targetMass[queen],.16*targetMass[pawn]);
  for(const owner of [queen,pawn]){
    const gain=(owner===queen?1:-1)*exchange*groupVolume[last.plume]/targetMass[owner];
    for(const n of ownerNodes[owner])n.mass*=1+gain*(n.drop===last.id?-1/last.volume:1/early);
  }
  // The head occupies a real rolled volume. Only the entrained neck remains
  // on curtains; giving head parcels the same 1-D links makes strings rather
  // than a billow, regardless of how wide a projected ribbon is shaded.
  const index=new Map(nodes.map((n,i)=>[n,i])),headCounts=new Uint16Array(PRECIPITATION.length),headFractions=new Float32Array(PRECIPITATION.length),sheetCounts=new Uint16Array(PRECIPITATION.length),sheetFractions=new Float32Array(PRECIPITATION.length),capGains=new Float32Array(PRECIPITATION.length);
  sourceNodes.forEach((group,dropId)=>{
    const drop=PRECIPITATION[dropId],phase=drop.seed/TAU;
    const ordered=group.slice().sort((a,b)=>(index.get(a)*.618033988749895)%1-(index.get(b)*.618033988749895)%1);
    const count=Math.min(group.length-6,Math.round(group.length*.625)),heads=ordered.slice(0,count),stems=ordered.slice(count);
    const total=group.reduce((sum,n)=>sum+n.mass,0);let headMass=heads.reduce((sum,n)=>sum+n.mass,0);
    // Keep the visible volume split near 5/8 without changing any parcel's
    // mass. Paired exchanges select a balanced subset deterministically.
    for(let pass=0;pass<12;pass++){
      const error=headMass-.625*total;if(Math.abs(error)<.002*total)break;
      const sorted=stems.map((n,j)=>({n,j})).sort((a,b)=>a.n.mass-b.n.mass);let best=Math.abs(error),swap=null;
      for(let i=0;i<heads.length;i++){
        const want=heads[i].mass-error;let lo=0,hi=sorted.length;
        while(lo<hi){const mid=(lo+hi)>>1;if(sorted[mid].n.mass<want)lo=mid+1;else hi=mid;}
        for(const candidate of [sorted[Math.min(lo,sorted.length-1)],sorted[Math.max(0,lo-1)]]){
          const residual=error-heads[i].mass+candidate.n.mass;
          if(Math.abs(residual)<best){best=Math.abs(residual);swap=[i,candidate.j,residual];}
        }
      }
      if(!swap)break;const [i,j,residual]=swap;[heads[i],stems[j]]=[stems[j],heads[i]];headMass=.625*total+residual;
    }
    // The cap's existing pigment is partitioned into a dense core and real
    // connected surface charts. No optical layer creates extra material.
    const byOwner=new Map();for(const n of heads){if(!byOwner.has(n.owner))byOwner.set(n.owner,[]);byOwner.get(n.owner).push(n);}
    // Reserve a resolved primary skirt, then spend the remaining controls on
    // the dense folded volume rather than over-sampling its faint fringe.
    const chartGroups=[],chosen=new Set();let sheetBudget=Math.min(heads.length-(mobile?4:6),Math.max(9,Math.floor(heads.length*.30)));
    const owners=Array.from(byOwner.values()).sort((a,b)=>b.length-a.length||a[0].owner-b[0].owner);
    for(const group of owners){
      // Similar masses share a chart so its density remains smooth at joins.
      const pool=group.slice().sort((a,b)=>a.mass-b.mass||index.get(a)-index.get(b));
      while(pool.length>=4&&sheetBudget>=4){
        // A rare landscape allocation gives a small owner only a few neck
        // samples. Reserve its last head if no conservative promotion exists;
        // otherwise a valid source could lose its dense pigment receiver.
        const canPromote=stems.length>12&&stems.filter(n=>n.owner===group[0].owner).length>=4;
        const available=Math.min(pool.length-(canPromote?0:1),sheetBudget);
        if(available<4)break;
        // A peeled tongue has a narrow cross-section and must resolve the
        // path turning back up the jet. Spend its controls along that turn.
        const columns=available>=22?3:2,rows=Math.min(8,Math.floor(available/columns)),count=columns*rows;
        const chart={nodes:pool.splice(0,count),columns,rows,ordinal:chartGroups.length,phase:drop.seed+chartGroups.length*2.399963229728653};
        chartGroups.push(chart);for(const n of chart.nodes)chosen.add(n);sheetBudget-=count;
      }
    }
    if(!chosen.size)throw Error(`Ink source ${dropId} has no same-owner membrane chart within its fixed parcel budget`);
    const cores=heads.filter(n=>!chosen.has(n));
    // Some small allocations would place an owner's entire supply in the
    // marginal wake. Give that owner interior samples from its own neck.
    for(const owner of new Set(group.map(n=>n.owner))){
      if(cores.some(n=>n.owner===owner))continue;
      const neck=stems.filter(n=>n.owner===owner).sort((a,b)=>a.mass-b.mass||index.get(a)-index.get(b));
      const promotedCount=Math.min(3,Math.ceil(neck.length/3),stems.length-6);
      if(promotedCount<1)throw Error(`Ink source ${dropId}, owner ${owner} lacks a conservative core promotion`);
      for(const n of neck.slice(0,promotedCount)){stems.splice(stems.indexOf(n),1);cores.push(n);}
    }
    cores.sort((a,b)=>(index.get(a)*.618033988749895)%1-(index.get(b)*.618033988749895)%1);
    const strands=clamp(Math.floor(stems.length/8),2,6),width=plumeWidth(PLUMES[drop.plume],aspect);
    // Kernel width is set by the dense leading billow. The samples continue
    // up its supply column and overlap with pulses from the following drops.
    const volume=Math.PI*(.88*width)**2*(.20*drop.plunge);
    // Leave space between the rolled lobes. Each kernel's normalized density
    // carries its full mass as its width changes, including on small screens.
    const sigma=.5043*Math.cbrt(volume/(HEAD_KERNEL_AXES[1]*cores.length));
    // Integrate the ply in both azimuth and thickness. Stepping only every
    // eighth low-discrepancy scatter would sample nearly the same angle in
    // each successive cell and leave an empty sector behind the returning lip.
    const trunkCount=Math.max(2,Math.min(cores.length-5,Math.round(cores.length*.18)));
    let innerIndex=0;
    cores.forEach((n,j)=>{
      n.u=(j*.618033988749895+phase)%1;n.v=(j*.754877666246693+.37*phase)%1;
      n.headAlong=j/(cores.length-1);
      // The proximal samples occupy the trunk. All samples reaching the
      // distal roll share the same continuous throat, nose and return path.
      n.inRoll=j>=trunkCount;
      n.feedTip=j===trunkCount-1?(drop.round%2===0?2:1):0;
      n.trunkFraction=n.inRoll?.60+.4*n.headAlong:(j+.22+.58*((.618*drop.round+phase)%1))/trunkCount;
      const rimIndex=j-trunkCount;
      if(n.inRoll&&rimIndex<4){
        // Even the smallest phone allocation covers both the near and far
        // faces of both dye bands. Each incoming splash changes their bearing.
        const right=((rimIndex+drop.round+drop.plume)%2)===0;
        const oblique=.71+.26*Math.sin(drop.seed+.91*rimIndex);
        const angle=(right?oblique:Math.PI-oblique)*(rimIndex<2?1:-1);
        n.u=(1+angle/TAU)%1;
      }
      const stripe=rimIndex%8;
      n.innerTurn=rimIndex>=4&&(stripe===4||stripe===5||stripe===7||stripe===2);
      let mark=rollMaterialMark(rimIndex+8*drop.round,n.v);
      if(n.innerTurn){
        // Each splash independently supplies the front and reverse face of
        // both rising plies. The lanes run obliquely through the thickness,
        // so an upstream facet reaches the partly submerged return first.
        const lane=innerIndex+3*drop.round,side=lane%2;
        innerIndex++;
        const face=lane%4<2?1:-1;
        const oblique=.71+.21*Math.sin(.83*lane+drop.seed);
        const az=(side?Math.PI-oblique:oblique)*face;
        n.u=(1+az/TAU)%1;
        const next=(Math.floor(lane/4)+Math.floor(lane%4/2)+side)%2===0;
        const slip=.26+.32*((lane*.41421356237+.23*phase)%1);
        mark=(next?ROLL_SECOND_FOLD:0)+(Math.floor(lane/4)%2?-slip:slip);
      }
      n.rollMark=mark/TAU-Math.floor(mark/TAU);
      n.radial=Math.sqrt((j*.569840290998+.73*phase)%1);n.head=true;n.seed=drop.seed+TAU*((j*.438447187191)%1);
      n.hit=drop.hit;n.radius=sigma;n.previous=n.next=index.get(n);
    });
    for(const chart of chartGroups){
      const {columns,rows}=chart;
      const chartMass=chart.nodes.reduce((sum,n)=>sum+n.mass,0);let assignedMass=0,largest=chart.nodes[0];
      chart.nodes.forEach((n,j)=>{
        const x=j%columns,y=Math.floor(j/columns),u=x===columns-1?j-1:j+1,v=y===rows-1?j-columns:j+columns;
        // The last two nodes split the final interval. Integrate the static
        // concentration tail over that owned cell, so both outer curls and
        // interior joins carry one continuous finite-pigment density.
        const u0=x/(columns-1),v0=y/(rows-1),u1=u0+(x===columns-1?-1:1)*(x>=columns-2?.5:1)/(columns-1),v1=v0+(y===rows-1?-1:1)*(y>=rows-2?.5:1)/(rows-1);
        const integral=membraneCellIntegral(u0,u1,v0,v1);
        n.mass=chartMass*integral/MEMBRANE_TOTAL_INTEGRAL;assignedMass+=n.mass;if(n.mass>largest.mass)largest=n;
        n.u=x/(columns-1);n.v=y/(rows-1);n.radial=.68+.20*Math.sin(chart.phase+1.7*n.u+2.1*n.v);
        n.sheet=chart;n.head=false;n.seed=chart.phase;n.hit=drop.hit;
        // An entrained-water membrane remains geometrically thin. This
        // characteristic water depth controls pigment concentration and the
        // finite grazing path, without changing its mass or geometric area.
        n.radius=MATERIAL.sheetWaterDepth*(.0008+.0006*(.5+.5*Math.sin(chart.phase*1.3)));
        // Forward neighbours inside each chart; terminal nodes point back.
        // -(id+1) leaves node zero representable and identifies a sheet.
        n.previous=-(index.get(chart.nodes[u])+1);n.next=index.get(chart.nodes[v]);
      });
      largest.mass+=chartMass-assignedMass;
    }
    // The membranes and shed wakes carry the dilute outer fluid. Transfer
    // their excess pigment to the axial volume in the same source and owner.
    const sheetBefore=Array.from(chosen).reduce((sum,n)=>sum+n.mass,0),sheetScale=MATERIAL.sheetPigmentFraction*total/sheetBefore,removedByOwner=new Map();
    for(const n of chosen){const removed=n.mass*(1-sheetScale);n.mass*=sheetScale;removedByOwner.set(n.owner,(removedByOwner.get(n.owner)||0)+removed);}
    // Give the extended curtains actual pigment from their own feed. The
    // volume keeps its axial reserve while the thinner trailing cords yield
    // part of their share to the broad, window-lit surface.
    const stemMass=stems.reduce((sum,n)=>sum+n.mass,0);
    const stemShare=.028*total/stemMass;
    for(const n of stems){
      const shed=stemShare*n.mass;
      removedByOwner.set(n.owner,(removedByOwner.get(n.owner)||0)+n.mass-shed);
      n.mass=shed;
    }
    for(const [owner,removed] of removedByOwner){
      const receivers=cores.filter(n=>n.owner===owner),mass=receivers.reduce((sum,n)=>sum+n.mass,0);let assigned=0;
      if(mass+removed<=0)throw Error(`No axial ink left for drop ${dropId}, receiver ${owner}`);
      // The extended return occupies the older tip parcels. A little more
      // of each donor's incoming supply stays in the long middle feed.
      const weights=receivers.map(n=>n.mass*(n.inRoll?1.24:n.feedTip?.66:.24));
      const sum=weights.reduce((a,b)=>a+b,0);
      receivers.forEach((n,i)=>{
        const share=i===receivers.length-1?mass+removed-assigned:(mass+removed)*(sum>0?weights[i]/sum:1/receivers.length);
        n.mass=share;assigned+=share;
      });
    }
    stems.forEach((n,j)=>{
      const strand=j%strands,ordinal=Math.floor(j/strands),length=Math.ceil((stems.length-strand)/strands);
      n.u=(phase+strand/strands+.11*Math.sin(drop.seed+strand*2.3)+1)%1;n.v=(ordinal+.5)/length;
      n.radial=.44+.43*(.5+.5*Math.sin(drop.seed*1.3+strand*2.1));n.head=false;n.seed=drop.seed+strand*1.37;
      n.hit=drop.hit;n.radius=(.006+.10*width)*(mobile?1.10:1);
      n.previous=index.get(stems[ordinal?j-strands:j]);n.next=index.get(stems[j+strands<stems.length?j+strands:j]);
    });
    // The lead billow is deliberately broad. Secondary pulses remain
    // recognizable for a short travel interval before closing onto its spine.
    capGains[dropId]=PLUME_CAP_GAIN;
    const sheetMass=Array.from(chosen).reduce((sum,n)=>sum+n.mass,0);
    headCounts[dropId]=cores.length;headFractions[dropId]=cores.reduce((sum,n)=>sum+n.mass,0)/total;
    sheetCounts[dropId]=chosen.size;sheetFractions[dropId]=sheetMass/total;
  });
  arrangeMaterialPatches(ownerNodes);
  const support=repairMaterialSupport(ownerNodes,sites,aspect,mobile);
  ownerNodes.forEach((group,owner)=>{
    const site=sites[owner],center=figureToTank(site,aspect,[0,0,0]);
    for(const n of group){
      n.center=center;n.targetTank=figureToTank(site,aspect,n.target);
    }
    feedSculpture(group,site,mobile);
  });
  // On a narrow screen the front face of a fold may have only one
  // sample. Keep it in the billow as long as its reverse face, even if
  // the first piece starts pulling from this inlet early. Exchange the
  // bearings within each band, leaving timing and ownership untouched.
  if(mobile){
    const lips=PRECIPITATION.map(()=>[[],[]]);
    for(const n of nodes){
      if(!n.inRoll||n.innerTurn)continue;
      const phase=TAU*(n.rollMark-Math.round(n.rollMark));
      if(Math.abs(phase)<.50)lips[n.drop][0].push(n);
      else if(Math.abs(phase-ROLL_SECOND_FOLD)<.50)lips[n.drop][1].push(n);
    }
    for(const pair of lips)for(const band of pair){
      if(band.length<2)continue;
      const last=band.reduce((a,b)=>a.capture>b.capture?a:b);
      const front=band.reduce((a,b)=>Math.sin(TAU*a.u)>Math.sin(TAU*b.u)?a:b);
      [front.u,last.u]=[last.u,front.u];
    }
  }
  // Each chart is packed contiguously in row-major order. The renderer can
  // reconstruct a bounded 4x4 neighbourhood directly from u/v spacing, so
  // its rolled surface follows the actual trajectories rather than flat
  // bilinear panels. Reindexing changes neither material nor its history.
  const oldOrder=nodes.slice(),packedOrder=[],seenCharts=new Set();
  for(const n of oldOrder){
    if(!n.sheet)packedOrder.push(n);
    else if(!seenCharts.has(n.sheet)){seenCharts.add(n.sheet);packedOrder.push(...n.sheet.nodes);}
  }
  const packedIndex=new Map(packedOrder.map((n,i)=>[n,i]));
  for(const n of packedOrder){
    const negative=n.previous<0,previous=oldOrder[negative?-n.previous-1:n.previous];
    n.previous=negative?-(packedIndex.get(previous)+1):packedIndex.get(previous);
    n.next=packedIndex.get(oldOrder[n.next]);
  }
  nodes.splice(0,nodes.length,...packedOrder);
  const data=new Float32Array(nodes.length*16);
  // The integer in a core's periodic v coordinate identifies a turning
  // parcel. Its fractional part is its stable position within a dye fold.
  const coreV=n=>n.inRoll?(n.innerTurn?2:1)+n.rollMark:(n.v+2*n.headAlong)%1-(n.feedTip?1:0);
  nodes.forEach((n,i)=>data.set([n.mass,n.white,n.owner,n.drop,...n.target,n.radius,n.hit,n.capture,n.arrive,n.head?PRECIPITATION[n.drop].seed:n.seed,n.u,n.head?coreV(n):n.v,n.previous,n.next],i*16));
  return {nodes,data,targetMass,sourceMass,colorMass,sourceCounts:Uint16Array.from(sourceNodes,a=>a.length),headCounts,headFractions,sheetCounts,sheetFractions,capGains,support};
}

// A low resolution, pressure projected guide. Curl forcing supplies broad
// rolling water motion; pigment itself remains on the finite material nodes.
function flowGuide(aspect,mobile){
  const nx=mobile?24:32,ny=Math.max(16,Math.round(nx/clamp(aspect,.6,2))),nz=mobile?6:8,N=nx*ny*nz;
  const velocity=new Float32Array(N*3),div=new Float32Array(N),pressure=[new Float32Array(N),new Float32Array(N)];
  const id=(x,y,z)=>x+nx*(y+ny*z);
  const at=(a,x,y,z)=>a[id(clamp(x,0,nx-1),clamp(y,0,ny-1),clamp(z,0,nz-1))];
  const diagnostics={before:0,after:0,steps:0};
  const hx=aspect/nx,hy=1.3/ny,hz=1/nz,weights=[1/hx**2,1/hy**2,1/hz**2],den=2*weights.reduce((a,b)=>a+b,0);
  function update(P){
    const t=P*23;
    for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
      const X=(x+.5)/nx,Y=(y+.5)/ny,Z=(z+.5)/nz,k=3*id(x,y,z);
      const wall=Math.sin(Math.PI*X)*Math.sin(Math.PI*Y)*Math.sin(Math.PI*Z);
      velocity[k]=.045*wall*(Math.sin(7*Y+4*Z+t)+.55*Math.sin(11*Y-5*Z-.43*t));
      velocity[k+1]=.040*wall*(Math.cos(7*X-4*Z+.71*t)-.6*Math.sin(9*X+3*Z-.3*t));
      velocity[k+2]=.035*wall*(Math.sin(5*X-6*Y-.6*t)+.6*Math.cos(8*Y+7*X+.5*t));
    }
    const v=(x,y,z,c)=>velocity[3*id(clamp(x,0,nx-1),clamp(y,0,ny-1),clamp(z,0,nz-1))+c];
    for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++)div[id(x,y,z)]=
      (v(x+1,y,z,0)-v(x-1,y,z,0))/(2*hx)+(v(x,y+1,z,1)-v(x,y-1,z,1))/(2*hy)+(v(x,y,z+1,2)-v(x,y,z-1,2))/(2*hz);
    for(const d of div)diagnostics.before+=d*d;
    pressure[0].fill(0);
    for(let iter=0;iter<(mobile?32:48);iter++){
      const a=pressure[iter%2],b=pressure[1-iter%2];
      for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++)b[id(x,y,z)]=(
        weights[0]*(at(a,x-1,y,z)+at(a,x+1,y,z))+weights[1]*(at(a,x,y-1,z)+at(a,x,y+1,z))+weights[2]*(at(a,x,y,z-1)+at(a,x,y,z+1))-div[id(x,y,z)])/den;
    }
    const p=pressure[0];
    for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
      const k=3*id(x,y,z);velocity[k]-=(at(p,x+1,y,z)-at(p,x-1,y,z))/(2*hx);
      velocity[k+1]-=(at(p,x,y+1,z)-at(p,x,y-1,z))/(2*hy);velocity[k+2]-=(at(p,x,y,z+1)-at(p,x,y,z-1))/(2*hz);
    }
    for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
      const d=(v(x+1,y,z,0)-v(x-1,y,z,0))/(2*hx)+(v(x,y+1,z,1)-v(x,y-1,z,1))/(2*hy)+(v(x,y,z+1,2)-v(x,y,z-1,2))/(2*hz);diagnostics.after+=d*d;
    }
    diagnostics.steps++;
  }
  function sample(p){
    const x=clamp(p[0]*nx-.5,0,nx-1.001),y=clamp(p[1]/1.3*ny-.5,0,ny-1.001),z=clamp(p[2]*nz-.5,0,nz-1.001);
    const ix=Math.floor(x),iy=Math.floor(y),iz=Math.floor(z),out=[0,0,0];
    for(let dz=0;dz<2;dz++)for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++){
      const w=(dx?x-ix:1-x+ix)*(dy?y-iy:1-y+iy)*(dz?z-iz:1-z+iz),k=3*id(ix+dx,iy+dy,iz+dz);
      for(let c=0;c<3;c++)out[c]+=w*velocity[k+c];
    }
    return out;
  }
  return {update,sample,cells:[nx,ny,nz],diagnostics};
}

function pointAt(n,site,P,aspect,drift,collected,contacts){
  const drop=PRECIPITATION[n.drop],age=Math.max(0,P-n.hit),born=ease(0,.075,age);
  const plume=PLUMES[drop.plume],plumeAge=Math.max(0,P-plume.hit);
  // The lead entrains clear water as its head settles. Later drops enter at
  // their exact, distinct surface coordinates and run down the growing stem.
  // They do not start another equally long column at each successive impact.
  const join=drop.lead?1:ease(0,.245+.014*(drop.round%3),age);
  const pulse=drop.lead?1:born*(.20*(-Math.expm1(-age/.04))+.80*join);
  const leadLength=plumeLength(plume,P),length=leadLength*pulse,top=.006*born;
  const width=plumeWidth(plume,aspect)*born*(drop.lead?1:.25+.75*join);
  const leadCap=plumeCapRadius(plume,P,aspect);
  const capWidth=leadCap*born*(drop.lead?1:.25+.75*join)/Math.max(1e-8,ease(0,.075,plumeAge));
  // Stratify the entire axial feed. Crowding the last third of the samples
  // toward the nose makes its bulb heavy while the inlet stays supplied.
  const lipWake=n.sheet&&n.sheet.ordinal===0&&(drop.round===1||drop.round===5);
  const along=n.sheet?(lipWake?.91:drop.lead?.52+.052*Math.sin(n.sheet.phase)-.05*n.sheet.ordinal:
    clamp(.46+.21*Math.sin(2.4*drop.round+.69*drop.plume)+.092*Math.cos(n.sheet.phase),.20,.76)):
    n.head?.012+.968*n.headAlong*(1+.80*(1-n.headAlong)):.012+.92*n.v;
  const wave=plume.seed+along*7.7-plumeAge*11.2;
  const twist=plume.seed+along*4.8-.9*plumeAge+1.15*Math.sin(wave);
  const roll=TAU*n.u+twist;
  let dx,dy,dz;
  if(n.sheet){
    // u runs around the lip. Across v the sheet turns up, thins and
    // drifts outward as surrounding water entrains its free margin.
    const {phase,ordinal}=n.sheet,u=n.u-.5,v=n.v;
    const shedding=ease(.045,.235,age)*join;
    const ring=plumeRingDepth(length,capWidth,plume,P);
    const az=phase+drop.round*2.4+1.28*u+.34*v;
    const curl=3.85*v+.65*Math.sin(1.7*u+phase)+.65*Math.sin(plumeAge*7+phase);
    const fringe=v*(.68+.32*Math.sin(Math.PI*n.u));
    const outward=1-Math.exp(-Math.max(0,age-.095)/.23);
    const radial=mix(width*(.22+.32*v),capWidth*(.41+.40*(1-Math.cos(curl))
      +fringe*outward*(.60+.23*Math.sin(phase+ordinal))),shedding);
    dx=radial*Math.cos(az);dz=radial*Math.sin(az);
    dy=mix(along*length,ring+capWidth*(.35*Math.sin(curl)-fringe*outward*.53
      +.28*u+.09*Math.cos(3*az)),shedding);
    if(capWidth>.001){
      // A fresh sheet first rides down the shaft. Couple its angular
      // velocity to the wake as it reaches the shoulder, so an arriving
      // fold cannot take the whole turn in one history interval.
      const q=turnInkWake([dx/capWidth,(dy-ring)/capWidth,dz/capWidth],plume.id,P,ease(.20,.32,age));
      dx=q[0]*capWidth;dy=ring+q[1]*capWidth;dz=q[2]*capWidth;
    }
  }else if(n.head){
    const a=TAU*n.u,h=n.trunkFraction,turn=plumeRollClock(plume,P);
    const wave=turn-5.6*h+.42*Math.sin(3*h+plume.seed);
    const radius=width*n.radial*(.25+.10*Math.sin(wave)+.05*Math.sin(3*a+wave));
    dx=radius*Math.cos(a);dz=radius*Math.sin(a);
    const ring=plumeRingDepth(length,capWidth,plume,P);
    dy=h*(1+.36*(1-h))*ring+.20*capWidth*h*Math.sin(wave);
    if(n.feedTip){
      // An issuing fold remains attached to the jet even as the preceding
      // sector turns up. These two finite parcels are the last length of
      // that supply. One spans the throat and the other reaches into the
      // back of the nose, where the turning cohorts take over.
      const fed=ease(.048,.173,age)*join;
      const advance=.10*Math.sin(wave)+.08*Math.cos(a);
      dy=mix(dy,ring+capWidth*((n.feedTip===1?-.52:.27)+advance),fed);
      dx*=1-.56*fed;dz*=1-.56*fed;
    }
    if(n.inRoll){
      // Follow each new splash down the central feed first. As it catches
      // the leading head, its own pigment turns over the nose and rises.
      // Holding the camera advances the identical material label on GPU.
      const engaged=drop.lead?ease(.020,.152,age):ease(.081,.245+.014*(drop.round%3),age);
      const q=rollParcelPoint(a,TAU*n.rollMark,plume.seed,turn,n.innerTurn);
      dx=mix(dx,capWidth*q[0],engaged);
      dz=mix(dz,capWidth*q[2],engaged);
      dy=mix(dy,ring+capWidth*q[1],engaged);
    }
  }else{
    const flute=1+.26*Math.sin(3*roll+along*10-plumeAge*8);
    const radius=width*(.26+.43*n.radial+.14*Math.sin(Math.PI*along))*flute;
    dx=radius*Math.cos(roll);dz=radius*Math.sin(roll);
    dy=length*along+.018*length*Math.sin(2*roll)+width*.12*Math.sin(5*roll+along*19-age*5);
    // Entrained water turns one side of the trailing column back on itself.
    // Rotate a material cross-section in a moving elliptical eddy. Its angle
    // depends only on elliptical radius, so this twist preserves volume.
    // The Gaussian envelope gives the rotating material a smooth outer skirt.
    const turn=ease(.045,.16,age);
    if(turn>0){
      const ux=Math.cos(drop.seed),uz=Math.sin(drop.seed);
      const side=(dx*ux+dz*uz)/width,across=side-.30;
      const center=.45+.15*Math.sin(plume.seed+plumeAge*5.6);
      const axialRadius=.22*length,down=(dy-center*length)/Math.max(.00001,axialRadius);
      const radius2=across*across+down*down;
      const direction=drop.id%2===0?1:-1;
      const angle=direction*turn*(2.4+.55*Math.sin(age*4.8+drop.seed))*Math.exp(-1.1*radius2);
      const cosine=Math.cos(angle),sine=Math.sin(angle);
      const lateral=width*((cosine-1)*across-sine*down);
      dx+=ux*lateral;dz+=uz*lateral;
      dy+=axialRadius*(sine*across+(cosine-1)*down);
    }
  }
  const [bendX,bendZ]=plumeBend(plume,dy,false,P,aspect);
  const leadRing=plumeRingDepth(leadLength,leadCap,plume,P),height=dy-leadRing;
  // A younger feed starts at its own splash. Let it catch the lead before
  // it shares the oblique cap. The turn blends over the lower shaft.
  const tilt=born*join**5*ease(.55,.87,dy/Math.max(.001,leadLength))*ease(0,.23,plumeAge);
  if(tilt>0){
    // Bring the filled lip around as one volume. Simply offsetting each
    // horizontal slice would shear a turning mushroom into a pointed tail.
    const [lipX,lipZ,slopeX,slopeZ]=plumeBend(plume,leadRing,true,P,aspect);
    const secant=Math.sqrt(1+slopeX*slopeX+slopeZ*slopeZ),lateral=dx*slopeX+dz*slopeZ;
    const axial=(height-lateral/(1+secant))/secant;
    dx+=tilt*(lipX-bendX+slopeX*axial);
    dz+=tilt*(lipZ-bendZ+slopeZ*axial);
    dy+=tilt*((height-lateral)/secant-height);
  }
  const driftMix=(n.head?.07:.48)*ease(.08,.27,age)*(.25+.75*ease(.55,.76,P));
  // A splash keeps its own impact point. Lateral entrainment centers its
  // pigment in the feed before its descending pulse catches the bulb.
  const centerJoin=drop.lead?1:ease(0,.074+.007*(drop.round%3),age);
  const centerX=mix(drop.x,plume.x,centerJoin),centerZ=mix(drop.z,plume.z,centerJoin);
  const core=[centerX+(dx+bendX)/Math.max(1,aspect)+drift[0]*driftMix,
    top+dy+drift[1]*driftMix,centerZ+dz+bendZ+drift[2]*driftMix];
  // Transport the centre of each incoming ply through the contact field.
  // Its smaller turning parcels keep rolling about that moving centre.
  if(n.sheet||n.inRoll){
    const az=n.sheet?n.sheet.phase+drop.round*2.4+1.28*(n.u-.5)+.34*n.v:TAU*n.u;
    contacts.carry(core,plume.id,P,ease(.09,.28,age)*join*(n.sheet?.65:.30),az,
      n.sheet?.72+.49*n.v:.80,n.sheet?.12-.46*n.v:.06);
  }
  if(age<=0)return [drop.x,0,drop.z,0,0];
  const approach=materialApproachStart(n.hit,n.capture,n.inRoll,aspect);
  const sweep=clamp((P-approach)/(n.capture-approach)),gather=materialGather(sweep),joined=ease(n.capture,n.arrive,P);
  // Steer incoming ribbons into a loose, twisted version of their own
  // anatomical cross-section. The foot, waist and crown receive pigment
  // concurrently. Attached neighbours straighten together as the ink packs.
  const smoke=1-materialEase(clamp(collected*(site.piece.type===3 ? 1 : TURNED_DRAW)));
  const tall=chess.TALL[chess.TYPES[site.piece.type]];
  // The leading edge already enters the guide as its tail is turning in
  // from the plume. This gives a short final intake a continuous trajectory.
  // The long d1 current needs the whole approach to round the crown.
  // Its first turn starts earlier, with the same final deposit time.
  const guideStart=site.slot===27?approach:n.capture-Math.min(.049,.86*(n.arrive-n.capture));
  const flow=ease(guideStart,n.arrive,P);
  const [tx,ty,tz]=flow>=1?n.target:sampleAnatomyStream(n.stream,flow),h=ty/tall+.5;
  const winding=smoke*(1.8*(h-.5)+.37*Math.sin(5.4*h+site.seed));
  const c=Math.cos(winding),s=Math.sin(winding);
  const skirt=1+smoke*(.18+.11*Math.cos(8*h+site.seed));
  const bow=smoke*tall*.074*Math.sin(5.7*h+.37*site.seed);
  const local=[skirt*(c*tx-s*tz)+bow,
    ty*(1+.13*smoke)+smoke*.065*(tx*Math.sin(7*h)+tz),
    skirt*(s*tx+c*tz)+smoke*tall*.042*Math.sin(5*h+site.seed)];
  const dest=figureToTank(site,aspect,local);
  // The feeds corkscrew in opposite directions. Keep the outer tips
  // moving as the centre is drawn into the silhouette.
  const hand=site.wake.hand;
  const angle=n.intakeAngle+hand*(1-sweep)*n.turnSpan;
  // An attached curved approach shares its destination and zero end tangent
  // with the dense body. The spiral amplitude vanishes smoothly at contact.
  const axis=site.axis,rad=norm([axis[1],-axis[0],.13]),cross=[axis[1]*rad[2]-axis[2]*rad[1],axis[2]*rad[0]-axis[0]*rad[2],axis[0]*rad[1]-axis[1]*rad[0]];
  // Even when an intake passes directly through the receiving point it
  // still has a finite width. Round the turn over one history interval of
  // relative travel when a moving receiver runs through its parent cloud.
  const separation=Math.hypot(core[0]-dest[0],core[1]-dest[1],core[2]-dest[2],.116);
  const reach=(.021+.154*separation)*Math.sin(Math.PI*gather);
  const pos=core.map((x,c)=>mix(x,dest[c],gather)+reach*(rad[c]*Math.cos(angle)+cross[c]*Math.sin(angle)));
  const cohesion=clamp(.14*ease(.08,.25,age)+.86*joined),strain=(1-cohesion)*(.35+.55*Math.abs(Math.sin(roll+4*n.v)));
  return [...pos,cohesion,strain];
}

// A box at key k covers both adjacent playback intervals and the complete
// bounded owner-clock excursion. Single-owner frames use that exact owner
// clock, so they need no additional clock excursion. Convex interpolation of these boxes then
// contains every actual packet even while a newborn source clock catches up.
function prepareHeadEnvelopes(meta,nodes,headsByDrop,coreIndex,coreRecords,headFrames,diagnostics,emit){
  const count=meta.keys,dt=meta.end/(count-1),aspectScale=Math.max(1,meta.aspect);let maximumKernels=0;
  const plan={meta,records:coreRecords},axesProduct=HEAD_KERNEL_AXES.reduce((a,b)=>a*b,1),axisMin=Math.min(...HEAD_KERNEL_AXES),axisMax=Math.max(...HEAD_KERNEL_AXES);
  const metric=[aspectScale,1,1],contraction=2*HEAD_KERNEL_SUPPORT*meta.headSampling/(meta.headCells*HEAD_FRAME_EDGE)*(axisMax/axisMin);
  // |alpha'|<=.54, |theta'|<=3.2+.9*.54. Normalizing the
  // elliptical poloidal tangent multiplies its speed by at most 1.15.
  const axisSpeed=axisMax*(.54+1.15*(3.2+.9*.54));
  function range(id,from,to){
    const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity],offset=8*id;
    const first=Math.min(count-2,Math.max(0,Math.floor(from/dt))),last=Math.min(count-2,Math.max(first,Math.floor(to/dt)));
    for(let key=first;key<=last;key++){
      const A=coreRecords[key],B=coreRecords[key+1],left=clamp((from-key*dt)/dt),right=clamp((to-key*dt)/dt);
      for(let c=0;c<3;c++){
        const size=meta.boundsMax[c]-meta.boundsMin[c],p0=meta.boundsMin[c]+A[offset+c]/65535*size,p1=meta.boundsMin[c]+B[offset+c]/65535*size;
        const signed=x=>x>32767?x-65536:x,v0=signed(A[offset+3+c])*meta.tangentScale/32767*dt,v1=signed(B[offset+3+c])*meta.tangentScale/32767*dt;
        const a=2*p0-2*p1+v0+v1,b=-3*p0+3*p1-2*v0-v1,d=v0,at=u=>((a*u+b)*u+d)*u+p0;
        const values=[at(left),at(right)],disc=4*b*b-12*a*d;
        if(Math.abs(a)<1e-14){if(Math.abs(b)>1e-14){const root=-d/(2*b);if(root>left&&root<right)values.push(at(root));}}
        else if(disc>=0){const square=Math.sqrt(disc);for(const root of [(-2*b-square)/(6*a),(-2*b+square)/(6*a)])if(root>left&&root<right)values.push(at(root));}
        lo[c]=Math.min(lo[c],...values);hi[c]=Math.max(hi[c],...values);
      }
    }
    // The extrema are for the exact packed cubic; this covers shader
    // Float32 arithmetic and the tiny CPU/GPU uniform-key roundoff.
    return {lo:lo.map(x=>x-2e-5),hi:hi.map(x=>x+2e-5)};
  }
  function axisBounds(n,from,to){
    const steps=Math.max(1,Math.ceil((to-from)/.004)),padding=axisSpeed*(to-from)/(2*steps)+1e-6,lo=[Infinity,Infinity,Infinity],hi=[0,0,0];
    for(let j=0;j<=steps;j++){
      const age=Math.max(0,mix(from,to,j/steps)-n.hit),seed=PRECIPITATION[n.drop].seed;
      const alpha=TAU*n.u+.18*Math.sin(age*3+seed),theta=TAU*(n.inRoll?n.rollMark:n.v+2*n.headAlong)+age*3.2+.45*Math.sin(2*alpha+seed);
      const c=Math.cos(alpha),s=Math.sin(alpha),u=-Math.sin(theta),v=1.15*Math.cos(theta),L=Math.hypot(u,v),B=[u*c/L,v/L,u*s/L],T=[-s,0,c],N=[B[1]*T[2],B[2]*T[0]-B[0]*T[2],-B[1]*T[0]];
      for(let axis=0;axis<3;axis++){const scale=Math.sqrt((HEAD_KERNEL_AXES[0]*N[axis])**2+(HEAD_KERNEL_AXES[1]*B[axis])**2+(HEAD_KERNEL_AXES[2]*T[axis])**2);lo[axis]=Math.min(lo[axis],scale);hi[axis]=Math.max(hi[axis],scale);}
    }
    return {lo:lo.map(x=>Math.max(axisMin,x-padding)),hi:hi.map(x=>Math.min(axisMax,x+padding))};
  }
  for(let key=0;key<count;key++){
    const P=key*dt;
    for(const drop of PLUMES){
      const clockRange=meta.headFrameOwners[drop.id]<0?.008:0,from=Math.max(0,(key-1)*dt-clockRange),to=Math.min(meta.end,(key+1)*dt+clockRange);
      const kernels=[];let freeMass=0,phaseMoment=0;
      for(const id of headsByDrop[drop.id]){
        const n=nodes[id],packedId=coreIndex[id],birth=clamp((P-n.hit)/.006),born=birth*birth*(3-2*birth),attached=ease(n.capture,n.arrive,P),free=n.mass*born*(1-attached);
        freeMass+=free;phaseMoment+=free*sampleInkMaterial(plan,P,packedId)[3];
        const left=Math.max(from,n.hit),right=Math.min(to,n.arrive);if(right<=left)continue;
        const position=range(packedId,left,right),axis=axisBounds(n,left,right);
        // Current-node deposition adds a live, asymmetric surge to this
        // baked trajectory. Bound every roll phase before solving for
        // the sampling kernel, whose size also depends on this envelope.
        const width=Math.max(.012,plumeCapRadius(drop,right,meta.aspect));
        const surge=width*smooth(.012,.075,plumeLength(drop,right))*(1-smooth(.66,.78,left));
        for(let c=0;c<3;c++){
          const reach=surge*(n.inRoll?INK_FOLD_REACH:c===1?INK_ROLL_AXIAL_REACH:INK_ROLL_RADIAL_REACH)/metric[c];
          position.lo[c]-=reach;position.hi[c]+=reach;
        }
        // Birth growth completes before attachment starts, so these event
        // endpoints include the exact maximum of base sigma on this interval.
        const sigmaAt=q=>n.radius*(.18+.82*ease(n.hit,n.hit+.075,q))*(1-.45*ease(n.capture,n.arrive,q));
        const base=Math.max(...[left,right,clamp(n.hit+.075,left,right),clamp(n.capture,left,right)].map(sigmaAt));
        // Birth is anchored at scroll progress, which can be ahead of the
        // material clock. Full birth is the conservative peak-density bound.
        const safe=Math.cbrt((1+TILE_RESERVE)*meta.peakCoreMass[drop.id]/(20000*15.74961*axesProduct*Math.min(1,meta.aspect)));
        kernels.push({position,axis,sigma:Math.max(base,safe)});
      }
      maximumKernels=Math.max(maximumKernels,kernels.length);
      const stride=meta.plumeCount*8,offset=key*stride+drop.id*8,phase=freeMass>1e-20?phaseMoment/freeMass:P<=drop.hit?0:1;
      if(!kernels.length){
        if(key)headFrames.set(headFrames.subarray(offset-stride,offset-stride+8),offset);
        else headFrames.set([drop.x,0,drop.z,drop.white,.012,.012,.012,phase],offset);
        headFrames[offset+7]=phase;continue;
      }
      function bounds(half){
        const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
        for(const kernel of kernels){
          const floor=meta.headSampling*Math.max(...half.map((h,c)=>2*h*metric[c]/(meta.headCells*kernel.axis.lo[c]))),sigma=Math.max(kernel.sigma,floor);
          for(let c=0;c<3;c++){const support=HEAD_KERNEL_SUPPORT*sigma*kernel.axis.hi[c]/metric[c];lo[c]=Math.min(lo[c],kernel.position.lo[c]-support);hi[c]=Math.max(hi[c],kernel.position.hi[c]+support);}
        }
        return {center:lo.map((x,c)=>(x+hi[c])*.5),extent:lo.map((x,c)=>Math.max(.012,(hi[c]-x)/(2*HEAD_FRAME_EDGE)+.0004))};
      }
      let extent=[.012,.012,.012],center=[drop.x,0,drop.z],residual=0,iterations=0;
      for(let i=0;i<40;i++){const next=bounds(extent);center=next.center;residual=Math.max(...next.extent.map((x,c)=>Math.abs(x-extent[c])*metric[c]));extent=next.extent;iterations=i+1;if(residual<1e-6)break;}
      const tail=residual*contraction/(1-contraction);extent=extent.map((x,c)=>x+tail/metric[c]);center=bounds(extent).center;
      diagnostics.maxHeadFrameIterations=Math.max(diagnostics.maxHeadFrameIterations,iterations);diagnostics.maxHeadFrameResidual=Math.max(diagnostics.maxHeadFrameResidual,residual);diagnostics.maxHeadFrameTail=Math.max(diagnostics.maxHeadFrameTail,tail);
      headFrames.set([...center,drop.white,...extent,phase],offset);
    }
    if(key%4===3||key===count-1)emit({preparing:.94+.06*(key+1)/count});
  }
  diagnostics.headFrameClockRange=.008;diagnostics.headFrameSingleOwnerClockRange=0;diagnostics.headFramePositionBound='exact packed Hermite extrema, exact single-owner clock';diagnostics.headFrameAxisSpeedBound=axisSpeed;
  diagnostics.headEnvelopeBytes=maximumKernels*512;
}

// Attach each tile to a real dense parcel before positions are packed. Choose
// the most pigment-rich neighbourhood at peak inlet flux within one owner.
// Each wet tile gathers around its donor as that parcel travels from the
// original column toward its figure.
function tileDonors(meta,nodes,samples){
  const cores=Array.from({length:32},()=>[]);
  nodes.forEach((n,id)=>{if(n.head)cores[n.owner].push(id);});
  const branches=new Uint8Array(TILE_SCHEDULES.length);
  const feeding=(owner,square)=>cores[owner].some(i=>nodes[i].arrive>TILE_SCHEDULES[square].release+TILE_FLOW_SPAN);
  for(const {id} of PLUMES){
    const owners=meta.sites.flatMap((s,i)=>s.plume===id?[i]:[]);
    const squares=TILE_SCHEDULES.flatMap((s,i)=>meta.tilePlume[i]===id?[i]:[]);
    const [first,...rest]=squares.sort((a,b)=>TILE_SCHEDULES[a].release-TILE_SCHEDULES[b].release);
    for(const square of squares){
      const branch=(square>>4)%2;
      branches[square]=feeding(owners[branch],square)?owners[branch]:owners[1-branch];
    }
    // When both of the faster branch's usual squares arrive too late,
    // give it the earliest inlet while its core still holds free ink.
    if(rest.every(i=>branches[i]===branches[first])){
      const alternate=owners.find(owner=>owner!==branches[first]);
      if(feeding(alternate,first))branches[first]=alternate;
    }
  }
  return Uint16Array.from(TILE_SCHEDULES,({release},square)=>{
    const candidates=cores[branches[square]];
    const time=release+.5*TILE_FLOW_SPAN;
    const key=Math.round(time/meta.end*(meta.keys-1)),positions=samples[key];
    const masses=candidates.map(id=>nodes[id].mass*(1-ease(nodes[id].capture,nodes[id].arrive,meta.times[key])));
    const radius=.042*Math.min(1,meta.aspect);
    let winner=candidates[0],maximum=0;
    for(const id of candidates){
      // A bright neighbour can surround a parcel that has already fed its
      // piece. Keep the tile's own inlet attached to a still-flowing core.
      if(nodes[id].arrive<=release+TILE_FLOW_SPAN)continue;
      let density=0;
      for(let j=0;j<candidates.length;j++){
        const k=5*candidates[j],i=5*id;
        const dx=(positions[k]-positions[i])*meta.aspect,dy=positions[k+1]-positions[i+1],dz=(positions[k+2]-positions[i+2])*.8;
        const support=Math.max(0,1-(dx*dx+dy*dy+dz*dz)/(radius*radius));
        density+=masses[j]*support*support;
      }
      if(density>maximum){winner=id;maximum=density;}
    }
    if(!maximum)throw Error('Tile intake has no free pigment in its assigned plume');
    return winner;
  });
}

export function prepareInkMaterial(aspect,mobile=false,emit=()=>{},audit={},options={}){
  emit({preparing:.01});
  const headCells=options.headCells??(mobile?28:40);
  if(!Number.isInteger(headCells)||headCells<8||headCells>(mobile?28:40))throw Error('Invalid ink volume resolution');
  const headSampling=headKernelSampling(mobile,headCells);
  aspect=clamp(aspect,.3,3);const contacts=cloudContacts(aspect);
  const sites=materialSites(aspect),{nodes,data,targetMass,sourceMass,colorMass,sourceCounts,headCounts,headFractions,sheetCounts,sheetFractions,capGains,support}=makeNodes(aspect,mobile,sites),count=nodes.length;
  // The portrait bath keeps its long authored plumes while the receiving
  // artwork scales in three dimensions. Normalize pigment units by a^-2,
  // then assign the same dense material density: V=M/rho stays unchanged.
  // Allocation and geometry use the original volume weights, so this cannot
  // reshuffle lineage, move an anatomy target or alter a prepared trajectory.
  const denseDensity=1/Math.min(1,aspect)**2;
  for(const site of sites){site.materialVolume=site.materialMass;site.denseDensity=denseDensity;site.materialMass*=denseDensity;}
  for(let i=0;i<count;i++){const n=nodes[i];n.volumeMass=n.mass;n.mass*=denseDensity;data[i*16]=n.mass;}
  for(let i=0;i<targetMass.length;i++)targetMass[i]*=denseDensity;
  for(let i=0;i<sourceMass.length;i++)sourceMass[i]*=denseDensity;
  for(let i=0;i<colorMass.length;i++)colorMass[i]*=denseDensity;
  const times=Float32Array.from({length:MATERIAL.keys},(_,i)=>MATERIAL.end*i/(MATERIAL.keys-1));
  const plumeCount=PLUMES.length,headFrameOwners=new Int16Array(plumeCount).fill(-1);
  const plumeMass=new Float64Array(plumeCount),peakCoreMass=new Float64Array(plumeCount);
  const tileSourceMass=Float64Array.from(sourceMass,mass=>mass*TILE_RESERVE);
  for(const drop of PRECIPITATION){
    plumeMass[drop.plume]+=sourceMass[drop.id];
    peakCoreMass[drop.plume]+=sourceMass[drop.id]*headFractions[drop.id];
  }
  const plumeHeadFractions=Float32Array.from(peakCoreMass,(m,i)=>m/plumeMass[i]);
  const plumeTileMass=Float64Array.from(plumeMass,m=>m*TILE_RESERVE),tileMass=new Float64Array(64),tilePlume=new Uint8Array(64);
  for(let square=0;square<64;square++){
    const file=square%8,white=(file+(square>>3))%2===0;
    const plume=PLUMES.find(d=>d.file===file&&Boolean(d.white)===white);
    tilePlume[square]=plume.id;tileMass[square]=plumeTileMass[plume.id]/4;
  }
  const totalPigmentMass=colorMass.map(m=>m*(1+TILE_RESERVE));
  const meta={version:2,headFrameVersion:5,headFrameOwners,headFrameInterpolation:'convex-linear',count,keys:MATERIAL.keys,end:MATERIAL.end,aspect,mobile,headCells,headSampling,denseDensity,times,sites,nodeData:data,
    targetMass,sourceMass,colorMass,sourceCounts,headCounts,headFractions,sheetCounts,sheetFractions,capGains,plumeCount,plumeMass,peakCoreMass,plumeHeadFractions,
    plumeHits:Float32Array.from(PLUMES,d=>d.hit),plumeTileMass,tileSourceMass,tileMass,tilePlume,totalPigmentMass,
    support,boundsMin:MATERIAL.boundsMin,boundsMax:MATERIAL.boundsMax,tangentScale:MATERIAL.tangentScale};
  emit({meta});emit({preparing:.12});
  const guide=flowGuide(aspect,mobile),drift=new Float32Array(count*3),samples=[],drifts=[];
  const diagnostics={positionClips:0,tangentClips:0,maxQuantizationError:0,maxTangent:0,maxHermiteError:0,p99HermiteError:0,maxHeadFrameIterations:0,maxHeadFrameResidual:0,maxHeadFrameTail:0};
  const ledger=new Float32Array(MATERIAL.keys*32),massBook=new Float64Array(MATERIAL.keys*6),headFrames=new Float32Array(MATERIAL.keys*plumeCount*8);
  const tileBook=new Float64Array(MATERIAL.keys*8);
  const headsByDrop=PLUMES.map(()=>[]);nodes.forEach((n,i)=>{if(n.head)headsByDrop[PRECIPITATION[n.drop].plume].push(i);});
  const coreIds=nodes.flatMap((n,i)=>n.head?[i]:[]),coreIndex=new Int32Array(count).fill(-1),coreRecords=[];coreIds.forEach((id,i)=>coreIndex[id]=i);
  let previous=0;
  for(let key=0;key<MATERIAL.keys;key++){
    const P=times[key],dt=(P-previous)*18;guide.update(P);
    const values=new Float32Array(count*5),frames=sites.map(s=>intakeFrame(s,P));
    const collected=new Float64Array(32);
    for(const n of nodes)collected[n.owner]+=n.volumeMass*ease(n.capture,n.arrive,P)/sites[n.owner].materialVolume;
    for(let owner=0;owner<32;owner++)ledger[key*32+owner]=clamp(collected[owner]);
    for(let i=0;i<count;i++){
      const n=nodes[i],site=frames[n.owner],k=i*3,d=[drift[k],drift[k+1],drift[k+2]];
      if(P>n.hit&&P<n.capture){
        const p=pointAt(n,site,P,aspect,d,collected[n.owner],contacts),flow=guide.sample(p);
        for(let c=0;c<3;c++)drift[k+c]=clamp((drift[k+c]+flow[c]*dt)*Math.exp(-dt*.24),-.075,.075);
      }
      const v=pointAt(n,site,P,aspect,[drift[k],drift[k+1],drift[k+2]],collected[n.owner],contacts);if(v.some(x=>!Number.isFinite(x)))throw Error(`Non-finite ink trajectory at key ${key}, parcel ${i}`);values.set(v,5*i);
      const captured=ease(n.capture,n.arrive,P),landed=P>=n.hit?1:0;
      const kBook=key*6+n.white*3;massBook[kBook]+=n.mass*(1-landed);massBook[kBook+1]+=n.mass*landed*(1-captured);massBook[kBook+2]+=n.mass*captured;
    }
    // Tile pigment has its own finite inventory. It rides each matching
    // source until withdrawal, crosses the intake and occupies its wafer.
    // Keep the old three-column piece ledger plus an explicit four-column
    // tile ledger (air, plume, intake, deposited) for each pigment.
    for(const drop of PRECIPITATION)tileBook[key*8+drop.white*4+(P>=drop.hit?1:0)]+=tileSourceMass[drop.id];
    for(let square=0;square<64;square++){
      const plume=PLUMES[tilePlume[square]],{withdrawn,deposited}=tileTransfer(P,square),k=key*8+4*plume.white,m=tileMass[square];
      tileBook[k+1]-=m*withdrawn;tileBook[k+2]+=m*(withdrawn-deposited);tileBook[k+3]+=m*deposited;
    }
    samples.push(values);drifts.push(drift.slice());previous=P;
    if(key%4===3||key===MATERIAL.keys-1)emit({preparing:.12+.68*(key+1)/MATERIAL.keys});
  }
  meta.tileDonors=tileDonors(meta,nodes,samples);
  // Encode one key at a time for transferable upload. Tangents are derivatives
  // per canonical progress unit, shared by both sides of every Hermite join.
  // The projected guide itself is reconstructed with shared C1 derivatives.
  // Interpolating it linearly for one phase and smoothly for another would
  // introduce an artificial velocity corner at every cache key.
  function driftAt(right,fraction,id){
    const left=right-1,a=Math.max(0,left-1),b=Math.min(MATERIAL.keys-1,right+1),dt=times[right]-times[left],f=fraction,f2=f*f,f3=f2*f;
    return [0,1,2].map(c=>{const k=3*id+c,v0=(drifts[right][k]-drifts[a][k])/(times[right]-times[a]),v1=(drifts[b][k]-drifts[left][k])/(times[b]-times[left]);
      return (2*f3-3*f2+1)*drifts[left][k]+(f3-2*f2+f)*dt*v0+(-2*f3+3*f2)*drifts[right][k]+(f3-f2)*dt*v1;});
  }
  const packed=[],histogram=new Uint32Array(8192),errorSpan=.01;let probeCount=0;
  const probes=new Set();for(let i=0;i<count;i+=audit.allParcels?1:16)probes.add(i);
  for(let drop=0;drop<PRECIPITATION.length;drop++){const group=nodes.map((n,i)=>n.drop===drop?i:-1).filter(i=>i>=0);probes.add(group[0]);probes.add(group[Math.floor(group.length/2)]);probes.add(group.at(-1));}
  for(let key=0;key<MATERIAL.keys;key++){
    const records=new Uint16Array(count*MATERIAL.stride),signed=new Int16Array(records.buffer),a=Math.max(0,key-1),b=Math.min(MATERIAL.keys-1,key+1);
    const eps=.00002,minus=Math.max(0,times[key]-eps),plus=Math.min(meta.end,times[key]+eps),beforeMass=new Float64Array(32),afterMass=new Float64Array(32);
    const before=sites.map(s=>intakeFrame(s,minus)),after=sites.map(s=>intakeFrame(s,plus));
    for(const n of nodes){beforeMass[n.owner]+=n.volumeMass*ease(n.capture,n.arrive,minus)/sites[n.owner].materialVolume;afterMass[n.owner]+=n.volumeMass*ease(n.capture,n.arrive,plus)/sites[n.owner].materialVolume;}
    for(let i=0;i<count;i++){
      const n=nodes[i],beforeDrift=key?driftAt(key,1-(times[key]-minus)/(times[key]-times[key-1]),i):Array.from(drifts[0].slice(3*i,3*i+3));
      const afterDrift=key<MATERIAL.keys-1?driftAt(key+1,(plus-times[key])/(times[key+1]-times[key]),i):Array.from(drifts[key].slice(3*i,3*i+3));
      const earlier=pointAt(n,before[n.owner],minus,aspect,beforeDrift,beforeMass[n.owner],contacts),later=pointAt(n,after[n.owner],plus,aspect,afterDrift,afterMass[n.owner],contacts);
      for(let c=0;c<3;c++){
        const unit=(samples[key][5*i+c]-meta.boundsMin[c])/(meta.boundsMax[c]-meta.boundsMin[c]);
        if(unit<0||unit>1)diagnostics.positionClips++;
        records[8*i+c]=Math.round(clamp(unit)*65535);
        const decoded=meta.boundsMin[c]+records[8*i+c]/65535*(meta.boundsMax[c]-meta.boundsMin[c]);
        diagnostics.maxQuantizationError=Math.max(diagnostics.maxQuantizationError,Math.abs(decoded-samples[key][5*i+c]));
        const tangent=(later[c]-earlier[c])/(plus-minus);
        if(Math.abs(tangent)>meta.tangentScale)diagnostics.tangentClips++;
        diagnostics.maxTangent=Math.max(diagnostics.maxTangent,Math.abs(tangent));
        signed[8*i+3+c]=Math.round(clamp(tangent/meta.tangentScale,-1,1)*32767);
      }
      records[8*i+6]=Math.round(clamp(samples[key][5*i+3])*65535);records[8*i+7]=Math.round(clamp(samples[key][5*i+4])*65535);
    }
    const coreRecord=new Uint16Array(coreIds.length*MATERIAL.stride);coreIds.forEach((id,i)=>coreRecord.set(records.subarray(id*MATERIAL.stride,(id+1)*MATERIAL.stride),i*MATERIAL.stride));coreRecords.push(coreRecord);
    packed.push(records);
    if(key%4===3||key===MATERIAL.keys-1)emit({preparing:.80+.14*(key+1)/MATERIAL.keys});
    if(key){
      for(const fraction of audit.dense?[.125,.25,.375,.5,.625,.75,.875]:[.25,.5,.75]){
        const t=mix(times[key-1],times[key],fraction),collected=new Float64Array(32),frames=sites.map(s=>intakeFrame(s,t));
        for(const n of nodes)collected[n.owner]+=n.volumeMass*ease(n.capture,n.arrive,t)/sites[n.owner].materialVolume;
        for(const i of probes){
          const n=nodes[i],d=driftAt(key,fraction,i);
          const exact=pointAt(n,frames[n.owner],t,aspect,d,collected[n.owner],contacts);
          const fit=sampleInkMaterial({meta,records:packed},t,i);
          const a=projectTank(...exact.slice(0,3),CAMERA.below,aspect),b=projectTank(...fit.slice(0,3),CAMERA.below,aspect);
          const error=Math.hypot((a[0]-b[0])*aspect,a[1]-b[1]);histogram[Math.min(histogram.length-1,Math.floor(error/errorSpan*histogram.length))]++;probeCount++;
          if(error>diagnostics.maxHermiteError){diagnostics.maxHermiteError=error;diagnostics.worstHermite={key,id:i,t,exact:exact.slice(0,3),fit:fit.slice(0,3),drop:n.drop};}
        }
      }
      emit({key:key-1,records:packed[key-1]});
    }
  }
  emit({key:MATERIAL.keys-1,records:packed.at(-1)});
  prepareHeadEnvelopes(meta,nodes,headsByDrop,coreIndex,coreRecords,headFrames,diagnostics,emit);
  diagnostics.coreKeyBytes=coreRecords.reduce((sum,a)=>sum+a.byteLength,0)+coreIndex.byteLength;
  let accumulated=0;for(let bin=0;bin<histogram.length;bin++){accumulated+=histogram[bin];if(accumulated>=probeCount*.99){diagnostics.p99HermiteError=(bin+1)/histogram.length*errorSpan;break;}}
  diagnostics.hermiteProbeCount=probeCount;diagnostics.guideInterpolation='C1 Hermite, shared by the trajectory and independent probes';
  diagnostics.allParcelsProbed=!!audit.allParcels;diagnostics.probesPerInterval=audit.dense?7:3;
  diagnostics.hermiteErrorUnits='viewport-height';
  diagnostics.guideDivergenceBefore=Math.sqrt(guide.diagnostics.before/(guide.diagnostics.steps*guide.cells.reduce((a,b)=>a*b,1)));
  diagnostics.guideDivergenceAfter=Math.sqrt(guide.diagnostics.after/(guide.diagnostics.steps*guide.cells.reduce((a,b)=>a*b,1)));
  // Compare quarter/mid/three-quarter reconstruction to the actual material rule with the shared C1
  // drift guide. Probe stratified parcels from every source and every join.
  // This diagnostic is produced before transfer, so worker and tests agree.
  diagnostics.cpuPeakBytes=count*5*4*MATERIAL.keys+count*3*4*MATERIAL.keys+count*16*MATERIAL.keys+data.byteLength+ledger.byteLength+massBook.byteLength+tileBook.byteLength+drift.byteLength+guide.cells.reduce((a,b)=>a*b,1)*6*4+count*768+nodes.reduce((sum,n)=>sum+n.stream.byteLength,0)+histogram.byteLength+MATERIAL_ANATOMY_BYTES+headFrames.byteLength+diagnostics.coreKeyBytes+diagnostics.headEnvelopeBytes+headFrameOwners.byteLength+capGains.byteLength+sourceCounts.byteLength+headCounts.byteLength+headFractions.byteLength+sheetCounts.byteLength+sheetFractions.byteLength+support.candidateBytes+Array.from({length:6},(_,type)=>shapeTable(type).bytes).reduce((a,b)=>a+b,0);
  diagnostics.cpuMemoryAccounting='Conservative typed-array total plus 768 bytes per parcel for worker objects and a fixed 32 KiB error histogram';
  meta.ledger=ledger;meta.massBook=massBook;meta.tileBook=tileBook;meta.guideCells=guide.cells;meta.diagnostics=diagnostics;
  emit({done:true,ledger,massBook,tileBook,tileDonors:meta.tileDonors,headFrames,guideCells:guide.cells,diagnostics});
  return {meta,records:packed,ledger,massBook,tileBook,headFrames,diagnostics};
}
