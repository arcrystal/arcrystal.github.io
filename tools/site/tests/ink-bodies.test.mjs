import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_BODIES,BODY_TEXELS,INK_BODY,growthOf,viscousOf,bodyWindow,growthAt,SWIRL_NORM,swirlShape,planBodies,createInkBodies } from '../../../static/site/scene/ink-bodies.js';
import { birthSites } from '../../../static/site/scene/living-ink-plan.js';
import { playPace,INK_CLOCK } from '../../../static/site/scene/ink-clock.js';
import { smooth } from '../../../static/site/scene/ink-tank.js';
import { INK_FREE } from '../../../static/site/lerp.js';

const GRIDS={desktop:{aspect:1.6,ny:60,gy:80,slab:.3,layers:8},phone:{aspect:390/844,ny:64,gy:96,slab:.1875,layers:4}};
const DT=1/60,ROW=4*BODY_TEXELS,TAU=4*Math.PI**2;
const pace=F=>playPace(F)/INK_CLOCK.water;   // F per film second at Play
// F per step (dt 1/60 film seconds) for each history, from .70.
function history(kind){
  const Fs=[];let F=.70;
  const play=(to,k=()=>1)=>{while(F<to)Fs.push(F=Math.min(to,F+k(F)*pace(F)*DT));};
  if(kind==='play')play(1.09);
  if(kind==='fast')play(1.09,F=>F>=.76&&F<.96?3:1);
  if(kind==='reverse'){play(.90);const a=F;for(let k=1;k<=60;k++)Fs.push(F=a+(.86-a)*k/60);play(1.09);}
  if(kind==='stall'){play(.85);for(let k=0;k<120;k++)Fs.push(F);play(1.09);}
  return Fs;
}
// The body each written row belongs to (rows are packed densely, so match the centre).
const rowsOf=(out,count,plan)=>Array.from({length:count},(_,r)=>{
  const row=out.subarray(ROW*r,ROW*r+ROW),hits=plan.filter(b=>Math.abs(row[0]-b.cx)<1e-6&&Math.abs(row[1]-b.cy)<1e-6);
  assert.equal(hits.length,1,'each row names one seed');return {b:hits[0],row};
});
const pairs=plan=>plan.flatMap((a,k)=>plan.slice(k+1).map(b=>[a,b]));
const overlaps=(a,b)=>a.w.g<b.w.end&&b.w.g<a.w.end;

test('each seed gathers in its own window, from the end of the free window',()=>{
  for(const {aspect} of Object.values(GRIDS)){
    const sites=birthSites(aspect);
    for(const s of sites){
      const w=bodyWindow(s);
      assert.ok(w.g>=INK_FREE[1],'no seed gathers inside the free window');
      assert.equal(w.n,w.g+INK_BODY.nucleate);assert.equal(w.c,s.depart-INK_BODY.finish);assert.ok(w.c>w.n,'grown before it departs');
      assert.equal(growthAt(w,w.g),0);assert.equal(growthAt(w,w.c),1);
      const nucleus=growthAt(w,w.n);assert.ok(nucleus>=.03&&nucleus<=.13,`nucleus ${nucleus}`);
    }
    const hero=bodyWindow(sites[0]);
    assert.equal(hero.g,Math.max(INK_FREE[1],sites[0].formStart-INK_BODY.lead),'the hero waits for the free window');
    assert.equal(hero.g,.72,'the hero gathers from .72');
  }
  assert.equal(viscousOf(1),1);
});

test('growth and stiffening never go back, and the turn norm is in range',()=>{
  for(const f of [growthOf,viscousOf]){
    let previous=f(0);assert.equal(previous,0);
    for(let k=1;k<=1000;k++){const v=f(k/1000);assert.ok(v>=previous&&v<=1,`${f.name} at ${k/1000}`);previous=v;}
  }
  assert.ok(SWIRL_NORM>.8&&SWIRL_NORM<.95,`SWIRL_NORM ${SWIRL_NORM}`);
  assert.equal(swirlShape(0),0,'no swirl before the seed gathers');assert.equal(swirlShape(.5),1,'it holds while the body forms and flies');
  assert.equal(swirlShape(1),0,'and eases off as the piece lands');
});

