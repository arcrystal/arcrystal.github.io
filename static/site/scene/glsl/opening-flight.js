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
// These cubic segments reproduce the three runs of the centreline
// in data/reel.svg. The centre of the print is the origin, in units of 218.
float label(float x) {
  x*=218.;
  return (-32.-84.*smoothstep(-240.,-96.,x)+74.*smoothstep(-96.,96.,x)
               -84.*smoothstep(96.,240.,x))/218.;
}
// The point and the shaft use the very same moving local frame. The tip
// lands first. At the exit of the o the pen lifts and draws away to the
// right while the ink runs back from the tail of the flourish.
uniform vec4 uFrame,uPen,uSignature;
vec4 penFrame() {
  float seat=ramp(.351,.435), leave=ramp(.667,.716);
  vec2 grip=mix(uPen.xy,vec2(.5,-.136),ramp(.667,.679));
  float angle=mix(-.47,-.84,seat)-.038*sin(47.*P)-.42*(grip.y-.025)*seat-.16*leave;
  float drawIn=1.-ramp(.262,.373);
  angle+=.19*drawIn;
  vec2 tip=mix(vec2(-.29,.18),grip,seat)+vec2(-.061,.078)*drawIn;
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
  // Let the long tails stream out past the sides of the frame. A bend
  // of finite extent keeps the near tail from crossing the lens.
  float bent=1.18*tanh(p.x/1.18);
  p.xz+=vec2((uLens.z-1.)*bent-uLens.w*p.z,uLens.w*bent+(uLens.z-1.)*p.z);
  p.yz=rot(uAim.z)*p.yz;
  return vec3(rot(uAim.w)*p.xy,uLens.y-p.z);
}
vec4 project(vec3 v) {
  return vec4(clip(uLens.x*v.xy+uFrame.xy*v.z),1.002*v.z-.04,v.z);
}

