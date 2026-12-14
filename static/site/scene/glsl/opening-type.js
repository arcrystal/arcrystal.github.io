import { STUDIO, BASE } from './opening-flight.js';

// The gilding on the pen lifts off as tiny pieces of leaf. Each one
// carries a source position on hello and a destination on the measured
// About Me glyphs. Nothing is integrated in time.
const TYPE=STUDIO+/* glsl */ `
uniform vec4 uHeading;
float pressTime(){return ramp(.884,.94);}
vec4 headingBox(){
  float large=min(.767*uView.x,1.188*uView.y);
  vec2 extent=vec2(large,large*uHeading.w/uHeading.z);
  vec2 centre=.5*uView-vec2(0.,.068*side());
  return mix(vec4(centre-.5*extent,extent),uHeading,pressTime());
}
`;
export const TYPE_VS=TYPE+/* glsl */ `
uniform sampler2D uType,uPaths;
uniform float uRelief;
out vec2 vUV;
flat out vec4 vDye;
flat out float vFoil;
flat out vec2 vLens;

void main(){
  int i=gl_InstanceID;
  ivec2 size=textureSize(uType,0);
  float r=(float(i)+.5)/float(size.x*size.y);
  vec4 grain=texelFetch(uType,ivec2(i%size.x,i/size.x),0);
  vec2 rnd=grain.zw;
  vec2 seed=hash2(vec2(float(i),37.8));
  int count=textureSize(uPaths,0).x;
  int rank=min(count-1,int(r*float(count)));
  int stroke=int(texelFetch(uPaths,ivec2(rank,1),0).y);
  vec4 a=texelFetch(uPaths,ivec2(stroke,0),0);
  vec4 b=texelFetch(uPaths,ivec2(min(stroke+1,count-1),0),0);
  if(a.w+b.w==0.) b=a;
  vec4 pen=mix(a,b,seed.x);
  vec2 source=(pen.xy+.009*pen.w*(2.*seed.y-1.)*vec2(-sin(pen.z),cos(pen.z)))
              *uFrame.z*(1.-.082*ramp(.708,.824));
  float launch=.757+.029*r+.011*rnd.y;
  float land=.846+.026*r+.013*rnd.x;
  float age=clamp((P-launch)/(land-launch),0.,1.);
  float t=smoothstep(0.,1.,age);
  float air=sin(PI*t);
  float press=pressTime();
  vec4 box=headingBox();
  vec2 goal=(box.xy+box.zw*grain.xy-.5*uView)/side();
  // A rolling cross section blows the suspended pigment towards the
  // camera, then fans out across the type. Leave a few sparks in its wake.
  float phase=TAU*r-4.3*age;
  float turn=phase*1.79+1.32*rnd.x+.68*sin(phase);
  float stray=pow(seed.y,7.);
  float radius=.034+.105*rnd.y+.29*stray;
  float depth=air*(radius*cos(turn)+.12*sin(2.*phase));
  vec2 q=mix(source,goal,t);
  vec2 curl=vec2(.162*cos(phase)-.07,.22*sin(phase)-.07);
  curl+=vec2(.78*cos(turn),sin(turn))*radius;
  curl+=stray*vec2(.19*cos(32.*seed.x),.35*sin(62.*seed.x));
  q+=air*curl*vec2(min(uView.x/side(),1.26),min(uView.y/side(),1.72));
  q/=1.-.89*depth;

  float angle=rnd.x*TAU+age*(6.+8.*seed.x);
  float tilt=sin(angle+1.25*phase);
  float blink=bell(7.*(tilt-.58));
  float flash=bell(16.*(age-.54))*blink;
  float coat=smoothstep(.67,.99,age);
  float beam=bell(8.*(grain.x-(P-.852)*15.));
  float paper=smoothstep(.38,.68,exposure(.5+q*side()/uView));
  vec3 dye=mix(vec3(.09,.46,1.),vec3(.99,.15,.53),smoothstep(.08,.72,r));
  dye=mix(dye,vec3(1.,.57,.072),smoothstep(.44,.83,r));
  vec3 gilt=mix(vec3(.98,.42,.081),vec3(1.,.92,.71),rnd.x*.82+.28*blink);
  vec3 c=mix(dye,gilt,.18+.82*coat);
  c*=.55+.65*rnd.y+.36*blink;
  c+=vec3(1.,.81,.53)*(.67*flash+.53*beam*coat);
  c=mix(c,vec3(.078,.078,.086)+gilt*.32*(1.-press),paper);
  float opacity=smoothstep(.0,.101,age)*(1.-ramp(.94,.962));
  opacity*=1.-uRelief*smoothstep(.849,.869,P-.024*grain.x);
  float px=uView.x/uPixels.x/side();
  float point=box.z/side()/sqrt(float(size.x*size.y));
  float scale=1./(1.-.89*depth);
  float rad=mix((.00076+.00128*seed.x+air*stray*.003)*scale,.34*point,coat);
  vec2 corners=vec2(float(gl_VertexID%2),float(gl_VertexID/2))*2.-1.;
  vec2 shape=vec2(1.+air*(.61+1.1*flash),1.-.63*air*abs(tilt));
  // Let a few near-flying flecks cross the focal plane. Spread their
  // light over the aperture, and recover crisp edges on approach.
  float blur=smoothstep(.135,.411,abs(depth));
  shape=mix(shape,vec2(1.),blur);
  float w=max(.85*px,rad)*(1.+2.55*blur);
  gl_Position=vec4(clip(q+rot(angle)*(corners*shape*w)),0.,1.);
  vUV=corners;
  vFoil=coat;
  vLens=vec2(flash,blur);
  vDye=vec4(c,opacity*min(1.,rad/px*1.55)/(1.+7.2*blur*blur));
}
`;
export const TYPE_FS=BASE+/* glsl */ `
in vec2 vUV;
flat in vec4 vDye;
flat in float vFoil;
flat in vec2 vLens;
out vec4 color;
void main(){
  float edge=length(vUV);
  float blur=vLens.y;
  float coverage=1.-smoothstep(.53-.33*blur,1.,edge);
  coverage+=blur*.22*bell((edge-.772)*11.);
  float ink=coverage*vDye.a;
  color=vec4(ink*vDye.rgb*(.9+.12*vFoil+.72*vLens.x),ink*mix(.52,1.,vFoil));
}
`;

