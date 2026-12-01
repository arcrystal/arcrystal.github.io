#!/usr/bin/env node
// The 32 seeds (ink-bodies.js) on the real compiled solver and the real drive: carrier ink alone, with no scene and
// no occupancy. Each run is made twice on the same fixed 1/60 s steps of the water's own time: ON (the default drive)
// and OFF (createInkDrive(19711,L,{bodies:false})), so every ratio below compares the same step of the same rain.
// The clock: P (= Q) and F advance at the Play-the-page pace (playPace·dt/INK_CLOCK.water) from the free window to
// P 1.06. Variants: rest (P held at .80 and .86 for 2 water seconds each while F keeps its per-second rate, then F
// moves at .5·dP until P catches up, as ink-clock.js does), fast (×3 over .76–.96), stall (P and F held 120 steps at
// F .84 while the water runs on). A dry run of the same follower (createInkBodies on the same F history) schedules
// each seed's events, so the OFF run reads at the same steps; ON checks it step by step against drive.bodyState.
//
// Instrumentation. At each seed's first step with F ≥ g its catchment is relabelled: every velocity cell within its
// 3D bound gets its own uv as material coordinates (A.xy, RGBA16F: about 2^-11). The solver reads only A.z and A.a,
// so this changes no motion (OFF is relabelled at the same steps). Material coordinates are mass-weighted where ink
// meets, so labels blend; labelNoise reports the ink outside the bound whose label already fell inside it at g.
// Reads (inspect(true)) every 20 steps from F .70, at each seed's crossings of delivered growth m .25/.5/.9, at its
// peak |Γ| step, at the last step before the first gather and, at rest, after 1 water second. A seed is fed when its
// own colour within its bound at g is at least 1e-4 of that colour's ink. Screen ellipses are in screen heights about
// the seed's centre: e·Rd along the spine's screen direction, Rd across (the core); a seed's screen support is its
// pull (that ellipse ×2) with its swirl disk Rs. Supports in 3D are the seeds' bounds. Every pass line is a named
// constant below.
//  G  Inert before .72: ON vs OFF column dye, max |Δ|, at the last step before the first seed gathers (F .719 on
//     desktop's steps; a phone's steps are coarser, so its read is earlier).
//  A  Knots from carrier ink alone: no packet after P .68; K = the own-colour column mean in the core ellipse, ON ÷
//     OFF (an OFF core under .03, clear water, counts as .03, so an empty OFF core cannot turn a faint ON core into a
//     knot); median K over fed seeds at m .5 and .9, the least at .9; at .9 the share of the core's own-colour ink
//     whose label lies within the bound (origin). Reported: core ÷ ring (1.5–2.5 × the core ellipse), ON.
//  B  The turn through material coordinates: dense velocity cells (own colour ≥ .1 a layer, ≥ .8 of the ink there)
//     whose label is within the bound and over .5 R_b from the centre in disk coordinates (screen offsets through
//     the inverse of [s.xy t.xy]); binned by label on the collection grid; each bin's mass-weighted mean angle is
//     followed from read to read (wrapped; steps of ≥ .2 turn are counted as ambiguous) and summed with the seed's
//     sense. p95 is of |turn| over bins seen twice or more (mass-weighted, at the end of the run), so a turn against
//     the sense cannot hide; p50 is signed (a spiral exists). OFF's p95 is the ambient baseline. Also at F = c.
//     Bins that fill in late count less of the turn: a synthetic rigid .30 turn on real seed geometry reads p50 .27,
//     p95 .31.
//  C  No swirl past the reach, at the seed's peak |Γ|: the water's turn about n (cell-centred velocity, |h| ≤ Hz);
//     the mean |v_θ| over 1.2–1.6 Rs against the peak of the ring means of the signed v_θ inside Rs and against OFF
//     on the same ring. At every read the drift and driftV.rg must be exactly 0 outside every bound.
//  D  Clamps at every read, as shares of the cells inside the active seeds' bounds (global counts reported):
//     pigment at 8, water at the .75 sh/s cap, drift at its .30 sh/s cap, dt·|drift divergence| at the ±.2 limit;
//     the densest layer texel inside the bounds; |pre-balance mass ÷ ledger − 1| per colour; every value finite.
//  E  Hairs: on the own-colour column at the pigment grid, a σ = 1 texel Gaussian Hessian; a ridge texel has column
//     ≥ .3, λ1 < 0, |λ1| > 4|λ2| and |λ1|/column > .5 (a ridge under about a texel wide). The ridge share of inked
//     texels inside each colour's union of screen supports, ON ÷ OFF (each share + .01, so a handful of texels in a
//     near-empty support cannot decide it), at every seed's m .5 and .9.
//  F  Rest (--variant rest): after 1 water second of each rest, |m(F) − delivered| for every active seed, and the
//     p99.9 of one step's |Δcolumn| inside the supports (reported against its target).
//  Fast and stall: the B and D gates hold; the follower's largest backlog m(F) − delivered is always reported.
// Writes <out>/<device>-<variant>.json (every seed's plan and measures, ON and OFF) and, in <out>/<device>-<variant>/,
// a dye sheet ON and OFF at each seed's m .25, .5 and .9 with every active seed's Rs (solid) and 2·e·Rd (dashed).
//   node tools/site/ink_body_probe.mjs [--variant play|rest|fast|stall] [--mobile] [--out DIR]   (site served)
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { launch } from './cdp.mjs';

// Pass lines (S4 spec Step 8).
const INERT_MAX=1e-6;                                         // G: max |Δdye|
const KNOT=Object.freeze({half:2,most:3,least:1.5,origin:.9}); // A: median K at m .5, at .9; least K at .9; origin share at .9
const TURN=Object.freeze({p95:8,warn:6,p50:.05});               // B: turns (ink-bodies.js INK_BODY.turnBound; the swirl winds the inflow)
const REACH=Object.freeze({inner:.15,ambient:1.3});             // C: × the inner ring peak, × OFF on the same ring
const CLAMP=Object.freeze({share:.001,layer:6.3,mass:.002});    // D
const RIDGE=Object.freeze({median:1.25,worst:1.6});             // E: ridge share ON ÷ OFF
const REST=Object.freeze({backlog:.06,change:.02});             // F: |m(F) − delivered|; p99.9 |Δcolumn| (a target, reported)
const FOLLOW_MAX=1e-9;                                         // the dry-run follower against the drive's own
// How the measures are taken.
const MEASURE=Object.freeze({fed:1e-4,coreFloor:.03,dense:.1,share:.8,hub:.5,ring:Object.freeze([1.5,2.5]),swirlRing:Object.freeze([1.2,1.6]),
  texel:7.99,speed:.9985*.75,drift:.2995,divergence:.19,massFloor:1e-3,ambiguous:.2,marks:Object.freeze([.25,.5,.9]),
  ridge:Object.freeze({column:.3,aniso:4,sharp:.5,floor:.01})});
