// The grid creases along the shoreline, the near roofs and the far bank.
import {descent,step} from './fit-plan.js';
import {bostonLines} from './boston-profile.js';
import {hz,steps,portrait} from './roll-steps.js';
import {clamp01,stretch} from '../lerp.js';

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

// Give the fast outer lip .39 seconds of the slower fan's travel.
// The camera, the mesh and its moving light all use this clock. Its speed
// and acceleration match the incoming wave and outgoing skyline exactly.
export function foldTime(t){
  const roll=stretch(t,8.23,8.88,10.94,11.63);
  const fan=stretch(t,11.63,12.3,13.47,14.43);
  return t-.39*(roll-fan);
}

// Material coordinates, before the fold. Follow the same 33 points as
// the plotted line, then roll out of the well with zero initial speed.
export const plotTrace=descent().filter((_,i)=>i%8===0).map(([x,y])=>[(x+.38)/1.125,y/.9]);
export const ballRadius=.049, rulesEnd=1.47, ballEnd=14.14;
export const takeoff=12.9, ridgeTip=[.095,-.86], traceEnd=takeoff+.33;
// A uniform cubic B-spline in the grid's own coordinates. Fit the route
// to the *projected* contact, including the sphere's changing normal.
// Three copies start it at rest. Collinear end points hand the exact
// tangent of the last span to the launch, with no extra easing.
const well=plotTrace.at(-1);
const run=.0562957;
const roll=[
  well,well,well,
  // Drop out of the well, bank to the left and dive across the throat.
  [ .361056, .097973],[ .339379, .169333],[ .299684, .199645],
  [ .267414, .166700],[ .235455, .119061],[ .205860, .096759],
  [ .174245, .126225],[ .177852, .189394],[ .190247, .251508],
  [ .204355, .305008],[ .216539, .353169],[ .230293, .396525],
  [ .230254, .430398],[ .228845, .457628],[ .228455, .478044],
  [ .224178, .499224],[ .214072, .517807],[ .199248, .513874],
  // Run along the far rim, then cut back under the rising wave.
  [ .177049, .481754],[ .178328, .500131],[ .192383, .529378],
  [ .196483, .580476],[ .199500, .631049],[ .215032, .658054],
  [ .227282, .638374],[ .188897, .601091],[ .112787, .536361],
  [ .020550, .474848],[-.052535, .418781],[-.077889, .385337],
  [-.053393, .318304],[-.007106, .211377],[ .015595, .085485],
  // Cross the crest diagonally and round the bottom of the trough.
  [ .033394,-.011991],[ .054530,-.099884],[ .055450,-.178684],
  [ .036763,-.254301],[-.005258,-.316810],[-.071848,-.389210],
  [-.130302,-.471382],[-.178466,-.545148],[-.218527,-.601899],
  [-.246910,-.650341],[-.247614,-.665077],[-.215471,-.603877],
  // Climb the right wall and turn inside the lip of the coil.
  [-.175789,-.632770],[-.116351,-.632792],[-.036632,-.613898],
  [ .098882,-.491078],[ .156588,-.436204],[ .208936,-.373709],
  [ .203631,-.315410],[ .148398,-.312971],[ .081233,-.333457],
  [ .011696,-.408865],[-.018113,-.444402],[-.039989,-.442165],
  [-.052853,-.427301],[-.058062,-.420161],[-.078452,-.434272],
  // Travel out along the opening fan to meet the kick of the ridge.
  [-.084383,-.521488],[-.092389,-.589559],[-.104651,-.686881],
  [-.111193,-.767975],[-.069887,-.837711],[-.011286,-.852909],
  [ridgeTip[0]-run,ridgeTip[1]],
  ridgeTip,
  [ridgeTip[0]+run,ridgeTip[1]],
];
export const launchSpeed=run*(roll.length-3)/(takeoff-1.2);
// A second spline carries the grid through the turning folds. Its two
// components are independent shifts along the material's row and column.
const still=[0,0];
const current=[
  still,still,still,
  [ .13628, .00867],[ .08735,-.05297],[ .06363, .20524],
  [ .02722, .31430],[ .00201, .37432],[-.02396, .34951],
  [-.03696, .26776],[ .05613, .45206],[ .17229, .43876],
  [ .03163, .20956],[ .05291, .19811],[ .11330, .11576],
  [ .07735, .04273],[ .07933,-.06078],[ .03025,-.25817],
  [ .01680,-.42261],[ .09253, .04339],[ .19415, .04560],
  [ .34803, .50267],[ .21869, .37509],[ .13924,-.16204],
  [ .03775,-.22863],[-.07413,-.09575],[-.12777,-.08015],
  still,still,still,
];
function spline(points,p){
  const end=points.length-3, f=end*clamp01(p);
  const i=Math.min(end-1,Math.floor(f)), a=f-i,b=1-a;
  const w0=b*b*b/6,w1=(4-6*a*a+3*a*a*a)/6,w2=(4-6*b*b+3*b*b*b)/6,w3=a*a*a/6;
  return points[i].map((v,k)=>w0*v+w1*points[i+1][k]+w2*points[i+2][k]+w3*points[i+3][k]);
}
function descentAt(t){
  const j=32*step(.14,1.2,t),i=Math.min(31,Math.floor(j));
  return plotTrace[i].map((v,k)=>v+(plotTrace[i+1][k]-v)*(j-i));
}
// Shift in atanh coordinates. tanh bounds each component below one,
// keeping the map monotone without pinning a patch beneath the ball.
function flowAt(t){
  if(t<=1.5 || t>=takeoff)return still;
  return spline(current,(t-1.5)/(takeoff-1.5)).map(Math.tanh);
}
// Invert the sheet's fractional linear map to get the actual point
// of contact in the moving grid. This is also the path used for spin.
export function ballAt(t,flow=flowAt(t)){
  if(t<1.2)return descentAt(t);
  const [x,y]=spline(roll,(t-1.2)/(takeoff-1.2));
  return [(x-flow[0])/(1-flow[0]*x),(y-flow[1])/(1-flow[1]*y)];
}
// Six previous contacts, in cloth coordinates. Sample by cue instead
// of keeping frame history so reversing or skipping cannot leave a mark.
export function ballTrace(t,out){
  if(t<=rulesEnd || t>=traceEnd)return false;
  for(let i=0;i<6;i++)out.set(ballAt(t-.114*(i+1)),2*i);
  return true;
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
  const s=(a,b)=>clamp01(stretch((seconds-a)/(b-a),0,1/3,2/3,1));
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
  // Give the full-width traverse room on very tall phones, easing
  // into the same final lens before the train reaches midspan.
  const wide=1-.32*phone-.11*(1-step(.365,.47,aspect))*(1-s(10.3,14.46));
  const focal=(1.52+.12*s(3.6,14.46))*wide;
  const center=-.005*s(1.39,14.46);
  const eye=forward.map((v,i)=>-radius*v+(i===1?center:0));
  // A small off-axis shift keeps the outside banks in frame on phones.
  // Use the same lens for the sphere, its shadow and every grid vertex.
  const arc=(a,b,c)=>step(a,b,seconds)*(1-step(b,c,seconds));
  const pan=phone*(.052*arc(2.62,3.5,4.13)-.078*arc(4.13,5,5.87)
    -.023*arc(6.86,7.56,8.33)-.039*arc(9.24,9.89,10.52)+.061*arc(10.33,11.07,12.09));
  const flow=flowAt(seconds);
  return {eye,forward,right,up,focal,phone,open,curl,bloom,shore,river,rise,pan,flow,bead:ballAt(seconds,flow)};
}
