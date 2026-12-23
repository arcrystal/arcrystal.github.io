// The grid creases along the shoreline, the near roofs and the far bank.
import {descent,step} from './fit-plan.js';
import {bostonLines} from './boston-profile.js';
import {stretch} from '../lerp.js';

export const columns=649, rows=144;

// Sample the two architectural contours at the spacing of the engraving.
// Extend the street past the print for wide screens.
export function facades(){
  const lines=bostonLines(), data=new Float32Array(2*columns*8);
  // The two-unit silhouette sampling rounds the rooftop aerials into
  // a spire. Keep the setbacks and recover the distinct masts of the Pru.
  for(let x=472;x<=510;x+=2){
    let y=83;
    if(x===476)y=60;
    if(x===488||x===492)y=45;
    if(x===490)y=19;
    if(x===502)y=66;
    lines[24][x/2]=y;
  }
  const near=[272,310,350,390,430,458,502,532,572,610,638,680,720,764];
  const far=[162,206,234,272,292,322,386,412,420,456,522,538,546,568,588,618,650,678,700,744,780,806,822,856,866];
  const random=i=>.5+.5*Math.sin(i*174.6157+Math.cos(i*73.41)*583.18);
  function panel(x,front){
    const block=front?27:39, j=Math.floor((x+783)/block);
    let h=328-lines[front?29:24][x/2],u,id;
    if(!(h>(front?20:45))){
      h=front?21+37*random(j+23):40+74*random(j);
      u=(x+783)/block-j;
      id=random(j+7);
    }else{
      const edges=front?near:far;
      const i=edges.findIndex(b=>b>x);
      const l=edges[i-1]??0,r=edges[i]??1000;
      u=(x-l)/(r-l);
      id=random(l);
    }
    const side=Math.max(0,(x<550?u:1-u)-.77)/.23;
    if(!front && x>=322 && x<=410)
      return [x,h,-.072-Math.max(0,x-386)*.0024,.28];
    if(!front && x>=456 && x<=536)
      return [x,h,-.048-Math.max(0,x-516)*.0031,.46];
    const depth=front ? .19+.038*id-.024*side : -.09+.056*id-.047*side;
    return [x,h,depth,id];
  }
  for(let i=0;i<columns;i++){
    const x=i*2-148;
    const pair=[...panel(x,false),...panel(x,true)];
    data.set(pair,i*16);
    data.set(pair,i*16+8);
  }
  return data;
}

// Give the fast outer lip a quarter second of the slower fan's travel.
// The camera, the mesh and its moving light all use this clock. Its speed
// and acceleration match the incoming wave and outgoing skyline exactly.
export function foldTime(t){
  const roll=stretch(t,9.02,9.67,10.51,11.27);
  const fan=stretch(t,11.27,11.97,12.53,13.64);
  return t-.25*(roll-fan);
}

