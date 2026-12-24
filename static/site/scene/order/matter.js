import { vs, fs } from './light.js';
import { INLET_SAMPLES } from './currents.js';
import { front, carve } from './condensation.js';
export { role } from './condensation.js';

// data: 0 ivory / 1 carbon, 0 turned / 1 square / 2 rim, height, seed.
// angles.w is the local collection clock, in [0,1].
const form = vs+front+`
out vec3 coord,point,normal;
out vec4 ink;
out float wetness;
out float age;
flat out float settleAt;
float level(float g){return smoothstep(.04,.956,g);}
void send(vec3 p,vec3 norm,float wet){
  coord=p;
  normal=turn(norm);
  point=center.xyz+center.w*turn(p);
  ink=data;
  settleAt=extra.x;
  wetness=wet;
  gl_Position=project(point);
}
`;
export const bodyV = form+carve+`
void main(){
  float g=angles.w;
  age=1.;
  vec3 p=a;
  if(data.y>1.5){
    p.y*=.22/(.128*8.84);
  }else if(data.y<.5){
    // The setting layer moves with the same head, mitre or battlement
    // as the still-liquid sheets wrapped round it.
    age=g<1. ? setFraction(deposit(currents(a,data.w),g)) : 1.;
    vec3 norm=n;
    if(g<1.) shape(p,norm,a,extra.w,g,data.z);
    send(p,norm,1.-age);
    return;
  }else if(g<1.){
    age=g-coat(a,data.w);
    float drift=1.-smoothstep(.26,.725,age);
    float k=data.w-1.83*t;
    vec3 fold=sin(a.yzx*14.+a.zxy*6.+vec3(k,-k,k*.7));
    p+=drift*(fold*.021+.019*sin(22.*a.y+k)*n);
    float r=max(abs(a.x),abs(a.z))*2.;
    // A thin lens first. The turning front presses its corners flat.
    p.xz*=1.-.31*r*r*drift;
    p.y+=drift*(.061*sin(k+5.*a.z)+.09*(1.-r*r));
  }
  send(p,n,1.-smoothstep(.53,.78,age));
  if(data.y<1.5){
    // Once the many small faces merge to six flat ones, a per-vertex
    // shaft would suddenly be interpolated across the entire square.
    float loose=1.-smoothstep(.843,1.,g);
    shaft*=loose;
    windowLight=mix(.5,windowLight,loose);
  }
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
  age=-2.;
  send(p+r*.46*norm,norm,1.);
}`;

