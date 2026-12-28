import { BOARD_LIGHT, BOARD_FINISH } from '../glsl/board3d.js';
import { contour } from './condensation.js';
import { vs, fs } from './light.js';
import { focusedLight } from './shallows.js';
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

export const shadowV =
  vs +
  BOARD_LIGHT +
  keyProjection +
  dose +
  `
out float opacity;
void main(){
  opacity=1.;
  if(angles.w<1.){
    vec4 d=milestones(a,data.z,extra.y);
    opacity=smoothstep(d.z,d.w,angles.w);
  }
  gl_Position=vec4(keySpace(center.xyz+center.w*turn(a)),1.);
}`;
export const shadowF = `#version 300 es
precision highp float;
in float opacity;
void main(){
  if(opacity<.5) discard;
}`;

const lighting =
  BOARD_LIGHT +
  BOARD_FINISH +
  keyProjection +
  `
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

export const bodyV =
  vs +
  dose +
  contour +
  `
out vec3 coord,point,normal;
out vec4 ink;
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
      // A patch is born as a small rise inside the roll. Retreat
      // from the four eventual edges until the local film levels.
      float dome=moving*(.54+.46*moving);
      float reach=pow(2.*max(abs(a.x),abs(a.z)),3.);
      vec2 steer=vec2(sin(k+8.2*a.z),cos(1.4*k-7.1*a.x));
      float wave=7.*a.x+k+1.18*sin(9.*a.z-k);
      p.xz+=dome*(.034*steer+.039*curl.zx-(.09+.19*reach)*a.xz);
      p.y+=dome*(.052*sin(wave)-.43*p.y);
      norm.xz+=dome*(.46*steer+.20*curl.xz-.27*cos(wave));
    }else{
      // First contact is in the ink, behind the wet lip. The youngest
      // facets are recessed and their normals still follow the roll.
      float retreat=moving*(.418+.582*moving);
      vec3 stepIn=norm*mix(.023,.065,smoothstep(.024,.167,length(p.xz)));
      // Two sides of a narrow turned lip can pass through one
      // another if each travels on its normal. Let the whole pleat
      // under the column contract radially around the same axis.
      vec3 radial=vec3(.236*a.x,.01*n.y,.236*a.z);
      p-=retreat*mix(radial,stepIn,smoothstep(.183,.296,a.y));
      norm+=.39*retreat*curl;
    }
  }
  p=crest(p,extra.w,g);
  coord=data.y>1.5 ? p : a;
  normal=turn(norm);
  point=center.xyz+center.w*turn(p);
  ink=data;
  seat=extra.xyz;
  gl_Position=project(point);
  if(data.y>.5){
    shaft*=1.-smoothstep(.81,1.,g);
    windowLight=mix(windowLight,.5,smoothstep(.81,1.,g));
  }
}`;

export const bodyF =
  fs +
  lighting +
  focusedLight +
  `
