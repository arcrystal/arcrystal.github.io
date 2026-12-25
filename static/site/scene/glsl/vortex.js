// The enhanced scroll pass shares the grid, orientation and inner wind
// with units.js. Its outer wind carries the cubes, sparks and their trails.
// The click and basic programs can run independently of these materials.
import { VHEAD, FHEAD, VORTEX_UNIT, CUBE_FRAME, WIND_PATH } from './units.js';
import { GIANTS_GLSL } from '../giants.js';
import { VORTEX } from '../../lerp.js';
import { NOISE } from './common.js';
import { FLIGHT } from './flight.js';
import { FOLD, WAVE } from './vortex-release.js';
import { BOW_TIME } from './vortex-burst.js';
import { CHARGE, FUNNEL, GROW_WIND } from './vortex-formation.js';

const CURRENT = /* glsl */ `
uniform float uTurn;  // wind angle including the extra turns in the longer middle
float goldCurrent(float P, float height, float azimuth) {
  // A crest runs from the floor to the crown, with a cooler trailing crest.
  // Height is measured along the world axis, before the orbit is tilted.
  float d = height-(P-.13)*1.83;
  float lead = exp(-64.*d*d);
  float behind = d+.20;
  float spiral = .5+.5*cos(azimuth-uTurn+height*9.);
  return (lead+.36*exp(-130.*behind*behind)) * (.37+.63*spiral*spiral);
}
`;

// One instanced triangle strip per trail. Adjacent spans share both
// projected endpoints, including their costly orbit and tangent samples.
const RIBBON = /* glsl */ `
vec2 ribbonUV(float steps) {
  return vec2(float(gl_VertexID/2)/steps, 1.-2.*float(gl_VertexID%2));
}
`;

// Position of the hot wire on the outside of the swarm. Its head is
// also the local light source used to shade the polished cube faces.
const HOT_WIRE = GROW_WIND + /* glsl */ `
vec2 wirePoint(float P, float lag, vec2 band, float R) {
  float y=uView.y*(1.-(P-.13)*1.83+.022*lag);
  return vec2(y,R*max(VX_HUG,vortexFunnel(y,band))*1.045*tipRadius(y/uView.y));
}
vec3 spun(float y, float r, float a) {
  float z=.8*r*sin(a);
  return vec3(uView.x*.5+r*cos(a),y+z*sin(VX_TILT),z*cos(VX_TILT));
}
vec4 stormProject(vec2 xy, float w) {
  return vec4((xy/uView*2.-1.)*vec2(1.,-1.)*w,.55*w-.44,w);
}
`;

// Ribbons and sparks age in the same direction on both walls. Preserve
// the upper/lower position of each grain through the contraction.
const INFLOW = HOT_WIRE + FUNNEL + /* glsl */ `
float windCover(float P, float bank){
  return .84*catchLight(bank)*(1.-smoothstep(.23,.411,P));
}
vec3 inflow(float age, float bank, float phase, float width, float P){
  vec2 tangent;
  float q=1.-age;
  vec3 pos=funnel(q,bank,uTurn,width,phase,P,tangent);
  return foldWind(pos,.5-.5*bank*q,mouthRadius(),P);
}
`;

const HELIX = HOT_WIRE + /* glsl */ `
vec3 helixAt(float s, float R, float phase, vec2 band, float P, float turn) {
  float k=min(1.,s/.85);
  float rim=smoothstep(.78,1.,s);
  float y=mix(band.y,band.x,pow(k,1.15))-rim*.07*uView.y;
  float a=phase+turn+TAU*2.54*(.61*s+.39*smoothstep(.04,.93,s))+rim*2.45;
  float waist=.404+.027*sin(17.*s-2.2*uTime+phase);
  float r=mix(waist,.98,pow(max(0.,1.-k/.6),3.));
  r=mix(r,1.,rim);
  return foldWind(growWind(spun(y,r*R,a),s,band),s,R,P);
}
`;

// Use exactly the same trajectory for the cube centre and every wake tap.
// The sampled storm time is the scroll clock. The ambient eddy continues
// rotating when the visitor stops. A motion pause freezes both.
const TRAJECTORY = VHEAD + VORTEX_UNIT + CURRENT + FOLD + HELIX + /* glsl */ `
uniform highp sampler2D carriers;
float ridePace(float raw, vec2 c){
  return vortexPace(raw,.44*vortexCharacter(c).x);
}
vec3 ride(vec2 home, vec2 dest, vec2 c, float P, float u, float turn,
          out float k, out float back, out float crossing) {
  vec2 band=stormBand(P,uView);
  float R=vortexWide(band,uView);
  float axis=.5*uView.x;
  vec2 seed=hash2(c+21.1);
  // Invert the helix's vertical profile. Feed each side into one arm
  // and carry the pieces up the visible length even after the crown
  // has risen past the screen. A cell never changes arms mid-flight.
  float span=max(1.,band.y-band.x);
  float top=.85*pow(min(1.,band.y/span),1./1.15);
  float height=clamp((band.y-home.y)/span,0.,1.);
  float joinAt=.85*pow(height,1./1.15);
  float climb=top*(.82*u+.43*seed.x-.074);
  float s=mix(climb,joinAt,.24);
  // Keep the first tiles on the growing skirt. Release them up the
  // continuous outer spiral as the two tips open into a single column.
  if(uFormation.w<1.){
    float limit=.85*pow(max(0.,(band.y-uFormation.x*uView.y)/span),1./1.15);
    float skirt=limit*(.047+.63*u+.26*seed.x);
    s=mix(skirt,s,uFormation.w);
  }
  s=clamp(s,.025,.973);
  float phase=(home.x<axis?PI:0.)+.22*(seed.y-.5);
  float drift=hash(c+1.7);
  vec3 ring=helixAt(s,R*(.99+.18*drift),phase,band,P,turn);
  // Let the wire shine between the facets. A small depth offset along
  // the view ray keeps its projected centreline intact.
  float gap=min(uGrid.z,uGrid.w)*.58;
  ring.xy+=(ring.xy-.5*uView)*gap/(FOCAL-min(700.,ring.z));
  ring.z-=gap;
  ring.y+=(hash(c+9.6)-.5)*min(42.,.10*R);

  // Bow the approach into the wind and sling the other face down onto
  // its destination. The curve meets both the sheet and the moving arm
  // with matching velocity. Cross the axis behind the luminous column.
  bool leaving=u<.5;
  vec2 cell=leaving?home:dest;
  float age=leaving?u:1.-u;
  // The tile first rises in its own footprint. It has already shrunk
  // when it starts crossing the neighbouring cells.
  k=smoothstep(0.,.20,age);
  float sweep=smoother((age-.032)/.218);
  float bow=4.*sweep*(1.-sweep);
  float side=cell.x<axis?-1.:1.;
  vec3 centre=mix(vec3(cell,0.),ring,sweep);
  centre.x+=bow*side*.092*R;
  centre.y-=bow*min(.084*uView.y,.22*R)*(.74+.52*drift);
  centre.z+=bow*mix(.08,-.31,smoothstep(.05,.56,sweep))*R;
  // Narrow each crossing in projection, especially on a phone where
  // the cubes take up a larger fraction of the throat.
  float x=abs(centre.x-axis)/max(.36*R,1.)/(1.-min(700.,centre.z)/FOCAL);
  crossing=(1.-smoothstep(.40,.93,x))*smoothstep(.06,.52,k);
  back=k*(1.-smoothstep(-.17*R,.015*R,centre.z));
  return centre;
}
`;