const CLOCK=Object.freeze({end:1.06,every:20,from:.70,packets:.68,rest:Object.freeze([.80,.86]),restTau:2,restAt:1,
  fast:Object.freeze([.76,.96]),fastX:3,stall:.84,stallSteps:120});

const { values: o } = parseArgs({ options: {
  base: { type: 'string', default: 'http://127.0.0.1:8100' },
  variant: { type: 'string', default: 'play' },
  mobile: { type: 'boolean', default: false },
  out: { type: 'string', default: 'scene-shots/ink-body-probe' },
} });
if (!['play', 'rest', 'fast', 'stall'].includes(o.variant)) throw Error(`--variant ${o.variant}: play, rest, fast or stall`);
const device = o.mobile ? 'phone' : 'desktop', dir = path.join(o.out, `${device}-${o.variant}`);
fs.mkdirSync(dir, { recursive: true });

// In the page: compile, plan the clock and the events, and leave run(on) on window.__bodyProbe.
async function setup(variant,mobile,M,CK){
  const {createInkSim}=await import('/static/site/scene/ink-sim.js');
  const {INK_SIM_PROGRAMS}=await import('/static/site/scene/glsl/ink-sim.js');
  const {createInkDrive,INK_FLUID}=await import('/static/site/scene/ink-fluid.js');
  const {INK_CLOCK,playPace}=await import('/static/site/scene/ink-clock.js');
  const {HOLD}=await import('/static/site/lerp.js');
  const {birthSites}=await import('/static/site/scene/living-ink-plan.js');
  const {createInkBodies,growthAt,BODY_TEXELS}=await import('/static/site/scene/ink-bodies.js');
  const canvas=document.createElement('canvas'),gl=canvas.getContext('webgl2');
  if(!gl)return {error:'WebGL2 unavailable'};
  const vertex='#version 300 es\nvoid main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0,1);}';
  const compile=(name,src)=>{
    const shader=(type,s)=>{const h=gl.createShader(type);gl.shaderSource(h,s);gl.compileShader(h);if(!gl.getShaderParameter(h,gl.COMPILE_STATUS))throw Error(name+': '+gl.getShaderInfoLog(h));return h;};
    const p=gl.createProgram();gl.attachShader(p,shader(gl.VERTEX_SHADER,vertex));gl.attachShader(p,shader(gl.FRAGMENT_SHADER,src));gl.linkProgram(p);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(name+': '+gl.getProgramInfoLog(p));
    const U={};for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){const n=gl.getActiveUniform(p,i).name.replace(/\[0\]$/,'');U[n]=gl.getUniformLocation(p,n);}
    return {p,U};
  };
  const programs={};for(const {name,fs} of INK_SIM_PROGRAMS)programs[name]=compile(name,fs);
  const W=mobile?390:1440,H=mobile?844:900,aspect=W/H,pin=mobile?HOLD.pinTouch:HOLD.pin,dt=INK_FLUID.step,sites=birthSites(aspect);
  const fresh=()=>{const sim=createInkSim(gl,mobile,programs);sim.resize(W,H);return sim;};
  const first=fresh();if(!first.usable||!first.ready())return {error:'float targets unavailable'};
  const size=first.size;first.dispose();
  const {nx,ny,dx,dy,gx,gy,layers:L,slab}=size,md=dx/dy,mv=nx/ny,mg=gx/gy,TAU=2*Math.PI;
  // The seeds' pull is resolved on half the collection grid (ink-sim.js pullCells).
  const px=Math.max(16,gx>>1),py=Math.max(16,gy>>1),mp=px/py;

  // The clock (ink-clock.js:98-115 on fixed water steps).
  const pace=x=>playPace(x,pin)*dt/INK_CLOCK.water,restSteps=Math.round(CK.restTau/dt),clock=[];
  {let P=INK_FLUID.window[0],F=P,hold=0,rest=-1,stall=0,stalled=false;const rested=new Set();
   while(P<CK.end){
    if(variant==='rest'&&!hold)CK.rest.forEach((at,r)=>{if(!hold&&P>=at&&!rested.has(r)){rested.add(r);hold=restSteps;rest=r;}});
    if(variant==='stall'&&!stalled&&F>=CK.stall){stalled=true;stall=CK.stallSteps;}
    let held=-1;
    if(hold){held=restSteps-hold--;F+=pace(F);}       // the story rests; formation keeps its rate per water second
    else if(stall)stall--;                              // the clock stalls; the water runs on
    else{const dP=(variant==='fast'&&P>=CK.fast[0]&&P<CK.fast[1]?CK.fastX:1)*pace(P);P+=dP;F=Math.max(F+(F>P?.5:1)*dP,P);}
    clock.push({P,F,rest:held>=0?rest:-1,held});
   }}
  // The dry run: the same follower on the same F history (the drive builds its seeds from the same grid).
  const dry=createInkBodies(sites,{aspect,ny,gy,slab,layers:L}),plan=dry.plan,n=plan.length;
  const rows=new Float32Array(4*BODY_TEXELS*Math.max(1,n)),delivered=[],target=[],gamma=[],active=[];let unmatched=0;
  for(const {F} of clock){
    const count=dry.write(F,dt,[],rows),g=new Float64Array(n),on=[];let k=0;
    for(let i=0;i<n&&k<count;i++){const r=4*BODY_TEXELS*k;if(rows[r]===Math.fround(plan[i].cx)&&rows[r+1]===Math.fround(plan[i].cy)){g[i]=rows[r+7];on.push(i);k++;}}
    unmatched+=count-k;delivered.push(Float64Array.from(dry.delivered));target.push(plan.map(b=>growthAt(b.w,F)));gamma.push(g);active.push(on);
  }
  const at=clock.map(()=>({relabel:[],marks:[],peaks:[],check:false,inert:false,restA:-1,restB:-1}));
  plan.forEach((b,i)=>{
    const g=clock.findIndex(c=>c.F>=b.w.g);if(g>=0)at[g].relabel.push(i);
    for(const m of M.marks){const k=delivered.findIndex(d=>d[i]>=m);if(k>=0)at[k].marks.push({i,m});}
    let peak=-1,best=0;gamma.forEach((g,k)=>{if(Math.abs(g[i])>best){best=Math.abs(g[i]);peak=k;}});if(peak>=0)at[peak].peaks.push(i);
  });
  const restAt=Math.round(CK.restAt/dt);
  clock.forEach((c,k)=>{at[k].check=c.F>=CK.from&&k%CK.every===0;if(c.held===restAt)at[k].restA=c.rest;if(c.held===restAt+1)at[k].restB=c.rest;});
  // G reads the last step before the first seed gathers (F .719–.72 on desktop; a phone's steps are coarser).
  const firstG=Math.min(...plan.map(b=>b.w.g)),inertAt=clock.findLastIndex(c=>c.F<firstG),packetsAt=clock.findIndex(c=>c.P>=CK.packets);if(inertAt>=0)at[inertAt].inert=true;
  let backlog={value:0};clock.forEach((c,k)=>plan.forEach((_,i)=>{const v=target[k][i]-delivered[k][i];if(v>backlog.value)backlog={value:v,i,k,F:c.F,P:c.P};}));

  // Geometry: t = n × s; disk coordinates through the inverse of [s.xy t.xy]; the core ellipse's normalized radius².
  const geo=plan.map(b=>{
    const t=[b.n[1]*b.s[2]-b.n[2]*b.s[1],b.n[2]*b.s[0]-b.n[0]*b.s[2],b.n[0]*b.s[1]-b.n[1]*b.s[0]],det=b.s[0]*t[1]-t[0]*b.s[1];
    const l=Math.hypot(b.s[0],b.s[1]),S=[b.s[0]/l,b.s[1]/l];
    return {c:b.black?0:1,S,det,disk:(ox,oy)=>[(ox*t[1]-t[0]*oy)/det,(b.s[0]*oy-ox*b.s[1])/det],
      ell:(ox,oy)=>((ox*S[0]+oy*S[1])/(b.e*b.Rd))**2+((oy*S[0]-ox*S[1])/b.Rd)**2};
  });
  const box=(b,R,w,h,m)=>[Math.max(0,Math.floor((b.cx-R/m)*w)),Math.min(w-1,Math.ceil((b.cx+R/m)*w)),Math.max(0,Math.floor((b.cy-R)*h)),Math.min(h-1,Math.ceil((b.cy+R)*h))];
  // Cells of a w×h×L grid (metric m) inside any listed seed's 3D bound (× scale).
  function ball(w,h,m,list,out,scale=1){
    out.fill(0);
    for(const i of list){const b=plan[i],R=b.bound*scale,[x0,x1,y0,y1]=box(b,R,w,h,m);
      for(let z=0;z<L;z++){const hz=((z+.5)/L-b.zb)*slab;for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const ox=((x+.5)/w-b.cx)*m,oy=(y+.5)/h-b.cy;if(ox*ox+oy*oy+hz*hz<R*R)out[x+w*(y+h*z)]=1;}}}
    return out;
  }
  const all=plan.map((_,i)=>i),allowed=ball(px,py,mp,all,new Uint8Array(px*py*L),1+1e-4);
  const maskP=new Uint8Array(dx*dy*L),maskV=new Uint8Array(nx*ny*L),maskG=new Uint8Array(px*py*L);
  // Each colour's screen support on the pigment grid: its seeds' pull ellipses (×2) and swirl disks.
  function supports(list){
    const mask=[new Uint8Array(dx*dy),new Uint8Array(dx*dy)];
    for(const i of list){const b=plan[i],G=geo[i],[x0,x1,y0,y1]=box(b,Math.max(2*b.e*b.Rd,b.Rs),dx,dy,md);
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const ox=((x+.5)/dx-b.cx)*md,oy=(y+.5)/dy-b.cy;if(G.ell(ox,oy)<4||Math.hypot(ox,oy)<b.Rs)mask[G.c][x+dx*y]=1;}}
    return mask;
  }
  const columns=layers=>{const col=[new Float32Array(dx*dy),new Float32Array(dx*dy)];for(let z=0;z<L;z++)for(let p=0;p<dx*dy;p++){const k=4*(p+dx*dy*z);col[0][p]+=layers[k];col[1][p]+=layers[k+1];}return col;};
  // Pigment averaged over each velocity cell, per colour.
  const vxOf=Int32Array.from({length:dx},(_,i)=>Math.min(nx-1,Math.floor((i+.5)*nx/dx))),vyOf=Int32Array.from({length:dy},(_,j)=>Math.min(ny-1,Math.floor((j+.5)*ny/dy)));
  const per=new Float32Array(nx*ny);for(let j=0;j<dy;j++)for(let i=0;i<dx;i++)per[vxOf[i]+nx*vyOf[j]]++;
  function cellInk(layers){
    const ink=[new Float32Array(nx*ny*L),new Float32Array(nx*ny*L)];
    for(let z=0;z<L;z++)for(let j=0;j<dy;j++)for(let i=0;i<dx;i++){const k=4*(i+dx*(j+dy*z)),c=vxOf[i]+nx*(vyOf[j]+ny*z);ink[0][c]+=layers[k];ink[1][c]+=layers[k+1];}
    for(let c=0;c<nx*ny*L;c++){const a=per[c%(nx*ny)];ink[0][c]/=a;ink[1][c]/=a;}
    return ink;
  }
  // σ = 1 texel Gaussian, then ridges among the inked texels of a mask.
  const kernel=[-3,-2,-1,0,1,2,3].map(k=>Math.exp(-k*k/2)),ksum=kernel.reduce((a,b)=>a+b);
  function blur(f){
    const a=new Float32Array(dx*dy),b=new Float32Array(dx*dy);
    for(let y=0;y<dy;y++)for(let x=0;x<dx;x++){let s=0;for(let k=-3;k<=3;k++)s+=kernel[k+3]*f[Math.min(dx-1,Math.max(0,x+k))+dx*y];a[x+dx*y]=s/ksum;}
    for(let y=0;y<dy;y++)for(let x=0;x<dx;x++){let s=0;for(let k=-3;k<=3;k++)s+=kernel[k+3]*a[x+dx*Math.min(dy-1,Math.max(0,y+k))];b[x+dx*y]=s/ksum;}
    return b;
  }
  function ridges(col,G,mask){
    const R=M.ridge;let inked=0,ridge=0;
    for(let y=1;y<dy-1;y++)for(let x=1;x<dx-1;x++){
      const p=x+dx*y;if(!mask[p]||col[p]<R.column)continue;inked++;
      const hxx=G[p+1]-2*G[p]+G[p-1],hyy=G[p+dx]-2*G[p]+G[p-dx],hxy=(G[p+dx+1]-G[p+dx-1]-G[p-dx+1]+G[p-dx-1])/4;
      const m=(hxx+hyy)/2,d=Math.hypot((hxx-hyy)/2,hxy),[l1,l2]=Math.abs(m+d)>=Math.abs(m-d)?[m+d,m-d]:[m-d,m+d];
      if(l1<0&&Math.abs(l1)>R.aniso*Math.abs(l2)&&Math.abs(l1)/col[p]>R.sharp)ridge++;
    }
    return {inked,ridge,share:inked?ridge/inked:0};
  }
  // The water's turn about a seed's axis (sh/s), cell-centred as VelCenter takes it, |h| ≤ Hz.
  const faceAt=(v,x,y,z,ch)=>x<0||y<0||z<0||x>=nx||y>=ny||z>=L||(ch===0&&x===nx-1)||(ch===1&&y===ny-1)||(ch===2&&z===L-1)?0:v[4*(x+nx*(y+ny*z))+ch];
  function swirl(i,v){
    const b=plan[i],C=[b.cx*mv,b.cy,b.zb*slab],bin=Math.max(b.Rs/8,.5/ny),rings=new Float64Array(2*Math.ceil(b.Rs/bin));
    const [x0,x1,y0,y1]=box(b,Math.hypot(M.swirlRing[1]*b.Rs,b.Hz),nx,ny,mv);let core=0,nc=0,outer=0,no=0;
    for(let z=0;z<L;z++)for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const r=[(x+.5)/nx*mv-C[0],(y+.5)/ny-C[1],(z+.5)/L*slab-C[2]],h=r[0]*b.n[0]+r[1]*b.n[1]+r[2]*b.n[2];if(Math.abs(h)>b.Hz)continue;
      const p=r.map((q,k)=>q-h*b.n[k]),rho=Math.hypot(...p);if(rho<1e-6||rho>M.swirlRing[1]*b.Rs)continue;
      const e=[b.n[1]*p[2]-b.n[2]*p[1],b.n[2]*p[0]-b.n[0]*p[2],b.n[0]*p[1]-b.n[1]*p[0]].map(q=>q/rho);
      const u=[0,1,2].map(ch=>.5*(faceAt(v,x,y,z,ch)+faceAt(v,x-(ch===0?1:0),y-(ch===1?1:0),z-(ch===2?1:0),ch)));
      const vt=(u[0]*e[0]+u[1]*e[1]+u[2]*e[2])/ny;
      if(rho>=.5*b.rc&&rho<=1.5*b.rc){core+=vt;nc++;}
      if(rho<b.Rs){const k=2*Math.floor(rho/bin);rings[k]+=b.sense*vt;rings[k+1]++;}
      else if(rho>=M.swirlRing[0]*b.Rs){outer+=Math.abs(vt);no++;}
    }
    let inner=-Infinity;for(let k=0;k<rings.length;k+=2)if(rings[k+1]>=3)inner=Math.max(inner,rings[k]/rings[k+1]);
    return {core:core/Math.max(1,nc),inner,outer:outer/Math.max(1,no),cells:[nc,no]};
  }
  // Dense own-colour cells with an origin label: each label bin's mass-weighted mean angle in disk coordinates.
  function binsOf(i,A,ink){
    const b=plan[i],G=geo[i],own=ink[G.c],other=ink[1-G.c],bins=new Map();
    for(let z=0;z<L;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
      const c=x+nx*(y+ny*z),m=own[c];if(m<M.dense||m<M.share*(m+other[c]))continue;
      const lx=A[4*c],ly=A[4*c+1];if(Math.hypot((lx-b.cx)*mv,ly-b.cy)>=b.bound||Math.hypot(...G.disk((lx-b.cx)*mv,ly-b.cy))<=M.hub*b.Rb)continue;
      const q=G.disk(((x+.5)/nx-b.cx)*mv,(y+.5)/ny-b.cy),a=Math.atan2(q[1],q[0]);
      const key=Math.min(gx-1,Math.max(0,Math.floor(lx*gx)))+gx*Math.min(gy-1,Math.max(0,Math.floor(ly*gy)));
      const v=bins.get(key)??{m:0,cs:0,sn:0};v.m+=m;v.cs+=m*Math.cos(a);v.sn+=m*Math.sin(a);bins.set(key,v);
    }
    return bins;
  }
  const turnState=()=>({last:new Map(),acc:new Map(),mass:new Map(),seen:new Map(),worst:0,ambiguous:0,dm:0});
  function turnStep(T,bins){
    for(const [key,v] of bins){
      const a=Math.atan2(v.sn,v.cs);
      if(T.last.has(key)){let da=a-T.last.get(key);da-=TAU*Math.round(da/TAU);T.acc.set(key,(T.acc.get(key)??0)+da);
        const turn=Math.abs(da)/TAU;T.worst=Math.max(T.worst,turn);T.dm+=v.m;if(turn>=M.ambiguous)T.ambiguous+=v.m;}
      T.last.set(key,a);T.mass.set(key,v.m);T.seen.set(key,(T.seen.get(key)??0)+1);
    }
  }
  function turnSummary(T,sense){
    const list=[...T.acc].filter(([key])=>T.seen.get(key)>=2).map(([key,a])=>({turn:a*sense/TAU,w:T.mass.get(key)}));
    const q=(f,abs)=>{const s=list.map(p=>({t:abs?Math.abs(p.turn):p.turn,w:p.w})).sort((a,b)=>a.t-b.t),total=s.reduce((a,p)=>a+p.w,0);let acc=0;for(const p of s){acc+=p.w;if(acc>=f*total)return +p.t.toFixed(4);}return null;};
    return {bins:list.length,p50:q(.5,false),p95:q(.95,true),signedP95:q(.95,false),worstStep:+T.worst.toFixed(3),ambiguous:T.dm?+(T.ambiguous/T.dm).toFixed(4):0};
  }
  function sheet(name,cols,list,focus,label){
    const s=2,src=document.createElement('canvas');src.width=dx;src.height=dy;const sx=src.getContext('2d'),img=sx.createImageData(dx,dy);
    for(let y=0;y<dy;y++)for(let x=0;x<dx;x++){
      const b=cols[0][x+dx*y],w=cols[1][x+dx*y],T=Math.exp(-.9*b-.65*w),white=w/Math.max(1e-6,b+w),g=Math.round(205*T+(1-T)*(white*235+(1-white)*25)),q=4*(x+dx*(dy-1-y));
      img.data[q]=img.data[q+1]=img.data[q+2]=g;img.data[q+3]=255;
    }
    sx.putImageData(img,0,0);const cv=document.createElement('canvas');cv.width=dx*s;cv.height=dy*s;const c=cv.getContext('2d');c.drawImage(src,0,0,dx*s,dy*s);
    for(const i of list){
      const b=plan[i],G=geo[i],px=b.cx*dx*s,py=(1-b.cy)*dy*s,u=dy*s;
      c.strokeStyle=b.black?'rgba(220,40,40,.9)':'rgba(30,110,230,.9)';c.lineWidth=i===focus?2.5:1;
      c.setLineDash([]);if(b.Rs>0){c.beginPath();c.arc(px,py,b.Rs*u,0,TAU);c.stroke();}
      c.setLineDash([6,4]);c.beginPath();c.ellipse(px,py,2*b.e*b.Rd*u,2*b.Rd*u,Math.atan2(-G.S[1],G.S[0]),0,TAU);c.stroke();
    }
    c.setLineDash([]);c.fillStyle='#000';c.font='13px sans-serif';c.fillText(label,8,16);
    window.__bodyProbe.sheets.push({name,url:cv.toDataURL('image/png')});
  }
  const finite=a=>{for(let i=0;i<a.length;i++)if(!Number.isFinite(a[i]))return false;return true;};
  const r4=x=>x==null?x:+x.toFixed(4);

  // At a seed's first step with F ≥ g: its catchment, then its relabel (the read is the state the step starts from).
  function relabel(k,sim,R){
    const d=sim.inspect(true),A=d.attributes,ink=cellInk(d.layers),total=[0,0];
    for(let p=0;p<d.layers.length;p+=4){total[0]+=d.layers[p];total[1]+=d.layers[p+1];}
    const list=at[k].relabel,inBall=(b,x,y,z,w,h,m)=>((x+.5)/w-b.cx)**2*m*m+((y+.5)/h-b.cy)**2+(((z+.5)/L-b.zb)*slab)**2<b.bound*b.bound;
    for(const i of list){
      const b=plan[i],G=geo[i],[x0,x1,y0,y1]=box(b,b.bound,dx,dy,md);let catchment=0,ballInk=0,noise=0;
      for(let z=0;z<L;z++)for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)if(inBall(b,x,y,z,dx,dy,md))catchment+=d.layers[4*(x+dx*(y+dy*z))+G.c];
      for(let z=0;z<L;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const c=x+nx*(y+ny*z);
        if(inBall(b,x,y,z,nx,ny,mv))ballInk+=ink[G.c][c];else if(Math.hypot((A[4*c]-b.cx)*mv,A[4*c+1]-b.cy)<b.bound)noise+=ink[G.c][c];}
      Object.assign(R.per[i],{g:k,fed:catchment>=M.fed*total[G.c],catchment:r4(catchment/Math.max(1e-12,total[G.c])),labelNoise:r4(noise/Math.max(1e-12,ballInk))});
    }
    for(const i of list){const b=plan[i];for(let z=0;z<L;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++)if(inBall(b,x,y,z,nx,ny,mv)){const c=4*(x+nx*(y+ny*z));A[c]=(x+.5)/nx;A[c+1]=(y+.5)/ny;}}
    sim.setAttributes(A);
    for(const i of list){R.B[i]=turnState();R.labelled.push(i);turnStep(R.B[i],binsOf(i,A,ink));}   // the baseline: each position is its label
  }
  function checkpoint(k,d,on,R){
    const c=clock[k],act=active[k],e=at[k],cols=columns(d.layers);let ink=null,sup=null,blurred=null;
    // D: clamps inside the active bounds, the mass against the ledger, drift past every bound.
    const pb=ball(dx,dy,md,act,maskP),vb=ball(nx,ny,mv,act,maskV),gb=ball(px,py,mp,act,maskG);
    let nP=0,texel=0,texelAll=0,layer=0,nV=0,speed=0,speedAll=0,nG=0,fast=0,steep=0,outside=0;
    for(let p=0;p<dx*dy*L;p++){const a=d.layers[4*p],b=d.layers[4*p+1],hit=(a>=M.texel)+(b>=M.texel);texelAll+=hit;if(pb[p]){nP++;texel+=hit;layer=Math.max(layer,a,b);}}
    for(let p=0;p<nx*ny*L;p++){const hit=Math.hypot(d.velocity[4*p],d.velocity[4*p+1],d.velocity[4*p+2])/ny>=M.speed;speedAll+=hit;if(vb[p]){nV++;speed+=hit;}}
    for(let p=0;p<px*py*L;p++){
      const q=4*p,h=d.drift,v=d.driftV;if(!allowed[p]&&(h[q]||h[q+1]||h[q+2]||h[q+3]||v[q]||v[q+1]))outside++;
      if(!gb[p])continue;nG++;
      for(let cc=0;cc<2;cc++){if(Math.hypot(h[q+2*cc]*mp,h[q+2*cc+1],v[q+cc]*slab/L)>=M.drift)fast++;if(dt*Math.abs(v[q+2+cc])>=M.divergence)steep++;}
    }
    R.D.push({k,P:r4(c.P),F:r4(c.F),active:act.length,texel:nP?texel/(2*nP):0,speed:nV?speed/nV:0,drift:nG?fast/(2*nG):0,divergence:nG?steep/(2*nG):0,layer:r4(layer),
      mass:[0,1].map(cc=>d.ledger[cc]>M.massFloor?r4(d.massBefore[cc]/d.ledger[cc]-1):0),outside,texelAll,speedAll,
      finite:[d.layers,d.velocity,d.attributes,d.drift,d.driftV,d.massBefore,d.ledger].every(finite)});
    // B: every relabelled seed, read to read.
    if(R.labelled.length){ink=cellInk(d.layers);for(const i of R.labelled){turnStep(R.B[i],binsOf(i,d.attributes,ink));if(!R.per[i].atC&&c.F>=plan[i].w.c)R.per[i].atC=turnSummary(R.B[i],plan[i].sense);}}
    // A and E at each crossing of growth .25/.5/.9 (and its sheet).
    for(const {i,m} of e.marks){
      const b=plan[i],G=geo[i],col=cols[G.c],[x0,x1,y0,y1]=box(b,M.ring[1]*b.e*b.Rd,dx,dy,md);let core=0,nc=0,ring=0,nr=0,mass=0,origin=0;
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
        const p=x+dx*y,q=G.ell(((x+.5)/dx-b.cx)*md,(y+.5)/dy-b.cy);
        if(q<1){core+=col[p];nc++;for(let z=0;z<L;z++){const a=d.layers[4*(p+dx*dy*z)+G.c],v=4*(vxOf[x]+nx*(vyOf[y]+ny*z));mass+=a;if(Math.hypot((d.attributes[v]-b.cx)*mv,d.attributes[v+1]-b.cy)<b.bound)origin+=a;}}
        else if(q>=M.ring[0]**2&&q<M.ring[1]**2){ring+=col[p];nr++;}
      }
      sup??=supports(act);blurred??=[blur(cols[0]),blur(cols[1])];
      const u=[ridges(cols[0],blurred[0],sup[0]),ridges(cols[1],blurred[1],sup[1])],own=supports([i])[G.c];
      R.per[i].marks[m]={k,P:r4(c.P),F:r4(c.F),core:r4(core/Math.max(1,nc)),ring:r4(ring/Math.max(1,nr)),origin:mass>0?r4(origin/mass):null,
        ridge:{inked:u[0].inked+u[1].inked,ridge:u[0].ridge+u[1].ridge,share:r4((u[0].ridge+u[1].ridge)/Math.max(1,u[0].inked+u[1].inked))},
        ownRidge:ridges(col,blurred[G.c],own)};
      sheet(`b${String(i).padStart(2,'0')}-m${m.toFixed(2)}-${on?'on':'off'}.png`,cols,act,i,`seed ${i} m ${m}  F ${c.F.toFixed(3)}  ${on?'ON':'OFF'}`);
    }
    // C at the seed's peak |Γ|.
    for(const i of e.peaks)if(plan[i].Rs>0)R.per[i].swirl={k,F:r4(c.F),gamma:+gamma[k][i].toPrecision(4),...swirl(i,d.velocity)};
    // F: one step's column change and the follower, 1 water second into each rest.
    if(e.restA>=0)R.restCols=cols;
    if(e.restB>=0&&R.restCols){
      sup??=supports(act);const diff=[];for(let cc=0;cc<2;cc++)for(let p=0;p<dx*dy;p++)if(sup[cc][p])diff.push(Math.abs(cols[cc][p]-R.restCols[cc][p]));diff.sort((a,b)=>a-b);
      R.rest.push({rest:e.restB,k,P:r4(c.P),F:r4(c.F),cells:diff.length,p999:diff.length?r4(diff[Math.min(diff.length-1,Math.floor(.999*diff.length))]):0,
        backlog:r4(Math.max(0,...act.map(i=>Math.abs(target[k][i]-delivered[k][i]))))});
      R.restCols=null;
    }
    // G: the dye just short of .72.
    if(e.inert){if(!on)window.__bodyProbe.offDye=d.dye.slice();else{const off=window.__bodyProbe.offDye;let max=off?0:Infinity;if(off)for(let p=0;p<d.dye.length;p++)max=Math.max(max,Math.abs(d.dye[p]-off[p]));R.inert={k,F:r4(c.F),maxDiff:max};}}
  }
  async function run(on){
    const sim=fresh(),drive=on?createInkDrive(19711,L):createInkDrive(19711,L,{bodies:false});
    sim.seed({progress:INK_FLUID.window[0]});
    const R={on,per:plan.map(()=>({marks:{}})),B:plan.map(()=>null),labelled:[],D:[],rest:[],follow:0,packets:{},inert:null,restCols:null};
    for(let k=0;k<clock.length;k++){
      const {P,F}=clock[k],e=at[k];
      if(e.relabel.length)relabel(k,sim,R);
      const state=drive.step(P,dt,W,H,sites,[],F);
      if(state.packets.length)sim.splat(state.packets,{aspect});
      sim.step(dt,state);
      if(on){const s=drive.bodyState;for(let i=0;i<n;i++)R.follow=Math.max(R.follow,s?Math.abs(s.delivered[i]-delivered[k][i]):Infinity);}
      if(k===packetsAt)R.packets.at=drive.packetCount;
      if(e.check||e.marks.length||e.peaks.length||e.inert||e.restA>=0||e.restB>=0)checkpoint(k,sim.inspect(true),on,R);
    }
    R.packets.end=drive.packetCount;
    for(const i of R.labelled)R.per[i].turn=turnSummary(R.B[i],plan[i].sense);
    sim.dispose();delete R.B;delete R.restCols;return R;
  }
  window.__bodyProbe={run,sheets:[],offDye:null};
  return {size,steps:clock.length,unmatched,backlog:{...backlog,value:r4(backlog.value),P:r4(backlog.P),F:r4(backlog.F)},
    plan:plan.map(b=>({i:b.i,black:b.black,Rs:r4(b.Rs),rc:r4(b.rc),Rd:r4(b.Rd),e:b.e,Hz:r4(b.Hz),Rb:r4(b.Rb),bound:r4(b.bound),sense:b.sense,
      cx:r4(b.cx),cy:r4(b.cy),zb:r4(b.zb),g:r4(b.w.g),c:r4(b.w.c),end:r4(b.w.end)})),
    events:{relabel:at.reduce((a,e)=>a+e.relabel.length,0),marks:at.reduce((a,e)=>a+e.marks.length,0),peaks:at.reduce((a,e)=>a+e.peaks.length,0),
      reads:at.filter(e=>e.check||e.marks.length||e.peaks.length||e.inert||e.restA>=0||e.restB>=0).length}};
}

