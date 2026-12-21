import { vs, fs } from './light.js';
import { INLET_SAMPLES } from './currents.js';
import { DETAIL } from '../staunton.js';

export const role = { K: 1, Q: 2, B: 3, N: 4, R: 5, P: 6, S: 7 };

// data: 0 ivory / 1 carbon, 0 turned / 1 square / 2 rim, height, seed.
// angles.w is local deposition time. The same moving front shapes the
// incoming ribbons and the body. The higher profiles start folded inside it.
const form = vs+`
out vec3 coord,point,normal;
out vec4 ink;
out vec2 state;
float level(float g){return smoothstep(.04,.956,g);}
void send(vec3 p,vec3 norm,float rough,float wet){
  coord=p;
  normal=turn(norm);
  point=center.xyz+center.w*turn(p);
  ink=data;
  state=vec2(rough,wet);
  gl_Position=project(point);
}
`;
export const bodyV = form+`
// The piece comes out of suspension in stages. The supporting foot turns
// first. The rest of the volume still feels the shear of the incoming roll
// as the final undercuts are made. r: original distance from the axis.
vec3 deposit(vec3 a,float v,float g,float h,float seed,out float moving){
  int kind=int(extra.w);
  float az=atan(a.z,a.x+.000001);
  float r=length(a.xz);
  float drift=seed-t*2.6;
  float roll=(sin(2.*az+8.*v+drift)+.38*sin(5.*az-17.*v-drift))*smoothstep(.0,.13,r);
  float y=level(g), close=smoothstep(.42,.91,g);
  float fluid=1.-smoothstep(.28+.42*v,.60+.4*v,g);
  float fill=1.-smoothstep(.64,.965,g);
  vec3 q=a;
  if(kind==${role.N}){
    // A membrane under the jaw initially joins the muzzle to the chest.
    // Its lower edge withdraws up the neck. The ears crest one after another.
    float chest=smoothstep(.16,.47,a.y)*(1.-smoothstep(.53,.65,a.y));
    chest*=1.-smoothstep(.126,.23,a.x);
    float web=1.-smoothstep(.71+.105*v,.93+.06*v,g);
    float bridge=chest*smoothstep(-.041,.148,a.x)*web;
    q.x=mix(q.x,.292+.011*roll,bridge);
    q.z*=1.-.32*bridge;
    q.x-=.039*smoothstep(.09,.35,a.x)*fill;
    q.y+=.027*fill*smoothstep(.09,.33,a.x);
    q.y-=.107*smoothstep(.81,1.,v)*(1.-smoothstep(.72,.98,g+.035*sin(az)));
    fluid=max(fluid,web*chest);
  }else if(kind==${role.R}){
    // The liquid parapet starts as one closed rim. Stretch each existing
    // sector into the gap, then let the six slots cut down to the floor.
    float slot=${DETAIL.crenel[1]}, floorY=h-slot;
    if(a.y>floorY && r>.1){
      float u=(a.y-floorY)/slot;
      float stepA=1.04719755, sector=stepA*floor(az/stepA+.5);
      float end=stepA*.5-asin(${DETAIL.crenel[0]/2}/r);
      float cut=smoothstep(.82,.991,g+.035*u+.012*sin(3.*sector+seed));
      q.xz=rot((az-sector)*(stepA*.5/end-1.)*(1.-cut))*q.xz;
      q.y+=u*fill*(.046+.026*roll);
    }
  }else if(kind==${role.B}){
    // Compress the two sides of the mitre along the normal to its slit.
    vec2 root=vec2(${DETAIL.slit[0]},${DETAIL.slit[1]});
    vec2 axis=normalize(vec2(${DETAIL.slit[2]},${DETAIL.slit[3]})-root);
    vec2 normal=vec2(-axis.y,axis.x);
    float u=dot(a.xy-root,axis), d=dot(a.xy-root,normal);
    float closeSlit=1.-smoothstep(.81,.981,g+.18*u);
    q.xy-=normal*clamp(d,-.034,.034)*closeSlit*smoothstep(-.095,.0,u)*(1.-smoothstep(.034,.13,abs(d)));
    q.x-=.114*fill*smoothstep(.62,1.,v);
  }else if(kind==${role.Q}){
    // A fluted lip feeds the coronet. Draw it up one bead at a time.
    float petal=smoothstep(.7,.86,v);
    float ripple=cos(8.*az)*smoothstep(.0,.13,r);
    q.y+=petal*fill*(.038*ripple+.082*roll-.018);
    q.xz*=1.+petal*fill*(.33+.12*ripple);
  }else if(kind==${role.P}){
    // A heavy bead rounds up from the side. The neck pinches below it.
    float bead=smoothstep(.57,.8,v);
    q.x+=bead*.076*fill;
    q.xz*=1.+fill*(.69*bead+.31*sin(3.141593*v));
    q.y+=.105*bead*fill;
  }
  // Compress the remaining liquid into a heaving cap. Only the free
  // material can travel up the helix. The lower sections have seated.
  float rise=smoothstep(.0,.29,g);
  float cap=1.-smoothstep(-.21,.08,y-v);
  q.y=mix(q.y,h*(y+.046+.036*roll),cap*(1.-close));
  float bend=fluid*(1.-close)*(kind==${role.N}?.24:.58);
  q.xz=rot(bend*(v*3.2+.56*roll))*q.xz;
  q.xz+=fluid*vec2(.077*sin(v*5.+drift),.068*cos(v*7.+drift));
  q.xz*=1.+fluid*(.086*roll+.072*sin(v*21.+drift));
  q.y+=fluid*.029*roll;
  // Lift a broad ear of liquid directly from the profile toward the
  // source, then draw it in as the lobe disappears.
  vec3 pull=extra.xyz;
  float bearing=dot(a.xz,pull.xz);
  float high=kind==${role.N}?.73:.86;
  float lip=exp(-25.*(v-high)*(v-high))*(.39+.61*smoothstep(-.28,.16,bearing));
  q+=pull*lip*(.254+.053*roll);
  moving=.63*fluid;
  return rise*q;
}

void main(){
  float g=angles.w, h=data.z, seed=data.w;
  if(g>=1. && data.y<1.5){
    send(a,n,0.,0.);
    return;
  }
  float l=level(g);
  float swirl=seed-t*2.6;
  float wet=1.-smoothstep(.63,1.,g);
  float rise=smoothstep(.0,.27,g);
  vec3 p=a;
  float rough=0.;
  if(extra.w>.5 && data.y<.5){
    p=deposit(a,a.y/h,g,h,seed,rough);
    wet=1.-smoothstep(.75,1.,g);
  }else if(data.y<.5){
    float v=a.y/h;
    float A=atan(a.z,a.x+.000001);
    float f=l-v+.049*sin(2.*A-8.*v+swirl)*wet;
    float seal=mix(1.,smoothstep(-.13,.18,f),wet);
    float plume=(1.-seal)*wet;
    float r=length(a.xz);
    vec2 dir=a.xz/max(.00001,r);
    float roll=sin(3.*A+v*13.+swirl)+.42*sin(7.*A-23.*v-swirl);
    // New mass makes a lenticular lip before taking the local section.
    float cap=.23+.054*roll+.042*sin(v*9.+swirl);
    p.xz=mix(dir*cap,r*dir,seal)*mix(1.,smoothstep(-.22,.012,f),wet);
    p.y=h*min(v,l+.09)+.018*roll*plume;
    p.xz=rot(plume*(v*7.+swirl*.6))*p.xz;
    p.xz+=plume*vec2(.126*sin(v*7.+swirl),.081*cos(v*9.+swirl));
    // The first castings still carry waves from the plunge. A travelling
    // capillary ridge retracts into their feet as the neck settles.
    float mobile=extra.x*(1.-smoothstep(.68,1.,g));
    p.xz*=1.+mobile*(.066*roll+.06*sin(18.*v+swirl));
    p.x+=mobile*.027*sin(11.*v+swirl);
    p.y+=mobile*(.021*roll+.018*sin(A+swirl))+.17*(1.-rise);
    p*=rise;
    rough=plume;
  }else if(data.y<1.5){
    vec2 dir=normalize(a.xz+vec2(.000001));
    float A=atan(dir.y,dir.x);
    float layer=a.y/.064;
    float radial=max(abs(a.x),abs(a.z))*2.;
    float corner=.5+.5*cos(4.*A+seed-g*5.);
    float flatten=smoothstep(.11,.63,g), straight=smoothstep(.41,.96,g+.048*corner);
    float wave=sin(3.*A+swirl+radial*6.)+.56*sin(5.*A-2.*swirl-radial*4.);
    float r=radial*mix(.263,.54,flatten)*(1.+wet*.083*wave);
    p.xz=mix(dir*r,a.xz,straight);
    p.xz=rot((1.-straight)*(radial*1.95+.27*layer))*p.xz;
    p.y=layer*mix(.20*sqrt(max(.001,1.09-radial*radial)),.029,flatten);
    p.y=mix(p.y,a.y,straight)+wet*radial*(.078*wave+.089*dir.x);
    if(extra.w>.5){
      // The first tile is a suspended pool. Pressure sends four crests
      // out towards its corners as the centre flattens and stops turning.
      float flow=1.-smoothstep(.60,.98,g+.012*wave);
      float pool=smoothstep(.27,.82,g);
      float bulge=1.-.76*radial*radial;
      float nose=radial*mix(.29,.53,pool)*(1.+.13*flow*wave);
      p.xz=mix(a.xz,dir*nose,flow);
      p.xz=rot(flow*(.84*radial+.16*layer))*p.xz;
      p.y=layer*(.064+flow*(.23*bulge+.03))+.107*flow*radial*wave;
      p+=extra.xyz*smoothstep(.09,.47,-a.x)*.29*flow;
      wet=flow;
    }
    p*=rise;
    rough=wet;
  }
  if(data.y>1.5) {
    // Drop the inner lip just below the tile tops. The rail keeps its
    // actual .22 depth, independent of the width of the board.
    p.y*=.22/(.128*8.84);
  }
  send(p,n,rough,wet);
}`;

