// Daylight beyond the screen, mirrored around the actual horizon. The
// alpha channel identifies the pool in the subsequent refraction pass.
import { LIGHT } from './palace-light.js';

export const SKY = LIGHT + /* glsl */ `
out vec4 color;
float roofs(vec2 q,float k){
  float v=q.x*k;
  float i=floor(v+.5);
  float f=fract(v+.5)-.5;
  vec2 a=hash2(vec2(i,k));
  float h=.012+a.x*.028+step(.63,a.x)*.011;
  float cupola=sqrt(max(0.,1.-sq(f*3.7)))*.023;
  float tower=step(abs(f-.32),.048)*(.012+.066*a.x);
  return h+max(tower,cupola+.019*hair(f,63.))*step(.32,a.y);
}
void main(){
  vec2 px=pixels(gl_FragCoord.xy);
  float surface=step(uEye.w,px.y);
  px.y=uEye.w-abs(px.y-uEye.w);
  vec2 q=vec2(px.x-uLens.z,uEye.w-px.y)/uView.y;
  vec2 d=(px-uLens.zw)/uSun;
  float r=length(d);
  float t=P-.37;
  // Saffron at the waterline, carmine and damson at the zenith.
  vec3 sky=mix(vec3(1.,.684,.364),vec3(.965,.232,.248),smoothstep(.00,.27,q.y));
  sky=mix(sky,vec3(.485,.043,.247),smoothstep(.18,.49,q.y+.17*abs(q.x)));
  sky=mix(sky,vec3(.131,.018,.146),smoothstep(.37,.74,q.y+.15*abs(q.x)));
  float flare=exp(-r*.88);
  sky+=vec3(.48,.392,.066)*flare;
  vec2 v=vec2(q.x,log(.14+q.y));
  vec2 scroll=vec2(.043*uTime+.74*t,-.23*t);
  float weather=fbm3(v*vec2(3.,3.9)+.16*scroll);
  vec2 p=v*vec2(3.,16.)+scroll+2.1*weather;
  float cloud=fbm3(p)+.13*fbm3(3.1*p);
  float shadow=fbm3(p+vec2(0.,-.19));
  float mass=smoothstep(.45,.75,cloud+.34*(weather-.5));
  vec3 vapour=mix(vec3(.63,.124,.211),vec3(.175,.028,.149),smoothstep(.08,.46,q.y));
  vapour+=gold*max(0.,cloud-shadow)*1.51+cream*flare*.74;
  sky=mix(sky,vapour,mass*.74);
  sky+=vec3(1.,.46,.22)*(.16*hair(cloud-.56,28.)+.04*cloud);
  // Thin sunbeams behind the clouds.
  float ang=atan(d.y,d.x);
  float rays=noise(vec2(cos(ang)*25.,sin(ang)*24.+.033*uTime));
  sky+=gold*sq(rays)*.215*exp(-.38*r);
  sky+=vec3(.16,.056,.012)*hair(r-1.09,40.);
  vec3 disk=mix(vec3(1.,.986,.783),vec3(1.,.707,.247),smoothstep(-.88,1.,d.y));
  disk+=.056*(1.-mass);
  disk-=vec3(.03,.14,.19)*mass*smoothstep(-.1,1.,d.y);
  sky=mix(sky,disk,1.-smoothstep(.994,1.008,r));
  // Hazy distant ridges and an irregular line of small domes and spires.
  float c=abs(q.x);
  for(int i=0;i<3;i++){
    float a=float(i);
    float x=q.x+.012*a*t;
    float y=fbm3(vec2(x*7.+51.*a,.51*a))*.088+.016*noise(vec2(x*71.,a));
    y=(y+.15*c+.034)*(1.-a*.25)*(.38+.72*smoothstep(.02,.52,c));
    vec3 land=mix(vec3(.94,.36,.233),vec3(.415,.076,.183),a*.39);
    sky=mix(sky,land+gold*flare,(1.-smoothstep(y-.001,y+.001,q.y))*.82);
  }
  float city=roofs(q+vec2(.07,0.),19.)*(.35+smoothstep(.04,.5,c));
  sky=mix(sky,vec3(.369,.062,.149)+gold*flare*1.3,1.-smoothstep(city-.001,city+.001,q.y));
  sky+=vec3(.97,.226,.054)*exp(-abs(q.x)*6.-q.y*21.)*.65;
  sky+=vec3(1.,.46,.12)*.26*hair(q.y,51.);
  color=vec4(sky,surface);
}`;

