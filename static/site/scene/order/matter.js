import { BOARD_LIGHT, BOARD_FINISH } from '../glsl/board3d.js';
import { contour } from './condensation.js';
import { vs, fs } from './light.js';
import { INLET_SAMPLES, RUNOUT } from './currents.js';
import { dose } from './deposition.js';


// Orthographic view along the live board's key. Project onto the plane
// of the ranks, so the shadow of an airborne piece can reach a different
// moving square. One texel is about a hundredth of a board square.
const keyProjection = `
vec3 keySpace(vec3 p) {
  vec2 onPaper=p.xz-p.y*LKEY.xz/LKEY.y;
  return vec3(onPaper*vec2(1.,-1.)/6.4,-.125*p.y);
}
`;

export const shadowV=vs+BOARD_LIGHT+keyProjection+dose+`
out float opacity;
void main(){
  opacity=1.;
  if(angles.w<1.){
    vec4 d=milestones(a,data.z,extra.y);
    opacity=smoothstep(d.z,d.w,angles.w);
  }
  gl_Position=vec4(keySpace(center.xyz+center.w*turn(a)),1.);
}`;
export const shadowF=`#version 300 es
precision highp float;
in float opacity;
void main(){
  if(opacity<.5) discard;
}`;

const lighting = BOARD_LIGHT+BOARD_FINISH+keyProjection+`
uniform highp sampler2DShadow shadows;
uniform bool casting;
float sunlit(vec3 point, vec3 normal, float width) {
  if(!casting)return 1.;
  vec3 p=.5+.5*keySpace(point+.014*normal);
  if(min(p.x,p.y)<.01 || max(p.x,p.y)>.99)return 1.;
  // Rotate a little tent across the light's depth buffer. Keep the
  // penumbra stable in world space as the camera takes up its station.
  vec2 dx=width*vec2(.906,.423)/12.8;
  vec2 dy=vec2(-dx.y,dx.x);
  float shade=0.;
  for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++){
    vec2 shift=float(i)*dx+float(j)*dy;
    float bias=.00031+.053*length(shift)*12.8;
    shade+=texture(shadows,p+vec3(shift,-bias))*(i==0 ? 2. : 1.)*(j==0 ? 2. : 1.);
  }
  return shade*.0625;
}
vec3 finish(vec3 point, vec3 coord, vec3 N, vec3 V, vec4 ink, float index, float down){
  if(ink.y<.5){
    float shadow=sunlit(point,N,.014);
    float ao=mix(1.,.57+.43*smoothstep(.0,.135,coord.y),down);
    return tone(finishPiece(ink.x>.5,coord,N,V,shadow,ao,0.));
  }
  bool rail=ink.y>1.5;
  if(rail && N.y<.5){
    return tone(sideColour(vec3(point.x,coord.y*8.84-.11,point.z),N,-V));
  }
  vec2 square=vec2(mod(index-32.,8.),floor((index-32.)/8.))-3.5;
  vec2 xy=rail ? point.xz : square+clamp(coord.xz,-.49999,.49999);
  float gloss;
  vec3 base=boardStock(xy,ink.x>.5,rail,gloss);
  float ao=1.;
  if(!rail){
    float foot=1.-smoothstep(.211,.46,length(coord.xz));
    ao-=.68*down*foot;
    base*=.54+.46*max(0.,N.y);
  }
  float shadow=sunlit(point,N,.031);
  return tone(lacquer(base,N,V,gloss,shadow,ao,.6*env(reflect(-V,N))));
}
`;

export const bodyV = vs+dose+contour+`
out vec3 coord,point,normal;
out vec4 ink;
out float wetness;
out float age;
flat out vec3 seat;
void main(){
  float g=angles.w;
  vec3 p=a;
  vec3 norm=n;
  age=1.;
  if(data.y>1.5){
    p.y*=.22/(.128*8.84);
  }else if(g<1.){
    vec4 d=milestones(a,data.z,extra.y);
    age=smoothstep(d.z,d.w,g);
    float moving=1.-age;
    float k=data.w+.79*t;
    vec3 curl=sin(a.yzx*12.7+a.zxy*7.11+vec3(k,-.82*k,.75*k));
    p+=moving*.008*curl;
    if(data.y>.5) {
      p.y+=moving*.083*sin(7.*p.x+k+1.18*sin(9.*p.z-k));
      p.xz+=moving*.031*curl.zx;
    }
  }
  p=crest(p,extra.w,g);
  coord=p;
  normal=turn(norm);
  point=center.xyz+center.w*turn(p);
  ink=data;
  seat=extra.xyz;
  wetness=1.-age;
  gl_Position=project(point);
  if(data.y>.5){
    shaft*=1.-smoothstep(.81,1.,g);
    windowLight=mix(windowLight,.5,smoothstep(.81,1.,g));
  }
}`;

