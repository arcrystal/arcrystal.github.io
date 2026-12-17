import { integratedRamp, inkRaw, inkTravelBetween } from '../lerp.js';
import { startSlots, TYPES, TALL } from './staunton.js';
import { CAMERA, DROPS, seeded } from './ink-tank.js';

// Model-space landmarks, expressed as fractions of height. The order controls
// which part catches a sheet first. The knight's muzzle and mane precede its foot.
const landmarks={
  N:[[.29,.56,.035],[-.07,.84,-.025],[-.12,.22,.055]], P:[[.07,.63,.04],[-.04,.86,0],[-.09,.15,-.04]],
  B:[[.075,.76,.03],[-.06,.85,-.025],[.04,.18,.08]], R:[[.13,.87,.06],[-.14,.89,-.06],[.05,.23,0]],
  Q:[[.105,.83,.06],[-.09,.81,-.06],[.05,.23,0]], K:[[0,.91,0],[.09,.69,-.025],[-.07,.14,.04]]
};
export function nucleiOf(type){
  const h=TALL[TYPES[type]];
  return landmarks[TYPES[type]].map(([x,y,z])=>[x*h,(y-.5)*h,z*h]);
}

// Keep the same pigment-to-piece assignment in both plans. The individual
// trajectories and clocks stay with these owners as the camera moves.
export function inkOwners(){
  const slots=startSlots();
  const available=[1,20,29,12,4,2,19,24,30,8,7,16,27,11,6,28,23,13,26,21,0,9,3,17,31,22,15,5,18,10,25,14];
  return DROPS.map(drop=>{
    const pick=available.findIndex(k=>Number(!slots[k].black)===drop.white);
    const slot=available.splice(pick,1)[0],piece=slots[slot];
    return {slot,piece,nuclei:nucleiOf(piece.type).flat()};
  });
}

// One falling current can release a piece while the next is still building
// its stem. Keep the leads distinct and let faster, smaller forms pass a
// slow crest. Each row follows a..h, in the order used by startSlots.
// Intake, final deposit, release of the last fold, launch, touchdown
// in thousandths of P. Launch moves the eddy itself. The receiver
// keeps gathering ink in that moving frame until its last fold lets go.
const PIECE_TIMES=[
  [696,876,929,856,1006], [690,881,886,849,936], [701,866,902,854,983], [764,934,995,859,1052],
  [747,913,935,861,987], [741,905,914,867,964], [794,968,980,866,1040], [720,882,893,862,944],
  [709,995,1004,853,1062], [732,899,922,864,999], [776,961,973,858,1045], [799,972,984,864,1067],
  [708,873,895,865,947], [786,950,965,870,1019], [754,926,943,862,1011], [756,919,956,870,1030],
  [705,872,894,852,972], [827,992,1011,857,1073], [761,966,969,861,1034], [730,896,917,862,992],
  [788,1012,1020,868,1083], [743,981,989,866,1056], [716,877,899,854,951], [773,936,946,868,1004],
  [762,932,939,853,1023], [780,943,953,872,1026], [766,982,1000,858,1060], [742,924,978,864,1049],
  [858,1021,1030,867,1092], [727,890,906,855,956], [726,1006,1014,850,1078], [789,957,960,867,1036],
];

export const TILE_FLOW_SPAN=.109;

// The first sheets turn in the open water beside the b8 knight. The
// deeper pair sits behind its shoulder, leaving the face unobstructed.
// Values are peel times in thousandths of P, keyed by the final cell.
const firstSheets=new Map([
  [2,707],[40,711],[50,714],[10,717],[34,721],[3,725],
  [35,729],[9,733],[26,736],[0,741],[48,745],[42,750],
  [24,754],[19,758],[16,762],[37,766],[45,770],[18,773],
  // The first foreground sheets peel below b8 and beside the d1 crown.
  [1,798],[22,813],
]);

