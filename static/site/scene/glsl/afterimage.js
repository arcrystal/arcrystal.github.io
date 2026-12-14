import { CITY_COMMON } from './afterimage-city.js';
import { BOARD, ETCH } from './afterimage-board.js';
import { LIFT, PLATE_END } from '../afterimage-plan.js';

const optics = /* glsl */`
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
void main(){
  vec2 q=(gl_FragCoord.xy-uPixels*.5)/uPixels.y;
  vec3 ray=viewRay(q);
  float mirror=step(ray.y,0.);
  if(t<.172||t>.496){o=vec4(coal,mirror);return;}
  vec3 sky=normalize(vec3(ray.x,abs(ray.y),ray.z));
  vec2 p=sky.xy;
  vec2 wind=vec2(-.17*t-.003*uTime,.31);
  float front=plasma(p*vec2(3.6,8.)+wind);
  float stormLight=storm();
  float veil=plasma(p*vec2(5.5,14.)+vec2(.54*front,1.8)+wind);
  float belly=p.y-.44+.26*front-.28*veil;
  float shadow=smoothstep(.013,.024,belly)+.79*smoothstep(.08,.095,belly);
  float tint=smoothstep(-.245,.335,p.x);
  vec3 skyLight=mix(vec3(.273,.395,.726),vec3(.594,.352,.698),tint);
  vec3 col=vec3(.069,.062,.167)+skyLight*(1.04-.469*shadow)*(.62+.45*veil);
  col+=vec3(.42,.7,.89)*sharp(belly,.009)*.128;
  col+=stormLight*vec3(.26,.47,.78)*(.29+.51*front)*sharp(p.x,.36);
  col+=vec3(.184,.21,.29)*sharp(p.y,.17);
  o=vec4(col,mirror);
}
`;

