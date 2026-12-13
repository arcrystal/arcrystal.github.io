import { startSlots } from './staunton.js';

// The near black knight leads. Its white counterpart answers from the
// opposite side of the tank. The rest of each file follows their motion.
// Files are indexed from a to h. Times are in the reversible ink clock.
const WAVE = [1,0,2,3,3,2,0,1];
const FIRST = [.690,.740,.761,.778];

function assembly(){
  const pieces=[],tiles=[];
  for(const [slot,{rank,file,black}] of startSlots().entries()){
    const row=8-rank, pawn=row===1||row===6, wave=WAVE[file];
    const near=black===(file<4);
    const echo=(near?0:.007)+(black?0:.004);
    const royal=wave===3&&!pawn;
    const delay=royal?(file===4?.012:.006)+(black?0:.004):
      (wave===3?.6*echo:echo)+(pawn?(wave===3?.003:.012):0);
    const start=FIRST[wave]+delay;
    // A collected crest can keep turning before it banks inward. Give
    // the distant files a longer dive, so they never overtake the centre.
    const depart=[.875,.917,.933,.946][wave]+delay;
    const land=[1.045,1.055,1.066,1.078][wave]+delay;
    const square=row*8+file;
    // Each rank has a companion in the interior of the same file. The
    // alternating dyes belong to the squares themselves, never the men.
    const inside=(black?(pawn?2:3):(pawn?5:4))*8+file;
    pieces[slot]={start,depart,land,wave,square,inside};
    for(const cell of [square,inside]){
      const footing=cell===square;
      const release=start+(footing?-.007:.008);
      const contact=land-(footing?.011:.015);
      const dock=land-(footing?.003:.007);
      const settling=dock-contact;
      tiles[cell]={
        slot,footing,wave,release,depart:depart-(footing?0:.014),
        contact,outline:contact+.41*settling,absorb:contact+.65*settling,dock,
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

// The lens closes on the first descending column, then opens onto the two
// ranks. Resolve the whole optical stack through one view, including the
// display-resolution fold detail. Finish before the first board contact.
export function inkLens(P){
  const rise=(a,b)=>{const t=Math.max(0,Math.min(1,(P-a)/(b-a)));return t*t*(3-2*t);};
  const focus=rise(.594,.736)*(1-rise(.736,.963));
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
  const t=assemblyTravel((P-.927)/.113);
  const k=assemblyTravel((P-.78)/.08)*(1-t);
  return [box[0]+k*((w-box[2])*.5-box[0]),box[1]+k*((h-box[3])*.5-box[1]),box[2],box[3]];
}

// Release the ranks into perspective as one fan. Each crest begins its
// own turn in depth first. Translating it across the other files that
// early would hide the knights behind the bishops on wide screens.
export function rankTravel(P,depart,contact){
  const start=Math.max(depart,.945),end=Math.min(contact,1.034);
  return assemblyTravel((P-start)/(end-start));
}
