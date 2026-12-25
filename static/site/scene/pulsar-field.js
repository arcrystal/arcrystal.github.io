import { jetOnScreen, RAD, signal } from './pulsar-model.js';

export const CORE = .087;

// One drawing program for the contact shot, the homepage instrument and the
// larger telescope. Curves and grains are instanced without a simulation tick.
export const FIELD = /* glsl */ `
uniform vec4 spin;     // phase, projected axis Y, magnetic inclination, axis Z
uniform float flow;    // rotation of the emitting plasma
uniform vec4 birth;    // ignition, opening, close pass, pressure
uniform vec4 lens;     // projected centre, scale, illustration crop
uniform vec2 aperture;
const float core=${CORE};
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
uniform vec4 infall;   // compression, winding, heat, stellar scale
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
void place(vec2 d,float z,float r){
  // Pull each ribbon in from its own height above the surface. The
  // footpoints stay on the poles while the inner turns overtake the
  // tips. Both edges share one radius so the wide jet stays coherent.
  if(infall.x>0. && r>core){
    float h=r-core;
    float shrink=(core+h/(1.+infall.x*h))/r;
    float a=-infall.y*(h*h/(.017+h*h))/(.6+r);
    vec2 v=vec2(cos(a),sin(a));
    // Reproject at the new depth using the compact lens in observe().
    d=mat2(v,vec2(-v.y,v.x))*d*(shrink*(1.-.17*z)/(1.-.17*z*shrink));
    z*=shrink;
    float hot=infall.z*(1.-smoothstep(.09,.61,r*shrink));
    light+=hot*light.bgr*vec3(.58,.29,.48);
  }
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
// The foot of each jet twists with the star. Each parcel farther up
// the column was launched at an earlier phase of the same rotation.
vec3 beam(float t,float pole,vec4 n,float spray) {
  float r=core+t*(3.15+.85*n.z);
  float wave=9.1*r-spin.x;
  float twist=spin.x-12.*r+.83*sin(5.*r-flow)+pole*1.26;
  float braid=twist+pi*step(.48,n.y)+1.17*(n.w-.5);
  braid+=.57*sin(wave+n.w*6.)+.29*sin(23.*r-2.*spin.x+n.z*5.);
  float flare=.91+.32*sin(wave)+.18*sin(2.24*r+wave+n.y*4.);
  vec2 hit=surge(r*(1.15+.34*n.z));
  float blowout=pow(.5+.5*cos(7.4*r-spin.x+.46*sin(4.2*r-flow+pole)),3.);
  float bow=(.094+.13*r)*(.62*hit.x+hit.y+.44*blowout);
  float width=(.019+.079*r+bow)*spray*(.22+n.x)*flare;
  return axis()*(pole*r)+rotor(braid)[0]*width;
}
// Two hot streams leave opposite limbs. The inner wind follows the
// magnetic caps, the outer one lags and buckles into long spiral arms.
// All phase multipliers are integral so the live clock can wrap freely.
vec3 spiral(float t,float arm,vec4 n){
  float slow=step(.63,n.w);
  float head=mix(spin.x,2.*flow+.8,slow)+arm;
  float curl=sin(12.*t-2.*flow+arm)+.32*sin(31.*t-spin.x+arm);
  float a=head-t*(6.47+1.58*n.x+.76*slow)+.44*(n.y-.5)+.12*curl;
  float r=core*1.16+(.37+.15*n.x+.15*slow)*t*t+.054*t;
  r*=1.+.23*(n.z-.5)+.046*curl+.028*sin(21.*t+arm-spin.x);
  float tilt=.19*sin(a-flow+.47*curl)+.092*sin(3.*a-2.*head);
  float lift=tilt+.18*(n.y-.5)+.06*curl+.024*sin(49.*t+6.*n.x-spin.x);
  return r*(rotor(a)[0]+lift*axis());
}
// Short, torn wakes immediately above the equator.
vec3 wake(float t,vec4 n) {
  float r=core*(1.08+.88*n.x*n.x+t*(.67+1.33*n.w));
  float a=spin.x+.51*n.w+step(.62,n.y)*pi-t*(2.01+1.67*n.z);
  return r*(rotor(a)[0]+axis()*((n.z-.5)*.63+.17*sin(2.*a-spin.x)));
}
// Arches of hot material join two points on the rotating surface.
// The footpoints stay put on the star as the crest rises and trails.
vec3 eruption(float t,float pole,vec4 n){
  float crest=sin(pi*t);
  float lift=.53+.36*sin(flow+pole*1.9)+.27*n.z;
  float angle=spin.x+.23*(n.y-.5)-1.46*t-.78*crest*lift;
  float theta=spin.z+.48*t+.23*(n.x-.5)+.12*crest*sin(6.*t+flow);
  float r=core*(1.+crest*(lift+.18*sin(8.*t+pole+flow)+.19*n.y));
  return pole*r*(rotor(angle)[0]*sin(theta)+axis()*cos(theta));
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
    place(uv*unit*(family==0?core:family==6?2.:1.35),0.,0.);
    return;
  }
  if(family==9){
    // A short column of illuminated gas around each moving magnetic cap.
    // Project its finite length against the same sightline as the trace.
    // The axial jets keep flowing even when this beam is end-on.
    vec3 pole=signZ*magneticPole(phase);
    float apparent=length(pole.xy);
    vec2 dir=pole.xy/max(.00001,apparent);
    float r=core+t*mix(1.31,.91,lens.w);
    float cone=max(1.55,unit*(.021+.060*r));
    vec2 at=unit*observe(pole*r);
    float sight=smoothstep(.007,.145,apparent);
    float turnOn=smoothstep(.39,.94,age)*(1.-.48*birth.z);
    float intensity=turnOn*sight*(.59+.41*smoothstep(-.4,.74,pole.z));
    float fading=(1.-smoothstep(.19,1.,t))*(1.24-.32*lens.w);
    light=mix(vec3(.26,.69,1.),vec3(1.,.60,.23),step(.5,i));
    light*=intensity*fading;
    place(at+vec2(-dir.y,dir.x)*side*cone,pole.z*r,r);
    return;
  }
  vec3 ice=vec3(.093,.67,1.), gold=vec3(1.,.455,.086);
  if(family==10||family==11){
    bool dust=family==11;
    float arm=signZ>0.?0.:pi;
    float s=dust?fract(n.z+phase/tau):t;
    vec3 p,velocity;
    if(dust){
      // Recover the angle of the arm at launch. Each fragment keeps
      // its tangential velocity as the arm sweeps away underneath it.
      float launch=phase-tau*s+arm-2.42+.81*(n.x-.5);
      mat3 basis=rotor(launch);
      vec3 outflow=basis[0]*(.04+.31*n.y)+basis[1]*(.52+.77*n.w)
        +axis()*(.39*(n.x-.5)+.092*sin(2.*launch));
      p=basis[0]*(.138+.068*n.y)+s*outflow;
      velocity=outflow*.042;
    }else{
      p=spiral(s,arm,n);
      velocity=spiral(s+.001,arm,n)-p;
    }
    vec2 xy=observe(p),dp=observe(p+velocity)-xy;
    vec2 dir=dp*inversesqrt(max(1.e-12,dot(dp,dp)));
    float nearSide=smoothstep(-.21,.19,p.z);
    float life=smoothstep(.09,.72,age)*birth.x;
    float hot=pow(.5+.5*cos(18.*s-phase+arm+.6*sin(7.*s-flow)),3.);
    float tint=smoothstep(.14,.93,n.y);
    vec3 hue=signZ>0.?mix(vec3(1.,.152,.014),vec3(1.,.62,.095),tint)
                     :mix(vec3(.023,.232,1.),vec3(.088,.91,1.),tint);
    hue+=hot*hot*vec3(.63,.49,.32);
    float width,gain;
    if(dust){
      float plume=pow(n.w,5.);
      width=max(.58,unit*(.0012+.0023*plume));
      xy+=(t-.5)*dir*length(dp)*(.37+plume*1.35);
      gain=(.20+.57*n.y+.74*plume)*smoothstep(.02,.22,s)*(1.-smoothstep(.35,.96,s));
    }else{
      float cloud=pow(n.z,5.);
      width=max(.79,unit*(.0029+.038*cloud)*(.64+.74*s+.41*hot));
      gain=(.097+.22*n.x+.36*hot)*smoothstep(0.,.19,s)*(1.-smoothstep(.47,1.,s));
      gain/=1.+4.4*cloud;
      // A dense foreground turn screens the white jet behind it.
      // Preserve the colour of its hot edge as filaments accumulate.
      pressure=vec2(cloud,nearSide)*life*gain*(1.-.32*lens.w);
    }
    light=hue*life*gain*(.26+.84*nearSide)*(1.-.34*lens.w);
    place(unit*xy+vec2(-dir.y,dir.x)*side*width,p.z,length(p));
    return;
  }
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
    // Start the envelope inside the sphere and soften it towards the
    // equator, so there is no flat horizontal cut at either limb.
    float r=.018+t*3.668;
    p=column ? axis()*(signZ*r) : beam(t,signZ,n,.35+1.57*n.w);
    next=p;
    r=length(p);
    pressure=surge(r);
    float head=smoothstep(.019,.755,age);
    float wave=9.1*r-phase;
    float crest=pow(.5+.5*cos(wave+.56*signZ+.46*n.y),5.);
    float tear=.5+.5*sin(21.*r-2.*phase+tau*n.x+.7*sin(wave));
    if(column){
      kind=8;
      float breath=.99+.24*cos(wave)+.11*sin(21.*r-2.*phase);
      width=unit*(.185+.161*r)*(breath+.42*pressure.x+.79*pressure.y)*(1.-.17*lens.w);
      light=vec3(1.);
      gain=1.;
    }else{
      width=max(1.,unit*(.006+.019*r)*(.69+.71*tear+.44*crest));
      gain=(.045+.14*tear+.182*crest)*(1.+.54*pressure.x+.69*pressure.y);
      light=mix(vec3(.055,.36,1.),vec3(.46,.82,1.),.24+.67*tear);
    }
    gain*=smoothstep(.05,.2,age)*(1.-smoothstep(head*.80,head+.024,t));
    gain*=(1.-smoothstep(.13,.99,t))*(1.-.37*lens.w);
    gain*=smoothstep(.03,.33,abs(spin.y));
    // Keep the bridge's copper in the far beam on the daylight page.
    if(signZ<0. && !column) light=mix(light,vec3(1.,.54,.17),.08+float(daylight)*.72*lens.w);
  }else if(family==7&&i<40.){
    p=eruption(t,signZ,n);next=eruption(t+dt,signZ,n);
    float flame=.5+.5*cos(8.4*t-phase+signZ+3.*n.z);
    width=max(.72,unit*(.0018+.012*n.w*n.w))*(.84+.43*flame);
    gain=(.16+.53*flame)*sin(pi*t)*smoothstep(.23,.79,age);
    light=signZ>0.?vec3(.24,.83,1.):vec3(1.,.42,.093);
    light+=.52*flame;
  }else if(family==7){
    p=wake(t,n);next=wake(t+dt,n);
    float tail=sin(pi*t)*pow(1.-t,1.4);
    width=max(.76,unit*(.0025+.019*pow(n.y,5.)))*(.6+tail);
    gain=tail*(.19+.31*n.w)*(1.-.45*n.x);
    gain*=smoothstep(.18,.68,age)*smoothstep(-.2,.12,p.z);
    light=mix(vec3(.12,.52,1.),vec3(1.,.58,.14),step(.62,n.y));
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
      drift=fract(n.y+phase/tau);
      p=beam(drift,signZ,n,2.68);
      // Trace the outgoing velocity. The transverse slope of a curl
      // can face back towards the star even while the spray races out.
      vec3 along=axis()*dot(axis(),p);
      next=p+.017*(axis()*signZ+1.21*(p-along)/max(.12,length(along)));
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
    // A short sweep runs from the cap to the shoulder of the nearest
    // arches. The far folds take longer to respond to the same pole.
    if(family==2){
      float catchlight=smoothstep(.883,.998,incidence);
      light+=vec3(.68,.84,1.)*catchlight*front*flying;
    }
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
  place(unit*xy+vec2(-dir.y,dir.x)*side*width,p.z,distance);
}`;

