import { startSlots } from './staunton.js';

// The near black knight leads. Its white counterpart answers from the
// opposite side of the tank. The rest of each file follows their motion.
// Files are indexed from a to h. Times are in the reversible ink clock.
const WAVE = [1,0,2,3,3,2,0,1];
const FIRST = [.690,.749,.790,.819];

function assembly(){
  const pieces=[],tiles=[];
  for(const [slot,{rank,file,black}] of startSlots().entries()){
    const row=8-rank, pawn=row===1||row===6, wave=WAVE[file];
    const near=black===(file<4);
    const echo=(near?0:.018)+(black?0:.006);
    const royal=wave===3&&!pawn;
    const delay=royal?(file===4?.026:.012)+(black?0:.006):
      (wave===3?echo*.48:echo)+(pawn?(wave===0?.022:.010):0);
    const start=FIRST[wave]+delay;
    const depart=start+(wave===0?.178:.172);
    const land=depart+[.097,.097,.093,.094][wave];
    const square=row*8+file;
    // Each rank has a companion in the interior of the same file. The
    // alternating dyes belong to the squares themselves, never the men.
    const inside=(black?(pawn?2:3):(pawn?5:4))*8+file;
    pieces[slot]={start,depart,land,wave,square,inside};
    for(const cell of [square,inside]){
      const footing=cell===square;
      const release=start+(footing?-.007:.008);
      const contact=land-(footing?.011:.026);
      const dock=land-(footing?.003:.010);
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
  const ramp=.18;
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
  const focus=rise(.594,.736)*(1-rise(.736,.911));
  return [.399,.418,1+.216*focus];
}

export function inkScreenPoint(P,width,height,x,y){
  const [u,v,k]=inkLens(P);
  return [u*width+(x-u*width)*k,v*height+(y-v*height)*k];
}