export const STORM_CUBES = TRAJECTORY + CUBE_FRAME + /* glsl */ `
// STORM_CUBES
out vec2 uvFace, uvPage;
flat out int face;
flat out vec4 material;
flat out float firelight;
flat out vec3 normal, tangent, bitangent;
out vec3 point;
void main(){
  ivec2 c = cellOf(gl_InstanceID,int(uGrid.x));
  vec2 home,dest;
  float ax,drop,raw;
  if(!vortexUnit(c,home,dest,drop,ax,raw)){ gl_Position=GONE;return; }
  float P = transitP(uH), k, back, crossing;
  // Only the cells with a visible wake leave the page as little
  // crystals. The remaining material lifts as ink and dust.
  float leader=texelFetch(carriers,c,0).r;
  if(leader<=0.){ gl_Position=GONE;return; }
  float u = ridePace(raw,vec2(c));
  vec3 centre = ride(home,dest,vec2(c),P,u,uTurn,k,back,crossing);
  // Both pages sit behind the wind. Only let the small, airborne
  // cubes pass in front, including when a landing is right on the axis.
  bool nearSide=k>.62 && centre.z>0.;
  if ((uPass==1)!=nearSide){gl_Position=GONE;return;}
  float r = hash(vec2(c)+9.1);
  // Finish an odd number of half-turns with the Science face square.
  gTh=PI*(r<.5?3.:5.)*vortexSweep(u);
  gTilt=VX_TILT*k;
  gWob=k*(r-.5)*1.7;
  gTax=normalize(vec3(hash(vec2(c)+3.1),hash(vec2(c)+4.2),hash(vec2(c)+6.4))-.5+1e-3);
  gTum=TAU*smoother(u)*(r<.5?1.:2.);
  int f=gl_VertexID/6;
  vec2 edge=QUAD[gl_VertexID%6]*2.-1.;
  // Pull a shallow tile out of its socket first. The edges draw up into a
  // cube before the wind compresses it. Reverse this as the sky slots in.
  float raised=smoothstep(0.,.24,k);
  float small=mix(.066,.14,r)+.069*leader;
  float size=mix(.25,small,smoothstep(.035,.67,k))*(1.-.42*crossing);
  vec3 halfBox=.5*vec3(uGrid.zw,min(uGrid.z,uGrid.w)*mix(.065,1.,raised))*size;
  centre.z+=halfBox.z*(1.-k)*(2.*raised-1.);
  normal=orient(NRM[f]);
  vec3 eye=vec3(uView*.5,FOCAL);
  if(dot(normal,eye-centre-orient(NRM[f]*halfBox))<=0.){gl_Position=GONE;return;}
  tangent=orient(TU[f]);bitangent=orient(TV[f]);
  point=centre+orient((NRM[f]+edge.x*TU[f]+edge.y*TV[f])*halfBox);
  float h=1.-(centre.y-centre.z*tan(VX_TILT))/uView.y;
  float az=atan(centre.z/.73,centre.x-uView.x*.5+.001);
  float wave=max(goldCurrent(P,h,az),home.x<ax?.36*k:0.);
  // The inverse-square falloff stays local, including when the wire
  // swings around behind the cubes. Keep unlit facets in shadow.
  vec2 band=stormBand(P,uView);
  vec2 wire=wirePoint(P,.23,band,vortexWide(band,uView));
  vec3 source=spun(wire.x,wire.y,uTurn-9.*(P-.13)*1.83-.23);
  vec3 delta=(source-centre)/clamp(.076*uView.x,46.,125.);
  float incidence=dot(normal,delta)*inversesqrt(.025+dot(delta,delta));
  firelight=(.19+max(0.,incidence))/(1.+1.75*dot(delta,delta));
  float ember=leader*smoothstep(.48,.78,u);
  material=vec4(k,back,wave,ember);
  face=f;
  uvFace=edge;
  uvPage=f==0?home+edge*.5*uGrid.zw:dest+vec2(-edge.x,edge.y)*.5*uGrid.zw;
  gl_Position=project(point);
  gl_Position.z=.55*gl_Position.w-.44;
}`;

