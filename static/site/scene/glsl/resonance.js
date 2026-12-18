// A fine line of ink from the bridge lifts from the foot of About.
// Its individual marks separate as the currents gather. Keep the same
// indices all the way to the magnetic poles so scrubbing never swaps particles.
import { VHEAD, FHEAD } from './units.js';
import { WAVE } from './vortex-release.js';
import { FORMATION } from './vortex-formation.js';

import { FIELD } from '../pulsar-field.js';

export const MARKS = 224;
export const SHELLS = 3;

export const RESONANCE_VS = VHEAD + WAVE + FORMATION + FIELD + /* glsl */ `
uniform float uTurn;
out vec2 uv;
flat out vec4 tint;
flat out float kind;
const int count=${MARKS};
const int groups=${SHELLS};

void main(){
  int id=gl_InstanceID;
  int band=(id/count)%groups;
  float k=float(band);
  bool mark=id<groups*count;
  vec2 rnd=hash2(vec2(float(id),7.03)), pair=hash2(vec2(float(id),1.37));
  float P=transitP(uH);
  float S=uStorm.w;
  float t=(float(id%count)+.5)/float(count);
  float side=band==1?-1.:1.;
  float closeUp=smoothstep(-.178,-.072,P);
  float light=smoothstep(-.20,-.119,P);
  float curl=smoother((P+.125)/.242);
  float heat=smoothstep(-.138,-.018,P);
  float opening=smoother((P-.242)/.177);
  float upper=band==1?1.:0.;
  float live=band==1?uFormation.z:band==2?smoothstep(.128,.305,P):light;
  if(!mark) live*=smoothstep(-.082,.113,P);
  live*=1.-smoothstep(mark?.45:.51,.81,P);
  if(live<.001){gl_Position=GONE;return;}

  // The rail starts under the outgoing copy. It spans the screen
  // before its ink is carried into the rising current.
  float desktop=smoothstep(.88,1.24,uView.x/uView.y);
  float span=uView.x*mix(.90-.46*desktop,1.04,closeUp);
  vec2 printAt=uView*vec2(mix(.5+.21*desktop,.50,closeUp),mix(.936,.743,closeUp));
  printAt.x+=(t-.5)*span;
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

  // The old phase index becomes latitude on a closed field line.
  // Bend the leading end against the surface first. Keep the same seed
  // on each grain as it descends, contracts and leaves the pole.
  float age=opening*(1.-.51*t*(1.-opening));
  float arclength=mix(t*.50,1.-t*.50,upper);
  float bearing=2.4*k+.16*(rnd.x-.5)+.51*fleck;
  float reach=.41+.22*k+.31*fleck;
  vec3 field=dipole(arclength,bearing,reach,1.);
  vec3 ahead=dipole(arclength+.003,bearing,reach,1.);
  vec2 normal=normalize(observe(ahead)-observe(field)+.00001);
  vec3 target=vec3(lens.xy+observe(field)*lens.z,field.z*min(lens.z,430.));
  target.xy=mix(target.xy,.5*uView,target.z/FOCAL);
  vec3 point=mix(vec3(.5*uView,0.)+coil,target,age);
  if(band==0)point=mix(vec3(printAt,0.),point,curl);
  float front=smoothstep(-.18,.19,point.z/min(S,716.));
  vec3 blue=vec3(.048,.64,1.);
  vec3 gold=vec3(1.,.51,.087);
  vec3 ice=vec3(.19,.94,.93);
  vec3 paint=band==1?gold:band==2?ice:blue;
  float nearBead=exp(-3.9*(1.-cos(phase-2.*spin.x+k)));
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
    // Adjacent samples overlap just enough to form a continuous stroke.
    // The two frequencies modulate the lengths of the orbiting marks.
    halfWidth=mix(.82*span/float(count),halfWidth,smoothstep(0.,.36,curl));
    float taper=pow(max(0.,sin(PI*t)),.65);
    float beat=taper*abs(.46*sin(2.1*phase-.7)-.40*cos(1.36*phase-.24));
    float length=mix(.64+.58*taper,S*(.002+.061*beat),curl);
    length*=facing*mix(1.,.48+.65*nearBead,opening)*(1.-.93*opening);
    point.xy+=uv.y*dir*length+uv.x*vec2(-dir.y,dir.x)*halfWidth;
    float lit=.42+.53*front+.52*nearBead;
    tint=vec4(mix(vec3(.08,.101,.134),paint,heat),live*mix(.95,lit,heat));
    kind=0.;
  }else{
    float twinkle=.5+.5*cos(float(id)+uTime*2.44);
    float size=clamp(S*.00157,.84,1.9)*(1.+pair.y*pair.y+twinkle*.7);
    point.xy+=size*uv;
    float l=(.39+.61*front)*(.16+.58*pair.y+.25*twinkle*twinkle);
    l*=clamp(S/490.,.71,1.53);
    tint=vec4(paint,live*l*(.63+nearBead));
    kind=1.;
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
  o=vec4(col*tint.a,0.);
}`;
