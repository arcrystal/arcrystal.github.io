import { STUDIO, BASE } from './opening-flight.js';

export const STEPS=96;

const TRACE=STUDIO+/* glsl */ `
uniform sampler2D uPaths,uMarks;
uniform vec4 uStrip;
struct Strand {
  float i, id, seed, angle, rank, hit;
  vec4 pen,next,mark;
};
Strand readStrand(int index) {
  Strand k;
  int n=textureSize(uMarks,0).x;
  k.i=float(index);
  k.id=(k.i+.5)/float(n);
  k.seed=hash(vec2(k.i,75.8));
  k.angle=k.id*TAU;
  int order=int(texelFetch(uPaths,ivec2(index,1),0).x);
  k.rank=(float(order)+.5)/float(n);
  k.hit=.27+.024*k.id+.009*k.seed;
  k.pen=texelFetch(uPaths,ivec2(index,0),0);
  k.next=texelFetch(uPaths,ivec2(min(index+1,n-1),0),0);
  k.mark=texelFetch(uMarks,ivec2(order,0),0);
  return k;
}
// A ripple peels each segment of ink from the page, from left to right.
float settle(Strand k) {
  return smoothstep(.773,.84,P-.029*k.rank);
}
float landing(Strand k) {
  return smoothstep(.885,.949,P-.029*k.rank);
}
float printAt(Strand k) {
  return smoothstep(.561,.624,P-.096*k.id);
}
vec2 along(float a) { return vec2(cos(a),sin(a)); }
vec2 signAt(Strand k,float t) {
  vec2 a=k.pen.xy,b=k.next.xy;
  float s=length(b-a);
  if (k.pen.w+k.next.w==0.) return a;
  // Cubic Hermite interpolation, with tangent lengths equal to the chord.
  vec2 p=mix(a,b,t*t*(3.-2.*t));
  p+=s*t*(1.-t)*((1.-t)*along(k.pen.z)-t*along(k.next.z));
  return p;
}
// The stroke's centreline expands into a wake of long filaments under
// the forming title. The far end of each filament reaches its date first.
vec3 inscription(Strand k,float t) {
  float free=settle(k);
  float scale=uFrame.z*(1.-.082*ramp(.708,.824));
  vec2 q=signAt(k,t)*scale;
  if(free==0.) return vec3(q,0.);
  float x=k.rank;
  float focus=ramp(.819,.88);
  float a=TAU*k.id;
  float u=t-.5;
  float reach=mix(.61,.21,focus)*(.77+.5*k.seed);
  float f=(x-.5)+u*reach;
  float wave=f*5.74-48.*(P-.844);
  float roll=wave+12.*x+.34*k.seed+1.3*a;
  float depth=.18*cos(wave)+.13*sin(roll);
  float flare=bell((P-.829)*32.);
  vec2 span=uView/side();
  float width=mix(min(1.28*span.x,2.36),min(.718*span.x,1.12),focus);
  float amp=.028+.218*flare;
  vec2 spine=vec2(width*f, .177+amp*sin(wave)-mix(.19,.073,focus)*f);
  spine.y+=amp*(.39*sin(roll)+.23*sin(1.8*wave+a));
  spine.y*=mix(min(1.45,span.y),mix(1.,.76,smoothstep(1.,2.,span.y)),focus);
  spine/=1.-depth*flare;
  float fold=sin(PI*free);
  vec2 drift=vec2(-.095*sin(wave),.142*cos(wave+1.2))+.048*along(roll);
  q=mix(q,spine,free)+fold*drift;
  float land=landing(k);
  if(land>0.) {
    vec2 target=(uStrip.xy+uStrip.zw*(k.mark.xy+k.mark.zw*vec2(.5,t))-.5*uView)/side();
    float flight=clamp(land+.29*u*sin(PI*land),0.,1.);
    q=mix(q,target,flight);
    q.y+=.096*sin(PI*land)*(.88+.22*sin(5.*a));
  }
  return vec3(q,depth*free*(1.-land));
}
// The six sheets release individual warp threads as the light
// travels along them. Start each curve on the same piece of cloth.
vec3 filament(Strand k,float t) {
  float band=floor(k.id*6.);
  float s=fract(k.id*6.)-.5;
  float x=mix(-2.06,2.06,t);
  vec3 p=camera(cloth(x,band,s));
  float z=max(.14,p.z);
  return vec3(uLens.x*p.xy/z,clamp(1.-z/uLens.y,-.55,.4));
}
vec3 weave(Strand k,float t) {
  float phase=ramp(.343,.604);
  float twist=ramp(.529,.611);
  float f=t-.5;
  float a=k.angle+f*(1.74-.63*twist)+.3*phase;
  float b=3.*a+.85*phase;
  float r=.237+.132*cos(b);
  float s=2.*a-.73+phase;
  float roll=b+1.8*a-26.*P;
  vec2 ripple=vec2(.141*f,.039*sin(6.28*t+P*23.+a*5.));
  vec2 section=rot(roll)*ripple;
  float radius=r+section.x;
  vec3 pt=vec3(radius*along(s),.17*sin(b)+section.y);
  pt.yz=rot(.14+.42*sin(5.9*phase))*pt.yz;
  pt.xy=rot(-.47-1.47*phase-.46*twist)*pt.xy;
  // Open the knot at its seam and draw the two ends apart into
  // the baseline of the pen. Delay the last fold at the far end.
  float pass=a-.3*phase;
  float y=2.26*pass-38.*P;
  vec3 next=vec3(.146*(pass-PI),.187*sin(y),.146*cos(y));
  next.xy+=rot(1.5*a+P*14.)*vec2(f*.211,.065*cos(7.*t+2.*a));
  next.xy=rot(-.23+.18*ramp(.594,.668))*next.xy;
  pt=mix(pt,next,twist);
  pt.xy*=mix(1.,uFrame.z,twist);
  pt.xy*=1./(1.-.69*pt.z);
  float fly=bell((P-.405)*21.);
  pt.xy*=.98+2.85*fly+.102*bell((P-.553)*32.);
  pt.y+=.028*bell((P-.5)*21.);
  return pt;
}
vec3 trajectory(Strand k,float t) {
  float unspool=smoothstep(.34,.477,P-.018*t+.021*k.id);
  float pen=printAt(k);
  if(pen==1.) return inscription(k,t);
  vec3 point=unspool<1.?filament(k,t):vec3(0.);
  if(unspool>0.) point=mix(point,weave(k,t),unspool);
  if(pen>0.) {
    // Twist out of the last fold in writing order.
    vec3 onPaper=inscription(k,t);
    point=mix(point,onPaper,pen);
    point.y+=sin(pen*PI)*(.059*sin(k.angle*2.+t*1.18+P*31.));
    point.x+=sin(pen*PI)*.04*cos(t*4.+P*21.+k.angle);
  }
  return point;
}
vec3 dye(float x) {
  vec3 red=vec3(1.,.058,.016);
  vec3 warm=vec3(1.,.51,.063);
  vec3 violet=vec3(.61,.068,1.);
  vec3 blue=vec3(.014,.346,1.);
  return mix(mix(warm,red,smoothstep(.04,.35,x)),mix(violet,blue,smoothstep(.53,.89,x)),smoothstep(.3,.62,x));
}
`;