export const STORM_FINISH = FHEAD + NOISE + FLIGHT + /* glsl */ `
in vec2 uvFace,uvPage;
flat in int face;
flat in vec4 material;
flat in float firelight;
flat in vec3 normal,tangent,bitangent;
in vec3 point;

vec3 reflection(vec3 r, float wave){
  float sky=smoothstep(-.47,.49,-r.y);
  vec3 metal=mix(vec3(.017,.052,.104),vec3(.14,.36,.55),sky);
  float contour=r.y+.26*r.x+.07*sin(5.*r.z);
  metal+=vec3(.15,.59,.71)*exp(-abs(contour-.45)*7.);
  metal+=vec3(.83,.97,1.)*exp(-abs(contour+.43)*15.);
  metal+=vec3(.17,.34,.54)*pow(max(0.,-r.x),5.);
  metal*=.44+.56*smoothstep(.012,.22,abs(contour-.02));
  vec3 hot=mix(vec3(.88,.39,.11),vec3(1.,.85,.42),wave);
  metal+=hot*(.27+wave)*exp(-abs(r.x+.28*r.z-.57)*8.);
  return metal;
}
void main(){
  float k=material.x,back=material.y,wave=material.z,ember=material.w;
  vec2 uv=abs(uvFace);
  vec2 aa=clamp(.5*fwidth(uvFace),vec2(.01),vec2(.19));
  vec2 b=smoothstep(vec2(.82)-aa,vec2(1.)+aa,uv);
  float edge=max(b.x,b.y);
  // Shallow optical curvature on each face bends the reflected streaks
  // without rounding off the silhouette. Narrow striations stay on the face.
  vec2 slope=1.14*b*sign(uvFace)+uvFace*(.084+.048*dot(uvFace,uvFace));
  vec3 n=normalize(normal+slope.x*tangent+slope.y*bitangent);
  vec3 eye=normalize(vec3(uView*.5,1100.)-point);
  vec3 axis=normalize(vec3(.5*uView.x-point.x,-.08*uView.y,-point.z));
  vec3 key=normalize(vec3(-.38,-.66,.69));
  float dif=max(0.,dot(n,key));
  float viewN=clamp(dot(n,eye),0.,1.);
  float fres=pow(1.-viewN,3.);
  vec3 r=reflect(-eye,n);
  vec3 env=reflection(r,wave);
  float rim=pow(max(dot(r,key),0.),38.)+.54*pow(max(dot(r,axis),0.),16.);
  float core=clamp(dot(n,axis)*.62+.4,0.,1.);
  vec3 film=.5+.5*cos(vec3(0.,2.,4.)+r.y*3.5+viewN*4.);
  vec3 paper=texture(uTexA,tUV(uvPage)).rgb;
  vec3 night=vortexBlur(uTexB,uvPage,uRegion.zw,1.);
  // The paper below is already in the shadow of the funnel. Bring up
  // the reflected face with the bevel to avoid a white tile popping in.
  vec3 base=face==0?paper*vec3(.39,.53,.63):face==1?night:mix(paper*.54,night,.58);
  vec3 inWind=env*(.51+.58*dif)+.036*film+rim*.78;
  if(face==0) inWind=mix(paper*(.11+.53*dif),inWind,.66);
  if(face==1) inWind=mix(night*.6+vec3(.015,.088,.16),inWind,.65);
  float heat=clamp(wave*1.37+ember,0.,1.);
  vec3 gold=mix(vec3(.85,.22,.027),vec3(1.,.77,.26),core);
  vec3 cold=mix(vec3(.06,.37,.86),vec3(.19,1.,.94),dif);
  vec3 colour=mix(inWind, gold*(.25+.62*dif+.52*core)+env*.34,heat);
  colour+=mix(cold,gold,heat)*(.21*fres+.12*core);
  float vein=abs(uvFace.x*.28+uvFace.y*.64+.08*sin(3.*uvFace.x)+normal.y);
  colour+=film*.095*exp(-vein*16.);
  // Keep the unlit bevels dark. A narrow reflected band crosses the
  // turning surfaces only where they pick up the hot filament.
  float streak=exp(-26.*abs(r.y+.26*r.x-.18))*wave*wave;
  // Recessed facets under a silver lip. A seam of light sweeps from the
  // corners across each face as the sidewalls unfold from the sheet.
  float inset=max(uv.x,uv.y);
  float score=1.-smoothstep(.025,.12+max(aa.x,aa.y),abs(inset-.72));
  vec3 enamel=mix(vec3(.35,.86,1.),vec3(1.,.71,.25),heat);
  float trace=exp(-5.*abs(2.62-uvFace.x-uvFace.y-10.*k));
  colour*=1.-.35*score;
  colour+=enamel*(edge*(.21+.62*dif+.32*heat)+trace*(.38+edge)+.64*b.x*b.y);
  colour+=vec3(1.,.92,.68)*ember*exp(-6.*dot(uv,uv));
  colour+=vec3(1.,.84,.46)*((heat*.22+ember*.43)*(.43+rim+edge)+1.36*streak);
  colour+=vec3(1.,.41,.065)*firelight*(1.+.73*edge)*wave;
  // Translucent blue glass on the far side of the spinning column.
  colour=mix(colour,vec3(.04,.22,.39)+env*.31+edge*.24,back*.78);
  // Hold the sky face opaque down to the instant the ground takes it
  // over, so the empty socket never flashes back through it.
  float alpha=(1.-.71*back)*(face==1?1.:smoothstep(.0,.075,k));
  // Keep some room above diffuse white for fine glints on a bright face.
  vec3 gloss=max(colour-.65,vec3(0.));
  colour=min(colour,vec3(.65))+.37*(1.-exp(-gloss*2.8));
  vec3 col=mix(base,colour,smoothstep(.0,.20,k));
  float P=transitP(uH);
  alpha*=smoothstep(-.10,.045,P)*(1.-smoothstep(.235,.407,P))*
         (.12+.83*smoothstep(.04,.49,k));
  o=vec4(col*alpha,alpha);
}`;

// Bend a short tapered wake through the actual recent positions of a few
// cubes. Evaluate a bounded interval for every frame, with no frame history.
export const WAKE_STEPS = 12;
export const WAKE_SPAN = .013;
export const STORM_WAKE = TRAJECTORY + WIND_PATH + RIBBON + /* glsl */ `
uniform float uTurnRate;
out vec3 tint;
out float side,opacity;
const float steps=float(${WAKE_STEPS});
vec3 wakePoint(vec2 home, vec2 dest, vec2 c, float u, float dt, out float k, out float fade){
  float age=ridePace(max(0.,u-dt/${VORTEX.d}),c);
  float back,crossing;
  vec3 p=ride(home,dest,c,transitP(uH)-dt,age,uTurn-dt*uTurnRate,k,back,crossing);
  fade=(1.-.76*back)*(1.-.76*crossing);
  return p;
}
void main(){
  int cols=int(uGrid.x);
  int id=int(texelFetch(carriers,cellOf(gl_InstanceID,cols),0).g+.5);
  ivec2 c=cellOf(id,cols);
  float hot=texelFetch(carriers,c,0).r;
  vec2 home,dest;
  float ax,drop,u;
  if(!vortexUnit(c,home,dest,drop,ax,u)){gl_Position=GONE;return;}
  vec2 q=ribbonUV(steps);
  float t=q.x;
  // Stretch the thread between the cut and the wind. On the arm itself
  // keep the exposure short so individual cubes remain distinguishable.
  float transfer=smoothstep(.16,.34,abs(u-.5));
  float lengthP=${WAKE_SPAN}*mix(.36,.98,transfer)*(.69+.31*hot);
  float dt=(1.-t)*lengthP;
  float P=transitP(uH)-dt;
  float k,fade,k0,fade0;
  vec3 p=wakePoint(home,dest,vec2(c),u,dt,k,fade);
  vec3 prior=wakePoint(home,dest,vec2(c),u,dt+.0002,k0,fade0);
  float at=atan(p.z/.73,p.x-uView.x*.5+.001);
  float h=1.-(p.y-p.z*tan(VX_TILT))/uView.y;
  float gold=max(hot*smoothstep(.46,.7,u),max(goldCurrent(P,h,at),home.x<ax?k:0.));
  tint=mix(vec3(.07,.8,1.),vec3(1.,.66,.19),gold);
  side=q.y;
  vec3 frame=onScreen(p);
  vec2 tangent=frame.xy-onScreen(prior).xy;
  vec2 normal=normalize(vec2(-tangent.y,tangent.x)+vec2(.00001));
  float width=(.58+2.1*hot)*(.18+.82*t)/frame.z;
  gl_Position=stormProject(frame.xy+normal*side*width,frame.z);
  opacity=smoothstep(-.105,.025,P)*(1.-smoothstep(.245,.395,P))*k*fade*(.43+.3*hot+.23*transfer)*t*(1.-smoothstep(.93,1.,u));
}`;

