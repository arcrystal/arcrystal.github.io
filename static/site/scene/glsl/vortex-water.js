// A continuous skin on the two original helical paths. Each meridian
// uses the wind's geometry, so the sparks and the folds stay registered.
import { VHEAD, FHEAD } from './units.js';
import { CHARGE, FORMATION, FUNNEL } from './vortex-formation.js';
import { FOLD } from './vortex-release.js';

export const WATER_VS = VHEAD + FORMATION + FUNNEL + FOLD + /* glsl */ `
uniform float uTurn;
uniform vec2 divisions;
out vec4 sheet;
out vec3 world;

float glint(float dt,float width){
  float span=dt/width;
  return exp(-span*span);
}
void main(){
  float P=transitP(uH);
  float side=gl_InstanceID%2==0?-1.:1.;
  float gold=step(side,0.);
  float travel=uRiver.w;
  float lift=pickup(side);
  float unit=min(uView.x,uView.y);
  vec2 tangent;
  if(uPass==1) {
    // One bent highlight and the echo on its underside. Measure time in
    // river travel so the three beats stay under the train on both layouts.
    float light=.91*glint(travel-.100,.029)+.79*glint(travel-.214,.035)
              +glint(travel-.328,.031)+1.26*glint(travel-.442,.053);
    float extra=smoothstep(.407,.487,travel);
    float intake=smoothstep(-.10,contactP,P);
    float q=mix(.555,.738,gold)*(1.-intake);
    vec3 p=funnel(q,side,uTurn,1.,2.26*gold,P,tangent);
    // Let the near reflection slip free of the page a little later.
    vec2 ridge=uRiver.xy+uRiver.z*vec2(.579,.026);
    ridge.y+=unit*(.066+.037*smoothstep(.14,.46,travel)+.021*(1.-gold));
    float across=smoothstep(.386,.80,travel);
    p=mix(vec3(ridge,0.),p,across);
    float front=smoothstep(-.09,.06,p.z/unit);
    float energy=mix(.91*extra,light+.62*extra,gold);
    energy*=mix(1.,.29+.78*front,across)*(1.-smoothstep(.168,.232,P));
    vec2 uv=2.*QUAD[gl_VertexID]-1.;
    float size=unit*mix(.059,.094,extra)*(1.-.59*intake);
    vec2 dir=normalize(mix(vec2(1.,0.),tangent,.42*across));
    world=p;
    p.xy+=size*(dir*uv.x+vec2(-dir.y,dir.x)*uv.y*.48);
    gl_Position=project(p);
    sheet=vec4(uv,gold,energy);
    return;
  }

  // The paper lifts on the same curve. Keep the blue folds broad and
  // heavy and the ridges of the gold current more sharply pleated.
  float q=float(gl_VertexID>>1)/divisions.x;
  float v=(float(gl_InstanceID>>1)+float(gl_VertexID&1))/divisions.y;
  float a=TAU*v;
  float curl=.48*sin(3.*a+5.*q+side)+.29*cos(5.*a+q*3.);
  float roll=1.61*uTime+P*4.;
  float pleat=sin(4.*a+.61*sin(2.*a-3.*q)+roll)+.47*cos(7.*a+q*4.-roll);
  float width=1.+(.16-.072*gold)*pleat+.059*curl;
  vec3 p=funnel(q,side,uTurn,width,a+2.26*gold+.11*curl,P,tangent);
  p.y+=unit*lift*q*(.019*pleat+.011*curl);
  world=foldWind(p,.5-.5*side*q,mouthRadius(),P);
  gl_Position=project(world);
  float life=smoothstep(.32,.82,travel)*(1.-smoothstep(.265,.363,P));
  sheet=vec4(q,a,gold,life);
}`;

export const WATER_FS = FHEAD + CHARGE + /* glsl */ `
in vec4 sheet;
in vec3 world;
float fibre(float phase,float width){
  float footprint=min(1.,fwidth(phase)*.63);
  float d=(fract(phase+.5)-.5)/(width+footprint);
  return mix(exp(-d*d)*width/(width+footprint),width*1.77,smoothstep(.18,.56,footprint));
}
float line(vec2 p,vec2 a,vec2 b){
  vec2 v=b-a;
  return length(p-a-clamp(dot(v,p-a)/dot(v,v),0.,1.)*v);
}
void main(){
  float gold=sheet.z;
  vec3 edge=mix(vec3(.04,.52,1.),vec3(1.,.53,.074),gold);
  vec3 white=mix(vec3(.57,.94,1.),vec3(1.,.91,.62),gold);
  if(uPass==1){
    vec2 p=sheet.xy;
    p.y+=.046*sin(11.*p.x-4.*uTime);
    vec2 a=vec2(-.78,.10),b=vec2(.19,-.037),c=vec2(-.18,-.143),d=vec2(.73,-.26);
    float dist=min(line(p,a,b),min(line(p,b,c),line(p,c,d)));
    float k=dist/max(.028,.58*fwidth(p.y));
    float bright=exp(-k*k)+.35*exp(-dist*14.);
    float bloom=exp(-5.9*length(p*vec2(.78,1.34)));
    float arc=1.-smoothstep(.40,.97,length(p));
    float light=sheet.w*arc;
    float underside=exp(-abs(p.y-.14)*8.)*(1.-smoothstep(-.13,-.025,-.2+1.4*uH));
    float shade=min(.8,light*(.58*exp(-dist*6.4)+.34*underside));
    vec3 glint=light*(edge*(1.63*bloom+.49*bright)+white*bright);
    o=vec4(glint+shade*edge*.37,shade);
    return;
  }

  float q=sheet.x,a=sheet.y;
  float P=-.2+1.4*uH;
  vec3 n=normalize(cross(dFdx(world),dFdy(world)));
  vec3 view=normalize(vec3(.5*uView,1100.)-world);
  float sheen=pow(max(0.,1.-abs(dot(n,view))),3.);
  float front=smoothstep(-.20,.22,world.z/min(uView.x,uView.y));
  float twist=a+.103*sin(4.*a+.46*uTime+5.*q)+.028*cos(11.*a+1.3*q+uTime);
  float run=twist+.034*sin(7.*twist+6.*q+uTime);
  float fold=.5+.5*cos(3.*twist+2.9*q+1.3);
  float silk=.68*fibre(3.1831*run,.046)+.44*fibre(11.3000*run,.020);
  float impulse=recoil(P,q);
  float depth=(.095+.22*fold+.37*sheen)*(.49+.51*front);
  vec3 pigment=mix(vec3(.002,.042,.246),vec3(.56,.133,.009),gold);
  vec3 c=pigment*depth+edge*(.114*sheen+silk*.38)*(.36+.64*fold);
  c+=white*(.17*silk*silk+impulse*(.15+.52*silk+.19*fold));
  float weight=sheet.w*smoothstep(0.,.084,q)*(1.-smoothstep(.78,1.,q));
  o=vec4(c,depth*.86)*weight;
}`;
