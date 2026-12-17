// Shared by the display and the worker. Reading a baked history should
// never require importing the solver or constructing its anatomy tables.
import { INK_ASSEMBLY, assemblyProgress } from './ink-assembly.js';
import { fieldPose } from './ink-field.js';
import * as chess from './staunton.js';
import { TILE_SCHEDULES } from './ink-tiles-plan.js';
import { CAMERA, tankRayPoint, mix } from './ink-tank.js';

const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
export const materialEase=x=>{x=clamp(x);return x*x*x*(10+x*(-15+6*x));};
export const ease=(a,b,x)=>materialEase((x-a)/(b-a));

export function carrierToTank(u,v,opticalZ,aspect){
  const ray0=tankRayPoint([u,v],0,CAMERA.below,aspect),ray1=tankRayPoint([u,v],1,CAMERA.below,aspect);
  const z=(opticalZ-.22+.13*ray0[1])/(.60-.13*(ray1[1]-ray0[1]));
  return [mix(ray0[0],ray1[0],z),mix(ray0[1],ray1[1],z),z];
}

// The collection frame travels with a fold of the parent cloud. The two
// branches peel away in opposite arcs. They first slip across the tank,
// then continue to roll in depth and rise or sink until their own release.
// Evaluate the very same frame for the worker, its density cache, the
// connected plies and the projected piece, including on an idle breath.
export function intakeFrame(s,P){
  const wake=s.wake;
  if(!wake||P>=s.depart)return s;
  const {x,y,z,bank,hand}=wake;
  const slip=1-ease(wake.start,wake.end,P);
  const curl=4*slip*(1-slip);
  // Catch the peeling edge on a smaller, tilted orbit while the head
  // is still advancing. A contracting ellipse keeps the material moving
  // through the whole carving, including the last turn of the crown.
  const trailing=1-ease(s.formStart-.054,s.depart,P);
  const turn=4*trailing*(1-trailing);
  const phase=wake.phase-3.67*hand*trailing;
  const reach=turn*Math.cos(phase),lift=turn*Math.sin(phase);
  return {...s,
    x:s.x+x*slip+bank*curl+wake.width*reach,
    y:s.y+y*slip+wake.rise*curl+wake.height*lift,
    z:s.z+z*slip+hand*(.073*curl-.048*reach)+.032*lift,
    turn:s.turn+(s.slot===1? .48:1)*(hand*(1.06*trailing+.16*curl)-.24*reach),
  };
}

export function sampleInkMaterial(plan,P,id,out=[],writeOffset=0,positionOnly=false){
  const {meta,records}=plan,times=meta.times;
  let lo=0,hi=times.length-1;P=clamp(P,times[0],times.at(-1));
  while(lo<hi-1){const m=(lo+hi)>>1;if(times[m]<=P)lo=m;else hi=m;}
  const h=times[hi]-times[lo],t=(P-times[lo])/h,t2=t*t,t3=t2*t,offset=id*8;
  const a=records[lo],b=records[hi];
  for(let c=0;c<3;c++){
    const span=meta.boundsMax[c]-meta.boundsMin[c],x0=meta.boundsMin[c]+span*a[offset+c]/65535,x1=meta.boundsMin[c]+span*b[offset+c]/65535;
    const v0=(a[offset+3+c]<<16>>16)/32767*meta.tangentScale,v1=(b[offset+3+c]<<16>>16)/32767*meta.tangentScale;
    out[writeOffset+c]=(2*t3-3*t2+1)*x0+(t3-2*t2+t)*h*v0+(-2*t3+3*t2)*x1+(t3-t2)*h*v1;
  }
  if(!positionOnly){
    out[writeOffset+3]=mix(a[offset+6],b[offset+6],t)/65535;
    out[writeOffset+4]=mix(a[offset+7],b[offset+7],t)/65535;
  }
  return out;
}
export function materialGrowth(meta,P,id){
  const ledger=meta.ledger;if(!ledger)return 0;
  const x=clamp(P/meta.end)*(meta.keys-1),i=Math.min(meta.keys-2,Math.floor(x));
  return clamp(mix(ledger[i*32+id],ledger[(i+1)*32+id],x-i));
}
export function materialPoses(meta,P,W,H,box,camera=chess.frameCamera(box[2]/box[3]),bodyTimes){
  return meta.sites.map((site,id)=>{
    const s=intakeFrame(site,bodyTimes?.[id]??P);
    const piece=s.piece,tall=chess.TALL[chess.TYPES[piece.type]],[u,v,depth]=chess.project(camera,[piece.x,tall*.5,piece.z]);
    // Share the horizontal and depth trajectory with the footing, then
    // settle the last film of water vertically as the sheet spreads.
    const {square,launch}=INK_ASSEMBLY.pieces[s.slot], {contact}=TILE_SCHEDULES[square];
    const flight=assemblyProgress(P,launch,s.land);
    const glide=assemblyProgress(P,launch,contact);
    const focal=box[3]/(2*camera.tanY);
    const settle=glide*(1-ease(contact,s.land,P))*focal/depth*.052;
    const targetX=box[0]+(u+1)*box[2]*.5,targetY=H-box[1]-(1-v)*box[3]*.5;
    const turn=4*glide*(1-glide);
    const bank=turn*(1-1.55*glide)*clamp((targetX-s.x*W)/Math.min(W,H),-.65,.65);
    const twist=turn*.42*Math.cos(s.seed);
    const pose={x:mix(s.x*W,targetX,glide),y:mix(s.y*H,targetY+settle,glide),
      pixels:mix(s.size*Math.min(W,H)/tall,focal/depth,glide),tall,slot:s.slot,type:piece.type,black:piece.black,
      fill:0,set:ease(s.formEnd-.02,s.formEnd,P),spin:piece.spin+s.turn*(1-glide)+twist,
      roll:s.turn*.45*(1-glide)+bank*.31,
      growth:materialGrowth(meta,P,id),flight,nuclei:s.nuclei,z:mix(s.z,.095,glide),elev:mix(.28,camera.elev,glide),
      slopeX:mix((s.x-.5)*.19,u*camera.tanY*camera.aspect,glide),slopeY:mix((s.y-.5)*.12,v*camera.tanY,glide),distance:mix(5,depth,glide)};
    // Entrainment starts ahead of the first grain. Establish its
    // projection before any of the suspended folds become visible.
    if(P>.60)pose.field=fieldPose(pose,s,P,W,H,glide,[targetX/W,(targetY+settle)/H,focal/depth/H]);
    return pose;
  });
}
