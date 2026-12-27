import { VARIANTS, DENSITY } from './filaments.js';
import { vs, fs, transmission } from './light.js';
import { KNOTS } from './anatomy.js';
import { CAPTURE } from './pigment.js';
import { dose } from './deposition.js';
import { role, contour } from './condensation.js';

// A Lagrangian surface. u runs along the bank, v crosses the
// rolling lip. A finer grid only subdivides the same population. No
// state from the previous frame, and no camera axes in the flow field.
export const foldV =
  vs +
  dose +
  contour +
  `
layout(location=6) in vec4 anchor;    // world xyz, original radius
layout(location=7) in vec4 current;   // yaw, tilt, bank phase, winding
layout(location=8) in vec4 times;     // departure, arrival, sweep, subdivision
layout(location=9) in vec4 material;  // role, free edge, bank layer, reserve
layout(location=10) in vec4 stream;   // shared bend, signed peel duration
uniform highp sampler2D guides;
uniform highp sampler3D cage;
uniform float strike,attenuation;
${transmission}
out vec2 label;
// Sample these at an *occupied* point. On a thin fold the pixel
// centre can fall far outside the contributing triangle. Extrapolating
// mass or clearance there creates isolated flashes. Keep label and
// range at pixel centres for their screen-space derivatives.
centroid out vec4 depthInfo;
centroid out vec4 foldInfo;
flat out vec3 dyeInfo;

vec2 spiral(vec2 p, vec2 pivot, float r, float angle){
  vec2 d=(p-pivot)/r;
  return pivot+rot(angle*exp2(-dot(d,d)))*(p-pivot);
}
// Narrow recirculations roll under a lip or depression in the carving.
// The core is stretched, so more light comes back through its centre.
vec2 hollow(vec2 p,vec2 c,vec2 r,float v) {
  vec2 q=(p-c)/r;
  float k=v*exp2(-dot(q,q));
  return c+r*sqrt(1.+5.7*k)*(rot(1.58*k)*q);
}
// Each shear displaces one axis as a function of the OTHER two. Their
// composition preserves volume, but turns a sheet over on itself.
vec3 shear(vec3 p,float w,float d,float t0){
  p.x+=d*sin(w*(p.y+.56*p.z)+t0);
  p.z+=d*.67*sin(w*(p.x+.75*p.y)-t0*.82);
  p.y+=d*sin(w*(.83*p.x-p.z)-t0*.63);
  return p;
}

vec3 suspension(float u,float v,float skin) {
  float seed=current.z;
  float age=seed+t*(.29+.061*sin(seed));
  float twist=3.84*v+3.46*u+age*.74+skin;
  // Secondary rolls double back around the primary axis. The two lips
  // have different winding speeds but share material coordinates.
  twist+=.54*sin(6.61*u-1.34*v+age)+.436*sin(7.3*v+1.4*age);
  float ridge=2.68*twist+.79*sin(4.1*u+3.3*v-.73*age);
  float lateral=skin-seed;
  vec3 p;
  p.x=u*(.86+.51*u*u)+.077*sin(twist+.4);
  p.y=.173*v*v*v+.077*v+.196*sin(twist)+.182*sin(4.25*u+age)+.059*lateral;
  p.z=.169*cos(twist)+.116*cos(5.1*u-.68*age)+.081*lateral;
  p.yz+=.054*vec2(cos(ridge),sin(ridge))*(.71+.36*sin(7.3*u-age));
  p.xz=rot(.156*cos(.7*age))*p.xz;
  p.yz=rot(.82*sin(age*.58))*p.yz;
  p=shear(p,3.84,.117,age*.73);
  p.xy=spiral(p.xy,vec2(-.59+.16*sin(age),.12),.463,-3.64+1.32*sin(age));
  p.xy=spiral(p.xy,vec2(.55,-.12+.12*cos(age)),.42,3.76+1.47*cos(.84*age));
  p.yz=spiral(p.yz,vec2(.05,-.04),.37,1.83*sin(.84*age));
  p.xy=spiral(p.xy,vec2(.04,.105),.316,2.13*sin(1.23*age));
  p=shear(p,8.3,.056,-age*.8+.22);
  p.xy=spiral(p.xy,vec2(-.75,.03),.189,2.46*cos(age*1.11));
  p.xy=spiral(p.xy,vec2(.6,.19),.173,-2.34*sin(age*1.08));
  p.xy=spiral(p.xy,vec2(.06*sin(age),-.061),.174,2.68*sin(age*1.17));
  p.yz=spiral(p.yz,vec2(.13,.05),.181,-2.23*cos(.641*age));
  p=shear(p,17.6,.0244,age*1.31);
  p=shear(p,39.9,.0081,-age*1.64+.45);
  p=shear(p,83.,.0031,age*1.81);
  p.y*=1.18+.34*sin(1.31*seed+.8*u);
  p.xy=rot(current.y+.31*sin(age*.63))*p.xy;
  p.xz=rot(current.x+.24*sin(age*.43))*p.xz;
  return anchor.xyz+anchor.w*p;
}

vec3 row(float u,float i) {
  vec2 extent=vec2(textureSize(guides,0));
  return textureLod(guides,vec2(.5+u*${KNOTS - 1}.,extra.x+i+.5)/extent,0.).xyz;
}
float inside(vec3 p) {
  vec3 uv=(p+vec3(.5,.12,.5))/vec3(1.,data.z+.24,1.);
  return (textureLod(cage,uv,0.).r-.5)*.24;
}

// Flow along the length of a guide, folding the transverse section
// through a third dimension. The two faces of a roll are distinct even
// at a tangent to the silhouette. A common velocity field carries small
// branches back into the surrounding current.
vec3 interior(float u,float v,float k,float landed,out float bound,out float compression) {
  float s=extra.z<0. ? 1.-u : u;
  vec3 rest=row(s,3.);
  vec4 d=milestones(rest,data.z,data.y);
  float g=angles.w;
  float begin=max(landed,d.z);
  bound=smoothstep(begin,min(1.,max(begin+.04,d.w)),g);
  compression=smoothstep(d.x,d.y+.065,g);
  float free=1.-bound;
  float live=(1.-.46*compression)*free;
  // The advancing lip carries momentum into the guide. Its first
  // turn overshoots the final station and rolls back to join the core.
  float elapsed=max(0.,g-landed);
  float lap=exp2(-13.8*elapsed)*(cos(elapsed*34.7)+.27566*sin(elapsed*34.7));
  s-=sign(extra.z)*.33*live*u*(1.-u)*lap;
  vec3 spine=row(s,0.);
  float roll=k+1.93*s+.53*sin(k-6.31*s)+6.38*v;
  float billow=sin(6.28*s+1.16*k)+.43*cos(9.71*s-k);
  float width=1.034+.117*billow+.054*sin(13.3*s+1.7*k);
  width*=1.-.073*compression;
  float lip=2.16*roll+.79*sin(8.2*s+k);
  float fine=4.71*lip+2.7*billow+.69*sin(2.01*lip+5.4*s);
  float edge=.508*v+1.142*v*v*v+(.088+.209*abs(v))*sin(roll)+.043*sin(lip)
             +.023*cos(2.17*lip+2.*k)+.009*sin(fine);
  vec3 p=spine+width*((edge+.087*billow)*row(s,1.)+
    ((.63+.197*v*v)*cos(roll)+.156*sin(lip+.72)+.064*cos(2.33*lip+3.*s))*row(s,2.));
  float age=data.w+t*.82;
  float stem=smoothstep(.127,.291,spine.y);
  float head=smoothstep(.62,.86,spine.y);
  float freedom=1.;
  if(material.x==${role.N}.) {
    vec2 c=vec2(-.133,.483)+.013*vec2(sin(age),cos(age));
    p.xy=spiral(p.xy,c,.168,live*(.31+.17*sin(age)));
    p.xy=spiral(p.xy,vec2(.096,.742),.098,live*(-.42+.18*cos(age)));
    // The outermost branches of the mane can stream free of the head.
    p.x-=material.y*live*.041*smoothstep(.23,.53,p.y)*(.6+.4*cos(roll));
    p.x+=live*.012*sin(12.7*p.y+age)*head;
    p.xy=spiral(p.xy,vec2(-.373,.707),.064,-2.57*live);
    p.xy=spiral(p.xy,vec2(-.345,.467),.062,1.48*live);
    p.xy=spiral(p.xy,vec2(-.268,.341),.058,live*(1.81+.64*sin(age)));
    p.xy=spiral(p.xy,vec2(.044,.324),.066,-1.12*live);
    p.xy=spiral(p.xy,vec2(-.28,.919),.064,-2.56*live);
    // Carry a second turnover down the free edge of the mane. The
    // inboard wall shares it but slips under the first at depth.
    p.xy=spiral(p.xy,vec2(-.242,.846+.024*sin(21.*p.z+age)),.072,live*(.47+.22*sin(.81*age)));
    p.xy=spiral(p.xy,vec2(-.19,.573+.016*cos(18.*p.z+age)),.097,-live*1.16);
    p.xy=spiral(p.xy,vec2(-.321,.499),.045,2.49*live);
    float rim=(1.-bound)*smoothstep(.47,.636,p.y);
    p.xy=hollow(p.xy,vec2(.151,.804),vec2(.0079,.0118),rim);
    p.xy=hollow(p.xy,vec2(.323,.618),vec2(.0162,.0134),rim*smoothstep(.13,.36,g));
    // A wider turnover drives the underside of the jaw up into
    // the cheek, still letting the thin lower lip trail free.
    p.xy=hollow(p.xy,vec2(.12,.546),vec2(.076,.06),.48*rim);
    p.y-=.011*live*smoothstep(.285,.38,p.x)*smoothstep(.43,.55,p.y);
  }else if(material.x!=${role.S}.){
    float body=smoothstep(.12,.34,p.y);
    // The axial torque decays at cut faces. The surrounding flow
    // can still cross a lip, but does not revolve the entire opening.
    if(material.x==${role.K}.) freedom=1.-.94*smoothstep(.967,1.113,p.y);
    if(material.x==${role.Q}.) freedom=1.-.86*smoothstep(.88,1.031,p.y);
    if(material.x==${role.B}.) freedom=1.-.94*smoothstep(.579,.725,p.y);
    if(material.x==${role.R}.) freedom=1.-.92*smoothstep(.626,.794,p.y);
    p.xz=rot(live*freedom*(.76*sin(8.7*p.y+age)+.44*cos(age+4.*p.z))*body)*p.xz;
  }
  // The heavy fluid at the foot retains horizontal angular momentum.
  // Carry the crest into a counter-rotating torus under the collar.
  if(material.x!=${role.S}.) p.xz=rot((1.-stem)*live*.77*sin(age+3.71*p.y))*p.xz;
  float stir=live*mix(.31,.95,stem)*(1.-.34*head)*(.39+.61*freedom);
  if(stem<1. && material.x!=${role.S}.){
    vec2 foot=vec2(length(p.xz),p.y);
    float turn=(1.-stem)*live*(material.x==${role.N}. ? .75 : 1.);
    float channel=sin(11.2*p.x-.69*age+.64*sin(p.z*13.+age));
    vec2 swivel=spiral(foot,vec2(.231,.095),.083,turn*1.76*sin(1.52*age+6.*p.x));
    swivel.y+=turn*.016*channel*sin(36.1*swivel.y+2.86*swivel.x);
    swivel.x+=turn*.012*sin(56.*swivel.y+.82*age+channel);
    if(material.x==${role.N}.) {
      swivel=mix(swivel,foot,.59);
      float y=(swivel.y-.185)*32.;
      float rise=exp(-y*y);
      float rake=sin(7.6*p.x+age*1.22+2.41*p.z);
      swivel.y+=turn*.009*rake*(1.-.74*rise);
      swivel.x+=turn*.015*rake;
    }
    float cap=(swivel.y-.192)/.028;
    float hem=(swivel.y-.078)/.044;
    p.xz*=swivel.x/max(.002,foot.x)*(1.+turn*(.132*exp2(-cap*cap)+.087*exp2(-hem*hem)));
    p.y=swivel.y;
    if(material.x==${role.N}.) {
      // A pair of flattened eddies in the fast part of the torus.
      // Wet layers at different depths turn over at different phases.
      float wave=sin(.88*age+6.*p.z);
      float roll=turn*smoothstep(.003,.055,p.y);
      vec2 q=p.xy*vec2(1.,3.92);
      q=spiral(q,vec2(-.017+.028*wave,.298),.173,(5.78+.46*wave)*roll);
      q=spiral(q,vec2(.183,.388+.047*wave),.093,-2.68*roll);
      p.xy=q/vec2(1.,3.92);
      p.y+=turn*.032*exp2(-abs(p.y)*42.);
    }
  }
  if(material.x==${role.N}.) stir*=.77;
  p=shear(p,11.76,.012*stir,age);
  p=shear(p,24.1,.0093*stir,-1.3*age);
  p=shear(p,51.7,.0057*stir,age*1.1);
  p=shear(p,103.,.00345*stir,age*1.67);
  p=shear(p,219.,.00151*stir,age*.92);

  // Translate the whole roll back to the carving while it still has
  // width. The last bit of its cross section goes into the surface.
  float close=smoothstep(max(landed,d.z-.042),min(1.,max(begin+.04,d.w-.023)),g);
  p+=close*(rest-spine)-bound*.27*(p-spine);
  // A permeable wall. Only constrain the last part of a fold. Keep
  // the voids under a jaw, through the mitre and between merlons open.
  if(material.x==${role.S}.) {
    vec2 front=vec2(.18,.065)*sin(vec2(age,-age));
    p.xz=spiral(p.xz,front,.362,live*2.58);
    p.xz=spiral(p.xz,vec2(-.321,.282),.182,-live*2.14);
    p.y+=.094*live*sin(7.*p.x+age+1.18*sin(9.*p.z-age));
    p=mix(p,clamp(p,vec3(-.5,-.063,-.5),vec3(.5,.063,.5)),1.-live);
  }else{
    float dist=inside(p);
    if(dist<.004) {
      const vec3 dx=vec3(.016,0.,0.);
      vec3 n=vec3(inside(p+dx)-inside(p-dx),
        inside(p+dx.yxz)-inside(p-dx.yxz),inside(p+dx.yzx)-inside(p-dx.yzx));
      float contain=mix(.197,.57,compression)*mix(1.,.16,material.y)+.345*(1.-freedom);
      if(material.x==${role.N}.) contain*=1.-stem*(1.-smoothstep(.685,.914,g));
      p+=n/max(.018,length(n))*(.004-dist)*mix(contain,1.,bound);
    }
  }
  return center.xyz+center.w*turn(crest(p,material.x,g));
}

float entrain(float a,float u,float v,float k) {
  // One turning front per source. A little slip runs across it, so the
  // crest winds ahead of its own skirts. Both end velocities match the
  // moving surfaces on either side of the journey.
  float wind=current.w, arm=current.z+.19*wind;
  float slip=.16*sin(v*4.6+arm+4.7*a+.61*sin(7.*v+arm))+.093*v+.08*sin(k+3.*u);
  a+=a*(1.-a)*slip;
  return smoothstep(0.,1.,a*(.84+.16*a));
}

vec3 channelFlow(vec3 P,vec3 Q,float s,float u,float v,float k) {
  float wind=current.w, arm=current.z+.19*wind;
  float mid=sin(3.14159265*s);
  vec3 heart=center.xyz+center.w*turn(vec3(0.,.53*data.z,0.));
  vec3 tow=heart-anchor.xyz;
  float len=max(.001,length(tow));
  vec3 axis=tow/len, side=stream.xyz;
  vec3 roll=cross(axis,side);
  // Different tributaries take the inside and outside of a common
  // bend. The far end turns against it and rolls back over the neck.
  float reach=min(len,3.51*center.w);
  float arc=.265+.134*sin(arm*2.37)+.026*sin(k+u*2.);
  float angle=wind*(s*2.2-.31)+.19*cos(arm+t*.61)+.22*v;
  vec3 normal=cos(angle)*side+sin(angle)*roll;
  vec3 binormal=cos(angle)*roll-sin(angle)*side;
  vec3 pos=mix(anchor.xyz,heart,s)+reach*mid*(
    arc*normal+(.142*cos(5.51*s+arm)+.021*sin(8.12*s+k))*binormal);
  // Preserve the folds already visible on the plume. Stretch along
  // their original axis first, keeping some of the rolled edge all
  // the way to the last turn. Then fan into the anatomical currents.
  vec3 carried=P-anchor.xyz;
  float draw=smoothstep(0.,.39,s);
  float tail=(1.-.952*draw)*(1.-smoothstep(.45,.69,s));
  pos+=tail*carried+axis*(.064*draw*(1.-smoothstep(.28,.69,s))*dot(carried,axis));
  pos+=smoothstep(.49,.958,s)*(Q-heart);
  // In the central channel neighbouring folds line up under tension,
  // while the free margins keep turning over the converging core.
  float az=wind*12.3*s-.72*t+arm+4.28*v+.29*k;
  float width=(.073+.042*cos(arm-11.9*s+.46*t))*(.93+.28*sin(k+1.64*s));
  pos+=center.w*mid*(normal*(width*(1.48*v*v*v+.84*sin(az))+.029*sin(8.*s+k))+
       binormal*(width*cos(az)+.066*sin(6.*s+arm))+.037*axis*sin(k+az*.83));
  // The outside lip comes round later, then rejoins the narrow stem.
  float lobe=cos(3.6*v+.47*sin(11.*v-arm)+arm);
  float whirl=2.52*v+8.6*s*wind+.41*sin(az)+arm;
  pos+=mid*center.w*lobe*((.113*sin(whirl)+.052*cos(k+5.*s))*normal
                          +.111*cos(whirl)*binormal);
  // The pressure drop rolls the spine over a travelling depression.
  float knot=.44+.19*sin(.87*t+arm);
  vec2 eddy=vec2((s-knot)*len/center.w,.086*cos(arm*2.)+.034*v);
  vec2 loop=spiral(eddy,vec2(0.),.313+.119*cos(arm),2.94*mid*sin(arm+.82));
  pos+=center.w*((loop.x-eddy.x)*axis+(loop.y-eddy.y)*normal);
  vec3 q=(pos-heart)/center.w;
  q.xy=spiral(q.xy,vec2(-.76,.58),.54,2.1*sin(.48*t+data.w)*mid);
  q.xy=spiral(q.xy,vec2(.76,-.54),.57,-2.2*cos(.61*t+data.w)*mid);
  q.yz=spiral(q.yz,vec2(.53,.42),.32,1.74*cos(.7*t)*mid);
  q.xy=spiral(q.xy,vec2(-.45,-.35),.29,1.73*cos(.45*t)*mid);
  q=shear(q,4.71,.095*mid,.46*t);
  q=shear(q,10.2,.039*mid,-.56*t+arm);
  q=shear(q,23.7,.014*mid,.68*t);
  q=shear(q,52.2,.0061*mid,-.81*t);
  q=shear(q,118.,.0022*mid,.98*t);
  return heart+q*center.w;
}
void main(){
  label=a.xy-n.xy*(1.-times.w);
  float u=label.x,v=label.y*2.-1., g=angles.w;
  // A reversed departure still samples the very same skin, including
  // its material texture. Only the order of delivery is reversed.
  float order=stream.w<0. ? 1.-u : u;
  float depart=times.x+order*abs(stream.w);
  float arrive=times.y+order*times.z;
  float travel=material.w>.5 ? 0. : sat((g-depart)/(arrive-depart));
  float phase=extra.w, k=phase+t*.79;
  vec3 pos=vec3(0.);
  float bound=0.,pack=0.;
  // Evaluate the two expensive surfaces only where the bridge has
  // nonzero weight, including the short overlap as it enters the body.
  float s=(travel>0. && travel<1.) ? entrain(travel,order,v,k) : travel;
  if(s<.69) {
    // The part which stays in the reservoir turns in the same eddies
    // on neighbouring laminations. Withdrawing one reveals the others.
    pos=suspension(2.*u-1.,v,material.w>.5 ? phase : current.z+material.z);
  }
  if(travel>0.) {
    vec3 seat=vec3(0.);
    if(s>.49) seat=interior(order,v,k,arrive,bound,pack);
    pos=travel>=1. ? seat : channelFlow(pos,seat,s,order,v,k);
  }
  gl_Position=project(pos);
  // Water varies over much larger distances than a pleat. Interpolate
  // both its transmittance and the return path to the lens.
  float clear=transmission(range)*(1.-smoothstep(12.,29.,attenuation*range));
  float returnLight=exp2(-.646*clamp(range*attenuation,.1,12.));
  float bed=1.-smoothstep(10.66,14.,t)*(1.-smoothstep(-1.42,-.98,pos.y));
  // A stretched sheet carries its full mass. Four layers compress into
  // the original optical section by the time they enter the carving.
  // The giant knights start this turn farther out from the surface.
  float size=smoothstep(1.77,3.06,center.w);
  float packing=1.+${CAPTURE - 1}.*smoothstep(.777-.446*size,.986-.142*size,travel);
  depthInfo=vec4(clear,extra.y*(1.-bound)/packing,returnLight,immersion()*bed*smoothstep(.26,1.23,range));
  foldInfo=vec4(smoothstep(0.,.36,travel),pack*smoothstep(.49,.88,s),
    mix(.083,.013,smoothstep(0.,.82,travel)),mix(62.,26.,smoothstep(.57,.99,travel)));
  dyeInfo=vec3(data.x,floor(fract(current.z*1.83)*${VARIANTS}.),anchor.w*anchor.w);
}`;

