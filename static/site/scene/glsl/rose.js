// A gust through the open sides of the arcade. A petal is a bent, cupped
// surface in the same coordinates as the pool. Its descent is scroll
// driven so the wind can retrace the flight without a simulation buffer.
import { LIGHT } from './palace-light.js';

const POSITION=LIGHT+/* glsl */ `
vec4 pinhole(vec3 world,float side){
  vec3 v=world-uEye.xyz;
  v.y-=side*2.*world.y;
  vec2 pos=vec2(0.,1.-2.*uEye.w/uView.y)*v.z+2.*v.xy*vec2(uLens.y,1.)*uLens.x/uView;
  return vec4(pos,1.0015*v.z-.13,v.z);
}
`;

export const PETAL_VS=POSITION+/* glsl */ `
out vec2 vUV;
flat out vec4 vPigment;
void main(){
  float id=float(gl_InstanceID/2);
  float reflected=float(gl_InstanceID%2);
  vec2 a=hash2(vec2(id,53.1)), b=hash2(vec2(id,2.18));
  float spin=TAU*a.y;
  float t=10.*(P-.4)+.096*sin(.73*uTime+spin);
  float z=b.y*36.-7.;
  float bank=sin(.69*z+t*.93+spin*.48);
  float x=mix(-2.3,2.3,a.x)+bank*1.46;
  float h=.07+b.x*4.7-(.7+.42*a.y)*t+.33*bank;
  vec3 pos=vec3(x,max(.014,h),z+.67*t+.612*bank);
  float rest=1.-smoothstep(.006,.16,h);
  pos.x*=1.-rest*.57;
  // Degenerate vertices split the five rows of this strip.
  int j=clamp(gl_VertexID%20-1,0,17);
  vec2 uv=vec2(float(j/2),float(gl_VertexID/20+j%2))/vec2(8.,5.);
  vUV=uv;
  float s=uv.x*2.-1., v=uv.y*2.-1.;
  float width=sqrt(max(0.,1.-s*s))*(.87+.23*s);
  vec3 petal=vec3(s,.38*v*v+.26*s*s+.19*sin(2.8*s+3.*v),v*width);
  float tilt=(1.-rest)*(.7+spin+2.71*t+.38*bank);
  petal.yz=rot(tilt)*petal.yz;
  petal.xy=rot((1.-rest)*(.57*spin+2.25*t))*petal.xy;
  petal.xz=rot(spin+1.63*t)*petal.xz;
  float depth=pos.z-uEye.z;
  float life=smoothstep(.39,1.48,depth)*(1.-smoothstep(6.,13.,depth));
  float size=(.028+.066*sq(a.y))*life;
  pos+=petal*size;
  vPigment=vec4(a.y,cos(tilt),a.x,reflected);
  gl_Position=pinhole(pos,reflected);
}`;
export const PETAL_FS=LIGHT+/* glsl */ `
in vec2 vUV;
flat in vec4 vPigment;
out vec4 color;
void main(){
  vec2 q=(vUV-.5)*2.;
  float veins=pow(.5+.5*cos(29.*q.y-2.*q.x+sin(q.y*16.)),7.);
  float rim=smoothstep(.64,1.,abs(q.y))+.7*smoothstep(.61,1.,abs(q.x));
  vec3 petal=mix(vec3(.43,.006,.072),vec3(1.,.094,.31),.43+.47*q.x);
  petal+=vec3(.62,.194,.119)*(.27+.46*vPigment.y+.12*veins+.43*rim);
  petal+=gold*(.71*pow(1.-vUV.x,4.)+.34*rim);
  color=vec4(max(petal,plum),vPigment.w);
}`;

// A soft luminous footprint at the physical flame, plus floating motes
// visible where the open arcade rakes the air with light.
export const HALO_VS=POSITION+/* glsl */ `
out vec2 vQuad;
flat out vec2 vFlame;
void main(){
  int id=gl_InstanceID;
  vec2 r=hash2(vec2(float(id),61.4));
  vQuad=vec2(float(gl_VertexID%2),float(gl_VertexID/2))*2.-1.;
  vec3 pos;
  float span,bright;
  if(id<32){
    bool high=id%2!=0;
    float signX=id%4<2?1.:-1.;
    pos=vec3(signX*(high?2.74:2.18),high?3.27:.55,6.4*float(id/8)+(id%8<4?1.48:-1.48));
    span=high?.947:.694;
    bright=.81+.071*sin(uTime*6.+pos.z);
    pos.z-=.22;
  } else {
    vec2 q=hash2(vec2(float(id),3.6));
    float t=.27*uTime+7.*P;
    pos=vec3(7.8*(q.x-.5)+.68*sin(r.y*11.+t),q.y*6.+.31*cos(2.*t+12.*r.x),r.x*50.-7.+.68*sin(.52*t+r.y));
    span=.007+.051*pow(r.y,8.);
    bright=.92*(.56+.4*sin(r.y*72.+t*4.))*(1.-smoothstep(.78,1.,r.y)*.78);
  }
  float z=pos.z-uEye.z;
  bright*=smoothstep(.32,1.7,z)*(1.-smoothstep(6.,18.,z));
  pos.xy+=span*vQuad;
  vFlame=vec2(bright,float(id<32));
  gl_Position=pinhole(pos,0.);
}`;
export const HALO_FS=LIGHT+/* glsl */ `
in vec2 vQuad;
flat in vec2 vFlame;
out vec4 color;
void main(){
  float r=length(vQuad);
  float light=mix(exp(-r*r*4.6),.53*exp(-r*4.)+.32*exp(-r*11.),vFlame.y);
  vec3 c=mix(cream,vec3(1.,.383,.084),vFlame.y);
  color=vec4(c*light*vFlame.x*(1.-smoothstep(.74,1.,r)),0.);
}`;
