import { startSlots, TYPES, TALL } from './staunton.js';
import { DROPS, seeded } from './ink-tank.js';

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
// Intake, final deposit, departure and touchdown in thousandths of P.
const PIECE_TIMES=[
  [747,913,929,1040], [690,852,860,951], [711,893,902,1019], [812,974,995,1082],
  [766,927,935,1023], [741,905,914,1002], [794,968,980,1071], [720,882,891,983],
  [834,995,1004,1092], [732,899,922,1034], [776,961,973,1076], [805,976,984,1096],
  [700,865,878,969], [786,950,965,1052], [754,926,943,1045], [756,919,956,1062],
  [724,885,894,1009], [827,992,1011,1102], [802,966,969,1066], [736,910,917,1027],
  [849,1012,1020,1111], [816,981,989,1086], [716,877,885,976], [773,936,946,1038],
  [762,932,939,1056], [780,943,953,1059], [818,982,1000,1090], [793,969,978,1080],
  [858,1021,1030,1119], [727,890,906,994], [841,1006,1014,1106], [789,951,960,1068],
];

export const TILE_FLOW_SPAN=.109;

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
    const [start,full,depart,land]=PIECE_TIMES[slot].map(t=>t/1000);
    const square=row*8+file;
    const inside=(black?(pawn?2:3):(pawn?5:4))*8+file;
    pieces[slot]={start,full,depart,land,square,inside};
    for(const cell of [square,inside]){
      const footing=cell===square;
      const dock=footing?land-.005-.007*random():.897+.0061*(order[cell-16]+.8*random());
      const settling=footing?.022+.009*random():.024+.017*random();
      const contact=dock-settling;
      const launch=footing?depart-.007-.028*random():contact-.061-.041*random();
      // Withdraw the right dye before the last parcel in this file enters
      // a body. Its charge needs time in the current before leaving the fold.
      const source=(file+(cell>>3))%2===0?16:0;
      const lastFeed=Math.max(PIECE_TIMES[source+file][1],PIECE_TIMES[source+8+file][1])/1000;
      const release=Math.min(launch-.134,lastFeed-TILE_FLOW_SPAN-.026)-.034*random();
      tiles[cell]={
        slot,footing,release,depart:launch,contact,dock,
        outline:contact+(.55+.10*random())*settling,absorb:dock-.28*settling,
      };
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

// The lens closes on the first descending column, then opens onto the new
// sculptures. Resolve the whole optical stack through one view, including the
// display-resolution fold detail. Finish before the first square sets.
export function inkLens(P){
  const rise=(a,b)=>{const t=Math.max(0,Math.min(1,(P-a)/(b-a)));return t*t*(3-2*t);};
  const focus=rise(.594,.736)*(1-rise(.736,.879));
  return [.5,.5,1+.100*focus];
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
  const t=assemblyTravel((P-.895)/.145);
  const k=assemblyTravel((P-.78)/.08)*(1-t);
  return [box[0]+k*((w-box[2])*.5-box[0]),box[1]+k*((h-box[3])*.5-box[1]),box[2],box[3]];
}
