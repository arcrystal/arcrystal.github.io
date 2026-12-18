import { CONTACT } from '../vortex-plan.js';

// One axis and clock for the light on the page, the ribbons, the sparks
// and the orbiting cubes. y runs down the screen before tilt or perspective.
export const FORMATION = /* glsl */ `
uniform vec4 uFormation; // bottom tip, top tip, crown light, throat opening
const float contactP=${CONTACT};
vec2 stormBand(float P, vec2 S) {
  vec2 band=vortexBand(P,S);
  band.x=mix(.117*S.y,band.x,uFormation.w);
  return band;
}
float tipDistance(float y) {
  return max(y-uFormation.x,uFormation.y-y);
}
float tipLight(float y) {
  float visible=y>.5?1.:uFormation.z;
  return mix(visible*smoothstep(-.006,.022,tipDistance(y)),1.,uFormation.w);
}
float tipRadius(float y) {
  float d=clamp(tipDistance(y)/.40,0.,1.);
  return mix(.045+.955*pow(d,.86),1.,uFormation.w);
}
`;

// Deform the two ends of the same 3D spiral. Twist tightens at the tips
// and unwinds as the throat opens, so the strands line up at contact.
export const GROW_WIND = FORMATION + /* glsl */ `
float windY(float s, vec2 band) {
  float t=pow(min(s/.85,1.),1.15);
  return mix(band.y,band.x,t)/uView.y-.07*smoothstep(.78,1.,s);
}
vec3 growWind(vec3 p, float s, vec2 band) {
  if(uFormation.w>=1.) return p;
  float y=windY(s,band);
  float forming=1.-uFormation.w;
  float radius=tipRadius(y);
  vec2 orbit=vec2(p.x-.5*uView.x,p.z/(.8*cos(VX_TILT)));
  float pull=smoothstep(.117,contactP,uFormation.y<.5?contactP-(.5-uFormation.y)*.4:contactP);
  orbit=rot(TAU*(1.65+.23*pull)*(s-.48)*forming)*orbit*radius*(1.-.12*pull*forming);
  float z=orbit.y*.8*cos(VX_TILT);
  // Limit the apparent lean at the tips. A near turn shouldn't bridge
  // the gap just because it's closer to the camera than the far turn.
  float tilt=mix(.23-(y-.5)*uView.y/FOCAL,tan(VX_TILT),uFormation.w);
  float wobble=p.y-p.z*tan(VX_TILT)-y*uView.y;
  return vec3(.5*uView.x+orbit.x,y*uView.y+wobble*radius+z*tilt,z);
}
`;
