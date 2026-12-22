import {slope,S,PERIOD} from '../fit-plan.js';
import {ink,plots,vec} from '../plot-palette.js';

export const FIT_MATH=`
const float sigma2=${S*S}, lambda=${PERIOD}, tau=6.283185307;
float landscape(vec2 p, vec3 coefficients) {
  float q=p.x+1., v=p.y-.68*q+.44*q*q;
  return coefficients.x*(.44*v*v-.235*q*q+${slope}*q)
    -coefficients.y*exp(-.5*dot(p*vec2(1.25,1.),p)/sigma2)+coefficients.z*p.y;
}
`;
export const FIT=`#version 300 es
precision highp float;
precision highp int;
uniform vec2 size;
uniform vec4 frame,center,view,lens,rail;
uniform vec3 coeff,bead;
uniform float t,night;
uniform sampler2D route;
${FIT_MATH}
${Object.entries(ink).map(([k,h])=>'const vec3 ink_'+k+'='+vec(h)+';').join('\n')}
const vec3 threads[5]=vec3[5](${Object.values(plots).slice(1).map(p=>vec(p[1])).join(',')});
float sat(float x){return clamp(x,0.,1.);}
float s(float a,float b){return smoothstep(a,b,t);}
mat2 fitRot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
vec3 green(){return mix(ink_teal,ink_deep,night);}
vec3 gold(){return mix(ink_lime,ink_lemon,s(.478,.78));}
vec3 paper(){return mix(ink_day,ink_night,night);}
vec3 ground(){return mix(green(),paper(),s(.735,.897));}
vec2 ndc(vec2 px){return (px/size-.5)*vec2(2.,-2.);}
float radius(){return min(size.x*.56,size.y*.467);}
float settle(){return s(.695,.75);}
vec2 local(vec2 px){
  return fitRot(.265-.11*s(.64,.728))*((px-.5*size)*vec2(1.,-1.)/radius());
}
vec2 printMap(vec2 px){
  vec2 d=local(px);
  vec2 v=d*vec2(1.14,.86)+vec2(.02,-.119);
  v.y+=.44*d.x*d.x+.024*sin(d.x*7.+d.y*4.);
  v.x+=.046*sin(d.y*6.+1.)+.11*d.y*d.x;
  return mix(v,(px/size-vec2(.5,.6))*vec2(size.x/size.y,-1.)*60.*lambda,settle());
}
vec2 ridgePx(vec2 v){
  // Invert the pressure warp used by the printing shader for the point of contact.
  vec2 d=(v-vec2(.02,-.119))/vec2(1.14,.86);
  for(int i=0;i<4;i++){
    d.x=(v.x-.02-.046*sin(d.y*6.+1.))/(1.14+.11*d.y);
    d.y=(v.y+.119-.44*d.x*d.x-.024*sin(d.x*7.+d.y*4.))/.86;
  }
  return .5*size+fitRot(-.265+.11*s(.64,.728))*d*radius()*vec2(1,-1);
}
float pressed(vec2 p){
  vec2 d=p-bead.xy;
  return landscape(p,coeff)-(.117*s(.355,.5)*(1.-s(.54,.607)))*exp(-dot(d,d)*130.);
}
// Fold back one end of the cloth. Displace the SAME points for the grid,
// the glass seams, the light on the five coloured warps and the pin.
vec4 project(vec2 pos,float z){
  vec3 q=vec3(pos,z)-center.xyz;
  q.xy=fitRot(view.x)*q.xy;
  q.yz=fitRot(view.y)*q.yz;
  vec2 flatPos=fitRot(view.z)*q.xz;
  float persp=max(.14,1.+q.y*center.w/min(size.x,size.y)*lens.z);
  vec2 pixel=lens.xy+flatPos*vec2(1.,-1.)*center.w/persp;
  if(view.w>0.)pixel=mix(pixel,ridgePx(pos),view.w);
  return vec4(ndc(pixel),clamp(q.y*.35,-.96,.96),1.)*persp;
}
`;
