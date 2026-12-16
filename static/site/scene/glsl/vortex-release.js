// Shared geometry for the wind, the refracted sky and the points of light
// already painted into it. uStorm is stormRelease() in CSS pixels.
import { IGNITION } from '../vortex-plan.js';
import { NOISE } from './common.js';
import { FHEAD, VHEAD } from './units.js';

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
float diskFold(float P) { return smoothstep(.659,.863,P); }
// Bring the nucleus out of the impact, lift it clear of the caption
// during the close pass and follow it to the selected star at ignition.
vec2 atomicCentre(vec2 size, float P){
  float focus=smoothstep(.248,.54,P)*(1.-diskFold(P));
  vec2 lift=vec2(-.055,-.049)*uStorm.w*focus;
  return mix(.5*size,uStorm.xy,diskFold(P))+lift;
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
  return c*life;
}
`;

// The same continuous deformation on the wind, its hot wire and its dust.
// Keep the azimuth and depth of the incoming helix. As the tip bends over,
// the inner turns get ahead of the outer ones. Just after the core lights,
// those turns peel outward, ahead of the slower rotating outer strands.
export const FOLD = WAVE + /* glsl */ `
vec3 foldWind(vec3 p, float s, float R, float P) {
  if(P<=.659) return p;
  vec2 base=vec2(p.x-.5*uView.x,p.z/(.8*cos(VX_TILT)));
  vec2 unit=base*inversesqrt(max(.0001,dot(base,base)));
  float disk=diskFold(P);
  float open=smoothstep(.908,1.061,P);
  float outer=max(0.,1.-s*1.37);
  float compression=1.-.38*smoothstep(.847,.926,P);
  float r=(.035+.94*outer*outer)*R*compression;
  r+=open*uStorm.w*(.51+.57*outer);
  float a=disk*(s*3.8+.6*outer)-open*1.8;
  vec2 ring=rot(a)*unit*r;
  float y=p.y-p.z*tan(VX_TILT);
  float lift=sin(s*19.+y*.014+uTime*1.7)*(.034*r+2.);
  vec2 d=vec2(ring.x,ring.y*(.41+.27*open)+lift);
  d.y-=d.x*waveSlope;
  float z=ring.y*(.64-.33*open);
  // The in-focus point stays on the selected star under perspective.
  vec2 centre=mix(atomicCentre(uView,P),uView*.5,min(z,700.)/FOCAL);
  return mix(p,vec3(centre+d,z),disk);
}
`;

// A small, opaque photosphere occulting the tangled inner strands. The
// outer corona stays additive, with the same spider vanes as the giants.
export const SUN_VS = VHEAD + WAVE + /* glsl */ `
out vec2 delta;
void main(){
  vec2 q=2.*QUAD[gl_VertexID%6]-1.;
  delta=q*uView*vec2(.62,.69);
  gl_Position=project(vec3(atomicCentre(uView,transitP(uH))+delta,0.));
}`;

export const SUN_FS = FHEAD + NOISE + WAVE + /* glsl */ `
in vec2 delta;
void main(){
  float P=1.4*uH-.2;
  float rise=smoothstep(.738,.897,P);
  float release=smoothstep(.908,.948,P);
  float flash=release*(1.-smoothstep(.949,1.066,P));
  float life=rise*(1.-smoothstep(1.025,1.15,P));
  float U=uStorm.w;
  float r=length(delta)/U;
  float radius=.008+.042*rise-.028*smoothstep(.865,.927,P)+.019*flash;
  radius*=1.-.93*smoothstep(.956,1.132,P);
  vec2 p=delta/(radius*U);
  float l=length(p);
  vec2 n=delta/max(.001,length(delta));
  float glow=exp(-r*(22.-11.*flash));
  vec3 fire=mix(vec3(1.,.37,.054),vec3(.23,.77,1.),release);
  vec3 col=glow*fire*(.84+.32*flash);
  float alpha=0.;
  if(l<1.02){
    vec3 normal=vec3(p,sqrt(max(0.,1.-l*l)));
    vec2 uv=vec2(dot(normal,vec3(.88,.27,-.4)),dot(normal,vec3(-.19,.9,.38)));
    vec2 drift=vec2(P*8.+uTime*.21,P*5.);
    float granules=fbm3(uv*9.+drift+fbm3(uv*4.-drift)*3.);
    float flame=clamp(.54+1.21*(granules-.40)+.20*normal.z,0.,1.);
    vec3 surface=mix(vec3(1.,.19,.016),vec3(1.,.99,.77),flame*flame);
    surface=mix(surface,vec3(.68,.93,1.)+.33*flame,release);
    alpha=1.-smoothstep(.96,1.02,l);
    col=mix(col,surface,alpha);
  }
  if(l<5.){
    float turbulence=fbm3(n*6.+uTime*.36+p*.68);
    float blaze=pow(max(.0,noise(n*55.+P*13.+turbulence*4.)),3.);
    float limb=abs(l-1.-.12*turbulence);
    col+=mix(fire,vec3(1.),.4)*exp(-limb*9.)*.89;
    col+=fire*exp(-limb*1.48)*(.21+1.84*blaze+.61*turbulence);
  }
  // A spectral streak travels out along the plane of the disk.
  vec2 rays=abs(delta)/U;
  float spike=exp(-rays.x*7.-rays.y*435.)+exp(-rays.y*11.-rays.x*440.);
  float ray=exp(-abs(delta.y+delta.x*waveSlope)*138./U-r*5.4);
  col+=vec3(1.,.94,.77)*(.27+flash)*spike+fire*(1.1*flash)*ray;
  col+=vec3(1.,.89,.68)*flash*exp(-r*33.)*1.1;
  float shade=life*(1.-smoothstep(.49,.61,r));
  o=vec4(col*shade,alpha*shade);
}`;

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
  float bright=smoothstep(.0,.14,age)*(1.-smoothstep(.981,${IGNITION.end},P));
  bright*=mix(.18,1.,smoothstep(.06,.51,age*velocity));
  bright*=.43+.76*grain.y+.3*sin(26.*age+9.*grain.x);
  energy=vec4(len,width,bright,1.-smoothstep(.02,1.38,age));
}`;
