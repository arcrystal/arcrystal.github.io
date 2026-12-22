import {NOISE} from './common.js';
import {STOCK} from './house.js';
import {FIT} from './fit-math.js';
import {THREADS} from '../fit-plan.js';

const palette=`
const int marks[5]=int[5](${THREADS.join(',')});
vec3 lineColor(int i){
  vec3 base=mix(mix(ink_lime,ink_lemon,.86),mix(ink_brass,ink_glass,night),s(.759,.834));
  for(int j=0;j<5;j++)if(i==marks[j])return mix(threads[j],base,.18+.55*s(.757,.881));
  return base;
}
`;
export const RIDGES=palette+`
uniform vec2 units;
uniform vec4 pairs[12];
uniform int count;
uniform float fork;
vec2 product(vec2 a,vec2 b){return vec2(a.x*b.x-a.y*b.y,dot(a,b.yx));}
vec3 engraving(vec2 p,vec2 px,vec3 base){
  float h=landscape(p,coeff)/lambda;
  vec2 d=local(px);
  float pressure=s(.554,.627)*(1.-s(.694,.749));
  vec2 w=d;
  w.x*=1.+.07*sin(4.*w.y+.42)+.085*w.y;
  float r=length(w*vec2(1.32,1.035));
  // Combine the vortices as complex numbers. Only one atan per fragment.
  vec2 z=vec2(1,0);
  if(fork>0.){
    for(int i=0;i<12;i++){
      if(i>=count)break;
      vec2 delta=p-pairs[i].xy,e=pairs[i].zw*fork;
      vec2 pair=product(delta+e,(delta-e)*vec2(1.,-1.));
      z=product(z,pair*inversesqrt(dot(pair,pair)+1.e-16));
    }
  }
  float index=h+atan(z.y,z.x)/tau;
  float aa=max(.0001,length(vec2(dFdx(h),dFdy(h))));
  float v=fract(index+.5)-.5;
  float pore=sin(127.*d.y+176.*d.x+1.4*sin(52.*d.y))*sin(101.*d.x-84.*d.y);
  float broken=.035*sin(d.x*35.+d.y*24.)+.029*sin(d.x*92.-d.y*57.)+.029*pore;
  float mask=mix(1.,1.-smoothstep(.804,1.055,r+broken),pressure);
  float relief=1.-s(.709,.753);
  float width=mix(aa*max(.55,size.y/1500.),min(.262+.039*pore,aa*8.2),relief);
  float raised=1.-smoothstep(width-aa*.6,width+aa*.6,abs(v));
  float zglint=exp(-pow(abs((v+.138)*14.),2.));
  vec3 goldInk=lineColor(int(36.-floor(index+.5)));
  float front=length(p-bead.xy)-mix(1.45,8.,s(.69,.755))*s(.531,.644);
  float glint=.5+.5*sin(d.y*7.+d.x*3.+9.*t);
  vec3 metal=(.38+.45*glint)*mix(ink_brass,goldInk,.74);
  metal+=ink_glass*(.22+.47*glint)*zglint+ink_cyan*.35*exp(-abs(v-.19)*25.);
  metal*=1.-.66*smoothstep(.78,.937,pore);
  metal+=ink_lemon*.45*exp(-abs(front)*41.);
  vec3 c=mix(goldInk,metal,relief);
  float alpha=mask*raised*(1.-smoothstep(.39,.85,aa))*(1.-.81*smoothstep(-.015,.05,front));
  return mix(base,c,alpha);
}
`;
export const PRINT_FS=FIT+RIDGES+NOISE+`
#define uNight night
#define uView size
${STOCK}
in vec2 screen;
out vec4 color;
void main(){
  vec2 px=screen*size;
  float y=1.-smoothstep(.0,.62,abs(screen.y-.59));
  float daybreak=smoothstep(.779,.84,t+.034*y);
  vec3 horizon=mix(ink_lime,ink_brass,night);
  vec3 c=mix(mix(green(),horizon*.55,s(.755,.799)),paper(),daybreak);
  c+=ink_lemon*.12*y*sin(s(.74,.864)*3.14);
  if(t<.768)c=mix(engraving(printMap(px),px,c),c,s(.758,.768));
  color=vec4(mix(c,aboutPaper(px),s(.865,.975)),1.);
}`;

