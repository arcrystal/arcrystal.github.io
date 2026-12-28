import { VARIANTS, DENSITY } from './filaments.js';
import { vs, fs, transmission } from './light.js';
import { KNOTS } from './anatomy.js';
import { dose } from './deposition.js';
import { role, contour } from './condensation.js';
import { SUPPLY } from './pigment.js';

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
layout(location=9) in vec4 material;  // role, extra circuits, bank layer, reserve flag or -span
layout(location=10) in vec4 stream;   // shared bend, signed peel duration
layout(location=11) in vec4 flow;     // bend, transit, path time, inlet or negative reach
uniform highp sampler2D guides;
uniform highp sampler3D cage;
uniform int sectionCut,destination;
uniform bool liquidOnly;
centroid out vec3 lamina;
uniform float strike,attenuation;
${transmission}
out vec2 label;
// Sample these at an *occupied* point. On a thin fold the pixel
// centre can fall far outside the contributing triangle. Extrapolating
// mass or clearance there creates isolated flashes. Keep label and
// range at pixel centres for their screen-space derivatives.
centroid out vec4 depthInfo;
centroid out vec4 foldInfo;
flat out vec2 dyeInfo;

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

// A falling column rolls out under its own wake. The inner part is
// still descending while the outer lip curls back up around it. Labels
// run around the cap and then back across the roll to the stem.
vec3 mushroom(float u,float v,float skin) {
  float pale=1.-data.x;
  float age=flow.w>2. ? t-2.18+.05*pale : t-1.22-.2*pale;
  float seed=current.z;
  float growth=smoothstep(.05,1.25,age);
  float spin=seed+age*(.72-.38*pale);
  // A toroidal vortex around the stagnation point. In a vertical
  // section the leading sheet spreads out into a spiral, lifting at
  // the perimeter before turning back into the falling jet.
  float a=1.78-3.49*u+.39*sin(spin+5.5*u)+.18*v;
  float lobes=sin(3.*a+spin)+.43*cos(5.*a-1.31*spin)+.28*sin(9.*a+.87*spin);
  float az=2.*a-.81*spin;
  float curl=2.51+(4.36+1.53*growth)*v+1.05*age+.42*lobes+.31*cos(az);
  float coil=mix(.48,.126,smoothstep(-.83,1.,v))*(1.+.16*cos(az)+.126*lobes);
  float r=.59+.091*lobes+coil*sin(curl)+.047*sin(2.*curl-az);
  float y=.118-coil*cos(curl)+.13*v+.084*cos(az)+.078*lobes+.04*(skin-seed);
  // The inside feeds the perimeter. A second row of developing
  // lobes trails the first as the ring starts to break up.
  float neck=1.-smoothstep(-1.,-.41,v);
  r=mix(r,.145+.044*lobes,neck);
  y+=neck*.63;
  vec3 p=vec3(r*cos(a),y,r*sin(a));
  p.xz=rot(.43*p.y+.07*spin)*p.xz;
  p.xy=rot(.108*cos(spin)-.14+.27*pale)*p.xy;
  p=shear(p,4.67,.073,.61*spin);
  p.xy=spiral(p.xy,vec2(.66,.16),.292,1.73+.81*sin(spin));
  p.yz=spiral(p.yz,vec2(-.1,.51),.32,-2.13-.63*cos(spin*1.62));
  p.xy=spiral(p.xy,vec2(-.596,.15),.311,-1.81-.78*sin(.72*spin));
  p.xy=spiral(p.xy,vec2(.36,-.113),.21,2.93+.73*sin(spin));
  p.xy=spiral(p.xy,vec2(-.41,-.091),.215,-2.31-.67*cos(spin));
  p=shear(p,10.43,.049,spin*1.14);
  p=shear(p,18.9,.021,-spin*.82);
  p=shear(p,43.5,.0089,spin*1.46);
  p=shear(p,92.,.0033,-spin*1.65);
  float extent=flow.w>2. ? .12+.77*smoothstep(.14,.99,age) :
    .079+1.16*smoothstep(.08,1.03,age)-.185*smoothstep(1.24,2.08,age)
    +.171*smoothstep(.02,.24,age)*(1.-smoothstep(.24,.81,age));
  return anchor.xyz+anchor.w*p*extent;
}
vec3 suspension(float u,float v,float skin) {
  if(flow.w>0.) return mushroom(u,v,skin);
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
  // Along a bend, draw out the roll before adding its fine creases.
  // Advect both the folded lip (p.x) and its original label (u) so
  // the return curls open out along the length of the current.
  bool longFold=flow.w<0.;
  if(longFold) {
    float swell=3.62*u+.68*age;
    float stretch=-flow.w/anchor.w-1.;
    p.x+=stretch*mix(u,p.x,.53);
    p.yz=rot(.94*cos(swell-.37*age))*p.yz;
    p.y+=.238*sin(swell)+.12*cos(6.3*u-.53*age);
    p.z+=.46*cos(swell-.35*age);
    p=shear(p,3.61,.136,age*1.12);
    p=shear(p,9.09,.046,-age*.92);
  }
  p=shear(p,17.6,.0244,age*1.31);
  float ripple=seed+rippleTime*(.29+.061*sin(seed));
  p=shear(p,39.9,.0081,-ripple*1.64+.45);
  p=shear(p,83.,.0031,ripple*1.81);
  p.y*=1.18+.34*sin(1.31*seed+.8*u);
  // Limit the swing of the longer ends as the water rolls.
  p.xy=rot(current.y+(longFold ? .133 : .31)*sin(age*.63))*p.xy;
  p.xz=rot(current.x+(longFold ? .09 : .24)*sin(age*.43))*p.xz;
  return anchor.xyz+anchor.w*p;
}

