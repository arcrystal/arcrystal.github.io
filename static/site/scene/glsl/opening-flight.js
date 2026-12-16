import { NOISE } from './common.js';

export const BASE=/* glsl */ `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform vec2 uView,uPixels;
uniform vec4 uLens,uAim;
uniform float P;
const float PI=3.14159265359;
const float TAU=6.28318530718;
${NOISE}
float bell(float x) { return exp(-x*x); }
float ramp(float a,float b) { return smoothstep(a,b,P); }
float side() { return min(uView.x,uView.y); }
vec2 clip(vec2 xy) { return 2.*xy*side()/uView*vec2(1.,-1.); }
// The point and the shaft use the very same moving local frame. The tip
// lands first. At the exit of the o the pen lifts and draws away to the
// right while the ink runs back from the tail of the flourish.
uniform vec4 uFrame,uPen,uSignature;
vec4 penFrame() {
  float seat=ramp(.351,.435), leave=ramp(.667,.716);
  vec2 grip=mix(uPen.xy,vec2(.5,-.136),ramp(.667,.679));
  float angle=mix(-.47,-.84,seat)-.038*sin(47.*P)-.42*(grip.y-.025)*seat-.16*leave;
  vec2 tip=mix(vec2(-.29,.18),grip,seat);
  tip.y-=.046*sin(seat*PI);
  tip+=leave*vec2(.6,-.52);
  float size=mix(.56,.115,seat)*(1.+.033*uPen.w+.22*leave+.36*grip.y*seat);
  return vec4(tip*uFrame.z,size*uFrame.z,angle);
}
vec2 tipSpace(vec2 q,vec4 pen) { return rot(-pen.w)*(q-pen.xy)/pen.z; }

// Layout in units of the short side. A letter sits inside the pocket,
// first filling the lens and then lifting out onto the real About page.
float pullBack() { return ramp(.764,.847); }
float liftNote() { return ramp(.85,.931); }
float openNote() { return ramp(.873,.936); }
float postSize() { return min(.89*uView.x,1.025*uView.y)/side(); }
float postAngle() { return -.088*pullBack()*(1.-liftNote()); }
vec4 inscription() {
  float pull=pullBack(), open=openNote(), lift=liftNote();
  // Approach the left edge only as the sheet itself widens. Separate
  // clocks for these two moves put the h off the page on wide displays.
  vec2 end=(uSignature.xy+.5*uSignature.zw-.5*uView)/side();
  vec2 at=rot(postAngle())*vec2(-.107*lift,-.174*pull)*postSize();
  at.y-=.052*sin(PI*lift)*postSize();
  float width=mix(uFrame.z,.529*postSize(),pull);
  return vec4(mix(at,end,open),mix(width,uSignature.z/side(),open),postAngle());
}
// A capillary front spreads through the paper from the curved underline.
float wick(vec2 local) {
  float x=local.x;
  float u=clamp(x,-.42,.46);
  float y=local.y-(.116-.159*u-.49*u*u*u);
  float time=(P-.757)*10.7;
  float distance=length(vec2(.94*max(0.,abs(x)-.41),.92*y));
  return time-distance-.19*x;
}
`;