export const STORM_THREAD = FHEAD + /* glsl */ `
in vec3 tint;
in float side,opacity;
void main(){
  float d=abs(side);
  float a=opacity*(1.-smoothstep(.05,1.,d));
  o=vec4(tint*a,a*.46);
}`;

export const WIND_STEPS = 44;
export const BRAID_STEPS = 224;
export const STORM_WIND = VHEAD + WIND_PATH + CURRENT + FOLD + INFLOW + RIBBON + /* glsl */ `
out vec3 vCol;
out vec4 vField;
vec3 windAt(float s, float bank, float width, float phase, float shear, float P){
  float twist=28.*s-2.4*uTime+phase;
  return inflow(s,bank,phase+shear*sin(twist),width*(1.+.49*shear*cos(twist)),P);
}
void main(){
  float id=float(gl_InstanceID);
  float r1=hash(vec2(id,1.3)),r2=hash(vec2(id,2.9)),r3=hash(vec2(id,4.1)),r4=hash(vec2(id,6.7));
  vec2 S=uView;
  float P=transitP(uH);
  float bank=gl_InstanceID%2==0 ? 1. : -1.;
  float upper=.5-.5*bank;
  float life=windCover(P,bank);
  if(life<=0.){gl_Position=GONE;return;}
  bool guide=uPass==1;
  float steps=guide?float(${BRAID_STEPS}):float(${WIND_STEPS});
  // Three groups of closely spaced fibres hold their shape as they turn.
  // Leave the remaining strands free to drift between them.
  bool braid=gl_InstanceID<96;
  bool glint=gl_InstanceID<32;
  float strand=floor(id/2.);
  float initial=braid ? floor(id/32.)*TAU/3.+.26*(r4-.5) : r4*TAU;
  float radius=1.;
  float shear=braid?.16:.21;
  float trail=braid?.29:.21;
  float speed=.11+.09*r2;
  float t0=(1.+trail)*fract((uTime*speed+P*1.5)/(1.+trail)+r3);
  if(guide){
    // Companion threads slip in and out of the two broad sweeps.
    initial=(strand>2.?PI:0.)+.095*strand*(r2-.5);
    shear=.042*strand;
    radius+=strand*(r1-.5)*.068;
    trail=1.;
    t0=1.;
  }else radius=braid?.84+.29*r1:.4+.97*r1;
  initial+=upper*2.26;
  vec2 off=ribbonUV(steps);
  float t=off.x;
  float du=trail/steps;
  float s=t0-(1.-t)*trail;
  float sc=clamp(s,0.,1.);
  vec3 p=windAt(sc,bank,radius,initial,shear,P);
  vec3 centre=onScreen(p);
  vec2 before=onScreen(windAt(max(0.,sc-du),bank,radius,initial,shear,P)).xy;
  vec2 after=onScreen(windAt(min(1.,sc+du),bank,radius,initial,shear,P)).xy;
  vec2 dir=after-before;
  dir=dot(dir,dir)>1e-4 ? normalize(dir) : vec2(1.,0.);
  float spin=smoothstep(.08,.6,sc)*(1.-smoothstep(.85,1.,sc)*.5);
  float side=off.y;
  float h=.5-.5*bank*(1.-sc);
  float angle=atan(p.z/.56,p.x-S.x*.5+.001);
  float front=smoothstep(-.65,.72,sin(angle));
  float pulse=goldCurrent(P,h,angle);
  float forming=1.-uFormation.w;
  // Modulate whole bundles as a surge travels inwards. The broader
  // veil keeps turning between the faster knots of luminous material.
  float surge=.5+.5*cos(12.*sc-4.3*uTime-22.*P+initial);
  life*=mix(.48,1.,smoothstep(.35,1.18,uRiver.w))*(.67+.74*surge);
  float impulse=recoil(P,1.-sc);
  life*=1.+1.52*impulse;
  // As the jet breaks through, leave a clear path between the remnants
  // of the funnels. The outer walls still carry the original colours.
  float release=smoothstep(.25,.31,P);
  life*=1.-release*(1.-smoothstep(.045,.33,abs(p.x-.5*S.x)/min(S.x,S.y)));
  if(guide){
    float width=(strand==0.?15.:strand==3.?7.:2.3)*mix(.64,1.,smoothstep(340.,1140.,S.x));
    width*=mix(.55,1.,front);
    // Both currents carry highlights from the mouth towards the eye.
    float flow=42.*sc-uTime*5.-P*49.+upper*PI;
    float shine=.5+.5*sin(flow+sin(7.*sc+uTime));
    float accent=strand==0.?1.:.77*pow(.5+.5*cos(flow*.54+strand*2.5),2.);
    float light=life*smoothstep(.0,.068,sc)*(1.-smoothstep(.93,1.,sc));
    light*=mix(.19,1.,front)*(.75+.25*shine)*accent;
    vec3 ice=mix(vec3(.015,.93,1.),vec3(.10,.46,1.),spin);
    vec3 amber=mix(vec3(1.,.30,.034),vec3(1.,.68,.21),shine);
    vCol=mix(ice,amber,max(upper,.55*pulse));
    vCol=mix(vCol,mix(ice,amber,upper),forming*.68);
    vCol=mix(vCol,vec3(1.,.97,.91),impulse*.84);
    vField=vec4(side,light,pow(shine,5.),strand);
    gl_Position=stormProject(centre.xy+vec2(-dir.y,dir.x)*side*width/centre.z,centre.z);
    return;
  }
  float fire=glint ? max(pulse,.32+.52*smoothstep(.09,.25,P)) : pulse;
  // Build up the exposed front of the column without adding glare at
  // the crown as the two tips meet.
  float throat=smoothstep(.10,.36,sc)*(1.-smoothstep(.77,.93,sc));
  float sheen=throat*(.25+.75*front);
  // A broad, quiet skirt with an ice-blue core to each filament.
  float width=mix(3.4,1.64,spin)*(braid?1.74:.69+.49*r2);
  // Soft wakes between the finer strands give the far wall some depth.
  float wake=(braid?0.:smoothstep(.68,1.,r3))*forming;
  // A broad wake seen end-on used to fold over its own edge, leaving
  // a rectangular glint. Foreshorten it with the projected curve.
  float across=abs(dir.x);
  width*=1.+wake*mix(6.,13.,smoothstep(390.,1060.,S.x))*across*across;
  width*=1.+sheen*(braid?.94:.60);
  width*=mix(.69,1.,front)*(.38+.62*sqrt(t));
  float tip=smoothstep(.94,1.,t);
  width*=1.-.86*tip;
  vec2 wing=vec2(-dir.y*(1.-.91*wake),dir.x);
  vec2 xy=centre.xy+wing*side*width/centre.z;
  vec3 teal=mix(vec3(.015,.45,.52),vec3(.09,.94,.96),front);
  vec3 indigo=mix(vec3(.034,.062,.24),vec3(.15,.48,1.),front);
  vec3 core=mix(vec3(.53,.155,.045),vec3(1.,.66,.22),front);
  vec3 base=mix(teal,indigo,smoothstep(.05,.52,spin));
  base=mix(base,core,smoothstep(.58,1.,spin));
  base=mix(base,vec3(1.,.57,.095),min(1.,fire*1.3));
  base=mix(base,mix(mix(teal,indigo,.56),vec3(1.,.53,.094),upper),forming*.84);
  float a=life*pow(t,.88)*smoothstep(.0,.035,sc)*(1.-smoothstep(.95,1.,sc));
  a*=(.26+.59*front)*(braid?1.05:.76)*(.77+.23*r4)/(1.+wake*3.8);
  // Narrow directional highlights run along the head of a spiral.
  float hot=pow(.5+.5*cos(11.*sc+initial-uTime*2.3),5.)*(.35+.65*front);
  // Deeper pigment over paper, a brighter rim as the background darkens.
  float night=smoothstep(.15,.73,P);
  vCol=base*(mix(.77,1.15,night)+sheen*(braid?.55:.32));
  vField=vec4(side,min(1.,a*(1.+.46*sheen)),hot+sheen*(braid?.61:.21),fire);
  gl_Position=stormProject(xy,centre.z);
}`;

