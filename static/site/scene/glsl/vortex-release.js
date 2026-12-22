// Shared geometry for the wind, the refracted sky and the points of light
// already painted into it. uStorm is stormRelease() in CSS pixels.
import { IGNITION } from '../vortex-plan.js';
import { VHEAD } from './units.js';

export const WAVE = /* glsl */ `
uniform vec4 uStorm; // centre, front radius, shorter screen dimension
const float waveSlope = ${IGNITION.slope};
const float waveAspect = ${IGNITION.aspect};
vec2 wavePlane(vec2 d) {
  return vec2(d.x,(d.y+waveSlope*d.x)/waveAspect);
}
vec2 waveScreen(vec2 d) {
  return vec2(d.x,d.y*waveAspect-waveSlope*d.x);
}
float waveDepth(vec2 q){
  return (uStorm.z-length(wavePlane(q-uStorm.xy)))/uStorm.w;
}
float skyFocus(float depth) {
  return smoothstep(-.024,.147,depth)*smoothstep(0.,.12,uStorm.z/uStorm.w);
}
`;

// Only shade the narrow pressure shell. It refracts the incoming sky
// immediately ahead of a torn copper rim and a cooler, turbulent wake.
export const SHOCK = WAVE + /* glsl */ `
vec3 lightEcho(vec2 q, float d) {
  if(d<-.12 || d>.265 || uStorm.z<=0.) return vec3(0.);
  vec2 p=wavePlane(q-uStorm.xy)/uStorm.w;
  vec2 n=p/max(.001,length(p));
  float phase=uStorm.z/uStorm.w;
  float sparks=fbm3(n*14.+vec2(d*11.,phase*3.));
  float eddy=fbm3(p*10.+3.*sparks+phase);
  float f=d+.029*(sparks-.52)+.016*(eddy-.5);
  float burn=exp(-abs(f)*290.)+.41*exp(-abs(f)*54.);
  float strand=abs(f-.029-.062*(eddy-.3));
  float wave=exp(-strand*95.)+.42*exp(-abs(strand-.017)*168.);
  float folds=smoothstep(.28,.78,sparks+.22*eddy);
  float curtain=exp(-abs(f-.043)*20.)*folds;
  vec3 hot=mix(vec3(1.,.38,.095),vec3(1.,.92,.64),folds);
  vec3 cold=mix(vec3(.015,.24,.62),vec3(.05,.98,.93),eddy);
  vec3 c=hot*burn*(.22+.82*folds)+cold*(.77*wave*folds+.62*curtain);
  float life=smoothstep(.0,.082,phase)*smoothstep(-.12,-.064,d)*(1.-smoothstep(.15,.265,d));
  // The leading fold is cool on the far side. Let a narrow seam of
  // copper on the nearer wall catch the light once the jets break out.
  float side=smoothstep(-.6,.6,n.y+.21*n.x+.43*(sparks-.5));
  c=mix(c,mix(cold,hot,side)*(burn+.78*wave+.88*curtain),.49);
  return c*life*mix(.28,.54,smoothstep(.08,.46,phase));
}
`;

// The tips curve inward as the star condenses. Each streamline keeps its
// own height and azimuth until the matching pole catches it.
export const FOLD = WAVE + /* glsl */ `
vec3 foldWind(vec3 p, float s, float R, float P) {
  float inrush=smoothstep(.232,.311,P);
  vec3 v=p-vec3(.5*uView,0.);
  v.y*=1.-.61*inrush;
  v.xz=rot(.85*inrush*(2.*s-1.))*v.xz*(1.-.7*inrush);
  return vec3(.5*uView,0.)+v;
}
`;

// The outer grains ride the pressure front, and larger, slower cinders
// retain more of their angular momentum. Two samples form each exposure.
// This shares the hot metal shader with the smaller showers on the wind.
export const EJECTA_VS = VHEAD + WAVE + /* glsl */ `
out vec2 local;
flat out vec4 energy;
vec2 eject(float distance, float azimuth, float twist, float velocity) {
  float r=.024+distance*velocity;
  float a=azimuth+twist*distance/(.16+distance);
  return uStorm.xy+waveScreen(vec2(cos(a),sin(a))*r)*uStorm.w;
}
void main(){
  float index=float(gl_InstanceID);
  vec2 spread=hash2(vec2(index,3.69));
  vec2 grain=hash2(vec2(index,12.3));
  vec2 family=hash2(vec2(floor(index/15.),80.4));
  float age=uStorm.z/uStorm.w-.057*grain.x;
  float P=transitP(uH);
  if(age<=0.){gl_Position=GONE;return;}
  bool cloud=gl_InstanceID%3!=0;
  float twist=cloud?.075+.09*family.y:.49*spread.x;
  float velocity=cloud?.665+.34*spread.x:.13+.7*spread.x;
  float a=TAU*(cloud?family.x:grain.y)+(spread.y-.5)*(.023+.18*family.y);
  float exposure=.002+.083*pow(grain.x,6.)*mix(.45,1.,smoothstep(.085,.44,age));
  vec2 head=eject(age,a,twist,velocity);
  vec2 tail=eject(max(0.,age-exposure),a,twist,velocity);
  vec2 v=head-tail;
  float len=max(.001,length(v));
  vec2 dir=v/len;
  float width=(.33+.69*grain.y*grain.y)*clamp(uStorm.w/760.,.77,1.35);
  vec2 q=2.*QUAD[gl_VertexID%6]-1.;
  local=vec2(.5*len+q.x*(.5*len+5.*width),q.y*5.*width);
  gl_Position=project(vec3(tail+dir*local.x+vec2(-dir.y,dir.x)*local.y,0.));
  // Ease into the full exposure as the grains separate from the white core.
  float bright=smoothstep(.0,.14,age)*(1.-smoothstep(.54,${IGNITION.end},P));
  bright*=mix(.18,1.,smoothstep(.06,.51,age*velocity));
  bright*=.43+.76*grain.y+.3*sin(26.*age+9.*grain.x);
  energy=vec4(len,width,bright,1.-smoothstep(.02,1.38,age));
}`;
