// The 32 seeds that gather (S4: attractors only, no capture). Each body's growth m is a pure
// function of the formation clock F; the water receives it as a delivered rate (a follower of
// m(F) per film second), so the pull is that rate times a fixed shape. The swirl follows the
// seed's progress u from its gather until its piece lands the same way (a follower of u(F)), and
// travels with the piece once it flies, so the water keeps turning while the inflow still arrives:
// the turn and the compression a paused frame shows depend on u and m alone.
import { INK_FREE } from '../lerp.js';
import { DROPS, seeded, smooth } from './ink-tank.js';
import { TYPES } from './staunton.js';

export const MAX_BODIES=32, BODY_TEXELS=6;
// Reaches (tank probe, 2026-11-30): a family's own ink settles within about .3 sh of its seed, so a
// seed's pull reaches that far (bounded by its same-colour neighbours); its water turns as far as it
// pulls, so the inflow curls into arms instead of combing into radial streaks. The swirl is strong
// enough to wind that inflow (turn: the core's revolutions over the window; its speed is capped at
// gammaCap × its core radius, about .3 sh/s); the water near a forming body thickens, so the body
// itself slows while its arms keep turning.
export const INK_BODY=Object.freeze({
  lead:.08, nucleate:.04, finish:.009, fade:.012,
  turn:6, turnBound:8, trait:Object.freeze([.8,1]), gammaCap:6, swirlIn:.12,
  lag:.15, rateCap:1.2, relax:4,
  compress:2.4, axial:.3, cap:6, driftCap:.30, need:.4,
  swirlReach:1.3, spacing:.8, swirlMax:.26, swirlCells:3, core:.45, coreCells:1.5,
  driftReach:1.3, driftSpacing:.6, driftMax:.22, driftCells:2.5,
  depth:.55, body:.30, tilt:Object.freeze([.52,.70]), elong:1.25, elongKnight:1.15,
  viscosity:2.5, matte:1, level:1,
});
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const quintic=x=>x*x*x*(10+x*(-15+6*x));
export const growthOf=u=>quintic(Math.pow(clamp(u),.85));
export const viscousOf=m=>Math.pow(smooth(.15,.97,m),1.3);
export function bodyWindow(s){
  const g=Math.max(INK_FREE[1],s.formStart-INK_BODY.lead),c=s.depart-INK_BODY.finish;
  return {g,n:g+INK_BODY.nucleate,c,end:c+INK_BODY.fade,land:Math.max(c+INK_BODY.fade,s.land??c)};
}
export const growthAt=(w,F)=>growthOf((F-w.g)/(w.c-w.g));
// The seed's progress through its swirl's window (0 at its gather, 1 when its piece lands).
export const progressAt=(w,F)=>clamp((F-w.g)/(w.land-w.g));
// The swirl over that progress: it rises as the seed nucleates, holds while the body forms and
// flies, and eases off as the piece lands.
export const swirlShape=u=>smooth(0,INK_BODY.swirlIn,u)*(1-smooth(.85,1,u));
export const SWIRL_NORM=(()=>{let s=0;const n=4000;for(let i=0;i<n;i++)s+=swirlShape((i+.5)/n)/n;return s;})();
export function packBody(out,row,b){
  // t0.w: the reach of the seed's swirl and the core of its pull (the water passes test only that);
  // t5.z: the whole pull's bound (the pull passes).
  out.set([b.cx,b.cy,b.zb,Math.hypot(Math.max(b.Rs,b.e*b.Rd),1.6*b.Hz), b.n[0],b.n[1],b.n[2],b.gamma, b.s[0],b.s[1],b.s[2],b.kappa,
    b.Rs,b.rc,b.Rd,b.Hz, b.Rb,b.e,b.visc,b.mask, b.black?0:1,b.swirl,b.bound,0],row*4*BODY_TEXELS);
}
// sites: birthSites order (site i is DROPS[i]'s family). Lengths in screen heights; centres in carrier UV, Y up.
// tune: INK_BODY fields to vary (the probes' variants).
export function planBodies(sites,{aspect,ny,gy,slab,layers,tune=null}){
  const B=tune?{...INK_BODY,...tune}:INK_BODY,n=Math.min(MAX_BODIES,sites.length),win=sites.slice(0,n).map(bodyWindow);
  const overlap=(i,j)=>win[i].g<win[j].end&&win[j].g<win[i].end;
  const dist=(i,j)=>Math.hypot((sites[i].x-sites[j].x)*aspect,sites[i].y-sites[j].y);
  const plan=sites.slice(0,n).map((s,i)=>{
    const h=s.size*Math.min(1,aspect),black=!!s.piece.black,e=TYPES[s.piece.type]==='N'?B.elongKnight:B.elong;
    let dAny=Infinity,dSame=Infinity;
    for(let j=0;j<n;j++)if(j!==i&&overlap(i,j)){const d=dist(i,j);dAny=Math.min(dAny,d);if(!!sites[j].piece.black===black)dSame=Math.min(dSame,d);}
    let Rs=Math.min(B.swirlReach*h,B.spacing*dAny,B.swirlMax);if(Rs<B.swirlCells/ny)Rs=0;
    const rc=Rs>0?Math.max(B.core*Rs,B.coreCells/ny):0;
    const Rd=Math.max(1/gy,Math.min(Math.max(B.driftReach*h,B.driftCells/gy),B.driftMax,B.driftSpacing*dSame/e));
    const Hz=Math.max(B.depth*h,1.5*slab/layers),zb=clamp(DROPS[i].z,.02,.98),random=seeded(4211+i);
    const span=Math.max(Rs,e*Rd),room=.9*Math.min(zb,1-zb)*slab;
    const tilt=Math.min(B.tilt[0]+(B.tilt[1]-B.tilt[0])*random(),Math.asin(clamp(room/Math.max(span,1e-6))));
    const roll=s.turn*.45,lean=random()<.5?-1:1;            // the pose's roll before flight (living-ink-plan.js:153)
    const S=[Math.sin(roll),Math.cos(roll),0];               // the piece's spine on screen
    const axis=[lean*Math.sin(tilt)*S[0],lean*Math.sin(tilt)*S[1],Math.cos(tilt)];
    const k=S[0]*axis[0]+S[1]*axis[1];let spine=[S[0]-k*axis[0],S[1]-k*axis[1],-k*axis[2]];
    const L=Math.hypot(...spine);spine=spine.map(x=>x/L);
    const trait=B.trait[0]+(B.trait[1]-B.trait[0])*random(),base=random()<.5?-1:1;
    const bound=Math.max(Math.hypot(Rs,1.6*Hz),Math.hypot(2*e*Rd,Math.min(2*Rd/Math.sqrt(B.axial),1.6*Hz)));
    return {i,black,h,e,Rs,rc,Rd,Hz,Rb:B.body*h,zb,cx:s.x,cy:s.y,n:axis,s:spine,trait,base,bound,w:win[i],
      K:Rs>0?B.turn*trait*4*Math.PI**2*rc*rc/SWIRL_NORM:0,gammaCap:B.gammaCap*rc};
  });
  // One sense wherever a seed's pull reaches into another seed's turning water (any colour).
  const parent=plan.map((_,i)=>i),find=i=>parent[i]===i?i:(parent[i]=find(parent[i]));
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
    if(!overlap(i,j))continue;const a=plan[i],b=plan[j],d=dist(i,j);
    if(d<2*a.e*a.Rd+b.Rs||d<2*b.e*b.Rd+a.Rs)parent[find(j)]=find(i);
  }
  for(const b of plan)b.sense=plan[find(b.i)].base;
  return plan;
}
export function createInkBodies(sites,options){
  const plan=planBodies(sites,options),n=plan.length,B=options.tune?{...INK_BODY,...options.tune}:INK_BODY;
  const hw=new Float64Array(n),delivered=new Float64Array(n),hwU=new Float64Array(n),progress=new Float64Array(n),hungry=new Map();let started=false;
  // A follower: a share of its high-water mark's lead each film second, at most rateCap a second.
  const follow=(high,now,dt)=>dt>0?Math.min(B.rateCap*dt,Math.max(0,high-now)*(1-Math.exp(-dt/B.lag))):0;
  // poses: the pieces' current centres in pixels (Y up) on a w × h frame; a flying piece takes its swirl along.
  function write(F,dt,poses,out,w=0,h=0){
    // A fresh drive (seed or seek) starts where the schedule is, with no catch-up (S8 rebuilds knots).
    if(!started){for(let i=0;i<n;i++){hw[i]=delivered[i]=growthAt(plan[i].w,F);hwU[i]=progress[i]=progressAt(plan[i].w,F);}started=true;}
    let count=0;
    for(let i=0;i<n;i++){
      const b=plan[i],win=b.w;hw[i]=Math.max(hw[i],growthAt(win,F));hwU[i]=Math.max(hwU[i],progressAt(win,F));
      const step=follow(hw[i],delivered[i],dt),stepU=follow(hwU[i],progress[i],dt);
      delivered[i]+=step;progress[i]+=stepU;
      const m=delivered[i],rate=dt>0?step/dt:0,v=viscousOf(m),end=1-smooth(win.c,win.end,F),endS=1-smooth(win.land-.01,win.land+.01,F);
      const need=poses?.[i]?.need===1?smooth(win.c-.03,win.c+.01,F):0;       // S4–S6 only (retired at S7)
      if(need>0&&!hungry.has(i))hungry.set(i,+F.toFixed(4));
      const rateU=dt>0?stepU/dt:0;
      const gamma=b.Rs>0?b.sense*Math.min(b.gammaCap,b.K*swirlShape(progress[i])*rateU)*endS:0;
      const kappa=B.compress*rate*end+B.need*need;
      const visc=smooth(.1,.6,v)*end,mask=Math.max(smooth(0,.03,m)*end,need),swirl=b.Rs>0?smooth(0,.08,m)*endS:0;
      if(mask<=0&&kappa<=0&&visc<=0&&swirl<=0)continue;
      const pose=poses?.[i],at=w>0&&h>0&&pose&&Number.isFinite(pose.x)&&Number.isFinite(pose.y);
      packBody(out,count++,{...b,cx:at?pose.x/w:b.cx,cy:at?pose.y/h:b.cy,gamma,kappa,visc,mask,swirl});
    }
    return count;
  }
  return {sites,aspect:options.aspect,plan,write,delivered,progress,hungry};
}
