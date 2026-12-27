// The grid creases along the shoreline, the near roofs and the far bank.
import {descent,step} from './fit-plan.js';
import {bostonLines} from './boston-profile.js';
import {hz,steps} from './roll-steps.js';
import {clamp01,stretch} from '../lerp.js';

export const columns=649, rows=144;
// The grid and all four edges stay continuous from the print to the river.
export const sheetStrips=t=>rows+(t>1.06 && t<13.58 ? 4 : 0);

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

// A single reversible clock for the ball, the steel and the camera.
export function foldTime(t){
  const roll=stretch(t,8.23,8.88,10.94,11.63);
  const launch=stretch(t,11.63,12.3,13.47,14.43);
  return t-.39*(roll-launch);
}

// Material coordinates, before the fold. Follow the same 33 points as
// the plotted line, then roll out of the well with zero initial speed.
export const plotTrace=descent().filter((_,i)=>i%8===0).map(([x,y])=>[(x+.38)/1.125,y/.9]);
export const ballRadius=.049, rulesEnd=1.47, ballEnd=14.14;
export const crest=7.4, airtime=1.1, traceStep=.114;
export const trough=9.05, takeoff=12.9, traceEnd=takeoff+.33;
// Ground coordinates are measured along the sheet. X runs across it,
// Z towards the viewer. One unit of travel stays one unit after bending.
export const sheetSize=[1.53,1.02],tip=[.052,.232,.43];
const uv=([x,z])=>[x/sheetSize[0],-z/sheetSize[1]];
export const ridgeTip=uv([tip[0],tip[2]]);
const well=plotTrace.at(-1);
const run=.193;
const roll=[
  well,well,well,
  // Load the near bank, turn once around the left shoulder and leave
  // the curve on its tangent before the ball can complete a circle.
  ...[[.528,.16],[.339,.347],[.027,.486],[-.327,.505],[-.618,.373],
    [-.718,.121],[-.604,-.170],[-.34,-.391],[-.033,-.526],
    // Climb the long far bank. Sail over the high point and accelerate
    // down the face, carrying speed through the foreground turn.
    [.232,-.641],[.441,-.691],[.589,-.616],[.612,-.39],
    [.481,-.122],[.221,.106],[-.078,.304],[-.388,.471],
    // Sweep round the inside before the lip lifts into sunlight.
    [-.577,.352],[-.60,.104],[-.472,-.18],[-.347,-.207],
    [-.233,.081],[tip[0]-run,tip[2]],[tip[0],tip[2]],[tip[0]+run,tip[2]],
  ].map(uv),
];
export const launchSpeed=run*(roll.length-3)/(sheetSize[0]*(takeoff-1.2));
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
export function ballAt(t){
  if(t<1.2)return descentAt(t);
  return spline(roll,(t-1.2)/(takeoff-1.2));
}
// Six previous contacts, in material coordinates. Sample by cue instead
// of keeping frame history so reversing or skipping cannot leave a mark.
export function ballTrace(t,out){
  if(t<=rulesEnd || t>=traceEnd)return false;
  for(let i=0;i<6;i++)out.set(ballAt(t-traceStep*(i+1)),2*i);
  return true;
}

// Integrate arc lengths measured on the folded surface in its tangent
// frame. The GPU supplies the frame itself as the sheet turns. Keeping
// rotations at fixed times makes every seek independent of scroll speed.
const rotations=[[0,0,0,1]];
function rollTo(q,index,part=1){
  // Carry the last rolling speed across the gap. On the downslope
  // the landing takes up the difference over the next few contacts.
  const first=Math.round((crest-airtime/2)*hz)-1;
  const coasting=index>first ? 1-step(crest+airtime/2-.08,crest+airtime/2+.2,index/hz) : 0;
  const dx=steps[2*index]*(1-coasting)+steps[2*first]*coasting;
  const dy=steps[2*index+1]*(1-coasting)+steps[2*first+1]*coasting;
  const length=Math.hypot(dx,dy);
  if(!length)return q;
  // Quaternion about the axis perpendicular to travel, in the grid.
  const angle=part*length*1e-5/(2*ballRadius),k=Math.sin(angle)/length;
  const x=-dy*k,y=dx*k,w=Math.cos(angle);
  const [a,b,z,r]=q;
  return [w*a+x*r+y*z,w*b+y*r-x*z,w*z+x*b-y*a,w*r-x*a-y*b];
}
export function ballRotation(t){
  const frame=Math.min(t*hz,steps.length/2);
  const i=Math.floor(frame);
  while(rotations.length<=i){
    const j=rotations.length-1;
    rotations.push(rollTo(rotations[j],j));
  }
  // Free of the ramp, the sphere keeps the angular velocity of the
  // last contact. Its gold inlay remains visible in the first sunlight.
  if(t>takeoff)return rollTo(rotations[i],i-1,(t-takeoff)*hz);
  return i===frame?rotations[i]:rollTo(rotations[i],i,frame-i);
}

