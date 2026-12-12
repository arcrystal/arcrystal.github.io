import { CITY_COMMON } from './afterimage-city.js';
import { BOARD } from './afterimage-board.js';
import { CONTACT, LIFT } from '../afterimage-plan.js';

const optics = /* glsl */`
const float meeting=${CONTACT};
float plasma(vec2 p){
  mat2 m=mat2(1.62,1.19,-1.19,1.62);
  float f=.53*value(p);
  p=m*p+4.;f+=.265*value(p);
  p=m*p+7.;f+=.13*value(p);
  p=m*p+13.;return f+.068*value(p);
}
float sharp(float d,float s){return 1./(1.+sq(d/s));}
vec3 glint(vec2 d,vec3 tint,float radius){
  float r=length(d);
  float streak=exp(-abs(d.y)*580.-abs(d.x)*5.2);
  return tint*(.32*exp(-r*9.)+exp(-r/radius)*1.15+.42*streak)+
    vec3(.97,.94,1.)*(1.36*exp(-sq(r/(radius*.26)))+.8*streak*exp(-abs(d.x)*20.));
}
vec3 ion(vec2 q){
  return mix(ice,rose,smoothstep(-.47,.47,q.x-.32*q.y));
}
`;

export const NIGHT=CITY_COMMON+optics+/* glsl */`
out vec4 o;
// Broken line segments leave sharp doglegs on the main channel and
// taper into a handful of hairline forks. No time-dependent flicker.
float stepNoise(float y){
  float i=floor(y);
  return mix(hash(vec2(i,1.7)),hash(vec2(i+1.,1.7)),fract(y))-.5;
}
float kink(float y){
  return .147*stepNoise(y*14.)+.071*stepNoise(y*48.)+
    .025*stepNoise(y*164.)+.011*stepNoise(y*409.);
}
void main(){
  vec2 q=(gl_FragCoord.xy-uPixels*.5)/uPixels.y;
  vec3 ray=viewRay(q);
  float mirror=step(ray.y,0.);
  if(t<.172||t>.496){o=vec4(coal,0.);return;}
  vec3 sky=normalize(vec3(ray.x,abs(ray.y),ray.z));
  vec2 p=sky.xy;
  vec2 wind=vec2(-.17*t-.003*uTime,.31);
  float front=plasma(p*vec2(3.6,8.)+wind);
  float stormLight=storm();
  float veil=plasma(p*vec2(5.5,14.)+vec2(.54*front,1.8)+wind);
  float belly=p.y-.44+.26*front-.28*veil;
  float shadow=smoothstep(.013,.024,belly)+.79*smoothstep(.08,.095,belly);
  float tint=smoothstep(-.165,.235,p.x);
  vec3 skyLight=mix(vec3(.092,.43,.61),vec3(.417,.122,.405),tint);
  vec3 col=vec3(.012,.021,.049)+skyLight*(.86-.385*shadow)*(.49+.49*veil);
  col+=vec3(.42,.7,.89)*sharp(belly,.009)*.128;
  float dist=p.x+.38*(p.y-.42)+.023-kink(p.y);
  float branch=p.x+.38*(p.y-.42)+.023-kink(.413)-1.33*(.413-p.y)-.48*kink(p.y-.413+2.8)+.48*kink(2.8);
  float fork=sharp(branch,.0019)*smoothstep(.268,.409,p.y)*step(p.y,.413);
  vec3 cloud=vec3(.34,.65,.94)*(.29+.68*front)*sharp(dist,.19);
  col+=stormLight*(cloud+vec3(.7,.96,1.)*(1.67*sharp(dist,.0023)+.45*sharp(dist,.009)+fork));
  col+=vec3(.2,.14,.43)*sharp(p.y,.17);
  o=vec4(col,mirror);
}
`;

