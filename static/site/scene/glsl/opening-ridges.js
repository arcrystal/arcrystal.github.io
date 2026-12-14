import { NOISE } from './common.js';

const BASE=/* glsl */ `#version 300 es
precision highp float;
precision highp sampler2D;
uniform vec2 uView,uPixels;
uniform vec4 uLens,uAim;
uniform float P;
const float PI=3.14159265359;
const float TAU=6.28318530718;
${NOISE}
float pulse(float x) { return exp(-x*x); }
vec3 projectLake(vec3 p) {
  vec2 xy=rot(uAim.z)*p.xy;
  float distance=max(.065,uLens.y-dot(vec2(xy.y,p.z),uLens.wz));
  float scale=uLens.x/distance;
  vec2 q=rot(uAim.w)*vec2(xy.x,xy.y*uLens.z-uLens.w*p.z);
  return vec3(uAim.xy+q*scale,scale);
}
`;

// One triangle strip per length of engraving. The whole path is projected
// before the perpendicular is taken, so even the steepest faces keep an
// antialiased silhouette. The second pass turns the halo into a cast shadow
// when the recording surface comes up behind the liquid.
export const RIDGE_VS=BASE+/* glsl */ `
uniform sampler2D uPaths,uMarks;
uniform vec4 uStrip;
uniform float uHalo;
out vec4 vCut,vState,vStone;
flat out float vAlpha;

vec3 pathPoint(int j,float t,float lift,vec4 mark,out vec4 samplePoint) {
  int i=gl_InstanceID;
  samplePoint=texelFetch(uPaths,ivec2(j,i),0);
  vec2 p=samplePoint.xy;
  float r=length(p);
  float age=(P-.413)*5.68-r;
  float live=1.-smoothstep(.586,.717,P);
  // A travelling ridge and its decaying train, lifted into a standing
  // corrugation as the trailing capillary waves come to rest.
  float crest=pulse((age-.136)*6.8);
  float wave=sin(24.*age+4.*p.y)*exp(-max(age,0.)*2.8);
  float z=(.065*crest+.021*wave+.023)*smoothstep(.0,.125,age);
  z+=.046*live*sin(10.*p.x+5.*p.y+P*36.)*sin(p.y*6.-P*24.);
  z+=.036*(1.-samplePoint.w);
  z*=live*smoothstep(-.035,.105,age);
  vec3 at=projectLake(vec3(p,z));
  if(lift<=0.) return at;
  float id=(float(i)+.5)/float(textureSize(uMarks,0).x);
  float side=min(uView.x,uView.y);
  vec2 land=(uStrip.xy+uStrip.zw*(mark.xy+mark.zw*vec2(.5,t))-.5*uView)/side;

  // Open the fan across the page before drawing the ends together.
  // The second wave carries each line down to its measured date.
  vec2 unfold=vec2(smoothstep(.0,.36,lift),smoothstep(.106,.487,lift));
  float collect=smoothstep(.49,1.,lift);
  float phase=id*8.7-29.*(P-.849);
  float high=.154+.12*(.5+.5*cos(phase+1.1));
  float scale=min(1.,side/uView.y*1.52);
  float sway=.046*(.5+cos(phase*.56))*(t-.5)+.015*sin(PI*t);
  vec2 ribbon=vec2((id-.5)*.81+.035+sway,
    .033+scale*(.083*sin(phase)+(t-.5)*high));
  ribbon*=uView/side;
  at.xy=mix(mix(at.xy,ribbon,unfold),land,collect);
  return at;
}
void main() {
  int i=gl_InstanceID, last=textureSize(uPaths,0).x-1;
  float id=(float(i)+.5)/float(textureSize(uMarks,0).x);
  float seed=hash(vec2(float(i),1.52));
  vec4 mark=texelFetch(uMarks,ivec2(i,0),0);
  float delay=.017*id;
  float lift=clamp((P-.779-delay)/(.132+.042*id),0.,1.);
  int j=gl_VertexID/2;
  float side=min(uView.x,uView.y);
  float t=float(j)/float(last);
  vec4 src,unused;
  vec3 a=pathPoint(max(0,j-1),max(0.,t-1./float(last)),lift,mark,unused);
  vec3 b=pathPoint(min(last,j+1),min(1.,t+1./float(last)),lift,mark,unused);
  vec3 at=pathPoint(j,t,lift,mark,src);
  vec2 d=b.xy-a.xy;
  vec2 normal=vec2(-d.y,d.x)/max(.000001,length(d));
  float age=(P-.413)*5.68-length(src.xy);
  float lit=smoothstep(-.023,.056,age);
  float width=.0092*at.z*src.z;
  width*=.39+.61*smoothstep(.528,.68,P);
  width*=.71+.29*smoothstep(0.,.024,min(t,1.-t));
  width=mix(width,.00106*uView.x/side,smoothstep(0.,.43,lift));
  width=mix(width,.5*mark.z*uStrip.z/side,smoothstep(.5,1.,lift));
  float aa=uView.x/uPixels.x/side;
  float halfSpan=mix(width+.65*aa,3.7*width+2.*aa,uHalo);
  float across=halfSpan*(2.*float(gl_VertexID%2)-1.);
  vec2 centre=at.xy;
  if(uHalo>.5) centre+=vec2(.004,.009)*smoothstep(.746,.816,P)*(1.-smoothstep(.3,.91,lift));
  vec2 pt=centre+across*normal;
  gl_Position=vec4(2.*pt*side/uView*vec2(1.,-1.),0.,1.);
  vCut=vec4(across,width,aa,t);
  vStone=vec4(src.xy,normal);
  vState=vec4(age,lit,lift,seed);
  vAlpha=mix(.55,1.,step(.82,mark.w));
}
`;
export const RIDGE_FS=BASE+/* glsl */ `
in vec4 vCut,vState,vStone;
flat in float vAlpha;
uniform float uHalo;
out vec4 color;
void main() {
  float age=vState.x, lit=vState.y, lift=vState.z;
  if(lit<=.001) discard;
  float t=vCut.w;
  vec2 p=vStone.xy;
  float u=vCut.x/max(1e-6,vCut.y);
  vec2 normal=vStone.zw;
  float sun=smoothstep(-.56,.51,p.y-.59*p.x+.21*sin(7.*p.x+5.*p.y+P*11.));
  float sweep=pulse((dot(p,vec2(.61,.49))-(P-.702)*10.)*5.);
  float flare=pulse((age-.074)*10.)+.48*pulse((age-.265)*16.);
  float glow=pulse((lift-.36)*6.);
  float wet=1.-smoothstep(.731,.755,P-.061*length(p));
  vec3 ice=mix(vec3(.153,.50,.72),vec3(.26,.91,1.),sun);
  vec3 fire=mix(vec3(1.,.33,.11),vec3(1.,.84,.38),sun);
  float angle=normal.x*normal.y;
  float copper=smoothstep(-.33,.37,p.x+.42*p.y+.2*sin(5.*p.y+7.*p.x-26.*P)+.29*angle);
  vec3 metal=mix(ice,fire,copper);
  metal=mix(metal,vec3(1.,.61,.22),min(1.,flare));
  if(uHalo>.5) {
    float halo=pulse(u*.54)*lit*(1.-smoothstep(.44,.96,lift));
    float k=(.121+.093*flare+.13*sweep)*wet;
    color=vec4(halo*k*metal,.123*(1.-wet)*halo*(1.-smoothstep(.28,.65,lift)));
    return;
  }
  float aa=vCut.z;
  vec2 edges=clamp(.5+(vCut.y+vec2(vCut.x,-vCut.x))/aa,0.,1.);
  float alpha=lit*max(0.,edges.x+edges.y-1.);
  float bead=.5+.5*sin(86.*t+vState.w*17.+4.*sin(22.*t));
  float reflection=.18+.33*abs(angle)+.30*pulse(2.4*u)+.54*pulse((abs(u)-.76)*6.);
  float hot=pow(abs(dot(normal,rot(P*8.+.6)*vec2(1.,0.))),7.);
  float streak=pulse((fract(t*.48+vState.w-P*3.)-.5)*12.);
  float close=1.-smoothstep(.532,.634,P);
  float thread=pow(max(0.,cos(18.*u)),9.);
  vec3 c=metal*(reflection+.41*hot+.33*streak+.12*bead);
  c*=mix(1.,.51+.37*thread,close);
  c+=vec3(.84,.94,1.)*(.29*sweep+.27*hot+.32*streak+.23*flare)*(.72+.26*bead);
  c+=metal*.13*smoothstep(.6,.72,P);
  c+=vec3(1.,.73,.28)*.17*flare;
  float silk=.5+.5*cos(7.6*p.x-2.*mix(p.y,t,smoothstep(.1,.46,lift))+31.*P);
  vec3 foil=mix(vec3(.165,.085,.078),vec3(.818,.301,.118),silk);
  foil+=vec3(.311,.202,.137)*pulse(3.*(u+.28))*(.54+hot*.62);
  c=mix(foil,c,wet)+glow*vec3(.274,.152,.028);
  float write=smoothstep(.56,.95,lift);
  c=mix(c,vec3(.078,.078,.086),write);
  alpha*=mix(1.,vAlpha,write)*(1.-smoothstep(.982,.999,P));
  color=vec4(c*alpha,alpha);
}
`;

