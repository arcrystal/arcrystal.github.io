// Worker-only reduced-order accretion. Units: r_s = G M = 1; mass of the visible disc = .01.
// No state advances in the renderer. See design/accretion.md for physical/artistic boundaries.
import { TRACK, trackFrame } from './track-plan.js';
import { BAKE } from './dew-config.js';
import { DISC_CLOCK, GLASS_RELEASE, GRAVITY_SECONDS, glassRaw, integratedRamp, smoothstep } from '../lerp.js';
export const ACCRETION = Object.freeze({ inclination: 70*Math.PI/180, inner: 3.6, outer: 12,
  absorb: 1.85, h: .52, gamma: .55, radial: 1.0, sound: .04, dt: .12, bins: 64, maxSegments: 256, tolerance: .22 });
const TAU=2*Math.PI, clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
export const potential = r => -1/(r-1);
export const omega = r => 1/Math.sqrt(r*(r-1)**2);
export const circularL = r => r*r*omega(r);
export const epicyclic2 = r => (r-3)/(r*(r-1)**3);
// The plasma runs on elapsed scroll seconds from first light. Keep the
// original solver time through every launch, then bring the debris up to
// that same rate. Match the exact endpoint so the physical bake is unchanged.
export const bakeClock = (() => {
  const {from,density,count,blend,steady,radius}=DISC_CLOCK;
  const {slow,ramp:[a,b],to}=BAKE;
  const launch=P=>slow*P+(1-slow)*integratedRamp(P,a,b)-slow*BAKE.from;
  const velocity=P=>slow+(1-slow)*smoothstep((P-a)/(b-a));
  const seconds=P=>GRAVITY_SECONDS*glassRaw(P);
  const slope=P=>{
    const lo=Math.max(from,P-1e-5),hi=Math.min(GLASS_RELEASE,P+1e-5);
    return (seconds(hi)-seconds(lo))/(hi-lo);
  };
  const start=seconds(blend),full=seconds(steady),end=seconds(to);
  const v0=velocity(blend)/slope(blend),finish=launch(to);
  const rate=(finish-launch(blend)-.5*v0*(full-start))/(end-.5*(start+full));
  const spin=rate*BAKE.rate*omega(radius);
  // Invert the nonlinear score once in the worker. Each pair of adjacent
  // rows gives Hermite endpoints and tangents for solver time and azimuth.
  const rows=Array.from({length:count},(_,i)=>{
    const P=(Math.round(from*density)+i)/density,t=seconds(P),dt=slope(P)/density;
    const time=P<=blend ? launch(P) : P>=steady ? finish+rate*(t-end)
      : launch(blend)+v0*(t-start)+(rate-v0)*integratedRamp(t,start,full);
    const speed=P<=blend ? velocity(P)/density : dt*(v0+(rate-v0)*smoothstep((t-start)/(full-start)));
    return [time,19*to+spin*(t-end),speed,spin*dt];
  });
  function sample(P,k,derivative=false) {
    const x=(P-from)*density;
    if(x>=count-1){
      const last=rows[count-1];
      return derivative ? density*last[k+2] : last[k]+(x-count+1)*last[k+2];
    }
    const i=Math.floor(Math.max(x,0)),u=Math.max(x,0)-i,v=1-u;
    const a=rows[i][k],b=rows[i+1][k],da=rows[i][k+2],db=rows[i+1][k+2];
    if(derivative)return density*(6*u*v*(b-a)+v*(1-3*u)*da+u*(3*u-2)*db);
    return a+(b-a)*u*u*(1+2*v)+u*v*(v*da-u*db);
  }
  const clock=P=>P<=blend ? launch(P) : sample(P,0);
  clock.speed=P=>P<=blend ? velocity(P) : sample(P,0,true);
  clock.phase=P=>sample(P,1);
  clock.seconds=P=>end+(clock.phase(P)-19*to)/spin;
  clock.rows=rows;
  clock.inverse=t=>{let lo=-.5,hi=1.5;for(let i=0;i<46;i++){const m=(lo+hi)/2;if(clock(m)<t)lo=m;else hi=m;}return (lo+hi)/2;};
  return clock;
})();
export function gravity(x,y) { const r=Math.hypot(x,y), k=-1/(r*(r-1)**2);return [k*x,k*y]; }
export function orbitStep(s,dt) {
  let [ax,ay]=gravity(s[0],s[1]);let vx=s[2]+ax*dt/2,vy=s[3]+ay*dt/2;
  const x=s[0]+vx*dt,y=s[1]+vy*dt;[ax,ay]=gravity(x,y);
  return [x,y,vx+ax*dt/2,vy+ay*dt/2];
}
// Exact central pair friction. An impulse on the line of centres conserves both momenta.
export function dissipativeImpulse(mi,mj,relative,gamma,w,dt) {
  const mu=mi*mj/(mi+mj),factor=Math.exp(-gamma*w*w*dt);
  return { impulse:mu*relative*(factor-1), heat:.5*mu*relative*relative*(1-factor*factor) };
}
function ordinate(a,i,b,j,u,v,d) {
  return (1+2*u)*v*v*a[i]+u*v*v*d*a[i+2]+u*u*(3-2*u)*b[j]-u*u*v*d*b[j+2];
}
export function hermite(a,b,t) {
  const d=b[0]-a[0],u=clamp((t-a[0])/Math.max(d,1e-12)),v=1-u;
  return [ordinate(a,1,b,1,u,v,d),ordinate(a,2,b,2,u,v,d)];
}
export function historyAt(h,t) {
  const N=h.length/6;let lo=0,hi=N-1;
  if(t<=h[0])return h.slice(0,6);if(t>=h[(N-1)*6])return h.slice((N-1)*6,N*6);
  while(hi-lo>1){const m=(lo+hi)>>1;if(h[m*6]<=t)lo=m;else hi=m;}
  // Use row offsets directly. The adaptive fitter probes these rows millions of times.
  const a=lo*6,b=hi*6,d=h[b]-h[a],u=(t-h[a])/d,v=1-u,w=clamp((t-h[a])/Math.max(d,1e-12));
  // Derivative of the same cubic, not an interpolated angular velocity.
  return [t,ordinate(h,a+1,h,b+1,w,1-w,d),ordinate(h,a+2,h,b+2,w,1-w,d),
    6*u*v*(h[b+1]-h[a+1])/d+(1-4*u+3*u*u)*h[a+3]+(3*u*u-2*u)*h[b+3],
    6*u*v*(h[b+2]-h[a+2])/d+(1-4*u+3*u*u)*h[a+4]+(3*u*u-2*u)*h[b+4],
    h[a+5]+(h[b+5]-h[a+5])*u];
}
export function fitHistory(h,duration,scale) {
  const bins=[],segments=[],error=ACCRETION.tolerance/Math.min(scale,62);
  // Extend the stationary pre-birth and absorbed state with zero derivative.
  const at=t=>{const q=historyAt(h,t);if(t<h[0]||t>h[h.length-6])return [t,q[1],q[2],0,0,q[5]];return q;};
  const fit=(a,b,depth)=>{
    // At capture the angular velocity changes abruptly. Sample closer
    // to each end of the affected intervals before accepting the fit.
    const fractions = Math.min(a[1],b[1]) < 3 ? [.125,.25,.5,.75,.875] : [.25,.5,.75];
    let worst=0;for(const f of fractions){const t=a[0]+(b[0]-a[0])*f,q=historyAt(h,t),p=hermite(a,b,t);worst=Math.max(worst,Math.hypot(p[0]*Math.cos(p[1])-q[1]*Math.cos(q[2]),p[0]*Math.sin(p[1])-q[1]*Math.sin(q[2])));}
    if(worst>error&&depth<8){const m=at((a[0]+b[0])/2);fit(a,m,depth+1);fit(m,b,depth+1);}
    // (The search in acOrbit is eight halvings: at that depth a segment is taken as it is.)
    else segments.push([a,b]);
  };
  let left=at(0);
  for(let k=0;k<ACCRETION.bins;k++) {
    const right=at(duration*(k+1)/ACCRETION.bins),start=segments.length;
    fit(left,right,0);bins.push([start,segments.length-start]);left=right;
  }
  return {bins,segments};
}
// Reuse the spatial hash and the pair coefficients across integration steps.
// Reverse insertion gives increasing shard indices within each cell. The nine
// buckets are distinct, and distant cells sharing a bucket fail the radius test.
function neighborPairs(x,y,alive,mass,halfStep,radius,frequencyAt) {
  // Keep the nominal kernel through the reference desktop population. Beyond
  // that, fixed-pixel stars keep adding shards to the same physical disc.
  // Limit the swept interaction width (N * h in 2D) so the denser swarm
  // doesn't dissipate past the 85% collection window before the final infall.
  const N=x.length, h=ACCRETION.h*Math.min(1,3300/N), stride=128, mask=stride*stride-1;
  const head=new Int32Array(mask+1),next=new Int32Array(N),cell=new Int32Array(N);
  const speeds2=new Float64Array(N);
  let pairs=new Float64Array(7*N*8);
  return () => {
    head.fill(-1);
    for(let i=N-1;i>=0;i--)if(alive[i]){
      const key=(Math.floor(x[i]/h)*stride+Math.floor(y[i]/h))&mask;
      cell[i]=key;next[i]=head[key];head[key]=i;
      const r=Math.hypot(x[i],y[i]),frequency=omega(r);
      radius[i]=r;frequencyAt[i]=frequency;speeds2[i]=r*r*frequency**2;
    }
    let count=0;
    for(let i=0;i<N;i++)if(alive[i]){
      const k=cell[i],mi=mass[i];
      // i is now at the head of its bucket. Leave only j > i for every search.
      head[k]=next[i];
      for(let a=k-stride;a<=k+stride;a+=stride)for(let b=a-1;b<=a+1;b++){
        for(let j=head[b&mask];j>=0;j=next[j]){
          const dx=x[i]-x[j],dy=y[i]-y[j];
          // Keep the original hypot decision around the cutoff, including roundoff.
          if(dx*dx+dy*dy>h*h*1.000001)continue;
          const d=Math.hypot(dx,dy);
          if(d<h&&d>1e-8){
            const w=1-d/h,mj=mass[j],mu=mi*mj/(mi+mj);
            const gamma=ACCRETION.gamma*Math.sqrt(frequencyAt[i]*frequencyAt[j]);
            const factor=Math.exp(-gamma*w*w*halfStep);
            const pressure=mu*ACCRETION.sound**2*(speeds2[i]+speeds2[j])/2/h*w*halfStep;
            if(count===pairs.length){
              const larger=new Float64Array(count*2);
              larger.set(pairs);pairs=larger;
            }
            pairs[count++]=i;pairs[count++]=j;pairs[count++]=dx/d;pairs[count++]=dy/d;
            pairs[count++]=mu;pairs[count++]=factor;pairs[count++]=pressure;
          }
        }
      }
    }
    return pairs.subarray(0,count);
  };
}
// Follow a broad cut from the inward face of the large mirror. Test the
// projected path while the worker still has its full unwrapped history.
// Prefer a long, face-on first turn that stays inside the portrait crop.
function mirrorTurn(plan, shard, index, h, duration, center, scale) {
  const mirror = plan.worlds.bodies.find(b => b.drop === 0), R = mirror.hitR * scale;
  if (!shard.facet || shard.world !== mirror.i || shard.absorbed) return;
  const [x0, y0] = shard.start, margin = .19 * R, inward = (shard.c[0]-x0)/R, out = Math.hypot(shard.c[0]-x0,shard.c[1]-y0)/R;
  if (out < .25 || Math.min(x0, plan.W - x0, y0, plan.H - y0) < margin) return;
  const seed = index * .618034 % 1;
  const c = Math.cos(TRACK.tilt), s = Math.sin(TRACK.tilt), squeeze = Math.cos(ACCRETION.inclination);
  let visible = 0, face = 0;
  for (let i = 6; i < h.length; i += 6) {
    const r = h[i+1] * scale, phi = h[i+2], turn = h[2] - phi;
    const x = r * Math.cos(phi), y = r * Math.sin(phi) * squeeze;
    const u = center[0] + c*x - s*y, v = center[1] + s*x + c*y;
    visible += clamp(Math.min(u, plan.W-u, v, plan.H-v) / margin);
    const age = bakeClock.inverse(h[i]/BAKE.rate) - shard.t0;
    const wobble = clamp(age / .024);
    const roll = shard.spin * TAU * .55 * age / shard.fly + (seed-.5) * 2.9 * wobble*wobble*(3-2*wobble);
    face += Math.abs(Math.cos(roll));
    if (turn < TAU) continue;
    const end = h[i] - (turn - TAU) / (h[i-4] - phi) * (h[i] - h[i-6]);
    const count = i/6;
    const score = 4 * visible/count + face/count + .46*inward + 2*shard.r/R;
    return { index, score, end: bakeClock.inverse(end/BAKE.rate) };
  }
}