export const TRACE_VS=TRACE+/* glsl */ `
out vec4 vEdge;
out vec4 vHue;
out vec4 vTone;
uniform float uHalo;
void main(){
  Strand k=readStrand(gl_InstanceID);
  const float dt=1./float(${STEPS});
  float t=float(gl_VertexID/2)*dt;
  float sideSign=2.*float(gl_VertexID%2)-1.;
  float pen=printAt(k);
  float travel=settle(k);
  float x=mix(k.pen.x,k.next.x,t);
  vec3 at=trajectory(k,t);
  // After the trace has stopped moving use its exact spline tangents
  // at the joins. Tiny finite differences on a tight loop lose precision.
  float stepSize=mix(dt,.036,pen);
  vec2 d=trajectory(k,min(1.,t+stepSize)).xy-trajectory(k,max(0.,t-stepSize)).xy;
  if (pen==1. && travel==0. && (t==0. || t==1.)) d=along(t==0.?k.pen.z:k.next.z);
  vec2 normal=vec2(-d.y,d.x)/max(.000001,length(d));
  float aa=uView.x/uPixels.x/side();
  float weight=mix(k.pen.w,k.next.w,t);
  float width=.00054+.00036*k.seed+.00058*max(.0,at.z);
  float pulsing=sin(PI*t);
  float taper=mix(.31+.69*pulsing,1.,pen);
  width*=taper*(1.+.72*bell((P-.42)*23.)+.53*bell((P-.624)*24.));
  // Only broaden into ink after the strand is lying on the spline.
  // Advance through each segment in arc order as the nib passes.
  float nib=P-.624-.096*(k.i+t)/float(textureSize(uPaths,0).x);
  float ink=smoothstep(.0003,.006,nib);
  width=mix(width,.009*uFrame.z*weight,ink);
  float land=landing(k);
  float pull=smoothstep(.758,.786,P-.029*k.rank);
  float air=sin(PI*travel);
  float ends=mix(1.,.23+.77*pulsing,pull*(1.-land));
  width=mix(width,(.00047+.00081*k.seed+.00028*air)*ends,pull);
  width=mix(width,.5*k.mark.z*uStrip.z/side(),smoothstep(.69,1.,land));
  float extent=width+.661*aa;
  if(uHalo>.5) extent=width*2.3+max(.0048,2.7*aa);
  float dry=smoothstep(.38,.66,exposure(at.xy*side()/uView+.5));
  float trail=smoothstep(.29,.37,P-.055*(t-.5)-.018*k.id);
  vec2 centre=at.xy+uHalo*dry*vec2(.003,.006)*(1.-land);
  gl_Position=vec4(clip(centre+sideSign*extent*normal),0.,1.);
  float front=bell(13.*(t-.92));
  float silk=ramp(.301,.416);
  float hue=.5+.5*cos(2.*k.angle+t*2.2-24.*P);
  vec3 hot=mix(pigment(floor(k.id*6.)),vec3(1.),.18*k.seed);
  vec3 light=mix(hot,dye(hue),silk);
  float pulse=bell(12.*(fract(.37*t+k.id*2.-P*4.)-.5));
  light+=vec3(.47,.32,.26)*pulse;
  float lit=trail*(.41+.86*k.seed+1.24*front+.61*pulse);
  float bright=clamp(.71+at.z*2.1,.25,1.45);
  lit*=mix(1.,bright,silk)*(.56+.44*ramp(.364,.452));
  float gloss=smoothstep(.986,1.,pen);
  float keylight=bell((x-(P-.725)*14.)*5.);
  vec3 enamel=dye(.5+.5*cos(5.47*x+P*18.+at.y*2.14));
  enamel+=vec3(.79,.45,.09)*keylight;
  light=mix(light,enamel,gloss);
  // Preserve the pen's light on separation. As the strands gather,
  // a gold glint runs from the underline to the leading tip of each date.
  float gild=ramp(.829,.903);
  float fire=bell(10.*(t-ramp(.846,.933)));
  vec3 spark=mix(dye(.5+.5*cos(4.9*k.rank+2.*t+P*17.)),
                 mix(vec3(1.,.24,.04),vec3(1.,.76,.32),k.seed),gild);
  spark+=vec3(.8,.63,.42)*(.66*fire+.41*bell(10.*(travel-.16)));
  light=mix(light,spark,pull);
  float power=(.29+.75*k.seed+at.z)*ends;
  power=mix(power,1.,smoothstep(.58,.92,land));
  vHue=vec4(light,mix(mix(lit*taper,1.,gloss),power,pull));
  vTone=vec4(gloss*(1.-pull),dry,land,mix(.55,1.,step(.82,k.mark.w)));
  vEdge=vec4(sideSign*extent,width,aa,t);
}
`;