export const WIND_FINISH = FHEAD + /* glsl */ `
in vec3 vCol;
in vec4 vField;
void main(){
  float d=abs(vField.x);
  if(uPass==1){
    // A dark lip on the underside keeps the white filament visible on
    // both the unbroken paper and the sky. A wider bloom trails it.
    float line=vField.w==0.?exp(-d*d*119.):exp(-d*d*7.);
    float glow=exp(-d*d*5.);
    float lip=exp(-d*d*9.)*(1.-.46*vField.x);
    vec3 col=vCol*(.50*glow+.69*line);
    col+=mix(vCol,vec3(1.),.89)*line*(.68+.68*vField.z);
    o=vec4(col*vField.y,lip*vField.y);
    return;
  }
  float core=exp(-16.*d*d);
  float a=vField.y*min(1.,.69*core+.49*(1.-smoothstep(.1,1.,d)));
  vec3 col=vCol*(.58+.56*core);
  col+=vec3(.67,.88,1.)*(vField.z*.54+vField.w*.38)*core;
  o=vec4(col*a,a*(1.-.18*vField.w));
}`;

// Each hot strand is a moving part of the vortex. The first rolls out
// along the flared crown, the second rides the cubes, and the last winds
// up the turquoise skirt. Both the strand and the metal it sheds use the
// same position, including the lean and the perspective of the wind.
const CURRENT_PATH = VHEAD + WIND_PATH + HOT_WIRE + FUNNEL + FOLD + /* glsl */ `
uniform vec3 uArc; // unwrapped head angle, light, spark energy
vec3 currentPoint(float P, float a, float lag, float spread, float seed) {
  vec2 band = stormBand(P,uView);
  float R = vortexWide(band,uView);
  if(uPass==0){
    // The hot crest follows the outside of the same descending wall.
    vec2 tangent;
    float weave=sin(a*2.+seed*TAU+uTime*2.);
    return funnel(.81+.029*lag,-1.,a,1.+.051*spread*weave,.12*spread*weave,P,tangent);
  }
  float r,y;
  if (uPass==1) {
    vec2 wire=wirePoint(P,lag,band,R);
    y=wire.x;
    r=wire.y;
  } else {
    float s = .274-.034*lag;
    float k = min(s/.85,1.);
    float rim = smoothstep(.78,1.,s);
    y = mix(band.y,band.x,pow(k,1.15))-rim*.07*uView.y;
    r = mix(R,.1*R+6.,1.-pow(1.-min(k/.55,1.),2.6));
    r = mix(r,R*.94,rim);
  }
  float wobble = sin(a*2.+seed*TAU+uTime*2.);
  r *= 1.+.066*wobble*spread;
  y += ((seed-.5)*22.+wobble*6.)*spread;
  vec3 p=spun(y,r,a);
  return uPass==2 ? foldWind(p,.274-.034*lag,R,P) : p;
}
`;

export const CREST_STEPS = 96;
export const STORM_CREST = CURRENT_PATH + RIBBON + /* glsl */ `
out vec4 field;
void main(){
  float P=transitP(uH);
  vec2 q=ribbonUV(float(${CREST_STEPS}));
  float t=q.x;
  float seed=hash(vec2(float(gl_InstanceID),.39));
  float spread=gl_InstanceID==0?0.:1.;
  float lag=(1.-t)*(uPass==2?6.25:5.35);
  float a=uArc.x-lag;
  vec3 p=currentPoint(P,a,lag,spread,seed);
  vec3 frame=onScreen(p);
  vec2 next=onScreen(currentPoint(P,a+.003,lag-.003,spread,seed)).xy;
  vec2 tangent=normalize(next-frame.xy+vec2(.00001));
  float side=q.y;
  float front=smoothstep(-.32,.46,sin(a));
  float width=mix(uPass==1?12.:9.,3.7,spread)*(.48+.52*t)/frame.z;
  width*=mix(.65,1.,front)*mix(.78,1.,smoothstep(360.,880.,uView.x));
  vec2 xy=frame.xy+side*width*vec2(-tangent.y,tangent.x);
  gl_Position=stormProject(xy,frame.z);
  float light=uArc.y*smoothstep(0.,.65,t)*(1.-smoothstep(.961,1.,t));
  light*=mix(1.,.61,spread)*mix(uPass==0?.49:.20,1.,front);
  field=vec4(side,light,t,spread);
}`;

export const CREST_FINISH = FHEAD + /* glsl */ `
in vec4 field;
void main(){
  float d=abs(field.x), t=field.z;
  float core=exp(-d*d*88.);
  float wire=exp(-d*d*21.);
  float haze=exp(-d*d*4.8)*(1.-field.w);
  float tip=smoothstep(.67,.99,t);
  vec3 fire=mix(vec3(1.,.34,.035),vec3(1.,.83,.29),t);
  if(uPass==2) fire=mix(vec3(.035,.77,1.),fire,smoothstep(.51,.87,t));
  // A dark copper lip holds the white filament against the light paper.
  float rim=uPass==0?.67:.23;
  float coverage=min(1.,wire+rim*exp(-d*d*8.));
  vec3 col=fire*(.69*wire+haze*(.23+.24*tip))+vec3(1.,.98,.76)*core*(.63+.67*tip);
  o=vec4(col*field.y,coverage*field.y);
}`;

