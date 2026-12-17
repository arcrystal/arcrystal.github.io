import { OVERLOOK } from './ink-assembly.js';
import { mix,smooth } from './ink-tank.js';

// The camera sees one unit of height at unit distance before the crop.
// Each eddy has a centre in the bath, a length per Staunton unit and a
// lateral centreline for the narrow view. The eddy itself is the
// starting point of its arc to the board.
// Indexed by the actual chess slot, never by an order of appearance.
const pockets=[
 // x     y      z    scale   lane
 [-.30, -.120, 1.63, .31,  -.06],
 [-.288, .023,  .65, .09,  -.20],
 [-.41,  .54,  2.37, .43,  -.01],
 [-.170, .301, 2.86, .54,   .22],
 [1.186,1.273, 4.66, .69,   .52],
 [ .318, .316, 6.80, .63,   .04],
 [1.487, .244, 7.46, .74,   .73],
 [2.016,1.829, 5.11, .69,   .12],
 [-2.20, .47,  3.68, .62,   .00],
 [-.49,  .632, 6.31, .48,   .00],
 [-1.63,1.62,  5.74, .62,  -.10],
 [-.135,-.210, 6.96, .57,   .33],
 [ .790,-.622, 7.04, .49,   .33],
 [2.791,-.714, 8.69, .62,  1.43],
 [ .521, .841, 5.66, .56,  -.06],
 [2.438, .046,10.48, .69,  2.39],
 [-.100, .011, .83, .136,  -.20],
 [-1.18,1.66,  3.04, .54,   .35],
 [-.808, .815, 5.39, .53,   .00],
 [-.170, .924, 4.34, .49,   .38],
 [2.775,-1.44, 8.94, .55,  3.02],
 [1.409,1.865, 6.37, .58,   .10],
 [ .261,-.151, 1.73, .32,  -.05],
 [1.650,-1.575,9.18, .69,  1.65],
 [ .375, .272, 1.66, .32,  -.05],
 [2.528,-.504, 9.69, .62,  2.59],
 [ .694, .260, 3.67, .57,   .67],
 [ .530,1.490, 5.71, .75,   .56],
 [4.146, .679,10.02, .78,  4.00],
 [ .874, .671, 2.90, .48,   .26],
 [-1.47,-.292, 2.44, .43,   .00],
 [1.648,-.976, 7.47, .58,   .70],
];

export function channelWidth(aspect){
  return Math.min(1.23,Math.pow(aspect/1.6,.75));
}
export function pocket(slot,aspect){
  const [x,y,z,scale,lane]=pockets[slot];
  const width=channelWidth(aspect),narrow=1-smooth(.56,1.25,aspect);
  if(slot===1)return [x*aspect/1.6,y,z,scale*(1-.23*narrow)];
  // Keep both sides of the opening in view as the lens narrows.
  if(slot===8||slot===30)return [x*aspect/1.6,y,z,scale*(1-.34*narrow)];
  if(slot===16)return [x*aspect/1.6,y,z,scale*(1-.34*narrow)];
  if(slot===27)return [x+.058*narrow,y,z,scale*(1-.19*narrow)];
  const laneX=lane*mix(width,1,smooth(1.3,2.9,z));
  return [laneX+(x-lane)*width,y,z,scale*(1-.34*narrow)];
}

// A direction in the final view at an actual distance. When the last
// camera knot is reached the projection cancels exactly, including the
// elevation of the moving board. Never invert a view-space z past zero.
const [endZ,endX,endY,yaw]=OVERLOOK,cs=Math.cos(yaw),sn=Math.sin(yaw);
export function fromOverlook(u,v,d,aspect){
  const lateral=(u-.5)*aspect;
  return [endX+d*(sn+cs*lateral),endY+d*(v-.5),endZ+d*(cs-sn*lateral)];
}
// One arc in the final camera basis, viewed by the moving eye. Distant
// eddies round the outside of the bend sooner, especially in portrait.
// The lateral and vertical currents diminish right up to contact.
export function sweepToBoard(origin,uv,t,aspect,arcX,arcY,depthBow){
  if(t<=0)return origin;
  if(t>=1)return fromOverlook(uv[0],uv[1],7.5,aspect);
  const dx=origin[0]-endX,dz=origin[2]-endZ;
  const lateral=cs*dx-sn*dz,depth=sn*dx+cs*dz;
  const bow=4*t*(1-t),d=mix(depth,7.5,t)+(depthBow+Math.max(0,3.6-depth))*bow;
  const carry=(1-t)/(1+t*Math.abs(lateral)/aspect);
  const x=lateral*carry+(uv[0]-.5)*aspect*7.5*t+arcX*aspect*d*bow;
  const y=mix(origin[1],endY+(uv[1]-.5)*7.5,t)+arcY*d*bow;
  return [endX+sn*d+cs*x,y,endZ+cs*d-sn*x];
}

export function fieldPose(p,s,P,w,h,glide,target){
  const aspect=w/h;
  const [x,y,z,scale]=pocket(p.slot,aspect);
  const gather=smooth(.69,.815,P);
  const wave=s.seed+P*23,flow=Math.min(.061,scale*.132);
  const at=[x+flow*Math.sin(wave)*Math.min(1,aspect),y+flow*Math.cos(wave*1.42),z+flow*Math.sin(2.13*wave)];
  const opening=[(s.x-.5)*aspect*z,(s.y-.5)*z,z];
  const origin=opening.map((a,i)=>mix(a,at[i],gather));
  const center=sweepToBoard(origin,target,glide,aspect,
    s.arcX,s.arcY,-1.95*Math.sin(2.6*s.seed));
  const unit=mix(mix(s.size*Math.min(1,aspect)*z/p.tall,scale,gather),target[2]*7.5,glide);
  // Preserve the apparent size of distant pawns in a tall viewport.
  const lift=(1-smooth(.56,1.,aspect))*glide*(1-glide)*.86;
  return {center,origin,unit:unit*(1+lift),scale,gather,spread:glide};
}

// Inverse distance compressed into the shared depth buffer. Leave the
// bottom of its range for contact with the separately rendered board.
export const waterDepth=d=>.096+.884/(1+.41*Math.max(0,d));
