import { OVERLOOK } from './ink-assembly.js';
import { mix,smooth } from './ink-tank.js';

// The camera sees one unit of height at unit distance before the crop.
// Each eddy has a centre in the bath, a length per Staunton unit and a
// lateral centreline for the narrow view. The second pair gives the
// resting direction from the far side as the current spreads out.
// Indexed by the actual chess slot, never by an order of appearance.
const pockets=[
 // x     y      z    scale   lane      u     v
 [-.30, -.120, 1.63, .31,  -.06,    .180,.662],
 [-.288, .023,  .65, .09,  -.20,    .093,.451],
 [-.41,  .54,  2.37, .43,  -.01,    .269,.565],
 [-.170, .301, 2.86, .54,   .22,    .345,.279],
 [1.186,1.273, 4.66, .69,   .48,    .472,.723],
 [ .318, .316, 6.80, .63,   .04,    .570,.336],
 [1.487, .244, 7.46, .74,   .73,    .649,.557],
 [2.016,1.829, 5.11, .69,   .12,    .398,.850],
 [-1.35, .35,  3.68, .57,   .67,    .507,.458],
 [-.49,  .632, 6.31, .48,   .00,    .725,.665],
 [-1.63,1.62,  5.74, .62,  -.10,    .735,.866],
 [-.135,-.210, 6.96, .57,   .33,    .854,.400],
 [ .790,-.622, 7.04, .49,   .33,    .722,.159],
 [2.791,-.714, 8.69, .62,  1.43,    .759,.318],
 [ .521, .841, 5.66, .56,  -.06,    .552,.570],
 [2.438, .046,10.48, .69,  2.39,    .886,.716],
 [-.100, .011, .83, .136,  -.20,    .136,.321],
 [-1.18,1.66,  3.04, .54,   .35,    .374,.659],
 [-.808, .815, 5.39, .53,   .00,    .637,.754],
 [ .109,1.046, 4.34, .56,   .64,    .439,.538],
 [2.775,-1.44, 8.94, .55,  3.02,    .920,.215],
 [1.409,1.865, 6.37, .58,   .10,    .585,.853],
 [ .261,-.151, 1.73, .32,  -.05,    .222,.184],
 [ .531,-.808, 8.28, .62,  1.38,    .828,.585],
 [ .375, .272, 1.66, .32,  -.05,    .108,.833],
 [2.528,-.504, 9.69, .62,  2.59,    .269,.802],
 [ .694, .260, 3.67, .57,   .67,    .413,.167],
 [-.043,1.390, 5.76, .68,   .06,    .579,.180],
 [4.146, .679,10.02, .78,  4.00,    .833,.834],
 [ .874, .671, 2.90, .48,   .26,    .205,.413],
 [-.947,-.250, 2.44, .47,   .00,    .917,.511],
 [1.648,-.976, 7.47, .58,   .70,    .643,.277],
];

export function channelWidth(aspect){
  return Math.min(1.23,Math.pow(aspect/1.6,.75));
}
export function pocket(slot,aspect){
  const [x,y,z,scale,lane,u,v]=pockets[slot];
  const width=channelWidth(aspect),narrow=1-smooth(.56,1.25,aspect);
  if(slot===1)return [x*aspect/1.6,y,z,scale*(1-.23*narrow),u,v];
  if(slot===16)return [x*aspect/1.6,y,z,scale*(1-.34*narrow),u,v];
  const laneX=lane*mix(width,1,smooth(1.3,2.9,z));
  return [laneX+(x-lane)*width,y,z,scale*(1-.34*narrow),slot===30?u-.022*narrow:u,v];
}

// A direction in the final view at an actual distance. When the last
// camera knot is reached the projection cancels exactly, including the
// elevation of the moving board. Never invert a view-space z past zero.
const [endZ,endX,endY,yaw]=OVERLOOK,cs=Math.cos(yaw),sn=Math.sin(yaw);
export function fromOverlook(u,v,d,aspect){
  const lateral=(u-.5)*aspect;
  return [endX+d*(sn+cs*lateral),endY+d*(v-.5),endZ+d*(cs-sn*lateral)];
}
export function driftToCourt(z,P){
  // Wake opens behind the passing eye. Delay the outer breakwater until
  // it has framed the first half of the returning turn.
  return smooth(.833+.0041*z,.878+.00099*z,P);
}
export function fieldPose(p,s,P,w,h,glide){
  const aspect=w/h;
  const [x,y,z,scale]=pocket(p.slot,aspect);
  const gather=smooth(.754,.815,P);
  const spread=driftToCourt(z,P);
  const distance=6.95+1.94*Math.sin(s.seed*4.16)+.84*Math.cos(s.seed*2.12);
  const loose=1-glide;
  // Axial motion on a different clock to the lateral arc lets a piece
  // break towards the viewer, then sink back into its rank.
  const swell=4*glide*loose*Math.sin(2.6*s.seed);
  const far=mix(distance,7.5,glide)-1.36*swell;
  const target=fromOverlook(p.x/w,p.y/h,far,aspect);
  const opening=[(s.x-.5)*aspect*z,(s.y-.5)*z,z];
  const wave=s.seed+P*23,flow=Math.min(.061,scale*.132);
  const at=[x+flow*Math.sin(wave)*Math.min(1,aspect),y+flow*Math.cos(wave*1.42),z+flow*Math.sin(2.13*wave)];
  const center=opening.map((a,i)=>mix(mix(a,at[i],gather),target[i],spread));
  const unit=mix(mix(s.size*Math.min(1,aspect)*z/p.tall,scale,gather),
    p.pixels/h*far*(1+.32*swell),spread);
  return {center,unit,gather,spread};
}

// Inverse distance compressed into the shared depth buffer. Leave the
// bottom of its range for contact with the separately rendered board.
export const waterDepth=d=>.096+.884/(1+.41*Math.max(0,d));
