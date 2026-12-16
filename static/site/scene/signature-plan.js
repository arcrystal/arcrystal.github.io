// Original “hello” lettering for the opening. Each stroke starts with
// an anchor. Subsequent rows are cubic Bézier segments in y-down order
// [first handle, second handle, next anchor].
const strokes = [
  [
    // Loop of the h
    [0,254],
    [121,206, 302,-18, 174,26],
    [116,46, 61,252, 26,374],
  ],
  [ // The shoulder of the h carries into the e and both l loops.
    [58,280],
    [145,162, 249,137, 206,240],
    [161,346, 217,349, 275,284],
    // e
    [438,219, 407,92, 325,190],
    [235,294, 308,370, 405,280],
    // ll
    [532,171, 673,14, 580,26],
    [496,45, 361,400, 519,294],
    [650,204, 837,-13, 727,8],
    [630,27, 539,398, 698,252],
    [750,203, 757,167, 784,150],
  ],
  [ // o and exit stroke
    [873,123],
    [770,114, 688,287, 793,275],
    [880,265, 918,100, 850,122],
    [778,143, 906,230, 1000,97],
  ],
  [[85,458], [262,392, 858,359, 961,249]],
];

// Tabulate distance once so a tight turn and a long stroke carry the
// same number of samples per unit of arc.
function trace([[x,y], ...curves]) {
  let length = 0;
  const points = [{x,y,s:0}];
  for (const [ax,ay,bx,by,cx,cy] of curves) {
    for (let i=1; i<=64; i++) {
      const t=i/64, u=1-t, prev=points.at(-1);
      const cubic = (p,a,b,c) => u*u*u*p + 3*u*t*(u*a+t*b) + t*t*t*c;
      const px=cubic(x,ax,bx,cx), py=cubic(y,ay,by,cy);
      length += Math.hypot(px-prev.x,py-prev.y);
      points.push({x:px,y:py,s:length});
    }
    x=cx;
    y=cy;
  }
  return {points,length,steps:2};
}

// Broad downstrokes, fine upstrokes. Ease the pressure off near each lift.
function pressure(stroke, angle, t, length) {
  if (t===0 || t===1) return 0;
  if (stroke===3) return 1.25 * Math.sin(Math.PI * t) ** .74;
  const nib = .52+1.31*Math.max(0,Math.sin(angle));
  return nib * Math.sin(.5*Math.PI * Math.min(1, Math.min(t,1-t) * length/82));
}

// RGBA = centre, tangent angle, relative nib width. Each lift is marked
// by two successive zero widths. Never interpolate across the gap.
export function signaturePlan(count=224) {
  if (!Number.isInteger(count) || count<strokes.length*3) throw RangeError('Need at least three samples per stroke');
  const paths=strokes.map(trace);
  // Begin with two endpoints and an interior sample for each stroke.
  // Subdivide the stroke with the longest distance between samples.
  for (let i=3*paths.length; i<count; i++) {
    const longest = paths.reduce((a,b) => a.length/a.steps >= b.length/b.steps ? a : b);
    longest.steps++;
  }
  const data=new Float32Array(4*count);
  let n=0, left=Infinity, right=-Infinity, top=Infinity, bottom=-Infinity;
  for (const [index,{steps,length,points}] of paths.entries()) {
    let k=1;
    for (let j=0; j<=steps; j++) {
      const t=j/steps, s=t*length;
      while (points[k].s<s) k++;
      const a=points[k-1], b=points[k], f=(s-a.s)/(b.s-a.s);
      const x=a.x+(b.x-a.x)*f, y=a.y+(b.y-a.y)*f;
      const angle=Math.atan2(b.y-a.y,b.x-a.x);
      data.set([x,y,angle,pressure(index,angle,t,length)], n);
      n+=4;
      left=Math.min(left,x);
      right=Math.max(right,x);
      top=Math.min(top,y);
      bottom=Math.max(bottom,y);
    }
  }
  for (let i=0; i<data.length; i+=4) {
    data[i]=(data[i]-.5*(left+right))/(right-left);
    data[i+1]=(data[i+1]-.5*(top+bottom))/(right-left);
  }
  return data;
}

// Touchdown, release and sideways bow of the following pen lift. The
// flourish is stored left to right but is written back under the word.
const gestures = [
  [.435, .476, -.024, -.008],
  [.486, .620,  .010, -.033],
  [.630, .667,  .032,  .008],
  [.680, .744],
];
const timings = new WeakMap();
let defaultPlan;

function measure(plan) {
  if (timings.has(plan)) return timings.get(plan);
  const paths=[];
  let first=0;
  for (const [start,end,bowX,bowY] of gestures) {
    let last=first+1;
    const time=[0];
    // Give the hand extra time to turn the nib around a tight loop.
    // Angle differences wrap at ±π, even in the middle of a stroke.
    for (;last<plan.length/4;last++) {
      const k=4*last, angle=plan[k+2]-plan[k-2];
      const turn=Math.abs(Math.atan2(Math.sin(angle),Math.cos(angle)));
      const chord=Math.hypot(plan[k]-plan[k-4],plan[k+1]-plan[k-3]);
      time.push(time.at(-1)+chord+.014*turn);
      if (!plan[k+3]) break;
    }
    paths.push({first,last,start,end,bowX,bowY,time});
    first=last+1;
  }
  timings.set(plan,paths);
  return paths;
}

