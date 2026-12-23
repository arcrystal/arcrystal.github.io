// One parameter square runs from the first yellow rule to the last
// windows on the Pru. Start with the coordinates printed in plots.mjs.
import {descent, slope, S, DEPTH} from '../fit-plan.js';
import {ink, plots, vec} from '../plot-palette.js';

const trace=descent().filter((_,i)=>i%8===0).map(p=>'vec2('+p.map(x=>x.toFixed(6))+')');
export const SADDLE=/* glsl */`
uniform vec4 frame;
float loss(vec2 v){
  float q=v.x+1., b=v.y-.68*q+.44*q*q;
  return .44*b*b-.235*q*q+${slope}*q-${DEPTH}*exp(-.5*dot(v*v,vec2(1.25,1.))/${S*S});
}
vec3 saddle(vec2 p){
  vec2 xy=p*vec2(1.125,.9);
  return vec3(xy.x,loss(xy-vec2(.38,0.)),-xy.y);
}
// Keep the printed view orthographic until the well starts to lift,
// then pull the vanishing point in from infinity.
vec4 camera(vec3 world){
  vec3 v=project(world);
  vec2 xy=v.xy;
  float depth=v.z;
  if(seconds<3.24){
    float lift=beat(.91,2.66), lens=beat(1.24,3.24);
    vec2 box=mix(frame.zw,size,lift);
    vec2 origin=frame.xy*(1.-lift)+box*vec2(.5,56./120.);
    vec2 centre=(origin-.5*size)*vec2(1.,-1.)/size.y;
    float magnify=mix(frame.z*(58./180.)/size.y,focal/3.,lift);
    depth=mix(3.,v.z,lens);
    xy=mix(centre,vec2(0.),lens)*depth+v.xy/focal*mix(3.*magnify,focal,lens);
  }
  return vec4(2.*xy*vec2(size.y/size.x,1.),.98*depth-.062+.003*(v.z-depth),depth);
}
`;

export const BREAKER=/* glsl */`
// Lift the sheet onto a 3-sphere by inverse stereographic projection.
// Turn in two orthogonal planes, then project from outside the sphere.
// Phase leads vary across the sheet, but the rate stays positive at
// every point. One revolution is the identity, with no unwind.
vec2 spin(vec2 v,float a){
  return cos(a)*v+sin(a)*vec2(-v.y,v.x);
}
vec3 orbit(vec3 p,vec2 uv,float turn){
  float r2=dot(uv,uv);
  float lead=sin(.5*turn);
  float a=turn+lead*(1.83*exp(-1.4*r2)-.87*r2);
  float b=turn+lead*(1.38*exp(-1.76*r2)-.66*r2+.32*uv.x);
  float scale=.5*(1.+dot(p,p));
  vec4 q=vec4(dot(p,right),dot(p,up),-dot(p,forward),1.-scale);
  q.xy=spin(q.xy,a);
  q.wz=spin(q.wz,b);
  vec3 v=right*q.x+up*q.y-forward*q.z;
  return v*((1.+.43*scale)/(1.43*scale+q.w));
}

// The ripple radiates from the plotted minimum. The ring rolls inside
// the sheet, carrying the grid onto its reverse face and into the wave.
vec3 breaker(vec2 p){
  float t=seconds;
  vec3 surface=saddle(p);
  if(t<1.04)return surface;
  float lift=beat(1.04,3.36);
  vec2 d=p*vec2(1.31,1.)-vec2(.493-.38*lift,.023);
  float rr=dot(d,d);
  float r=sqrt(rr+.0004);
  float az=atan(d.y,d.x+.00001);
  float bell=exp(-rr*1.24);
  float glass=beat(1.34,3.46)*(1.-beat(4.13,6.56));
  float tide=17.*r-5.6*t;
  float petal=3.*az+6.*r-2.32*t;
  float lip=sin(petal)+.28*sin(2.*petal+1.4*cos(5.*r+2.*az));
  float wake=gauss((r-.52*(t-1.14))*3.4);
  float h=lift*(.18*cos(tide)+.052*sin(2.*tide+.5*lip))*wake;
  h+=glass*bell*(-.54+1.53*rr+.87*r*lip+.13*cos(tide)*r);
  vec3 sheet=vec3(p.x*1.53,h,-p.y);
  sheet.y+=.21*glass*(p.x*p.x-p.y*p.y+.49*sin(6.*p.x+2.*p.y-t));
  vec3 pos=mix(surface,sheet,lift);
  pos.y+=.23*wake*sin(tide)*beat(1.,1.55)*(1.-lift);
  if(t>1.32 && t<6.69)pos=orbit(pos,p,6.2831853*beat(1.32,6.69));
  if(t<4.1)return pos;
  // Parametric plunging wave. Displace horizontally as well as up.
  vec2 axis=vec2(-.4146,.91);
  float along=dot(pos.xz,vec2(.91,.4146));
  float crest=(t-7.34)*.55-.39*sqrt(along*along+.0025)+.082*sin(4.4*along+.8*t);
  float q=dot(pos.xz,axis)-crest;
  float br=beat(4.1,6.3)*(1.-beat(7.73,9.62));
  float width=.254+.031*cos(5.*along+t);
  float lipWave=gauss(q/width);
  float side=exp(-q*q*1.83);
  float waves=15.*q+1.63*sin(4.2*along-1.5*t);
  float filigree=.063*sin(waves)+.032*sin(1.97*waves+sin(7.*along+t))+.015*cos(43.*q-8.*along+2.*t);
  float height=.57+.114*cos(along*5.4+.8*t)+.046*sin(10.*along-t);
  height+=.193*gauss(along*2.65)*gauss((t-7.48)*1.8);
  pos.y+=br*(height*lipWave-.139*side+filigree*(1.-.78*lipWave)+.14*sin(4.*along+6.*q-2.*t));
  pos.xz+=axis*br*(.334*lipWave+.035*sin(waves)*side);
  return pos;
}
`;

