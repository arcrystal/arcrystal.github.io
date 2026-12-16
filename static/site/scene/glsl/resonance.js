// The ink printed on the About page appears again at its lower edge. Each
// stroke gets two more impressions. Their tips draw nested, inclined orbits
// as the hot and cold currents meet. Keep one parameterisation all the way
// from the impression to the disk so scrubbing never swaps particles.
import { VHEAD, FHEAD } from './units.js';
import { WAVE } from './vortex-release.js';
import { FORMATION } from './vortex-formation.js';

export const MARKS = 224;
export const SHELLS = 3;

export const RESONANCE_VS = VHEAD + WAVE + FORMATION + /* glsl */ `
uniform float uTurn;
out vec2 uv;
flat out vec4 tint;
flat out float kind;
const int count=${MARKS};
const int groups=${SHELLS};

// Same normalised contours as the rects of .thread-wave. Preserve the
// crossing and turn the *ends* into particles while the ink is stretching.
vec2 printEnds(float t) {
  float a=TAU*t;
  float env=pow(max(0.,sin(.5*a)),.65);
  return env*vec2(.46*sin(2.1*a-.7),.40*cos(1.36*a-.24));
}

void main(){
  int id=gl_InstanceID;
  int band=(id/count)%groups;
  float k=float(band);
  bool mark=id<groups*count;
  bool bead=id>=groups*count && id<groups*(count+1);
  if(bead){band=id-groups*count;k=float(band);}
  vec2 rnd=hash2(vec2(float(id),7.03)), pair=hash2(vec2(float(id),1.37));
  float P=transitP(uH);
  float S=uStorm.w;
  float t=(float(id%count)+.5)/float(count);
  float side=band==1?-1.:1.;
  float closeUp=smoothstep(-.178,-.072,P);
  float light=smoothstep(-.20,-.119,P);
  float curl=smoother((P+.125)/.242);
  float heat=smoothstep(-.138,-.018,P);
  float opening=smoother((P-.223)/.239);
  float fold=diskFold(P);
  float collapse=smoothstep(.783,.945,P);
  float upper=band==1?1.:0.;
  float live=band==1?uFormation.z:band==2?smoothstep(.128,.305,P):light;
  if(!mark) live*=bead?smoothstep(.254,.443,P):smoothstep(-.082,.113,P);
  live*=1.-smoothstep(.847,.97,P);
  if(live<.001){gl_Position=GONE;return;}

  // Place the first impression just below the outgoing copy. Stretch
  // its two contours into the opposite lips of the rotating hourglass.
  vec2 ink=printEnds(t);
  float inkScale=mix(.062,.263,closeUp)*S;
  float desktop=smoothstep(.88,1.24,uView.x/uView.y);
  vec2 printAt=uView*vec2(mix(.5+.21*desktop,.50,closeUp)+(t-.5)*mix(.90-.46*desktop,1.04,closeUp),
                        mix(.936,.743,closeUp));
  printAt.y+=.5*(ink.x+ink.y)*inkScale;
  float stroke=.5*(abs(ink.x-ink.y)+.02)*inkScale;
  float drift=mark?0.:(rnd.y-.5)/float(count);
  float phase=(t+drift)*TAU;
  float rad=mix(.096,.433,t)*S;
  float end=upper>.5?uFormation.y:uFormation.x;
  float y=mix(end,upper>.5?.11:.91,t);
  float a=side*(phase*1.7-.37*uTurn)+k*2.26;
  float spread=mark?0.:pow(pair.x,2.8);
  float fleck=(rnd.x-.5)*spread;
  float converge=smoothstep(.146,.26,P);
  rad*=mix(.54,1.,t)*(1.-.37*converge);
  rad*=1.+fleck*.82;
  vec3 coil=vec3(rad*cos(a),uView.y*(y-.5)+.143*rad*sin(a)+S*.11*fleck,
                 rad*sin(a)*.63);

  // The intercepted waves turn through three planes. Close up as the
  // main axis rolls and the focus travels toward the point of ignition.
  float speed=.144*uTurn+.27*uTime;
  float micro=.82*speed+.90*k;
  float sweep=bead?micro*2.:phase+speed*.36;
  float fl=bead?0.:fleck;
  float plane=PI*(k-1.)/3.;
  float roll=-1.02+1.61*smoothstep(.222,.717,P);
  float twist=mix(roll+plane,-atan(waveSlope),fold);
  float tilt=.315+.143*sin(1.45+speed*.86+k)+.68*fl;
  float radius=S*(.171+.226*smoother((P-.229)/.329));
  radius*=1.+.043*sin(2.*sweep+2.2*k+.28*speed)+fl*.68;
  float rho=radius*mix(1.,.75+.17*k,fold)*(1.-.93*collapse);
  float disk=fold*(1.16*k+.31*speed+.69*fl);
  float angle=sweep+disk;
  vec2 axis=vec2(cos(angle),sin(angle)*mix(tilt,.355,fold));
  vec2 normal=rot(twist)*normalize(vec2(axis.x*tilt,sin(angle))+.0001);
  vec3 orbit=vec3(rho*rot(twist)*axis,rho*.67*sin(angle));
  vec3 point=mix(coil,orbit,opening);
  vec2 centre=atomicCentre(uView,P);
  point.xy+=mix(centre,.5*uView,point.z/FOCAL);
  if(band==0)point=mix(vec3(printAt,0.),point,curl);
  // The camera's distance scales with the subject on large displays.
  // Keep the front lobe inside its frame on both 4K and phone screens.
  point.z*=min(1.,716./S);
  float front=smoothstep(-.18,.19,point.z/min(S,716.));
  vec3 blue=vec3(.048,.64,1.);
  vec3 gold=vec3(1.,.51,.087);
  vec3 ice=vec3(.19,.94,.93);
  vec3 paint=band==1?gold:band==2?ice:blue;
  float nearBead=exp(-3.9*(1.-cos(sweep-2.*micro)));
  paint=mix(paint,vec3(1.,.78,.46),fold*.67);
  paint=mix(paint,vec3(1.),front*(.084+.39*nearBead));
  uv=QUAD[gl_VertexID%6]*2.-1.;
  if(mark){
    // Each mark still has two distinct ends, even when seen edge-on.
    vec2 coilDir=normalize(vec2(cos(a)*.42,side)+.001);
    vec2 dir=normalize(mix(vec2(0.,1.),coilDir,band==0?curl:1.)+.001);
    // Shorten the marks as their axes turn edge-on, avoiding any
    // discontinuity at the branch cut of a polar angle.
    vec2 mixed=mix(dir,normal,opening);
    float facing=max(.001,length(mixed));
    dir=mixed/facing;
    float halfWidth=clamp(.0012*S,.58,1.92);
    float length=mix(stroke,S*(.002+.061*abs(ink.x-ink.y)),curl);
    length*=facing*mix(1.,.48+.65*nearBead,opening)*(1.-.9*collapse);
    point.xy+=uv.y*dir*length+uv.x*vec2(-dir.y,dir.x)*halfWidth;
    float lit=.42+.53*front+.52*nearBead;
    tint=vec4(mix(vec3(.08,.101,.134),paint,heat),live*mix(.95,lit,heat));
    kind=0.;
  }else{
    float twinkle=.5+.5*cos(float(id)+uTime*2.44);
    float size=bead?S*.105:clamp(S*.00157,.84,1.9)*(1.+pair.y*pair.y+twinkle*.7);
    point.xy+=size*uv;
    float l=(.39+.61*front)*(.16+.58*pair.y+.25*twinkle*twinkle);
    l*=clamp(S/490.,.71,1.53);
    tint=vec4(paint,live*(bead?1.:l*(.63+nearBead)));
    kind=bead?2.:1.;
  }
  gl_Position=project(point);
}`;

export const RESONANCE_FS = FHEAD + /* glsl */ `
in vec2 uv;
flat in vec4 tint;
flat in float kind;
void main(){
  if(kind<.5){
    float a=tint.a*(1.-smoothstep(.28,1.,abs(uv.x)));
    o=vec4(tint.rgb*a,min(1.,a*.89));
    return;
  }
  float d=dot(uv,uv);
  vec3 col=tint.rgb*(exp(-d*6.)+.14*exp(-d*2.5));
  if(kind>1.5){
    float r=sqrt(d);
    vec2 p=abs(uv);
    float spike=exp(-p.x*3.8-p.y*122.)+.62*exp(-p.y*5.7-p.x*112.);
    col=tint.rgb*(.64*exp(-r*4.)+exp(-r*10.))+vec3(1.,.98,.91)*(1.35*exp(-d*288.)+.8*spike);
  }
  o=vec4(col*tint.a,0.);
}`;
