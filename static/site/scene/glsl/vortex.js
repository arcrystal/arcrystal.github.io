// The enhanced scroll pass shares the original grid, orientation, spiral
// and wind equations with units.js. The click and basic programs stay
// separate so all of these materials can fail independently of them.
import { VHEAD, FHEAD, VORTEX_UNIT, CUBE_FRAME, WIND_PATH } from './units.js';
import { GIANTS_GLSL } from '../giants.js';
import { NOISE } from './common.js';
import { FLIGHT } from './flight.js';
import { FOLD, WAVE } from './vortex-release.js';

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

// Position of the hot wire on the outside of the swarm. Its head is
// also the local light source used to shade the polished cube faces.
const HOT_WIRE = /* glsl */ `
vec2 wirePoint(float P, float lag, vec2 band, float R) {
  float y=uView.y*(1.-(P-.13)*1.83+.022*lag);
  return vec2(y,R*max(VX_HUG,vortexFunnel(y,band))*1.045);
}
vec3 spun(float y, float r, float a) {
  float z=.8*r*sin(a);
  return vec3(uView.x*.5+r*cos(a),y+z*sin(VX_TILT),z*cos(VX_TILT));
}
`;

// Use exactly the same trajectory for the cube centre and every wake tap.
// The sampled storm time is the scroll clock. The ambient eddy continues
// rotating when the visitor stops. A motion pause freezes both.
const TRAJECTORY = VHEAD + VORTEX_UNIT + CURRENT + /* glsl */ `
uniform highp sampler2D carriers;
vec3 ride(vec2 home, vec2 dest, vec2 c, float P, float u, out float angle, out float k, out float back) {
  float rad;
  vec3 centre = vortexOrbit(home,dest,c,u,P,uTime,uView,angle,k,rad);
  float ph = hash(c+9.1)*TAU;
  centre += k * vec3(sin(uTime*1.7+ph)*6.,sin(uTime*2.3+ph*1.3)*8.,sin(uTime*1.3+ph*.7)*6.);
  back = k * (1.-smoothstep(-.42*rad,.04*rad,centre.z));
  return centre;
}
`;

export const STORM_CUBES = TRAJECTORY + CUBE_FRAME + HOT_WIRE + /* glsl */ `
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
  float P = transitP(uH), k, back;
  float u = vortexPace(raw,vortexCharacter(vec2(c)).x);
  vec3 centre = ride(home,dest,vec2(c),P,u,gTh,k,back);
  if ((uPass==0 && centre.z>=0.) || (uPass==1 && centre.z<0.)){gl_Position=GONE;return;}
  float r = hash(vec2(c)+9.1);
  gTilt=VX_TILT*k;
  gWob=sin(PI*u)*(r-.5)*2.2;
  gTax=normalize(vec3(hash(vec2(c)+3.1),hash(vec2(c)+4.2),hash(vec2(c)+6.4))-.5+1e-3);
  gTum=TAU*smoother(u)*(r<.5?1.:2.);
  int f=gl_VertexID/6;
  vec2 edge=QUAD[gl_VertexID%6]*2.-1.;
  float leader=texelFetch(carriers,c,0).r;
  float nearSide=smoothstep(.0,.21,centre.z/uView.x);
  float size=1.+k*(.12+.17*leader*nearSide);
  vec3 halfBox = .5*vec3(uGrid.zw,min(uGrid.z,uGrid.w))*size;
  // The face is exactly flush at departure and at touchdown.
  centre.z-=halfBox.z*(1.-smoothstep(.0,.08,k));
  normal=orient(NRM[f]);
  vec3 eye=vec3(uView*.5,FOCAL);
  if(dot(normal,eye-centre-orient(NRM[f]*halfBox))<=0.){gl_Position=GONE;return;}
  tangent=orient(TU[f]);bitangent=orient(TV[f]);
  point=centre+orient((NRM[f]+edge.x*TU[f]+edge.y*TV[f])*halfBox);
  float h=1.-vortexRise(home,dest,u,uView)/uView.y;
  float az=atan(centre.z/.73,centre.x-uView.x*.5+.001);
  float wave=goldCurrent(P,h,az);
  // The inverse-square falloff stays local, including when the wire
  // swings around behind the cubes. Keep unlit facets in shadow.
  vec2 band=vortexBand(P,uView);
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
  vec2 aa=clamp(.5*fwidth(uvFace),vec2(.01),vec2(.09));
  vec2 b=smoothstep(vec2(.89)-aa,vec2(1.)+aa,uv);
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
  vec3 base=face==0?paper:face==1?night:mix(paper*.78,night,.58);
  vec3 inWind=env*(.54+.54*dif)+.044*film+rim*.78;
  if(face==0) inWind=mix(paper*(.22+.61*dif),inWind,.45);
  if(face==1) inWind=mix(night*.6+vec3(.015,.088,.16),inWind,.46);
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
  colour+=edge*(mix(vec3(.41,.83,1.),vec3(1.,.68,.21),heat)*(.13+.69*dif+.31*heat));
  colour+=vec3(1.,.84,.46)*((heat*.22+ember*.43)*(.43+rim+edge)+1.36*streak);
  colour+=vec3(1.,.41,.065)*firelight*(1.+.73*edge)*wave;
  // Translucent blue glass on the far side of the spinning column.
  colour=mix(colour,vec3(.08,.36,.57)+env*.36+edge*.29,back*.74);
  float alpha=1.-.65*back;
  // Keep some room above diffuse white for fine glints on a bright face.
  vec3 gloss=max(colour-.65,vec3(0.));
  colour=min(colour,vec3(.65))+.37*(1.-exp(-gloss*2.8));
  vec3 col=mix(base,colour,smoothstep(.0,.31,k));
  o=vec4(col*alpha,alpha);
}`;

