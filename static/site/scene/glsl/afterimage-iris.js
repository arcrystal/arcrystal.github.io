// The little sensor among the copper traces reappears at the scale of
// the factory. All the planes are in the chamber's depth buffer, so the
// lock, cables and crane arms can pass in front of the moving shutter.
import { CITY_COMMON } from './afterimage-city.js';
import { boreY, EXIT, IRIS } from '../afterimage-plan.js';

const shutter=CITY_COMMON+/* glsl */`
const vec3 axis=vec3(0.,${boreY(EXIT)},180.);
const float wakeStart=${IRIS.wake};
const float wakeEnd=${IRIS.open};
const float snap=${IRIS.snap};
const float reveal=${IRIS.reveal};
const float outTime=${IRIS.clear};
float retract(){return smoothstep(reveal,outTime,t);}
float alert(){return smoothstep(wakeStart,wakeEnd,t)*(1.-smoothstep(snap,reveal+.009,t));}
// Project the furthest corner into the shutter plane. The last blade
// must clear that corner even in portrait or on an ultrawide display.
float travel(){
  float reach=.58*length(uPixels)/uPixels.y*(axis.z-uEye.z)/uEye.w;
  float u=retract();
  // Pace the opening in screen space as the camera closes in.
  return reach*u*(.70+.30*u);
}
vec2 sight(){
  // Follow the white-blue current into the arch, snap across to the
  // red one, then look straight down the barrel at the viewer.
  vec4 heads=sources(t);
  vec2 look=mix(heads.xy,heads.zw,smoothstep(.594,.609,t));
  return look/max(.064,length(look))*(1.-smoothstep(.612,.633,t));
}
`;
export const IRIS_VS=shutter+/* glsl */`
out vec2 vMetal;
out vec2 vWorld;
flat out int layer;
flat out vec2 gaze;
void main(){
  layer=gl_InstanceID;
  vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;
  gaze=sight();

  vec3 center=axis;
  // A pair of separate armoured jaws has to open before one can see
  // the iris. They recede into the dark as the shutter blades part.
  if(layer>0){
    float side=layer==1?-1.:1.;
    float gape=smoothstep(wakeStart,wakeEnd,t);
    float drive=smoothstep(snap-.006,outTime,t);
    center+=vec3(side*1.7*drive,side*(4.56*gape+max(39.,.65*(axis.z-uEye.z)/uEye.w)*drive),-2.-2.3*drive);
    p=vec2(p.x*15.,(p.y+1.)*6.);
    vMetal=p;
    p.y*=side;
    p.x+=side*.19*p.y;
  }else{
    p*=vec2(14.,11.)+1.21*travel();
    vMetal=p;
  }
  vec3 world=center+vec3(p,0.);
  vWorld=world.xy-axis.xy;
  gl_Position=project(world);
}
`;