export const STUDIO=BASE+/* glsl */ `
vec3 camera(vec3 point) {
  vec3 p=point-vec3(uAim.xy,0.);
  p.xz=vec2(dot(p.xz,vec2(uLens.z,-uLens.w)),dot(p.xz,uLens.wz));
  p.yz=rot(uAim.z)*p.yz;
  return vec3(rot(uAim.w)*p.xy,uLens.y-p.z);
}
vec4 project(vec3 v) {
  return vec4(clip(uLens.x*v.xy+uFrame.xy*v.z),1.002*v.z-.04,v.z);
}

// These cubic segments reproduce the three runs of the centreline
// in data/reel.svg. The centre of the print is the origin, in units of 218.
float label(float x) {
  x*=218.;
  return (-32.-84.*smoothstep(-240.,-96.,x)+74.*smoothstep(-96.,96.,x)
               -84.*smoothstep(96.,240.,x))/218.;
}
vec3 pigment(float band) {
  const vec3 palette[6]=vec3[6](
    vec3(239,71,40),vec3(255,140,48),vec3(255,207,84),
    vec3(255,241,206),vec3(122,208,189),vec3(35,135,140));
  return palette[clamp(int(band),0,5)]/255.;
}
// Material coordinates on the cloth. The same surface is evaluated
// for the solid sheets, the loose threads and the glints on their ends.
vec3 cloth(float x,float band,float s) {
  float lane=band-2.5;
  float lift=ramp(.085,.18);
  float travel=ramp(.127,.332);
  float drift=x+.4-1.56*travel;
  // Keep the broad faces just clear of each other at the tightest bend.
  float phase=3.72*drift+.18*lane;
  float twist=1.52*sin(2.72*drift+.133*lane)+.97*travel+.144*lane;
  vec2 crossSection=rot(twist)*vec2(lane*(.188+.067*travel),.08*sin(phase+lane));
  float fold=5.7*x-25.*P+.53*lane;
  float breadth=.175+.057*travel;
  float pleat=sin(6.28*s+.79*sin(phase+.33*lane))+.27*sin(15.7*s+fold);
  vec2 hem=rot(twist+.71*sin(phase+lane*.41))*
     vec2(s*breadth,.011*pleat+.078*s*s*cos(fold));
  vec2 wave=vec2(.269*sin(phase)+.081*cos(fold),.196*cos(phase)+.047*sin(fold));
  vec2 bent=crossSection+wave+hem;
  float printed=label(x)+(lane+s)*26./218.;
  float curl=.057*cos(fold)*s+.061*sin(phase+.38*lane);
  return vec3(x+curl*lift,mix(printed,bent.x-.24*(1.-travel),lift),bent.y*lift);
}
// Pair each cloth edge with the next band around the glass shaft.
// Raised ribs and a swelling grip catch separate moving reflections.
float gather(float x,float band) {
  return smoothstep(.266,.391,P-.012*x-.00055*band);
}
vec3 wind(vec3 original,float x,float band,float s) {
  float t=gather(x,band);
  if(t<=0.) return original;
  vec4 pen=penFrame();
  float u=(x+3.)/6.;
  float birth=ramp(.347,.386);
  // Let the far end stream through the grip as the camera backs out.
  // Projecting the full pen length during the macro pass whips the
  // closest folds across the field before the eye can follow them.
  float l=mix(.004,1.,birth)+mix(3.45,7.5,ramp(.328,.43))*u;
  float a=(band+s)*TAU/6.+2.24*l-3.8*t+5.*P;
  float r=.171+.101*bell((l-1.57)*2.1)+.049*bell((l-3.9)*.91);
  r*=sqrt(max(0.,1.-u*u*u));
  r*=smoothstep(0.,.859,l);
  r*=.963+.046*cos(s*TAU);
  float flare=sin(PI*t)*smoothstep(0.,.23,u);
  float depth=max(.2,uLens.y-pen.z*r*sin(a));
  vec2 groove=vec2(l,r*cos(a));
  groove.y+=flare*(.126*sin(3.7*x+.53*band)+.139*(band-2.5));
  vec2 p=pen.xy+rot(pen.w)*groove*pen.z;
  // Stay in camera space during gathering to keep depth order through
  // every crossing. The metal tip takes over at the end of the twist.
  vec3 glass=vec3(p*depth/uLens.x,depth);
  // Ease the tight folds back under tension. The material takes a
  // broad, winding path to the grip instead of crossing its own edges.
  float tension=ramp(.28,.336);
  float phi=1.86*x+.242*band-11.*(P-.313);
  vec3 spread=camera(vec3(x,.32*sin(phi)+.147*(band-2.5+s),.35*cos(phi)));
  original=mix(original,spread,tension);
  // Gather the free ends into one point before extruding the nib. Taper
  // on the way in so a square, cut length of silk is never exposed.
  float closing=ramp(.278,.342)*(1.-smoothstep(.043,.59,u));
  return mix(original,glass,mix(t,1.,closing));
}
`;