// Four brief contacts each revolution. One instance is one moving hot
// grain, stretched between its projected positions over a short exposure.
// Time is in radians since release. Gravity and drag act in the rising air
// column, so it all works at arbitrary scroll speeds without frame history.
export const STORM_STEEL = CURRENT_PATH + /* glsl */ `
// STORM_STEEL
out vec2 local;
flat out vec4 energy; // trace length, radius, light, heat

vec3 flight(vec3 v, float t, float drag, float split, vec3 kick) {
  // Integral of velocity under linear drag. A child inherits its parent's
  // position and velocity at fracture, then gets a lateral impulse.
  float dt=max(t-split,0.);
  vec3 travel=(v*(1.-exp(-drag*t))+kick*(1.-exp(-drag*dt)))/drag;
  travel.y+=.061*t*t;
  return travel;
}
void main(){
  int contact=gl_InstanceID%4, i=gl_InstanceID/4;
  bool left=contact%2==1, second=contact>=2;
  // The two edges of the column throw the spray out along the tangent.
  float az=left ? (second?2.76:2.16) : (second?-.24:.075);
  float lag=second?1.64:.23;
  float angle=uArc.x-az-lag;
  float roundId=floor(angle/TAU);
  float time=angle-TAU*roundId;
  float group=float(contact+uPass*4);
  vec2 event=vec2(roundId,group)+.71;
  float power=hash(event);
  // The first eight large grains can split once into pairs. Their
  // fragments share every launch parameter down to the fracture point.
  bool child=i>8 && i<=24;
  float root=float(child?1+(i-1)%8:i);
  vec2 seed=event+vec2(11.7*root,root*.19);
  vec2 rand=hash2(seed+4.1), aim=hash2(seed+7.65);
  vec2 jitter=hash2(seed+12.3);
  // A slower spray of filings comes off the trailing edge after the
  // initial cut. Its release is spread along the wire, not across space.
  bool fine=i>24 && i%2==1;
  float delay=i==0?0.:(fine?1.42:.43)*jitter.x*jitter.x;
  float age=time-delay;
  float split=1.12+1.05*jitter.y;
  float lifetime=root<=8.?3.9+1.61*rand.x:1.1+3.82*rand.x;
  if(child)lifetime=split+.66+1.25*rand.y;
  if(fine)lifetime=1.6+2.35*rand.x;
  if(i==0)lifetime=1.34;
  float start=child?split:0.;
  if(age<=start||age>=lifetime){gl_Position=GONE;return;}
  float a=az+min(delay,.43);
  vec3 origin=currentPoint(transitP(uH),a,lag+max(0.,delay-.43),0.,0.);
  float scale=clamp(uView.x*.132,48.,238.)*(uPass==0?.60:1.);
  float light=uArc.z*(second?.74:1.)*(.68+.47*power);
  float fade=smoothstep(0.,.068,age-start)*(1.-smoothstep(.6,1.,(age-start)/(lifetime-start)));
  vec2 q=QUAD[gl_VertexID%6]*2.-1.;
  // A very short flare at the point of contact, behind the flying grit.
  if(i==0){
    vec3 ctr=onScreen(origin);
    float r=min(78.,.114*uView.x)/ctr.z;
    local=q;
    energy=vec4(-1.,r,light*fade*exp(-1.94*age),1.);
    gl_Position=stormProject(ctr.xy+q*r,ctr.z);
    return;
  }
  float speed=(.43+1.06*aim.x)*(second?.84:1.)*(fine?.48:1.);
  float radial=(left?.44:.98)+(rand.y-.5)*.59;
  float dz=cos(a)+radial*sin(a);
  float lift=(fine?1.75:.93)*(aim.y-.59)+.53*(power-.5);
  vec3 velocity=vec3(-sin(a)+radial*cos(a),.30*dz+lift,.32*dz)*speed;
  float drag=.37+.39*(1.-rand.x);
  vec3 kick=vec3(0.);
  if(child){
    float signY=i>16?1.:-1.;
    kick=vec3((left?1.:-1.)*(.1+.2*jitter.x),signY*(.16+.32*aim.x),.06);
  }
  float exposure=mix(.050,.32,rand.y*rand.y);
  if(root<=8.)exposure=child?.164:.22+.16*rand.y;
  if(fine)exposure=.065;
  vec3 head=onScreen(origin+scale*flight(velocity,age,drag,split,kick));
  vec3 tail=onScreen(origin+scale*flight(velocity,max(start,age-exposure),drag,split,kick));
  vec2 span=head.xy-tail.xy;
  float len=length(span);
  vec2 dir=len<.001?vec2(1.,0.):span/len;
  float cooling=(age-start)/(lifetime-start);
  float heat=1.-cooling;
  // Larger grains burn brighter just as they fragment.
  float flash=root<=8. && !child ? exp(-24.*(age-split)*(age-split)):0.;
  float radius=(.45+.55*aim.x+.42*flash)*(child||fine?.74:1.)/head.z;
  radius*=mix(.79,1.,smoothstep(360.,950.,uView.x));
  float reach=5.8*radius;
  local=vec2(.5*len+q.x*(.5*len+reach),q.y*reach);
  vec2 xy=tail.xy+dir*local.x+vec2(-dir.y,dir.x)*local.y;
  gl_Position=stormProject(xy,head.z);
  float twinkle=1.+.17*sin(11.*age+root);
  energy=vec4(len,radius,light*fade*twinkle*(.9+.42*aim.x+.8*flash),min(1.,heat+.45*flash));
}`;

export const STEEL_FINISH = FHEAD + /* glsl */ `
in vec2 local;
flat in vec4 energy;
void main(){
  float len=energy.x, radius=energy.y, light=energy.z;
  if(len<0.){
    vec2 p=abs(local);
    float r=length(p);
    float ray=exp(-p.x*5.-p.y*142.)+exp(-p.y*8.-p.x*142.);
    vec3 glow=vec3(1.,.32,.033)*(.94*exp(-5.5*r)+exp(-25.*r))
             +vec3(1.,.92,.63)*(ray+exp(-260.*r*r));
    o=vec4(glow*light*(1.-smoothstep(.7,1.,r)),0.);
    return;
  }
  float s=clamp(local.x/max(.01,len),0.,1.);
  float d=length(local-vec2(s*len,0.))/radius;
  float head=length(local-vec2(len,0.))/radius;
  float fire=energy.w*(.58+.42*s);
  vec3 hot=mix(vec3(1.,.088,.007),vec3(1.,.61,.068),smoothstep(.02,.69,fire));
  hot=mix(hot,vec3(1.,.97,.76),smoothstep(.54,1.,fire));
  float edge=exp(-d*d*(3.6-2.7*s));
  float bed=exp(-.16*d*d);
  float bead=exp(-.37*head*head);
  float a=light*(.13+.87*sqrt(s));
  vec3 col=hot*(edge*1.46+.62*bead)+vec3(.98,.24,.012)*(.45*bed+.41*bead);
  float lip=uPass==0?.61:.22;
  o=vec4(col*a,min(1.,a*(edge+lip*bed)));
}`;

