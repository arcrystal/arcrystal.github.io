// One parameter square runs from the first yellow rule to the last
// windows on the Pru. Start with the coordinates printed in plots.mjs.
import {slope, S, DEPTH} from '../fit-plan.js';
import {plotTrace,ballRadius,rulesEnd,ballEnd} from '../fold-plan.js';
import {ink, plots, vec} from '../plot-palette.js';

const trace=plotTrace.map(p=>'vec2('+p.map(x=>x.toFixed(6))+')');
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

// One last instance draws the marker over the wire drawing. Once the
// rules are gone only its four corners need to run the surface equation.
export const plotVertex=surface=>surface+/* glsl */`
const vec2 trace[33]=vec2[33](${trace});
out vec3 pen;
out float alpha,weight;
out vec2 offset;
flat out float marker;
vec2 rule(int id,float u){
  float i=float(id%19-9)/9.;
  vec2 p=id<19?vec2(i,u):vec2(u,i);
  if(id==38){
    float j=clamp((u+1.)*16.,0.,32.);
    p=mix(trace[int(j)],trace[min(int(j)+1,32)],fract(j));
  }
  vec4 proj=camera(saddle(p));
  return size*(.5+.5*proj.xy/proj.w*vec2(1.,-1.));
}
void main(){
  int id=gl_InstanceID;
  float u=float(gl_VertexID/2)/18.-1.;
  float edge=float((gl_VertexID%2)*2-1);
  vec2 v;
  // The compact draw starts at vertex 74. Geometry, not a rounded
  // time uniform, distinguishes it from the full 37-pair strip.
  bool compact=gl_VertexID>=74;
  if(id==39 || compact){
    marker=1.;
    vec4 proj=camera(graph(.5+.5*bead));
    v=size*(.5+.5*proj.xy/proj.w*vec2(1.,-1.));
    float roundness=beat(.36,1.59);
    float launch=beat(12.76,13.2);
    float radius=${ballRadius}*size.y*focal/sqrt(proj.w*2.85);
    weight=mix(frame.z/30.,radius,beat(.78,2.58));
    v.y-=weight*.76*roundness;
    v=mix(v,.5*size+sunrise()*vec2(size.y,-size.y),launch);
    weight=mix(weight,solarRadius()*size.y,launch);
    float x=compact ? float((gl_VertexID-74)/2)*2.-1. : u;
    offset=vec2(x,edge)*(weight*3.8+1.);
    // The bead is white-hot before the towers rise in front of it.
    // The identical disc in the sky now receives their silhouettes.
    pen=vec3(roundness,beat(11.88,13.44),beat(12.2,13.35));
    alpha=1.-beat(13.54,${ballEnd});
  }else{
    marker=0.;
    v=rule(id,u);
    vec2 delta=rule(id,min(1.,u+.018))-rule(id,max(-1.,u-.018));
    vec2 n=normalize(vec2(-delta.y,delta.x)+vec2(1.e-6));
    weight=mix(frame.z/360.*(id==38?1.65:.8),id==38?1.3:.61,beat(.25,1.58));
    offset=n*(weight+1.2)*edge;
    vec3 printed=mix(${vec(ink.paper)},${vec(plots.about[0])},.65);
    pen=id==38?${vec(ink.lemon)}:printed;
    alpha=1.-beat(.43,${rulesEnd});
  }
  gl_Position=vec4(((v+offset)/size-.5)*vec2(2.,-2.),0.,1.);
}`;

export const PLOT_FS=/* glsl */`#version 300 es
precision highp float;
uniform vec4 attitude;
in vec3 pen;
in float alpha,weight;
in vec2 offset;
flat in float marker;
out vec4 color;
void main(){
  float distancePx=length(offset)-weight;
  float disc=1.-smoothstep(-.55,.55,distancePx);
  if(marker<.5){
    color=vec4(pen,1.)*(alpha*disc);
    return;
  }
  vec2 p=offset/weight;
  float r2=dot(p,p);
  float lit=pen.x, fire=pen.y;
  vec3 yellow=${vec(ink.lemon)};
  // Rotate only the gold inlay. The moving reflections and the point
  // of contact stay in the light's frame as the ball turns beneath them.
  vec3 ball=yellow;
  if(disc>0.){
    vec3 n=vec3(p.x,-p.y,sqrt(max(0.,1.-r2)));
    vec3 q=-attitude.xyz;
    vec3 local=n+2.*cross(q,cross(q,n)+attitude.w*n);
    float seam=abs(local.x+.16*local.z*local.y);
    float band=1.-smoothstep(.065,.14,abs(seam-.44));
    float glint=1.-smoothstep(.005,.067,abs(seam-.52));
    float light=clamp(dot(n,vec3(-.48,.73,.49)),0.,1.);
    vec3 shell=mix(vec3(1.,.40,.025),yellow,sqrt(light));
    shell+=vec3(.025,.25,.52)*exp(-7.*n.z);
    shell+=vec3(.0,.25,.14)*max(0.,-n.y)*.59;
    shell+=vec3(.0,.13,.28)*glint-vec3(.018,.135,.06)*band;
    float shine=max(0.,dot(n,vec3(-.38,.52,.765)));
    shell+=vec3(.16,.28,.51)*(pow(shine,8.)+.85*pow(shine,56.));
    ball=mix(yellow,shell,lit);
    ball=mix(ball,vec3(1.,1.,.93),fire);
  }
  // The printed hairline becomes a luminous rim, then a solar corona.
  float rim=1.-smoothstep(.0,1.,abs(distancePx)-max(.0,.071*weight-.42));
  float warm=lit*(1.-fire);
  float glow=lit*exp(-r2*.39)*(.53+pen.z*.52);
  vec3 halo=vec3(1.,.42,.045)*glow;
  vec2 foot=(p-vec2(0.,.92))*vec2(1.24,3.1);
  float contact=.68*exp(-dot(foot,foot))*warm;
  float a=max(disc,rim);
  vec3 c=mix(ball,vec3(1.,1.,.87),rim);
  color=alpha*vec4(c*a+halo*(1.-a),a+contact*(1.-a));
}`;

export const PANEL_VS=/* glsl */`#version 300 es
precision highp float;
out vec2 screen;
void main(){
  vec2 q=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
  screen=vec2(q.x,1.-q.y);
  gl_Position=vec4(q*2.-1.,0.,1.);
}`;
