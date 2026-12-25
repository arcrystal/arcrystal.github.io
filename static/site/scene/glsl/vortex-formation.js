import { CONTACT } from '../vortex-plan.js';

// One axis and clock for the light on the page, the ribbons, the sparks
// and the orbiting cubes. y runs down the screen before tilt or perspective.
export const CHARGE = /* glsl */ `
const float contactP=${CONTACT};
// The eyes keep travelling during the short drop in exposure.
// Send energy back along the same curves, indexed from eye to lip.
float drawIn(float P){
  return smoothstep(contactP-.043,contactP-.009,P)*(1.-smoothstep(contactP,contactP+.019,P));
}
float recoil(float P,float q){
  float dt=P-contactP-.008-.067*q;
  return smoothstep(contactP,contactP+.011,P)*exp(-abs(dt)*(dt<0.?285.:78.));
}
`;
export const FORMATION = CHARGE + /* glsl */ `
uniform vec4 uFormation; // bottom tip, top tip, crown light, throat opening
uniform vec4 uRiver; // engraving left, shoreline y, engraving width, screens travelled
vec2 stormBand(float P, vec2 S) {
  vec2 band=vortexBand(P,S);
  band.x=mix(.117*S.y,band.x,uFormation.w);
  return band;
}
float tipDistance(float y) {
  return max(y-uFormation.x,uFormation.y-y);
}
float tipRadius(float y) {
  float d=clamp(tipDistance(y)/.40,0.,1.);
  // Keep the contact very small. The two walls flare out immediately
  // behind it, leaving a dense, turning shoulder below either lip.
  return mix(.031+.969*pow(d,.76),1.,uFormation.w);
}
`;

// Material coordinate q runs from the eye (0) to the outer lip (1).
// Both banks trail the spin. Moving inwards advances the same turn on
// either bank, even though one current climbs and the other falls.
export const FUNNEL = /* glsl */ `
float mouthRadius(){
  return min(.53*uView.x,.77*uView.y);
}
float catchLight(float side){
  return smoothstep(.40,.90,uRiver.w) * (side<0. ? .79+.21*uFormation.z : 1.);
}
float pickup(float side){
  return smoothstep(.108,side>0.?.806:.852,uRiver.w);
}
// The whole flow rolls out of the same narrow line of water. At first
// the near and far sides have almost no vertical separation. Their
// turning radius grows ahead of the lift of the two eyes.
vec3 fromRiver(vec3 p,float q,float side,float turn){
  float lift=pickup(side);
  if(lift>=1.)return p;
  float blue=.5+.5*side;
  float x=mix(.166+.56*q,.046+.908*q,blue);
  float S=min(uView.x,uView.y);
  float row=.1035+blue*(.043+.091*smoothstep(.04,1.,uRiver.w));
  vec3 water=vec3(uRiver.xy+uRiver.z*vec2(x,.026)+vec2(0.,S*row),0.);
  float arc=turn-TAU*q+side;
  vec2 bow=vec2(.091*side+.19*cos(arc),.06+.05*sin(arc));
  water.xy+=4.*lift*S*bow;
  return mix(water,p,lift);
}
vec3 funnel(float q, float side, float turn, float width, float phase, float P, out vec2 tangent){
  float eye=side>0.?uFormation.x:uFormation.y;
  float lip=side>0.?.94:.088;
  float open=smoothstep(.23,1.08,uRiver.w);
  float pull=smoothstep(-.035,contactP,P);
  // A rounded, flaring mouth turning into a drawn-out, narrow stem.
  // The extra winding builds from within. The lip keeps its momentum.
  float wall=q*(1.+.27*(1.-q));
  float y=mix(eye,lip,wall);
  float curl=1.-q;
  float a=turn+phase+curl*(7.3+3.1*open+3.25*pull+1.8*q);
  float roll=10.*q+1.65*uTime+side+5.*P;
  a+=.135*sin(roll)+.056*sin(2.3*roll+phase);
  vec2 radial=vec2(cos(a),sin(a));
  float waist=mix(.355,.457,smoothstep(1.,2.,uView.y/uView.x));
  float radius=q*mix(waist,1.,q*q);
  // Stretch the last curl into a pair of taut needles. The mouths keep
  // their full orbit and the precise centres meet as before.
  radius*=1.-.70*drawIn(P)*(1.-smoothstep(.0,.21,q));
  float r=mouthRadius()*radius*width*mix(.72,1.,open);
  r*=1.+.086*sin(roll+phase)+.067*sin(2.*a-1.1*uTime);
  // Lean the banks in opposite directions. Cancel the perspective drag
  // on their centre lines so the eye stays exactly on the point of light.
  float depth=.56*r;
  float z=depth*radial.y;
  float lean=side*(.056+.057*sin(roll));
  float tilt=mix(.14,.263,open);
  float bend=r*(lean*radial.x+.03*sin(roll+2.*a));
  // A slow bend through the whole funnel, shared by neighbouring fibres.
  float bow=mouthRadius()*.27*q*curl*smoothstep(.0,.32,q);
  float sway=5.1*q+side*1.3+1.59*uTime+6.*P;
  float drift=bow*sin(sway);
  z+=.47*bow*cos(sway);
  tangent=vec2(-radial.y,.56*tilt*radial.x-lean*radial.y);
  vec3 p=vec3(.5*uView.x+r*radial.x+drift,
    y*uView.y+z*(tilt-(y-.5)*uView.y/FOCAL)+bend,z);
  return fromRiver(p,q,side,turn);
}
`;

// The cubes pass through the lower skirt and then climb the full column
// as the throat opens. Keep their through-route separate from the inflow.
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
  float mouth=smoothstep(.29,.48,abs(y-.5));
  float spread=mix(2.04,1.07,mouth);
  float roll=16.*s-1.31*uTime+2.*pull;
  float twist=TAU*(1.24+.22*pull)*(s-.48)+.30*sin(roll);
  orbit=rot(twist*forming)*orbit*radius*mix(1.,spread,forming);
  // The lips are tipped in opposite directions. A travelling fold leans
  // into the near wall as its far side passes behind the inner current.
  float flank=mix(-1.,1.,smoothstep(.44,.56,y));
  float shear=flank*(.108+.079*sin(roll));
  float z=orbit.y*.8*cos(VX_TILT);
  // Limit the apparent lean at the tips. A near turn shouldn't bridge
  // the gap just because it's closer to the camera than the far turn.
  float tilt=mix(.198-(y-.5)*uView.y/FOCAL,tan(VX_TILT),uFormation.w);
  float wobble=p.y-p.z*tan(VX_TILT)-y*uView.y;
  float bend=orbit.x*shear+.063*z*cos(roll);
  return vec3(.5*uView.x+orbit.x,y*uView.y+wobble*radius+z*tilt+bend*forming,z);
}
`;