export const TRACE_FS=BASE+/* glsl */ `
in vec4 vEdge,vHue,vTone;
uniform float uHalo;
out vec4 color;
void main(){
  float offset=vEdge.x,w=vEdge.y,aa=vEdge.z;
  float gloss=vTone.x, dry=vTone.y, travel=vTone.z;
  float lift=1.-smoothstep(.38,.91,travel);
  float u=offset/max(aa*.45,w);
  float alpha=vHue.a;
  if(uHalo>.5) {
    float halo=bell(offset/(w*1.29+.0027))*lift;
    vec3 shade=(1.-dry)*vHue.rgb*(.088+.19*gloss);
    color=vec4(halo*alpha*shade,.037*dry*halo);
    return;
  }
  vec2 e=clamp(.5+(w+vec2(-offset,offset))/aa,0.,1.);
  alpha*=max(0.,e.x+e.y-1.);
  float stroke=.53+.44*bell(u*2.2)+.45*bell((u-.76)*8.);
  vec3 c=vHue.rgb*(1.14-.36*gloss)+gloss*(vec3(.37,.29,.18)*stroke+.53*bell((u+.62)*7.));
  vec2 uv=gl_FragCoord.xy/uPixels;
  float brushed=.5+.5*cos(uv.x*10.-uv.y*5.-44.*P+1.4*u);
  float sheen=bell((brushed-.762)*5.);
  vec3 foil=mix(vec3(.061,.021,.034),vec3(.759,.214,.052),brushed);
  foil+=vec3(.49,.29,.085)*sheen;
  foil*=stroke;
  float bevel=bell((u+.58)*6.);
  foil+=vec3(.53,.326,.14)*bevel;
  float polish=bell((exposure(vec2(uv.x,1.-uv.y))-.593)*16.);
  float leaf=noise(gl_FragCoord.xy*vec2(.13,.67))-.5;
  foil*=1.+.18*leaf;
  foil+=vec3(1.,.81,.46)*polish*(.19+bevel+.19*leaf);
  foil+=vec3(.28,.108,.044)*sin(PI*travel);
  foil+=vec3(.64,.35,.11)*bell(10.*(travel-.57))*(.74+.19*leaf);
  c=mix(c,foil,dry);
  float align=smoothstep(.56,.99,travel);
  c=mix(c,vec3(.078,.078,.086),align);
  // The SVG covers this layer as it appears. Compensate the remaining
  // ink for that coverage so the dates keep their printed weight.
  float svg=ramp(.982,.999);
  alpha*=mix(1.,vTone.w,align)*(1.-svg)/max(.12,1.-svg*vTone.w);
  color=vec4(c*alpha,min(1.,mix(.26,1.,max(gloss,dry))*alpha));
}
`;

