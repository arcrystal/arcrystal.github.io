// The two ridges of the companion's ring live on after it breaks. Their
// orbits are measured relative to the broad, reflecting piece of chrome
// chosen in accretion-plan.js, in the same coordinates as the disc.
export const RING_VS = /* glsl */ `
out vec2 vGrainUV;
flat out vec3 vDust;

vec2 ringPath(float P, float start, vec2 home, vec2 initial, vec3 spread, vec4 m, vec4 end, vec4 meta) {
  float t = max(P-start,0.);
  vec2 guide = acOrbit(m,end,meta.y,max(P,start));
  float feed = smoothstep(.0,spread.z,t);
  float angular = atan(sin(home.y-initial.y), cos(home.y-initial.y));
  // Pull the near and far arcs clear at different rates. No chord
  // through the pupil, even for a grain launched from the far rim.
  float shear = (acTimeOf(max(P,start))-acTimeOf(start))*spread.x*(.45+.55*smoothstep(.0,.041,t));
  float phase = guide.y + angular*(1.-.68*feed) + shear;
  phase -= uOrbitPhase + acTurn(P);
  float radius = mix(home.x, guide.x+spread.y, feed);
  radius += (1.-feed)*(guide.x-initial.x)*.66;
  vec2 pos = vec2(cos(phase),sin(phase))*max(2.72,radius);
  float lens = acLensStrength(P)*smoothstep(.0,.026,t);
  vec2 image = lens>0. ? acLens(pos,lens,false) : pos*vec2(1.,.34202014);
  return dd(24).xy + trRotate(image)*meta.z;
}
void main() {
  vec4 contact=dd(10);
  float P=transitP(uH);
  if(contact.w<1. || P<contact.y){gl_Position=GONE;return;}
  int i=int(worldCell(int(contact.z),3).w);
  if(i<0 || worldCell(i,2).z<.5){gl_Position=GONE;return;}
  float k=float(gl_InstanceID);
  vec2 rand=hash2(vec2(k,8.12)), seed=hash2(vec2(k,43.1));
  vec4 ring=worldCell(i,3), meta=dd(23);
  float a=TAU*rand.x, band=step(.60,seed.x);
  vec2 axis=vec2(cos(ring.y),sin(ring.y));
  vec2 dir=mat2(axis,vec2(-axis.y,axis.x))*vec2(cos(a),.34*sin(a));
  float side=dot(normalize(dir),vec2(cos(ring.z),sin(ring.z)));
  // Use the same advancing break, tilt, expansion and band radii as
  // WORLDS_FS. The unbroken side continues along its parent's path.
  float delay=(.8*(1.-side)+1.3*rand.y)/2.9;
  float start=contact.y+.016*delay;
  float age=P-start;
  float visible=smoothstep(-.001,.003,age)*(1.-smoothstep(.072,.162+.046*seed.y,age));
  float strand = smoothstep(-.81,.65,sin(a+.4)+.49*rand.y);
  visible*=mix(1.,.04+.96*strand,smoothstep(.003,.028,age));
  if(visible<=0.){gl_Position=GONE;return;}
  float rr=mix(1.79,2.18,band)+(.21-.07*band)*(seed.y-.5);
  float last=contact.y+.007;
  vec2 at=worldAt(i,min(start,last));
  if(start>last)at+=(worldAt(i,last)-worldAt(i,last-.002))*((start-last)/.002);
  at+=dir*rr*(1.+.22*delay)*worldRadius(i,start);
  vec2 d=(at-dd(24).xy)/meta.z;
  vec2 plane=vec2(dot(d,trRotate(vec2(1.,0.))),dot(d,trRotate(vec2(0.,1.)))/.34202014);
  vec2 home=vec2(length(plane),atan(plane.y,plane.x));
  int ref=int(meta.x)+(int(contact.w)-1)*2;
  vec4 m=dd(ref), end=dd(ref+1);
  vec2 initial=acOrbit(m,end,meta.y,start);
  float arc=cos(a-.32*band)+.14*sin(4.*a)+.19*(rand.y-.5);
  // The inward rim peels off into the faster stream first. Only one
  // side of each ridge stays hot as it stretches across the sky.
  vec3 spread=vec3(.021*arc+.013*(band-.67)-.008,1.35*(rr-2.)+.64*arc+.45*(seed.y-.5),
                   .063+.022*arc+.013*band+.007*(rand.y-.5));
  vec2 point=ringPath(P,start,home,initial,spread,m,end,meta);
  vec2 next=ringPath(P+.00078,start,home,initial,spread,m,end,meta);
  vec2 tangent=next-point;
  float speed=length(tangent);
  tangent=speed<.0001 ? axis : tangent/speed;
  vec2 wh=dd(0).xy;
  float width=clamp(.21*meta.z,1.46,3.35)*(.64+.62*seed.x);
  float extent=width+min(speed*2.05,width*8.);
  vGrainUV=QUAD[gl_VertexID]*2.-1.;
  point+=mat2(tangent,vec2(-tangent.y,tangent.x))*(vec2(extent,width)*vGrainUV);
  vDust=vec3(visible*(.15+.71*seed.y*seed.y)*sqrt(width/extent),band,smoothstep(.012,.104,age));
  projectShadow(point,acFrame(wh,dd(19),P),P);
  gl_Position=raceProject(vec3(point*uRegion.zw/wh,0.));
}`;
export const RING_FS = /* glsl */ `
uniform float uNight;
in vec2 vGrainUV;
flat in vec3 vDust;
void main(){
  float r=dot(vGrainUV,vGrainUV);
  float grain=exp(-10.*r)+.17*exp(-3.8*r);
  vec3 tint=mix(vec3(1.,.37,.037),vec3(1.,.62,.16),vDust.y);
  tint=mix(tint,mix(vec3(1.,.66,.35),vec3(.97,.31,.079),uNight),vDust.z);
  o=vec4(tint*(grain*vDust.x*shadowVisibility()),0.);
}`;