function assembly(){
  const pieces=[],tiles=[],random=seeded(7831);
  // Shuffle the *unoccupied* cells separately. Stratify their arrivals
  // to leave individual islands of wet paint and long-lived holes between
  // them. A fixed seed lets a reversed scroll recover exactly the same eddies.
  const order=Array.from({length:32},(_,i)=>i);
  for(let i=order.length-1;i>0;i--){
    const k=Math.floor(random()*(i+1));
    [order[i],order[k]]=[order[k],order[i]];
  }
  for(const [slot,{rank,file,black}] of startSlots().entries()){
    const row=8-rank,pawn=row===1||row===6;
    const [start,full,depart,launch,land]=PIECE_TIMES[slot].map(t=>t/1000);
    const square=row*8+file;
    const inside=(black?(pawn?2:3):(pawn?5:4))*8+file;
    pieces[slot]={start,full,depart,launch,land,square,inside};
    for(const cell of [square,inside]){
      const footing=cell===square;
      const dock=footing?land-.005-.007*random():.907+.0052*(order[cell-16]+.8*random());
      const settling=footing?.022+.009*random():.024+.017*random();
      const contact=Math.max(.890+.36*(dock-.909),dock-settling);
      // A foot travels with its supporting sheet. The unoccupied
      // square peels away on either side of the same passing crest.
      const peel=launch-(footing?.001+.004*random():.010*random()-.004);
      // Withdraw the right dye before the last parcel in this file enters
      // a body. Its charge needs time in the current before leaving the fold.
      const source=(file+(cell>>3))%2===0?16:0;
      const lastFeed=Math.max(PIECE_TIMES[source+file][1],PIECE_TIMES[source+8+file][1])/1000;
      const open=firstSheets.has(cell)?firstSheets.get(cell)/1000:null;
      const release=Math.min(.687+.059*random(),peel-.134,lastFeed-TILE_FLOW_SPAN-.026,
        open===null?1:open-.068);
      const outline=contact+(.55+.10*random())*(dock-contact);
      tiles[cell]={slot,footing,release,open,depart:peel,contact,dock,
        outline,absorb:dock-.28*(dock-contact)};
    }
  }
  return {pieces,tiles};
}

export const INK_ASSEMBLY=assembly();

// Integrate a smooth acceleration at either end, leaving a broad cruise
// through the longer middle flights. The speed and acceleration both vanish
// at a dock, while a late square remains in visible motion near the board.
export function assemblyTravel(progress) {
  const t=Math.max(0,Math.min(1,progress));
  const ramp=.30;
  const distance=Math.min(t,1-t);
  const u=distance/ramp;
  const traveled=(distance<ramp?ramp*u*u*u*(1-.5*u):distance-.5*ramp)/(1-ramp);
  return t<.5?traveled:1-traveled;
}

// The camera spends more scroll distance in the turn than in the
// approach to the board. Measure a flight on the same continuous clock
// so its velocity carries through the end of the turn in either direction.
export function assemblyProgress(P,launch,contact){
  if(P<=launch)return 0;
  if(P>=contact)return 1;
  const start=inkRaw(launch);
  return assemblyTravel((inkRaw(P)-start)/(inkRaw(contact)-start));
}

// The eye starts behind the first plume and moves forward while the
// surface passes overhead. The knight marks the origin of the route
// through the deeper field.
export const KNIGHT_SHOT=Object.freeze({in:CAMERA.follow,entry:CAMERA.follow,near:.797,out:.811,wide:.889,settled:.935});
const portrait=[.058,.547,2.33];

function cubic(path,u){
  const at=Math.max(0,Math.min(1,u))*(path.length-3);
  const i=Math.min(path.length-4,Math.floor(at)),t=at-i,m=1-t;
  const a=m*m*m/6,b=(4+t*t*(3*t-6))/6,d=t*t*t/6,c=1-a-b-d;
  return path[i].map((x,k)=>x+b*(path[i+1][k]-x)+c*(path[i+2][k]-x)+d*(path[i+3][k]-x));
}
function ease(a,b,x){
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return t*t*t*(10+t*(-15+6*t));
}