export const IRIS_FS=shutter+/* glsl */`
in vec2 vMetal;
in vec2 vWorld;
flat in int layer;
flat in vec2 gaze;
out vec4 o;
const vec3 black=vec3(.017,.012,.042);
const vec3 steel=vec3(.187,.195,.314);
const vec3 sodium=vec3(.991,.229,.093);
const vec3 flare=vec3(1.,.693,.367);
float line(float d,float w){return 1.-smoothstep(w*.53,w*1.37,abs(d));}
float peak(float d,float w){return 1./(1.+sq(d/w));}

vec3 visor(vec2 p){
  float side=layer==1?-1.:1.;
  p.x*=side;
  float x=abs(p.x);
  float wear=value(p*vec2(.42,1.94));
  // Unequal notches on the two visors are silhouetted against the lamp.
  float lip=p.y-.034*p.x+.27*max(0.,x-4.)+.22*step(8.,x);
  float fold=p.y+.35*max(0.,x-3.2);
  float edge=min(lip,min(12.-x+.13*p.y,9.4-fold));
  if(edge<0.)discard;
  float panel=fract(.053*p.x+.57);
  vec3 col=mix(black,steel,.29+.32*step(1.22,lip)+.13*wear);
  col*=.43+.61*step(.09,panel);
  col*=.36+.64*step(.26,abs(fold-2.7));
  col+=vec3(.34,.391,.568)*(.49*line(edge-.16,.093)+.52*line(fold-3.12,.08));
  float shadow=p.x*.38+2.9-.68*side;
  col*=.42+.58*smoothstep(shadow-.056,shadow+.11,p.y);
  col+=sodium*(.41+.47*alert())*peak(lip-.42,.22)*step(x,10.6);
  float notch=step(.64,fract(p.x*.82-.29*p.y));
  if(p.x>3.4 && p.x<8.9 && abs(fold-4.31)<.50)
    col=mix(col,vec3(.63,.213,.119),notch*(.47+.4*wear));
  if(x<3.8&&abs(fold-6.91)<1.38)col*=.29+.52*step(.71,fract((p.x-.42*fold)*1.25));
  col+=sodium*line(p.y-1.83,.125)*step(abs(p.x+6.1),1.91);
  return col;
}

vec3 glass(vec2 pos,float a,float aperture){
  // The iris is composed of nine interlocking bevels. Shutter motion
  // is radial, and advances along each blade's tangent as it opens.
  float ninth=2.*PI/9.;
  float angle=atan(pos.y,pos.x+.00001);
  float radius=length(pos);
  float blade=angle+.049*radius+.29*smoothstep(wakeStart,wakeEnd,t)+aperture*1.22;
  float across=mod(blade,ninth)-.5*ninth;
  float slip=travel();
  float r=radius*cos(across)-slip;
  if(r<0.)discard;
  float dist=length(pos)-slip;
  vec2 p=pos*max(.0,1.-slip/max(.001,radius));
  float span=abs(p.x)+.59*abs(p.y);
  float bound=min(13.5-span,9.4-abs(p.y));
  if(bound<0.||abs(p.x)>12.3)discard;
  float press=smoothstep(snap-.008,snap+.008,t);
  float n=value(p*vec2(.67,1.18));
  float red=peak(t-snap,.010);
  vec3 col=black+steel*(.19+.45*step(.25,across)+.13*n);
  col*=.48+.52*step(.211,abs(fract((abs(p.x)-p.y*.19)*.43)-.5));
  col+=steel*(.48*line(bound-.36,.117)+.58*line(r-7.44,.12));
  float split=abs(sin(4.5*blade));
  if(r<7.18){
    col=mix(black,steel,.32+.27*step(.12,across)+.22*sin(angle+.37)+.16*n);
    col*=.18+.82*step(.089,split);
    col+=vec3(.38,.347,.56)*line(r-6.98,.091);
    col+=sodium*line(r-6.28,.22)*step(.36,split)*(.43+.72*a);
    if(dist<5.82){
      col=black+vec3(.125,.119,.194)*step(.44,split)*.35;
      col+=sodium*(.5+.65*red)*line(dist-5.41,.102);
      // The offset lens tracks the filaments behind its stationary rim.
      vec2 lens=p-1.32*gaze;
      float phi=atan(lens.y,lens.x+.00001);
      float d=length(lens);
      float size=1.+.12*sin(3.1+52.*t)-.21*press;
      float socket=d/size;
      float sector=fract(phi*9./(2.*PI)+.39*d-.94*press);
      float shine=smoothstep(-.14,.29,cos(phi-.87));
      float iris=1.-smoothstep(3.34,3.57,socket);
      float hole=1.65-1.14*press+.38*smoothstep(.589,.627,t);
      float lamp=iris*smoothstep(hole-.049,hole+.07,socket);
      vec3 oxide=mix(vec3(.394,.033,.051),sodium,.43+.33*step(.18,sector)+.2*shine);
      col+=oxide*lamp*(.34+.97*a)*(.74+.3*sector);
      col+=flare*lamp*(line(socket-hole-.16,.14)+.37*step(.87,sector));
      col+=sodium*peak(socket-3.32,.53)*(.27+.71*a);
      col+=sodium*peak(socket-hole,.47)*a*.18;
      col+=sodium*line(socket-3.99,.074)*step(.28,cos(phi*3.+.27));
      col=mix(col,black*.52,1.-smoothstep(hole-.32,hole-.036,socket));
      col+=flare*peak(d,.183)*(.55+a+.87*red);
      // Reflected strips of the service gantry cut across the convex glass.
      float pane=lens.y-.32*lens.x+.09*sq(lens.x);
      if(pane>1.51 && pane<2.27 && lens.x<.17 && lens.x> -3.62)
        col+=vec3(.79,.85,1.)*(.49+.37*step(.76,fract(lens.x*.63)))*(.57+.47*a);
      col+=vec3(.419,.518,.891)*line(pane+3.39,.113)*step(.45,lens.x);
      col+=sodium*red*peak(d,.34);
    }
  }
  // A hot bevel sweeps across the negatives as the centre opens.
  float peel=smoothstep(.0,.12,aperture);
  col*=1.-.86*peel;
  col+=(sodium*.83+flare*.28)*peel*peak(r-.22,.28);
  col+=steel*peel*(.29+.33*step(.04,across))*(.27+.66*step(.133,split));
  return col;
}
void main(){
  vec3 col=layer==0?glass(vWorld,alert(),retract()):visor(vMetal);
  float depth=axis.z-uEye.z;
  float mist=smoothstep(18.,79.,depth)*(.68-.42*alert());
  float f=value(vWorld*vec2(.086,.24)-t*2.);
  col=mix(col,vec3(.309,.343,.555),mist*(.51+.44*f));
  o=vec4(col,0.);
}
`;

// Scatter a searchlight through the chamber air. Project the origin
// from the same moving pupil so the beam can never slip off its pivot.
export const SEARCHLIGHT=shutter+/* glsl */`
out vec4 o;
void main(){
  vec2 aim=sight();
  vec4 origin=project(axis+vec3(1.32*aim,0.));
  vec2 uv=gl_FragCoord.xy/uPixels;
  vec2 p=(uv-.5-.5*origin.xy/origin.w)*vec2(uPixels.x/uPixels.y,1.);
  float m=min(1.,uPixels.x/uPixels.y);
  float charge=exp(-sq((t-snap)*109.));
  float scale=uEye.w/origin.w;
  float phase=smoothstep(.573,.632,t);
  float bearing=mix(-.32,3.39,phase);
  vec2 s=rot(-bearing)*p;
  float w=.164+.13*phase;
  float width=abs(s.y)/(.0022+w*max(0.,s.x));
  float volume=value(p*vec2(6.,14.)-vec2(t*9.+uTime*.11,0.));
  float fan=(1.-smoothstep(.61,1.28,width))*smoothstep(.007,.081,s.x)*exp(-max(0.,s.x)*2.);
  float ray=exp(-sq((s.y-.022*s.x)/.0021))*smoothstep(.01,.052,s.x);
  float flare=exp(-length(p)/(scale*2.58));
  float slash=exp(-abs(p.y-.069*p.x)/(.0019+.004*charge)-abs(p.x)*5./sqrt(m));
  vec3 fire=vec3(1.,.227,.082);
  vec3 beam=fire*(.25+.59*volume)*(.82*fan+.312*ray)*sin(phase*PI);
  beam+=fire*(.071*flare+.64*charge*flare+(.101+.514*charge)*slash);
  o=vec4(beam*alert(),0.);
}
`;