// The disc from the debris of the worlds (worlds-plan.js makeSwarm): every piece starts where its world broke,
// when it did, with the velocity it was thrown out at. The clock is fixed, so the trigger is known: the
// disc is as collected as it will be by P BAKE.to, and nothing on any screen can fail to collect.
export async function prepareAccretion(plan,{dt=ACCRETION.dt,cancelled=()=>false,yieldEvery=80,onProgress,retainHistory=true}={}) {
  if(plan.accretion)return plan.accretion;
  const start=performance.now(),frame=trackFrame(plan.W,plan.H,plan.cardRect,0),center=frame.slice(0,2),scale=frame[2]/24;
  const shards=plan.swarm,N=shards.length,total=shards.reduce((a,s)=>a+s.mass,0),duration=BAKE.rate*bakeClock(BAKE.to);
  shards.forEach(s=>s.mass=.01*s.mass/total);
  const x=new Float64Array(N),y=new Float64Array(N),vx=new Float64Array(N),vy=new Float64Array(N),alive=new Uint8Array(N),born=new Float64Array(N),heat=new Float64Array(N),theta=new Float64Array(N),hist=Array.from({length:N},()=>[]);
  // The final radius of one step is the initial radius of the next.
  const radius=new Float64Array(N),cooling=1-Math.exp(-dt/12);
  let maxR=0,initialEnergy=0,initialL=0,time=0;
  for(let i=0;i<N;i++){
    const s=shards[i];
    x[i]=s.x;y[i]=s.y;vx[i]=s.vx;vy[i]=s.vy;born[i]=s.born;
    const r=Math.hypot(x[i],y[i]);radius[i]=r;maxR=Math.max(maxR,r);theta[i]=Math.atan2(y[i],x[i]);
    initialL+=s.mass*(x[i]*vy[i]-y[i]*vx[i]);
    initialEnergy+=s.mass*(.5*(vx[i]**2+vy[i]**2)+potential(Math.max(r,1.85)));
  }
  const saveEvery=4,steps=Math.round(duration/dt),trigger=steps*dt;
  let absorbedMass=0,absorbedL=0,dissipated=0,radiated=0,collectedCount=0,collectedMass=0,step=0;
  // Pieces are let go at different times. Grow histories by fixed pages instead of
  // repeatedly reallocating thousands of growing arrays. Keep full precision.
  const pageSize=128*6,used=new Uint32Array(N);
  const save=i=>{
    const r=radius[i],a=Math.atan2(y[i],x[i]);
    theta[i]+=Math.atan2(Math.sin(a-theta[i]),Math.cos(a-theta[i]));
    const pages=hist[i];
    let page=pages[pages.length-1],n=used[i];
    // An absorption or final save can coincide with a periodic sample.
    if(n && page[(n-6)%pageSize]===time)n-=6;
    const k=n%pageSize;
    if(!k && n===used[i])pages.push(page=new Float64Array(pageSize));
    page[k]=time;page[k+1]=r;page[k+2]=theta[i];
    page[k+3]=alive[i]?(x[i]*vx[i]+y[i]*vy[i])/r:0;
    page[k+4]=alive[i]?(x[i]*vy[i]-y[i]*vx[i])/(r*r):0;
    page[k+5]=heat[i];used[i]=n+6;
  };
  const mass=Float64Array.from(shards,s=>s.mass);
  const frequencyAt=new Float64Array(N),collectPairs=neighborPairs(x,y,alive,mass,dt*.5,radius,frequencyAt);
  const interact=(pairs,reverse)=>{
    // Positions stay fixed during the two pair sweeps. Share their expensive coefficients;
    // impulses and heat are still evaluated with each sweep's current relative velocity.
    for(let p=reverse?pairs.length-7:0;reverse?p>=0:p<pairs.length;p+=reverse?-7:7){
      const i=pairs[p],j=pairs[p+1],ex=pairs[p+2],ey=pairs[p+3],mu=pairs[p+4],factor=pairs[p+5];
      const mi=mass[i],mj=mass[j],rel=(vx[i]-vx[j])*ex+(vy[i]-vy[j])*ey;
      const J=mu*rel*(factor-1)+pairs[p+6],removed=.5*mu*rel*rel*(1-factor*factor);
      vx[i]+=J*ex/mi;vy[i]+=J*ey/mi;vx[j]-=J*ex/mj;vy[j]-=J*ey/mj;
      dissipated+=removed;heat[i]+=removed*.5;heat[j]+=removed*.5;
    }
  };
  while(step<steps){
    if(step%yieldEvery===0){
      if(cancelled())throw new Error('Accretion preparation cancelled');
      onProgress?.(.8*step/steps);
      await new Promise(r=>setTimeout(r,0));
    }
    for(let i=0;i<N;i++){
      if(!alive[i]&&!hist[i].length&&time>=born[i]){alive[i]=1;save(i);}
      if(!alive[i])continue;
      const r=radius[i];if(r<ACCRETION.absorb){alive[i]=0;shards[i].absorbed=time;absorbedMass+=mass[i];absorbedL+=mass[i]*(x[i]*vy[i]-y[i]*vx[i]);save(i);continue;}
      const g=-1/(r*(r-1)**2);vx[i]+=dt*.5*g*x[i];vy[i]+=dt*.5*g*y[i];
      x[i]+=dt*.5*vx[i];y[i]+=dt*.5*vy[i];
    }
    const pairs=collectPairs();interact(pairs,false);
    for(let i=0;i<N;i++)if(alive[i]){
      const r=radius[i];
      // Shocks in the gas damp radial excursions without torque. The
      // kinetic energy lost in this direction heats the same fragment.
      const vr=(x[i]*vx[i]+y[i]*vy[i])/r;
      const damp=Math.exp(-ACCRETION.radial*dt*frequencyAt[i]);
      const drag=(damp-1)*vr/r,work=.5*mass[i]*vr*vr*(1-damp*damp);
      vx[i]+=drag*x[i];vy[i]+=drag*y[i];
      dissipated+=work;heat[i]+=work;
    }
    interact(pairs,true);
    for(let i=0;i<N;i++)if(alive[i]){
      x[i]+=dt*.5*vx[i];y[i]+=dt*.5*vy[i];const r=Math.hypot(x[i],y[i]),g=-1/(r*Math.max(r-1,.5)**2);vx[i]+=dt*.5*g*x[i];vy[i]+=dt*.5*g*y[i];
      radius[i]=r;
      const cool=heat[i]*cooling;heat[i]-=cool;radiated+=cool;
    }
    step++;time=step*dt;
    if(step%saveEvery===0)for(let i=0;i<N;i++)if(alive[i])save(i);
  }
  // How much of it goes round in near circles within the disc by now (reported; tools/site checks it).
  for(let i=0;i<N;i++)if(alive[i]){const r=radius[i],vr=(x[i]*vx[i]+y[i]*vy[i])/r,vt=(x[i]*vy[i]-y[i]*vx[i])/r,vk=r*omega(r);
    if(.5*(vr*vr+vt*vt)+potential(r)<0&&r>=3.3&&r<=13&&Math.abs(vr)<.30*vk&&Math.abs(Math.abs(vt)-vk)<.30*vk){collectedCount++;collectedMass+=mass[i];}}
  // Organize only after the physical collection event. Ordered guiding radii avoid radial crossings.
  const order=shards.map((s,i)=>({s,i,r:radius[i]})).filter(a=>!a.s.absorbed).sort((a,b)=>a.r-b.r||a.i-b.i);
  order.forEach((a,k)=>{a.s.lane=clamp(Math.floor(k/order.length*8),0,7)+((k/order.length*8)%1-.5)*.5+(a.s.seed-.5)*.1/order.length;a.s.guideRadius=a.r;});
  // Only one contiguous trajectory is needed at a time during fitting.
  let scratch=new Float64Array(0), reflection;
  for(let i=0;i<N;i++){
    if (i % 32 === 0) onProgress?.(.8 + .15 * i / N);
    const s=shards[i];if(alive[i])save(i);
    const capacity=hist[i].length*pageSize;
    if(scratch.length<capacity)scratch=new Float64Array(capacity);
    hist[i].forEach((page,k)=>scratch.set(page,k*pageSize));
    hist[i]=null;
    const samples=scratch.subarray(0,used[i]);
    s.t1=s.absorbed?bakeClock.inverse(s.absorbed/BAKE.rate):1.105+.075*s.seed;
    s.fly=s.t1-s.t0;s.acFit=fitHistory(samples,trigger,scale);
    const turn=mirrorTurn(plan,s,i,samples,trigger,center,scale);
    if(turn && (!reflection || turn.score>reflection.score))reflection=turn;
    s.acFinal=Array.from(samples.subarray(-5));
    // Only numerical checks compare the fit against the full sample stream.
    if(retainHistory)s.acHistory=Array.from(samples);
  }
  const far=Math.max(...[[0,0],[plan.W,0],[0,plan.H],[plan.W,plan.H]].map(q=>Math.hypot(q[0]-center[0],q[1]-center[1])));
  // The dark that spreads from the hole as it opens, and the old sky drawn in along it (glsl/dew.js).
  const reach=far/.045,f=plan.field;
  plan.drain={reach,field:{...f,grid:f.grid.map((_,i)=>{const px=(i%f.cols)*f.cell,py=Math.floor(i/f.cols)*f.cell,dx=center[0]-px,dy=center[1]-py,d=Math.hypot(dx,dy)||1;return [dx/d,dy/d,.10,.55+d/reach+.10];})}};
  const stats={steps:step,maxR,dt,triggerTime:trigger,collectedCount:collectedCount/N,collectedMass:collectedMass/.01,discMass:.01,initialL,finalL:shards.reduce((v,s,i)=>v+(alive[i]?s.mass*(x[i]*vy[i]-y[i]*vx[i]):0),absorbedL),absorbedMass:absorbedMass/.01,absorbedL,dissipated,radiated,retainedHeat:heat.reduce((a,b)=>a+b,0),initialEnergy,prepareMs:performance.now()-start};
  return plan.accretion={center,scale,duration:trigger,stats,reflection};
}
// A full-size orbit can occupy over a million RGBA cells. Count first, then
// write directly into the transferable texture without a JS array per texel.
export function accretionCells(plan) {
  let count=DISC_CLOCK.count+plan.swarm.length*2;
  for(const s of plan.swarm)count+=s.acFit.bins.length+3*s.acFit.segments.length;
  return count;
}
export function packAccretion(plan,data,meta) {
  const ac=plan.accretion;
  for(const row of bakeClock.rows)data.set(row,4*meta++);
  data.set([meta,ac.duration,ac.scale,1],23*4);
  data.set([...ac.center,ACCRETION.bins,.86],24*4);
  let head=4*meta,off=head+8*plan.swarm.length;
  for(const s of plan.swarm){
    data[head]=off/4;
    const end=s.acFinal,{bins,segments}=s.acFit;
    data[head+1]=s.lane??0;data[head+2]=end[4]/s.mass;data[head+3]=s.t0;
    data[head+4]=end[0];data[head+5]=end[1];data[head+6]=end[2];data[head+7]=end[3];
    const base=off/4+bins.length;
    for(const b of bins){
      data[off]=base+b[0]*3;data[off+1]=b[1];off+=4;
    }
    for(const segment of segments){
      const a=segment[0],b=segment[1];
      data[off++]=a[0];data[off++]=b[0];data[off++]=a[1];data[off++]=a[2];
      data[off++]=a[3];data[off++]=a[4];data[off++]=b[1];data[off++]=b[2];
      data[off++]=b[3];data[off++]=b[4];data[off++]=a[5]/s.mass;data[off++]=b[5]/s.mass;
    }
    head+=8;
  }
  return off/4;
}