const CANAL = /* glsl */`
vec3 canal(vec2 uv,vec3 ray,vec3 city,float mirror){
  if(mirror<.99)return city;
  // Broken reflections in horizontal sweeps of paint. Cold mist sits
  // on the water between the two steep, soot-black quays.
  vec2 road=uEye.xz+ray.xz*uEye.y/max(.001,-ray.y);
  float nearWater=smoothstep(.022,.49,-ray.y);
  // Ripple a virtual image of the actual banks. Use smaller offsets
  // at grazing angles where the reflected towers are already compressed.
  vec2 w=road*vec2(.57,2.91);
  float chop=value(w+vec2(.12,-1.)*uTime-.7*t);
  float broad=value(w*.39+vec2(.62,-1.)*uTime*.38);
  float ripple=.63*chop+.37*broad-.5;
  float depth=smoothstep(.002,.075,-ray.y);
  vec2 offset=vec2(.023,.071)*ripple*(.22+nearWater)*depth;
  vec3 lamp=texture(uCity,uv+offset).rgb;
  vec3 under=texture(uCity,uv-.46*offset).rgb;
  vec3 reflection=mix(under,lamp,.7);
  vec3 deep=vec3(.042,.057,.129);
  vec3 water=deep+reflection*(.74-.24*nearWater+.13*ripple);
  // The violet sky colours the centre of the canal. Neon from the
  // shop windows and the signal lights breaks across it at the sides.
  float streak=exp(-sq((road.x+1.17*ripple)/1.32));
  float glint=smoothstep(.076,.312,ripple)*streak;
  float distance=smoothstep(18.,55.,road.y);
  water+=vec3(.391,.606,.979)*(.36*glint+.087*streak)*distance;
  // Catch the reflection of each live rail in broken strokes directly
  // below its bank until the lanterns take over at street level.
  float bank=abs(road.x)-3.57+.91*ripple;
  float strip=exp(-sq(bank*.96))*smoothstep(-.025,.32,ripple);
  water+=mix(ice,rose,step(0.,road.x))*strip*.43*(1.-smoothstep(25.,52.,road.y));
  water+=vec3(.293,.394,.671)*(.04+.215*smoothstep(.06,.39,ripple));
  water+=vec3(.622,.074,.163)*smoothstep(.099,.61,lamp.r-lamp.b)*(.8+.42*ripple);
  // The gate casts its shadow across the near water first. Lose the
  // bright ripples before the sill moves out below the camera.
  float shadow=smoothstep(67.,86.,uEye.z)*nearWater;
  water=mix(water,vec3(.082,.088,.19),shadow*.86);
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
  if(ray.y<0.)col=canal(uv,ray,col,layer.a);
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
  float age=u*mix(.071,.048,archive);
  float at=t-age;
  vec2 v=path(at,second);
  vec2 vel=path(at+.0008,second)-path(at-.0008,second);
  float speed=smoothstep(.00001,.00042,length(vel));
  vec2 normal=vec2(-vel.y,vel.x)/max(length(vel),.000001);
  float twist=47.*at+u*(4.+k*18.)+a*21.+.5*uTime;
  float spread=sin(PI*u*.77)*scale;
  float fan=(sin(twist)+.55*cos(3.*twist+u*7.))*k;
  v+=normal*fan*spread*.009*step(1.5,j);

  // Draw a pale core, a soft skirt and the fine strands. All feathers
  // and the very last spark travel along the same timed curves.
  vCross=float(gl_VertexID%2)*2.-1.;
  float w=strand==0?.003:strand==1?.019:mix(.0009,.002,k);
  float width=max(1.25/uPixels.y,w*(1.-.64*u)*sqrt(scale));
  v+=normal*width*vCross;
  vec3 tint=second?rose:ice;
  float intensity=strand==0?1.06:strand==1?.21:.04+.15*pow(a,3.);
  float tail=pow(1.-u,1.25)*smoothstep(${LIFT}-.006,${LIFT}+.015,at)*speed;
  tail*=(1.-smoothstep(.563,.639,t-.006*u))*(1.-.34*archive);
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

// Sparks from the copper give way to rain on the canal.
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
    float dist=age*(.064+.16*b*b)*mix(.14,1.,smoothstep(.21,.31,t));
    q=(gl_InstanceID%2==0?head.xy:head.zw)+dist*dir;
    travel=dir*(.001+dist*.041);
    on=sin(PI*age)*smoothstep(.018,.06,at);
    on*=1.-smoothstep(.18,.28,t);
    vLight=(gl_InstanceID%2==0?ice:rose)*on*(.059+.26*b);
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
// Keep the original indigo shadows and periwinkle wash. Give the
// midtones a little more exposure without lifting black or clipping
// the signs. Preserve some of the blue and scarlet in the metal.
float lightness(vec3 c){return dot(c,vec3(.25,.62,.13));}
vec3 pigment(vec3 color,float rough){
  float v=sat(lightness(color)+rough*.043-.008);
  float density=v+.126*v*(1.-v);
  vec3 indigo=vec3(.022,.018,.062);
  vec3 slate=vec3(.25,.288,.511);
  vec3 chalk=vec3(.733,.818,1.);
  vec3 base=mix(indigo,slate,smoothstep(.011,.355,density));
  base=mix(base,chalk,smoothstep(.285,.78,density));
  base=mix(base,vec3(1.,.934,.96),smoothstep(.78,1.,density));
  float neon=smoothstep(.027,.225,color.r-color.b);
  vec3 red=mix(vec3(.156,.035,.121),vec3(1.,.209,.225),smoothstep(.081,.825,color.r));
  red+=vec3(.17,.561,.363)*smoothstep(.187,.762,color.g);
  return mix(mix(base,color,.39),mix(red,color,.425),neon);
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
  // Reuse the four paint samples along the direction of travel at
  // the edges. Soften fast passing rails without smearing the subject.
  float ride=smoothstep(.211,.325,t)*(1.-smoothstep(.572,.632,t));
  vec2 radial=uv-.5;
  float near=ride*smoothstep(.14,.54,length(radial));
  vec2 across=vec2(1.13,.37)*stepSize;
  vec2 along=vec2(-.24,1.31)*stepSize;
  vec2 axis=radial/max(.14,length(radial));
  vec2 outer=across+radial*(.012*near)*dot(axis,normalize(across));
  vec2 inner=along+radial*(.009*near)*dot(axis,normalize(along));
  vec3 l=texture(uFilm,st-outer).rgb;
  vec3 r=texture(uFilm,st+outer).rgb;
  vec3 high=texture(uFilm,st+inner).rgb;
  vec3 low=texture(uFilm,st-inner).rgb;
  vec3 avg=(l+r+high+low)*.25;
  float contrast=lightness(avg)-lightness(center);
  float outline=smoothstep(.033,.177,contrast)*w*(1.-.74*near);
  vec3 raw=mix(center,avg,(.44-.18*lock+.23*near)*w);
  vec3 col=mix(raw,pigment(raw,rough),w*(1.-.31*lock));
  col=mix(col,vec3(.013,.011,.036),.69*outline);
  // Low mist diffuses the distant alley without bleaching the near
  // silhouettes. Warmer light leaks through doorways across the water.
  vec3 glow=bloom(uv);
  float air=textureLod(uGlow,uv,0.).a;
  float street=smoothstep(.14,.266,t)*(1.-smoothstep(.443,.507,t));
  float cave=smoothstep(.494,.551,t)*(1.-smoothstep(.67,.73,t));
  // Open up the street shadows. Roll this lift away with the last
  // reflections on the water so the tunnel keeps its depth.
  col+=.118*street*col*(1.-col);
  float mist=smoothstep(.27,.742,air+.044*rough);
  float belly=exp(-sq((q.y+.108+.21*(air-.41))/.23));
  float inward=1.-smoothstep(.088,.512,abs(uv.x-.49)+.12*(air-.5));
  float fog=w*(.038+(.178*street+.191*cave)*belly)*mist*(.24+.76*inward);
  vec3 gas=mix(vec3(.294,.378,.649),vec3(.576,.662,.913),inward);
  col=mix(col,gas,fog*(.57+.43*smoothstep(.025,.169,lightness(center))));
  // Let the exposure settle before the iris fills the frame.
  glow*=1.-.78*smoothstep(.532,.616,t);
  col+=w*glow*(.32+.19*mist-.187*lock);
  col+=vec3(.406,.052,.105)*glow.r*max(0.,glow.r-glow.b)*w;
  // Let a thin silver wash drift with the existing smoke. Leave the
  // electric cores clear and let the contrast return as the lens docks.
  float haze=w*(1.-lock)*(.041+.039*mist)*(.69+.31*inward);
  col=mix(col,mix(vec3(lightness(col)),gas,.58),haze);
  float approach=smoothstep(.012,.045,t)*(1.-smoothstep(.555,.625,t));
  if(approach>0.){
    float radius=mix(.017,.026,smoothstep(.156,.49,t))*sqrt(m);
    vec4 heads=sources(t);
    col+=glint(q-heads.xy,ice,radius)*approach;
    col+=glint(q-heads.zw,rose,radius)*approach;
  }
  float vignette=dot(uv-.5,uv-.5);
  float corner=smoothstep(.093,.452,vignette+.071*(air-.52));
  float soot=w*((.594-.21*lock)*vignette+.403*corner+.31*smoothstep(.84,.99,uv.y));
  col=mix(col,vec3(.01,.006,.032),min(.92,soot));
  float tooth=hash(floor(q*770.));
  col+=w*(rough*.028+(tooth-.5)*.028);
  if(t<${PLATE_END})col+=(1.-coating.a)*burnishedGlass(q,uWindow);
  o=vec4(col,1.);
}
`;
