import { NOISE } from './common.js';

const BASE=/* glsl */ `#version 300 es
precision highp float;
precision highp sampler2D;
precision highp sampler2DArray;
uniform float P;
uniform vec2 uView;
uniform sampler2DArray uFilm;
const float PI=3.14159265359;
const float TAU=6.28318530718;
${NOISE}
vec3 paper(vec2 px) {
  float g=noise(px*.9)*.6+noise(px*.23)*.4;
  return vec3(.957,.949,.933)*(.988+.024*(g-.5));
}
vec3 photograph(float index,vec2 uv,float lod) {
  return textureLod(uFilm,vec3(clamp(uv,0.,1.),index),lod).rgb;
}
vec2 printSize(){
  return vec2(218.,163.)*max(uView.x/218.,uView.y/163.)*1.055;
}
vec3 sunrise(vec2 xy) {
  vec2 uv=.5+(xy-.5*uView)/printSize();
  // Keep the tiny red sun in the middle as the mirrors fall away.
  uv+=vec2(.022,.028)*smoothstep(.642,.758,P);
  return photograph(5.,uv,0.);
}
`;

export const PRINT=BASE+/* glsl */ `
// DIAL_OPENING
uniform vec2 uPixels,uChoice;
uniform vec4 uReel;
uniform sampler2D uStock,uWindow;
out vec4 color;

float box(vec2 q,vec2 ext,float corner) {
  vec2 d=abs(q)-ext+corner;
  return length(max(d,0.))+min(max(d.x,d.y),0.)-corner;
}
vec3 reel(vec2 px) {
  vec2 q=rot(-uReel.w)*(px-uReel.xy)/uReel.z;
  float d=length(q);
  float aa=max(.1,uView.x/uPixels.x/uReel.z);
  float down=smoothstep(.055,.17,P-.023*length((px-uView*.5)/uView));
  vec3 desk=mix(paper(px),vec3(.082,.109,.126),down);
  float shadow=length(px-uReel.xy-vec2(11.,20.)*uReel.z)/uReel.z;
  desk*=1.-.22*(1.-smoothstep(475.,552.,shadow))-.19*(1.-smoothstep(482.,505.,shadow));
  if (d>502.) return desk;
  vec4 card=textureLod(uStock,q*.001+.5,log2(aa*1.8));
  vec3 ink=card.rgb;
  float seed=noise(q*.59)*.52+noise(q*.124)*.48;
  ink+=.053*(seed-.5)+.043*(hash(floor(px))-.5);
  ink*=1.-.12*down;
  float span=TAU/7.;
  float k=floor(mod(atan(q.x,-q.y),TAU)/span);
  vec2 slot=rot(-(k+.5)*span)*q+vec2(0.,373.5);
  float edge=box(slot,vec2(109.,81.5),3.);
  float preview=uChoice.y*float(abs(uChoice.x-k)<.5)*(1.-smoothstep(0.,.07,P));
  if (edge<aa) {
    vec2 uv=slot/vec2(218.,163.)+.5;
    vec3 image=photograph(k,uv,log2(aa*960./218.));
    if (preview>.001) image=mix(image,texture(uWindow,vec2(uv.x,1.-uv.y)).rgb,preview);
    float rim=1.-smoothstep(0.,5.,-edge);
    float gleam=exp(-abs(uv.x-.4*uv.y+1.22-2.9*smoothstep(.018,.174,P)) * 9.);
    image*=1.-.36*rim;
    image+=vec3(1.,.91,.75)*(.16*gleam+.035*preview);
    ink=mix(ink,image,1.-smoothstep(-aa,aa,edge));
  }
  ink+=vec3(.89,.31,.12)*preview*(1.-smoothstep(1.,4.,abs(edge-5.)));
  return mix(desk,ink,card.a);
}

// A continuous strip fed across two mirrors. Fold the *coordinates*
// before looking up the film so every edge, including the perforations,
// meets its own reflection instead of a second exposure.
vec3 mirrors(vec2 relative) {
  float t=smoothstep(.237,.709,P);
  float span=TAU/6.;
  float turn=.26+3.32*t+.33*sin(TAU*t);
  float radius=length(relative);
  float a=mod(atan(relative.y,relative.x)+turn,span)-.5*span;
  vec2 reflected=vec2(cos(a),abs(sin(a)))*radius;
  float magnify=.78+.23*cos(t*TAU*2.+.68);
  vec2 strip=rot(-1.17+.56*sin(t*TAU-1.14))*reflected*magnify;
  strip+=vec2(.58+.24*cos(t*TAU*1.7+.91),.48+3.12*t);
  vec2 cell=floor(strip);
  vec2 uv=fract(strip);
  float slot=mod(cell.y+cell.x,4.);
  float id=slot<.5?2.:slot<1.5?3.:slot<2.5?4.:5.;
  // A narrow rebate and the holes along its two edges.
  vec2 film=(uv-.5)/vec2(.887,.97);
  float edge=box(film,vec2(.5),.009);
  vec3 image=photograph(id,film+.5,0.);
  float leak=.085*exp(-abs(edge)*58.);
  float hole=box(vec2(.5-abs(uv.x-.5)-.027,(fract(uv.y*12.)-.5)/12.),vec2(.013,.022),.003);
  float aa=1.1/min(uPixels.x,uPixels.y);
  vec3 mount=mix(vec3(.051,.045,.042),vec3(1.,.938,.78),1.-smoothstep(-aa,aa,hole));
  mount+=vec3(.39,.118,.043)*(1.-smoothstep(.0006,.0028,abs(uv.y-.009)));
  image=mix(mount,image,1.-smoothstep(-aa,aa,edge));
  image+=vec3(1.,.31,.08)*leak;
  float line=radius*min(abs(a),.5*span-abs(a));
  float shine=.4+.6*pow(.5+.5*cos(19.*radius-33.*t),4.);
  image*=1.-.15*exp(-48.*line);
  image+=vec3(1.,.96,.86)*shine*.27*exp(-line*395.);
  return image;
}

vec3 project(vec2 px) {
  vec2 q=px-.5*uView;
  float side=min(uView.x,uView.y);
  float r=length(q);
  float a=atan(q.y,q.x);
  float reach=length(uView)*.58;
  float inwards=smoothstep(.267,.385,P);
  float outwards=smoothstep(.591,.729,P);
  float edge=r*cos(mod(a+1.8*P,TAU/6.)-PI/6.);
  float m=smoothstep(.267,.273,P)*smoothstep(-1.5,1.5,inwards*reach-edge)*(1.-smoothstep(-1.5,1.5,outwards*reach-edge)*smoothstep(.591,.596,P));
  vec3 image=vec3(0.);
  if (m<1.) {
    image=P<.49 ? photograph(2.,.5+q/printSize(),0.) : sunrise(px);
  }
  if (m>0.) {
    vec3 mirror=mirrors(q/side);
    if(m<1.) image=mix(image,mirror,m);
    else image=mirror;
  }
  float crease=min(abs(edge-inwards*reach),abs(edge-outwards*reach)+100.*(1.-smoothstep(.591,.604,P)));
  image+=vec3(.80,.55,.29)*exp(-crease*.53)*smoothstep(.249,.32,P)*(1.-smoothstep(.7,.732,P));
  return image;
}
void main() {
  vec2 px=vec2(gl_FragCoord.x,uPixels.y-gl_FragCoord.y)*uView/uPixels;
  vec3 c;
  if (P>=.735) c=paper(px);
  else {
    c=P<.267 ? reel(px) : project(px);
    float film=smoothstep(.154,.275,P);
    float grain=hash(gl_FragCoord.xy)-.5;
    c+=film*.04*grain;
    c*=1.-film*.21*dot(px/uView-.5,px/uView-.5);
  }
  color=vec4(c,1.);
}
`;