const browser = await launch({ preset: 'gpu' });
let setupInfo, runs = {}, problems = null;
try {
  const page = await browser.newPage({ width: 800, height: 800, timeout: 900000 });
  await page.goto(o.base + '/static/site/scene/ink-sim.js');
  setupInfo = await page.eval(setup, o.variant, o.mobile, MEASURE, CLOCK);
  if (setupInfo.error) throw Error(setupInfo.error);
  console.log(`${device} ${o.variant}: ${setupInfo.steps} steps of 1/60 s to P ${CLOCK.end}, ${setupInfo.plan.length} seeds, ${setupInfo.events.reads} reads a run`);
  for (const on of [false, true]) {
    runs[on ? 'on' : 'off'] = await page.eval((on) => window.__bodyProbe.run(on), on);
    // Sheets come back in small batches (one CDP reply each).
    for (let a = 0; ; a += 12) {
      const chunk = await page.eval((a, b) => window.__bodyProbe.sheets.slice(a, b), a, a + 12);
      if (!chunk.length) break;
      for (const s of chunk) fs.writeFileSync(path.join(dir, s.name), Buffer.from(s.url.split(',')[1], 'base64'));
    }
    await page.eval(() => { window.__bodyProbe.sheets.length = 0; });
  }
  problems = page.problems();
} finally { await browser.close(); }