export const foldF =
  fs +
  `
in vec2 label;
centroid in vec4 depthInfo;
centroid in vec4 foldInfo;
flat in vec3 dyeInfo;
uniform highp sampler2DArray fibres;
uniform highp sampler2D wetScreen;
uniform bool integrate, porous;
void main(){
  // Projected area of each parcel in a pixel. Integral 6u(1-u) = 1.
  // Inverting the area Jacobian makes the same mass thin out when
  // stretched and deepen at tangencies, even seen from the back.
  vec2 uv=label, dx=dFdx(uv), dy=dFdy(uv);
  float scale=.5*res.y*lens.y*gl_FragCoord.w;
  float area=abs(dx.x*dy.y-dx.y*dy.x)*scale*scale;
  uv=clamp(uv,0.,1.);
  float crossSection=texture(fibres,vec3(uv,dyeInfo.y)).r*${DENSITY}.;
  float mass=depthInfo.y*6.*uv.x*(1.-uv.x)*crossSection;
  // A membrane has a finite thickness, even at a perfect tangent.
  // Before a layer peels off, a common minimum projected area makes
  // its contribution identical whether submitted alone or with its
  // neighbours. The roll narrows as the sheet stretches out.
  float section=mix(.124*dyeInfo.z,1.12*mass,foldInfo.x);
  float spread=area*section;
  vec2 slope=scale*vec2(dFdx(range),dFdy(range));
  // Bound the optical path at grazing angles. A finite cross section
  // covers part of the footprint even when the mid-plane collapses to
  // a line. This also band-limits subpixel pleats in the far field.
  float footprint=foldInfo.z*dot(slope,slope)+foldInfo.w*(dot(dx,dx)+dot(dy,dy));
  float tau=min(32.,1.12*mass*area*inversesqrt(1.+spread*spread+footprint));
  float visibility=depthInfo.w;
  float black=dyeInfo.x;
  float thick=smoothstep(.14,1.63,tau);
  // The apparent slope of the fold also controls how much of the
  // diffuse window is scattered back. Recover its normal from depth
  // derivatives, including the off-axis part of the camera.
  vec2 ray=(2.*gl_FragCoord.xy/res-1.-lens.zw)/lens.xy;

  const vec3 sun=vec3(-.445,.781,.439);
  vec3 lamp=vec3(dot(sun,right),dot(sun,up),-dot(sun,fwd));
  vec3 normal=normalize(vec3(slope,1.+dot(slope,ray)));
  float face=abs(dot(normal,lamp));
  float key=.31*windowLight+.26*shaft+.43*face*face;
  if(integrate) {
    // Extinction adds along the ray. The front of the column receives
    // more weight in the colour estimate; it never changes the mass.
    float clear=depthInfo.x;
    if(porous) {
      vec2 skin=texelFetch(wetScreen,ivec2(gl_FragCoord.xy),0).rg;
      // skin holds coverage and range * coverage / 16. Compare in
      // those units to soften lightly occupied pixels without dividing
      // by a coverage that can fall to zero.
      float behind=clamp(.31+10.*(range*skin.x-16.*skin.y),0.,1.);
      visibility*=1.-skin.x*behind;
    }
    float dye=tau*visibility*clear;
    float weight=dye*depthInfo.z;
    // Separate the illuminance of the folds from the proportion
    // of carbon. A dense ivory pool can be in shadow, too.
    float light=key+.096*thick*(1.-2.*black)+.28*foldInfo.y*(face-.612);
    // The compressed turns collect a narrower reflection of the
    // window. Each crease still shades the water behind it.
    float glint=abs(dot(normal,normalize(lamp+vec3(0.,0.,1.))));
    float soft=.293*glint*glint;
    float shade=clamp(.54*crossSection-.65,0.,1.);
    light+=black*foldInfo.y*(soft-.285*windowLight+.13-.286*shade);
    outColor=vec4(black*weight,light*weight,weight,dye);
    return;
  }
  float alpha=(1.-exp(-tau))*visibility*(1.-smoothstep(12.,29.,attenuation*range));
  vec3 milk=mix(vec3(.72,.687,.876),vec3(1.,.994,.94),.44+.62*key+.14*thick);
  vec3 carbon=mix(vec3(.016,.011,.041),vec3(.078,.06,.13),key*(1.-.68*thick));
  outColor=vec4(fog(mix(milk,carbon,black),range),alpha);
}`;
