import { SHARD_TEXELS } from '../dew-config.js';

// The two ridges of the companion's ring live on after it breaks. Their
// orbits are measured relative to the broad, reflecting piece of chrome
// chosen in accretion-plan.js, in the same coordinates as the disc.
export const RING_VS = /* glsl */ `
out vec2 vGrainUV;
flat out vec4 vDust;

// Crystals begin at the moving contact, then fly with individual plates
// of the two icy worlds. Their transverse spread collapses as they turn
// the corner. The last glint lies on the exact lensed orbit of its plate.
vec2 icePoint(int k,int world,float P,float start,float birth,vec3 kick,vec2 normal) {
  float age=P-birth;
  // The leading ice runs a little ahead of its plate. Recover the
  // plate's own time once the crystals have stretched into a stream.
  float lead=kick.z*smoothstep(.0,.028,P-start)*(1.-smoothstep(.69,.77,P));
  vec2 point=acPosition(k,max(P+lead,start),false);
  if(P<start+.009) {
    float then=min(P,start);
    vec2 home=worldAt(world,then);
    if(P<start) point+=home-worldAt(world,start);
    vec2 seam=home+normal*worldRadius(world,then);
    point=mix(seam,point,smoothstep(birth,start+.009,P));
  }
  float fan=(1.-exp(-age/.008))*(1.-smoothstep(.015,.26,acTurns));
  float curl=-.42*smoothstep(.0,.028,age)-3.6*min(acTurns,.26);
  return point+rot(curl)*kick.xy*fan;
}
void iceCrystal(int id,float P) {
  vec4 banks=dd(int(dd(17).w)+4);
  int j=id%int(banks.y+banks.w);
  int k=j<int(banks.y) ? int(banks.x)+j : int(banks.z)+j-int(banks.y);
  int base=shardBase()+k*${SHARD_TEXELS};
  vec4 plate=dd(base+5);
  float start=dd(base+1).y;
  vec2 a=hash2(vec2(float(id),13.7)), b=hash2(vec2(float(id),74.2));
  vec2 c=hash2(vec2(float(id),3.9));
  float birth=plate.y-plate.z*(.97-.92*a.x*a.x);
  if(P<=birth){gl_Position=GONE;return;}
  int world=int(plate.w);
  float angle=worldCell(world,3).z;
  vec2 normal=vec2(cos(angle),sin(angle));
  vec2 crosswise=vec2(-normal.y,normal.x);
  float theta=TAU*b.x;
  float radial=(.61+2.59*b.y*b.y)*plate.x;
  vec2 fan=radial*(crosswise*sin(theta)-normal*(.73*cos(theta)+.19));
  vec3 kick=vec3(fan,.012*(c.x-.32));
  vec2 next=icePoint(k,world,P+.00065,start,birth,kick,normal);
  vec2 point=icePoint(k,world,P,start,birth,kick,normal);
  float heat=smoothstep(.16+.09*c.x,.48+.13*c.x,acTurns);
  float joined=smoothstep(.48+.14*a.y,.92,acTurns);
  if(joined>=1.){gl_Position=GONE;return;}
  vec2 motion=next-point;
  float speed=length(motion);
  vec2 tangent=speed<.001 ? crosswise : motion/speed;
  float width=clamp(.083*dd(23).z,1.63,4.1)*(.51+.72*c.y);
  float extent=width+min(speed*1.28,width*7.);
  vGrainUV=QUAD[gl_VertexID]*2.-1.;
  point+=mat2(tangent,vec2(-tangent.y,tangent.x))*(vec2(extent,width)*vGrainUV);
  float light=(.13+.79*a.y*a.y)*smoothstep(.0,.003,P-birth);
  light*=.38+.62*smoothstep(.0,.017,P-birth);
  light*=.75+.25*sin(15.*c.x+acTurns*42.+(P-birth)*247.);
  vDust=vec4(light*(1.-joined)*sqrt(width/extent),-1.,heat,c.y);
  projectShadow(point,trFrame(dd(0).xy,dd(19),P),P);
  gl_Position=raceProject(vec3(point*uRegion.zw/dd(0).xy,0.));
}

vec2 ringPath(float P, float start, vec2 home, vec2 initial, vec4 spread, vec4 m, vec4 end, vec4 meta) {
  float t = max(P-start,0.);
  vec2 guide = acOrbit(m,end,meta.y,max(P,start));
  float feed = smoothstep(.0,spread.z,t);
  float angular = atan(sin(home.y-initial.y), cos(home.y-initial.y));
  // Pull the near and far arcs clear at different rates. No chord
  // through the pupil, even for a grain launched from the far rim.
  float shear = (acTimeOf(max(P,start))-acTimeOf(start))*spread.x*(.45+.55*smoothstep(.0,.041,t));
  float phase = guide.y + angular*(1.-.68*feed) + shear;
  phase -= uOrbitPhase;
  float radius = mix(home.x, guide.x+spread.y, feed);
  radius += (1.-feed)*(guide.x-initial.x)*.66;
  vec2 pos = vec2(cos(phase),sin(phase))*max(2.72,radius);
  float lens = acLensStrength(P)*smoothstep(.0,.026,t);
  vec2 image = lens>0. ? acLens(pos,lens,false) : pos*vec2(1.,.34202014);
  // Near and far ice lift out of the ring plane in opposite directions.
  // Bring both wakes back onto the guiding orbit as they turn inward.
  float rise = (1.-exp(-t/.014))*(1.-smoothstep(.027,.083,t));
  image += vec2(-1.8*rise*rise,spread.w*rise);
  return dd(24).xy + trRotate(image)*meta.z;
}
void main() {
  vec4 contact=dd(10);
  float P=transitP(uH);
  if(gl_InstanceID>=uFirst){iceCrystal(gl_InstanceID-uFirst,P);return;}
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
  float delay=(1.1*(1.-side)+.7*rand.y)/2.9;
  float start=contact.y+.016*delay;
  float age=P-start;
  // Follow the whole ring into the guiding stream. Its light can join
  // the continuous disc only once both the near and far arcs are in it.
  float visible=smoothstep(-.001,.003,age)*(1.-smoothstep(.746+.025*seed.y,.839,P));
  float strand = smoothstep(.0,.75,abs(sin(a+.4))+.21*rand.y);
  visible*=mix(1.,.34+.66*strand,smoothstep(.003,.028,age));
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
  float lift=sign(sin(a))*(2.03+.71*abs(sin(a))+.21*band+.48*seed.y);
  vec4 spread=vec4(.021*arc+.013*(band-.67)-.008,1.35*(rr-2.)+.64*arc+.45*(seed.y-.5),
                   .063+.022*arc+.013*band+.007*(rand.y-.5),lift);
  vec2 point=ringPath(P,start,home,initial,spread,m,end,meta);
  vec2 next=ringPath(P+.00078,start,home,initial,spread,m,end,meta);
  vec2 tangent=next-point;
  float speed=length(tangent);
  tangent=speed<.0001 ? axis : tangent/speed;
  vec2 wh=dd(0).xy;
  float width=clamp(.21*meta.z,1.46,3.35)*(.64+.62*seed.x);
  width*=mix(.34,1.,smoothstep(.003,.029,age));
  width*=1.-.53*smoothstep(.655,.746,P);
  float extent=width+min(speed*2.05,width*8.);
  vGrainUV=QUAD[gl_VertexID]*2.-1.;
  point+=mat2(tangent,vec2(-tangent.y,tangent.x))*(vec2(extent,width)*vGrainUV);
  vDust=vec4(visible*(.24+1.33*seed.y*seed.y)*sqrt(width/extent),band,smoothstep(.012,.104,age),seed.y);
  projectShadow(point,trFrame(wh,dd(19),P),P);
  gl_Position=raceProject(vec3(point*uRegion.zw/wh,0.));
}`;
export const RING_FS = /* glsl */ `
uniform float uNight;
in vec2 vGrainUV;
flat in vec4 vDust;
void main(){
  float r=dot(vGrainUV,vGrainUV);
  float grain=exp(-10.*r)+.17*exp(-3.8*r);
  vec3 tint=mix(vec3(1.,.37,.037),vec3(1.,.62,.16),vDust.y);
  tint=mix(tint,vec3(.78,.91,1.),smoothstep(.83,.99,vDust.w));
  tint=mix(tint,mix(vec3(1.,.66,.35),vec3(.97,.31,.079),uNight),vDust.z);
  if(vDust.y<0.) {
    vec3 ice=mix(vec3(.13,.43,1.),vec3(.64,.86,1.),vDust.w);
    tint=mix(ice,vec3(1.,.57,.23),vDust.z);
  }
  o=vec4(tint*(grain*vDust.x*shadowVisibility()),0.);
}`;
