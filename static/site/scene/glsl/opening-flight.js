import { NOISE } from './common.js';

export const BASE=/* glsl */ `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform vec2 uView,uPixels;
uniform vec4 uLens,uAim;
uniform float P;
uniform float uNight;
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
// The stock and lifted ink see one reflection in the coordinates of
// the original seal. It reaches the gold hem as the gap starts to open.
vec3 sealReflection(vec2 q) {
  float offset=dot(q,vec2(.87,.48))+392.-582.*ramp(.031,.151);
  float pane=bell(.0086*offset)+.44*bell(.044*(offset+52.));
  float bulb=bell(.027*offset)+.68*bell(.155*offset);
  float rim=bell(.044*(length(q)-484.));
  vec3 window=vec3(.58,.97,.946)*(.23*pane+.06*rim*pane);
  vec3 amber=vec3(1.,.604,.206)*(.34*bulb+.59*rim*bulb);
  return mix(window,amber,uNight)*ramp(.011,.067);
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
float shaftPosition(float x) { return 8.5*(x+3.)/6.; }
// Follow the lower gold hem under the glass, through the breather
// and into the slit. Both the brass and the silk use the same distance.
float glintPosition() {
  // Skim the teal fold while the loose end accelerates into glass.
  return .42-.99*ramp(.175,.248)-.34*ramp(.221,.282)-2.09*ramp(.268,.344);
}

vec3 camera(vec3 point) {
  vec3 p=point-vec3(uAim.xy,0.);
  p.xz=mat2(uLens.z,uLens.w,-uLens.w,uLens.z)*p.xz;
  p.yz=rot(uAim.z)*p.yz;
  return vec3(rot(uAim.w)*p.xy,uLens.y-p.z);
}
// Change from perspective to the writing plane while the full length
// of the pen is still outside the field of view.
vec3 handoff(vec3 wide,float shaft,vec2 section) {
  if(P<=.284) return wide;
  vec4 pen=penFrame();
  vec2 p=pen.xy+rot(pen.w)*vec2(shaft,section.x)*pen.z;
  float depth=uLens.y-pen.z*section.y;
  vec3 glass=vec3(p*depth/uLens.x,depth);
  return mix(wide,glass,ramp(.284,.339));
}
// The far lip is backlit. Carry the light with the pen point.
vec2 eyelet() {
  vec3 v=handoff(camera(vec3(-3.,0.,0.)),0.,vec2(0));
  return v.xy*uLens.x/max(.09,v.z);
}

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
vec4 project(vec3 v) {
  return vec4(clip(uLens.x*v.xy+uFrame.xy*v.z),1.002*v.z-.04,v.z);
}

vec3 pigment(float band) {
  const vec3 palette[6]=vec3[6](
    vec3(239,71,40),vec3(255,140,48),vec3(255,207,84),
    vec3(255,241,206),vec3(122,208,189),vec3(35,135,140));
  return palette[clamp(int(band),0,5)]/255.;
}
// The contact line travels the other way, locking one entire
// cross-section at a time as it moves from point to tail.
float contact(float x) {
  // Take up more slack around the broad grip, then zip up the tail.
  return .315+.054*smoothstep(-3.32,.18,x)+.005*(x+3.);
}
float gather(float x) {
  float landed=contact(x);
  return ramp(landed-.056,landed);
}
float shaftRadius(float shaft) {
  return .171+.101*bell((shaft-1.57)*2.1)+.049*bell((shaft-3.9)*.91);
}

// A ribbon is a sector of cloth. Their centre-facing edges form the
// open lips of the barrel. The other edges almost meet behind the lens
// first. Each section closes once, just after the camera clears it.
vec3 silkSurface(float x,float band,float s,vec2 air) {
  float lane=band-2.5;
  vec3 printed=vec3(x,label(x)+(lane+s)*26./218.,0.);
  if(P<=.099) return camera(printed);

  float shaft=shaftPosition(x);
  float u=shaft/8.5;
  float radius=shaftRadius(shaft)*sqrt(max(0.,1.-u*u*u))*smoothstep(0.,.859,shaft);
  float wind=(1.615*shaft-2.757)*smoothstep(.0,.94,shaft);
  float set=gather(x);
  float theta=(lane+s)*TAU/6.;
  vec3 wide=vec3(0.);
  vec2 narrow;
  if(P<max(.339,contact(x))) {
    float lift=ramp(.099,.177-.003*lane+.002*x);
    float curl=ramp(.137,.23);
    float neck=1.-smoothstep(-2.42,-1.13,x);
    float close=ramp(.285-.086*neck,.331-.063*neck);
    float wound=mix(close,set,smoothstep(-1.88,.54,x));
    float fold=ramp(.107,.167)*(1.-ramp(.164,.245));
    float wave=2.27*x-38.*P;
    float ripple=sin(wave+.58*lane);
    float crease=cos(wave*1.28-.8*lane);
    float arc=.205+.795*curl;
    float slit=(.27+.34*curl)*(1.-close);
    float width=mix(.67+.2*ripple,.88+.08*crease,curl);
    width=mix(width,1.,close);
    theta=arc*(sign(lane)*slit+(lane+s*width)*(PI-slit)/3.);
    // Ahead of the lens the loose silk has already wound around
    // the glass. Keep the two lips apart at the camera itself.
    float swing=(.64*x+.22*sin(3.2*x-52.*P))*(1.-smoothstep(-2.84,-.82,x));
    float spin=mix(swing*curl-.061*ripple*curl,wind,wound);
    float end=smoothstep(-3.,-1.55,x);
    float space=(.726+.058*crease+.054*ripple)*mix(1.,.45+.55*end,curl);
    float tip=smoothstep(-3.,-2.27,x);
    space*=1.-.19*(1.-tip)*ramp(.198,.279);
    float mouth=.126+.22*tip+.018*bell((shaft-.97)*8.5);
    space=mix(space,mix(.313,mouth,neck),close);
    space*=1.+.073*ramp(.169,.238)*(1.-close)*cos(5.*s+.76*wave+.86*lane);
    // Collapse the throat of the barrel first, before the remaining
    // bands leave the camera. Only a thin wedge remains at the tip.
    space*=1.-.69*(1.-tip)*ramp(.2,.285);
    space=mix(space,radius,set);
    vec2 rim=rot(spin)*vec2(sin(theta),cos(theta));
    rim.y-=1.-curl;
    vec2 edge=fold*vec2(.131*crease,.108*lane+.173*ripple);
    vec2 axis=vec2(.159*sin(wave)+.047*cos(1.7*wave),.095*cos(wave))*(1.-.81*curl);
    axis*=1.-close;
    axis.x-=.24*(1.-ramp(.126,.176));
    narrow=axis+edge+space*rim+air*(1.-close)*mix(.73,.58,curl);
    wide=camera(mix(printed,vec3(x,narrow),lift));
  } else {
    narrow=rot(wind)*vec2(sin(theta),cos(theta))*radius;
  }
  return handoff(wide,shaft,narrow);
}
`;