// Each bead is launched once by the passing pressure front. A ring of
// short flights at the impact is followed by taller, finer beads at
// the crest. The release time, velocity and flight duration are seeded.
export const SPRAY_VS=BASE+/* glsl */ `
out vec2 vDisc;
flat out vec4 vTint;
void main() {
  float i=float(gl_InstanceID)+1.;
  vec2 h=hash2(vec2(i,8.7)),j=hash2(vec2(i,33.4)),k=hash2(vec2(i,64.23));
  float crown=step(.46,k.y);
  float r=mix(.028+.88*h.y,.03+.08*h.y,crown);
  float a=TAU*h.x;
  float dt=(P-.413)*5.68-r*.94-.037*j.y;
  float span=.24+.72*j.x;
  float t=dt/span;
  if(t<=0. || t>=1.) { gl_Position=vec4(2.,2.,0.,1.); return; }
  vec2 dir=vec2(cos(a),sin(a));
  float high=(.15+.20*crown)*span*span*(.55+.82*k.x);
  float z=high*4.*t*(1.-t);
  float travel=dt*(.22+.61*k.x);
  vec3 pos=vec3(dir*(r+travel),z);
  vec3 at=projectLake(pos);
  float side=min(uView.x,uView.y);
  float large=pow(k.y,16.);
  float radius=side*at.z*(.00045+.00185*j.y+.0037*large);
  vec2 disc=vec2(float(gl_VertexID%2),float(gl_VertexID/2))*2.-1.;
  float fade=smoothstep(0.,.12,t)*(1.-smoothstep(.67,1.,t));
  float hot=.48+.52*pow(.5+.5*sin(a*13.+t*18.),5.);
  vDisc=disc;
  vec3 tint=mix(vec3(.18,.68,1.),vec3(1.,.48,.13),smoothstep(-.5,.45,dir.x+.54*crown));
  vTint=vec4(tint,hot*fade*min(1.,radius*1.9)*(1.-smoothstep(.592,.738,P)));
  vec2 pt=at.xy*side+disc*min(side*.075,max(1.25,radius*3.2));
  gl_Position=vec4((2.*pt/uView)*vec2(1.,-1.),0.,1.);
}
`;
export const SPRAY_FS=BASE+/* glsl */ `
in vec2 vDisc;
flat in vec4 vTint;
out vec4 color;
void main() {
  float r=length(vDisc);
  vec2 d=vDisc+vec2(.09,.12);
  float core=1.-smoothstep(.0,.36,r);
  float gleam=exp(-dot(d,d)*110.);
  vec3 c=vTint.rgb*(.52*core+.28*exp(-r*4.1)+.64*pulse((r-.24)*17.))+vec3(1.,.96,.84)*gleam;
  color=vec4(c*vTint.w,0.);
}
`;