// Half of the grains spill off the two outer helices. The rest are carried
// by the inner eddies and the expanding skirt. A short projected tangent
// gives each fast grain a tail even when scrolling reverses or stops.
export const STORM_SPARKS = VHEAD + WIND_PATH + CURRENT + FOLD + INFLOW + /* glsl */ `
out vec2 local;
flat out vec4 energy;
flat out float trail;
void grain(vec3 centre,vec2 dir,float size,vec3 col,float spark){
  // Reserve the full diffraction halo for the few large, bright points.
  vec2 q=QUAD[gl_VertexID%6]*2.-1.;
  float extent=3.5+5.*spark;
  local=vec2(q.x*(extent+.5*trail)-.5*trail,q.y*extent);
  vec2 xy=centre.xy+size*(dir*local.x+vec2(-dir.y,dir.x)*local.y);
  gl_Position=stormProject(xy,centre.z);
  energy=vec4(col,spark);
}
// Before the skirt needs its grains, use them for a spinning spray at
// the join. Travel and cooling retrace the same arc on a reverse scroll.
void contactSpray(float P,float angle,float speed,float seed,float scatter){
  float age=(P-contactP)/.104;
  float t=age-.085*seed;
  if(t<=0.||age>=1.){gl_Position=GONE;return;}
  float reach=min(uView.x,uView.y)*(.14+.35*speed);
  float r=reach*t*(2.-t);
  float a=angle+.52*t+.29*uTime;
  float tilt=.18+(scatter-.5)*(.04+.85*seed*seed);
  vec3 spoke=vec3(cos(a),tilt*sin(a),.63*sin(a));
  vec3 centre=onScreen(vec3(.5*uView,0.)+spoke*r);
  float light=smoothstep(0.,.063,t)*(1.-smoothstep(.14,.92,age));
  float spark=pow(seed,12.);
  float size=(.44+.66*seed+.42*spark)/centre.z;
  trail=min(r*.14,(2.+12.*spark)*(1.-t))/size;
  vec3 tint=mix(vec3(.14,.78,1.),vec3(1.,.52,.076),step(.5,scatter));
  grain(centre,normalize(spoke.xy+.00001),size,(tint+.34*spark)*light*(.25+.68*seed),spark);
}
void main(){
  float id=float(gl_InstanceID);
  float P=transitP(uH);
  vec2 S=uView;
  vec2 band=stormBand(P,S);
  float r1=hash(vec2(id,3.5)),r2=hash(vec2(id,8.2)),r3=hash(vec2(id,2.5));
  float R=vortexWide(band,S);
  gSpin=uTurn;gBuf=r3;
  float initial=TAU*hash(vec2(id,1.7));
  float age=fract((.11+.1*r1)*uTime+P*1.75+r3);
  bool ribbon=gl_InstanceID%4<2, ring=gl_InstanceID%4==2;
  // Half the grains belong to the descending gold current. At
  // contact one set leaves it to ride the outgoing pressure wave.
  bool spray=ring && P<contactP;
  if(spray){
    ring=false;
    ribbon=true;
  }else if(ring && P<.36){
    contactSpray(P,initial,r1,r2,r3);
    return;
  }
  float s=ring?.21*age*age:age;
  float bank=(spray || gl_InstanceID%4==1) ? -1. : 1.;
  float light=windCover(P,bank)*smoothstep(.49,1.06,uRiver.w);
  if(spray)light*=1.-smoothstep(contactP-.014,contactP,P);
  if(ring)light*=smoothstep(.36,.74,P);
  if(light<=0.){gl_Position=GONE;return;}
  vec2 drift=hash2(vec2(id,5.61));
  float arm=.5-.5*bank;
  vec3 pos;
  vec2 dir=vec2(1.,0.);
  trail=0.;
  if(ring){
    pos=flowAt(s,R*(.33+.74*sqrt(r1)),initial,1.7+2.6*r2,band.y,band.x,S.x*.5);
    pos=foldWind(growWind(pos,s,band),s,R,P);
  }else{
    float scatter=.035+.52*drift.x*drift.x;
    float width=ribbon ? 1.+scatter*cos(initial) : .43+.83*sqrt(r1);
    float phase=ribbon ? 2.26*arm+scatter*sin(initial)*1.48+PI*step(.66,r2) : initial;
    pos=inflow(s,bank,phase,width,P);
    if(spray){
      float pull=smoothstep(contactP-.038,contactP-.004,P+.007*drift.x);
      pos=mix(pos,vec3(.5*S,0.),pull);
      light*=1.-.87*pull;
    }
    if(ribbon){
      vec3 ahead=inflow(min(1.,s+.001),bank,phase,width,P);
      vec2 tangent=onScreen(ahead).xy-onScreen(pos).xy;
      dir=normalize(tangent+vec2(.00001));
      trail=pow(drift.y,4.)*min(14.,2.+4.*length(tangent));
    }
  }
  vec3 centre=onScreen(pos);
  float near_=smoothstep(-.20,.18,pos.z/R);
  float h=1.-(band.y-pow(min(s/.85,1.),1.15)*(band.y-band.x))/S.y;
  float hot=goldCurrent(P,h,atan(pos.z/.73,pos.x-S.x*.5+.001));
  float speck=pow(.5+.5*sin(uTime*(3.+4.*r1)+12.*P+initial),7.);
  float spark=pow(r2,14.)*speck;
  float size=(.48+.61*r2*r2+.94*spark)/centre.z;
  float fall=smoothstep(0.,.085,age)*(1.-smoothstep(.88,1.,age));
  float heat=ribbon?arm:clamp(hot+.97*r1,0.,1.);
  heat=mix(arm,heat,.18+.82*uFormation.w);
  vec3 col=mix(vec3(.16,.75,1.),vec3(1.,.48,.085),heat);
  float alpha=light*fall*(.19+.8*near_)*(.53+.76*speck+spark);
  grain(centre,dir,size,(col+.36*spark)*alpha,spark);
}`;
export const SPARK_FINISH = FHEAD + /* glsl */ `
in vec2 local;
flat in vec4 energy;
flat in float trail;
void main(){
  vec2 a=abs(local);
  float r2=dot(a,a);
  float tail=clamp(-local.x,0.,trail);
  vec2 d=local+vec2(tail,0.);
  float bead=exp(-r2);
  float streak=exp(-1.85*dot(d,d))*(1.-tail/(trail+.001));
  float spike=exp(-a.x*6.-a.y*.52)+exp(-a.y*6.-a.x*.52);
  vec3 col=energy.rgb*(.78*bead+.61*streak+.26*exp(-.26*r2)+energy.w*spike);
  o=vec4(col+max(energy.r,energy.b)*(.40*bead*bead),0.);
}`;