// Travelling head of each trace, its incandescence and a fine cloud
// of suspended motes. Each sample belongs to one filament, including the
// smaller afterimages which scatter off the last turn of the pen.
export const LIGHT_VS=TRACE+/* glsl */ `
out vec2 vQ;
flat out vec4 vPower;
flat out float vSize;
void main(){
  int n=textureSize(uMarks,0).x;
  int layer=gl_InstanceID/n;
  Strand k=readStrand(gl_InstanceID%n);
  vec2 rnd=hash2(vec2(float(gl_InstanceID)+28.1,4.775));
  vec2 rnd2=hash2(vec2(k.i,float(layer)+47.7));
  float head=float(layer==0);
  float age=P-k.hit;
  float reach=ramp(k.hit,k.hit+.016)*(1.-ramp(.755,.822));
  float t=mix(rnd.y,.5+.463*sin(P*32.+k.angle*4.),head);
  t=mix(clamp((age+.028)*6.7,0.,1.),t,ramp(.302,.417));
  float pen=printAt(k);
  // A highlight travels down the core of the knot to the first stroke,
  // then runs by arc length along the ink. Draw the trail with the same
  // samples as the tip to avoid a second path skidding across the word.
  float orbit=ramp(.438,.483)*(1.-ramp(.56,.617));
  float crest=fract(k.id+.5+5.8*(P-.612))-.5;
  float pulse=orbit*bell(crest*92.);
  float nib=P-.624-.096*k.id;
  float writing=bell(755.*nib);
  t=mix(t,.5,head*max(writing,orbit*bell(crest*26.)));
  vec3 at=trajectory(k,t);
  float dist=1.-head;
  float hit=bell((age-.033)*36.);
  float plume=ramp(.287,.42);
  float residue=bell((P-.69)*15.);
  float fall=dist*(.016+.036*plume+.09*residue);
  at.xy+=along(rnd.x*TAU+age*7.)*(.16+2.7*rnd2.y*rnd2.y)*fall;
  at.y-=age*.23*dist*rnd.y;
  float trace=bell((nib-.006)*72.)*smoothstep(-.0006,.002,nib);
  // The nib throws off a few hot flecks along the local tangent.
  if(layer>0 && layer<5 && trace>.001) {
    float seconds=max(0.,nib)*10.;
    vec2 off=rot(k.pen.z)*vec2(-rnd.y,2.*rnd.x-1.)*seconds*.51;
    at.xy=mix(at.xy,signAt(k,t)*uFrame.z+off,smoothstep(.001,.24,trace));
  }
  float spark=pow(.5+.5*cos(117.*P+TAU*rnd.x),6.);
  float lens=pow(rnd2.y,19.);
  float lead=bell((P-.705-k.pen.x*.077)*84.);
  float hot=.19+.88*spark+.42*hit;
  float size=mix(.0022+.0028*rnd2.x+.009*lens,.011+.028*spark+.029*hit,head);
  size*=1.-.54*pen;
  size+=head*lead*.098;
  float intensity=(.31+head*.38)*hot+.4*head*hit+.75*lead;
  intensity*=(1.-pen*.76)*(.43+.57*ramp(.322,.416));
  size+=head*(.083*pulse+.096*writing);
  intensity+=head*(pulse*.86+writing*.96);
  if(layer>0 && layer<5) intensity+=trace*(.22+.87*spark);
  intensity*=1.-smoothstep(.739,.785,P-.026*k.pen.x);
  float hue=.5+.5*cos(2.*k.angle+t*2.2-24.*P);
  vec3 tint=mix(pigment(floor(k.id*6.)),dye(hue),plume);
  tint=mix(tint,vec3(1.,.66,.24),max(lead,max(pulse,trace)));
  if (P>.758) {
    float arc=settle(k);
    float land=landing(k);
    float lift=sin(PI*arc);
    float spin=TAU*rnd.x+31.*P;
    float cloud=lift+.38*arc*(1.-land);
    float frontier=bell((arc-.21)*8.)+.54*bell((land-.72)*9.);
    float fly=dist*(.015+.22*rnd2.y*rnd2.y);
    vec3 pt=trajectory(k,mix(rnd.x,ramp(.814,.942),head));
    at.xy=mix(at.xy,pt.xy+along(spin)*fly*cloud,ramp(.758,.777));
    float hotter=frontier*head;
    float gain=ramp(.758,.778)*(1.-ramp(.957,.979));
    float shine=(.08+.56*spark+.28*frontier)*dist*cloud;
    intensity=mix(intensity*reach,shine+.23*hotter+.17*head*spark*arc*(1.-land),gain);
    reach=1.;
    size=mix(size,.0016+.0027*rnd2.x+.011*lens+.038*hotter+.024*head*spark,gain);
    tint=mix(tint,vec3(1.,.64,.19),gain*(.42+.58*ramp(.81,.894)));
  }
  vec2 uv=vec2(float(gl_VertexID%2),float(gl_VertexID/2))*2.-1.;
  float px=side()*uPixels.x/uView.x;
  vQ=uv;
  vSize=size*px;
  vPower=vec4(mix(tint,vec3(1.),.1+.26*spark)*intensity*reach,head);
  gl_Position=vec4(clip(at.xy+max(size,1.9/px)*uv),0.,1.);
}
`;
export const LIGHT_FS=BASE+/* glsl */ `
in vec2 vQ;
flat in vec4 vPower;
flat in float vSize;
out vec4 color;
void main() {
  float r=length(vQ);
  float focus=clamp(vSize,.0,1.);
  float bulb=exp(-6.5*r)+1.2*bell((4.6+6.2*vPower.a)*r);
  float star=bell(vQ.y*51.)*bell(2.3*vQ.x)+.57*bell(vQ.x*56.)*bell(4.*vQ.y);
  color=vec4(vPower.rgb*focus*(bulb+.71*star*vPower.a),0.);
}
`;