// A coil is a tapered tube with two smaller counter-flowing filaments.
// u=0 runs into the supplying cloud. u=1 is buried in the growth lip.
export const threadV = form+`
vec3 path(float u,float g){
  float tile=data.y, l=level(g), seed=data.w;
  float phase=extra.w;
  float hand=sign(extra.x);
  float coil=smoothstep(.06,.96,u);
  float theta=hand*(u*(6.1+1.8*tile)-t*1.83+.54*sin(7.*u+seed)) + phase;
  float sink=smoothstep(.62,.99,g);
  float v=clamp(l-(1.-u)*.17,.02,.97);
  float r=mix(.266+.078*cos(v*6.28),.33+.2*l,tile)+.12*(1.-u);
  r*=1.-sink*.89*(1.-tile);
  r*=smoothstep(.01,.33,g);
  float h=mix(data.z*v,.02+.12*(1.-u),tile)-.04*sink;
  vec3 p=vec3(r*cos(theta),h+.059*sin(3.*theta+seed),r*sin(theta));
  p.xz*=1.-mix(.68,.12,tile)*smoothstep(.87,1.,u);
  p.y-=.085*smoothstep(.91,1.,u);
  vec3 q=mix(extra.xyz,p,smoothstep(.0,.68,u));
  q.y+=.11*sin(3.14159*coil)*(1.-sink);
  q.z+=.13*sin(u*6.+phase)*sin(u*3.14159);
  return q;
}
void main(){
  float u=a.x, g=angles.w;
  float k=extra.w;
  vec3 p=path(u,g);
  vec3 d=normalize(path(u+.003,g)-path(u-.003,g));
  vec3 b=normalize(cross(d,vec3(.02,1.,.001)));
  float az=a.y*6.283185;
  vec3 norm=cos(az)*b+sin(az)*cross(d,b);
  float strength=smoothstep(.0,.18,g)*(1.-smoothstep(.62,.892,g));
  float r=mix(.159,.026,pow(u,.46))*(1.+.28*sin(29.*u-7.*t+k));
  r+=.032*pow(max(0.,cos(19.*u-4.*t+k)),5.);
  r*=k==0.?1.:(k<2.?.43:.14);
  r*=strength*(1.-smoothstep(.91,1.,u));
  send(p+r*norm,norm,.59,1.);
}`;

