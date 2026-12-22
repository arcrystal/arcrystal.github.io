// The train windows and broken strokes on the river close into two
// opposing currents. Keep the same indices all the way to the magnetic
// poles so scrubbing never swaps particles.
import { VHEAD, FHEAD } from './units.js';
import { FOLD } from './vortex-release.js';
import { FORMATION } from './vortex-formation.js';

import { FIELD } from '../pulsar-field.js';

export const MARKS = 224;
export const SHELLS = 3;

export const RESONANCE_VS = VHEAD + FOLD + FORMATION + FIELD + /* glsl */ `
uniform float uTurn, uTurnRate;
uniform float uNight;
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
  float travel=uRiver.w;
  float opening=smoother((P-.245)/.157);
  float upper=band==1?1.:0.;
  float launch=smoothstep(.082+.045*t,.32+.043*t,travel);
  float curl=band==2?1.:smoother((travel-.19-.16*t)/.89);
  float gathered=smoothstep(-.036,.141,P);
  float live=band==2?smoothstep(.128,.305,P):launch;
  if(!mark) live*=mix(.27*smoothstep(.18,.57,travel),1.,gathered);
  live*=1.-smoothstep(mark?.45:.51,.81,P);
  if(live<.001){gl_Position=GONE;return;}

  float drift=mark?0.:(rnd.y-.5)/float(count);
  // Strip a little spray off each fast wall and pull it through the
  // throat. Retain the original t as its destination on the field line.
  float slip=mark?0.:smoothstep(.64,.99,pair.y)*smoothstep(.128,.263,P);
  float path=t*(1.-.83*slip);
  float phase=(path+drift)*TAU;
  float a=-side*phase*1.70+uTurn+k*2.26;
  float spread=mark?0.:pow(pair.x,2.8);
  float fleck=(rnd.x-.5)*spread;
  // These draws include thousands of tiny grains. Compute only the
  // shape in use before and after the crossover.
  vec3 point=vec3(0.);
  vec2 normal=vec2(1.,0.);
  if(opening<1.){
    // The ripples fan out into the same two wide mouths as the spirals.
    // Let widescreen compositions run well past the shorter dimension.
    float span=min(.49*uView.x,.79*S);
    float rad=mix(.016*S,span,pow(path,.94));
    float end=upper>.5?uFormation.y:uFormation.x;
    float y=mix(end,upper>.5?.108:.936,path);
    float converge=smoothstep(.146,.26,P);
    rad*=mix(.76,1.,path)*(1.-.25*converge*(1.-path));
    rad*=1.+fleck*.82+.14*slip;
    float z=.51*rad*sin(a);
    float lift=mix(.143,.193,converge)-(y-.5)*uView.y/FOCAL;
    float bend=side*rad*cos(a)*(.107+.063*sin(12.*t-1.31*uTime));
    vec3 coil=vec3(rad*cos(a),uView.y*(y-.5)+z*lift+bend+S*.17*fleck*smoothstep(0.,.26,t),z);
    // Carry the widest reflections through the same contraction as the
    // wind. Let them linger just beyond its rim as the field catches them.
    vec3 spiral=vec3(.5*uView,0.)+coil;
    vec3 pulled=foldWind(spiral,.5-.5*side*t,span,P);
    point=mix(spiral,pulled,.68);
  }
  if(opening>0.){
    // The old phase index becomes latitude on a closed field line.
    // Bend the leading end against the surface first. Keep the same seed
    // on each grain as it descends, contracts and leaves the pole.
    float arclength=mix(t*.50,1.-t*.50,upper);
    float bearing=2.4*k+.16*(rnd.x-.5)+.51*fleck;
    float reach=.41+.22*k+.31*fleck;
    vec3 field=dipole(arclength,bearing,reach,1.);
    // Absorb the last grains at the two footpoints. Hundreds of them
    // would otherwise accumulate over the rotating surface at once.
    live*=mix(1.,smoothstep(.064,.29,length(field)),opening);
    if(mark){
      vec3 ahead=dipole(arclength+.003,bearing,reach,1.);
      normal=normalize(observe(ahead)-observe(field)+.00001);
    }
    vec3 target=vec3(lens.xy+observe(field)*lens.z,field.z*min(lens.z,430.));
    target.xy=mix(target.xy,.5*uView,target.z/FOCAL);
    float age=opening*(1.-.51*t*(1.-opening));
    point=mix(point,target,age);
  }
  vec2 tangent=vec2(1.,0.);
  if(band!=2 && gathered<1.){
    // Preserve the spacing of the four carriages across the top strand.
    // Reflection has a different origin and parallax on every ripple.
    float windowX=.166+.14*floor(4.*t)+.005+.127*fract(4.*t);
    float sourceX=mix(.046+.908*t,windowX,upper);
    float delay=.117+.089*t+.071*spread;
    float depth=smoothstep(.04,1.,travel);
    float row=rnd.x*.054+.039*pair.x+(.043+.091*depth)*(1.-upper);
    vec2 source=vec2(uRiver.x+uRiver.z*(sourceX+.016*(rnd.y-.5)),
                     uRiver.y+uRiver.z*.026+S*(.057+row));
    // A shallow bank of water catches the window light. The near side
    // turns down towards the viewer, the distant side winds upwards.
    float fold=smoother((travel-delay)/mix(.54,.656,upper));
    float head=mix(uFormation.x,.295,upper);
    float sweep=phase*1.28+side*(1.12-3.35*fold-1.13*travel);
    float across=cos(sweep);
    float along=sin(sweep);
    float radius=(.007+.412*t)*S;
    float pitch=mix(.957-head,-.167,upper);
    vec3 run=vec3(.5*uView.x+radius*across,
      uView.y*(head+pitch*t)+.19*radius*along,
      .44*radius*along);
    float fan=4.*fold*(1.-fold);
    run.xy+=vec2((rnd.x-.5)*.054,(pair.x-.5)*.073)*S*(.15+fan+spread);
    vec3 arc=mix(vec3(source,0.),run,fold);
    arc.y+=S*fan*(.136+side*.089*cos(phase*1.2)+.04*fleck);
    float arrive=mix(curl,gathered,upper*.67);
    point=mix(arc,point,arrive);
    tangent=normalize(vec2(.412*across-8.04*radius/S*along,
        pitch*uView.y/S+.19*(.412*along+8.04*radius/S*across))+.001);
    tangent*=sign(tangent.x);
    tangent=normalize(mix(vec2(1.,0.),tangent,fold)+.001);
  }
  // The last turn before contact stretches the loose grains into
  // exposures tangent to the actual orbit, longest on the near wall.
  float speed=smoothstep(15.,104.,uTurnRate);
  float racing=speed*gathered*(1.-opening);
  float front=smoothstep(-.18,.19,point.z/min(S,716.));
  float compression=smoothstep(.244,.288,P)*(1.-smoothstep(.321,.397,P));
  live*=1.-.86*compression*(1.-smoothstep(.09,.32,length(point.xy-.5*uView)/S));
  vec3 blue=vec3(.048,.64,1.);
  vec3 gold=vec3(1.,.51,.087);
  vec3 ice=vec3(.19,.94,.93);
  vec3 paint=band==1?gold:band==2?ice:blue;
  float nearBead=exp(-3.9*(1.-cos(phase-2.*flow+k)));
  // A last pair of hot crests races down the existing currents. They
  // turn with the photographed marks and reach the tips at contact.
  float rush=1.-smoothstep(.068,contactP,P);
  float wave=path-rush;
  float intake=gathered*exp(-abs(wave)*mix(26.,8.,step(0.,wave)))*(1.-smoothstep(.25,.28,P));
  float charge=pow(.5+.5*cos(3.7*phase+uTurn+side),5.)*racing;
  live*=1.+intake*(.43+1.29*front);
  paint=mix(paint,vec3(1.),front*(.084+.39*nearBead+.23*charge+.22*intake));
  uv=QUAD[gl_VertexID%6]*2.-1.;
  if(mark){
    // Each mark still has two distinct ends, even when seen edge-on.
    // The bright dashes bend with the current, picking up speed across
    // the nearer turns. Leave a little of the old crosswise texture.
    vec2 coilDir=normalize(vec2(.37*cos(a)+side*sin(a)*t*6.,
      side*(.37-.53*t*cos(a)))+.001);
    vec2 reflected=vec2(-tangent.y,tangent.x);
    vec2 dir=normalize(mix(reflected,coilDir*sign(dot(reflected,coilDir)),gathered)+.001);
    if (gathered==1.) dir=coilDir;
    // Shorten the marks as their axes turn edge-on, avoiding any
    // discontinuity at the branch cut of a polar angle.
    vec2 mixed=mix(dir,normal,opening);
    float facing=max(.001,length(mixed));
    dir=mixed/facing;
    float halfWidth=clamp(.0012*S,.58,1.92)*(1.+1.13*intake);
    // The reflection breaks into short, irregular dashes before turning
    // edge-on and taking the original rhythm of the magnetic filaments.
    float glint=mix(1.3,.011*S,rnd.y)*(.84+.59*pair.x);
    halfWidth=mix(glint*(1.+.87*curl),halfWidth,gathered);
    float taper=pow(max(0.,sin(PI*t)),.65);
    float beat=taper*abs(.46*sin(2.1*phase-.7)-.40*cos(1.36*phase-.24));
    float length=mix(.42+.68*pair.y,S*(.002+.039*beat),gathered);
    length*=facing*mix(1.,.48+.65*nearBead,opening)*(1.-.93*opening);
    point.xy+=uv.y*dir*length+uv.x*vec2(-dir.y,dir.x)*halfWidth;
    float lit=.42+.53*front+.52*nearBead;
    vec3 reflection=mix(mix(vec3(.015,.287,.56),vec3(.11,.76,1.),uNight),
                        vec3(1.,.733,.267),upper);
    tint=vec4(mix(reflection,paint,curl),live*mix(.27+.68*rnd.x,lit,curl));
    kind=0.;
  }else{
    float twinkle=.5+.5*cos(float(id)+uTime*2.44);
    float size=clamp(S*.00157,.84,1.9)*(1.+pair.y*pair.y+twinkle*.7+.57*intake);
    // Exposure along the current joins a few grains into filaments,
    // leaving the suspended dust between them individually resolved.
    float thread=(1.-gathered)*smoothstep(.31,.83,travel)*pow(pair.y,5.);
    vec2 v=vec2(-sin(a),.19*cos(a)-side*.11*sin(a));
    float exposure=racing*path*(.0011+.016*pow(pair.x,3.))*(.56+.44*front);
    point.xy+=size*(uv+2.1*thread*uv.x*tangent)+S*exposure*uv.x*v;
    float l=(.39+.61*front)*(.16+.58*pair.y+.25*twinkle*twinkle);
    l*=clamp(S/490.,.71,1.53);
    tint=vec4(paint,live*l*(.63+nearBead+.6*charge)/(1.+.6*exposure*S/size));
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