export const bodyF = fs+`
in vec3 coord,point,normal;
in vec4 ink;
in float wetness;
in float age;
flat in float settleAt;
uniform sampler2D wash;
uniform bool translucent;
void main(){
  bool isPiece=ink.y<.5 && age>=0.;
  if(isPiece && (age<.001 || (age<.999)!=translucent)) discard;
  // Deposit each sealed patch into the depth buffer immediately. A
  // complete tile must not change its occlusion when it goes flat.
  if(ink.y>.5 && ink.y<1.5 && age>=0. && (age<.78)!=translucent) discard;
  vec3 V=normalize(eye-point);
  vec3 N=normalize(normal);
  if(dot(V,N)<0.) N=-N;
  vec3 light=normalize(vec3(-.58,.89,.48));
  float nl=dot(N,light)*.5+.5;
  float grazing=max(0.,1.-abs(dot(V,N)));
  float rim=grazing*grazing*grazing;
  float wet=wetness;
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
  float cold=isPiece ? 1.-smoothstep(-5.5,-3.72,t-strike) : 0.;
  vec3 ivory=mix(bounce,key,nl);
  ivory=mix(ivory,vec3(.385,.436,.654)+vec3(.606,.553,.37)*nl,cold);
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
  // Cut a moving reflection into the relief. The broad face stays
  // dark on carbon while fine raised lips catch a sharper blue edge.
  vec3 beam=mix(vec3(1.,.967,.867),vec3(.57,.81,1.),ink.x);
  float edgeLight=pow(grazing,1.48);
  c+=shaft*beam*(.12*nl+.39*band+.48*glint+.56*edgeLight);
  if(isPiece){
    // Below the two knights, look up through their shaded jaws. A
    // narrower patch of the surface window catches the turned ridges.
    float closeUp=(1.-smoothstep(1.65,4.85,range))*channel(t);
    vec3 under=mix(vec3(.43,.53,.73),vec3(.21,.28,.48),uNight);
    c*=mix(vec3(1.),under,closeUp*(1.-.78*nl*nl)*(1.-.66*shaft)*(1.-ink.x));
    float crest=smoothstep(-.53,.34,N.y)*(.26+.74*windowLight);
    c+=vec3(.56,.83,1.)*closeUp*(.13*ink.x*crest+.43*edgeLight+.14*band);
  }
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
  float coverage=1.;
  if(age<-.5){
    // Fine, translucent filaments carried by the larger current.
    coverage=(.055+.24*vein)*(1.-rim)*smoothstep(.36,1.1,range);
  }else if(isPiece){
    coverage=translucent ? age : 1.;
    vec3 solution=mix(vec3(.756,.799,.988),vec3(.034,.037,.088),ink.x);
    c=mix(solution,c,mix(smoothstep(.18,.92,age),1.,shaft*.22));
  }else if(age<.78){
    // Turbulent strata stay visible through the open shell. A curl
    // darkens in carbon and whitens in ivory before it takes a polish.
    vec2 flow=vec2(coord.x-.43*coord.z,coord.y+.22*coord.z)*vec2(7.,14.);
    float eddy=fb(.85*flow+vec2(ink.w,-t*.68));
    float lace=fb(flow*2.3+vec2(2.8*eddy+ink.w,vein+1.9*eddy-.48*t));
    // Backlight the same folded wash that surrounds the casting. Warp
    // it in local space so the camera can see it turn inside the shell.
    vec2 uv=vec2(coord.x+.6*coord.z,coord.y/ink.z-.5);
    float roll=ink.w+1.36*t-4.*uv.y+eddy;
    uv+=.108*vec2(cos(roll),sin(roll))+.073*(vec2(eddy,lace)-.5);
    vec2 cell=vec2(ink.x,step(.5,fract(ink.w)));
    vec3 film=texture(wash,.5*(cell+clamp(.5+.79*uv,.004,.996))).rgb;
    float fold=.34*vein+.23*lace+.19*eddy+.24*film.r;
    float local=age+(fold-.5)*.24;
    float seated=smoothstep(.48,.747,local);
    float smoke=smoothstep(.27,.605,local);
    vec3 milk=mix(vec3(.50,.586,.714),vec3(1.,.995,.942),.54*fold+.53*nl);
    vec3 coal=mix(vec3(.006,.009,.028),vec3(.195,.234,.341),fold*nl);
    vec3 mist=mix(milk,coal,ink.x);
    mist+=vec3(.59,.69,.93)*(.48*film.g-.19*film.r+.19*(lace-.5));
    // Light catches the corners as the square flattens.
    float ridge=1.-smoothstep(.005,.062,abs(local-.577));
    float edge=pow(grazing,1.8);
    vec3 reflection=mix(vec3(1.,.947,.813),vec3(.678,.784,1.),ink.x);
    mist+=reflection*(edge*(.59+.55*ink.x)+.38*ridge)*(.61+.66*lace);
    mist+=vec3(.60,.754,1.)*((.22+.3*fold)*rim+.104*ridge+.126*max(0.,lace-.37));
    // The square can still show the current below it.
    coverage=mix(smoke*(.68+.31*edge),1.,seated);
    c=mix(mist,c,seated);
    float finalSeal=smoothstep(.68,.78,age);
    coverage=mix(coverage,1.,finalSeal);
    if(coverage<.003)discard;
  }
  if(ink.y>.5 && ink.y<1.5 && age>=0.){
    // A narrow bevel stays visible edge-on during the dive. Widen by at
    // most one pixel as the tile recedes, so the highlight cannot blink.
    float edge=max(.5-max(abs(coord.x),abs(coord.z)),.064-abs(coord.y));
    float aa=min(.042,fwidth(edge));
    float bevel=1.-smoothstep(.001,.012+aa,edge);
    float wetEdge=smoothstep(.49,.76,age)*(1.-dry);
    c+=vec3(.52,.78,1.)*bevel*wetEdge*(.19+.28*ink.x+.32*grazing);
    // Only the flat batch supplies a landing time. Sweep the reflection
    // across each face in the direction its diagonal is travelling.
    if(settleAt>10.){
      float dt=t-settleAt;
      float lock=smoothstep(-.34,-.05,dt)*(1.-smoothstep(-.05,.19,dt));
      float along=(1.-2.*ink.x)*(coord.x+coord.z);
      float flash=1.-smoothstep(.0,.071,abs(dt+.043-.072*along));
      vec3 silver=mix(vec3(.81,.93,1.),vec3(.48,.73,1.),ink.x);
      c+=silver*lock*(.061+.56*bevel+.30*flash);
    }
  }
  outColor=vec4(fog(c,range)+(hash(gl_FragCoord.xy)-.5)*.016,coverage);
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
  float side=2.*mod(layer,2.)-1.;
  float age=angles.x, throat=angles.y, spread=angles.z;
  float travel=center.w*(.84+.16*u)*u;
  float born=age-travel;
  float phase=seed+6.2*born+.47*sin(3.3*born+seed);
  float wet=smoothstep(0.,.29,travel);
  // Keep the first row exactly on the photographed mouth. Advect its
  // actual width down the neck before the first sheets come free.
  float bulge=1.+.18*sin(phase)+.07*cos(phase*1.72);
  float width=mix(angles.w,throat*bulge,smoothstep(0.,.10,u));
  if(data.z<1.5){
    float f=(.84+.16*u)*u*${INLET_SAMPLES - 1}.;
    int j=min(int(f),${INLET_SAMPLES - 2});
    vec2 section=mix(feedRadius[j],feedRadius[j+1],f-float(j));
    width=mix(section[int(data.z)],width,.34*wet);
  }

  // The core plunges past the lighter skirts. Each skirt turns at a
  // different height, rolls under the lip and lifts into its own wake.
  float swirl=.8*phase+2.4*layer+2.1*wet;
  float roll=smoothstep(.69-.23*skin+.047*cos(seed+2.4*layer),1.,u);
  float turn=roll*(4.31+.43*sin(swirl)+.56*sin(across*4.+phase));
  float fan=spread*wet;
  float billow=sin(12.*u+4.*across+swirl)+.48*sin(17.*across-7.*u+swirl);
  float peelOff=smoothstep(.19,.94,u);
  float bend=u*u*(1.76-.76*u);
  vec3 p=mix(center.xyz,extra.xyz,vec3(bend,u-.085*skin*roll*wet,bend));
  float sway=.097*sin(phase*.89+1.9*u)+.038*sin(1.69*phase-2.1*u);
  float peel=skin*peelOff*(.19+.143*sin(swirl)+.123*(1.-cos(turn))+.036*billow);
  p.x+=fan*(sway+side*peel);
  p.y+=fan*(.026*(1.-cos(turn))-.043*sin(turn)-.071*roll*(1.-skin)
    +skin*(.083*sin(swirl)+.135*across+.04*billow));
  p.z+=fan*skin*(.19*cos(swirl)+.13*sin(turn));

  // Billow each veil in depth as well as in projection. Let it pleat
  // across the flow so an edge can curl over the ink behind it.
  float radius=1.84*width*(1.-.53*wet)
    +fan*(.033+.12*roll+skin*(.17+.34*peelOff+.09*cos(1.37*swirl)+.054*billow));
  float roundTip=1.-smoothstep(.12,.43,age);
  radius*=1.+.54*roundTip*smoothstep(.42,.82,u);
  radius*=mix(1.,sqrt(max(0.,1.-smoothstep(.68,1.,u))),roundTip);
  float fold=3.75*across+swirl+turn;
  p+=right*radius*(across+wet*.14*sin(fold));
  p+=fwd*radius*wet*(.47*across*across-.19+.27*cos(fold));
  p.y+=radius*wet*(across*(.25*sin(swirl)+.21*roll*across)+.16*sin(fold));
  gl_Position=project(p);
  dye=vec4(across,born,seed+layer*1.57,skin);
  mist=vec4(data.x,u,wet,roll);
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
  float x=dye.x,born=dye.y,seed=dye.z,skin=dye.w;
  float u=mist.y,wet=mist.z,roll=mist.w;
  float core=1.-step(.1,skin);
  float veil=mix(wet*smoothstep(.04,.24,u),1.,core);
  float taper=1.-smoothstep(.94-.1*wet,1.,u);
  float edge=1.-smoothstep(.53,1.,abs(x));
  float visible=veil*edge*taper*smoothstep(.44,1.6,range);
  // A sheet viewed almost edge on should trail off into filaments.
  // Shorten its optical path as the eye passes through the tip.
  visible*=1.-.52*skin;
  visible*=1.-smoothstep(.24,.94,abs(x))*(.36+.44*skin);
  if(visible<.004)discard;

  // Stretch and shear the same translucent folds that collect in the
  // cap. Coordinates travel with the ink, including on reverse seeks.
  vec2 p=vec2(1.76*x,3.8*born)+seed;
  float a=fb(p+vec2(.26*roll,t*.13))-.5;
  float b=fb(p*2.71+vec2(2.23*a,-1.63*a))-.5;
  float warp=x+.85*a+.36*b;
  vec2 flow=vec2(.5+.41*warp+.054*sin(6.*born+seed),
    -born*(.99+.31*skin)+.19*seed+.27*b-.18*roll*x);
  float id=mod(floor(seed*7.),4.);
  vec3 veins=fallingWash(vec2(flow.x,fract(flow.y)),id)
    +fallingWash(vec2(1.-flow.x+.15*b,fract(flow.y+.47)),mod(id+1.,4.));

  // Compression darkens the fine creases. Keep the spaces between them
  // transparent and reserve the dense overlap for the turning nose.
  float crease=abs(sin(5.38*warp+2.4*born+seed+1.3*veins.b));
  float ridge=1.-smoothstep(.035,.19+fwidth(crease),crease);
  float weave=1.-smoothstep(.36,.98,abs(warp));
  float stain=.029+1.43*veins.r+.19*veins.b+.21*veins.g;
  float depth=weave*(stain+ridge*(.14+.42*veins.r))*(1.+.51*roll)
    *mix(.61-.31*skin,1.28,core);
  float neck=1.-smoothstep(.42,.58,abs(x));
  // The turn thins out before the flanks pass the lens. Small
  // variations in width remain visible through the core.
  depth*=mix(.89+.53*a,.38+1.9*veins.r,skin);
  float alpha=visible*mix(.91*neck,1.-exp(-depth),wet);
  if(alpha<.004)discard;
  float light=clamp(.28+.21*windowLight+.29*a+.23*b+
    wet*(.36*veins.g-.16*veins.r-.11*ridge),0.,1.);
  vec3 milk=mix(vec3(.72,.777,.904),vec3(.59,.649,.791),uNight)
    +light*vec3(.33,.29,.21);
  vec3 coal=vec3(.012,.015,.041)+light*vec3(.102,.126,.19);
  outColor=vec4(fog(mix(milk,coal,mist.x),range),alpha);
}`;
