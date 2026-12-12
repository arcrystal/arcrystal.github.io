import { NOISE } from './common.js';

export const LIGHT = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2D;
uniform vec2 uView, uPixels;
uniform float uTime, P;
uniform vec4 uEye; // world position, horizon in CSS pixels
uniform vec4 uLens; // focal length, horizontal squeeze, projected sun position
uniform float uSun;
#define TAU 6.28318530718
#define PI 3.14159265359
${NOISE}
const vec3 gold = vec3(1.,.63,.206);
const vec3 cream = vec3(1.,.903,.637);
const vec3 plum = vec3(.113,.028,.076);
float during(float a,float b,float c,float d){
  return smoothstep(a,b,P)*(1.-smoothstep(c,d,P));
}
float hair(float x,float k){return exp(-abs(x)*k);}
float sq(float x){return x*x;}
float sat(float x){return clamp(x,0.,1.);}
float small(){return min(uView.x,uView.y);}
float fold(float x, float period){return mod(x+.5*period,period)-.5*period;}
float fillet(float d,float w,float px){
  return 1.-smoothstep(w-px,w+px,abs(d));
}
vec2 pixels(vec2 frag){return vec2(frag.x,uPixels.y-frag.y)*uView/uPixels;}
vec4 clipAt(vec2 px){return vec4((2.*px/uView-1.)*vec2(1.,-1.),0.,1.);}
vec3 paper(vec2 px) {
  float g=noise(px*.9)*.6+noise(px*.23)*.4;
  return vec3(.957,.949,.933)*(.988+.024*(g-.5));
}
`;