vec4 station(float u,float i) {
  vec2 extent=vec2(textureSize(guides,0));
  return textureLod(guides,vec2(.5+u*${KNOTS - 1}.,extra.x+i+.5)/extent,0.);
}
vec3 row(float u,float i) { return station(u,i).xyz; }
float inside(vec3 p) {
  vec3 uv=(p+vec3(.5,.12,.5))/vec3(1.,data.z+.24,1.);
  return (textureLod(cage,uv,0.).r-.5)*.24;
}

// Flow along the length of a guide, folding the transverse section
// through a third dimension. The two faces of a roll are distinct even
// at a tangent to the silhouette. A common velocity field carries small
// branches back into the surrounding current.
vec3 interior(float u,float v,float k,float arrival,out float bound,out float compression) {
  // The first lip travels furthest. Everyone moves together until
  // braking, even on a return through a fork. The integral of this
  // velocity profile is one full station interval.
  float extent=1.+material.y-u;
  float landed=arrival+flow.y*extent;
  float g=angles.w;
  float q=sat((g-arrival)/max(.000001,landed-arrival));
  float phase=extent*(q<.64 ? q/.82 : 1.-(1.-q)*(1.-q)/.5904);
  float s=material.y>0. ? fract(phase) : phase;
  vec4 node=station(s,0.);
  vec3 spine=node.xyz;
  vec3 rest=row(1.-u,3.);

  // Respond to pressure where we are. Only when braking do we feel
  // the bed beneath us. Otherwise neighbouring labels would already
  // part on a common upstream edge, before they reach the fork.
  vec4 d=milestones(mix(spine,rest,smoothstep(.64,1.,q)),data.z,data.y);
  float begin=max(landed,d.z);
  foldInfo.x=smoothstep(d.z-.036,d.w,g)*smoothstep(.56,.98,q);
  // Integrate the falling local velocity in closed form. Once the
  // fold beds in, every crease holds still even behind an open pore.
  float end=min(1.,max(begin+.06,d.w+.054));
  float widthLock=max(.00001,end-begin);
  float z=sat((g-begin)/widthLock);
  float lag=-material.w*(max(0.,g-end)+widthLock*z*z*z*(1.-.5*z));
  k-=.79*lag;
  bound=z*z*(3.-2.*z);
  bound=bound*bound*bound;
  compression=smoothstep(d.x,max(d.x+.005,d.y),g);
  lamina.y=smoothstep(d.y,d.z+.01,g);
  float free=1.-bound;
  float live=(1.-.41*compression)*free;
  // Carry the texture and pitch of the roll upstream. Without this
  // lead a wide moving sheet would hit the mouth like a rigid strip.
  float lead=max(0.,arrival-g)*flow.z/(.82*flow.y);
  float clock=phase*flow.z-lead/(1.+1.27*lead);
  // A broad ridge of pigment rides each returning strip. Its phase is
  // a parcel label, so a crest follows the bend and reappears at a fork.
  float returning=step(.5,material.y)*(1.-bound);
  float crestU=6.283185*u+extra.w;
  float braid=sin(crestU+.46*sin(2.*crestU)+1.8*v);
  float ribbon=returning*(.63*braid+.37*cos(1.67*crestU-2.29*v));
  float roll=k+.71*ribbon+1.93*clock+.53*sin(k-6.31*clock)+6.38*v;
  float billow=sin(6.28*clock+1.16*k)+.43*cos(9.71*clock-k);
  float width=1.015+.117*billow+.054*sin(13.3*phase+1.7*k);
  // Local pressure pushes the margins of the pleat into the gaps
  // between neighbouring currents before the liquid locks.
  width*=1.+.059*compression+.35*lamina.y;
  // Entrain a concentrated ribbon in the middle of a roll. Slip
  // grows towards the margins, carrying thin, translucent skirts.
  float margin=smoothstep(.007,.82,abs(v));
  width*=.381+.724*margin+.199*cos(8.33*clock+k);
  width*=1.-.29*ribbon;
  float lip=2.16*roll+.79*sin(8.2*phase+k);
  float fine=3.87*lip+2.14*billow+.49*sin(2.01*lip+5.4*phase);
  float edge=.508*v+1.142*v*v*v+(.088+.209*abs(v))*sin(roll)+.043*sin(lip)
             +.023*cos(2.17*lip+2.*k)+.006*sin(fine);
  vec3 p=spine+width*((edge+.087*billow)*row(s,1.)+
    ((.63+.197*v*v)*cos(roll)+.156*sin(lip+.72)+.064*cos(2.33*lip+3.*phase))*row(s,2.));
  float age=data.w+(rippleTime-lag)*.82;
  float stem=smoothstep(.127,.291,spine.y);
  float head=smoothstep(.62,.86,spine.y);
  float freedom=1.;
  if(material.x==${role.N}.) {
    // Drag from neighbouring folds tempers the longest free
    // margins on a return within the shoulder.
    vec3 reach=p-spine;
    float pocket=(1.-node.w)*smoothstep(.058,.154,spine.x);
    float border=mix(.175,.072,head);
    float wide=dot(reach,reach)/(border*border);
    p=mix(p,spine+reach*inversesqrt(1.+1.3*wide),pocket);
    vec2 c=vec2(-.157,.437)+.013*vec2(sin(age),cos(age));
    p.xy=spiral(p.xy,c,.16,live*(.247+.127*sin(age)));
    p.xy=spiral(p.xy,vec2(.068,.694),.076,live*(.642+.23*cos(age+9.*p.z)));
    // The outermost branches of the mane can stream free of the head.
    float edge=node.w*live, flutter=sin(27.*spine.x+17.*spine.y+2.*k);
    p.xy+=edge*(.012+.011*cos(roll))*(1.-.31*smoothstep(.824,.955,spine.y))*vec2(flutter-.26,cos(age+24.*spine.x+18.*spine.z));
    p.z+=.03*edge*margin*sin(1.56*roll+age);
    p.x+=live*.007*sin(12.7*p.y+age)*head;
    // The mane sweeps back under the arch as pressure reaches the
    // cheek. The tips keep curling past the outline during the flyby.
    p.x+=smoothstep(.33,.66,g)*live*node.w*.49*max(0.,-.224-p.x);
    p.xy=spiral(p.xy,vec2(-.32,.73),.068,-1.55*live);
    p.xy=spiral(p.xy,vec2(-.369,.521),.051,2.05*live);
    p.xy=spiral(p.xy,vec2(-.257,.315+.013*cos(age+11.*p.z)),.082,live*(-.914+.73*sin(age+7.*p.z)));
    p.xy=spiral(p.xy,vec2(.036,.314),.073,-1.26*live);
    p.xy=spiral(p.xy,vec2(.272,.381),.068,-.87*live);
    p.xy=spiral(p.xy,vec2(.21,.228),.083,.61*live);
    p.xy=spiral(p.xy,vec2(-.281,.855),.058,.56*live);
    // Carry a second turnover down the free edge of the mane. The
    // inboard wall shares it but slips under the first at depth.
    p.xy=spiral(p.xy,vec2(-.242,.846+.024*sin(21.*p.z+age)),.072,live*(.47+.22*sin(.81*age)));
    p.xy=spiral(p.xy,vec2(-.231,.559+.015*cos(16.*p.z+age)),.113,live*(.04+.23*cos(age+3.*p.z)));
    p.xy=spiral(p.xy,vec2(-.283,.457),.059,.57*live);
    float rim=(1.-bound)*smoothstep(.47,.636,p.y);
    p.xy=hollow(p.xy,vec2(.155,.796),vec2(.012,.0097),1.22*smoothstep(.1,.4,g)*rim);
    p.xy=spiral(p.xy,vec2(.155,.796),.024,live*(2.4+.24*cos(8.*p.z+age)));
    p.xy=hollow(p.xy,vec2(.314,.617),vec2(.017,.015),1.08*rim*smoothstep(.1,.32,g));
    // A wider turnover drives the underside of the jaw up into
    // the cheek, still letting the thin lower lip trail free.
    p.xy=hollow(p.xy,vec2(.152,.532),vec2(.067,.055),.363*rim);
    p.xy=spiral(p.xy,vec2(.271,.456+.014*sin(age)),.054,live*1.03);
    p.xy=spiral(p.xy,vec2(.116,.272),.092,-.58*live);
    p.xy=spiral(p.xy,vec2(-.242,.705),.078,-.83*live);
    p.xy=spiral(p.xy,vec2(-.337,.873),.06,live*(2.46+.61*sin(age+12.*p.z)));
    p.y-=.011*live*smoothstep(.285,.38,p.x)*smoothstep(.43,.55,p.y);
  }else if(material.x!=${role.S}.){
    float body=smoothstep(.12,.34,p.y);
    // The axial torque decays at cut faces. The surrounding flow
    // can still cross a lip, but does not revolve the entire opening.
    if(material.x==${role.K}.) {
      // The broad turn under the cross rolls back before its outer
      // edge can catch on the arms. Leave the rising branch free.
      float heave=max(0.,p.y-1.024);
      float ratio=heave/.051;
      float crown=1.-smoothstep(1.018,1.101,spine.y);
      p.y-=crown*heave*(1.-inversesqrt(1.+ratio*ratio));
      freedom=1.-.94*smoothstep(.967,1.113,p.y);
    }
    if(material.x==${role.Q}.) freedom=1.-.86*smoothstep(.88,1.031,p.y);
    if(material.x==${role.B}.) freedom=1.-.94*smoothstep(.579,.725,p.y);
    if(material.x==${role.R}.) freedom=1.-.92*smoothstep(.626,.794,p.y);
    p.xz=rot(live*freedom*(.76*sin(8.7*p.y+age)+.44*cos(age+4.*p.z))*body)*p.xz;
  }
  // The heavy fluid at the foot retains horizontal angular momentum.
  // Carry the crest into a counter-rotating torus under the collar.
  if(material.x!=${role.S}.) p.xz=rot((1.-stem)*live*.48*sin(age+3.71*p.y))*p.xz;
  float stir=live*mix(.31,.95,stem)*(1.-.34*head)*(.39+.61*freedom);
  if(stem<1. && material.x!=${role.S}.){
    vec2 foot=vec2(length(p.xz),p.y);
    float turn=(1.-stem)*live*(material.x==${role.N}. ? .46 : .58);
    float channel=sin(11.2*p.x-.69*age+.64*sin(p.z*13.+age));
    vec2 swivel=spiral(foot,vec2(.231,.095),.083,turn*1.76*sin(1.52*age+6.*p.x));
    swivel.y+=turn*.016*channel*sin(36.1*swivel.y+2.86*swivel.x);
    swivel.x+=turn*.012*sin(56.*swivel.y+.82*age+channel);
    if(material.x==${role.N}.) {
      swivel=mix(swivel,foot,.77);
      float y=(swivel.y-.185)*32.;
      float rise=exp(-y*y);
      float rake=sin(7.6*p.x+age*1.22+2.41*p.z);
      swivel.y+=turn*.006*rake*(1.-.74*rise);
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
      p.y+=turn*.019*exp2(-abs(p.y)*27.);
      p.y+=turn*1.97*max(0.,.039-p.y);
    }
  }
  if(material.x==${role.N}.) stir*=.757+.18*node.w-.39*head;
  p=shear(p,11.76,.012*stir,age);
  p=shear(p,24.1,.0093*stir,-1.3*age);
  p=shear(p,51.7,.0041*stir,age*1.1);
  p=shear(p,103.,.0021*stir,age*1.67);
  p=shear(p,219.,.00092*stir,age*.92);

  // A fold entrains the liquid either side of it. Advect all three
  // dimensions with a shared local current. Every turn is measured in
  // the piece's own coordinates, independently of the moving lens.
  if(material.x!=${role.S}.) {
    float dt=-material.w*(g-.516);
    float speed=3.87*dt*inversesqrt(1.+14.72*dt*dt);
    float wind=speed*smoothstep(0.,.078,q)*free;
    float shaft=wind*freedom;
    // At the pedestal the moving train takes the long way around
    // the axis before climbing back into the narrow stem.
    p.xz=rot(shaft*(1.-stem)*(.84+.13*sin(17.*p.y)))*p.xz;
    if(material.x==${role.N}.) {
      // Two pockets in the arch of the neck and another under
      // the brow. Their axes are oblique through the chest.
      vec2 neck=p.xy*vec2(1.,.858);
      float along=p.z*.1;
      float spin=wind*.62;
      neck=spiral(neck,vec2(-.047+along,.347),0.119,spin*1.17);
      neck=spiral(neck,vec2(.024-along,.656),.077,-spin*.79);
      neck=spiral(neck,vec2(-.069-along,.507),.084,-spin*.83);
      p.xy=neck/vec2(1.,.858);
      float rise=smoothstep(.02,.17,q)*free;
      float train=dt*6.95;
      float swell=15.7*p.y-4.8*p.x+4.91*p.z-train;
      float twist=.61*sin(swell)+.39*cos(1.42*swell+4.32*p.x-.71*train);
      float arch=stem*(1.-.66*head)*(1.-smoothstep(.106,.275,p.x));
      float swing=rise*arch*twist;
      p.zy=spiral(p.zy,vec2(.017,.522+.263*p.x),.117,-.75*spin);
      p.xz=rot(.236*swing)*p.xz;
      p.x+=.032*swing;
      p.y+=rise*arch*.016*sin(11.34*p.x+13.7*p.z-train+.5*swell);
    } else {
      p.xz=rot(shaft*stem*(.63+.59*cos(9.*p.y)))*p.xz;
      vec2 loop=vec2(length(p.xz),p.y);
      vec2 crest=spiral(loop,vec2(.137,.41*data.z),.086,shaft*1.33*smoothstep(.014,.071,loop.x));
      p.xz*=crest.x/max(.0001,loop.x);
      p.y=crest.y;
    }
  }
  // Translate the whole roll back to the carving while it still has
  // width. The last bit of its cross section goes into the surface.
  // Drag on the exposed fringe starts turning it back on its
  // braking lap. A long return starts earlier than a short one,
  // without interrupting a common inlet or jumping the fork.
  float slack=0.;
  if(material.x==${role.N}.)
    slack=node.w*smoothstep(.035,.136,length(rest-spine));
  float early=min(.104,.31*(landed-arrival))*slack;
  float close=smoothstep(max(landed-early,d.z-.042-.067*slack),
      min(1.,max(begin+.06,d.w+.011)),g);
  // Carry a stray fold back along a curl. A straight contraction
  // across an undercut would pull a taut chord through the opening.
  float draw=4.*close*(1.-close)*node.w;
  vec3 pull=rest-spine;
  p+=close*pull-bound*.207*(p-spine);
  if(material.x==${role.N}.) {
    float bow=sin(16.*rest.y+.79*age+7.1*spine.x);
    p.xy+=draw*(.214+.253*bow)*vec2(-pull.y,pull.x);
    p.xy=spiral(p.xy,vec2(.188+.027*sin(age),.515),.064,-1.85*draw);
    p.z+=draw*.24*length(pull)*cos(7.*spine.y+age);
  }
  // A permeable wall. Only constrain the last part of a fold. Keep
  // the voids under a jaw, through the mitre and between merlons open.
  if(material.x==${role.S}.) {
    // The sheet breaks over one side of the low current. An oblique
    // shear rolls over the leading corner and falls back through the
    // middle. Each bed has its own axis, slope and returning eddies.
    float calm=(1.-.43*compression)*live*(1.-.83*lamina.y);
    float push=data.w+(rippleTime-lag)*.48;
    float skew=sin(3.4*data.w);
    vec2 front=vec2(.27,.16)*sin(vec2(push,-age));
    vec2 wake=vec2(.29,.28)*vec2(cos(age),sin(push*1.86));
    vec2 q=rot(1.44*skew)*p.xz;
    q.x+=calm*(q.y*(.75*cos(push)+.19)+.051*sin(12.4*q.y+push));
    q.y+=calm*(q.x*(.56*sin(age)-.16)+.045*cos(9.2*q.x-age));
    q=spiral(q,front,.43,calm*(2.68*skew+1.26));
    q=spiral(q,-wake,.261,-calm*2.59);
    q=spiral(q,wake,.164,calm*2.86);
    p.xz=rot(-1.44*skew+.98*calm*sin(push*.82))*q;
    p.y+=.157*calm*sin(7.*p.x+age+1.18*sin(9.*p.z-age));
    // Spread a crest laterally under its own weight before the
    // thickness becomes uniform. A scant distant fold remains loose.
    float press=lamina.y*(1.-bound);
    p.xz*=1.+.184*press;
    p.y*=1.-.42*press;
    vec3 limit=vec3(.5,.063,.5);
    p=mix(p,clamp(p,-limit,limit),1.-calm);
  }else{
    float dist=inside(p);
    if(dist<.004) {
      const vec3 dx=vec3(.016,0.,0.);
      vec3 n=vec3(inside(p+dx)-inside(p-dx),
        inside(p+dx.yxz)-inside(p-dx.yxz),inside(p+dx.yzx)-inside(p-dx.yzx));
      float contain=mix(.197,.57,compression)*mix(1.,.16,node.w)+.345*(1.-freedom);
      if(material.x==${role.N}.) {
        contain*=1.-stem*(1.-smoothstep(.685,.914,g));
        // Between opposing faces the closest surface flips. The long
        // curl has its own return address and can cross this divide.
        contain*=smoothstep(-.078,-.013,dist);
      }
      vec3 inward=n/max(.018,length(n))*(.004-dist);
      if(material.x!=${role.N}.) {
        // The signed field has a finite range. Out on the skirts
        // its gradient vanishes. Follow the moving interior of this
        // fold before that happens, so a lip cannot spring back out.
        vec3 returnTo=mix(spine,rest,close);
        inward=mix(inward,.69*(returnTo-p),smoothstep(.044,.101,-dist));
      }
      p+=inward*mix(contain,1.,bound);
      // Far from the carving the distance gradient can change sign
      // across a single pleat. The label's return address always knows
      // which side of an undercut to take. Leave the packed core alone.
      p=mix(p,rest,bound*smoothstep(.019,.084,-dist));
    }
  }
  // The last margins are worked into the thickness of the bed.
  // Each has an address sampled inside the true cutting surface.
  p=mix(p,rest,bound*smoothstep(.924,1.,g));
  return center.xyz+center.w*turn(crest(p,material.x,g));
}