vec3 pigment(float band) {
  const vec3 palette[6]=vec3[6](
    vec3(239,71,40),vec3(255,140,48),vec3(255,207,84),
    vec3(255,241,206),vec3(122,208,189),vec3(35,135,140));
  return palette[clamp(int(band),0,5)]/255.;
}
// The red and sea-green corners curl up first, at opposite ends.
float releaseLength(float x,float band) {
  float delay=.003*mix(5.-band,band,step(x,0.));
  // Once out of sight, unroll the full length. Both ends of the
  // mesh will be visible again when the pen lifts off the page.
  return 2.46*ramp(.085+delay,.183+delay)+ramp(.149,.194);
}
// Run a single loop of fabric through the frame. The six centre lines
// share a spine but bank on different radii. The x component of the
// tangent stays positive, even when the loop crosses itself on screen.
vec3 cloth(float x,float band,float s) {
  float lane=band-2.5;
  float printed=label(x)+(lane+s)*26./218.;
  float lift=smoothstep(.085,.176+.003*lane+.008*x,P);
  // The lower edge takes the bend first. Spread the crests along
  // the reel so they never all turn edge on at the same time.
  float fan=ramp(.106,.162)*(1.-ramp(.162,.236));
  float loop=smoothstep(.125,.224,P+.0056*lane*fan)*(1.-ramp(.221,.348));
  float travel=ramp(.111,.37);
  float ax=mix(1.06,.68,loop);
  // Concentrate the bend at the moving crest and let the long
  // tails stream away. rate is the derivative of a with respect to x.
  float stepX=tanh(.65*x+.289-.88*travel);
  float a=3.71*stepX+.12*x+.085-.31*travel;
  float rate=(3.71*.65)*(1.-stepX*stepX)+.12;
  float r=.181+.558*loop;
  vec2 yz=r*vec2(-cos(a),sin(a));
  float sway=2.48*x-16.*P;
  yz+=vec2(.069*sin(sway),.049*cos(sway))*(1.-loop);
  float tails=sign(x)*max(0.,abs(x)-1.57);
  // Keep a diagonal bias as the leading fold turns edge on.
  float drift=-.265*fan;
  yz.x+=drift*yz.y;
  vec3 centre=vec3(ax*x+.89*tails*abs(tails)+.146*lane*fan,yz);
  centre.y-=.23*(1.-ramp(.148,.232));
  // Carry a flat width vector around the bend without flipping when
  // it passes the eye. Rotate the two edges about the local tangent.
  vec2 slope=vec2(.069*cos(sway),-.049*sin(sway))*2.48*(1.-loop);
  float bank=.21+.79*ramp(.149,.224);
  slope+=r*rate*vec2(sin(a),cos(a));
  slope.x+=drift*slope.y;
  vec3 t=normalize(vec3(ax+1.78*abs(tails),bank*slope));
  float twist=-a*.77*loop+(.71+.38*loop)*sin(1.69*x-6.5*travel+.55)+.46*travel;
  float wave=3.94*x-27.*P+.46*lane;
  float gap=.167+.016*cos(1.9*x-8.6*travel)-.021*loop;
  float width=.148+.009*sin(wave+.41)-.027*loop;
  float curl=.041*sin(wave)+.015*sin(1.83*wave);
  float pleat=.009*cos(s*TAU+.71*wave)+.002*sin(15.*s-wave);
  vec2 delta=vec2(lane*gap,.047*sin(1.27*lane+.62*wave));
  delta+=rot(.37*sin(wave)+.08*lane)*vec2(width*s,curl*s*s+pleat);
  delta=rot(twist)*delta;
  vec3 v=vec3(0.,delta)-vec3(1.+t.x,t.yz)*(dot(t.yz,delta)/(1.+t.x));
  // Draw the six free ends together before they come back into
  // view. Their common point then pulls the rest of the cloth taut.
  float taper=ramp(.19,.266)*(1.-smoothstep(-3.,-2.13,x));
  vec3 silk=centre+v*(1.-.994*taper);
  vec3 p=mix(vec3(x,printed,0.),silk,lift);
  if(P<.176) {
    // A rounded lip travels with each free end. Leave the
    // centre of the reel in register as the ends turn up to the light.
    float run=releaseLength(x,band);
    float d=abs(x)-sqrt(max(.11,1.-printed*printed))-run;
    float spring=smoothstep(0.,.38,run)*(1.-ramp(.132,.176));
    float lip=bell(3.3*(d+.04));
    p.z+=spring*(.21*lip+.045*bell(2.2*(d+.54)));
    p.y+=spring*lip*(.153*sign(x)-.081*s);
    p.x-=spring*lip*sign(x)*.087;
  }
  return p;
}

float glintPosition() { return 1.56-4.56*ramp(.19,.33); }

// The binding travels outwards from the nib. The last, loose
// section still has room to turn while the grip is already glass.
float gather(float x,float band) {
  return smoothstep(.23,.382,P-.007*x-.0022*(band-2.5)*smoothstep(-3.,-1.96,x));
}
vec3 wind(vec3 original,float x,float band,float s) {
  if(P<=.209) return original;
  float t=gather(x,band);
  vec4 pen=penFrame();
  float u=(x+3.)/6.;
  float birth=ramp(.347,.386);
  float l=mix(.015,1.,birth)+mix(3.45,7.5,ramp(.328,.43))*u;
  float a=(band+s)*TAU/6.+2.24*l-3.8*t+5.*P-.98*(1.-ramp(.254,.376));
  float r=.171+.101*bell((l-1.57)*2.1)+.049*bell((l-3.9)*.91);
  r*=sqrt(max(0.,1.-u*u*u));
  r*=smoothstep(0.,.859,l);
  r*=.963+.046*cos(s*TAU);
  float depth=max(.2,uLens.y-pen.z*r*sin(a));
  vec2 p=pen.xy+rot(pen.w)*vec2(l,r*cos(a))*pen.z;
  vec3 glass=vec3(p*depth/uLens.x,depth);
  float point=1.-smoothstep(.0,.46,u);
  float bind=ramp(.213,.326)*point;
  return mix(original,glass,mix(t,1.,bind));
}
`;