// Gates.
const fail = (m) => { console.error('FAIL', m); process.exitCode = 1; }, warn = (m) => console.log('WARN', m);
const { on, off } = runs, plan = setupInfo.plan, f = (x, d = 2) => (x == null || !Number.isFinite(x) ? String(x) : x.toFixed(d));
const median = (v) => { const s = v.filter(Number.isFinite).sort((a, b) => a - b), h = s.length >> 1; return s.length ? (s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2) : null; };
const K = (i, m) => { const a = on.per[i].marks[m], z = off.per[i].marks[m]; return a && z ? a.core / Math.max(z.core, MEASURE.coreFloor) : null; };
const ridgeRatio = (i, m) => { const a = on.per[i].marks[m], z = off.per[i].marks[m]; return a && z ? (a.ridge.share + MEASURE.ridge.floor) / (z.ridge.share + MEASURE.ridge.floor) : null; };
const bodies = plan.map((b) => {
  const a = on.per[b.i], z = off.per[b.i], s = a.swirl, so = z.swirl;
  return { ...b, fed: !!a.fed, catchment: a.catchment, labelNoise: a.labelNoise,
    K: Object.fromEntries(MEASURE.marks.map((m) => [m, K(b.i, m)])), ridge: Object.fromEntries([.5, .9].map((m) => [m, ridgeRatio(b.i, m)])),
    contrast: Object.fromEntries(MEASURE.marks.map((m) => [m, a.marks[m] ? a.marks[m].core / Math.max(1e-6, a.marks[m].ring) : null])),
    origin: a.marks[.9]?.origin ?? null, turn: a.turn ?? null, turnAtC: a.atC ?? null, turnOff: z.turn ?? null,
    swirl: s ? { ...s, offOuter: so?.outer ?? null, limit: Math.max(REACH.inner * s.inner, REACH.ambient * (so?.outer ?? 0)) } : null,
    on: a, off: z };
});
if (problems && (problems.exceptions.length || problems.consoleErrors.length)) console.log('problems', JSON.stringify(problems).slice(0, 800));
if (setupInfo.unmatched) fail(`${setupInfo.unmatched} dry-run body rows matched no seed`);
if (!(on.follow <= FOLLOW_MAX)) fail(`the dry-run follower is ${on.follow} from the drive's own: the event steps are not the drive's`);
// G
if (!(on.inert && on.inert.maxDiff <= INERT_MAX)) fail(`G: ON and OFF differ by ${on.inert?.maxDiff} before .72`);
// A
const fed = bodies.filter((b) => b.fed);
if (on.packets.at !== on.packets.end) fail(`A: ${on.packets.end - on.packets.at} packets released after P ${CLOCK.packets}`);
const kHalf = median(fed.map((b) => b.K[.5])), kMost = median(fed.map((b) => b.K[.9])), kLeast = Math.min(...fed.map((b) => b.K[.9]).filter(Number.isFinite));
if (!fed.length) fail('A: no seed is fed');
if (!(kHalf >= KNOT.half)) fail(`A: median K at m .5 is ${f(kHalf)} (< ${KNOT.half})`);
if (!(kMost >= KNOT.most)) fail(`A: median K at m .9 is ${f(kMost)} (< ${KNOT.most})`);
if (!(kLeast >= KNOT.least)) fail(`A: least K at m .9 is ${f(kLeast)} (< ${KNOT.least})`);
for (const b of fed) if (b.K[.9] != null && !(b.origin >= KNOT.origin)) fail(`A: seed ${b.i}'s core at m .9 is ${f(b.origin)} origin-labelled (< ${KNOT.origin})`);
const unmeasured = fed.filter((b) => b.K[.9] == null).map((b) => b.i);
if (unmeasured.length) warn(`A: fed seeds that never reach m .9 by P ${CLOCK.end}: ${unmeasured.join(' ')}`);
// B
for (const b of bodies) {
  const t = b.turn; if (!t || !t.bins) continue;
  if (!(t.p95 <= TURN.p95)) fail(`B: seed ${b.i} turns ${f(t.p95)} at p95 (> ${TURN.p95})`); else if (t.p95 > TURN.warn) warn(`B: seed ${b.i} turns ${f(t.p95)} at p95`);
  if (b.Rs > 0 && !(t.p50 >= TURN.p50)) fail(`B: seed ${b.i} turns ${f(t.p50)} at p50: no spiral (< ${TURN.p50})`);
  if (t.ambiguous > 0) warn(`B: seed ${b.i}: ${f(100 * t.ambiguous, 1)}% of its read-to-read steps turn .2 or more (ambiguous)`);
}
const unfollowed = fed.filter((b) => !b.turn?.bins).map((b) => b.i);
if (unfollowed.length) warn(`B: fed seeds with no dense labelled ink to follow (no turn measured): ${unfollowed.join(' ')}`);
// C
for (const b of bodies) if (b.swirl && !(b.swirl.outer <= b.swirl.limit)) fail(`C: seed ${b.i} turns its water ${f(b.swirl.outer, 4)} sh/s past its reach (limit ${f(b.swirl.limit, 4)})`);
if (on.D.some((d) => d.outside)) fail(`C: drift outside every bound (${Math.max(...on.D.map((d) => d.outside))} cells)`);
// D
const worst = (key) => Math.max(...on.D.map((d) => d[key]));
for (const key of ['texel', 'speed', 'drift', 'divergence']) if (!(worst(key) <= CLAMP.share)) fail(`D: ${f(100 * worst(key), 3)}% of the cells in the bounds at the ${key} clamp`);
if (!(worst('layer') <= CLAMP.layer)) fail(`D: a layer texel of ${f(worst('layer'))} inside the bounds (> ${CLAMP.layer})`);
const massError = Math.max(...on.D.flatMap((d) => d.mass.map(Math.abs)));
if (!(massError <= CLAMP.mass)) fail(`D: the pre-balance mass is ${f(massError, 4)} from the ledger`);
if (!on.D.every((d) => d.finite)) fail('D: a value is not finite');
// E
const ratios = bodies.flatMap((b) => [b.ridge[.5], b.ridge[.9]]).filter(Number.isFinite), ridgeMedian = median(ratios), ridgeWorst = Math.max(...ratios);
if (!ratios.length) fail('E: no ridge share measured');
if (!(ridgeMedian <= RIDGE.median)) fail(`E: median ridge share ON ÷ OFF ${f(ridgeMedian)} (> ${RIDGE.median})`);
if (!(ridgeWorst <= RIDGE.worst)) fail(`E: worst ridge share ON ÷ OFF ${f(ridgeWorst)} (> ${RIDGE.worst})`);
// F
if (o.variant === 'rest') {
  if (on.rest.length !== CLOCK.rest.length) fail(`F: ${on.rest.length} of ${CLOCK.rest.length} rests measured`);
  for (const r of on.rest) {
    if (!(r.backlog <= REST.backlog)) fail(`F: at rest ${r.rest} the follower is ${f(r.backlog, 3)} behind m(F)`);
    if (r.p999 > REST.change) warn(`F: at rest ${r.rest} one step's column change is ${f(r.p999, 4)} at p99.9 (target ${REST.change})`);
  }
}

