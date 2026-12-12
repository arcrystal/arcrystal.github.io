// A material mark travels along a meridian of the inverted mushroom. In the
// head's tilted frame +y follows the plunge and +z faces the camera. The
// azimuthal variation makes the near lip overhang before the next sector.
const TAU=2*Math.PI;
export const ROLL_SECOND_FOLD=-2.22;
// Maximum difference between two points on one stream line after the
// portrait correction and its rigid turn into tank coordinates.
export const INK_FOLD_REACH=2.85;

export function rollSection(x,z,seed){
  const lobe=1.48*x*z+.28*x+.19*z*Math.sin(seed);
  const camber=.64+.10*lobe+.05*Math.cos(seed+3*Math.atan2(z,x));
  return [camber,camber-.15-.04*z,-.07+.12*lobe,.39+.085*lobe+.045*Math.sin(seed)];
}
export function rollDelay(x,z,seed){
  return .87*x+.54*z+.64*x*z+.22*(x*x-z*z)*Math.sin(seed);
}
export function rollFoldPoint(azimuth,mark,seed,turn){
  const x=Math.cos(azimuth),z=Math.sin(azimuth),section=rollSection(x,z,seed);
  const t=turn+mark+rollDelay(x,z,seed);
  const layer=.95+.13*Math.sin(3*azimuth+mark+seed);
  const radius=section[0]-layer*section[1]*Math.cos(t);
  return [x*radius,section[2]+layer*section[3]*Math.sin(t),z*radius];
}
// A parcel on the interior of a rolled sheet travels the same meridian as
// its lip. Across the sheet the motion tapers into the fluid issuing from
// the throat. The outer and inner quadratures carry independent finite mass.
export function rollParcelPoint(azimuth,mark,seed,turn,inner){
  const p=rollFoldPoint(azimuth,mark,seed,turn);
  if(!inner)return p;
  const f=.645+.077*Math.sin(2*azimuth+mark+seed);
  return [f*p[0],-.28+f*(p[1]+.28),f*p[2]];
}
// Reserve two bands of pigment with an unequally filled section of water
// between them. Labels remain on their own parcels during the entire turn.
export function rollMaterialMark(index,scatter){
  const band=index%8;
  if(band===5)return TAU*scatter;
  const center=(band===1||band===3||band===6)?ROLL_SECOND_FOLD:0;
  return center+(center===0?.90:.98)*(scatter-.5);
}
export const ROLL_FLOW_GLSL=/*glsl*/`
vec4 inkRollSection(vec2 dir,float seed){
 float lobe=1.48*dir.x*dir.y+.28*dir.x+.19*dir.y*sin(seed);
 float camber=.64+.10*lobe+.05*cos(seed+3.*atan(dir.y,dir.x+.000001));
 return vec4(camber,camber-.15-.04*dir.y,-.07+.12*lobe,.39+.085*lobe+.045*sin(seed));
}
float inkRollDelay(vec2 dir,float seed){
 return .87*dir.x+.54*dir.y+.64*dir.x*dir.y+.22*(dir.x*dir.x-dir.y*dir.y)*sin(seed);
}
vec3 inkRollFoldPoint(float azimuth,float mark,float seed,float turn){
 vec2 dir=vec2(cos(azimuth),sin(azimuth));
 vec4 section=inkRollSection(dir,seed);
 float t=turn+mark+inkRollDelay(dir,seed);
 float layer=.95+.13*sin(3.*azimuth+mark+seed);
 float radius=section.x-layer*section.y*cos(t);
 return vec3(dir.x*radius,section.z+layer*section.w*sin(t),dir.y*radius);
}
vec3 inkRollParcelPoint(float azimuth,float mark,float seed,float turn,bool inner){
 vec3 p=inkRollFoldPoint(azimuth,mark,seed,turn);
 if(!inner)return p;
 float f=.645+.077*sin(2.*azimuth+mark+seed);
 return mix(vec3(0,-.28,0),p,f);
}
`;