// Bend a short tapered wake through the actual recent positions of a few
// cubes. Evaluate a bounded interval for every frame, with no frame history.
export const WAKE_STEPS = 12;
export const STORM_WAKE = TRAJECTORY + /* glsl */ `
out vec3 tint;
out float side,opacity;
const float steps=float(${WAKE_STEPS});
void main(){
  int cols=int(uGrid.x);
  int id=int(texelFetch(carriers,cellOf(gl_InstanceID,cols),0).g+.5);
  ivec2 c=cellOf(id,cols);
  float hot=texelFetch(carriers,c,0).r;
  vec2 home,dest;
  float ax,drop,u;
  if(!vortexUnit(c,home,dest,drop,ax,u)){gl_Position=GONE;return;}
  vec2 q=QUAD[gl_VertexID%6];
  float t=(float(gl_VertexID/6)+q.x)/steps;
  float lengthP=.006+.005*hot;
  float dt=(1.-t)*lengthP;
  float P=transitP(uH)-dt;
  float age=vortexPace(max(0.,u-dt/.17),vortexCharacter(vec2(c)).x);
  float a,k,back;
  vec3 p=ride(home,dest,vec2(c),P,age,a,k,back);
  float at=atan(p.z/.73,p.x-uView.x*.5+.001);
  float h=1.-vortexRise(home,dest,age,uView)/uView.y;
  float gold=max(hot*smoothstep(.46,.7,u),goldCurrent(P,h,at));
  tint=mix(vec3(.07,.8,1.),vec3(1.,.66,.19),gold);
  side=q.y*2.-1.;
  // Projected tangent of the orbit. The throw tapers out at contact.
  vec2 normal=normalize(vec2(-.8*cos(at)*sin(VX_TILT),-sin(at)));
  p.xy+=normal*side*(1.+3.5*hot)*(.35+.65*t);
  gl_Position=project(p);
  opacity=k*(1.-.76*back)*(.55+.3*hot)*t*(1.-smoothstep(.93,1.,u));
}`;

export const STORM_THREAD = FHEAD + /* glsl */ `
in vec3 tint;
in float side,opacity;
void main(){
  float d=abs(side);
  float a=opacity*(1.-smoothstep(.05,1.,d));
  o=vec4(tint*a,a*.46);
}`;

