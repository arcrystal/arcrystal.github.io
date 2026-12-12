import { CITY_COMMON } from './afterimage-city.js';
import { BOARD, ETCH } from './afterimage-board.js';
import { CONTACT, LIFT, PLATE_END } from '../afterimage-plan.js';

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
  // Flat white spark, notched trailing edge, two dry strokes of light.
  vec2 p=abs(d)/radius;
  float core=1.-smoothstep(.185,.245,max(p.x,p.y)+.43*min(p.x,p.y));
  float cut=1.-smoothstep(.085,.13,abs(d.y-.09*d.x)/radius+.094*p.x);
  float glow=exp(-r*.83/radius);
  return tint*(.61*glow+.155*exp(-r*12.))+vec3(1.,.94,.86)*(core+cut*.46);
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
  float tint=smoothstep(-.245,.335,p.x);
  vec3 skyLight=mix(vec3(.345,.408,.636),vec3(.51,.435,.65),tint);
  vec3 col=vec3(.069,.062,.167)+skyLight*(1.04-.469*shadow)*(.62+.45*veil);
  col+=vec3(.42,.7,.89)*sharp(belly,.009)*.128;
  float dist=p.x+.38*(p.y-.42)+.023-kink(p.y);
  float branch=p.x+.38*(p.y-.42)+.023-kink(.413)-1.33*(.413-p.y)-.48*kink(p.y-.413+2.8)+.48*kink(2.8);
  float fork=sharp(branch,.0019)*smoothstep(.268,.409,p.y)*step(p.y,.413);
  vec3 cloud=vec3(.34,.65,.94)*(.29+.68*front)*sharp(dist,.19);
  col+=stormLight*(cloud+vec3(.7,.96,1.)*(1.67*sharp(dist,.0023)+.45*sharp(dist,.009)+fork));
  col+=vec3(.184,.21,.29)*sharp(p.y,.17);
  o=vec4(col,mirror);
}
`;

const CANAL = /* glsl */`
vec3 canal(vec2 uv,vec2 q,vec3 ray,vec3 city,float mirror){
  if(mirror<.5)return city;
  // Broken reflections in horizontal sweeps of paint. Cold mist sits
  // on the water between the two steep, soot-black quays.
  vec2 road=uEye.xz+ray.xz*uEye.y/max(.001,-ray.y);
  float nearWater=smoothstep(.022,.49,-ray.y);
  vec2 w=vec2(road.x*.55,road.y*2.67);
  float chop=value(w+vec2(.12,-1.)*uTime-.7*t);
  float broad=value(w*.33+vec2(.62,-1.)*uTime*.38);
  float stroke=floor(chop*5.+broad*3.)*.125-.5;
  vec2 offset=vec2(stroke*.029,.079*stroke)*(.28+nearWater)*smoothstep(.002,.05,-ray.y);
  vec3 lamp=texture(uCity,uv+offset).rgb;
  vec3 under=texture(uCity,uv-.34*offset).rgb;
  float wake=1.-smoothstep(2.6,7.8,abs(road.x+1.5*(broad-.5)));
  float light=.51+.29*step(.44,broad)+.16*stroke;
  vec3 water=mix(under,lamp,.72)*(.51-.24*nearWater);
  water+=vec3(.28,.311,.497)*(.42+.61*wake)*light;
  water+=vec3(.16,.19,.27)*wake*step(.76,chop)*nearWater;
  water+=vec3(.89,.213,.112)*smoothstep(.195,.71,lamp.r-lamp.b)*(.76+.34*stroke);
  return mix(water,vec3(.39,.42,.611),.34*exp(-abs(ray.y)*13.));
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
  o=t<.34?traces(ray,col,layer.a):vec4(col,1.);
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
  float age=u*mix(.080,.039,archive);
  float at=t-age;
  vec2 v=path(at,second);
  vec2 vel=path(at+.0008,second)-path(at-.0008,second);
  float speed=smoothstep(.00001,.00042,length(vel));
  vec2 normal=vec2(-vel.y,vel.x)/max(length(vel),.000001);
  float twist=47.*at+u*(4.+k*18.)+a*21.+.5*uTime;
  float spread=sin(PI*u*.77)*scale;
  float fan=(sin(twist)+.55*cos(3.*twist+u*7.))*k;
  v+=normal*fan*spread*.019*step(1.5,j);
  v+=.022*spread*k*vec2(sin(twist*.63),cos(twist*.73))*step(8.5,j);
  // Draw a pale core, a soft skirt and the fine strands. All feathers
  // and the very last spark travel along the same timed curves.
  vCross=float(gl_VertexID%2)*2.-1.;
  float w=strand==0?.003:strand==1?.019:mix(.0009,.002,k);
  float width=max(1.25/uPixels.y,w*(1.-.64*u)*sqrt(scale));
  v+=normal*width*vCross;
  vec3 tint=second?rose:ice;
  float intensity=strand==0?.88:strand==1?.18:.047+.23*pow(a,3.);
  float tail=pow(1.-u,1.25)*smoothstep(${LIFT}-.006,${LIFT}+.015,at)*speed;
  tail*=(1.-smoothstep(.731,.765,t-.012*u))*(1.-.21*archive);
  tint=mix(tint,vec3(.67,.58,.94),.17*k);
  vEnergy=(tint+(strand==0?.315:.009))*intensity*tail;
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
    vLight=(vec3(.36,.52,.67)+ion(q)*.41)*on*(.052+.141*b+.115*storm());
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
    vLight=(gl_InstanceID%2==0?ice:rose)*on*(.095+.57*b);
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
${ETCH}
uniform sampler2D uFilm;
uniform sampler2D uGlow;
uniform sampler2D uWindow;
uniform float uRelease;
out vec4 o;
// Keep the original stained glass at full resolution under the new
// circuitry. Its alpha is the distance to the actual lead, in 12px units.
vec3 windowLight(vec2 q){
  vec2 g=onBoard(viewRay(q));
  vec2 st=.5+g*vec2(uPixels.y/uPixels.x,1.);
  vec4 pane=texture(uWindow,st);
  float age=etchAge(g,sources(0.));
  float warm=smoothstep(0.,.027,t);
  float edge=exp(-8.*pane.a);
  float shoulder=exp(-3.1*pane.a);
  float crest=sharp(age-.009,.006);
  float trail=smoothstep(-.006,.017,age)*(1.-smoothstep(.026,.071,age));
  vec3 amber=vec3(1.,.69,.34);
  vec3 platinum=mix(amber,ion(g),smoothstep(.006,.043,age));
  float gleam=(.8*edge+.19*shoulder)*crest+.29*edge*trail;
  // First the bronze catches the light, then a fine second reflection
  // rolls off each bevel as its gold cools into the circuit colour.
  float bevel=sharp(pane.a-.08-.49*smoothstep(.0,.044,age),.062);
  gleam+=.19*bevel*trail;
  vec3 body=mix(pane.rgb,pane.rgb*.68+platinum*.034,warm*trail*.68);
  float shade=1.-.82*smoothstep(.345,.463,q.y);
  return body+warm*shade*(platinum*gleam+amber*.042*crest);
}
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
// A limited set of blue-black and periwinkle ink washes. The hot
// pigment in signs, lamps and discharges stays separate from the blue.
float lightness(vec3 c){return dot(c,vec3(.25,.62,.13));}
vec3 pigment(vec3 color,float rough){
  float orange=smoothstep(.042,.28,color.r-color.b);
  float lum=lightness(color)+rough*.052;
  float v=clamp(lum-.016,0.,1.);
  float wash=v*7.7;
  float bands=(floor(wash)+smoothstep(.33,.69,fract(wash)))/7.7;
  float density=mix(v,bands,.53);
  vec3 indigo=vec3(.022,.017,.058);
  vec3 slate=vec3(.265,.273,.48);
  vec3 chalk=vec3(.76,.813,.98);
  vec3 base=mix(indigo,slate,smoothstep(.015,.35,density));
  base=mix(base,chalk,smoothstep(.28,.78,density));
  base=mix(base,vec3(1.,.931,.884),smoothstep(.78,.99,density));
  vec3 red=mix(vec3(.138,.038,.103),vec3(.981,.252,.151),smoothstep(.089,.82,color.r));
  red+=vec3(.24,.55,.41)*smoothstep(.18,.76,color.g);
  return mix(mix(base,color,.33),mix(red,color,.38),orange);
}
void main(){
  vec2 uv=gl_FragCoord.xy/uPixels;
  vec2 q=(uv-.5)*uPixels/uPixels.y;
  float m=min(1.,uPixels.x/uPixels.y);
  float w=smoothstep(.024,${PLATE_END},t);
  float lock=uFocus.w;
  // Watercolour creep at the edges of the paint. Small broken diagonal
  // strokes sit in a longer wash. They stay still while scrolling stops.
  vec2 paper=vec2(q.x+.24*q.y,q.y-.21*q.x);
  float drag=value(paper*vec2(41.,191.))-.5;
  float dry=value(paper*vec2(152.,468.)+drag)-.5;
  float rough=.66*drag+.56*dry;
  vec2 stepSize=1./vec2(textureSize(uFilm,0));
  vec2 st=uv+stepSize*w*(1.-.68*lock)*vec2(.99*rough,.64*dry);
  vec4 coating=texture(uFilm,st);
  vec3 center=coating.rgb;
  vec3 l=texture(uFilm,st-vec2(1.13,.37)*stepSize).rgb;
  vec3 r=texture(uFilm,st+vec2(1.13,.37)*stepSize).rgb;
  vec3 high=texture(uFilm,st+vec2(-.24,1.31)*stepSize).rgb;
  vec3 low=texture(uFilm,st-vec2(-.24,1.31)*stepSize).rgb;
  vec3 avg=(l+r+high+low)*.25;
  float contrast=lightness(avg)-lightness(center);
  float outline=smoothstep(.033,.177,contrast)*w;
  vec3 raw=mix(center,avg,(.44-.18*lock)*w);
  vec3 col=mix(raw,pigment(raw,rough),w*(1.-.31*lock));
  col=mix(col,vec3(.013,.011,.036),.69*outline);
  // Low mist diffuses the distant alley without bleaching the near
  // silhouettes. Warmer light leaks through doorways across the water.
  vec3 glow=bloom(uv);
  float air=textureLod(uGlow,uv,0.).a;
  float street=smoothstep(.14,.266,t)*(1.-smoothstep(.443,.507,t));
  float cave=smoothstep(.494,.551,t)*(1.-smoothstep(.67,.73,t));
  float mist=smoothstep(.27,.742,air+.044*rough);
  float belly=exp(-sq((q.y+.108+.21*(air-.41))/.23));
  float inward=1.-smoothstep(.088,.512,abs(uv.x-.49)+.12*(air-.5));
  float fog=w*(.048+(.28*street+.21*cave)*belly)*mist*(.24+.76*inward);
  vec3 gas=mix(vec3(.37,.411,.625),vec3(.619,.674,.876),inward);
  col=mix(col,gas,fog*(.57+.43*smoothstep(.025,.169,lightness(center))));
  col+=w*glow*(.36+.29*mist-.245*lock);
  col+=vec3(.553,.103,.033)*glow.r*max(0.,glow.r-glow.b)*w;
  // Let a thin silver wash drift with the existing smoke. Leave the
  // electric cores clear and let the contrast return as the lens docks.
  float haze=w*(1.-lock)*(.041+.039*mist)*(.69+.31*inward);
  col=mix(col,mix(vec3(lightness(col)),gas,.58),haze);
  float approach=smoothstep(.004,.034,t)*(1.-smoothstep(.731,.751,t));
  if(approach>0.){
    float radius=mix(.017,.026,smoothstep(.156,.49,t))*sqrt(m);
    vec4 heads=sources(t);
    col+=glint(q-heads.xy,ice,radius)*approach;
    col+=glint(q-heads.zw,rose,radius)*approach;
  }
  float radius=length(q);
  float contact=sharp(t-meeting,.012);
  col+=vec3(1.,.42,.18)*contact*sharp(radius-(.123+9.*(t-meeting))*uEye.w,.023)*.375;
  float vignette=dot(uv-.5,uv-.5);
  float corner=smoothstep(.093,.452,vignette+.071*(air-.52));
  float soot=w*((.69-.28*lock)*vignette+.47*corner+.31*smoothstep(.84,.99,uv.y));
  col=mix(col,vec3(.009,.005,.025),min(.92,soot));
  float tooth=hash(floor(q*770.));
  col+=w*(rough*.028+(tooth-.5)*.028);
  if(t<${PLATE_END})col+=(1.-coating.a)*windowLight(q);
  float outflow=radius/max(.28,uEye.w)+.19*(value(q*7.)-.5);
  float front=1.87*uRelease-.54;
  float flood=smoothstep(-.4,.41,front-outflow);
  float room=1.-max(flood,smoothstep(.38,.815,uRelease));
  float edge=exp(-sq((outflow-front)*5.4))*sin(PI*uRelease);
  col+=vec3(.43,.084,.034)*edge;
  o=vec4(col*room,room);
}
`;