// Each bank is a travelling profile swept out by straight generators.
// The generators can fan out to a virtual apex *outside* the sheet.
// Only the camera depends on aspect ratio. Measure in material units.
export const launchBend=-.553, launchAngle=.055;
const endBank=[launchAngle,0,launchBend,0,0,0,0];
const entry=[-.46,.18,.25,.07,.18,-.23,.06];
const banks=[
  // direction, fan, base curvature, tilt, primary amplitude, phase, overtone
  entry,entry,entry,
  [-.54,.29,.41,.033,.33,-.39,.138],
  [-.21,.22,.43,-.084,.49,.02,.21],
  [.29,-.14,.30,-.135,.49,.49,.21],
  [.33,-.34,.10,-.005,.36,-.46,.156],
  [-.30,-.22,.16,.14,.61,-.30,.117],
  [-.57,.16,.21,.146,.73,.01,.133],
  [-.23,.33,.26,.034,.48,.26,.153],
  [.48,.15,.28,-.08,.51,1.02,.26],
  [.36,-.26,.26,-.16,.39,1.83,.217],
  endBank,endBank,endBank,
];

// Integrate a curve on a cone using its tangent T and generator G.
// C'=T, G'=fan*T and T'=-fan*G+curvature*(G cross T). The frame
// stays orthonormal. With no fan this reduces to bending a flat strip.
// Store position and derivative at each knot for cubic interpolation
// by both the mesh and the ball. This runs once per frame.
export const segments=48, spacing=.1;
export function sheetBend(t){
  const [angle,fan,base,tilt,amp,phase,echo]=spline(banks,(t-1)/(takeoff-1));
  const phase2=1.85*t-5.75;
  const freq=3.36+1.51*step(2.6,5.8,t)-.64*step(5.8,7.35,t)+1.37*step(8.38,11.3,t);
  const harmonic=8.1+1.3*step(6.4,10.64,t);
  const sweep=.78*Math.cos(.84*t-.5);
  // Position along the unrolled bank. The loaded turn sends a ridge
  // across the grid. Its reflection reaches the ball on the downslope,
  // broadens beneath it, and lifts the last arch into the horizon.
  const ridge=-.57+1.585*stretch(t,3.5,4.5,5.8,6.69)
    -1.60*stretch(t,6.69,7.75,9.5,10.88)+.585*step(10.88,takeoff,t);
  // Add the derivative of a bell to the heading, never displace the
  // grid vertically after bending. Its arc lengths remain unchanged.
  const width=.238+.17*step(8.1,10.9,t);
  const power=step(3.15,4.55,t)*(.36-.237*step(5.94,7.36,t)
    -.287*step(7.53,8.32,t)+.385*step(8.35,10.56,t))*(1-step(10.7,12.52,t));
  const u0=-ridge/width;
  const heading=tilt+amp*Math.sin(phase)+echo*Math.sin(phase2)-power*u0*Math.exp(-.5*u0*u0);
  const bend=u=>{
    const q=(u-ridge)/width;
    return power/width*(q*q-1)*Math.exp(-.5*q*q);
  };
  // As the ridge returns, let the far corner relax behind the crest.
  // Keep open sky beyond the landing until the load reaches the trough.
  const settle=.99*step(6.03,6.83,t)*(1-step(7.92,9.46,t));
  const curvature=u=>(1-settle*step(.94,1.22,u))*(base+(freq+2*sweep*u)*amp*Math.cos((freq+sweep*u)*u+phase)
    +harmonic*echo*Math.cos(harmonic*u+phase2)+bend(u));
  const profile=new Float32Array((segments+1)*8);
  for(const sign of [-1,1]){
    let x=0,y=0,z=0,tx=Math.cos(heading),ty=Math.sin(heading),tz=0;
    const step=spacing*sign/4;
    for(let i=0;i<=segments/2;i++){
      const u=spacing*i*sign, j=(segments/2+i*sign)*8;
      profile[j]=x; profile[j+1]=y; profile[j+2]=z; profile[j+3]=curvature(u);
      profile[j+4]=tx; profile[j+5]=ty; profile[j+6]=tz;
      // Each subarc has constant curvature. Rotate T towards its
      // derivative and integrate it exactly over that short arc.
      for(let part=0;part<4 && i<segments/2;part++){
        const k=curvature(u+(part+.5)*step);
        const gx=fan*x,gy=fan*y,gz=1+fan*z;
        const ax=k*(gy*tz-gz*ty)-fan*gx;
        const ay=k*(gz*tx-gx*tz)-fan*gy;
        const az=k*(gx*ty-gy*tx)-fan*gz;
        const h=step*Math.sqrt(fan*fan+k*k), a=h*h;
        const along=step*(1-a/6+a*a/120),across=step*step*(.5-a/24+a*a/720);
        x+=along*tx+across*ax;
        y+=along*ty+across*ay;
        z+=along*tz+across*az;
        const c=1-a*(.5-a/24+a*a/720);
        tx=c*tx+along*ax;
        ty=c*ty+along*ay;
        tz=c*tz+along*az;
      }
    }
  }
  return {bendAxis:[Math.cos(angle),Math.sin(angle)],fan,ridge,profile};
}