// The reaches cover a family's own settled ink (about .3 sh, ink_tank_probe), so neighbouring seeds' fields may
// meet: each reach keeps to its own spacing rule, and seeds whose fields meet always turn the same way.
test('seed geometry: unit tilted axes, bounded reaches spaced by their neighbours, one sense where they meet',()=>{
  for(const [name,grid] of Object.entries(GRIDS)){
    const plan=planBodies(birthSites(grid.aspect),grid),d=(a,b)=>Math.hypot((a.cx-b.cx)*grid.aspect,a.cy-b.cy);
    assert.equal(plan.length,MAX_BODIES);
    for(const b of plan){
      for(const v of [b.h,b.e,b.Rs,b.rc,b.Rd,b.Hz,b.Rb,b.zb,b.cx,b.cy,b.trait,b.bound,b.K,b.gammaCap,...b.n,...b.s])assert.ok(Number.isFinite(v),`${name} seed ${b.i} finite`);
      assert.ok(Math.abs(Math.hypot(...b.n)-1)<1e-12&&Math.abs(Math.hypot(...b.s)-1)<1e-12,'unit axes');
      assert.ok(Math.abs(b.n[0]*b.s[0]+b.n[1]*b.s[1]+b.n[2]*b.s[2])<1e-9,'the spine lies in the disk');
      assert.ok(b.n[2]>=Math.cos(INK_BODY.tilt[1])-1e-12,`${name} seed ${b.i} tilted too far`);
      assert.ok(b.Rs<=INK_BODY.swirlMax&&b.Rd<=INK_BODY.driftMax,`${name} seed ${b.i}: no screen-scale reach`);
      assert.ok(b.bound>=Math.max(b.Rs,2*b.e*b.Rd));
    }
    for(const [a,b] of pairs(plan)){
      const D=d(a,b);
      if(overlaps(a,b)){
        for(const x of [a,b]){
          assert.ok(x.Rs<=INK_BODY.spacing*D+1e-9,`${name} seed ${x.i}'s swirl outreaches its spacing`);
          if(a.black===b.black)assert.ok(x.e*x.Rd<=INK_BODY.driftSpacing*D+1e-9||x.Rd<=Math.max(1/grid.gy,INK_BODY.driftCells/grid.gy)+1e-12,`${name} seed ${x.i}'s pull outreaches its spacing`);
        }
      }
      if(D<2*a.e*a.Rd+b.Rs||D<2*b.e*b.Rd+a.Rs)assert.equal(a.sense,b.sense,`${name} seeds ${a.i},${b.i} turn against each other`);
    }
  }
});

test('the follower delivers exactly its growth, never goes back and never turns a seed more than its bound',()=>{
  for(const [name,grid] of Object.entries(GRIDS))for(const kind of ['play','fast','reverse','stall']){
    const bodies=createInkBodies(birthSites(grid.aspect),grid),{plan,delivered}=bodies,n=plan.length,out=new Float64Array(ROW*MAX_BODIES);
    const turn=new Float64Array(n),seen=new Float64Array(n),grown=new Float64Array(n);let count=0;
    for(const F of history(kind)){
      const before=Float64Array.from(delivered);count=bodies.write(F,DT,[],out);
      for(let i=0;i<n;i++)assert.ok(delivered[i]>=before[i],`${name} ${kind}: seed ${i} went back`);
      for(const {b,row} of rowsOf(out,count,plan)){
        if(b.rc>0)turn[b.i]+=Math.abs(row[7])/(TAU*b.rc*b.rc)*DT;
        // The water sees the rate through κ = compress·rate·end (no need here); it is hidden only once the seed has ended.
        const end=1-smooth(b.w.c,b.w.end,F);
        if(end>0){seen[b.i]+=row[11]/(INK_BODY.compress*end)*DT;grown[b.i]+=delivered[b.i]-before[b.i];}
      }
    }
    for(const b of plan){
      assert.ok(turn[b.i]<=INK_BODY.turn*b.trait+1e-9&&turn[b.i]<=INK_BODY.turnBound,`${name} ${kind}: seed ${b.i} turned ${turn[b.i]}`);
      assert.ok(Math.abs(seen[b.i]-grown[b.i])<=1e-9,`${name} ${kind}: seed ${b.i} rate integrates to ${seen[b.i]}, grew ${grown[b.i]}`);
    }
    if(kind==='play'){
      for(let i=0;i<n;i++)assert.ok(delivered[i]>=.97,`${name} seed ${i} delivered ${delivered[i]} by 1.09`);
      for(const {row} of rowsOf(out,count,plan))assert.equal(row[11],0,'every seed\'s pull has ended by 1.09 (a flying piece may still turn its water)');
      assert.equal(bodies.write(1.13,DT,[],out),0,'every seed has ended once its piece has landed');
    }
  }
});