export const bodyF = fs+lighting+`
in vec3 coord,point,normal;
in vec4 ink;
in float wetness;
in float age;
flat in vec3 seat;
uniform bool translucent;
layout(location=1) out vec4 wetScreen;
void main(){
  bool isPiece=ink.y<.5;
  float settleAt=seat.x;
  if(age<.001 || (age<.999)!=translucent) discard;
  vec3 V=normalize(eye-point);
  vec3 N=normalize(normal);
  if(dot(V,N)<0.) N=-N;
  vec3 light=normalize(vec3(-.58,.89,.48));
  float nl=dot(N,light)*.5+.5;
  // The liquid tiles catch a bright rim. On the pieces only light
  // from the scene can pick out a ridge, never the viewer's angle.
  float grazing=isPiece ? 0. : max(0.,1.-abs(dot(V,N)));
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
    c+=vec3(.56,.83,1.)*closeUp*(.13*ink.x*crest+.14*band);
  }
  vec3 shoulder=max(c-.79,vec3(0.));
  c-=shoulder*shoulder/(.30+shoulder);
  if(ink.y<.5)c*=.71+.29*smoothstep(.0,.13,coord.y);
  float dry=smoothstep(-3.72,-.17,t-strike);
  if(dry>0.){
    c=mix(c,finish(point,coord,N,V,ink,seat.y,seat.z),dry);
  }
  float coverage=translucent ? age*(2.-age) : 1.;
  if(translucent){
    vec3 liquid=mix(vec3(.923,.9,.988),vec3(.036,.026,.074),ink.x);
    c=mix(liquid,c,.19+.81*smoothstep(.13,.96,age));
  }
  if(ink.y>.5 && ink.y<1.5){
    // A narrow bevel stays visible edge-on during the dive. Widen by at
    // most one pixel as the tile recedes, so the highlight cannot blink.
    float edge=max(.5-max(abs(coord.x),abs(coord.z)),.064-abs(coord.y));
    float aa=min(.042,fwidth(edge));
    float bevel=1.-smoothstep(.0005,.006+.69*aa,edge);
    float wetEdge=smoothstep(.49,.76,age)*(1.-dry);
    // Compressed folds are still visible under the wet surface.
    // Resolve the last ridges in the coloured reflections of the water.
    vec2 curl=coord.xz*5.92+vec2(ink.w+.53*t,-.37*t);
    float eddy=fb(curl);
    float veins=fb(vec2(.77,2.67)*curl+3.8*eddy+.45*vec2(t,-t));
    float flute=.5+.5*cos(28.*veins+eddy*11.3);
    vec3 reflected=mix(vec3(.39,.27,.651),vec3(.89,.756,1.),veins);
    float streak=.28*veins+.18*flute*flute+.12*eddy;
    c=mix(c,reflected,(1.-dry)*(.138+.61*ink.x)*streak);
    c+=vec3(.67,.57,.96)*bevel*wetEdge*(.17+.14*ink.x+.24*grazing);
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
  float reach=transmission(range);
  c+=(dither(gl_FragCoord.xy)-.5)*.011*(1.-dry);
  wetScreen=vec4(1.,range/16.,0.,coverage);
  outColor=translucent ? vec4(c,coverage*reach) : vec4(c*reach,reach);
}`;

// A falling parcel is indexed by when it passed the meniscus. Follow the
// same parcel down all six skins, with more water entrained in the outer
// layers. Their near edges turn back into the leading mushroom.
export const jetV = vs+`
uniform vec2 feedRadius[${INLET_SAMPLES}];
out vec4 dye;
out vec4 mist;
flat out float ends;
void main(){
  float u=a.x, across=2.*a.y-1.;
  float layer=extra.w, seed=data.w, skin=layer/5.;
  float side=2.*mod(layer,2.)-1.;
  float age=angles.x, throat=angles.y, spread=angles.z;
  if(age-center.w>=data.y){
    gl_Position=vec4(2.,0.,0.,1.);
    return;
  }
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

  // Advect a sequence of smaller shears with each section of the
  // column. The last folds continue to roll after the inlet shuts.
  vec3 frame=mix(center.xyz,extra.xyz,u)+vec3(0.,3.*born,0.);
  vec3 q=p-frame;
  float wrinkle=fan*(.55+.23*skin);
  q.x+=wrinkle*.066*sin(9.6*q.y+3.7*q.z+phase);
  q.z+=wrinkle*.049*sin(8.1*q.x-6.7*q.y-2.*phase);
  q.y+=wrinkle*.081*sin(10.9*q.x-5.4*q.z-.7*swirl);
  q.x+=wrinkle*.022*sin(22.4*q.y+16.8*q.z+phase);
  q.y+=wrinkle*.018*cos(21.3*q.x+19.4*q.z-1.4*phase);
  q.x+=wrinkle*.0081*sin(38.4*q.y+21.8*q.z-swirl);
  q.y+=wrinkle*.0076*cos(39.3*q.x+29.6*q.z+phase);
  p=frame+q;
  gl_Position=project(p);
  dye=vec4(across,born,seed+layer*1.57,skin);
  mist=vec4(data.x,u,wet,roll);
  ends=data.y;
}`;

export const jetF = fs+`
in vec4 dye;
in vec4 mist;
flat in float ends;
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
  visible*=(1.-.52*skin)*(1.-smoothstep(ends-${RUNOUT},ends,born));
  visible*=1.-smoothstep(.24,.94,abs(x))*(.36+.44*skin);
  // Estimate compression in a section of birth times as the jet
  // fans out. A grazing fold still has a finite optical path.
  vec2 dx=dFdx(dye.xy),dy=dFdy(dye.xy);
  float scale=.5*res.y*lens.y*gl_FragCoord.w;
  float area=abs(dx.x*dy.y-dx.y*dy.x)*scale*scale;
  vec2 slope=scale*vec2(dFdx(range),dFdy(range));
  float stainPath=1.17*area*inversesqrt(1.+.39*area*area+.125*dot(slope,slope));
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
  depth*=mix(1.,stainPath,.66);
  float alpha=visible*mix(.91*neck,1.-exp(-depth),wet);
  if(alpha<.004)discard;
  float light=clamp(.28+.21*windowLight+.29*a+.23*b+
    wet*(.36*veins.g-.16*veins.r-.11*ridge),0.,1.);
  vec3 milk=mix(vec3(.72,.777,.904),vec3(.59,.649,.791),uNight)
    +light*vec3(.33,.29,.21);
  vec3 coal=vec3(.012,.015,.041)+light*vec3(.102,.126,.19);
  outColor=vec4(fog(mix(milk,coal,mist.x),range),alpha);
}`;