// Keep the original trumpet, projected ellipse, circulating trails and
// opening crown. Five families of longer fibres turn through the finer wind.
// The asymmetric bright head makes the direction of travel legible.
export const WIND_STEPS = 36;
export const BRAID_STEPS = 88;
export const STORM_WIND = VHEAD + WIND_PATH + CURRENT + FOLD + /* glsl */ `
out vec3 vCol;
out vec4 vField;
vec3 windAt(float s, float r, float angle, float turns, vec2 band, float P){
  vec3 p=flowAt(s,r,angle,turns,band.y,band.x,uView.x*.5);
  return foldWind(p,s,r,P);
}
void main(){
  float id=float(gl_InstanceID);
  float r1=hash(vec2(id,1.3)),r2=hash(vec2(id,2.9)),r3=hash(vec2(id,4.1)),r4=hash(vec2(id,6.7));
  vec2 S=uView;
  float P=transitP(uH);
  gSpin=uTurn;
  vec2 band=vortexBand(P,S);
  float span=band.y-band.x;
  float life=smoothstep(-.2,-.134,P)*(1.-smoothstep(.929,1.081,P));
  if(life<=0.){gl_Position=GONE;return;}
  bool guide=uPass==1;
  float steps=guide?float(${BRAID_STEPS}):float(${WIND_STEPS});
  bool braid=guide||gl_InstanceID<95;
  bool glint=gl_InstanceID<19;
  float arm=guide?mod(id,5.):floor(id/19.);
  float initial=braid ? arm*TAU/5.+(guide?0.:.41*(r4-.5)) : r4*TAU;
  float turns=guide ? 2.94 : braid ? 2.8+.3*r2 : 1.5+2.5*r2;
  float R0=(guide ? .96 : braid ? .89+.11*r1 : .25+.75*r1)*vortexWide(band,S);
  gBuf=guide?.5:r3;
  // Let the entire tail leave the crown before the next cycle. Three
  // staggered runs on each guide trace the same helix through the mist.
  float trail=guide?.515:braid?.285:.20;
  float speed=guide?.164:.11+.09*r2;
  float phase=guide ? floor(id/5.)/3.+.173*arm : r3;
  float t0=(1.+trail)*fract((uTime*speed+P*1.5)/(1.+trail)+phase);
  vec2 off=QUAD[gl_VertexID%6];
  float t=(float(gl_VertexID/6)+off.x)/steps;
  float du=trail/steps;
  float s=t0-(1.-t)*trail;
  float sc=clamp(s,0.,1.);
  vec3 p=windAt(sc,R0,initial,turns,band,P);
  vec3 centre=onScreen(p);
  vec2 before=onScreen(windAt(max(0.,sc-du),R0,initial,turns,band,P)).xy;
  vec2 after=onScreen(windAt(min(1.,sc+du),R0,initial,turns,band,P)).xy;
  vec2 dir=after-before;
  dir=dot(dir,dir)>1e-4 ? normalize(dir) : vec2(1.,0.);
  float spin=smoothstep(.08,.6,sc)*(1.-smoothstep(.85,1.,sc)*.5);
  float side=2.*off.y-1.;
  float h=1.-(band.y-pow(min(sc/.85,1.),1.15)*span)/S.y;
  float angle=atan(p.z/.73,p.x-S.x*.5+.001);
  float front=smoothstep(-.65,.72,sin(angle));
  float pulse=goldCurrent(P,h,angle);
  float fire=(guide?arm==0.:glint) ? max(pulse,.32+.52*smoothstep(.09,.25,P)) : pulse;
  // A broad, quiet skirt with an ice-blue core to each filament.
  float width=guide?mix(7.8,5.1,spin):mix(3.4,1.64,spin)*(braid?1.74:.69+.49*r2);
  width*=mix(.69,1.,front)*(.38+.62*sqrt(t));
  float tip=smoothstep(.94,1.,t);
  width*=1.-.86*tip;
  vec2 xy=centre.xy+vec2(-dir.y,dir.x)*side*width/centre.z;
  vec3 teal=mix(vec3(.015,.45,.52),vec3(.09,.94,.96),front);
  vec3 indigo=mix(vec3(.034,.062,.24),vec3(.15,.48,1.),front);
  vec3 core=mix(vec3(.53,.155,.045),vec3(1.,.66,.22),front);
  vec3 base=mix(teal,indigo,smoothstep(.05,.52,spin));
  base=mix(base,core,smoothstep(.58,1.,spin)*(guide && (arm==1.||arm==3.)?.14:1.));
  base=mix(base,vec3(1.,.57,.095),min(1.,fire*1.3));
  float a=life*pow(t,.88)*smoothstep(.0,.035,sc)*(1.-smoothstep(.95,1.,sc));
  // Open spaces between the arms as the column closes. The brightest
  // tips heat up just before the star releases the pressure wave.
  float fold=diskFold(P);
  a*=1.-smoothstep(.696,.846,P)*smoothstep(.47,.735,sc);
  a*=1.-fold*(guide?.05:.53);
  base=mix(base,vec3(1.,.54,.14),fold*smoothstep(.135,.43,sc));
  a*=guide ? (.25+1.05*front) : (.29+.65*front)*(braid?1.12:.8)*(.77+.23*r4);
  // Narrow directional highlights run along the head of a spiral.
  float hot=pow(.5+.5*cos(11.*sc+initial+uTime*2.3),5.)*(.35+.65*front);
  // Deeper pigment over paper, a brighter rim as the background darkens.
  float night=smoothstep(.15,.73,P);
  vCol=base*mix(.77,1.15,night);
  vField=vec4(side,a,hot,fire);
  gl_Position=vec4(xy.x/S.x*2.-1.,1.-xy.y/S.y*2.,0.,1.);
}`;