in vec3 coord,point,normal;
in vec4 ink;
in float age;
flat in vec3 seat;
uniform vec4 waves[32];
uniform int landings;
vec2 ripple(vec2 p) {
  vec2 result=vec2(0.);
  for(int i=0;i<landings;i++) {
    vec4 wave=waves[i];
    vec2 delta=p-wave.xy;
    float r=length(delta);
    float d=(r-wave.z)/(.089+.056*r);
    // The front sees the surface window. The receding face behind it
    // briefly shows the colour of the water instead.
    float crest=exp2(-d*d);
    float dip=exp2(-.51*(d+1.51)*(d+1.51));
    float facing=.72+.28*dot(delta,vec2(-.83,-.56))/max(.05,r);
    result+=vec2(crest*facing,dip)*wave.w;
  }
  return result;
}
void main(){
  bool isPiece=ink.y<.5;
  float settleAt=seat.x;
  // There is no transparent carving. Only a packed, connected patch
  // can write a solid depth sample. The irregular threshold is fixed
  // in material space and approaches the cut from the inside.
  float seal=.379;
  if(age<.95){
    vec3 a=coord*vec3(23.,22.,26.);
    vec3 roll=sin(a.yzx+.67*a.zxy+ink.w);
    float pore=sin(a.x+roll.z)*cos(a.y-1.12*roll.x)+.62*sin(a.z*1.52+roll.y);
    vec3 pores=isPiece ? vec3(.083,.046,.037) : vec3(.124,.083,.049);
    seal+=pores.x*pore+pores.y*sin(3.7*(a.y+.39*a.x)+pore);
    seal+=pores.z*cos(2.87*a.z-1.43*a.y+roll.x+1.91*roll.z);
    if(isPiece){
      // Fingering along a wet contact. The smaller pores stay
      // attached to the same grains while the facet levels out.
      vec3 vein=a*.82+.612*roll;
      float ridge=sin(4.6*vein.x-5.9*vein.y+3.34*vein.z);
      float cut=sin(6.1*vein.y+2.8*ridge+3.*pore)*cos(11.*vein.z+.9*ridge);
      seal+=.009+.031*ridge+.033*cut;
    }
  }
  vec3 V=normalize(eye-point);
  vec3 N=normalize(normal);
  if(dot(V,N)<0.) N=-N;
  vec3 light=normalize(vec3(-.58,.89,.48));
  float nl=dot(N,light)*.5+.5;
  // The liquid tiles catch a bright rim. On the pieces only light
  // from the scene can pick out a ridge, never the viewer's angle.
  float grazing=isPiece ? 0. : max(0.,1.-abs(dot(V,N)));
  float rim=grazing*grazing*grazing;
  float wet=1.-smoothstep(.29,.996,age);
  vec3 R=reflect(-V,N);
  vec2 p=vec2(coord.x+.48*coord.z,coord.y+.28*coord.x-.33*coord.z);
  vec2 q=p*6.+ink.w;
  float vein=.5;
  if(t<strike){
    vec2 drift=vec2(t*.24,-t*.53);
    float swirl=fb(q*.63+drift);
    vein=fb(q*vec2(1.3,4.)+vec2(4.,9.)*swirl-drift);
    vein+=.27*sin(vein*19.+4.*swirl);
    // Derivatives for the vein texture need a complete 2x2 quad.
    // Sample under a uniform condition, then let each facet dry.
    float reading=max(smoothstep(0.,.128,wet),1.-smoothstep(-4.1,-3.48,t-strike));
    vein=mix(.5,vein,reading);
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
  if(wet>0. && isPiece) {
    // The youngest facet still has the colour of the compressed dye.
    // As the meniscus flattens, the same reflection becomes coherent.
    vec3 damp=mix(vec3(.815,.769,.90),vec3(.137,.091,.195),ink.x);
    float wave=vein-.5;
    float turning=R.y+.17*R.x+.149*wave;
    float stripe=1.-smoothstep(.001,.087,abs(turning-.446));
    float catchLight=.65+.35*windowLight;
    float thin=pow(max(0.,dot(R,normalize(vec3(.54,.761,.36)))),19.);
    float cap=.437*band+.314*glint+.297*thin+.261*stripe*catchLight;
    float wisp=.47*wave+.14*sin(23.*vein+q.y)+.049*cos(281.*coord.y+1.71*q.x);
    float tip=.42+.58*max(0.,dot(N,light));
    cap+=.3*tip*pow(max(0.,1.-abs(turning-.244-.14*wave)),24.);
    vec3 film=damp+(.091+.014*ink.x)*(nl-.54)+lines*.327+.122*wisp;
    vec3 reflected=vec3(.813,.864,1.)*(.238+.762*ink.x)*cap;
    float polish=4.*wet*(1.-wet);
    c=mix(c,film,wet*.97)+reflected*(.29*wet+.956*polish);
  }
  if(ink.y>.5 && ink.y<1.5){
    float wetTile=1.-smoothstep(.176,.991,age);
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
    // New material first returns the broken, lavender light of a
    // liquid lamella. The reflected window narrows as the patch sets.
    vec3 rolled=mix(vec3(.742,.673,.889),vec3(.178,.096,.254),ink.x);
    rolled+=vec3(.75,.73,1.)*(.164*(vein-.5)+.149*(veins-.5)+.076*(flute-.5)+.118*(nl-.61));
    float fold=1.-smoothstep(.057,.34,abs(R.z+.54+.18*(eddy-.5)));
    c=mix(c,rolled,wetTile*.932)+vec3(.097,.116,.137)*wetTile*(.58*fold+.46*glint);
    // Only the flat batch supplies a landing time. Sweep the reflection
    // across each face in the direction its diagonal is travelling.
    if(settleAt>10.){
      float dt=t-settleAt;
      float lock=smoothstep(-.34,-.05,dt)*(1.-smoothstep(-.05,.19,dt));
      float along=(1.-2.*ink.x)*(coord.x+coord.z);
      // The last folds disturb the reflected window. Let it approach
      // white in the remaining headroom of each channel so the ivory
      // still carries a texture at the crest of the sweep.
      float flash=1.-smoothstep(.0,.036,abs(dt+.043-.082*along+.033*(mix(eddy,veins,.51)-.5)));
      vec3 silver=mix(vec3(.81,.93,1.),vec3(.48,.73,1.),ink.x);
      vec3 radiance=silver*lock*(.029+.49*bevel+.294*flash*(.81+.38*veins));
      vec3 white=max(vec3(.001),1.-c);
      c+=white*(1.-exp(-radiance/white));
    }
  }
  float pool=smoothstep(-4.54,-2.62,t-strike)*(1.-smoothstep(-.72,-.01,t-strike));
  if(pool>0.) {
    float l=sunlight(point,1.38);
    vec3 flood=vec3(.827,.75,1.)*max(0.,l-.1);
    float lip=pow(1.-clamp(dot(V,N),0.,1.),3.);
    vec3 gleam=vec3(.8,.684,1.)*lip*(.093+.19*ink.x);
    if(isPiece){
      // Cool occlusion around the stem separates the carved ivory
      // from pale squares. Let the rear window catch a sliver of ebony.
      float face=smoothstep(-.45,.94,dot(light,N));
      vec3 shadow=vec3(.38,.36,.53)*(1.-face);
      c*=1.-pool*mix(shadow,vec3(.133,.17,.11),ink.x);
      float rim=pow(max(0.,dot(R,normalize(vec3(.42,.36,-.97)))),14.);
      c+=pool*(vec3(.72,.85,1.)*rim*(.22+.26*ink.x)+(.36+.7*ink.x)*flood*nl+gleam);
    }else{
      c*=1.-pool*vec3(.163,.186,.085);
      c+=pool*(.297*flood*(.31+.69*nl)+gleam);
    }
  }
  if(landings>0){
    float thin=1.-smoothstep(.27,1.,coord.y);
    vec2 wave=ripple(point.xz+.038*vec2(vein-.5));
    float support=isPiece ? thin*thin : .27+.73*max(0.,N.y);
    c*=1.-vec3(.28,.31,.18)*support*min(1.,wave.y);
    vec3 glint=mix(vec3(.71,.826,1.),vec3(1.,.83,.584),.42+.39*windowLight);
    c+=glint*support*min(1.,wave.x)*(.276+.25*ink.x);
  }
  float reach=transmission(range);
  c+=(dither(gl_FragCoord.xy)-.5)*.011*(1.-dry);
  if(age<seal) discard;
  outColor=vec4(c*reach,reach);
}`;

// A falling parcel is indexed by when it passed the meniscus. Follow the
// same parcel down all six skins, with more water entrained in the outer
// layers. Their near edges turn back into the leading mushroom.
export const jetV =
  vs +
  `
uniform vec3 acrossJet, intoJet;
uniform vec2 feedRadius[${INLET_SAMPLES}];
uniform vec4 entryRate[${INLET_SAMPLES}];
uniform vec4 budget;
out vec4 dye;
out vec4 mist;
out float supply;
void main(){
  float u=a.x, across=2.*a.y-1.;
  float layer=extra.w, seed=data.w, skin=layer/5.;
  float age=angles.x, throat=angles.y, spread=angles.z;
  if(age-center.w>=data.y){
    gl_Position=vec4(2.,0.,0.,1.);
    return;
  }
  float travel=center.w*(.84+.16*u)*u;
  float born=age-travel;
  float phase=seed+6.2*born+.47*sin(3.3*born+seed);
  float wet=smoothstep(0.,data.z<1.5 ? .218 : .29,travel);
  float tail=smoothstep(data.y-${RUNOUT}-.038,data.y,born);
  // Keep the first row exactly on the photographed mouth. Advect its
  // actual width down the neck before the first sheets come free.
  float bulge=1.+.18*sin(phase)+.07*cos(phase*1.72);
  float width=mix(angles.w,throat*bulge,smoothstep(0.,.10,u));
  float f=(.84+.16*u)*u*${INLET_SAMPLES - 1}.;
  int j=min(int(f),${INLET_SAMPLES - 2});
  vec4 rate=mix(entryRate[j],entryRate[j+1],f-float(j));
  supply=budget[int(data.z)]*rate[int(data.z)];
  if(data.z<1.5){
    vec2 section=mix(feedRadius[j],feedRadius[j+1],f-float(j));
    width=mix(section[int(data.z)],width,.34*wet);
  }

  // Flatten the current against the water it displaces. Roll the
  // veils out and up at different heights, while a thin, sinuous
  // core still feeds the lowest billow.
  float swirl=seed+1.61*layer+.64*phase;
  float angle=3.72*across+.86*swirl+.53*wet;
  float roll=smoothstep(.63-.32*skin+.046*cos(swirl),1.,u);
  float turn=roll*(4.47+.58*sin(swirl)+.54*sin(angle));
  float fan=spread*wet*(1.-.13*tail);
  float bend=u*u*(2.-u);
  vec3 p=mix(center.xyz,extra.xyz,vec3(bend,u,u));
  float channel=sin(3.141593*u);
  float twist=phase+u*4.19+skin*3.15;
  float flank=sin(3.62*across+.37*sin(7.2*across+swirl)+twist);
  float ripple=cos(2.56*across+.87*swirl);
  // Keep the contact row on the meniscus. Torsion carries fibres
  // from the face of the stream into its receding side.
  float radius=width*(1.64-.39*wet)*(1.-tail*(.69-.38*skin));
  float nose=smoothstep(.5,.92,u)*(1.-smoothstep(.06,.39,age));
  radius*=1.-nose*nose;
  float peel=smoothstep(.107,.83,u)*wet;
  float widthAtLip=fan*skin*peel;
  float a=swirl+1.53*across+.43*flank;
  vec2 dir=vec2(cos(a),sin(a));
  vec3 q=vec3(across,0.,wet*(.34*flank+.48*across*across-.18));
  q.xz=rot(wet*(.65*flank+twist*.52))*q.xz;
  q+=wet*vec3(.44*flank,.32*sin(angle),.31*ripple);
  q*=radius;
  q.xz+=width*channel*vec2(.83*sin(6.4*born+seed),.52*cos(4.3*born));
  q.xz+=widthAtLip*dir*(.32+.19*flank+.35*sin(turn-.36)+.33*roll);
  q.y+=widthAtLip*(.08+.105*roll-.315*sin(turn+.26)+.12*ripple);
  q.y+=fan*(.13*skin-.08)*roll;
  // Flatten and then reverse the flow through the roll. The
  // sheet cannot end in a point at the centre of a billow.
  float pulse=4.2*born+1.93*seed+4.61*u;
  float blossom=smoothstep(.57,1.,u);
  float bud=fan*blossom*(1.-.71*skin);
  float rim=3.94*blossom+.69*flank+.43*cos(swirl);
  vec2 spoke=vec2(cos(2.93*across+swirl),sin(2.93*across+swirl));
  q.xz+=bud*(.31+.16*sin(rim))*spoke;
  q.y+=bud*(.27-.21*cos(rim));
  float tide=smoothstep(data.y-.36,data.y+.015,born)*sin(3.14159*u);
  q.y+=fan*.24*tide*flank;
  q.x+=fan*(.19*sin(pulse)+.074*sin(1.94*pulse))*channel;
  q.z+=fan*.117*sin(1.35*pulse)*channel;
  float distort=fan*(.61+.39*skin);
  q.x+=distort*.124*sin(6.92*q.y+5.3*q.z+phase);
  q.z+=distort*.098*sin(6.8*q.x-6.4*q.y-1.31*phase);
  q.y+=distort*.116*sin(9.3*q.x-6.2*q.z-.86*swirl);
  q.x+=distort*.043*sin(13.4*q.y+10.8*q.z+swirl);
  q.y+=distort*.036*cos(15.3*q.x+12.4*q.z-1.1*phase);
  q.x+=distort*.014*sin(26.4*q.y-24.8*q.z-swirl);
  q.y+=distort*.016*cos(29.3*q.x+27.6*q.z+phase);
  q.x+=distort*.0065*cos(56.1*q.y+44.4*q.z+phase);
  q.y+=distort*.0055*cos(59.4*q.x+51.6*q.z-swirl);
  p+=q.x*acrossJet+vec3(0.,q.y,0.)+q.z*intoJet;
  gl_Position=project(p);
  dye=vec4(across,born,seed+layer*1.57,skin);
  mist=vec4(data.x,u,wet,roll);

}`;

export const jetF =
  fs +
  `
in vec4 dye;
in vec4 mist;
in float supply;
uniform bool integrate;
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
  float taper=1.-smoothstep(.969-.024*wet,1.,u);
  float edge=1.-smoothstep(.53,1.,abs(x));
  float visible=veil*edge*taper;
  // A sheet viewed almost edge on should trail off into filaments.
  visible*=1.-.52*skin;
  visible*=1.-smoothstep(.24,.94,abs(x))*(.36+.44*skin);
  // Estimate compression in a section of birth times as the jet
  // fans out. A grazing fold still has a finite optical path.
  vec2 dx=dFdx(dye.xy),dy=dFdy(dye.xy);
  float scale=.5*res.y*lens.y*gl_FragCoord.w;
  float area=abs(dx.x*dy.y-dx.y*dy.x)*scale*scale;
  vec2 slope=scale*vec2(dFdx(range),dFdy(range));
  float stainPath=area*inversesqrt(1.+.012*area*area+.048*dot(slope,slope));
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
  float crease=abs(sin(7.38*warp+2.4*born+seed+1.3*veins.b));
  float ridge=1.-smoothstep(.035,.19+fwidth(crease),crease);
  float weave=1.-smoothstep(.36,.98,abs(warp));
  float stain=.021+1.01*veins.r+.17*veins.b+.16*veins.g;
  float fibre=abs(sin(17.4*warp+4.1*born+seed+5.2*veins.b));
  stain+=.61*(1.-smoothstep(.0,.28+fwidth(fibre),fibre))*weave;
  // Keep the neighbours of a fading edge through the last derivative.
  if(visible*supply<.0001)discard;
  float depth=weave*(stain+ridge*(.14+.42*veins.r))*(1.+.51*roll)
    *mix(.61-.31*skin,1.28,core);
  // A concentrated ribbon is already striated before its outer
  // edges roll up. Keep the mean deposit across the mouth.
  float coreX=x+.207*a+.061*b;
  float flutes=sin(18.*coreX+3.2*born+seed+.96*sin(7.5*x+seed+9.1*born)+.43*sin(19.*born+warp));
  float neck=(1.-smoothstep(.32,.67,abs(coreX)))
    *(.89+.29*flutes+.27*sin(coreX*13.+seed+3.1*born)+.48*ridge);
  // The turn thins out before the flanks pass the lens. Small
  // variations in width remain visible through the core.
  depth*=mix(.89+.53*a,.38+1.9*veins.r,skin);
  // Each time slice is a finite annulus of the inlet budget.
  // The dense neck gives way to five lifted skirts at the nose.
  // Use the same return path, absorption and scattering as the cap.
  float tau=visible*supply*stainPath*mix(2.47*neck,depth,wet)*(1.+mist.x*(.32+1.13*core));
  float light=clamp(.232+.27*windowLight+.21*shaft+.29*a+.23*b+.071*flutes*(1.-wet)+
    wet*(.36*veins.g-.16*veins.r-.11*ridge),0.,1.);
  // The descending column shadows itself. The rolling veils face
  // back into the window, exposing the pleats of the folded stream.
  float velvet=sin(5.3*warp+seed+4.1*born+.75*flutes);
  light=clamp(light+.182*velvet+.133*flutes-mist.x*(.217-.154*skin)+.072*wet,0.,1.);
  if(integrate){
    float thickness=tau*transmission(range);
    float weight=thickness*exp2(-.646*clamp(range*attenuation,.1,12.));
    outColor=vec4(mist.x*weight,light*weight,weight,thickness);
    return;
  }
  float alpha=1.-exp(-tau);
  vec3 milk=mix(vec3(.72,.777,.904),vec3(.59,.649,.791),uNight)
    +light*vec3(.33,.29,.21);
  vec3 coal=vec3(.012,.015,.041)+light*vec3(.102,.126,.19);
  outColor=vec4(fog(mix(milk,coal,mist.x),range),alpha);
}`;