export const bodyF = fs+`
in vec3 coord,point,normal;
in vec4 ink;
in vec2 state;
void main(){
  vec3 V=normalize(eye-point);
  vec3 N=normalize(mix(normal,normalize(cross(dFdx(point),dFdy(point))),state.x));
  if(dot(V,N)<0.) N=-N;
  vec3 light=normalize(vec3(-.58,.89,.48));
  float nl=dot(N,light)*.5+.5;
  float rim=pow(1.-abs(dot(V,N)),3.);
  float wet=state.y;
  vec3 R=reflect(-V,N);
  vec2 p=vec2(coord.x+.48*coord.z,coord.y+.28*coord.x-.33*coord.z);
  vec2 q=p*6.+ink.w;
  float vein=.5;
  if(wet>.001 || t<strike-3.72){
    vec2 drift=vec2(t*.24,-t*.53);
    float swirl=fb(q*.63+drift);
    vein=fb(q*vec2(1.3,4.)+vec2(4.,9.)*swirl-drift);
    vein+=.27*sin(vein*19.+4.*swirl);
  }
  vec3 bounce=mix(vec3(.32,.437,.526),vec3(.182,.223,.351),uNight);
  vec3 key=mix(vec3(1.08,1.023,.89),vec3(.995,.985,.962),uNight);
  vec3 ivory=mix(bounce,key,nl);
  vec3 carbon=mix(vec3(.012,.017,.027),vec3(.126,.15,.18),nl*nl);
  vec3 c=mix(ivory,carbon,ink.x);
  c*=1.+(.18+.105*uNight)*(windowLight-.53);
  float lines=(vein-.5)*(.048+.185*wet);
  c+=vec3(.87,.96,1.)*lines;
  float glint=pow(max(0.,dot(R,light)),72.);
  float strip=pow(max(0.,1.-abs(R.y-.54)),20.)*smoothstep(-.6,.4,R.x);
  // The wet threads share the window and reflected sky with the pieces.
  // At night the broad reflection contracts to a line on the turning lip.
  float band=mix(strip,strip*strip,uNight);
  c+=key*(.31*glint+(.17+.1*uNight)*band);
  c+=vec3(.64,.81,.995)*rim*(.32+.26*uNight+.18*wet);
  c+=vec3(.12,.13,.12)*pow(max(0.,dot(R,light)),9.)*(1.-.57*uNight);
  float silver=max(0.,dot(R,normalize(vec3(.62,.52,-.7))));
  c+=vec3(.71,.84,1.)*mix(.24,.49,uNight)*pow(silver,mix(9.,27.,uNight));
  // Let a blue reflection turn under the dark profiles. Roll off the
  // ivory highlights softly to retain the neck and muzzle in direct light.
  c+=vec3(.102,.15,.23)*ink.x*uNight*max(0.,-N.y)*(.48+.52*windowLight);
  vec3 shoulder=max(c-.79,vec3(0.));
  c-=shoulder*shoulder/(.30+shoulder);
  if(ink.y<.5)c*=.71+.29*smoothstep(.0,.13,coord.y);
  float dry=smoothstep(-3.72,-.17,t-strike);
  if(dry>0.){
    vec3 finish=mix(vec3(1.,.958,.874),vec3(.261,.235,.212),ink.x);
    finish*=.39+.625*nl;
    if(ink.y<.5){
      float sky=max(0.,dot(N,normalize(vec3(-.35,.82,-.4))));
      finish+=vec3(.078,.074,.069)*pow(sky,4.);
      finish*=.75+.25*smoothstep(0.,.092,coord.y);
    }
    finish+=vec3(.32*glint+.035*rim+.057*strip);
    if(ink.y>.5 && ink.y<1.5){
      float tooth=noise(45.*point.xz)+noise(123.*point.xz)-1.;
      finish=mix(vec3(.881,.866,.833),vec3(.687,.667,.63)+.116*tooth,ink.x);
      finish*=.66+.34*abs(N.y);
      // Ink-wash board: soft contact and the cast shadow of the two ranks.
      float side=sign(point.z);
      vec2 v=point.xz;
      v.y*=side;
      vec2 cell=v-vec2(floor(v.x)+.5,clamp(floor(v.y)+.5,2.5,3.5));
      float foot=1.-smoothstep(.12,.46,length(cell));
      vec2 ray=vec2(.35,-.38*side);
      float reach=clamp(dot(cell,ray)/dot(ray,ray),0.,1.);
      float shade=1.-smoothstep(.114,.234,length(cell-reach*ray));
      finish*=1.-smoothstep(-.97,-.15,t-strike)*(.275*foot+.32*shade);
    }
    if(ink.y>1.5) {
      finish=vec3(.173,.158,.146)*(.7+.3*abs(N.y));
      // The last reflection from the bed is pinched off at contact.
      float edge=1.-smoothstep(-.4,0.,t-strike);
      finish+=vec3(.106,.124,.18)*edge*(1.-abs(N.y))*smoothstep(.1,.66,-coord.y*5.);
    }
    c=mix(c,finish,dry);
  }
  outColor=vec4(fog(c,range)+(hash(gl_FragCoord.xy)-.5)*.016,1.);
}`;

