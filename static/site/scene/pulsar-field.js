import { jetOnScreen, RAD, signal } from './pulsar-model.js';

// One drawing program for the contact shot, the homepage instrument and the
// larger telescope. Curves and grains are instanced without a simulation tick.
export const FIELD = /* glsl */ `
uniform vec4 spin;     // phase, projected axis Y, magnetic inclination, axis Z
uniform float flow;    // rotation of the emitting plasma
uniform vec4 birth;    // ignition, opening, close pass, pressure
uniform vec4 lens;     // projected centre, scale, illustration crop
uniform vec2 aperture;
const float core=.066;
vec3 axis(){return vec3(0.,spin.y,spin.w);}
mat3 rotor(float phi) {
  vec3 up=vec3(0.,spin.w,-spin.y), east=vec3(1.,0.,0.);
  return mat3(up*cos(phi)+east*sin(phi),east*cos(phi)-up*sin(phi),axis());
}
vec3 magneticPole(float phi){
  return rotor(phi)[0]*sin(spin.z)+axis()*cos(spin.z);
}
// Dipolar at the star. Beyond the closed zone, field and plasma lag the
// pole that launched them. The swept paths have a finite travel time.
vec3 dipole(float t,float bearing,float reach,float turbulence) {
  float theta=.074+2.99359*t;
  float s=sin(theta), r=core+reach*s*s;
  float phi=flow-1.12*r*r;
  float a=bearing-.31*r+.044*sin(t*15.+bearing*2.-flow*2.)*r*turbulence;
  // The shoulders of each arch lean into the slow wind. Only the roots
  // are carried along with the rapidly turning magnetic caps.
  float lean=.23*spin.z;
  vec3 local=vec3(s*cos(a),s*sin(a),cos(theta));
  vec3 arch=rotor(phi)*vec3(local.x*cos(lean)+local.z*sin(lean),local.y,
                            local.z*cos(lean)-local.x*sin(lean));
  float root=1.-smoothstep(core,.24,r);
  return r*arch+core*cos(theta)*root*(magneticPole(spin.x)-rotor(phi)*vec3(sin(lean),0.,cos(lean)));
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
uniform vec3 fronts;
out vec2 pressure;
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
  float ripple=flow-2.84*r;
  float knot=floor(n.w*7.);
  float angle=ripple+branch+.91*(n.z-.5)+.32*sin(3.6*r+2.1*knot)+.064*sin(14.*r+n.z+2.*knot);
  float lift=.38*sin(angle-ripple+.45*sin(6.3*r-flow))+(.086+.24*r)*(n.y-.5);
  lift+=.093*sin(9.*r+n.x*3.-flow)+.094*cos(knot*1.3);
  // Corrugations along the tilted equatorial plane.
  return r*(rotor(angle)[0]+axis()*lift);
}
// A steep leading shock and a longer, billowing wake. The same travel
// distances drive the column, its detached filaments and the field light.
vec2 surge(float h){
  if(fronts.z>=5.)return vec2(0.);
  vec3 depth=(fronts-h)/(.107+.14*h);
  vec3 crest=smoothstep(vec3(-.7),vec3(0.),depth)*(1.-smoothstep(vec3(.0),vec3(1.2),depth));
  vec3 tail=smoothstep(vec3(-.2),vec3(1.3),depth)*(1.-smoothstep(vec3(.9),vec3(4.3),depth));
  vec3 weights=vec3(1.12,.86,1.);
  return vec2(dot(weights,crest),dot(weights,tail))*(1.-smoothstep(3.4,5.,fronts.z));
}
// The spine is axial at every phase. Density travels down the column,
// and the turbulent sheath expands and pinches behind each shock.
vec3 beam(float t,float pole,vec4 n,float spray) {
  float r=core+t*(3.15+.85*n.z);
  float wave=9.1*r-3.*spin.x;
  float braid=n.y*tau+.51*r+.35*sin(wave+n.w*6.)+.23*sin(23.*r-7.*spin.x+n.z*5.);
  float flare=.89+.18*sin(wave)+.14*sin(2.24*r+wave+n.y*4.);
  vec2 hit=surge(r*(1.15+.34*n.z));
  float bow=(.085+.134*r)*(.62*hit.x+hit.y);
  float width=(.017+.058*r+bow)*spray*(.22+n.x)*flare;
  return axis()*(pole*r)+rotor(braid)[0]*width;
}
// Short, torn wakes carried around the equator by the surface. Each
// passes behind the star and returns on the other limb.
vec3 wake(float t,vec4 n) {
  float r=core*(1.08+2.25*n.x*n.x+t*(.67+2.51*n.w));
  float a=spin.x+.24*n.w+step(.62,n.y)*3.14-t*(1.28+1.38*n.z);
  return r*(rotor(a)[0]+axis()*((n.z-.5)*.49+.13*sin(2.*a-spin.x)));
}
void main(){
  float i=float(gl_InstanceID);
  float t=float(gl_VertexID/2)/steps;
  float side=1.-2.*float(gl_VertexID%2);
  float signZ=1.-2.*float(gl_InstanceID%2);
  float unit=lens.z, age=birth.y;
  vec4 n=vec4(hash(i),hash(i+17321.),hash(i+24200.),hash(i+56320.));
  float phase=spin.x;
  pressure=vec2(0.);
  kind=family;
  uv=vec2(side,t);
  if(family==0||family==1||family==6){
    uv=vec2(side,2.*t-1.);
    light=magneticPole(phase);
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
    float f=fract(t*signZ-phase/tau+n.x*.15+bundle*.27);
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
    float striae=pow(.5+.5*cos(23.*t-2.*flow+n.x*6.),3.);
    width=max(.92,unit*mix(.005,.134,pow(n.y,4.)))*(.53+t);
    gain=(.016+.065*n.x)*(1.+striae)*smoothstep(0.,.128,t)*pow(1.-t,1.73);
    gain*=smoothstep(.0,.63,age)*(.8+birth.z*.42);
    light=signZ>0.?vec3(.083,.63,.92):vec3(1.,.46,.112);
  }else if(family==4){
    // The two broad emitting columns share the same centreline. Width
    // is measured across the axis, never across a curling filament.
    bool column=i<2.;
    float r=core+t*3.62;
    p=column ? axis()*(signZ*r) : beam(t,signZ,n,.35+1.57*n.w);
    next=p;
    r=length(p);
    pressure=surge(r);
    float head=smoothstep(.019,.755,age);
    float wave=9.1*r-3.*phase;
    float crest=pow(.5+.5*cos(wave+.56*signZ+.46*n.y),5.);
    float tear=.5+.5*sin(21.*r-7.*phase+tau*n.x+.7*sin(wave));
    if(column){
      kind=8;
      float breath=.97+.21*cos(wave)+.08*sin(21.*r-6.*phase);
      width=unit*(.185+.161*r)*(breath+.42*pressure.x+.79*pressure.y)*(1.-.17*lens.w);
      light=vec3(1.);
      gain=1.;
    }else{
      width=max(1.,unit*(.006+.019*r)*(.69+.71*tear+.44*crest));
      gain=(.036+.096*tear+.141*crest)*(1.+.54*pressure.x+.69*pressure.y);
      light=mix(vec3(.055,.36,1.),vec3(.46,.82,1.),.24+.67*tear);
    }
    gain*=smoothstep(.05,.2,age)*(1.-smoothstep(head*.80,head+.024,t));
    gain*=(1.-smoothstep(.13,.99,t))*(1.-.37*lens.w);
    gain*=smoothstep(.03,.33,abs(spin.y));
    // Keep the bridge's copper in the far beam on the daylight page.
    if(signZ<0. && !column) light=mix(light,vec3(1.,.54,.17),.08+float(daylight)*.72*lens.w);
  }else if(family==7){
    p=wake(t,n);next=wake(t+dt,n);
    float tail=sin(pi*t)*pow(1.-t,1.4);
    width=max(.76,unit*(.0025+.019*pow(n.y,5.)))*(.6+tail);
    gain=tail*(.37+.4*n.w)*(1.-.45*n.x);
    gain*=smoothstep(.18,.68,age)*smoothstep(-.2,.12,p.z);
    light=mix(vec3(.12,.52,1.),vec3(.97,.92,.72),n.w*n.w);
  }else{
    float drift=fract(n.w+flow/tau);
    float r=.193+drift*(1.1+2.25*n.y);
    float a=6.283*n.x-.68*r+sin(n.y*60.)*.15;
    float z=n.z*2.-1.;
    vec3 d=normalize(vec3(cos(a),sin(a),z));
    p=rotor(flow-.64*r)*d*r;
    next=rotor(flow-.64*r+.012)*d*(r+.004);
    if(n.w>.68 && n.w<=.9){
      // Embedded motes stay on their fold as light runs out along it.
      // Moving the same point down an already swept-back curve would
      // subtract its radial speed from the apparent turn.
      drift=n.x;
      p=current(drift,signZ*1.571,n);
      next=current(drift+.001,signZ*1.571,n);
    }
    float pin=pow(n.z,13.)*hot;
    width=max(.60,unit*.0022)*(.6+n.x+pin);
    gain=(.32+1.24*n.x+pin)*smoothstep(0.,.17,drift)*(1.-smoothstep(.34,1.,drift));
    light=mix(ice,gold,smoothstep(.18,.62,cos(a)));
    light+=pin;
    if(n.w>.9){
      // The expelled spray has its own velocity and lifetime. Bright
      // fragments lag the shock and peel off the surface of the column.
      drift=fract(n.y+2.*phase/tau);
      p=beam(drift,signZ,n,2.31);
      // Trace the outgoing velocity. The transverse slope of a curl
      // can face back towards the star even while the spray races out.
      vec3 along=axis()*dot(axis(),p);
      next=p+.012*(axis()*signZ+.73*(p-along)/max(.12,length(along)));
      vec2 hit=surge(length(p)*(1.15+.34*n.z));
      float heat=.92*hit.x+.78*hit.y;
      gain=(.52+1.03*n.x+1.8*heat)*smoothstep(.12,.55,age);
      gain*=smoothstep(0.,.065,drift)*(1.-smoothstep(.4,.96,drift));
      gain*=smoothstep(.03,.33,abs(spin.y));
      width*=.78+.36*heat;
      light=mix(vec3(.18,.52,1.),vec3(.82,.97,1.),n.x)+pin;
    }
  }
  vec2 xy=observe(p), dp=observe(next)-xy;
  vec2 dir=family==4 ? vec2(0.,signZ) : dp*inversesqrt(max(1.e-12,dot(dp,dp)));
  float front=smoothstep(-.71,.61,p.z);
  float distance=length(p);
  float flash=exp(-9.*abs(distance-1.66*age));
  if(family==4) flash*=.44*(1.-smoothstep(.6,1.,age));
  gain*=birth.x*(.38+.62*front)*(.57+.43*age+1.62*flash);
  if(lens.w<1. && family!=4 && family!=7){
    // The foot of the beam illuminates the near folds first. Transport
    // the same magnetic axis out along the sheet with a short lag.
    vec3 pole=magneticPole(phase-.42*distance);
    float incidence=abs(dot(pole,p))/max(.001,distance);
    float sweep=smoothstep(.48,.997,incidence);
    float skim=1.-abs(dot(pole,vec3(0.,0.,1.)));
    float flying=(1.-lens.w)*smoothstep(.12,.83,age);
    vec3 bounce=daylight ? vec3(.39,.72,1.) : vec3(.082,.7,.68);
    // Copper from the bridge still runs through the blue side light.
    // Reflect the sweep in each bundle's own pigment.
    bounce=mix(bounce,vec3(1.,.55,.092),smoothstep(.29,.84,light.r));
    float scatter=daylight ? .18+.32*front : .42*front*front;
    // A side flash propagates into the field later than the fast jet.
    if((family==2||family==3) && fronts.z<4.){
      vec2 hit=surge(distance*1.32);
      gain*=1.+flying*(.65*hit.x+.27*hit.y);
      light+=flying*bounce*(.51*hit.x+.16*hit.y)*front;
    }
    light+=flying*(bounce*scatter*sweep+vec3(.32,.125,.024)*skim*front*(1.-sweep));
    // Leave dark slots between sheaves instead of saturating the
    // entire wind where the foreground overlaps its far side.
    gain*=1.+flying*(.52*sweep-.19*(1.-front)-.08);
  }
  if(family==5){
    float exposure=n.w>.9?1.3+1.32*n.z:.042+.49*birth.z;
    float lengthPx=width+min(unit*.065,unit*length(dp)*exposure);
    xy+=(t-.5)*2.*dir*lengthPx/unit;
  }
  if(family==2)gain*=.11+.89*smoothstep(.09,.38,distance);
  light*=gain;
  if(family==3){
    // The diffuse wind ribbons overlap across most of the viewport.
    // Trim the part of the Gaussian below half an RGBA8 step. Rescale
    // the transverse coordinate too, so the visible profile stays put.
    float peak=max(max(light.r,light.g),light.b);
    float extent=min(1.,.08+sqrt(.2*log(max(1.,peak*512.))));
    width*=extent;
    uv.x*=extent;
  }
  place(unit*xy+vec2(-dir.y,dir.x)*side*width,p.z);
}`;

