import { inkLens } from './ink-assembly.js';
import { eyeSpace, swimCamera } from './ink-swim.js';
import { mix,smooth } from './ink-tank.js';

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
 [1.22,1.08,5.71,.86,14],[-1.15,1.33,5.95,1.05,18],[-.17,1.68,5.97,.85,27],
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
 [-.14,.051,.97,.234,16],[.71,.97,3.62,.37,19],[.21,1.27,5.38,.43,27],
 [.26,1.13,6.06,.44,27],[-.33,.34,6.92,.55,23],[.07,-.13,7.36,.38,23],
 [.49,-1.10,8.07,.46,23],[1.94,-1.75,8.91,.67,13],[2.17,-.82,9.67,.55,13],
 [3.04,.24,10.18,.66,11],[3.56,-.15,9.23,.57,15],
 [-.41,-.06,1.07,.26,16],[.59,.35,1.71,.39,22],
];

// Fine suspended plies along the two sides of the swim. Each has its
// own depth. The final three still hang behind the dive and the last
// turn, when the earlier eddies are passing out of the field of view.
const wisps=[
 [-.24,.09,.81,.178,22],[.23,-.22,1.34,.251,3],[-.72,-.13,2.22,.52,26],
 [.55,.13,2.74,.41,16],[.97,1.54,3.68,.41,0],[-.15,1.23,4.48,.42,19],
 [1.04,.75,5.38,.51,20],[-.47,.53,6.73,.45,19],[.37,-1.42,7.53,.43,23],
 [1.38,-.44,8.61,.57,13],[2.84,-.62,9.57,.68,22],
 [1.20,2.04,10.41,1.32,1],[3.76,-1.48,11.56,1.38,27],[-1.08,.32,7.53,1.75,19],
];
// Place the outside rolls once, at different distances along the route.
// Each row gives a reference view, a bearing on that film, depth, radius
// in film heights and the slot supplying its pigment. The next view sees
// the same roll from a different angle, including on the return swing.
const margins=[
  // Through the opening clouds, past the knight's mane.
  [.625,.22,.39,.58,.49,1],  [.649,.78,.45,.70,.51,16],
  [.694,.28,.69,3.48,.42,22], [.716,.85,.74,1.55,.43,9],
  [.773,.02,.40,1.04,.32,0],  [.788,.15,.87,2.85,.44,24],
  // Near and far sides of the rising passage.
  [.824,.94,.63,1.36,.42,3],  [.829,.05,.32,2.49,.50,19],
  [.837,.84,.18,3.56,.42,29], [.842,.12,.82,1.17,.31,4],
  // The next two currents slip past underneath the dive.
  [.849,.09,.36,2.13,.38,27], [.851,.95,.69,1.03,.31,5],
  [.857,.77,.12,2.34,.48,12], [.862,.14,.84,3.36,.50,23],
  // The camera rounds these eddies on its way back towards the board.
  [.868,.08,.27,1.36,.37,13], [.873,.87,.76,2.85,.45,31],
  [.881,.91,.24,1.87,.38,15], [.886,.05,.61,3.58,.43,28],
];
function locateMargins(aspect){
  return margins.map(([P,u,v,d,r,slot])=>{
    const m=swimCamera(P,aspect),[cx,cy,zoom]=inkLens(P);
    const x=(cx+(u-cx)/zoom-.5)*aspect,y=cy+(v-cy)/zoom-.5;
    const axis=i=>m[4*i+3]+d*(x*m[i]+y*m[4+i]+m[8+i]);
    const center=[axis(0),axis(1),axis(2)];
    const radius=r*d/zoom*Math.pow(Math.min(1,aspect),.72);
    return {center,radius,slot,P};
  });
}

// Sign carries the colour of the optical weight. Pack the resulting
// seed, weight and profile triples together, four banks per three vec4s.
export const BANK_COUNT=banks.length+Math.floor((banks.length+1)/3)+32+wisps.length+margins.length;
export const DYE_VECTORS=Math.ceil(3*BANK_COUNT/4);