// A falling parcel is indexed by when it passed the meniscus. Follow the
// same parcel down all six skins, with more water entrained in the outer
// layers. Their near edges turn back into the leading mushroom.
export const jetV = vs+`
uniform vec2 feedRadius[${INLET_SAMPLES}];
out vec4 dye;
out vec4 mist;
void main(){
  float u=a.x, across=2.*a.y-1.;
  float layer=extra.w, seed=data.w, skin=layer/5.;
  float age=angles.x, throat=angles.y, spread=angles.z;
  float travel=center.w*(.84+.16*u)*u;
  float born=age-travel;
  float phase=seed+14.3*born+.84*sin(6.3*born+seed);
  float pulse=.5+.5*sin(phase);
  float head=smoothstep(.61,1.,u);
  float lip=smoothstep(.0,.26,u);
  float wet=smoothstep(.0,.34,travel);
  float foam=smoothstep(.035,.47,age);
  float edge=smoothstep(.0,.19,travel);
  // Surface tension grips the upper end. Slower plumes left by earlier
  // surges rise past the fast central ink and spread to either side.
  float bulge=.51+.81*pulse*pulse+.18*cos(phase*1.72);
  float width=mix(angles.w,throat*bulge,smoothstep(0.,.10,u));
  if(data.z<1.5){
    float f=(.84+.16*u)*u*${INLET_SAMPLES - 1}.;
    int j=min(int(f),${INLET_SAMPLES - 2});
    vec2 section=mix(feedRadius[j],feedRadius[j+1],f-float(j));
    width=mix(section[int(data.z)],width,.64*wet);
  }
  float wing=.5+.5*cos(1.74*phase+layer);
  float radius=width*(1.+.22*edge+.92*skin*edge);
  radius+=spread*(head*.13+wet*(.026+skin*(.042+.148*wing)));
  float bend=u*u*(1.76-.76*u);
  vec3 p=mix(center.xyz,extra.xyz,vec3(bend,u,bend));
  float swirl=phase*.59+2.4*layer+1.85*wet;
  float peel=edge*skin*spread*(.166+.104*cos(phase+2.3*layer));
  float flare=skin*head*spread;
  float curl=4.56*head;
  p.xz+=vec2(cos(swirl),sin(swirl))*(peel+.16*flare*(1.-cos(curl)));
  p.y+=peel*.42+flare*.054*(1.-sin(curl));
  p.x+=lip*foam*(throat*(.81*sin(phase*.68)+.31*sin(phase*1.23))
    +spread*wet*(.086*sin(phase*.42)+.034*sin(phase)));
  float roundTip=1.-smoothstep(.12,.43,age);
  radius*=1.+.54*roundTip*smoothstep(.42,.82,u);
  radius*=mix(1.,sqrt(max(0.,1.-smoothstep(.68,1.,u))),roundTip);
  // A fold has actual depth, so the camera can overtake either edge.
  p+=right*(across*radius*1.84)+fwd*radius*(.62*across*across-.24+.2*sin(swirl));
  p.y+=radius*across*(.13*edge*sin(swirl)+.25*head*across);
  gl_Position=project(p);
  dye=vec4(across,born,seed+layer*1.5,skin);
  mist=vec4(data.x,u,wet,foam);
}`;