// Same cubic Hermite centreline as signAt in the shader, plus its
// derivative for the normal on each side of the SVG stroke.
function section(plan,i,t) {
  const k=4*i, x=plan[k], y=plan[k+1], a=plan[k+2], b=plan[k+6];
  const dx=plan[k+4]-x, dy=plan[k+5]-y, s=Math.hypot(dx,dy);
  const ax=s*Math.cos(a), ay=s*Math.sin(a), bx=s*Math.cos(b), by=s*Math.sin(b);
  const u=1-t, f=t*t*(3-2*t), g=t*u*u, h=-t*t*u;
  const df=6*t*u, dg=u*(1-3*t), dh=t*(3*t-2);
  return [x+f*dx+g*ax+h*bx, y+f*dy+g*ay+h*by,
    df*dx+dg*ax+dh*bx, df*dy+dg*ay+dh*by];
}

function penIndex({first,time},t,ramp) {
  // Integrate a smooth acceleration and release, with a long cruise
  // through the connected letters. Mirror this for the return stroke.
  const u=Math.min(t,1-t);
  const travel=(u<ramp ? u*(u/ramp)**2*(1-.5*u/ramp) : u-.5*ramp)/(1-ramp);
  const target=(t<.5 ? travel : 1-travel)*time.at(-1);
  let lo=0, hi=time.length-1;
  while (hi-lo>1) {
    const mid=(lo+hi)>>1;
    if (time[mid]<target) lo=mid;
    else hi=mid;
  }
  // Match speed across sample boundaries with monotone Hermite slopes.
  const dt=time[hi]-time[lo], f=(target-time[lo])/dt;
  const a=lo ? 2*dt/(time[hi]-time[lo-1]) : 1;
  const b=hi<time.length-1 ? 2*dt/(time[hi+1]-time[lo]) : 1;
  return first+lo+f*f*(3-2*f)+f*(1-f)*((1-f)*a-f*b);
}

// [tip x, tip y, fractional sample in the pen texture, height above page].
export function penPose(p,plan=defaultPlan??=signaturePlan()) {
  const paths=measure(plan), underline=paths.at(-1);
  if (p<=paths[0].start || p>=underline.end) {
    const i=p<=paths[0].start ? 0 : underline.first;
    return [plan[4*i],plan[4*i+1],i,0];
  }
  let stroke=0;
  while (stroke+1<paths.length && p>=paths[stroke+1].start) stroke++;
  const path=paths[stroke];
  const {last,start,end,bowX,bowY}=path;
  if (p>end) {
    // Lift off without uncovering any ink at the next touchdown.
    const next=paths[stroke+1];
    const a=4*last, b=4*(next===underline ? next.last : next.first);
    const t=(p-end)/(next.start-end), f=t*t*(3-2*t), lift=4*f*(1-f);
    return [plan[a]*(1-f)+plan[b]*f+bowX*lift,
      plan[a+1]*(1-f)+plan[b+1]*f+bowY*lift,last,lift];
  }
  const t=(p-start)/(end-start);
  const index=penIndex(path,path===underline ? 1-t : t, .005/(end-start));
  const i=Math.min(last-1,Math.floor(index));
  const [x,y]=section(plan,i,index-i);
  return [x,y,index,0];
}

// Four consistently wound, tapered silhouettes for a nonzero fill. At
// crossings the ink overlaps without punching a hole in the other stroke.
export function signatureOutline(plan=defaultPlan??=signaturePlan()) {
  const point=(x,y)=>`${(500+1000*x).toFixed(2)},${(250+1000*y).toFixed(2)}`;
  return measure(plan).map(({first,last})=>{
    const left=[], right=[];
    for (let i=first;i<last;i++) {
      const k=4*i;
      for (let j=0;j<4;j++) {
        const t=j/4, [x,y,dx,dy]=section(plan,i,t);
        const radius=.009*((1-t)*plan[k+3]+t*plan[k+7]);
        const scale=radius/Math.hypot(dx,dy);
        left.push(point(x-dy*scale,y+dx*scale));
        if (radius) right.push(point(x+dy*scale,y-dx*scale));
      }
    }
    const tip=point(plan[4*last],plan[4*last+1]);
    return `M${left.join(' ')} ${tip} ${right.reverse().join(' ')}Z`;
  }).join('');
}

// Keep pen order for the trace. A second row assigns the fragments
// destinations in left-to-right order, without connecting across lifts.
export function signatureTexture(count) {
  const pen=signaturePlan(count);
  const centres=Array.from({length:count},(_,i)=>{
    const j=Math.min(i+1,count-1);
    const span=pen[4*i+3]+pen[4*j+3]>0;
    return {i,x:span ? (pen[4*i]+pen[4*j])*.5 : pen[4*i]};
  });
  const data=new Float32Array(8*count);
  data.set(pen);
  // Expand just the opening loop of the h across all the warps. These
  // are positions on the actual stroke, prior to its first pen lift.
  let lift=1;
  while(lift<count-1 && pen[4*lift+3]>0) lift++;
  for(let i=0;i<count;i++){
    const s=i*lift/(count-1),j=Math.min(lift-1,Math.floor(s));
    for(let axis=0;axis<2;axis++){
      const a=pen[4*j+axis], b=pen[4*(j+1)+axis];
      data[4*(count+i)+2+axis]=a+(b-a)*(s-j);
    }
  }
  centres.sort((a,b)=>a.x-b.x).forEach(({i},rank)=>{
    data[4*(count+i)]=rank;
    // The fibres use the forward order. The heading's flecks need to
    // find the source stroke from their own horizontal rank.
    data[4*(count+rank)+1]=i;
  });
  return data;
}