// Report.
console.log(`  G inert at F ${on.inert?.F}: max |Δdye| ${on.inert?.maxDiff}`);
console.log(`  A fed ${fed.length}/${plan.length}; packets ${on.packets.at} at P ${CLOCK.packets}, ${on.packets.end} at the end; median K m .5 ${f(kHalf)}, m .9 ${f(kMost)}; least at .9 ${f(kLeast)}`);
console.log(`  B worst p95 ${f(Math.max(...bodies.map((b) => b.turn?.p95 ?? 0)), 3)} (OFF ${f(Math.max(...bodies.map((b) => b.turnOff?.p95 ?? 0)), 3)})`);
console.log(`  D worst: texel ${f(100 * worst('texel'), 3)}%  speed ${f(100 * worst('speed'), 3)}%  drift ${f(100 * worst('drift'), 3)}%  divergence ${f(100 * worst('divergence'), 3)}%  layer ${f(worst('layer'))}  mass ${f(massError, 4)}  (global texels at 8: ${worst('texelAll')}, water at the cap: ${worst('speedAll')})`);
console.log(`  E ridge share ON ÷ OFF: median ${f(ridgeMedian)}, worst ${f(ridgeWorst)}`);
console.log(`  follower backlog max ${setupInfo.backlog.value} (seed ${setupInfo.backlog.i} at P ${setupInfo.backlog.P}, F ${setupInfo.backlog.F})`);
for (const r of on.rest) console.log(`  F rest ${r.rest} at P ${r.P}, F ${r.F}: backlog ${r.backlog}, one step's |Δcolumn| p99.9 ${r.p999} over ${r.cells} texels`);
for (const b of bodies) {
  const t = b.turn, s = b.swirl;
  console.log(`  seed ${String(b.i).padStart(2)} ${b.black ? 'black' : 'ivory'} ${b.fed ? 'fed ' : '    '} K .5 ${f(b.K[.5])} .9 ${f(b.K[.9])}  origin ${f(b.origin)}  contrast ${f(b.contrast[.9])}` +
    `  turn p50 ${f(t?.p50, 3)} p95 ${f(t?.p95, 3)} (OFF ${f(b.turnOff?.p95, 3)})` + (s ? `  swirl outer ${f(s.outer, 4)} / limit ${f(s.limit, 4)}` : '') + `  ridge .5 ${f(b.ridge[.5])} .9 ${f(b.ridge[.9])}`);
}
fs.writeFileSync(path.join(o.out, `${device}-${o.variant}.json`), JSON.stringify({ variant: o.variant, device, size: setupInfo.size, steps: setupInfo.steps, events: setupInfo.events,
  backlog: setupInfo.backlog, follow: on.follow, inert: on.inert, packets: on.packets, gates: { kHalf, kMost, kLeast, ridgeMedian, ridgeWorst, massError },
  rest: on.rest, reads: { on: on.D, off: off.D }, bodies }, null, 1));
process.exit(process.exitCode ?? 0);
