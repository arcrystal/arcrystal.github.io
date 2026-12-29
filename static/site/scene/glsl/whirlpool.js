// Ejecta wind into the solar nursery. Each gas sheet and its loose
// grains share a path in the inclined orbital plane. Outer material
// still moves outward while the leading fork falls towards the star.
import { STELLAR_FLOW, SN_GRAVITY } from './remnants.js';
import { STARDUST } from '../dew-config.js';

const folds = STARDUST.folds;

const CURVE = STELLAR_FLOW + SN_GRAVITY + /* glsl */ `
float riverTime(float P) {
  return (acClocks(P).y-acClocks(.10).y)/(acClocks(.34).y-acClocks(.10).y);
}
float riverAge(float arm,float P) {
  if(arm==${folds.arms-1}.) return smoothstep(.142,.192,P)*(1.-smoothstep(.242,.312,P));
  float offset=.012*mod(arm,3.);
  return smoothstep(${folds.start}+offset,.193+offset,P)*(1.-smoothstep(.270+offset,.366+offset,P));
}
// The last copper filament rises across the near edge of the disc.
// Its tip can wind twice around the hot core before the broad knot
// in its tail has slipped overhead. The two lips roll off opposite
// sides of the same twisting cross section.
vec4 copperFold(float d,float v,float time) {
  float travel=time-.225;
  float crest=exp(-15.*(d-.54)*(d-.54));
  float wrap=sin(11.*d-2.4*time)+.23*sin(24.*d+1.91*time);
  float spin=3.5+2.1/(d+.082);
  float phi=1.1+2.03*d-travel*spin+.094*wrap;
  float release=1.-smoothstep(.38,.88,time);
  float r=(.039+.98*d)*(.52+.48*release);
  float width=(.058+.079*d+.15*crest)*(.58+.42*release);
  float twist=1.03+.82*sin(8.4*d+4.6*time);
  float h=crest*(.19+.18*smoothstep(.18,.42,time)+.084*wrap);
  h-=.12*smoothstep(.68,1.,d);
  r+=width*v*cos(twist);
  h+=width*(v*sin(twist)-.38*v*v*wrap);
  phi+=v*.174*crest;
  vec2 p=r*vec2(cos(phi),sin(phi));
  float z=.84*p.y+.54259*h;
  p.y=.54259*p.y-.84*h;
  float projection=1./max(.31,1.-.84*z);
  return vec4(snOrbit(p,SN_TILT)*projection,z,projection);
}
// d runs from the head to the trailing end of the plume. v is a
// coordinate across its section. The outer arms are inclined to one
// another, and curl up into our path near the bottom of the frame.
vec4 riverPoint(float arm,float d,float v,float t,float seed) {
  if(arm==${folds.arms-1}.)return copperFold(d,v,t);
  float side=mod(arm,3.);
  float lane=floor(arm/3.);
  float phase=1.96*side+.37*lane+.37*seed;
  float a=t*1.13;
  float rise=smoothstep(.02,.61,t);
  float sink=smoothstep(.42,1.17,t);
  float tilt=mix(.87,.39,rise)+.18*sink;
  float oblique=sqrt(1.-tilt*tilt);
  float bend=seed*7.93+d*8.4;
  float ripple=sin(bend+.89*a)+.39*sin(2.37*bend-.61*a);
  float roll=sin(9.1*d-3.2*a+phase);
  float radius=.045+1.67*d+.11*lane;
  float wind=acIntegratedRamp(a,.04,.36);
  // A short segment of one arm bifurcates well outside the core.
  float fork=smoothstep(.29,.67,d);
  float phi=-1.59+phase+.53*d+.11*ripple
     -wind*(.35+4.6/(.36+radius*(.78+.29*radius)));
  float r=radius*(.65+.34*rise-.72*sink);
  r+=.14*ripple*sqrt(d)*(.49+.31*lane)*(1.-sink);
  float width=(.235+.38*d)*(1.-.73*sink)*(.86+.25*roll);
  float h=(.056*ripple+.047*roll+.044*(lane-1.))*sqrt(d)*(1.-sink);
  // Roll the edge towards us as the bank comes into the foreground.
  h+=.28*sin(phase+1.61-3.71*d-2.3*t)*rise*(1.-sink)*d;
  float twist=.94+.72*sin(4.22*d+1.73*a+seed*5.);
  r+=v*width*cos(twist);
  h+=v*width*sin(twist);
  phi+=.13*v*fork;
  vec2 p=r*vec2(cos(phi),sin(phi));
  float z=p.y*oblique+h*tilt;
  p.y=tilt*p.y-h*oblique;
  float projection=1./max(.23,1.-.56*z);
  return vec4(snOrbit(p,SN_TILT)*projection,z,projection);
}
`;