const CANAL = /* glsl */`
vec3 canal(vec2 uv,vec2 q,vec3 ray,vec3 city,float mirror){
  if(mirror<.5)return city;
  vec2 w=uv*vec2(125.,418.);
  float ripple=(value(w+t*31.+uTime*1.9)+value(.48*w-t*44.-uTime*1.25)-1.);
  float close=smoothstep(.013,.44,-ray.y);
  vec2 offset=vec2(.007*ripple,.038*ripple)*(.24+close)*smoothstep(.005,.042,-ray.y);
  vec3 light=texture(uCity,uv+offset).rgb;
  vec3 ref=texture(uCity,uv+offset*.41).rgb;
  vec2 road=(uEye.xz+ray.xz*uEye.y/max(.001,-ray.y));
  float side=abs(road.x);
  vec3 axis=mix(ice,rose,step(0.,road.x));
  float shine=sharp(side-4.,.062)+.34*sharp(side-4.23,.027)+.18*sharp(side-4.65,.022);
  float flow=pow(sat(.5+.5*sin(road.y*.35-t*49.)),12.);
  vec3 water=mix(light,ref,.34)*(.96-.47*close+.14*ripple);
  water+=axis*shine*(.6+.4*flow);
  water+=axis*.093*sharp(side-4.,.79);
  return water+vec3(.012,.009,.047);
}
`;

export const EXPOSURE=CITY_COMMON+optics+BOARD+CANAL+/* glsl */`
out vec4 o;
void main(){
  vec2 uv=gl_FragCoord.xy/uPixels;
  vec2 q=(gl_FragCoord.xy-uPixels*.5)/uPixels.y;
  vec3 ray=viewRay(q);
  vec4 layer=texture(uCity,uv);
  vec3 col=layer.rgb;
  if(ray.y<0.)col=canal(uv,q,ray,col,layer.a);
  if(t<.34)col=traces(ray,col,layer.a);

  o=vec4(col,1.);
}
`;

// Two long exposures sampled backwards from the travelling lights. A
// transported normal gives the filaments a stable width around every bend.
export const LIGHT_VS=CITY_COMMON+/* glsl */`
uniform float uSteps;
out vec3 vEnergy;
out float vCross;
vec2 path(float at,bool second){
  vec4 p=sources(at);
  return second?p.zw:p.xy;
}
void main(){
  int strand=gl_InstanceID/2;
  bool second=gl_InstanceID%2==1;
  float j=float(strand),u=float(gl_VertexID/2)/uSteps;
  float k=hash(vec2(j,158.)),a=hash(vec2(j,-21.));
  float scale=min(1.,uPixels.x/uPixels.y);
  float archive=smoothstep(.494,.621,t);
  float age=u*mix(.109,.061,archive);
  float at=t-age;
  vec2 v=path(at,second);
  vec2 vel=path(at+.0008,second)-path(at-.0008,second);
  float speed=smoothstep(.00001,.00042,length(vel));
  vec2 normal=vec2(-vel.y,vel.x)/max(length(vel),.000001);
  float twist=47.*at+u*(4.+k*18.)+a*21.+.5*uTime;
  float spread=sin(PI*u*.77)*scale;
  float fan=(sin(twist)+.55*cos(3.*twist+u*7.))*k;
  v+=normal*fan*spread*.038*step(1.5,j);
  v+=.022*spread*k*vec2(sin(twist*.63),cos(twist*.73))*step(8.5,j);
  // Draw a pale core, a soft skirt and the fine strands. All feathers
  // and the very last spark travel along the same timed curves.
  vCross=float(gl_VertexID%2)*2.-1.;
  float w=strand==0?.004:strand==1?.026:mix(.0005,.002,k);
  float width=max(1.25/uPixels.y,w*(1.-.64*u)*sqrt(scale));
  v+=normal*width*vCross;
  vec3 tint=second?rose:ice;
  float intensity=strand==0?1.54:strand==1?.29:.063+.39*pow(a,3.);
  float tail=pow(1.-u,1.25)*smoothstep(${LIFT}-.006,${LIFT}+.015,at)*speed;
  tail*=(1.-smoothstep(.731,.765,t-.012*u))*(1.-.21*archive);
  tint=mix(tint,vec3(.55,.28,1.),.33*k);
  vEnergy=(tint+(strand==0?.66:.009))*intensity*tail;
  gl_Position=vec4(2.*v*vec2(uPixels.y/uPixels.x,1.),0.,1.);
}
`;
export const LIGHT_FS=CITY_COMMON+/* glsl */`
in vec3 vEnergy;
in float vCross;
out vec4 o;
void main(){
  o=vec4(vEnergy*sq(1.-abs(vCross)),0.);
}
`;

