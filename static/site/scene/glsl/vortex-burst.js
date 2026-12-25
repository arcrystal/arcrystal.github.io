// The first ejecta stay close to the plane of the collision. The deeper,
// slower pressure front in vortex-release reaches the stars afterwards.
import { CONTACT } from '../vortex-plan.js';
import { VHEAD, FHEAD } from './units.js';

export const BOW_STEPS = 116;
export const BOW_END = .495;
export const BOW_LAYERS = 60;
export const CANOPY_END = .655;
// Use the very same expansion for the visible fibres and the gas they light.
export const BOW_TIME = /* glsl */ `
float bowAge(float P){ return (P-${CONTACT})/.115; }
float bowRadius(float age){ return 1.42*age/(1.+.37*age); }
float bowFollow(float age){ return smoothstep(.57,1.46,age); }
float bowSlope(float age){ return .138+.131*bowFollow(age); }
float bowPitch(float age){
  float c=cos(3.14159265*smoothstep(.65,1.78,age));
  return c*(.36+.64*c*c);
}
`;
export const BOW_VS = VHEAD + BOW_TIME + /* glsl */ `
out vec2 crossSection;
out vec3 radiance;
uniform vec2 bowCentre;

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
  return vec3(v.x,bowPitch(age)*(.29*v.y+r*lift)-bowSlope(age)*v.x,.92*v.y);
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
  float pitch=bowPitch(age);
  vec2 origin=mix(uView*.5,bowCentre,bowFollow(age));
  if(uPass==2){
    // The near face of the same sheet. The far edge is still outlined
    // by the original flying grains. As we cross the plane, look back
    // underneath its pleats, towards the axis of the pulsar.
    float t=float(gl_VertexID>>1)/float(${BOW_STEPS});
    float v=(id+float(gl_VertexID&1))/float(${BOW_LAYERS});
    a=(t-.5)*3.57;
    float bend=sin(3.*a+.64*age+.46*v)+.38*sin(7.*a-1.13*age+v);
    float curl=.78*bend+.16*cos(11.*a+1.5*age+2.3*v);
    float r=front*(.273+.48*v+.038*bend+.014*curl);
    float overhead=smoothstep(1.24,2.33,age);
    float x=sin(a), z=cos(a);
    float rise=mix(.29*z,.457*z-.233*x*x,overhead);
    float fold=rise+(.077+.039*overhead)*curl+.023*sin(4.*v+6.*a+age);
    p=r*vec3(x,fold*pitch-bowSlope(age)*x,.92*z);
    xy=lensPoint(p);
    float live=smoothstep(.52,1.17,age)*(1.-smoothstep(.494,${CANOPY_END},P));
    crossSection=vec2(a,v);
    radiance=vec3(curl,age,live);
    gl_Position=project(vec3(origin+unit*xy,0.));
    return;
  }else if(uPass==0){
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
    width*=.24+.76*abs(pitch);
    crossSection=vec2(side,0.);
    xy+=vec2(-dir.y,dir.x)*side*width/unit;
    float split=.56+.44*sin(a*34.+.74*sin(52.*a)+2.*age);
    // Limit the exposure at a grazing angle, where many fibres project
    // to the same pixel. Keep the near edge alive after it overtakes us.
    float exposure=smoothstep(.0,.7,length(dp)*1000./max(r,.001));
    power=sin(PI*t)*(.16+split)*(.045+.257*flare*flare)*(.28+.72*exposure)/(.9+2.8*plume);
    power*=.47+.53*abs(pitch);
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
    p.y+=r*(grain.x-.5)*(.035+.38*(1.-n.y))*(.48+.52*abs(pitch));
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
  gl_Position=project(vec3(origin+xy*unit,0.));
}`;

export const BOW_FS = FHEAD + /* glsl */ `
in vec2 crossSection;
in vec3 radiance;
void main(){
  if(uPass==2){
    float a=crossSection.x,v=crossSection.y;
    float curl=radiance.x,age=radiance.y;
    float t=a+.046*curl+.018*sin(11.*a+2.*v+age);
    float ripple=sin(19.*t-4.*v+1.71*age);
    float wave=sin(7.*t+v-.86*age);
    float rib=.5+.5*cos(33.*t+2.1*ripple+v);
    float lines=.5+.5*cos(116.*t+2.*ripple+4.*wave);
    float d=v-.092-.009*ripple-.016*wave;
    float width=.003+.58*fwidth(d);
    float lip=exp(-abs(d)/width)*.0045/width+.25*exp(-abs(d)*48.);
    float echo=exp(-abs(d-.044-.023*wave)/width)*.0019/width;
    float glint=.60+.36*wave+.18*ripple;
    float dark=.49+.18*wave+.17*rib+.08*lines;
    float weight=radiance.z*(1.-smoothstep(1.1,1.78,abs(a)))*
      smoothstep(0.,.046,v)*(1.-smoothstep(.44,1.,v));
    vec3 cobalt=vec3(.008,.04,.165);
    vec3 copper=mix(vec3(.17,.43,.95),vec3(1.,.43,.109),.58+.39*wave);
    vec3 shine=cobalt*dark+copper*(rib*.16+.076*lines)*glint;
    shine+=(lip+.47*echo)*(vec3(1.,.365,.038)+glint*vec3(.63,.64,.41));
    o=weight*vec4(shine,dark*.88);
    return;
  }
  float r=dot(crossSection,crossSection);
  o=vec4(radiance*exp(-4.7*r),0.);
}`;