// Retain the through-lines of the wire drawing while its surface gains
// opacity. The marker and the trace both travel on the actual saddle.
export const plotVertex=view=>view+SADDLE+/* glsl */`
const vec2 trace[33]=vec2[33](${trace});
out vec3 pen;
out float alpha,weight;
out vec2 offset;
vec2 rule(int id,float u){
  float i=float(id%19-9)/9.;
  vec2 p=id<19?vec2(i,u):vec2(u,i);
  if(id>=38){
    float j=clamp((id==38?.5*(u+1.):beat(.14,1.2))*32.,0.,32.);
    vec2 v=mix(trace[int(j)],trace[min(int(j)+1,32)],fract(j));
    p=(v+vec2(.38,0.))/vec2(1.125,.9);
  }
  vec4 proj=camera(saddle(p));
  return size*(.5+.5*proj.xy/proj.w*vec2(1.,-1.));
}
void main(){
  int id=gl_InstanceID;
  float u=float(gl_VertexID/2)/18.-1.;
  vec2 v=rule(id,u);
  vec2 delta=rule(id,min(1.,u+.018))-rule(id,max(-1.,u-.018));
  vec2 n=normalize(vec2(-delta.y,delta.x)+vec2(1.e-6));
  float reveal=beat(.25,1.58);
  weight=mix(frame.z/360.*(id>=38?1.65:.8),id>=38?1.3:.61,reveal);
  offset=n*(weight+1.2)*float((gl_VertexID%2)*2-1);
  vec3 printed=mix(${vec(ink.paper)},${vec(plots.about[0])},.65);
  pen=id>=38?${vec(ink.lemon)}:printed;
  alpha=1.-beat(.43,1.47);
  if(id==39){
    weight=mix(frame.z/30.,7.,reveal);
    offset=vec2(u,float((gl_VertexID%2)*2-1))*(weight+1.);
  }
  gl_Position=vec4(((v+offset)/size-.5)*vec2(2.,-2.),0.,1.);
}`;

export const PLOT_FS=/* glsl */`#version 300 es
precision highp float;
in vec3 pen;
in float alpha,weight;
in vec2 offset;
out vec4 color;
void main(){
  float a=alpha*(1.-smoothstep(weight-.55,weight+.55,length(offset)));
  color=vec4(pen*a,a);
}`;

export const PANEL_VS=/* glsl */`#version 300 es
precision highp float;
out vec2 screen;
void main(){
  vec2 q=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
  screen=vec2(q.x,1.-q.y);
  gl_Position=vec4(q*2.-1.,0.,1.);
}`;
