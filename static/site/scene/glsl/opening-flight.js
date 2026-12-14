import { NOISE } from './common.js';

export const BASE=/* glsl */ `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform vec2 uView,uPixels;
uniform vec4 uLens,uAim;
uniform float P;
const float PI=3.14159265359;
const float TAU=6.28318530718;
${NOISE}
float bell(float x) { return exp(-x*x); }
float ramp(float a,float b) { return smoothstep(a,b,P); }
float side() { return min(uView.x,uView.y); }
vec2 clip(vec2 xy) { return 2.*xy*side()/uView*vec2(1.,-1.); }
// The sheet follows the light rising under the title. Use a single
// wavefront for the ink, the gilding and the paper, in y-down screen UV.
float exposure(vec2 uv) {
  float x=uv.x;
  float edge=.64-.14*x-.068*sin(6.1*x+1.1-24.*(P-.876));
  float roll=2.25*ramp(.845,.962)-1.12;
  return .5+(uv.y-edge+roll-.26*(x-.5))*1.66;
}
`;

export const STUDIO=BASE+/* glsl */ `
uniform vec4 uFrame;
vec3 camera(vec3 point) {
  vec3 p=point-vec3(uAim.xy,0.);
  p.xz=vec2(dot(p.xz,vec2(uLens.z,-uLens.w)),dot(p.xz,uLens.wz));
  p.yz=rot(uAim.z)*p.yz;
  return vec3(rot(uAim.w)*p.xy,uLens.y-p.z);
}
vec4 project(vec3 v) {
  return vec4(clip(uLens.x*v.xy+uFrame.xy*v.z),1.002*v.z-.04,v.z);
}

// These cubic segments reproduce the three runs of the centreline
// in data/reel.svg. The centre of the print is the origin, in units of 218.
float label(float x) {
  x*=218.;
  return (-32.-84.*smoothstep(-240.,-96.,x)+74.*smoothstep(-96.,96.,x)
               -84.*smoothstep(96.,240.,x))/218.;
}
vec3 pigment(float band) {
  const vec3 palette[6]=vec3[6](
    vec3(239,71,40),vec3(255,140,48),vec3(255,207,84),
    vec3(255,241,206),vec3(122,208,189),vec3(35,135,140));
  return palette[clamp(int(band),0,5)]/255.;
}
// Material coordinates on the cloth. The same surface is evaluated
// for the solid sheets, the loose threads and the glints on their ends.
vec3 cloth(float x,float band,float s) {
  float lane=band-2.5;
  float lift=ramp(.085,.18);
  float travel=ramp(.127,.332);
  float drift=x+.4-1.56*travel;
  // Keep the broad faces just clear of each other at the tightest bend.
  float phase=3.72*drift+.18*lane;
  float twist=1.52*sin(2.72*drift+.133*lane)+.97*travel+.144*lane;
  vec2 crossSection=rot(twist)*vec2(lane*(.188+.067*travel),.08*sin(phase+lane));
  float fold=5.7*x-25.*P+.53*lane;
  float breadth=.175+.057*travel;
  float pleat=sin(6.28*s+.79*sin(phase+.33*lane))+.27*sin(15.7*s+fold);
  vec2 hem=rot(twist+.71*sin(phase+lane*.41))*
     vec2(s*breadth,.011*pleat+.078*s*s*cos(fold));
  vec2 wave=vec2(.269*sin(phase)+.081*cos(fold),.196*cos(phase)+.047*sin(fold));
  vec2 bent=crossSection+wave+hem;
  float printed=label(x)+(lane+s)*26./218.;
  float curl=.057*cos(fold)*s+.061*sin(phase+.38*lane);
  return vec3(x+curl*lift,mix(printed,bent.x-.24*(1.-travel),lift),bent.y*lift);
}
float shedding(float x,float band) {
  return smoothstep(.292,.389,P-.021*x-.004*band);
}
`;