// Resolve the same type at subpixel precision. Its distance field gives
// a narrow rolled edge and a signed emboss as the light overtakes it.
export const FOIL_VS=TYPE+/* glsl */ `
out vec2 vUV;
void main(){
  vec4 box=headingBox();
  vUV=vec2(float(gl_VertexID%2),float(gl_VertexID/2));
  gl_Position=vec4(clip((box.xy+vUV*box.zw-.5*uView)/side()),0.,1.);
}
`;
export const FOIL_FS=BASE+/* glsl */ `
in vec2 vUV;
out vec4 color;
uniform sampler2D uDie;
float dist(vec2 st) {return (texture(uDie,st).r*255.-128.)*.125;}
void main(){
  vec2 st=vUV;
  vec2 texel=1./vec2(textureSize(uDie,0));
  float d=dist(st);
  float aa=max(.53,length(fwidth(st)/texel)*.73);
  float reveal=P-.024*st.x;
  // Keep solid ink under the link until it is opaque. Fading both
  // layers together would expose the paper through the letters.
  float rest=1.-ramp(.956,.964);
  float appear=smoothstep(.846,.862,reveal);
  if(d < -13. || appear<=0. || rest<=0.) discard;
  vec2 screen=vec2(gl_FragCoord.x/uPixels.x,1.-gl_FragCoord.y/uPixels.y);
  float e=exposure(screen);
  float paper=smoothstep(.324,.495,e);
  float shadow=bell((d-1.)*.18);
  float grain=noise(st*vec2(277.,826.));
  float front=bell((reveal-.853)*139.);
  vec2 grad=vec2(dist(st+vec2(texel.x,0.))-dist(st-vec2(texel.x,0.)),
                 dist(st+vec2(0.,texel.y))-dist(st-vec2(0.,texel.y)))*.5;
  vec3 normal=normalize(vec3(-grad*bell((d-.2)*.24),.53));
  float rim=dot(normal,vec3(-.62,-.68,.37));
  float l=st.x+.152*st.y-.043*sin(6.*st.y+st.x*1.63)-12.*(P-.841);
  float shine=bell(13.*(l-.19))+.48*bell(42.*(l-.1));
  float mirror=.54+.24*cos(9.8*l)+.22*cos(16.5*st.y+2.1*sin(st.x*3.)-59.*P);
  vec3 metal=mix(vec3(.78,.233,.055),vec3(1.,.86,.52),mirror);
  metal=mix(metal,vec3(.9,.64,.89),.32*bell((l+.17)*7.));
  metal*=.77+.4*rim+.119*(grain-.5);
  metal+=vec3(1.,.87,.58)*(.63*shine+.53*front+.59*bell((d-.75)*.74));
  float burn=bell((e-.407)*8.);
  vec3 c=mix(metal,vec3(.078,.078,.086),paper);
  c+=vec3(.47,.25,.064)*burn*shadow;
  float alpha=smoothstep(-aa*.62,aa*.62,d);
  float hot=(.085+.14*front+.18*shine)*(1.-paper);
  vec3 halo=vec3(1.,.57,.14)*hot*shadow;
  float emboss=(.12*paper+.51*burn)*shadow*(1.-ramp(.919,.944));
  color=vec4((c*alpha+halo)*appear*rest,(alpha+emboss*(1.-alpha))*appear*rest);
}
`;