export const RIVER_VS = CURVE + /* glsl */ `
out vec3 cloud;
flat out vec4 family;
void main() {
  // Split across the thickness as well as along the arc. Otherwise
  // the inside of a sharp turn crosses its own triangles at the lip.
  float arm=float(gl_InstanceID/${folds.strips});
  float P=transitP(uH);
  float t=riverTime(P);
  vec2 wh=acData(0).xy;
  vec3 star=snGravity(wh,P);
  float seed=hash(vec2(arm+71.,7.4));
  float d=float(gl_VertexID>>1)/${folds.segments}.;
  float v=float(gl_InstanceID%${folds.strips}+(gl_VertexID&1))*2./${folds.strips}.-1.;
  vec4 xyz=riverPoint(arm,d,v,t,seed);
  cloud=vec3(d,v,xyz.z);
  family=vec4(seed,t,riverAge(arm,P),arm);
  vec2 pos=(star.xy+xyz.xy*star.z)*uRegion.zw/wh;
  gl_Position=raceProject(vec3(pos,0.));
}
`;
export const RIVER_FS = /* glsl */ `
in vec3 cloud;
flat in vec4 family;
float billow(float x,float w) { return exp(-x*x/(w*w)); }
void main() {
  float seed=family.x,t=family.y,arm=family.w;
  float d=cloud.x,v=cloud.y,z=cloud.z;
  float ends=smoothstep(.019,.174,d)*(1.-smoothstep(.72,1.,d));
  float edge=1.-smoothstep(.48,.994,abs(v));
  // Irregular gaps are transparent all the way to the old star field.
  float cover=ends*edge*family.z;
  // Evaluate derivatives before a neighbour can be discarded.
  float width=(fwidth(d)*27.+fwidth(v)*1.75)*min(uRegion.z,uRegion.w)/810.;
  if(cover<.002)discard;
  vec2 p=vec2(8.4*d-1.2*t,v*1.26)+71.*seed;
  vec2 shear=vec2(fbm3(p),fbm3(p+7.2))-.4375;
  vec2 f=OCT*p+1.26*shear;
  float wave=fbm3(f+.25*t)-.43;
  float bank=fbm3(f*2.27+wave*1.9)-.43;
  float grain=fbm3(6.74*f+bank*2.26)-.43;
  float lace=fbm3(21.7*f+2.8*grain)-.43;
  float jet=noise(80.*f+2.2*lace)-.5;
  float offset=v+.81*shear.y+.65*wave+.27*bank+.108*grain+.046*lace+.017*jet;
  float fork=smoothstep(.29,.62,d);
  float ridge=min(abs(offset+.15),abs(offset+.15-.36*fork-.14*wave));
  float lip=billow(ridge,.048)+.51*billow(ridge-.139-.13*bank,.021);
  float height=wave+.52*bank+.34*grain+.13*lace;
  float eddy=smoothstep(-.22,.28,shear.x+.58*height);
  float spine=billow(ridge,.25)*(.47+1.28*eddy);
  float shadow=smoothstep(-.19,.22,height+.62*shear.y)*billow(offset-.11,.39);
  float strands=billow(height-.13-.28*shear.y,.031)+.72*billow(lace+.32*bank+.49*grain,.042);
  float filament=billow(ridge+.067*grain+.033*lace,.021)*(.67+1.46*bank+.6*jet);
  float depth=smoothstep(-.78,.94,z);
  float nearFold=step(${folds.arms-1}.,arm)*smoothstep(-.13,.39,z);
  float knot=smoothstep(-.04,.45,shear.x+height+.21*lace);
  float warm=clamp(.07+1.1*t-.71*d+.44*shear.y+.42*(1.-mod(arm,2.)),0.,1.);
  warm=mix(warm,.92,nearFold);
  vec3 hue=mix(vec3(.33,.58,.84),vec3(1.,.49,.17),warm);
  vec3 cream=mix(vec3(.77,.88,1.),vec3(1.,.85,.59),warm);
  vec3 light=hue*(.079+.17*height+.13*strands)*spine;
  light+=cream*(.41*lip+.53*filament+.21*strands*spine)*(.15+.85*knot);
  light*=1.-.87*shadow;
  light+=hue*(.11+.19*depth)*billow(offset+.071,.12)*shadow*(1.+bank+grain);
  float alpha=clamp(.60*spine+1.63*shadow+.24*lip,0.,.96);
  if(nearFold>0.){
    float divide=.36*fork+.17*wave;
    float waist=billow(offset-.14,.48);
    float hollow=smoothstep(-.35,.038,bank+.61*grain+.33*lace+.14*jet);
    float density=waist*(.23+1.17*hollow);
    // At the crest the two hot lips span hundreds of pixels. Resolve
    // the filaments along the flow, with dark, ragged rifts across them.
    vec2 ribs=vec2(47.*d-4.1*t,16.*offset)+vec2(grain,2.6*bank);
    float tuft=fbm3(ribs+2.37*lace)-.4375;
    float silk=fbm3(ribs*vec2(3.4,5.8)+vec2(3.27*tuft,1.55*grain))-.4375;
    float grit=noise(16.*ribs+3.2*silk)-.5;
    float wisp=.12*tuft+.067*silk+.024*grit;
    float lip1=ridge-.024+wisp;
    float lip2=offset+.15-divide-.12*grain+.52*wisp;
    float thread=billow(lip1,.008)+.47*billow(lip1-.044-.052*lace,.005);
    thread+=.72*billow(lip2,.007)+.38*billow(lip2+.051+.125*tuft,.006);
    float flare=billow(lip1,.066)+.59*billow(lip2,.084);
    float coal=smoothstep(.022,.41,.48*bank+tuft+.72*silk+.28*grit);
    float shine=smoothstep(-.24,.36,.51*height+tuft-.77*silk+.46*jet);
    vec3 ember=mix(vec3(.84,.34,.16),vec3(1.,.62,.32),shine);
    vec3 spark=mix(ember,vec3(1.,.92,.77),.25*knot+.72*shine);
    vec3 fire=ember*flare*(.051+.21*coal+.35*shine*shine);
    fire+=spark*(thread*(.13+.9*coal)+.13*strands*flare)*(.31+.96*shine);
    float direct=.24+1.13*knot+.35*silk;
    light*=1.-nearFold*.83*min(1.,density);
    light+=nearFold*(fire*direct*hollow+vec3(.012,.016,.023)*density);
    alpha=max(alpha,nearFold*min(.97,density));
  }
  // Scattered light under the crest separates it from the far wall.
  light+=hue*(.01+.075*eddy)*spine;
  light*=mix(3.55,2.15,smoothstep(.60,1.08,t));
  vec3 peak=vec3(max(light.x,max(light.y,light.z)));
  light/=1.+mix(.52*peak,.89*light,nearFold);
  vec4 col=vec4(light+vec3(.009,.018,.038)*alpha,alpha);
  o=col*cover*(.57+.46*depth)*(1.-smoothstep(.072,.51,width));
}
`;

