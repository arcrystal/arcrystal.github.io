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
uniform vec4 uFrame,uPen,uRail;
vec4 penFrame() {
  float seat=ramp(.351,.435), leave=ramp(.667,.716);
  vec2 grip=mix(uPen.xy,vec2(.5,-.136),ramp(.667,.679));
  float angle=mix(-.47,-.84,seat)-.038*sin(47.*P)-.42*(grip.y-.025)*seat-.16*leave;
  float drawIn=1.-ramp(.249,.378);
  angle+=.37*drawIn;
  vec2 tip=mix(vec2(-.29,.18),grip,seat)+vec2(-.159,.03)*drawIn;
  tip.y-=.046*sin(seat*PI);
  tip+=leave*vec2(.6,-.52);
  float size=mix(.49,.109,seat)*(1.+.033*uPen.w+.22*leave+.36*grip.y*seat);
  return vec4(tip*uFrame.z,size*uFrame.z,angle);
}
vec2 tipSpace(vec2 q,vec4 pen) { return rot(-pen.w)*(q-pen.xy)/pen.z; }

// Travel down the sheet. Nothing scales or repositions the word into the
// heading. Only the last stroke stays in the shot.
vec4 inscription() {
  return vec4(0.,-.93*ramp(.771,.903)*uView.y/side(),uFrame.z,0.);
}
// Unit sheet coordinates, centred on the viewport. The height field is
// shared by the ink and paper, even as the two ends pass outside the frame.
float crossSheet(float x) {
  float z=ramp(.77,.857);
  float bow=.057*sin(PI*z);
  return mix(.123-.19*x,.039,z)-bow*sin(x*4.+.8-3.*z);
}
float settle() { return ramp(.801,.85); }
vec2 rail(float t) {
  vec2 wide=vec2((t-.5)*1.39,0.);
  wide.y=crossSheet(wide.x);
  vec2 end=(uRail.xy+uRail.zw*vec2(t,.6))/uView-.5;
  return mix(wide,end,settle())*uView/side();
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
// The glint meets the leading end just as it starts the nib. The
// tightening runs in the opposite direction, from the point to the tail.
float glintPosition() { return 1.56-4.56*ramp(.18,.308); }
float gather(float x,float band) {
  return smoothstep(.256,.318,P-.075*smoothstep(-3.32,.44,x)-.001*(band-2.5));
}
float shaftPosition(float x) { return 8.5*(x+3.)/6.; }
float shaftRadius(float shaft) {
  return .171+.101*bell((shaft-1.57)*2.1)+.049*bell((shaft-3.9)*.91);
}

// One cross-section through all six bands. Each sector is a shallow
// arc at first. By the time its edges meet it spans exactly 60 degrees
// of the grip. The loose yarns and flecks ride this same arc.
vec3 silkSurface(float x,float band,float s,vec2 air) {
  float lane=band-2.5;
  float printed=label(x)+(lane+s)*26./218.;
  vec3 flatPrint=vec3(x,printed,0.);
  if(P<=.099) return camera(flatPrint);
  float shaft=shaftPosition(x);
  float radius=shaftRadius(shaft);
  float u=shaft/8.5;
  radius*=sqrt(max(0.,1.-u*u*u));
  radius*=smoothstep(0.,.859,shaft)*(.963+.046*cos(s*TAU));

  // After closure, only the pen's local frame and rotation remain.
  float winding=shaft;
  vec2 orbit=vec2(0.);
  vec2 edge=vec2(0.);
  float set=1., end=1., pull=1., space=0.;
  vec2 centre=vec2(0.);
  vec3 wide=vec3(0.);
  if(P<.40) {
    float travel=ramp(.101,.341);
    float reach=1.-smoothstep(1.27,2.93,abs(x));
    float a=2.716*x+6.65*travel+4.025;
    float b=2.36*x+3.8*travel+.24*lane*reach;
    float swell=ramp(.108,.198);
    float width=.167-.105*swell+.026*cos(b);
    space=.205+.051*swell+.034*sin(a);
    centre=vec2(.226*sin(a)+.069*cos(b),.471*reach*cos(a*.76));
    centre.x-=.275*(1.-ramp(.112,.203));
    set=gather(x,band);
    end=smoothstep(-3.,-1.59,x);
    pull=smoothstep(.198,.325,P-.006*(x+1.3));
    vec2 fringe=vec2(.153*cos(a+.916*lane),.186*cos(b-.756*lane)-.032*lane)*reach;
    edge=(fringe+air)*(1.-set)*end;
    // Bending by q leaves the length of each sector constant. Keep
    // a tiny initial curvature so that the straight limit is finite.
    float q=-mix(.002,1.,smoothstep(.139,.285,P-.013*x));
    float fill=mix(width/space,1.,smoothstep(.163,.91,set));
    float theta=(lane+s*fill)*q*TAU/6.;
    orbit=vec2(sin(theta),1.-q*q-cos(theta))/q;
    winding=mix(1.5*tanh(shaft/1.5),shaft,ramp(.222,.325));
  } else {
    float theta=(lane+s)*TAU/6.;
    orbit=vec2(sin(theta),cos(theta));
  }
  float wind=mix(-.202,-3.724-3.35*P+1.738*winding,ramp(.149,.367));
  orbit=rot(wind)*orbit;

  if(pull<1.) {
    vec2 yz=orbit*space*6./TAU*end+edge;
    float lift=smoothstep(.099,.183+.003*lane+.002*x,P);
    wide=camera(mix(flatPrint,vec3(x,centre+yz),lift));
    if(pull<=0.) return wide;
  }
  vec4 pen=penFrame();
  vec2 narrow=orbit*mix(.313*end,radius,set)+edge;
  vec2 p=pen.xy+rot(pen.w)*vec2(shaft,narrow.x)*pen.z;
  float depth=uLens.y-pen.z*narrow.y;
  vec3 glass=vec3(p*depth/uLens.x,depth);
  return mix(wide,glass,pull);
}
`;