export const jetF = fs+`
in vec4 dye;
in vec4 mist;
uniform sampler2D wash;
vec3 fallingWash(vec2 uv,float cell){
  vec2 atlas=vec2(mod(cell,2.),floor(cell/2.));
  float edge=smoothstep(0.,.085,min(uv.y,1.-uv.y));
  return edge*texture(wash,.5*(clamp(uv,.003,.997)+atlas)).rgb;
}
void main(){
  float x=dye.x,born=dye.y,seed=dye.z,layer=dye.w;
  float u=mist.y,wet=mist.z,foam=mist.w;
  // Both erosion and the denser scallops travel with the pigment. The
  // only cross-current comes from diffusion at the edge of each fold.
  vec2 p=vec2(x*1.57,born*6.5)+seed;
  float a=fb(p+vec2(.3*wet,t*.19))-.5;
  float b=fb(p*2.64+vec2(2.6*a,-1.63*a))-.5;
  float water=wet*(.78+.22*layer);
  // Two trains of pigment overlap. Each texture travels in one direction
  // and folds through the collar, with a slower wake behind the core.
  vec2 flow=vec2(.5+.39*x+.44*a,-born*1.86+.092*seed+.31*b);
  float id=mod(floor(seed*7.),4.);
  vec3 veins=fallingWash(vec2(flow.x,fract(flow.y)),id)
    +fallingWash(vec2(1.-flow.x,fract(flow.y+.5)),mod(id+1.,4.));
  float streak=veins.r+.44*veins.g;
  float turbulent=smoothstep(.03,.46,u)*foam;
  float d=abs(x+(1.42*a+.66*b+.24*(veins.g-.5))*water);
  float edge=1.-smoothstep(.32,.99,abs(x));
  float thick=1.-smoothstep(.31,.57+.17*water,d);
  float neck=1.-smoothstep(.42,.58,d);
  float mass=mix(neck,thick,foam);
  mass*=edge*(1.-smoothstep(.94-.18*foam,1.,u));
  float alpha=mass*mix(.88,.24,layer)*mix(1.,.69+1.39*a+1.2*b,water);
  alpha*=mix(1.,.64*smoothstep(.05,.23,u),step(.1,layer));
  alpha*=mix(1.,(.22+2.05*streak)*(1.-.58*layer),turbulent);
  alpha*=smoothstep(.23,.82,range);
  if(alpha<.004)discard;
  float seam=fb(vec2(x*4.6+3.1*a,2.7*born+seed))-.5;
  float light=.28+.72*a+.74*b+.24*x+.49*seam+turbulent*(.63*veins.g-.68*veins.r);
  vec3 milk=mix(vec3(.731,.796,.799),vec3(.584,.643,.76),uNight)+light*vec3(.45,.397,.306);
  vec3 coal=vec3(.021,.027,.051)+light*vec3(.136,.16,.161);
  vec3 c=mix(milk,coal,mist.x);
  // Follow the reflection on the airborne column through the meniscus.
  float slit=x+.34+.22*a;
  c+=mix(vec3(.278,.24,.216),vec3(.386,.432,.529),uNight)
    *(1.-wet)*exp(-mix(61.,164.,uNight)*slit*slit);
  c+=mix(vec3(.29,.36,.38),vec3(.413,.521,.662),uNight)
    *turbulent*veins.g*max(0.,.89-veins.r)*(.57+.72*windowLight);
  outColor=vec4(fog(c,range),min(1.,alpha));
}`;
