// One drawing program for the contact shot, the homepage instrument and the
// larger telescope. Curves and grains are instanced without a simulation tick.
export const FIELD = /* glsl */ `
uniform vec4 spin;     // phase, observer, obliquity, bank
uniform vec4 birth;    // ignition, opening, close pass, pressure
uniform vec4 lens;     // projected centre, scale, illustration crop
uniform vec2 aperture;
const float core=.066;
mat3 axes(float phi) {
  vec2 c=vec2(cos(spin.w),sin(spin.w));
  vec3 east=vec3(c,0.);
  vec3 pole=vec3(c.y,-c.x,0.);
  vec3 north=pole*sin(spin.y)+vec3(0,0,cos(spin.y));
  vec3 up=vec3(0,0,sin(spin.y))-pole*cos(spin.y);
  vec3 side=up*cos(phi)+east*sin(phi);
  vec3 tangent=east*cos(phi)-up*sin(phi);
  return mat3(side*cos(spin.z)-north*sin(spin.z),tangent,
    side*sin(spin.z)+north*cos(spin.z));
}
// Dipolar at the star. Beyond the closed zone, field and plasma lag the
// pole that launched them. The swept paths have a finite travel time.
vec3 dipole(float t,float bearing,float reach,float turbulence) {
  float theta=.074+2.99359*t;
  float s=sin(theta), r=core+reach*s*s;
  float phi=spin.x-1.12*r*r;
  float a=bearing-.31*r+.044*sin(t*15.+bearing*2.-spin.x*2.)*r*turbulence;
  return axes(phi)*vec3(s*cos(a),s*sin(a),cos(theta))*r;
}
vec2 observe(vec3 p) {
  return p.xy/max(.28,1.-p.z*(.17+.31*birth.z));
}
`;

