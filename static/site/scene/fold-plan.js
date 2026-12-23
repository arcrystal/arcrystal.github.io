// The grid creases along the shoreline, the near roofs and the far bank.
import {step} from './fit-plan.js';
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
  return {eye,forward,right,up,focal,phone,open,curl,bloom,shore,river,rise};
}