test('a paused frame changes nothing, and a fresh drive starts where the schedule is',()=>{
  const sites=birthSites(GRIDS.desktop.aspect),Fs=history('play').filter(F=>F<=.85);
  const a=createInkBodies(sites,GRIDS.desktop),b=createInkBodies(sites,GRIDS.desktop),oa=new Float64Array(ROW*MAX_BODIES),ob=new Float64Array(ROW*MAX_BODIES);
  for(const F of Fs){a.write(F,DT,[],oa);b.write(F,DT,[],ob);}
  const before=Float64Array.from(a.delivered),count=a.write(Fs.at(-1),0,[],oa);
  assert.deepEqual(Array.from(a.delivered),Array.from(before),'a pause delivers nothing');assert.ok(count>0,'the seeds stay in the water');
  for(const {row} of rowsOf(oa,count,a.plan))assert.ok(row[7]===0&&row[11]===0,'no swirl or pull while paused');
  for(const F of [.86,.87]){const ca=a.write(F,DT,[],oa),cb=b.write(F,DT,[],ob);assert.equal(ca,cb);assert.deepEqual(oa.slice(0,ROW*ca),ob.slice(0,ROW*cb),'the pause left no trace');}
  const fresh=createInkBodies(sites,GRIDS.desktop),out=new Float32Array(ROW*MAX_BODIES),first=fresh.write(.9,DT,[],out);
  assert.ok(first>0);
  for(const {row} of rowsOf(out,first,fresh.plan))assert.ok(row[7]===0&&row[11]===0,'a seek starts with no backlog');
  fresh.plan.forEach((p,i)=>assert.equal(fresh.delivered[i],growthAt(p.w,.9)));
  assert.equal(createInkBodies(sites,GRIDS.desktop).write(.7195,DT,[],out),0,'nothing before .72');
});

test('a hungry figure keeps a pull past its window, without swirl',()=>{
  const sites=birthSites(GRIDS.desktop.aspect),out=new Float32Array(ROW*MAX_BODIES);
  for(let i=0;i<sites.length;i++){
    const w=bodyWindow(sites[i]),F=w.c+.02,poses=sites.map((_,j)=>({need:j===i?1:0}));
    const bodies=createInkBodies(sites,GRIDS.desktop),hit=rowsOf(out,bodies.write(F,DT,poses,out),bodies.plan).find(r=>r.b.i===i);
    assert.ok(hit,`seed ${i} keeps pulling while hungry`);assert.ok(hit.row[11]>=.39&&hit.row[7]===0,`seed ${i}: κ ${hit.row[11]}, Γ ${hit.row[7]}`);
    assert.ok(bodies.hungry.has(i),'the hunger tail is logged');
    const fed=createInkBodies(sites,GRIDS.desktop);
    const left=rowsOf(out,fed.write(F,DT,sites.map(()=>({need:0})),out),fed.plan).find(r=>r.b.i===i);
    assert.ok(!left||left.row[11]===0&&left.row[19]===0,`seed ${i} stops pulling when fed (its water may still turn until the piece lands)`);
  }
});

test('the same history gives the same records',()=>{
  const sites=birthSites(GRIDS.desktop.aspect),a=createInkBodies(sites,GRIDS.desktop),b=createInkBodies(sites,GRIDS.desktop);
  const oa=new Float32Array(ROW*MAX_BODIES),ob=new Float32Array(ROW*MAX_BODIES);
  for(const F of history('reverse')){assert.equal(a.write(F,DT,[],oa),b.write(F,DT,[],ob));assert.deepEqual(oa,ob);}
});