const vs = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
uniform vec2 viewport;
uniform int family;
uniform float steps;
uniform bool daylight;
out vec2 uv;
out vec3 light;
out vec2 delta;
flat out int kind;
const float pi=3.14159265, tau=6.28318531;
` + FIELD + /* glsl */ `
float hash(float i){
  uint x=uint(i+1.)*747796405u+2891336453u;
  uint v=((x>>((x>>28u)+4u))^x)*277803737u;
  return float((v>>22u)^v)*(1./4294967296.);
}
void place(vec2 d,float z){
  delta=d;
  vec2 at=(lens.xy+d)/viewport;
  gl_Position=vec4(2.*at.x-1.,1.-2.*at.y,clamp(-z*.193,-.95,.95),1.);
}
vec3 current(float t,float branch,vec4 n) {
  float r=.38+t*(1.62+1.36*n.x);
  float ripple=spin.x-2.84*r;
  float knot=floor(n.w*7.);
  float angle=ripple+branch+.91*(n.z-.5)+.32*sin(3.6*r+2.1*knot)+.064*sin(14.*r+n.z+2.*knot);
  float lift=.38*sin(angle-ripple+.45*sin(6.3*r-spin.x))+(.086+.24*r)*(n.y-.5);
  lift+=.093*sin(9.*r+n.x*3.+spin.x)+.094*cos(knot*1.3);
  // Corrugations along the tilted equatorial plane.
  mat3 m=axes(0.);
  vec3 vertical=m[2]*cos(spin.z)-m[0]*sin(spin.z);
  vec3 base=m[2]*sin(spin.z)+m[0]*cos(spin.z);
  return r*(base*cos(angle)+m[1]*sin(angle)+vertical*lift);
}
vec3 beam(float t,float signZ,vec4 n) {
  float r=core+t*(1.69+.44*n.z);
  float a=n.y*tau+.88*r+.24*sin(5.7*r-2.*spin.x);
  float width=(.008+r*(.031+.118*n.w))*(.89+.11*sin(12.*r-spin.x+n.x*5.));
  return axes(spin.x-.092*r)*vec3(width*n.x*vec2(cos(a),sin(a)),signZ*r);
}
void main(){
  float i=float(gl_InstanceID);
  float t=float(gl_VertexID/2)/steps;
  float side=1.-2.*float(gl_VertexID%2);
  float signZ=1.-2.*float(gl_InstanceID%2);
  float unit=lens.z, age=birth.y;
  vec4 n=vec4(hash(i),hash(i+17321.),hash(i+24200.),hash(i+56320.));
  float phase=spin.x;
  kind=family;
  uv=vec2(side,t);
  if(family==0||family==1||family==6){
    uv=vec2(side,2.*t-1.);
    light=axes(phase)[2];
    place(uv*unit*(family==0?core:family==6?2.:1.35),0.);
    return;
  }
  vec3 ice=vec3(.093,.67,1.), gold=vec3(1.,.455,.086);
  float hot=pow(.5+.5*cos(11.*n.y+phase*2.),5.);
  vec3 p, next;
  float width, gain;
  float dt=.002;
  if(family==2){
    // Staggered sheaves of loop filaments with travelling knots of light.
    float bundle=floor(i/12.);
    float a=bundle*2.4+.22*(n.y-.5);
    float reach=.22+.77*hash(bundle+271.)+.096*(n.z-.5);
    reach*=.4+.6*age;
    p=dipole(t,a,reach,n.x);
    next=dipole(t+dt,a,reach,n.x);
    float f=fract(t*signZ-phase/pi+n.x*.15+bundle*.27);
    float packet=exp(-abs(.5-f)*17.);
    float glow=step(.76,n.w);
    width=max(.88,unit*mix(.0039,.038,glow))*(.68+.77*n.y);
    gain=(.064+.199*n.z+.38*packet)*mix(1.,.215,glow);
    gain*=smoothstep(.035,.17,t)*(1.-smoothstep(.83,.965,t));
    light=mix(ice,gold,smoothstep(-.215,.215,cos(a)+.46*cos(t*pi)));
    light+=vec3(.14,.25,.24)*packet;
  }else if(family==3){
    float branch=signZ*1.571;
    p=current(t,branch,n);next=current(t+dt,branch,n);
    float striae=pow(.5+.5*cos(23.*t+phase+n.x*6.),3.);
    width=max(.92,unit*mix(.005,.134,pow(n.y,4.)))*(.53+t);
    gain=(.016+.065*n.x)*(1.+striae)*smoothstep(0.,.128,t)*pow(1.-t,1.73);
    gain*=smoothstep(.0,.63,age)*(.8+birth.z*.42);
    light=signZ>0.?vec3(.083,.63,.92):vec3(1.,.46,.112);
  }else if(family==4){
    p=beam(t,signZ,n);next=beam(t+dt,signZ,n);
    float b=pow(.5+.5*cos(t*26.-7.*phase+n.z*6.),4.);
    float haze=step(.78,n.w);
    width=max(1.1,unit*(.0027+t*.013+.091*haze)*(.62+n.y));
    gain=(.073+.19*b+.047*hot)*(1.-smoothstep(.04,1.,t));
    gain*=mix(1.,.21,haze)*smoothstep(.13,.59,age);
    light=mix(vec3(.19,.64,1.),vec3(.54,1.,1.),n.y);
    if(signZ<0.)light=mix(light,vec3(.8,.54,.23),.38);
  }else{
    float drift=fract(n.w+phase/tau*(1.+step(.66,n.z)));
    float r=.193+drift*(1.1+2.25*n.y);
    float a=6.283*n.x-.68*r+sin(n.y*60.)*.15;
    float z=n.z*2.-1.;
    vec3 d=normalize(vec3(cos(a),sin(a),z));
    p=axes(phase-1.43*r)*d*r;
    next=axes(phase-1.43*r+.013)*d*(r+.002);
    if (n.w>.68){
      p=current(drift,signZ*1.571,n);
      next=current(drift+.001,signZ*1.571,n);
    }
    float pin=pow(n.z,13.)*hot;
    width=max(.60,unit*.0022)*(.6+n.x+pin);
    gain=(.32+1.24*n.x+pin)*smoothstep(0.,.17,drift)*(1.-smoothstep(.34,1.,drift));
    light=mix(ice,gold,smoothstep(.18,.62,cos(a)));
    light+=pin;
  }
  vec2 xy=observe(p), dp=observe(next)-xy;
  vec2 dir=dp*inversesqrt(max(1.e-12,dot(dp,dp)));
  float front=smoothstep(-.71,.61,p.z);
  float distance=length(p);
  float flash=exp(-9.*abs(distance-1.66*age));
  gain*=birth.x*(.38+.62*front)*(.57+.43*age+1.62*flash);
  if(lens.w<1. && family!=4){
    // The foot of the beam illuminates the near folds first. Transport
    // the same magnetic axis out along the sheet with a short lag.
    vec3 pole=axes(phase-.42*distance)[2];
    float incidence=abs(dot(pole,p))/max(.001,distance);
    float sweep=smoothstep(.48,.997,incidence);
    float skim=1.-abs(dot(pole,vec3(0.,0.,1.)));
    float flying=(1.-lens.w)*smoothstep(.12,.83,age);
    vec3 bounce=daylight ? vec3(.39,.72,1.) : vec3(.082,.7,.68);
    // Copper from the bridge still runs through the blue side light.
    // Reflect the sweep in each bundle's own pigment.
    bounce=mix(bounce,vec3(1.,.55,.092),smoothstep(.29,.84,light.r));
    float scatter=daylight ? .18+.32*front : .42*front*front;
    light+=flying*(bounce*scatter*sweep+vec3(.32,.125,.024)*skim*front*(1.-sweep));
    // Leave dark slots between sheaves instead of saturating the
    // entire wind where the foreground overlaps its far side.
    gain*=1.+flying*(.52*sweep-.19*(1.-front)-.08);
  }
  if(family==5){
    float exposure=.042+.49*birth.z;
    float lengthPx=width+min(unit*.065,unit*length(dp)*exposure);
    xy+=(t-.5)*2.*dir*lengthPx/unit;
  }
  light*=gain;
  place(unit*xy+vec2(-dir.y,dir.x)*side*width,p.z);
}`;

const fs = /* glsl */ `#version 300 es
precision highp float;
in vec2 uv;
in vec3 light;
in vec2 delta;
flat in int kind;
uniform vec4 lens, birth;
uniform vec2 aperture;
uniform bool daylight;
out vec4 color;
void main(){
  vec2 edge=abs(delta)/aperture;
  float frame=1.-lens.w*smoothstep(.36,.498,max(edge.x,edge.y));
  float r=length(uv);
  if(kind==6){
    // Over a light sky, fade the shadow radially before the edges of the
    // telescope are visible. Use the same aperture throughout the landing.
    if(daylight){
      float shade=lens.w*birth.x*(1.-smoothstep(.03,.51,length(edge)));
      color=vec4(.013,.088,.231,1.)*(.85*shade);
      return;
    }
    float shade=.9*frame*birth.x*lens.w*(1.-smoothstep(.19,.98,r));
    color=vec4(.008,.028,.054,1.)*shade;
  }else if(kind==0){
    if(r>1.)discard;
    float z=sqrt(max(0.,1.-r*r));
    float field=dot(light,vec3(uv,z));
    float cap=pow(abs(field),18.)*(field>0.?1.:.64);
    vec3 body=vec3(.26,.61,1.)+.46*z+vec3(.89,1.,1.)*cap;
    color=vec4(body,1.)*birth.x;
  }else if(kind==1){
    vec2 a=abs(uv);
    float streak=exp(-a.x*4.-a.y*254.)+.72*exp(-a.x*175.-a.y*6.);
    float lensing=exp(-abs(r-.049)*188.);
    vec3 halo=vec3(.07,.35,1.)*(.54*exp(-5.6*r)+.73*exp(-20.*r));
    halo+=vec3(.29,.72,1.)*(.67*lensing+.69*exp(-13.*r));
    halo+=vec3(.68,.91,1.)*streak*(.29+birth.w);
    color=vec4(halo*frame*birth.x*smoothstep(.044,.051,r)*(1.-smoothstep(.67,1.,r)),0.);
  }else{
    float d=abs(uv.x);
    float a=exp(-5.*d*d)*(1.-smoothstep(.68,1.,d));
    if(kind==5)a*=1.-smoothstep(.04,.5,abs(uv.y-.5));
    // Let the caps show through even when looking straight down the beam.
    a*=smoothstep(.054,.079,length(delta)/lens.z);
    color=vec4(light*frame*a,0.);
  }
}`;

export const PULSAR_JOB = { name:'magnetosphere', vs, fs };

export function fieldPose(gl, U, pose) {
  const { centre, size, phase, angle, tilt, roll, dock, birth, open, close, spark, bounds } = pose;
  gl.uniform4f(U.spin,phase,angle,tilt,roll);
  gl.uniform4f(U.lens,...centre,size,dock);
  gl.uniform4f(U.birth,birth,open,close,spark);
  if(U.aperture)gl.uniform2fv(U.aperture,bounds);
}
export function drawField(gl, {p,U}, pose, w, h, low = false, daylight = false) {
  gl.useProgram(p);
  gl.uniform2f(U.viewport,w,h);
  gl.uniform1i(U.daylight,daylight);
  fieldPose(gl,U,pose);
  function draw(kind,steps,n) {
    gl.uniform1i(U.family,kind);
    gl.uniform1f(U.steps,steps);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,2*(steps+1),n);
  }
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  if(pose.dock>0)draw(6,1,1);
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
  draw(0,1,1);
  gl.depthMask(false);
  draw(1,1,1);
  draw(2,low?42:66,240);
  draw(3,low?50:82,304);
  draw(4,26,112);
  draw(5,1,low?3600:9800);
  gl.depthMask(true); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
}
