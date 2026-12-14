// The little sensor among the copper traces reappears at the scale of
// the factory. All the planes are in the chamber's depth buffer, so the
// lock, cables and crane arms can pass in front of the moving shutter.
import { LEAVES } from './afterimage-dawn.js';
import { CITY_COMMON } from './afterimage-city.js';
import { boreY, EXIT, IRIS, SHUTTER, SENSOR_Z } from '../afterimage-plan.js';

const shutter=CITY_COMMON+LEAVES+/* glsl */`
const vec3 axis=vec3(0.,${boreY(EXIT)},${SENSOR_Z}.);
const float wakeStart=${IRIS.wake};
const float wakeEnd=${IRIS.open};
const float snap=${IRIS.snap};
float alert(){return smoothstep(wakeStart,wakeEnd,t)*(1.-smoothstep(snap,${SHUTTER.cover},t));}
vec2 sight(){
  // The gaze follows both filaments together and rests before focus.
  vec4 heads=sources(t);
  return (heads.xy+heads.zw)*3.*(1.-smoothstep(.56,.594,t));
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
    // Lift once. The forward camera motion carries the last inch of
    // each lid out of frame without a second, faster opening stroke.
    float drive=smoothstep(wakeStart-.008,snap,t);
    center+=vec3(side*.75*drive,side*9.*drive,-2.-1.3*drive);
    p=vec2(p.x*15.,(p.y+1.)*6.);
    vMetal=p;
    p.y*=side;
    p.x+=side*.19*p.y;
  }else{
    p*=vec2(14.,11.);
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
const vec3 steel=vec3(.202,.217,.339);
const vec3 sodium=vec3(.947,.177,.207);
const vec3 flare=vec3(1.,.546,.33);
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
  col+=sodium*(.285+.214*alert())*peak(lip-.42,.22)*step(x,10.6);
  float notch=step(.64,fract(p.x*.82-.29*p.y));
  if(p.x>3.4 && p.x<8.9 && abs(fold-4.31)<.50)
    col=mix(col,vec3(.63,.213,.119),notch*(.47+.4*wear));
  if(x<3.8&&abs(fold-6.91)<1.38)col*=.29+.52*step(.71,fract((p.x-.42*fold)*1.25));
  col+=sodium*.6*line(p.y-1.83,.125)*step(abs(p.x+6.1),1.91);
  return col;
}

vec3 glass(vec2 pos,float a){
  // The iris is composed of nine interlocking bevels. Shutter motion
  // is radial, and advances along each blade's tangent as it opens.
  float ninth=2.*PI/9.;
  float angle=atan(pos.y,pos.x+.00001);
  float radius=length(pos);
  float blade=angle+.049*radius+.29*smoothstep(wakeStart,wakeEnd,t);
  float across=mod(blade,ninth)-.5*ninth;
  float r=radius*cos(across);
  float dist=radius;
  vec2 p=pos;
  float span=abs(p.x)+.59*abs(p.y);
  float bound=min(13.5-span,9.4-abs(p.y));
  if(bound<0.||abs(p.x)>12.3)discard;
  float n=value(p*vec2(.67,1.18));
  vec3 col=black+steel*(.19+.45*step(.25,across)+.13*n);
  col*=.48+.52*step(.211,abs(fract((abs(p.x)-p.y*.19)*.43)-.5));
  col+=steel*(.48*line(bound-.36,.117)+.58*line(r-7.44,.12));
  float split=abs(sin(4.5*blade));
  if(r<7.18){
    col=mix(black,steel,.32+.27*step(.12,across)+.22*sin(angle+.37)+.16*n);
    col*=.18+.82*step(.089,split);
    col+=vec3(.38,.347,.56)*line(r-6.98,.091);
    col+=sodium*line(r-6.28,.124)*step(.36,split)*(.26+.32*a);
    if(dist<5.82){
      col=black+vec3(.125,.119,.194)*step(.44,split)*.35;
      col+=sodium*.297*line(dist-5.41,.078);
      // The offset lens tracks the filaments behind its stationary rim.
      vec2 lens=p-1.32*gaze;
      float phi=atan(lens.y,lens.x+.00001);
      float d=length(lens);
      float size=1.-.05*(1.-smoothstep(.57,.61,t));
      float socket=d/size;
      float shine=smoothstep(-.14,.29,cos(phi-.87));
      float iris=1.-smoothstep(3.34,3.57,socket);
      float hole=1.65+.35*smoothstep(.57,.614,t);
      float scale=.215/hole;
      float sector=fract(leafAt(phi,scale*socket,.215));
      float lip=aperture(phi,socket)-hole;
      float lamp=iris*smoothstep(-.049,.07,lip);
      // The light is caught by the bevel. The blade faces already
      // show the brushed indigo metal of the approaching close-up.
      vec3 bladeMetal=mix(steel,vec3(.497,.177,.254),.29+.22*shine);
      col+=bladeMetal*lamp*(.55+.45*a)*(.33+.76*sector);
      col+=flare*lamp*line(lip-.046,.062)*(.43+.19*shine);
      col+=sodium*peak(socket-3.32,.24)*(.14+.34*a);
      col+=sodium*peak(lip,.33)*(.15+.14*a);
      col+=sodium*line(socket-3.99,.059)*step(.28,cos(phi*3.+.27))*.43;
      col=mix(col,black*.76,1.-smoothstep(-.32,-.036,lip));
      col+=flare*peak(d,.134)*(.61+.329*a);
      // Reflected strips of the service gantry cut across the convex glass.
      float pane=lens.y-.32*lens.x+.09*sq(lens.x);
      if(pane>1.51 && pane<2.27 && lens.x<.17 && lens.x> -3.62)
        col+=vec3(.79,.85,1.)*(.135+.134*step(.76,fract(lens.x*.63)))*(.41+.23*a)*(1.-smoothstep(.596,.634,t));
      col+=vec3(.19,.239,.391)*line(pane+3.39,.087)*step(.45,lens.x);
    }
  }
  return col;
}
void main(){
  vec3 col=layer==0?glass(vWorld,alert()):visor(vMetal);
  float depth=axis.z-uEye.z;
  float mist=smoothstep(18.,79.,depth)*(.68-.42*alert());
  float f=value(vWorld*vec2(.086,.24)-t*2.);
  col=mix(col,vec3(.309,.343,.555),mist*(.51+.44*f));
  o=vec4(col,0.);
}
`;