export const PANEL_VS=`#version 300 es
out vec2 screen;
void main() {
  vec2 q=vec2(float((gl_VertexID << 1)&2),float(gl_VertexID & 2));
  screen=vec2(q.x,1.-q.y);
  gl_Position=vec4(q*2.-1.,0.,1.);
}`;
// Once the minimum and saddle coalesce, each section has one root.
// Lift that root into Boston while retaining its original level index.
export const CITY_VS=FIT+palette+`
uniform sampler2D skyline;
out vec3 tint;
out float crossline,span;
float solve(float x,float c){
  float y=c+.5*coeff.y,lo=c,hi=c+coeff.y;
  for(int j=0;j<12;j++){
    float g=coeff.y*exp(-.5*(1.25*x*x+y*y)/sigma2);
    float f=y-g-c;
    if(abs(f)<1.e-6)break;
    if(f>0.)hi=y;else lo=y;
    float u=y-f/(1.+g*y/sigma2);
    y=u>=lo&&u<=hi?u:(lo+hi)*.5;
  }
  return y;
}
vec2 position(int j,int i){
  float x=float(j)/500.,h=float(36-i)*lambda;
  float y=solve((x-.5)*size.x/size.y*60.*lambda,h);
  float boston=texelFetch(skyline,ivec2(j,i),0).r;
  float grow=s(.765+.00023*float(i),.836+.00052*float(i));
  vec2 level=vec2(x,.6-y/(60.*lambda))*size;
  vec2 dest=rail.xy+vec2(x,boston/600.)*rail.zw;
  return mix(level,dest,grow);
}
void main(){
  int i=gl_InstanceID,j=gl_VertexID/2;
  vec2 px=position(j,i);
  vec2 v=position(min(500,j+1),i)-position(max(0,j-1),i);
  vec2 normal=normalize(vec2(-v.y,v.x));
  float w=mix(max(.55,size.y/1500.),max(.46,rail.z/1250.),s(.765,.885));
  crossline=float((gl_VertexID%2)*2-1);
  span=w;
  // Ink darkens along the same waterfront that catches the light first.
  float bank=1.-smoothstep(0.,.62,abs(px.y/size.y-.59));
  float wet=smoothstep(.781,.799,t+.034*bank);
  vec3 copper=mix(ink_brass*.6,ink_glass,night);
  tint=mix(lineColor(i),copper,wet*(1.-s(.823,.868)));
  gl_Position=vec4(ndc(px+normal*(w+.68)*crossline),0.,1.);
}`;
export const CITY_FS=FIT+`
in vec3 tint;
in float crossline,span;
out vec4 color;
void main(){
  float a=(1.-smoothstep(span-.56,span+.56,abs(crossline)*(span+.68)))*s(.758,.768)*(1.-s(.879,.912));
  color=vec4(tint*a,a);
}`;
export const BEAD_VS=FIT+`
out vec2 uv;
void main(){
  vec4 v=project(bead.xy,pressed(bead.xy));
  vec2 pos=(v.xy/v.w*vec2(.5,-.5)+.5)*size;
  if(t>.631){
    pos=ridgePx(bead.xy);
    // Follow the saddle into the rail. It settles as the basin flattens.
    vec2 basin=vec2(.5,.60-bead.y/(60.*lambda))*size;
    pos=mix(pos,basin,settle());
    pos=mix(pos,vec2(.5,.60)*size,s(.743,.781));
    vec2 lamp=rail.xy+rail.zw*vec2(.726-(.226+.371*min(1.,size.x/size.y))*(1.-s(.853,.972)),.57);
    pos=mix(pos,lamp,s(.789,.866));
  }
  vec2 pt=vec2(gl_VertexID & 1,gl_VertexID >> 1);
  uv=(pt-.5)*4.;
  float r=mix(frame.z/30.,min(size.x,size.y)*.018,s(.051,.202));
  r=mix(r,center.w*.026,s(.235,.413));
  r=mix(r,min(size.x,size.y)*.013,s(.48,.62));
  r=mix(r,max(3.,rail.z*.006),s(.773,.955));
  pos.y-=r*.69*s(.15,.275)*(1.-s(.51,.585));
  gl_Position=vec4(ndc(pos+uv*r),0.,1.);
}`;
export const BEAD_FS=FIT+`
in vec2 uv;
out vec4 color;
void main(){
  float d=length(uv),z=sqrt(max(0.,1.-d*d));
  vec3 lamp=mix(ink_lemon,gold(),s(.059,.17));
  vec3 c=mix(lamp,ink_glass,.87*pow(max(0.,dot(vec3(uv,z),normalize(vec3(-.4,-.6,.73)))),5.));
  c*=1.-.48*smoothstep(.41,.97,d)*s(.21,.32);
  c+=.76*ink_paper*exp(-30.*abs(.88-d));
  c+=ink_glass*.6*exp(-28.*length(uv+vec2(.25,.43)));
  float a=max(1.-smoothstep(.92,1.04,d),.46*exp(-3.6*abs(d-.97)))* (1.-s(.977,.996));
  color=vec4(c*a,a);
}`;
