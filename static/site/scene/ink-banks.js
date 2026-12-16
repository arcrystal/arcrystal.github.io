import { eyeSpace } from './ink-swim.js';
import { smooth } from './ink-tank.js';

// The outer portions of the sixteen split jets. Positions and radii in
// the same world as the swimming eye, followed by the source slot. The
// ink holds to these eddies after the heavier centre has pulled away.
const banks=[
 [-.57,.02,.66,.24,1],[-.39,-.30,.79,.28,16],[-.21,.35,.90,.23,0],
 [.53,.10,1.41,.42,16],[-.77,.27,1.68,.57,0],[-.13,-.53,1.86,.59,22],
 [.77,.82,2.04,.53,24],[-.34,.92,2.53,.75,2],[.75,-.32,2.93,.76,26],
 [-.29,-.22,3.08,.74,3],[-.96,.72,3.53,.97,19],[.25,1.66,3.30,.60,29],
 [.40,.20,3.72,.53,26],[1.79,.83,4.06,1.03,4],[1.38,2.08,4.50,.98,7],
 [-.07,1.98,4.65,.78,19],[-.82,.69,4.91,.87,8],[.69,.15,5.12,.81,4],
 [1.22,1.08,5.71,.86,14],[-1.15,1.33,5.95,1.05,18],[.09,1.74,5.97,.86,27],
 [-1.08,.26,6.32,.90,9],[.98,.60,6.65,.88,5],[.16,-1.29,7.21,.69,11],
 [-.83,-.53,7.65,1.02,23],[1.46,.26,7.44,.92,12],[.94,-1.98,8.12,.92,13],
 [2.22,-1.56,8.67,.84,31],[.91,-.01,8.35,.78,25],[.71,-.92,9.74,1.38,23],
 [2.41,.75,9.06,.95,13],[3.57,-1.14,9.69,1.00,20],[4.91,-1.48,8.37,1.33,15],
 [5.22,1.17,9.34,1.44,28],[3.08,1.60,10.9,1.67,30],[-.83,1.49,10.7,2.02,11],
 [1.05,-1.43,12.32,2.24,27],[4.10,-.10,12.19,1.77,6],[6.20,.34,10.76,1.59,14],
 [-2.42,2.63,7.26,1.87,25],[-2.48,-.45,8.84,1.48,6],[2.27,2.97,8.99,1.91,7],
 [1.32,-2.46,4.88,1.98,19],[-2.17,-1.86,2.59,1.51,4],[.46,3.42,1.65,1.90,16],
 [3.32,2.54,5.96,1.94,0],[4.39,-2.01,5.90,1.23,22],
 // The two sides of the channel trade places at the crest. Carry
 // porcelain up between the darker pawns and carbon under the white
 // knight. These small pockets sit inside the main stream's turns.
 [-.14,.051,.97,.234,16],[.45,1.05,3.62,.41,19],[.42,1.40,5.38,.48,27],
 [.26,1.13,6.06,.44,27],[-.33,.34,6.92,.55,23],[.07,-.13,7.36,.38,23],
 [.49,-1.10,8.07,.46,23],[1.94,-1.75,8.91,.67,13],[2.17,-.82,9.67,.55,13],
 [3.04,.24,10.18,.66,11],[3.56,-.15,9.23,.57,15],
 [-.41,-.06,1.07,.26,16],[.59,.35,1.71,.39,22],
];

// One smaller curl on every third bank, plus one intake per piece.
export const BANK_COUNT=banks.length+Math.floor((banks.length+1)/3)+32;

export function createBanks(){
  const volumes=new Float32Array(4*BANK_COUNT),dyes=new Float32Array(4*BANK_COUNT);
  function collect(poses,sites,folds,P,turn,swim){
    const open=smooth(.739,.816,P);
    const drift=1-smooth(.864,1.022,P);
    const plumes=[],slots=[];
    // In a narrow crop the outer porcelain banks pass out of shot
    // during the dive. Let their fine inner curls reach into the gap.
    const dive=(1-smooth(.55,1.3,swim[14]))*smooth(.815,.836,P)*(1-smooth(.873,.888,P));
    function insert(center,radius,site,seed,strength,attached){
      if(strength<.004||radius<.005)return;
      const [x,y,z]=eyeSpace(swim,center);
      if(z+radius<.055||Math.abs(y)>radius+.5*(z+radius))return;
      plumes.push({x,y,z,radius,seed,white:Number(!site.piece.black),strength,attached});
    }
    for(const [i,p] of poses.entries()){
      const site=sites[i];slots[site.slot]=site;
      if(!p.field)continue;
      const {unit,center}=p.field,seed=site.seed;
      const loose=1-folds[4*i],a=turn+seed;
      // The returning bank coils progressively closer to the occupied
      // section. A last open fold still crosses the nearly set surface.
      const radius=unit*p.tall*(.68+loose*.72);
      const weight=(.17+1.78*loose)*open*(1-p.flight)*drift;
      insert([center[0]+radius*.39*Math.sin(a),center[1]+radius*.50*Math.cos(a),center[2]+.13*radius],
        radius,site,seed,weight,1);
    }
    for(const [i,[x,y,z,r,slot]] of banks.entries()){
      const site=slots[slot],seed=site.seed+i*2.39996;
      const phase=seed+turn;
      const reach=r*(.83+.13*Math.sin(2.7*seed))*(site.piece.black?1:1+.26*dive);
      const age=smooth(.752,.805+.0019*z,P)*(1-smooth(.860+.001*z,.993,P));
      const strength=age*(1.61+.51*Math.sin(2.61*seed))*(.48+.52*smooth(.809,.837,P))
        *(1-.56*smooth(.872,.896,P))*(site.piece.black?1-.43*dive:1+.64*dive);
      const at=[x+.13*r*Math.cos(phase),y+.14*r*Math.sin(phase),z+.11*r*Math.cos(phase+.8)];
      insert(at,reach,site,seed,strength,0);
      // Lesser vortices rise off the rolled margin on the side facing
      // the open channel. Their centre and lip share the parent motion.
      if(i%3===1)insert([at[0]+.49*r*Math.cos(phase),at[1]+.48*r,at[2]-.29*r],
        .57*reach,site,seed+1.69,strength*.84,0);
    }
    plumes.sort((a,b)=>b.z-a.z);
    plumes.forEach(({x,y,z,radius,seed,white,strength,attached},i)=>{
      volumes.set([x,y,z,radius],4*i);dyes.set([seed,white,strength,attached],4*i);
    });
    return plumes.length;
  }
  return {collect,volumes,dyes};
}