const fs = /* glsl */ `#version 300 es
precision highp float;
in vec2 uv;
in vec3 light;
in vec2 delta;
in vec2 pressure;
flat in int kind;
uniform vec4 lens, birth, spin;
uniform float pulse;
uniform vec2 aperture;
uniform bool daylight;
out vec4 color;
void main(){
  vec2 edge=vec2(0.);
  float frame=1.;
  if(lens.w>0.){
    edge=abs(delta)/aperture;
    frame-=lens.w*smoothstep(.36,.498,max(edge.x,edge.y));
  }
  float r=length(uv);
  if(kind==6){
    // Over a light sky, fade the shadow radially before the edges of the
    // telescope are visible. Use the same aperture throughout the landing.
    if(daylight){
      float shade=lens.w*birth.x*(1.-smoothstep(.105,.5,length(edge)));
      color=vec4(.009,.056,.192,1.)*(.98*shade);
      return;
    }
    float shade=.9*frame*birth.x*lens.w*(1.-smoothstep(.19,.98,r));
    color=vec4(.008,.028,.054,1.)*shade;
  }else if(kind==0){
    if(r>1.)discard;
    float z=sqrt(max(0.,1.-r*r));
    vec3 surface=vec3(uv,z);
    float field=dot(light,surface);
    float cap=pow(abs(field),9.)*(field>0.?1.:.73);
    // Longitudinal streaks move with the sphere. The projected cap
    // passes directly through the centre on a received pulse.
    float latitude=dot(surface.yz,spin.yw);
    float lon=atan(uv.x,uv.y*spin.w-z*spin.y)-spin.x;
    float bands=sin(22.*latitude+2.*sin(lon))+sin(43.*latitude+sin(2.*lon));
    float glint=pow(.5+.5*cos(3.*lon+1.8*latitude+.47*bands),3.);
    float streak=(.17+.83*glint)*exp(-3.*latitude*latitude);
    vec3 body=vec3(.16,.44,.98)+vec3(.37,.33,.11)*z+
              vec3(.6,.36,.18)*streak+vec3(.68,.74,1.)*cap;
    body+=vec3(.21,.17,.1)*(latitude*latitude+smoothstep(.72,1.,r));
    // Limb light joins the star to the surrounding bloom at both poles.
    body+=vec3(.41,.33,.13)*smoothstep(.86,1.,r)*(.54+.46*abs(latitude));
    color=vec4(body,1.)*birth.x;
  }else if(kind==1){
    vec2 a=abs(uv);
    float streak=exp(-a.x*4.-a.y*254.)+.72*exp(-a.x*175.-a.y*6.);
    float lensing=exp(-abs(r-.049)*118.);
    vec3 halo=vec3(.10,.37,1.)*(.63*exp(-5.6*r)+1.07*exp(-20.*r));
    halo+=vec3(.38,.72,1.)*(.47*lensing+.64*exp(-13.*r));
    halo+=vec3(.68,.91,1.)*streak*(.29+birth.w);
    // Concentrate each measured pulse into a short glint around
    // the core, independent of the steady outflow above and below.
    halo+=vec3(.63,.88,1.)*pulse*exp(-11.*r);
    color=vec4(halo*frame*birth.x*smoothstep(.041,.056,r)*(1.-smoothstep(.67,1.,r)),0.);
  }else{
    float d=abs(uv.x);
    float a=exp(-5.*d*d)*(1.-smoothstep(.68,1.,d));
    if(kind==8){
      // Advect the blue envelope and its hotter, narrower interior at
      // different speeds. All phase harmonics join across a full turn.
      float x=uv.x, h=.066+3.62*uv.y;
      float v=9.1*h-3.*spin.x;
      float f=sin(v+.89*sin(17.*x+5.1*h-spin.x));
      float g=sin(31.*h-9.*spin.x+1.8*f+11.*x);
      float bulge=.84+.18*f+.13*g;
      float eddy=sin(54.*h-17.*spin.x+26.*x+2.*g);
      // A ragged contact discontinuity travels out through the existing
      // blue mist. Leave a hot filament inside when the shell separates.
      float front=pressure.x, tail=pressure.y;
      float fold=sin(66.*x+38.*h-13.*spin.x+2.1*g+.65*eddy);
      float horn=abs(x)-(.245+.035*g+.055*f+.013*fold);
      float peel=exp(-119.*horn*horn)*(front+.74*tail);
      float hot=exp(-164.*x*x/bulge);
      float vapour=exp(-23.*x*x/bulge);
      float shock=pow(.5+.5*cos(5.6*h-2.*spin.x+.4*f),3.);
      vec3 blue=vec3(.07,.31,.94);
      if(daylight && delta.y>0.)blue=mix(blue,vec3(1.,.51,.17),.85*lens.w);
      vec3 energy=blue*(.81+.24*f+.12*g)*a;
      energy+=mix(vec3(.23,.67,1.),blue,.7*lens.w)*vapour*(.45+.49*shock+.08*eddy);
      energy+=vec3(.73,.91,1.)*hot*(.65+.55*shock+.09*eddy);
      energy+=vec3(.63,.87,1.)*exp(-570.*x*x)*(.37+.55*shock);
      energy+=vec3(.18,.40,1.)*peel*(.71+.42*eddy+.26*fold);
      energy+=vec3(.27,.47,1.)*a*(front*.58+tail*.26)*(.95+.42*g+.23*fold);
      color=vec4(light*energy*frame*smoothstep(.05,.093,length(delta)/lens.z),0.);
      return;
    }
    if(kind==5)a*=1.-smoothstep(.04,.5,abs(uv.y-.5));
    // Let the caps show through even when looking straight down the beam.
    a*=smoothstep(.054,.079,length(delta)/lens.z);
    color=vec4(light*frame*a,0.);
  }
}`;

export const PULSAR_JOB = { name:'magnetosphere', vs, fs };

export function fieldPose(gl, U, pose) {
  const { centre, size, phase, flow, angle, tilt, dock, birth, open, close, spark, bounds } = pose;
  gl.uniform4f(U.spin,phase,jetOnScreen(pose)[1],tilt,Math.cos(angle));
  if(U.pulse)gl.uniform1f(U.pulse,signal(phase,angle/RAD,tilt/RAD));
  if(U.fronts)gl.uniform3fv(U.fronts,pose.fronts);
  if(U.flow)gl.uniform1f(U.flow,flow);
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
  draw(4,104,68);
  draw(5,1,low?3600:9800);
  draw(7,low?20:34,108);
  gl.depthMask(true); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
}