// Forward, starboard, height, yaw, pitch, bank, focal length. The eye
// climbs and dives around the pieces while the gaze follows a shallower
// arc. Start turning back during the ascent to spread the long pan over
// the final third. Equal spacing at entry matches the incoming velocity with zero
// acceleration. Repeated end knots settle the final turn.
const stride=.046;
const origin=z=>[z,0,0,0,0,0,portrait[2]];
export const OVERLOOK=Object.freeze([8.88,5.44,.09,-1.84,0,0,1.055]);
const flight=[origin(-stride),origin(0),origin(stride),
  [ .134,-.041, .004,     0, .005, .004,2.315],
  [ .287,-.122, .009,  .008, .014, .024, 2.26],
  [ .548,-.169, .025,  .046, .038, .055,2.165],
  [ .853,-.172, .042,  .115, .082,  .08, 2.06],
  [ 1.18,-.126, .087,   .18, .136, .097,1.965],
  [ 1.52, -.08, .178,  .222, .191, .094,1.884],
  [ 1.85, -.05, .292,  .236, .244, .092, 1.82],
  [ 2.17, -.02, .375,  .223, .298, .103,1.765],
  [ 2.48, .055, .468,  .205, .338, .129,1.715],
  [ 2.78, .179, .616,  .179, .349, .156, 1.67],
  [ 3.08, .341, .824,  .135, .323, .159, 1.63],
  [ 3.39, .513,1.026,  .072, .269, .124, 1.59],
  [ 3.72, .635,1.152, -.009, .202, .062,1.552],
  [ 4.06, .677,1.189, -.101, .131,-.021,1.521],
  [ 4.41, .606,1.145, -.189, .051,-.109, 1.49],
  [ 4.76, .435,1.055, -.234,-.041,-.177,1.466],
  [ 5.11, .221, .952, -.216,-.133,-.207,1.445],
  [ 5.45, .026, .807, -.134,-.226,-.195,1.426],
  [ 5.78,-.084, .598, -.013,-.323,-.145,1.405],
  [  6.1,-.087, .315,  .126,-.419,-.069,1.388],
  [ 6.42, .015,-.026,  .263,-.494, .016, 1.37],
  [ 6.75, .196,-.387,  .397, -.52, .084, 1.35],
  [ 7.09, .411,-.716,  .507, -.47, .127, 1.33],
  [ 7.43,  .68,-.923,  .577,-.342, .135, 1.31],
  [ 7.77,1.013,-.956,  .599,-.182, .105, 1.29],
  [8.095,1.404, -.84,  .545,-.043, .046, 1.27],
  [ 8.37,1.849,-.656,  .409, .037,-.028,1.245],
  [ 8.58,2.331,-.461,    .2, .066,-.094, 1.22],
  [ 8.72,2.826, -.29, -.051, .064,-.142,1.195],
  [8.795, 3.32,-.155, -.325, .051,-.163,1.171],
  [ 8.84, 3.79,-.056, -.602, .039, -.16,1.148],
  [ 8.86,4.244,  .01, -.876, .031,-.138,1.127],
  [ 8.87,4.643,  .05,-1.145, .026,-.108,1.108],
  [8.878,4.977, .073,-1.391, .019,-.071,1.091],
  [ 8.88,5.228, .085,-1.604,  .01,-.033,1.077],
  [ 8.88,5.385, .089,-1.766, .004,-.009,1.069],
  OVERLOOK,OVERLOOK,OVERLOOK];

const startDistance=inkRaw(KNIGHT_SHOT.out),endDistance=inkRaw(KNIGHT_SHOT.wide);
export const swimTime=P=>(inkRaw(P)-startDistance)/(endDistance-startDistance);
const enter=swimTime(KNIGHT_SHOT.entry),cruise=swimTime(.318);
const approach=integratedRamp(0,enter,cruise);
export function swimTrack(P){
  const t=swimTime(P);
  if(P<=KNIGHT_SHOT.out){
    const push=stride*(flight.length-3)*(integratedRamp(t,enter,cruise)-approach);
    return [...entryLens(P),push,0,0,0,0,0];
  }
  const [push,truck,lift,yaw,pitch,roll,zoom]=cubic(flight,t);
  const center=ease(0,.18,t);
  const coast=(OVERLOOK[6]-1)*ease(inkRaw(.875),inkRaw(KNIGHT_SHOT.settled),inkRaw(P));
  return [portrait[0]+(.5-portrait[0])*center,portrait[1]+(.5-portrait[1])*center,
          zoom-coast,push,truck,lift,roll,yaw,pitch];
}

const followTravel=inkTravelBetween(KNIGHT_SHOT.in,KNIGHT_SHOT.near);
const aimTravel=inkTravelBetween(KNIGHT_SHOT.in,KNIGHT_SHOT.out);
function entryLens(P){
  if(P<=KNIGHT_SHOT.in)return [.5,.5,1];
  const travel=followTravel(P);
  // Leave the whole mouth of the channel in view through the crossing.
  // Bring the knight under the lens as the two flanking currents part.
  const aim=ease(.355,1,aimTravel(P));
  // Take up speed as the first drops strike. A long section of
  // constant optical speed connects the dive and the near pass.
  const u=Math.min(1,travel);
  const push=(integratedRamp(u,0,.26)-integratedRamp(u,.74,1))/.74;
  const zoom=Math.pow(portrait[2],push);
  return [.50+(portrait[0]-.50)*aim,.50+(portrait[1]-.50)*aim,zoom];
}
export function inkLens(P){
  if(P>=KNIGHT_SHOT.settled)return [.5,.5,1];
  return P<=KNIGHT_SHOT.out?entryLens(P):swimTrack(P).slice(0,3);
}

export function inkScreenPoint(P,width,height,x,y){
  const [u,v,k]=inkLens(P);
  return [u*width+(x-u*width)*k,v*height+(y-v*height)*k];
}

// Follow the set from the middle of the tank to the live board. A single
// translation carries the landed squares, their shadows and all subsequent
// arrivals. It never changes the projection or resizes the board texture.
export function inkAssemblyBox(P,w,h,box){
  if(!box||P<=.78||P>=1.04)return box;
  const t=assemblyProgress(P,.868,1.04);
  const k=assemblyTravel((P-.78)/.08)*(1-t);
  return [box[0]+k*((w-box[2])*.5-box[0]),box[1]+k*((h-box[3])*.5-box[1]),box[2],box[3]];
}
