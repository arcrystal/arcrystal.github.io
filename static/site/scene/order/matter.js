import { vs, fs } from './light.js';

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
  if(data.y<.5){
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
  vec3 ivory=mix(vec3(.35,.405,.422),vec3(1.08,1.023,.89),nl);
  vec3 carbon=mix(vec3(.012,.017,.027),vec3(.14,.168,.19),nl*nl);
  vec3 c=mix(ivory,carbon,ink.x);
  float lines=(vein-.5)*(.048+.185*wet);
  c+=vec3(.87,.96,1.)*lines;
  float glint=pow(max(0.,dot(R,light)),72.);
  float strip=pow(max(0.,1.-abs(R.y-.54)),20.)*smoothstep(-.6,.4,R.x);
  float jet=step(2.5,ink.y);
  c+=vec3(1.,.94,.79)*(.31*glint+.17*strip)+vec3(.58,.83,.96)*rim*.35;
  c+=vec3(.12,.13,.12)*pow(max(0.,dot(R,light)),9.);
  if(jet>.5) c=mix(c,mix(vec3(1.,.938,.78),vec3(.032,.027,.039),ink.x),.21);
  c+=vec3(.19,.22,.25)*pow(max(0.,dot(R,normalize(vec3(.62,.52,-.7)))),12.);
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
    if(ink.y>1.5) finish=vec3(.173,.158,.146)*(.7+.3*abs(N.y));
    c=mix(c,finish,dry);
  }
  outColor=vec4(fog(c,range)+(hash(gl_FragCoord.xy)-.5)*.016,1.);
}`;

// Narrow falling core, with its trailing lip rolling into the torus. The
// offshoots are carried progressively further out along that same sheet.
export const jetV = form+`
void main(){
  float age=angles.x;
  float u=a.x, az=a.y*6.283185;
  float split=extra.w;
  float clock=split*2.4+data.w+t*.74;
  float dist=length(extra.xyz-center.xyz);
  float stem=angles.y;
  float bloom=smoothstep(.12,.72,age);
  // Round the nose with a half ellipsoid. Resolve it in physical units
  // even when it occupies a tiny fraction of a long column.
  float bulb=min(stem*(1.81+.36*bloom),.29*dist);
  float dome=smoothstep(.80,1.,u)*1.570796;
  float s=min(1.,u/.80);
  float h=(dist-bulb)*s+bulb*sin(dome);
  vec3 p=mix(center.xyz,extra.xyz,h/max(.0001,dist));
  float flare=smoothstep(0.,1.,1.-(1.-s)*dist/max(.0001,bulb*3.8));
  float ripple=.08*sin(13.*s-5.*age+data.w)+.035*cos(19.*s+az*2.-age*3.);
  float radius=mix(min(stem,bulb)*(1.04-.23*s+ripple),bulb,flare);
  float lobe=(.35+.65*bloom)*sin(az*3.+clock+2.*s);
  radius*=cos(dome)*(1.+flare*(.115*lobe+.057*sin(az*5.-3.*age)));
  p.x+=stem*(.46*sin(s*6.-3.*age)+.33*sin(s*4.+data.w))*s*smoothstep(0.,.48,age);
  p.y+=bulb*.18*flare*lobe*cos(dome);
  vec3 norm=vec3(cos(az),0.,sin(az));
  if(split>0.){
    // Five scallops turn back out of the thickening edge. At rest the
    // smaller cores are enclosed entirely within the nose.
    float fold=smoothstep(.61,1.,u)*bloom;
    float roll=4.1*fold;
    vec3 outwards=vec3(cos(clock),0.,sin(clock));
    p+=outwards*(.165-.16*cos(roll))*angles.z*fold;
    p.y+=.105*(1.-sin(roll))*angles.z*fold;
    radius*=.42+.12*sin(split*7.);
  }
  p+=norm*radius;
  point=p; coord=(p-center.xyz)*vec3(.58,.21,.58);
  normal=vec3(norm.x*cos(dome),-sin(dome),norm.z*cos(dome));
  ink=data; state=vec2(.31,.88);
  gl_Position=project(point);
}`;