// At full aperture the image itself is 224 adjacent strips. Cut at the
// exact pixel boundaries of the print, turn each piece edge on, and let
// the strips land on the real data marks measured from the About band.
export const SLAT_VS=BASE+/* glsl */ `
uniform sampler2D uMarks;
uniform vec4 uStrip;
out vec2 vSource;
uniform vec2 uPixels;
out float vEdge;
flat out vec4 vTone;
void main() {
  int i=gl_InstanceID;
  float n=float(textureSize(uMarks,0).x);
  vec4 mark=texelFetch(uMarks,ivec2(i,0),0);
  vec2 corner=vec2(float(gl_VertexID%2),float(gl_VertexID/2));
  float u=(float(i)+.5)/n;
  vec2 source=vec2((float(i)+corner.x)/n,corner.y)*uView;
  float delay=.063*u+.004*sin(u*PI*4.);
  float t=smoothstep(.752+delay,.91+delay,P);
  float fan=sin(t*PI);
  float tilt=fan*(.17+.13*cos(7.*u));
  float close=smoothstep(.0,.72,t);
  float width=mix(uView.x/n,mark.z*uStrip.z,t);
  float height=mix(uView.y,mark.w*uStrip.w,close);
  float pivot=.51+.18*fan*sin(TAU*u+.8);
  vec2 centre=mix(vec2(u*uView.x,pivot*uView.y),uStrip.xy+uStrip.zw*(mark.xy+mark.zw*vec2(.5,pivot)),t);
  centre.y-=uView.y*.123*fan*(1.+.26*cos(18.*u));
  // Grow a single-pixel skirt as the blades separate. Integrating
  // coverage at both edges preserves even a subpixel line on a phone.
  float aa=uView.x/uPixels.x*smoothstep(0.,.07,t);
  float halfWidth=width*(.5-.215*fan);
  vEdge=(corner.x-.5)*(2.*halfWidth+aa);
  vec2 at=centre+rot(tilt)*vec2(vEdge,(corner.y-pivot)*height);
  vSource=source;
  vTone=vec4(t,halfWidth,max(.00001,aa),step(.82,mark.w));
  gl_Position=vec4((2.*at/uView-1.)*vec2(1.,-1.),0.,1.);
}
`;
export const SLAT_FS=BASE+/* glsl */ `
in vec2 vSource;
in float vEdge;
flat in vec4 vTone;
out vec4 color;
void main() {
  float t=vTone.x;
  vec3 c=sunrise(vSource);
  c+=.04*(hash(gl_FragCoord.xy)-.5);
  c*=1.-.21*dot(vSource/uView-.5,vSource/uView-.5);
  c=mix(c,vec3(.82,.222,.092),smoothstep(.06,.52,t));
  c=mix(c,vec3(.078,.078,.086),smoothstep(.49,1.,t));
  float alpha=mix(1.,mix(.55,1.,vTone.w),t)*(1.-smoothstep(.982,.999,P));
  vec2 coverage=clamp(.5+(vTone.y+vec2(vEdge,-vEdge))/vTone.z,0.,1.);
  alpha*=max(0.,coverage.x+coverage.y-1.);
  color=vec4(c*alpha,alpha);
}
`;