// Material coordinates, before the fold. Follow the same 33 points as
// the plotted line, then roll out of the well with zero initial speed.
export const plotTrace=descent().filter((_,i)=>i%8===0).map(([x,y])=>[(x+.38)/1.125,y/.9]);
export const ballRadius=.042, rulesEnd=1.47, ballEnd=14.14;
const roll=[
  [1.2,...plotTrace.at(-1)],
  [1.6,.4367,.1608],[2,.3258,.3294],[2.4,.2902,.4231],[2.8,.2011,.3434],
  [3.2,.2139,.3346],[3.6,.225,.3958],[4,.215,.4705],[4.4,.1558,.4798],
  [4.8,.0808,.1957],[5.2,.0658,.0313],
  // Climb the back of the advancing wave and surf across its lip.
  [5.6,.0196,.2334],[5.95,.0229,.3117],[6.25,.0376,.3649],[6.6,.0692,.3339],
  [6.95,.0966,.2442],[7.25,.0781,.1198],[7.5,.0568,.0015],[7.8,.0277,-.1558],
  [8.1,.0171,-.2834],[8.45,.0521,-.2595],[8.86,.061,-.2224],[9.2,.0648,-.2383],
  // Bank into the spiral and roll up its last sunlit ridge.
  [9.53,.0933,-.0977],[9.88,.1214,-.0102],[10.27,.1615,.0448],
  [10.72,-.0111,-.1568],[11.42,.0457,-.0075],[12.14,.47,-.14],[12.76,.24,-.14],
  [13.2,.195,-.018],
];
export function ballAt(t){
  if(t<roll[0][0]){
    const j=32*step(.14,1.2,t),i=Math.min(31,Math.floor(j));
    return plotTrace[i].map((v,k)=>v+(plotTrace[i+1][k]-v)*(j-i));
  }
  // Cubic Hermite interpolation with tangents in units per second.
  let i=0;
  while(i<roll.length-2 && t>roll[i+1][0])i++;
  const a=roll[i],b=roll[i+1],prev=roll[i-1],next=roll[i+2];
  const span=b[0]-a[0],u=Math.min(1,(t-a[0])/span);
  return [1,2].map(k=>{
    const left=prev?(b[k]-prev[k])/(b[0]-prev[0]):0;
    const right=next?(next[k]-a[k])/(next[0]-a[0]):0;
    return a[k]+(b[k]-a[k])*u*u*(3-2*u)+span*u*(1-u)*(left*(1-u)-right*u);
  });
}

// Roll without slipping in the unwrapped grid. Store the orientation
// along the path, never in playback order, so seeks have no history.
const hz=30;
const rotations=[[0,0,0,1]];
function rollTo(q,a,b){
  const dx=1.53*(b[0]-a[0]),dy=b[1]-a[1],length=Math.hypot(dx,dy);
  if(!length)return q;
  // Quaternion for an arc of length/radius about the transverse axis.
  const angle=length/(2*ballRadius),k=Math.sin(angle)/length;
  const x=-dy*k,y=dx*k,w=Math.cos(angle);
  const [i,j,z,r]=q;
  return [w*i+x*r+y*z,w*j+y*r-x*z,w*z+x*j-y*i,w*r-x*i-y*j];
}
for(let i=1;i<=roll.at(-1)[0]*hz;i++)
  rotations.push(rollTo(rotations[i-1],ballAt((i-1)/hz),ballAt(i/hz)));
export function ballRotation(t,bead){
  const i=Math.min(rotations.length-1,Math.floor(t*hz));
  return rollTo(rotations[i],ballAt(i/hz),bead);
}

// Follow the travelling bend from the oblique print to a head-on view.
export function foldPose(seconds,aspect){
  // Round both ends of each move without increasing its peak speed.
  const s=(a,b)=>stretch((seconds-a)/(b-a),0,1/3,2/3,1);
  const phone=1-step(.48,1.32,aspect);
  const open=s(7.78,9.91), curl=s(9.56,11.4), bloom=s(11.4,12.72);
  const shore=s(12.66,14.46), river=s(13.75,15.05), rise=s(13.21,15.6);
  // Rotate toward the skyline on one arc, easing from the printed
  // plate to a grazing angle on the wave. Never retrace the dolly.
  const pitch=.523598776-.25*s(1.31,7.76)-.20*s(9.56,14.46);
  const yaw=Math.atan(.75)*(1-s(4.04,14.46));
  const c=Math.cos(pitch),d=Math.sin(pitch),sa=Math.sin(yaw),ca=Math.cos(yaw);
  const forward=[sa*c,-d,-ca*c],right=[ca,0,sa],up=[d*sa,c,-ca*d];
  const radius=3.-.32*s(1.39,7.72)-.06*s(7.5,15.45);
  const wide=1-.32*phone;
  const focal=(1.52+.12*s(3.6,14.46))*wide;
  const center=-.005*s(1.39,14.46);
  const eye=forward.map((v,i)=>-radius*v+(i===1?center:0));
  return {eye,forward,right,up,focal,phone,open,curl,bloom,shore,river,rise,bead:ballAt(seconds)};
}