// Narrow wet streaks passing the camera give way to sparks peeling away
// from the two moving sources. Each is a closed function of distance.
export const RAIN_VS=CITY_COMMON+optics+/* glsl */`
out vec2 vOffset;
flat out vec3 vLight;
void main(){
  float i=float(gl_InstanceID);
  float aspect=uPixels.x/uPixels.y;
  float k=hash(vec2(i,45.)),a=hash(vec2(i,22.)),b=hash(vec2(i,12.));
  vec2 p=vec2(a-.5,b-.5);
  vec2 q,travel;
  float on=0.;
  if(gl_InstanceID<770){
    float depth=fract(3.8*t+k);
    q=vec2(p.x*aspect,fract(p.y-(t+.093*uTime)*(3.+a*2.))-.5)*(.44+1.58*depth);
    travel=(q-vec2(.054,.47))*(.004+.029*depth*depth)+vec2(-.0035,-.017)*depth;
    on=depth*(1.-smoothstep(.88,1.,depth))*smoothstep(.233,.32,t)*(1.-smoothstep(.445,.505,t));
    vLight=(vec3(.36,.52,.67)+ion(q)*.41)*on*(.13+.38*b+.21*storm());
  }else{
    float age=fract(7.*t+k);
    float at=t-age*mix(.008,.152,smoothstep(.224,.329,t));
    vec4 head=sources(at);
    vec2 dir=vec2(cos(a*6.28),sin(a*6.28));
    float shock=smoothstep(.724,.758,t);
    float dist=age*(.064+.16*b*b+.18*shock)*mix(.14,1.,smoothstep(.21,.31,t));
    q=(gl_InstanceID%2==0?head.xy:head.zw)+dist*dir;
    travel=dir*(.001+dist*.041);
    on=sin(PI*age)*smoothstep(.018,.06,at)*(1.-smoothstep(.737,.763,at));
    on*=1.-.71*smoothstep(.48,.56,t)*(1.-smoothstep(.704,.756,t));
    on*=1.-smoothstep(.746,.799,t);
    vLight=(gl_InstanceID%2==0?ice:rose)*on*(.17+.85*b);
  }
  vec2 u=vec2(gl_VertexID%2,gl_VertexID/2)*2.-1.;
  vec2 normal=normalize(vec2(-travel.y,travel.x)+.000001);
  vOffset=u;
  q+=travel*u.y+normal*max(.001,1.4/uPixels.y)*u.x;
  gl_Position=vec4(2.*q*vec2(1./aspect,1.),0.,1.);
}
`;
export const RAIN_FS=CITY_COMMON+/* glsl */`
in vec2 vOffset;
flat in vec3 vLight;
out vec4 o;
void main(){o=vec4(vLight*(1.-abs(vOffset.x))*(1.-sq(vOffset.y)),0.);}
`;

// Prefilter only the light above a soft knee. Bloom is computed at
// quarter resolution, independently of the sharp plate.
export const BLOOM=CITY_COMMON+optics+/* glsl */`
uniform sampler2D uFilm;
out vec4 o;
void main(){
  vec2 uv=gl_FragCoord.xy/uPixels;
  vec3 sum=vec3(0.);
  for(int y=0;y<2;y++)for(int x=0;x<2;x++){
    vec3 c=texture(uFilm,uv+(vec2(x,y)-.5)*.5/uPixels).rgb;
    sum+=c*c*smoothstep(.27,.92,max(c.x,max(c.y,c.z)));
  }
  // The spare quarter-resolution channel carries a low, wind-sheared
  // cloud layer. Fold its underside into narrow creases of bright mist.
  vec2 xy=(uv-.5)*uPixels/uPixels.y;
  vec2 drift=vec2(.053*uTime+3.1*t,t*.63);
  vec2 p=vec2(xy.x*3.48,xy.y*10.1+.68*xy.x)-drift;
  float roll=plasma(.58*p+vec2(2.,1.2));
  float pleat=plasma(p+vec2(1.5,4.9)*roll);
  float air=.58*roll+.42*pleat;
  o=vec4(sum*.25,air);
}
`;