// Each member of GIANTS is drawn at its true sky position. Its impact time
// comes from the same landing texel as the bottom of the incoming cube.
export const IMPACT_VS = VHEAD + GIANTS_GLSL + WAVE + /* glsl */ `
out vec2 offset;
flat out vec4 glow;
flat out vec3 hue;
flat out float echo;
void main(){
  int i=gl_InstanceID;
  vec4 g=GIANT_POS[i];
  vec2 at=g.xy*uView;
  ivec2 cell=ivec2(g.xy*uGrid.xy);
  float P=transitP(uH);
  float age=P-texelFetch(uReach,cell,0).z;
  float d=waveDepth(at);
  float sharp=skyFocus(d);
  echo=smoothstep(0.,.12,uStorm.z/uStorm.w)*smoothstep(-.031,.018,d)*(1.-smoothstep(.018,.254,d));
  if(age<0.||d>=.254){gl_Position=GONE;return;}
  offset=(QUAD[gl_VertexID%6]*2.-1.)*min(110.,.24*uView.x);
  gl_Position=project(vec3(at+offset,0.));
  glow=vec4(age,1.-smoothstep(.55,1.,sharp),g.z*(.41+.59*smoothstep(.702,.933,P)),g.w);
  hue=GIANT_COL[i];
}`;
export const IMPACT_FS = FHEAD + /* glsl */ `
in vec2 offset;
flat in vec4 glow;
flat in vec3 hue;
flat in float echo;
void main(){
  float age=glow.x, d=length(offset);
  vec2 a=abs(offset);
  float impulse=smoothstep(0.,.007,age)*exp(-19.*age);
  float size=glow.w*(.86+impulse*1.75);
  float spike=exp(-a.y/.75-a.x/(size*13.))+exp(-a.x/.75-a.y/(size*10.));
  float spark=exp(-.56*d*d/(size*size))+.26*exp(-d/(size*4.))+.4*spike;
  vec3 c=mix(hue,vec3(1.,.59,.20),impulse)*spark*(.86+impulse);
  float radius=84.*(1.-exp(-age*24.));
  c+=vec3(1.,.49,.10)*impulse*(.72*exp(-d/28.)+.29*exp(-abs(d-radius)/1.75));
  c*=glow.y*glow.z*(1.-smoothstep(70.,110.,d));
  float shine=exp(-.042*d*d)+.34*exp(-.072*d);
  float rays=exp(-a.y*.91-a.x*.023)+exp(-a.x*.91-a.y*.029);
  // The pressure front reaches the actual mapped stars one at a time.
  // Their glints remain at the same positions on the settled night sky.
  c+=hue*glow.z*echo*(1.32*shine+1.28*rays+.18*exp(-d*.049))*(1.-smoothstep(62.,106.,d));
  o=vec4(c,0.);
}`;

// Downsample just the specular parts. The alpha channel also provides a
// soft directional shadow of the flying objects on the paper.
export const STORM_LIGHT = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D layer;
uniform vec2 pixels;
out vec4 color;
void main(){
  vec2 uv=gl_FragCoord.xy/pixels;
  vec4 light=vec4(0.);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec4 p=texture(layer,uv+.39*vec2(x,y)/pixels);
    light+=vec4(p.rgb*smoothstep(.55,1.,dot(p.rgb,vec3(.38,.55,.13))),p.a);
  }
  color=light/9.;
}`;
export const STORM_RESOLVE = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D layer,light;
uniform vec2 pixels;
uniform float quality, dock;
uniform vec4 coreView;
uniform float progress;
uniform bool bowActive;
${CHARGE}
${BOW_TIME}
out vec4 color;
void main(){
  vec2 uv=gl_FragCoord.xy/pixels;
  vec2 stepPx=1./vec2(textureSize(layer,0));
  vec2 d=.21*stepPx;
  vec4 body=texture(layer,uv);
  if(quality>.5){
    body=.25*(texture(layer,uv+d)+texture(layer,uv-d)
      +texture(layer,uv+vec2(d.x,-d.y))+texture(layer,uv-vec2(d.x,-d.y)));
  }
  vec2 spread=stepPx*7.;
  vec4 nearGlow=texture(light,uv);
  vec4 trail=texture(light,uv+spread*vec2(-.52,1.));
  vec3 glow=.108*nearGlow.rgb;
  if(quality>.5){
    glow+=.041*(trail.rgb+texture(light,uv+spread).rgb+texture(light,uv-spread).rgb+
        texture(light,uv+spread*vec2(1.,-1.)).rgb);
  }
  float shadow=trail.a*.27*(1.-body.a);
  color=body+(1.-dock)*vec4(glow,shadow);
  // Let the eye keep tracking the turning mouths while the brightest
  // light contracts to the two points on the opposite sides of the gap.
  color.rgb*=1.-drawIn(progress)*vec3(.49,.56,.46);
  // Stop down for the close pass. Give the unsteady foreground light a
  // blue shoulder and keep the central pearl at its original exposure.
  if(coreView.w>0.){
    vec2 fromCore=(uv-coreView.xy)*pixels;
    float r=length(fromCore)*coreView.z;
    float exposure=coreView.w*smoothstep(.074,.155,r);
    // Keep the axial outflow ice blue under the shorter exposure.
    float jet=1.-smoothstep(.017,.12,abs(fromCore.x)*coreView.z);
    vec3 plasma=min(color.rgb,vec3(1.))*mix(vec3(.70,.655,.8),vec3(.64,.79,1.),jet);
    plasma+=vec3(.004,.021,.046)*exp(-r*1.75);
    color.rgb=mix(color.rgb,plasma,exposure);
    // A projected sheet has zero area exactly edge-on. Resolve the
    // last filament analytically there so it can't flicker out between
    // samples. Its direction and centre follow the actual shock.
    if(bowActive && progress>.35 && progress<.43){
      float age=bowAge(progress), pitch=abs(bowPitch(age));
      float grazing=1.-smoothstep(.024,.27,pitch);
      vec2 v=(uv-mix(vec2(.5),coreView.xy,bowFollow(age)))*pixels;
      float unit=min(pixels.x,pixels.y);
      float path=abs(v.y-v.x*bowSlope(age))/max(.85,.0014*unit);
      float x=v.x/unit;
      float rim=exp(-path*path*.62)+.26*exp(-.08*path);
      float s=sin(21.*x+age*8.);
      float shine=(.95+.27*s)*(1.-smoothstep(.67,1.44,abs(x)));
      vec3 gold=mix(vec3(1.,.52,.16),vec3(1.,.94,.69),.58+.36*s);
      float lit=grazing*smoothstep(.11,.34,r);
      color.rgb*=1.-.29*lit;
      color.rgb+=lit*rim*shine*gold*1.26;
    }
  }
}`;