// Load is light at the upper turn, greatest through the low bank.
// Restoring unit load before takeoff preserves the launch tangent.
export function contactLoad(t){
  const pulse=(center,width)=>Math.max(0,1-((t-center)/width)**2)**3;
  return 1+.94*pulse(1.38,.55)+1.22*pulse(3.98,1.62)+.26*pulse(5.41,1.21)
    -.99*pulse(crest,1.36)+1.1*pulse(8.13,.57)+1.1*pulse(trough,1.13)-.36*pulse(10.52,.82)
    +.42*pulse(11.84,.85);
}

const still=[0,0];
const tracking=[
  still,still,still,
  [.16,-.14],[-.27,.02],[-.49,-.071],[-.34,-.05],[.115,-.084],
  [.032,.026],[.201,.084],[.13,.01],[-.49,.018],[-.345,-.21],
  [-.22,-.153],still,still,still,
];

// Follow the travelling bend from the oblique print to a head-on view.
export function foldPose(seconds,aspect){
  // Round both ends of each move without increasing its peak speed.
  const s=(a,b)=>clamp01(stretch((seconds-a)/(b-a),0,1/3,2/3,1));
  const phone=1-step(.48,1.32,aspect);
  const bloom=s(10.42,12.9);
  const shore=s(12.66,14.46), river=s(13.75,15.05), rise=s(13.21,15.6);
  const lens=(a,b,c,d)=>s(a,b)*(1-s(c,d));
  // One rise to reveal the course, then descend to the catch. Hold
  // the horizon steady while both the ball and the ridge are in view.
  const pitch=.523598776+.58*s(.61,3.08)-.855*s(3.43,6.89)-.176*s(11.18,14.72);
  const yaw=Math.atan(.75)*(.79*(1-s(1.32,4.81))+.21*(1-s(5.12,12.65)));
  const c=Math.cos(pitch),d=Math.sin(pitch),sa=Math.sin(yaw),ca=Math.cos(yaw);
  const forward=[sa*c,-d,-ca*c],right=[ca,0,sa],up=[d*sa,c,-ca*d];
  const radius=3.-.38*s(1.39,14.7)
    -(1-.56*phone)*(.81*s(1.7,4.24)+.13*s(5.1,8.56)-.94*s(10.09,13.49));
  const wide=1-.32*phone-.067*(1-step(.365,.47,aspect))*(1-s(10.3,14.46));
  const focal=(1.52+.12*s(3.6,14.46))*wide;
  // Cross the floor a little behind the bead. A phone follows more
  // closely, leaving the same amount of room around the inlay.
  const [truck,level]=spline(tracking,(seconds-1.4)/11.41);
  const wellView=lens(1.86,3.15,5.31,6.66);
  const lateral=truck*(1-wellView);
  const lift=level*(1-wellView)-.165*wellView+.068*lens(5.72,6.8,7.98,8.9);
  const follow=.14+phone*(.33-.33*s(10.62,13.2));
  // Leave room in front of the ball on narrow screens. Lead its turn,
  // then let it overtake the camera at the apex and through the trough.
  const pan=phone*(.065*lens(1.42,2.37,2.6,3.93)-.232*lens(2.69,4.26,4.5,6.42)
    +.043*lens(5.14,6.67,6.85,7.9)-.066*lens(7.08,8.35,8.5,9.36)
    -(.048*s(9.53,10.43)+.066*s(11.03,12.25))*(1-s(12.28,13.57)));
  const eye=forward.map((v,i)=>-radius*v+right[i]*(lateral*follow+pan)
    +up[i]*lift-.005*s(1.39,14.46)*Number(i===1));
  return {eye,forward,right,up,focal,phone,bloom,shore,river,rise,
    ...sheetBend(seconds),load:contactLoad(seconds),bead:ballAt(seconds)};
}