export const ARCADE_VS=LIGHT+/* glsl */ `
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec3 aTile;
uniform float uBay;
out vec3 world;
flat out vec3 normal;
flat out int material;
out vec2 uv;
flat out float water;
void main(){
  world=aPos;
  world.z+=float(gl_InstanceID/2)*uBay;
  normal=aNormal;
  material=int(aTile.z);
  uv=aTile.xy;
  water=float(gl_InstanceID%2);
  vec3 v=world-uEye.xyz;
  v.y-=water*2.*world.y;
  vec2 pos=vec2(0.,1.-2.*uEye.w/uView.y)*v.z+2.*v.xy*vec2(uLens.y,1.)*uLens.x/uView;
  gl_Position=vec4(pos,1.0015*v.z-.13,v.z);
}`;

export const ARCADE_FS=LIGHT+/* glsl */ `
in vec3 world;
flat in vec3 normal;
flat in int material;
in vec2 uv;
flat in float water;
out vec4 color;

// Two superimposed square lattices cut an eight pointed star. The brass
// follows both its boundary and the diamonds between neighbouring stars.
vec3 screenPattern(vec2 v,float px){
  vec2 a=abs(fract(v+.5)-.5);
  float w=max(a.x,a.y);
  vec2 b=abs(rot(PI/4.)*a);
  float d=min(w,max(b.x,b.y))-.331;
  float diamond=abs(a.x+a.y-.693)-.041;
  float lace=min(abs(d),abs(diamond));
  return vec3(fillet(lace,.019,px),smoothstep(-px,px,d+.063),fillet(d+.073,.013,px));
}
void main(){
  float dist=world.z-uEye.z;
  vec3 view=normalize(uEye.xyz-world);
  vec3 n=normal*sign(dot(view,normal));
  vec3 lampDir=normalize(vec3(.44,.24,.83));
  float light=dot(n,lampDir);
  float rim=pow(max(0.,1.-abs(dot(n,view))),3.);
  float shade=.17+.83*sat(.29+light*.71);
  float glint=pow(max(0.,dot(n,normalize(lampDir+view))),18.);
  float h=world.y;
  float floorLight=exp(-.48*h);
  float px=dist/uLens.x;
  vec2 v=abs(n.z)>.58?world.xy:world.zy;
  if(abs(n.y)>.8)v=world.xz;
  vec3 dark=vec3(.094,.018,.071);
  vec3 red=vec3(.62,.111,.156);
  vec3 col=mix(dark,red,shade*.59);
  float age=noise(v*12.)+.46*noise(v*51.);
  float section=cos(world.z*TAU/6.4);
  vec3 metal=mix(vec3(.22,.055,.036),vec3(1.,.54,.167),shade);
  metal+=cream*(glint+.44*rim+.29*max(0.,-n.y));
  col+=vec3(.12,.025,.021)*max(0.,n.y);
  if(material==1)col=metal;
  else if(material==2){
    // Chased borders.
    float trim=fillet(abs(uv.y-.5)-.371,.034,.026);
    float d=length(vec2(fold(uv.x*9.,1.),(uv.y-.5)*1.46));
    col=mix(dark,metal,.23+trim*.52+.68*fillet(d-.29,.067,.045));
  }else if(material==3){
    float groove=cos(TAU*16.*uv.x);
    col+=vec3(.13,.042,.014)*groove;
    col+=metal*.32*pow(.5+.5*groove,9.);
    col*=.7+.3*smoothstep(.64,1.,uv.y);
    col+=gold*.18*hair(uv.y-.895,18.);
  }else if(material==4){
    vec2 q=vec2(uv.x*20.,uv.y*15.);
    float cage=fillet(fold(q.x,1.),.057,.03);
    float dotLight=smoothstep(.18,1.28,cos(3.*q.y)+cos(q.x*TAU));
    float source=exp(-.65*sq(q.y-6.4));
    col=mix(vec3(1.,.31,.04)+cream*(.11+.4*source+.34*dotLight),metal*.58,cage);
  }else if(material==5){
    vec2 q=abs(fract(rot(.7854)*v*.92)-.5);
    col=mix(col,vec3(.56,.117,.117),.23-.22*section);
    col+=metal*.29*fillet(max(q.x,q.y)-.49,.009,px);
    col+=gold*(.043+.05*age)*floorLight;
    if(abs(n.y)>.85)col+=vec3(.082,.01,.067)*smoothstep(.28,.33,length(q));
  }else if(material==6){
    float stripe=.5+.5*cos(TAU*uv.x*32.);
    float line=fillet(uv.y-1.59,.026,.02);
    col=mix(col,metal,.39*stripe+.46*line);
    col+=vec3(.53,.138,.03)*pow(max(0.,dot(n,normalize(vec3(-sign(world.x),.16,-.12)))),3.);
    col*=.66+.32*smoothstep(.55,1.6,uv.y);
  }else if(material==7||material==8){
    float scale=material==7?1.47:3.3;
    vec3 lace=screenPattern(v*scale,min(.11,px*scale));
    col=mix(col*.48,red*.41,lace.y);
    col+=metal*(.76*lace.x+.43*lace.z);
    if(material==7&&lace.y<.01&&abs(n.y)<.8)discard;
  }
  // Paving and arcades gather amber pools from the small lamps.
  if(world.z<23.){
    vec3 delta=vec3(abs(world.x)-2.18,h-.61,abs(fold(world.z,6.4))-1.48);
    float bounce=.14/(.15+dot(delta,delta));
    vec3 delta2=delta+vec3(-.56,-2.73,0.);
    bounce+=.24/(.18+dot(delta2,delta2));
    vec2 foot=vec2(abs(world.x)-3.39,fold(world.z,6.4));
    float shadow=exp(-2.8*max(0.,length(foot)-.43)-1.6*h);
    float pedestal=exp(-7.2*max(0.,length(delta.xz)-.147));
    if(material==5){
      col*=.68+.31*smoothstep(.0,1.3,length(foot));
      bounce*=.79+.18*section;
      col+=vec3(.227,.042,.024)*sq(max(0.,1.-abs(delta.x)))*(.5+.5*age);
    }
    col+=vec3(1.,.376,.062)*bounce*(.56+.23*age)*(.955+.045*sin(8.*uTime+world.z*2.));
    col+=vec3(.27,.034,.047)*(.56-.4*section)*exp(-.25*abs(h-2.));
    col*=.83+.17*smoothstep(0.,1.,h);
    col*=1.-.77*max(shadow,pedestal*(1.-smoothstep(.19,.251,h)));
    col*=1.-.21*exp(-abs(h-3.11)*4.3);
    if(material==8 || material==7)col*=.69+.28*sq(sin(v.x*2.7+v.y));
    if(material==4)col+=cream*.17;
  }
  if(world.z>23.){
    float ambient=.5+.5*cos(world.x*.6);
    col*=.51+.35*ambient;
    col*=1.-.39*hair(h-.64,3.);
    if(material==4)col+=gold*.61;
  }
  col*=.84+.19*age;
  float haze=1.-exp(-.016*dist);
  vec2 screen=pixels(gl_FragCoord.xy);
  screen.y=uEye.w-abs(screen.y-uEye.w);
  float nearSun=exp(-.66*length((screen-uLens.zw)/uSun));
  col=mix(col,vec3(.905,.243,.273),haze*.78);
  col+=vec3(1.,.501,.164)*nearSun*(.21+.79*haze);
  color=vec4(col,water);
}`;

