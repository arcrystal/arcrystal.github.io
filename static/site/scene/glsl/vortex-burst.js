// The first ejecta stay close to the plane of the collision. The deeper,
// slower pressure front in vortex-release reaches the stars afterwards.
import { CONTACT } from '../vortex-plan.js';
import { VHEAD, FHEAD } from './units.js';

export const BOW_STEPS = 116;
export const BOW_END = .495;
// Use the very same expansion for the visible fibres and the gas they light.
export const BOW_TIME = /* glsl */ `
float bowAge(float P){ return (P-${CONTACT})/.115; }
float bowRadius(float age){ return 1.42*age/(1.+.37*age); }
`;
export const BOW_VS = VHEAD + BOW_TIME + /* glsl */ `
out vec2 crossSection;
out vec3 radiance;


// A corrugated sheet seen just above its equator. Each patch is turned
// inside out by the advancing shock. The cooler parts fall behind the lip.
vec3 surface(float a,float radius,float layer,float age,vec2 seed){
  float bend=sin(3.*a-.65*age)+.47*sin(7.*a+.93*age+seed.y);
  float ripple=sin(17.*a+bend*2.+age*1.85);
  float curl=layer*4.7+bend*1.2+age*2.5+seed.x;
  float rim=1.+.054*bend+.021*ripple+.009*sin(53.*a+.9*ripple+age*3.);
  float r=radius*(rim-.072*layer+.054*sin(curl));
  float lift=.039*bend+.010*ripple+.104*layer*cos(curl)+.008*sin(31.*a+3.*bend);
  vec2 v=r*vec2(cos(a),sin(a));
  return vec3(v.x,.29*v.y-.138*v.x+r*lift,.92*v.y);
}
vec2 lensPoint(vec3 p){
  // Keep the angle of view independent of the size of the window.
  return p.xy/max(.46,1.-.41*p.z);
}
void main(){
  float id=float(gl_InstanceID);
  vec2 n=hash2(vec2(id,1.62)), grain=hash2(vec2(id,8.13));
  float P=transitP(uH);
  float unit=min(uView.x,uView.y);
  float age=bowAge(P);
  // A sharp launch and a widening separation between fast and slow gas.
  float front=bowRadius(age);
  float life=smoothstep(.0,.125,age)*(1.-smoothstep(.84,2.05,age));
  float turn=1.76*age/(.44+age);
  float a, heat, width, power;
  vec3 p;
  vec2 xy,dir;
  if(uPass==0){
    // A torn arc is a bundle of neighbouring trajectories. Near and far
    // fibres see the same overturning edge at slightly different depths.
    float lane=floor(id/9.);
    vec2 seed=hash2(vec2(lane,1.83));
    float t=float(gl_VertexID/2)/float(${BOW_STEPS});
    float side=1.-2.*float(gl_VertexID%2);
    float s=t-.5;
    a=turn*(1.-.29*seed.y)+lane*2.39996+s*(1.13+2.22*seed.y)+.19*n.x;
    float layer=.13+seed.x+.46*(grain.x-.5);
    float r=front*(1.-.31*seed.x-.075*grain.y-.38*s*s);
    p=surface(a,r,layer,age,seed);
    xy=lensPoint(p);
    vec2 dp=lensPoint(surface(a+.001,r,layer,age,seed))-xy;
    dir=dp*inversesqrt(max(dot(dp,dp),1.e-10));
    float flare=.5+.5*cos(a*12.+seed.x*TAU+age*4.+sin(a*22.+age));
    float plume=pow(n.y,5.);
    width=max(1.,unit*(.0019+.043*plume)*(.52+flare+.24*age)*min(1.,front*3.));
    crossSection=vec2(side,0.);
    xy+=vec2(-dir.y,dir.x)*side*width/unit;
    float split=.56+.44*sin(a*34.+.74*sin(52.*a)+2.*age);
    // Limit the exposure at a grazing angle, where many fibres project
    // to the same pixel. Keep the near edge alive after it overtakes us.
    float exposure=smoothstep(.0,.7,length(dp)*1000./max(r,.001));
    power=sin(PI*t)*(.16+split)*(.045+.257*flare*flare)*(.28+.72*exposure)/(.9+2.8*plume);
    heat=.7*seed.y+.3*n.x;
  }else{
    // Fast exposed grains at the lip and sprays peeling back into its
    // wake. Stretch along each grain's flight through the sheet.
    vec2 seed=hash2(vec2(floor(id/23.),.71));
    a=turn+TAU*seed.y+(n.x-.5)*(.11+.69*seed.x);
    float v=.38+.74*pow(n.y,.53)+.14*seed.x;
    float layer=grain.y*1.6;
    float r=front*v;
    p=surface(a,r,layer,age,seed);
    p.y+=r*(grain.x-.5)*(.035+.38*(1.-n.y));
    xy=lensPoint(p);
    vec2 dp=xy+.22*vec2(-xy.y,xy.x)*(.57+seed.y)/(1.+age);
    dir=dp*inversesqrt(max(dot(dp,dp),1.e-10));
    vec2 q=2.*QUAD[gl_VertexID%6]-1.;
    float star=pow(grain.x,7.);
    width=max(.88,unit*(.001+.0024*star));
    float lengthPx=width+unit*min(.055,r*.095)*(.09+1.18*pow(grain.y,4.));
    xy+=(dir*lengthPx*q.x+vec2(-dir.y,dir.x)*width*q.y)/unit;
    crossSection=q;
    power=(.15+.53*star+.27*n.y)*smoothstep(.015,.30,r);
    heat=.63*seed.x+.37*n.x;
  }
  float hot=smoothstep(.17,.83,heat+.26*sin(a-turn+.36));
  vec3 hue=mix(vec3(.044,.54,1.),vec3(1.,.381,.054),hot);
  float glare=pow(.5+.5*sin(7.*a+2.4*age+1.7*sin(4.*a)),3.);
  hue=mix(hue,vec3(.83,.96,1.),glare*.4);
  radiance=hue*life*power*(.87+.46*glare+.48*smoothstep(-.42,.52,p.z));
  gl_Position=project(vec3(uView*.5+xy*unit,0.));
}`;

export const BOW_FS = FHEAD + /* glsl */ `
in vec2 crossSection;
in vec3 radiance;
void main(){
  float r=dot(crossSection,crossSection);
  o=vec4(radiance*exp(-4.7*r),0.);
}`;