float entrain(float a,float u,float v,float k) {
  // One turning front per source. A little slip runs across it, so the
  // crest winds ahead of its own skirts. Both end velocities match the
  // moving surfaces on either side of the journey.
  float wind=current.w, arm=current.z+.19*wind;
  float slip=.16*sin(v*4.6+arm+4.7*a+.61*sin(7.*v+arm))+.093*v+.08*sin(k+3.*u);
  a+=a*(1.-a)*slip;
  float s=smoothstep(0.,1.,a*(.88+.12*a));
  if(flow.x==2.) s+=.062*sin(6.283185*s);
  return s;
}

// The first two pulls have different handedness. The ivory tip
// overshoots the stem and folds back in from the far side. The carbon
// one turns beneath it. Both carry the curl on the falling mushroom.
vec3 plungeFlow(vec3 P,vec3 Q,float s,float u,float v,float k) {
  float ivory=flow.x-1.;
  vec3 heart=center.xyz+center.w*turn(vec3(0.,.41*data.z,0.));
  float d=sin(s*3.14159265);
  vec3 origin=anchor.xyz;
  // Rolls a little below the inlet are taken up in the same bend.
  vec3 junction=mix(vec3(-.67,.64,16.86),vec3(.41,1.04,17.46),ivory);
  // The western shoulder slips over the hook. The dark eastern
  // inlet dives under the sheet and turns back through its foot.
  if(flow.w>3.) {
    origin=mix(origin,vec3(2.39,-1.64,14.62),smoothstep(.01,.67,s));
    origin.y-=.71*d;
  } else if(flow.w>2.) {
    origin=mix(origin,junction,smoothstep(.0,.42,s));
    origin.y+=.61*d*(1.-smoothstep(.35,.78,s));
  } else origin=mix(origin,junction,smoothstep(.06,.53,s));
  vec3 wing=mix(vec3(-.16,-.5,.19),vec3(-.15,-.03,-.14),ivory);
  vec3 p=mix(origin,heart,s)+d*wing;
  float phase=mix(current.z,.52,ivory)+t*.91;
  float roll=phase+6.12*s+3.29*v+.26*sin(11.*v+phase)+.058*k;
  float q=sin(3.07*v+.41*sin(7.1*v+phase)+1.5*phase);
  float detour=.11+.39*ivory;
  p.y+=d*(.51*cos(6.71*s+1.02)-.05*ivory+.029*sin(roll));
  p.xz+=d*detour*(.47+.156*q)*vec2(cos(5.7*s+.14),-sin(5.7*s+.14));
  // Two curled, nested sheets get stretched on different sides of the
  // bend. The split is in v so the original veins run through it.
  float fork=sin(4.34*s+.47*v+.61);
  float lip=sin(4.92*v+phase*.64+.69*cos(4.1*v));
  float fan=.098+.066*sin(phase-9.2*s)+.026*sin(k);
  p+=d*(fan*vec3(cos(roll),1.26*v*v*v+.6*sin(roll),.69*cos(roll+.95))+
    .104*lip*vec3(.76*fork,cos(3.2*s-.05),1.)+
    vec3(.029*sin(k+roll),.033*cos(k+1.86*s),.052*sin(phase+k)));
  p+=(P-anchor.xyz)*(1.-smoothstep(.0,.34,s));
  p+=smoothstep(.73,.962,s)*(Q-heart);
  vec3 l=p-heart;
  l.xy=spiral(l.xy,vec2(-1.23,-.42),.446,-2.76*d);
  l.yz=spiral(l.yz,vec2(.26,.39),.24,1.4*d);
  l=shear(l,4.21,.061*d,.38*t);
  l=shear(l,8.77,.022*d,-.69*t+phase);
  l=shear(l,18.64,.012*d,1.07*rippleTime);
  l=shear(l,43.71,.0051*d,-1.31*rippleTime);
  l=shear(l,110.4,.0023*d,1.67*rippleTime);
  return heart+l;
}
// The high chambers have more than one way in. A pair of sweeps
// meet outside the piece and run parallel before they part inside.
// Each is a volume in the piece's own frame. No eye/theatre space.
vec3 gather(vec3 P,vec3 Q,float s,float u,float v,float k) {
  float f=extra.z;
  float a=f+.63*t;
  float wind=current.w;
  float r=center.w;
  vec3 e=center.xyz;
  vec3 origin=(anchor.xyz-e)/r;
  vec3 inlet=stream.xyz;
  vec3 side=normalize(inlet-vec3(0.,.43*data.z,0.));
  vec3 x=normalize(cross(side,vec3(.21,.96,.15))),y=cross(side,x);
  float mid=sin(3.14159265*s);
  float deflect=wind*2.53+.63*sin(current.z*4.+t*.45);
  vec3 buoy=x*cos(deflect)+y*sin(deflect);
  // The pocket sways with the main roll. On the outside of the arc
  // the original tangential velocity persists in the unravelling lip.
  vec3 fork=inlet+.124*(x*cos(a)+y*sin(a));
  float distance=min(2.1,length(origin)*.62);
  vec3 crest=origin+turn(buoy)*mid*(.21*distance+.11*v);
  vec3 p=mix(crest,turn(fork),smoothstep(.012,.695,s));
  // Stretch a recognisable section of each parent across the bight.
  // Preserve its fine markings. The large eddies are squeezed first.
  float tail=(1.-.904*smoothstep(.02,.438,s))*(1.-smoothstep(.49,.69,s));
  p+=tail*(P-anchor.xyz)/r;
  float arch=a+3.57*s+.13*wind+.29*sin(3.54*s-.39*k);
  vec3 drift=x*cos(arch)+y*sin(arch);
  // Carry the lip around the far shoulder before the turn back in.
  float lobe=cos(3.3*v+1.49*a+.66*sin(9.7*v-1.26*a));
  float az=5.441*v+8.*s+f-.9*t+.19*k+.303*sin(9.*v+.816*k);
  float reach=(.109+.062*cos(a-11.1*s))*(.9+.22*cos(k+7.*s));
  vec3 rib=reach*(x*(1.69*v*v*v+.93*cos(az))+y*(sin(az)+.65*v));
  rib+=.066*lobe*(x*cos(a+7.43*s)+y*sin(7.43*s+a)+side*cos(az+.86));
  rib+=.038*sin(3.81*k+5.13*s)*buoy;
  float inner=smoothstep(.50,.939,s);
  vec3 swirl=(.128+.137*sin(6.6*s+f))*drift;
  // A shear loop carried by the bight makes the outgoing edge fold
  // under the curl. It tends to zero at both ends of the trip.
  vec3 curve=turn(side*(.17*cos(8.*s+f)+.061*v)+swirl+rib);
  float fold=4.*inner*(1.-inner);
  vec3 twist=x*cos(1.1*az+5.*s)+y*sin(1.1*az+5.*s);
  p=mix(p,(Q-e)/r,inner)+mid*curve+.082*fold*turn(twist);
  p.xy=spiral(p.xy,vec2(-.21,.204),.32,1.03*fold*sin(3.54*s+f));
  p=shear(p,4.78,.073*mid,.61*t+f);
  p=shear(p,9.4,.034*mid,-.69*t+f);
  p=shear(p,19.5,.0174*mid,.9*rippleTime+f);
  p=shear(p,41.3,.0071*mid,-1.12*rippleTime);
  p=shear(p,96.,.0027*mid,1.47*rippleTime);
  return e+p*r;
}
vec3 channelFlow(vec3 P,vec3 Q,float s,float u,float v,float k) {
  if(flow.x<0.) return gather(P,Q,s,u,v,k);
  if(flow.x==1.||flow.x==2.) return plungeFlow(P,Q,s,u,v,k);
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
  q=shear(q,23.7,.014*mid,.68*rippleTime);
  q=shear(q,52.2,.0061*mid,-.81*rippleTime);
  q=shear(q,118.,.0022*mid,.98*rippleTime);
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
  lamina=vec3(0.);
  foldInfo.x=0.;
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
    if(s>.6 && travel<1.) {
      // Extend the mouth tangent upstream in units of path time.
      // The travelling lip enters with finite velocity even while its
      // banks and the receiver move relative to each other.
      vec3 velocity=(row(.01,0.)-row(0.,0.))/(.0082*flow.y);
      float distance=(arrive-g)*length(velocity);
      float ripple=sin(6.68*v+1.29*k+1.6*distance+1.43*sin(2.83*v-.83*distance));
      // A broad incoming loop flattens as it meets a finer tributary.
      float radius=.056+.013*sin(k-.67*distance+3.62*v)+.025*ripple;
      vec3 dir=velocity/max(.0001,length(velocity));
      vec3 wing=row(0.,1.),uphill=row(0.,2.);
      if(material.x==${role.N}.) {
        float slender=1.-smoothstep(.051,.088,length(wing));
        radius*=1.-(.52+.24*slender)*smoothstep(.32,.646,row(0.,0.).y);
      }
      float arch=k+2.47*distance+v*3.65+.472*ripple+.368*cos(8.*v+k);
      vec3 lift=wing*cos(arch)+uphill*sin(arch);
      float angle=distance/(radius+(.198+.029*sin(4.47*v+k))*distance);
      vec3 arc=dir*sin(angle)+lift/max(.0001,length(lift))*(1.-cos(angle));
      pos-=center.w*radius*turn(arc)*smoothstep(.61,.924,s);
    }
  }
  gl_Position=project(pos);
  // Water varies over much larger distances than a pleat. Interpolate
  // both its transmittance and the return path to the lens.
  float clear=transmission(range);
  float returnLight=exp2(-.646*clamp(range*attenuation,.1,12.));
  // The residual population descends through the stirred silt.
  float floorY=mix(-11.63,-1.42,smoothstep(10.48,13.95,t));
  float bed=smoothstep(floorY-.33,floorY+.42,pos.y);
  // A locked grain still absorbs or scatters light. Keep it at its
  // address until the corresponding opaque patch really occludes
  // it. The liquid-only study explicitly removes locked material.
  depthInfo=vec4(clear,extra.y*(liquidOnly ? 1.-bound : 1.),returnLight,immersion()*bed);
  // The reach of a cross section changes with strain. The long,
  // branched horse has particularly fine skirts. As local deposits
  // close their pores, the compressed section fills the footprint
  // again. Neither term divides by the quantity of dye carried.
  float horse=float(material.x==${role.N}.);
  float rangeOfFlow=mix(.045,.017,horse);
  float strain=smoothstep(mix(.51,.27,horse),mix(.948,.92,horse),travel);
  float diffuse=mix(.184,.03,horse);
  float sheet=float(material.x==${role.S}.);
  float force=pack*pack;
  force*=force;
  float close=mix(.211,.318+.637*force*force,horse)*pack+.138*lamina.y;
  // As the raised patch takes up the wet roll, flatten the full
  // width of the section against it. The crest still scatters.
  rangeOfFlow=mix(rangeOfFlow,.024,sheet);
  close+=sheet*(.32*pack+.22*lamina.y);
  // The gaps between ivory platelets close under pressure, down to
  // the same fine section that is already present in the carbon.
  close+=(1.-data.x)*(1.-sheet)*.686*foldInfo.x;
  // Follow the contracting roll along its curved path. Using the
  // reservoir radius through the bend blurs away the narrowest crests.
  // The section opens again as the tributaries part at the inlet.
  float neck=smoothstep(.02,.48,s);
  float lip=.29+.71*smoothstep(.41,.98,s);
  lamina=vec3(mix(.096*anchor.w*anchor.w,lip*rangeOfFlow*center.w*center.w,neck),
              mix(1.,min(1.,diffuse+close),strain),
              smoothstep(.06,.43,s)*(1.-smoothstep(.67,.99,s)));
  // Diagnostic cuts follow labels, including the opposite departure
  // order on the inner layer of a roll. No spatial bounds are used.
  if(sectionCut==1 && g<arrive) depthInfo.y=0.;
  if(sectionCut==-1 && material.w<0. && g>=arrive) depthInfo.y=0.;
  if(abs(sectionCut)==2) {
    bool chosen=destination<0 || destination==int(data.y);
    bool carrying=chosen && material.w<0. && g>=depart && g<arrive;
    if(carrying!=(sectionCut==2)) depthInfo.y=0.;
  }
  foldInfo=vec4(foldInfo.x,pack*smoothstep(.49,.88,s),
    mix(.083,.0032,neck),mix(62.,16.,neck));
  dyeInfo=vec2(data.x,floor(fract(current.z*1.83)*${VARIANTS}.));
}`;

export const foldF =
  fs +
  `
