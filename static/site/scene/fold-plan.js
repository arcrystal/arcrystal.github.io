// The grid creases along the shoreline, the near roofs and the far bank.
import {descent,step} from './fit-plan.js';
import {bostonLines} from './boston-profile.js';
import {hz,steps,portrait} from './roll-steps.js';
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
export const takeoff=12.9, ridgeTip=[.095,-.86];
const roll=[
  [1.2,...plotTrace.at(-1)],
  [1.6,.4367,.1608],[2,.3258,.3294],[2.4,.2902,.4231],[2.8,.2011,.3434],
  [3.2,.2139,.3346],[3.6,.225,.3958],[4,.22314,.48152],[4.2,.22472,.4923],
  // Stay on the outward-facing ridge as the grid turns inside out.
  [4.4,.23426,.49613],[4.6,.23163,.51226],[4.8,.19536,.54948],
  [5.1,.20026,.50455],[5.4,.2674,.52168],[5.6,.25847,.50722],
  // Climb the advancing wave and surf across its lip.
  [5.95,.18688,.43379],[6.25,.12911,.35483],[6.6,.079,.3557],
  [6.95,.0958,.1837],[7.25,.0617,.0321],[7.5,.009,-.103],[7.8,-.0442,-.265],
  [8.1,-.0861,-.4265],[8.45,-.1248,-.5968],[8.71,-.1318,-.6212],
  // Skirt the interference troughs on the near face of the wave.
  [8.86,-.1184,-.6292],[8.95,-.1136,-.6511],[9.06,-.1134,-.6803],
  [9.2,-.0825,-.6431],[9.34,-.0406,-.503],[9.53,.0513,-.4018],[9.7,.0864,-.2653],
  // Bank into the spiral and roll up its last sunlit ridge.
  [9.88,.0024,-.2529],[10.08,-.0043,-.2537],[10.27,.1449,-.2509],
  [10.72,-.0041,-.5491],[11.42,.0457,-.0075],
  // Follow the near lip down into the pocket that tosses the sun.
  [11.64,.06896,-.21218],[11.88,.06927,-.36647],[12.06,.0443,-.67315],
  [12.24,.04871,-.82201],[12.46,.04116,-.8729],[12.63,.06227,-.89129],
  [12.79,.089,-.862],[takeoff,...ridgeTip],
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

// Integrate arc lengths measured on the folded surface in its tangent
// frame. The GPU supplies the frame itself as the sheet turns. Keeping
// rotations at fixed times makes every seek independent of scroll speed.
const rotations=[[0,0,0,1]];
const tail=steps.length-portrait.length;
let lastPhone;
function rollTo(q,index,phone,part=1){
  const j=2*index;
  let dx=steps[j],dy=steps[j+1];
  if(j>=tail){
    dx+=phone*(portrait[j-tail]-dx);
    dy+=phone*(portrait[j-tail+1]-dy);
  }
  const length=Math.hypot(dx,dy);
  if(!length)return q;
  // Quaternion about the axis perpendicular to travel, in the grid.
  const angle=part*length*1e-5/(2*ballRadius),k=Math.sin(angle)/length;
  const x=-dy*k,y=dx*k,w=Math.cos(angle);
  const [a,b,z,r]=q;
  return [w*a+x*r+y*z,w*b+y*r-x*z,w*z+x*b-y*a,w*r-x*a-y*b];
}
export function ballRotation(t,phone=0){
  // Only the closing shell changes size with the aspect ratio.
  if(phone!==lastPhone){
    rotations.length=Math.min(rotations.length,1+tail/2);
    lastPhone=phone;
  }
  const frame=Math.min(t*hz,steps.length/2);
  const i=Math.floor(frame);
  while(rotations.length<=i){
    const j=rotations.length-1;
    rotations.push(rollTo(rotations[j],j,phone));
  }
  return i===frame?rotations[i]:rollTo(rotations[i],i,phone,frame-i);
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