const fs = /* glsl */ `#version 300 es
precision highp float;
in vec2 uv;
in vec3 light;
in vec2 delta;
in vec2 pressure;
flat in int kind;
uniform vec4 lens, birth, spin, infall;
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
      float shade=lens.w*birth.x*(1.-smoothstep(.105,.5,length(edge)/infall.w));
      shade*=1.-.72*smoothstep(.54,1.,infall.z);
      color=vec4(.009,.056,.192,1.)*(.98*shade);
      return;
    }
    float shade=.9*frame*birth.x*lens.w*(1.-smoothstep(.19,.98,r))*(1.-.87*infall.z);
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
    float bands=sin(19.*latitude+2.*sin(lon))+sin(35.*latitude+sin(2.*lon));
    float glint=pow(.5+.5*cos(2.*lon+3.6*latitude+.58*bands),3.);
    float tongue=sin(lon+.87*latitude+.19*bands);
    float flare=exp(-14.*tongue*tongue-6.*abs(latitude-.24*cos(lon)));
    float streak=(.11+.89*glint)*exp(-3.*latitude*latitude);
    // Evaluate the finer heat patterns in the rotating surface frame.
    // Retire them as the star shrinks to the size of the instrument.
    vec2 equator=vec2(cos(lon),sin(lon))*sqrt(max(0.,1.-latitude*latitude));
    float heat=sin(18.*equator.x+3.*bands)*sin(27.*latitude+11.*equator.y+bands);
    float granules=.5+.5*heat*cos(34.*equator.y-2.*latitude+bands);
    float textureHeat=granules*smoothstep(228.,515.,lens.z);
    vec3 body=vec3(.028,.091,.33)+vec3(.22,.42,.51)*z+
              vec3(.85,.48,.11)*streak+vec3(1.03,.81,.42)*cap;
    body+=vec3(.28,.27,.19)*(textureHeat+latitude*latitude*.26+smoothstep(.76,1.,r));
    body+=vec3(.84,.47,.19)*flare;
    body+=vec3(.11,.24,.25)*bands*bands*.067;
    // Limb light joins the star to the surrounding bloom at both poles.
    body+=vec3(.75,.59,.38)*smoothstep(.86,1.,r)*(.39+.49*abs(latitude)+.35*glint);
    body+=infall.z*vec3(1.02,.94,.86)*(.73+.38*z);
    color=vec4(body,1.)*birth.x;
  }else if(kind==1){
    vec2 a=abs(uv);
    float streak=exp(-a.x*4.-a.y*254.)+.72*exp(-a.x*175.-a.y*6.);
    float lensing=exp(-abs(r-.065)*134.);
    vec3 halo=vec3(.10,.37,1.)*(.63*exp(-5.6*r)+1.07*exp(-20.*r));
    halo+=vec3(.38,.72,1.)*(.47*lensing+.64*exp(-13.*r));
    halo+=vec3(.68,.91,1.)*streak*(.24+birth.w);
    halo*=1.-.34*birth.z;
    // Concentrate each measured pulse into a short glint around
    // the core, independent of the steady outflow above and below.
    halo+=vec3(.63,.88,1.)*pulse*exp(-11.*r);
    halo+=pulse*(1.-lens.w)*vec3(.24,.51,.92)*exp(-4.2*r);
    halo+=infall.z*vec3(1.,.82,.61)*exp(-6.7*r);
    color=vec4(halo*frame*birth.x*smoothstep(.056,.074,r)*(1.-smoothstep(.67,1.,r)),0.);
  }else if(kind==9){
    float x=abs(uv.x);
    float width=max(.067,.61*fwidth(uv.x));
    float hot=exp(-x*x/(width*width))*(.067/width);
    float mist=exp(-6.8*x*x)*(.53+.16*sin(48.*uv.y-2.*spin.x+6.*uv.x));
    float rim=exp(-145.*pow(abs(x-.38),2.))*.15;
    vec3 shine=light*(mist+rim)+(light+.51*light.bgr)*hot;
    color=vec4(shine*frame*smoothstep(.075,.109,length(delta)/lens.z),0.);
  }else{
    float d=abs(uv.x);
    float a=exp(-5.*d*d)*(1.-smoothstep(.68,1.,d));
    if(kind==10||kind==11){
      float profile=a;
      if(kind==11)profile*=1.-smoothstep(.05,.5,abs(uv.y-.5));
      float f=frame*profile*smoothstep(.078,.112,length(delta)/lens.z);
      float shade=.71*pressure.x+.91*pressure.y;
      color=vec4(light,shade)*f;
      return;
    }
    if(kind==8){
      // Advect the blue envelope and its hotter, narrower interior at
      // different speeds. All phase harmonics join across a full turn.
      float x=uv.x, h=.018+3.668*uv.y;
      float v=9.1*h-spin.x;
      float f=sin(v+.89*sin(17.*x+5.1*h-spin.x));
      float g=sin(26.*h-2.*spin.x+1.8*f+11.*x);
      float bulge=.84+.18*f+.13*g;
      float eddy=sin(54.*h-3.*spin.x+26.*x+2.*g);
      // A ragged contact discontinuity travels out through the existing
      // blue mist. Leave a hot filament inside when the shell separates.
      float front=pressure.x, tail=pressure.y;
      float fold=sin(66.*x+38.*h-3.*spin.x+2.1*g+.65*eddy);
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
      float foot=smoothstep(.018,.061+.29*abs(x),h);
      color=vec4(light*energy*frame*foot*smoothstep(.079,.126,length(delta)/lens.z),0.);
      return;
    }
    if(kind==5)a*=1.-smoothstep(.04,.5,abs(uv.y-.5));
    // Let the caps show through even when looking straight down the beam.
    a*=smoothstep(.078,.104,length(delta)/lens.z);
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
  if(pose.infall)gl.uniform4fv(U.infall,pose.infall);
  else gl.uniform4f(U.infall,0,0,0,1);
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
  draw(4,low?132:154,60);
  draw(10,low?60:86,low?70:104);
  draw(11,1,low?900:2080);
  draw(9,32,2);
  draw(5,1,low?3600:9800);
  draw(7,low?20:34,108);
  gl.depthMask(true); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
}