export const STARDUST_VS = CURVE + /* glsl */ `
out vec2 patchUV;
flat out vec4 patchLight;

void main() {
  float P=transitP(uH);
  int id=gl_InstanceID;
  vec2 wh=acData(0).xy;
  vec3 star=snGravity(wh,P);
  vec2 tag=vec2(id%317,id/317);
  vec2 a=hash2(tag+5.2401), b=hash2(tag+31.113), c=hash2(tag+82.56);
  vec2 uv=QUAD[gl_VertexID]*2.-1.;
  // Sample the actual corrugated arm on both sides of the shutter.
  // The spread increases near the outer edge where the wake breaks.
  float arm=mod(float(id),${folds.arms}.);
  float seed=hash(vec2(arm+71.,7.4));
  float t=riverTime(P);
  float d=.02+.976*a.x;
  float flank=sin(38.*d+seed*27.)*.19+.12*sin(79.*d+seed*9.);
  float v=flank+(a.y-.54)*(.37+2.71*b.x*b.x)+.29*smoothstep(.26,.59,d)*step(.75,b.y);
  float time=t+.035*(b.y-.5)*b.x;
  vec4 wing=riverPoint(arm,d,v,time,seed);
  vec4 before=riverPoint(arm,d,v,time-.0013,seed);
  vec2 pos=star.xy+star.z*wing.xy;
  vec2 velocity=star.z*(wing.xy-before.xy);
  float visibility=riverAge(arm,P)*(.81+1.78*smoothstep(-.34,.76,wing.z));
  visibility*=smoothstep(.019,.18,d)*(1.-smoothstep(.84,1.,d));
  vec3 tint=mix(vec3(.56,.74,.95),vec3(1.,.65,.26),smoothstep(.1,.85,t+.48*seed-.41*d));
  float size=clamp(wing.w*.93+.47,.87,3.8)*(1.07+1.57*c.x*c.x);
  float streak=min(length(velocity),11.*size);
  vec2 axis=normalize(velocity+vec2(.0001,.0001));
  vec2 pt=pos*uRegion.zw/wh;
  pt+=axis*uv.x*(size+streak)+vec2(-axis.y,axis.x)*uv.y*size;
  patchUV=uv;
  float heat=(.14+1.08*pow(c.y,4.))*(.68+.54*c.x)*visibility;
  patchLight=vec4(tint*heat*inversesqrt(1.+streak/size),heat*.29);
  gl_Position=raceProject(vec3(pt,0.));
}
`;

export const STARDUST_FS = /* glsl */ `
in vec2 patchUV;
flat in vec4 patchLight;
void main() {
  float r=dot(patchUV,patchUV);
  o=patchLight*(.76*exp(-6.7*r)+.24*exp(-2.84*r));
}
`;
