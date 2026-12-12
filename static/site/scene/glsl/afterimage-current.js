// Stepped leaders travel off the moving sources, then a thinner fork
// peels off each branch. Phase depends on distance along the shot, so
// even the brief connections between the two heads retrace on rewind.
import { CITY_COMMON } from './afterimage-city.js';
import { CONTACT, LIFT } from '../afterimage-plan.js';

export const ARC_STEPS=64;
export const ARC_COUNT=5*3; // two sources × two leaders, one bridge, each with two forks
export const LEADER=/* glsl */`
out float crossArc;
out vec3 energy;
float jag(float distance,float seed){
  vec2 i=vec2(floor(distance),seed);
  return mix(hash(i),hash(i+vec2(1,0)),fract(distance))-.5;
}
vec2 leader(vec2 start,vec2 end,float s,float seed){
  vec2 d=end-start;
  float bend=.287*jag(s*4.,seed)+.152*jag(s*11.,seed+3.)+
    .082*jag(s*29.,seed+17.)+.053*jag(s*61.,seed+8.);
  float neck=1.-sq(2.*s-1.);
  return mix(start,end,s)+neck*(vec2(-d.y,d.x)*bend+.039*d*jag(53.*s,seed+13.));
}
`;
export const CURRENT_VS=CITY_COMMON+LEADER+/* glsl */`
void main(){
  int channel=gl_InstanceID/3;
  bool pink=channel%2==1,bridge=channel==4;
  float i=float(channel),fork=float(gl_InstanceID%3);
  float a=float(gl_VertexID/2)/${ARC_STEPS}.;
  float clock=t*(57.+4.*i)+.419*i;
  float seed=floor(clock)+101.*i,age=fract(clock);
  vec4 now=sources(t);
  vec2 start=pink?now.zw:now.xy;
  float m=min(1.,uPixels.x/uPixels.y);
  float fly=smoothstep(${LIFT}-.03,${LIFT}+.031,t);
  float hall=smoothstep(.434,.489,t);
  float power=smoothstep(.019,.058,t)*(1.-smoothstep(.688,${CONTACT},t));
  float turn=hash(vec2(seed,23.));
  float k=hash(vec2(seed,7.));
  float angle=turn*6.283;
  vec2 aim=vec2(cos(angle),sin(angle));
  float lengthScale=sqrt(m)*(.072+.104*k)*(.64+.91*fly);
  vec2 end=start+aim*lengthScale;
  if(bridge){
    // A shared stroke across the gap as the pair leave the board, dive
    // under the bridge and thread the rings of the sluice.
    end=now.zw;
    float gate=exp(-sq((t-.201)/.019))+exp(-sq((t-.357)/.019))+
      exp(-sq((t-.471)/.014))+exp(-sq((t-.537)/.022))+
      exp(-sq((t-.6)/.02))+exp(-sq((t-.708)/.021));
    power*=gate*(1.-smoothstep(.55,.93,length(end-start)));
  }else if(channel<2){
    // A strike back into the charged wake on the board, then across
    // the current to the outer rails of the tunnel.
    vec4 trail=sources(t-.028-.014*k);
    vec2 old=pink?trail.zw:trail.xy;
    vec2 radial=normalize(start+vec2(.001));
    vec2 rail=start+lengthScale*rot(turn-0.5)*radial;
    end=mix(mix(old,end,fly),rail,hall);
  }else{
    power*=.68;
  }
  if(fork>0.){
    float split=.17+.48*hash(vec2(seed,fork));
    vec2 parent=leader(start,end,split,seed);
    end=parent+rot((fork-1.5)*(.73+turn*1.94))*(end-start)*(.15+.25*k);
    start=parent;
    seed+=fork*41.;
    power*=.52*(1.-a)*smoothstep(.0,.19,age);
  }
  float span=smoothstep(0.,.25,age);
  float along=a*span;
  vec2 p=leader(start,end,along,seed);
  vec2 delta=end-start;
  float dist=length(delta);
  vec2 normal=vec2(-delta.y,delta.x)/max(.0001,dist);
  float rise=smoothstep(.0,.18,age)*(1.-smoothstep(.27,1.,age));
  power*=rise*(.48+.57*k)*smoothstep(.009,.052,dist);
  power*=1.-smoothstep(.96,1.,a);
  vec3 hue=bridge?mix(ice,rose,smoothstep(.16,.84,a)):(pink?rose:ice);
  energy=(.23+hue)*power;
  crossArc=float(gl_VertexID%2)*2.-1.;
  p+=normal*crossArc*max(3.7/uPixels.y,.005*sqrt(m))*(1.1-.38*a);
  gl_Position=vec4(2.*p*vec2(uPixels.y/uPixels.x,1.),0.,1.);
}
`;
export const CURRENT_FS=CITY_COMMON+/* glsl */`
in float crossArc;
in vec3 energy;
out vec4 o;
void main(){
  float d=abs(crossArc);
  float thread=1.-smoothstep(.0,.28,d);
  vec3 core=energy+.5*max(energy.r,energy.g);
  o=vec4(1.61*thread*core+.45*sq(1.-d)*energy,0.);
}
`;