export const WIND_FINISH = FHEAD + /* glsl */ `
in vec3 vCol;
in vec4 vField;
void main(){
  float d=abs(vField.x);
  if(uPass==1){
    // A shaded edge and a hairline reflection on the leading surface
    // make the rotation legible even over the pale paper.
    float spec=vField.x-.22;
    float rim=exp(-spec*spec*73.);
    float shoulder=1.-smoothstep(.25,1.,d);
    vec3 col=vCol*(.32+.76*exp(-5.*d*d));
    col+=vec3(.77,.92,1.)*rim*(.63+vField.z*.87);
    float a=shoulder*min(1.,vField.y);
    o=vec4(col*a,a*.91);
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
const CURRENT_PATH = VHEAD + WIND_PATH + HOT_WIRE + FOLD + /* glsl */ `
uniform vec3 uArc; // unwrapped head angle, light, spark energy
vec3 currentPoint(float P, float a, float lag, float spread, float seed) {
  vec2 band = vortexBand(P,uView);
  float R = vortexWide(band,uView);
  float r,y;
  if (uPass==1) {
    vec2 wire=wirePoint(P,lag,band,R);
    y=wire.x;
    r=wire.y;
  } else {
    float s = uPass==0 ? .969-.034*lag : .274-.034*lag;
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
vec4 stormProject(vec2 xy, float w) {
  return vec4((xy/uView*2.-1.)*vec2(1.,-1.)*w,.55*w-.44,w);
}
`;

export const CREST_STEPS = 96;
export const STORM_CREST = CURRENT_PATH + /* glsl */ `
out vec4 field;
void main(){
  float P=transitP(uH);
  vec2 q=QUAD[gl_VertexID%6];
  float t=(float(gl_VertexID/6)+q.x)/float(${CREST_STEPS});
  float seed=hash(vec2(float(gl_InstanceID),.39));
  float spread=gl_InstanceID==0?0.:1.;
  float lag=(1.-t)*(uPass==2?6.25:5.35);
  float a=uArc.x-lag;
  vec3 p=currentPoint(P,a,lag,spread,seed);
  vec3 frame=onScreen(p);
  vec2 next=onScreen(currentPoint(P,a+.003,lag-.003,spread,seed)).xy;
  vec2 tangent=normalize(next-frame.xy+vec2(.00001));
  float side=q.y*2.-1.;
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

// Fine scintillation follows the wind all the way into the spinning disk.
export const STORM_SPARKS = VHEAD + WIND_PATH + CURRENT + FOLD + /* glsl */ `
out vec2 local;
flat out vec4 energy;
void main(){
  float id=float(gl_InstanceID);
  float P=transitP(uH);
  vec2 S=uView;
  vec2 band=vortexBand(P,S);
  float r1=hash(vec2(id,3.5)),r2=hash(vec2(id,8.2)),r3=hash(vec2(id,2.5));
  float R0=vortexWide(band,S)*(.45+.56*sqrt(r1));
  gSpin=uTurn;gBuf=r3;
  float initial=TAU*hash(vec2(id,1.7));
  float age=fract(.16*uTime+P*1.75+r3);
  float s=age;
  // A faster stream under the main vortex rolls up as the base lifts.
  bool ring=gl_InstanceID%3==0;
  if(ring)s=.21*age*age;
  vec3 pos=flowAt(s,R0,initial,1.7+2.6*r2,band.y,band.x,S.x*.5);
  pos=foldWind(pos,s,R0,P);
  vec3 centre=onScreen(pos);
  float near_=smoothstep(-.36,.31,pos.z/R0);
  float h=1.-(band.y-pow(min(s/.85,1.),1.15)*(band.y-band.x))/S.y;
  float hot=goldCurrent(P,h,atan(pos.z/.73,pos.x-S.x*.5+.001));
  float speck=pow(.5+.5*sin(uTime*(3.+4.*r1)+12.*P+initial),7.);
  float spark=pow(r2,12.)*speck;
  float size=(.46+.71*r2+1.23*spark)/centre.z;
  float fall=smoothstep(0.,.085,age)*(1.-smoothstep(.88,1.,age));
  float light=smoothstep(-.16,.07,P)*(1.-smoothstep(.94,1.081,P));
  light*=1.-smoothstep(.696,.846,P)*smoothstep(.47,.735,s);
  if(ring)light*=smoothstep(.36,.74,P);
  vec3 col=mix(vec3(.25,.85,1.),vec3(1.,.65,.22),min(1.,.23+hot+.65*r1));
  float alpha=light*fall*(.11+.58*near_)*(.38+.91*speck+spark);
  local=QUAD[gl_VertexID%6]*2.-1.;
  vec2 xy=centre.xy+local*(8.*size);
  gl_Position=vec4(2.*xy.x/S.x-1.,1.-2.*xy.y/S.y,0.,1.);
  energy=vec4((col+.36*spark)*alpha,spark);
}`;
export const SPARK_FINISH = FHEAD + /* glsl */ `
in vec2 local;
flat in vec4 energy;
void main(){
  vec2 a=abs(local);
  float r=length(a);
  float spike=exp(-a.x*53.-a.y*4.)+exp(-a.y*53.-a.x*4.);
  float glow=exp(-58.*r*r)+.34*exp(-4.4*r)+energy.w*spike;
  o=vec4(energy.rgb*glow,0.);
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
  float sharp=smoothstep(.0,.07,d);
  echo=smoothstep(0.,.12,uStorm.z/uStorm.w)*smoothstep(-.031,.018,d)*(1.-smoothstep(.018,.254,d));
  if(age<0.||d>=.254){gl_Position=GONE;return;}
  offset=(QUAD[gl_VertexID%6]*2.-1.)*min(110.,.24*uView.x);
  gl_Position=project(vec3(at+offset,0.));
  glow=vec4(age,1.-smoothstep(.55,1.,sharp),g.z,g.w);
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
  c+=hue*glow.z*echo*(shine+.81*rays)*(1.-smoothstep(62.,106.,d));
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
uniform float quality;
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
  color=vec4(body.rgb+glow,body.a+shadow);
}`;
