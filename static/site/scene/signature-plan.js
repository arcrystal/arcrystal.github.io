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
  centres.sort((a,b)=>a.x-b.x).forEach(({i},rank)=>{
    data[4*(count+i)]=rank;
    // The fibres use the forward order. The heading's flecks need to
    // find the source stroke from their own horizontal rank.
    data[4*(count+rank)+1]=i;
  });
  return data;
}