export const FINISH=CITY_COMMON+optics+/* glsl */`
uniform sampler2D uFilm;
uniform sampler2D uGlow;
uniform float uRelease;
out vec4 o;
vec3 bloom(vec2 uv){
  vec3 sum=vec3(0.);
  vec2 axis=vec2(uPixels.y/uPixels.x,1.);
  for(int i=0;i<6;i++){
    vec2 d=vec2(cos(float(i)*1.0472),sin(float(i)*1.0472))*axis;
    sum+=textureLod(uGlow,uv+.007*d,.6).rgb
       +textureLod(uGlow,uv+.024*d,2.25).rgb
       +textureLod(uGlow,uv+.066*d,3.7).rgb;
  }
  return sum/18.;
}
void main(){
  vec2 uv=gl_FragCoord.xy/uPixels;
  vec2 q=(uv-.5)*uPixels/uPixels.y;
  float m=min(1.,uPixels.x/uPixels.y);
  float w=smoothstep(0.,.074,t);
  float lock=uFocus.w;
  vec2 spectral=q*vec2(uPixels.y/uPixels.x,1.)*w*(.0015-.0013*lock);
  vec3 source=texture(uFilm,uv).rgb;
  vec3 col=vec3(texture(uFilm,uv+spectral).r,source.g,texture(uFilm,uv-spectral).b);
  vec3 glow=bloom(uv);
  // Separate the soft volumes from the hard painted edges of the
  // architecture. A restrained ink line survives the mist on the
  // shadow side of each silhouette.
  float air=textureLod(uGlow,uv,0.).a;
  float openAir=smoothstep(.113,.267,t)*(1.-smoothstep(.625,.735,t));
  float low=1.-smoothstep(-.14,.42,q.y+.37*(air-.5));
  float veil=smoothstep(.37,.74,air);
  float folds=smoothstep(.62,.665,air)-smoothstep(.665,.74,air);
  float fog=w*(.06+.3*openAir)*(veil+.22*folds)*(.42+.58*low);
  vec3 gas=mix(vec3(.119,.49,.69),vec3(.49,.22,.57),smoothstep(.17,.88,uv.x));
  float luma=dot(source,vec3(.25,.62,.13));
  float ink=smoothstep(.057,.28,fwidth(luma))*(1.-smoothstep(.14,.48,luma));
  float bands=smoothstep(.16,.19,luma)-smoothstep(.29,.325,luma);
  col*=1.-w*(.3*ink+.075*(1.-bands)*(1.-smoothstep(.23,.6,luma)));
  col+=fog*(gas+glow*.8-col*.76);
  col+=glow*w*mix(.78,.172,smoothstep(.659,.754,t));
  float approach=smoothstep(.004,.034,t)*(1.-smoothstep(.736,.758,t));
  if(approach>0.){
    float radius=mix(.017,.032,smoothstep(.156,.49,t))*sqrt(m);
    vec4 heads=sources(t);
    col+=glint(q-heads.xy,ice,radius)*approach;
    col+=glint(q-heads.zw,rose,radius)*approach;
    // Six-point diffraction flashes at the contact pads and in the rain.
    float phase=smoothstep(.036,.092,t)*(1.-smoothstep(.607,.714,t));
    for(int i=0;i<2;i++){
      vec2 d=q-(i==0?heads.xy:heads.zw);
      float a=atan(d.y,d.x+.00001)*3.+.69*float(i)+t*15.;
      float spoke=length(d)*(.57+9.*abs(sin(a)));
      float pulse=.35+.65*sq(sin(67.*t+float(i)*2.));
      col+=vec3(.85,.88,1.)*phase*pulse*exp(-spoke*27.);
    }
  }
  // The lower induction rail fires, followed by a wave through the
  // rest of the device. Its reflected glow becomes the red safelight.
  float radius=length(q);
  float contact=sharp(t-meeting,.012);
  col+=vec3(.66,.59,1.)*contact*sharp(radius-(.123+9.*(t-meeting))*uEye.w,.019)*.4;
  float vignette=dot(uv-.5,uv-.5);
  float corner=smoothstep(.112,.463,vignette+.053*(air-.52));
  col*=1.-w*((.69-.28*lock)*vignette+.41*corner+.34*smoothstep(.84,.99,uv.y)
         +(.016-.009*lock)*sin(gl_FragCoord.y*2.29));
  col=max(col,vec3(.003,.006,.024)*w);
  col+=w*(hash(gl_FragCoord.xy)-.5)*.022;
  float outflow=radius/max(.28,uEye.w)+.19*(value(q*7.)-.5);
  float front=1.87*uRelease-.54;
  float flood=smoothstep(-.4,.41,front-outflow);
  float room=1.-max(flood,smoothstep(.38,.815,uRelease));
  float edge=exp(-sq((outflow-front)*5.4))*sin(PI*uRelease);
  col+=vec3(.43,.084,.034)*edge;
  o=vec4(col*room,room);
}
`;