export function createBanks(){
  const volumes=new Float32Array(4*BANK_COUNT),dyes=new Float32Array(4*DYE_VECTORS);
  let previousAspect,outer;
  function collect(poses,sites,folds,P,turn,swim){
    const aspect=swim[14];
    if(previousAspect!==aspect){previousAspect=aspect;outer=locateMargins(aspect);}
    const [cx,cy,zoom]=inkLens(P);
    // The near veil opens first. Far rolls are already suspended behind
    // it as the first deposits take on their own intake folds.
    const mist=smooth(.457,.682,P);
    const open=smooth(.696,.812,P);
    const drift=1-smooth(.864,1.022,P);
    const plumes=[],slots=[];
    // In a narrow crop the outer porcelain banks pass out of shot
    // during the dive. Let their fine inner curls reach into the gap.
    const dive=(1-smooth(.55,1.3,swim[14]))*smooth(.815,.836,P)*(1-smooth(.873,.888,P));
    // As the eye enters the current, the outer curls peel off to the
    // sides. Preserve their small eddies without filling the entire lens.
    const passage=smooth(.794,.824,P)*(1-smooth(.874,.905,P));
    // Positive profile belongs to an intake, zero to free pigment.
    // Negative profiles carry a thinner curl off the edge of a bank.
    // Below -1 the curl belongs to the outer current.
    function insert(center,radius,site,seed,strength,profile){
      if(strength<.004||radius<.005)return;
      const [x,y,z]=eyeSpace(swim,center);
      if(z+radius<.055||Math.abs(y)>radius+.5*(z+radius)||Math.abs(x)>radius+.5*aspect*(z+radius))return;
      if(profile< -1){
        if(z<=radius*.95)return;
        // A broad bank passing close to the lens sheds its core before
        // it can eclipse the next sculpture. Preserve the finer margin.
        const u=x*zoom/(aspect*z)+(.5-cx)*(zoom-1),v=y*zoom/z+(.5-cy)*(zoom-1);
        const distance=Math.hypot(u*aspect,v)*z/(radius*zoom);
        const axis=.14+.86*smooth(.13,.42,Math.hypot(u,.72*v));
        strength*=axis*smooth(.95,2.64,z/radius)*(.33+.67*smooth(.28,1.09,distance));
      }
      const room=smooth(.15,1.75,z/radius);
      strength*=1-passage*(1-room)*(profile>0?.78:profile<0?.85:.93);
      if(strength<.004)return;
      plumes.push({x,y,z,radius,seed,white:Number(!site.piece.black),strength,profile});
    }
    for(const [i,p] of poses.entries()){
      const site=sites[i];slots[site.slot]=site;
      if(!p.field)continue;
      const {unit,center}=p.field,seed=site.seed;
      const loose=1-folds[4*i],a=turn+seed;
      // The returning bank coils progressively closer to the occupied
      // section. A last open fold still crosses the nearly set surface.
      const radius=unit*p.tall*(.68+loose*.72)*(1-.29*passage);
      const weight=(.17+1.78*loose)*open*(1-p.flight)*drift*(1-.50*passage);
      insert([center[0]+radius*.39*Math.sin(a),center[1]+radius*.50*Math.cos(a),center[2]+.13*radius],
        radius,site,seed,weight,1);
    }
    for(const [i,[x,y,z,r,slot]] of banks.entries()){
      const site=slots[slot],seed=site.seed+i*2.39996;
      const phase=seed+turn;
      const reach=r*(.87+.13*Math.sin(2.7*seed))*(1-.21*passage)*(site.piece.black?1:1+.12*dive);
      const age=mix(.45*mist,1,smooth(.744,.801+.0019*z,P))*(1-smooth(.869+.001*z,.99,P));
      // The queen’s loose pigment passes below her shoulders. Let its
      // suspended edge stay translucent where the crown catches light.
      const transmission=slot===27?1-.33*passage:1;
      const strength=age*transmission*(1.67+.46*Math.sin(2.61*seed))*(.57+.43*smooth(.808,.833,P))
        *(1-.49*smooth(.874,.899,P))*(site.piece.black?1-.20*dive:1+.21*dive)*(1-.34*passage);
      const at=[x+.13*r*Math.cos(phase),y+.14*r*Math.sin(phase),z+.11*r*Math.cos(phase+.8)];
      insert(at,reach,site,seed,strength,0);
      // Lesser vortices rise off the rolled margin on the side facing
      // the open channel. Their centre and lip share the parent motion.
      if(i%3===1)insert([at[0]+.49*r*Math.cos(phase),at[1]+.48*r,at[2]-.29*r],
        .64*reach,site,seed+1.69,strength*.97,-.64);
    }
    for(const [i,[x,y,z,r,slot]] of wisps.entries()){
      const site=slots[slot],seed=site.seed+2.86*i+3.03;
      const age=mix(.72*mist,1,smooth(.754,.797+.002*z,P))*(1-smooth(.871+.001*z,.93,P));
      const phase=seed+turn;
      const at=[x+.18*r*Math.cos(phase),y+.13*r*Math.sin(phase),z+.085*r*Math.sin(phase+.4)];
      insert(at,r,site,seed,age*(1.07+.26*Math.cos(seed)),-1);
    }
    // A thin outside layer separates from the free plumes first. The
    // later folds rise in depth ahead of the moving eye. Lose the near
    // film as it passes the lens and clear the channel for the landings.
    for(const [i,{center,radius:r,slot,P:station}] of outer.entries()){
      const site=slots[slot],seed=site.seed+1.77*i+4.27,phase=seed+turn;
      const start=station-(station<.72?.185:station<.8?.11:.063);
      const age=smooth(start,station+.012,P)*(1-smooth(.871,.928,P));
      if(age<.001)continue;
      const at=[center[0]+.14*r*Math.cos(phase),center[1]+.18*r*Math.sin(phase),
        center[2]+.09*r*Math.sin(phase+.7)];
      // The closest pair overlaps the thinning free jets on either
      // side of the opening before the eye slips between them.
      const weight=age*(site.piece.black?1.49:1.38)*(i<2?1.88:1);
      insert(at,r,site,seed,weight,-1.48-.24*Math.sin(seed));
    }
    plumes.sort((a,b)=>b.z-a.z);
    plumes.forEach(({x,y,z,radius,seed,white,strength,profile},i)=>{
      volumes.set([x,y,z,radius],4*i);dyes.set([seed,white?strength:-strength,profile],3*i);
    });
    return plumes.length;
  }
  return {collect,volumes,dyes};
}