in vec2 label;
centroid in vec3 lamina;
centroid in vec4 depthInfo;
centroid in vec4 foldInfo;
flat in vec2 dyeInfo;
uniform highp sampler2DArray fibres;
uniform vec4 lightDirection;
uniform bool integrate;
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
  float section=lamina.x;
  float spread=area*section;
  vec2 slope=scale*vec2(dFdx(range),dFdy(range));
  // Bound the optical path at grazing angles. A finite cross section
  // covers part of the footprint even when the mid-plane collapses to
  // a line. This also band-limits subpixel pleats in the far field.
  float footprint=foldInfo.z*dot(slope,slope)+foldInfo.w*(dot(dx,dx)+dot(dy,dy));
  // Leave headroom for tightly folded crests in the half-float target.
  // Keep the per-fragment safety limit in the same units as the supply.
  float tau=min(${32 * SUPPLY}.,1.12*mass*lamina.y*area*inversesqrt(1.+spread*spread+footprint));
  float visibility=depthInfo.w;
  float black=dyeInfo.x;
  float thick=smoothstep(.14,1.63,tau);
  // The apparent slope of the fold also controls how much of the
  // diffuse window is scattered back. Recover its normal from depth
  // derivatives, including the off-axis part of the camera.
  vec2 ray=(2.*gl_FragCoord.xy/res-1.-lens.zw)/lens.xy;

  vec3 normal=normalize(vec3(slope,1.+dot(slope,ray)));
  float lightCos=dot(normal,lightDirection.xyz);
  float face=abs(lightCos);
  float key=.31*windowLight+.26*shaft+.43*face*face;
  // Drawn-out crests catch the window on the ivory side and screen
  // it on the carbon side. This changes only the light returned.
  float crestLight=lamina.z*(.14+.24*smoothstep(.35,3.8,crossSection));
  key=clamp(key+crestLight*(1.-1.83*black),0.,1.);
  if(integrate) {
    // Extinction adds along the ray. The front of the column receives
    // more weight in the colour estimate; it never changes the mass.
    float clear=depthInfo.x;
    float dye=tau*visibility*clear;
    float weight=dye*depthInfo.z;
    // Separate the illuminance of the folds from the proportion
    // of carbon. A dense ivory pool can be in shadow, too.
    float pressed=foldInfo.y;
    float light=mix(key,.41*windowLight+.23*shaft+.18*face+.095,pressed*.66)
                +.096*thick*(1.-2.*black);
    // A column of freely suspended ink has no compressed meniscus.
    // Skip the reflection work until the first turn reaches a junction.
    if (foldInfo.y>0. || foldInfo.x>0.) {
      float glint=(lightCos+normal.z)*lightDirection.w;
      float lobe=glint*glint;
      float soft=.276*lobe;
      float shade=clamp(.54*crossSection-.65,0.,1.);
      float press=.165*(face-.612);
      if(black>.5)press+=soft-.262*windowLight+.133-.346*shade;
      else {
        float vein=smoothstep(.71,4.63,crossSection);
        // Light penetrates the fibres of a crest. On the reverse
        // side the folded edge screens the light from the trough.
        press+=-.041+.293*vein-.11*thick+.112*sin(14.*uv.x+uv.y*5.)+.23*(face-.48);
      }
      light+=foldInfo.y*press;
      // Narrow wet reflections stay attached to the actual pleat as
      // it comes to rest and a solid face begins to carry the light.
      if(foldInfo.x>0.){
        lobe*=lobe;
        float reflection=lobe*lobe*(.61+.39*shaft);
        float film=reflection+.48*soft-.28*shade+.095;
        // Multiple scattering between closing white platelets
        // softens the deepest shadows before a face is exposed.
        // Carbon still absorbs these returns.
        float milk=.14*(film-.118)+.658*(.534+.064*face+.082*(windowLight-.49)-light);
        float lacquer=.324*film+.68*(.294-light);
        light+=foldInfo.x*mix(milk,lacquer,black);
      }
    }
    outColor=vec4(black*weight,light*weight,weight,dye);
    return;
  }
  float alpha=(1.-pow(1.+tau/.71,-.71))*visibility;
  vec3 milk=mix(vec3(.72,.687,.876),vec3(1.,.994,.94),.44+.62*key+.14*thick);
  vec3 carbon=mix(vec3(.016,.011,.041),vec3(.078,.06,.13),key*(1.-.68*thick));
  outColor=vec4(fog(mix(milk,carbon,black),range),alpha);
}`;
