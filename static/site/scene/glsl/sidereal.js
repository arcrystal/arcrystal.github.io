import {SKY_TURN} from '../sidereal-motion.js';
export const BASE=/* glsl */`#version 300 es
precision highp float;
precision highp int;
uniform vec2 uPixels;
uniform float clock;
uniform float uNight;
uniform vec4 uSky,uLens;
#define t clock
const float pi=3.14159265, tau=6.28318531, arc=.523598776;
const vec3 iceBlue=vec3(.401,.643,1.), pearl=vec3(.843,.925,1.), mint=vec3(.185,.90,1.);
float aspect(){return uPixels.x/uPixels.y;}
float span(){return min(1.,aspect());}
float sq(float x){return x*x;}
float sat(float x){return clamp(x,0.,1.);}
float ease(float a,float b){return smoothstep(a,b,t);}
float pulse(float a,float w){return exp(-sq((t-a)/w));}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
vec2 dir(float a){return vec2(cos(a),sin(a));}
float hash(vec2 p){
 vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973));
 a+=dot(a,a.yzx+33.33);
 return fract((a.x+a.y)*a.z);
}
float rand(float v){return hash(vec2(v,17.23));}
vec2 screen(){return vec2(aspect(),1.);}
vec4 project(vec3 p,float w){return vec4(2.*p.xy/screen(),-p.z*w,w);}
float noise(vec2 x){
 vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}

float at(float a,float b){return smoothstep(a,b,clock);}
float bell(float a,float width){return exp(-sq((clock-a)/width));}
// The horizon holds while the stars turn. The shutter inherits
// the angular velocity of the sky, using the same reference throughout.
float roll(){return uSky.x;}
float orbit(){return uSky.y;}
// Use the same exposure curve in the sky, the glass and frame 01.
// Hold the black point and roll bright star cores gently into white.
vec3 nightPrint(vec3 raw){
 vec3 radiant=raw*(1.83-.83*raw);
 return radiant+vec3(.003,.007,.019)*(1.-radiant);
}
float skyAngle(){return ${SKY_TURN}+orbit();}
// Centres of light from starField on atacama.jpg, top left origin.
// A blue-white star low on the left, its companion, and the double below it.
const vec2 guide[4]=vec2[4](
 vec2(.290553,.662379),vec2(.304926,.675029),
 vec2(.269698,.698464),vec2(.271699,.691262));
const vec2 groupUV=.5*vec2(guide[1].x+guide[2].x,guide[0].y+guide[2].y);
// Small optical halos in the source plane. The same centres stay
// registered to the negative as it tilts, curls and recedes.
float halation(vec2 uv){
 vec2 size=vec2(1024.,768.);
 if(any(greaterThan(abs(uv-groupUV)*size,vec2(42.))))return 0.;
 const vec4 flux=vec4(1.,.29,.34,.27);
 vec4 d;
 for(int i=0;i<4;i++){
   vec2 offset=(uv-guide[i])*size;
   d[i]=dot(offset,offset);
 }
 return dot(flux,1.18*exp(-.247*d)+.37*exp(-.022*d))+.138*exp(-.0016*d.x);
}
// Bring the same patch of sky into the pupil, then release it as the
// blades close. The direct and inverse projections move together.
float tracking(){return at(.232,.344)*(1.-at(.365,.435));}
vec2 skyCenter(){return vec2(-.04*span(),.16)*(1.-at(.195,.315));}
vec2 skySize(){
 float width=max(clamp(aspect()*1.9,.95,1.36),min(aspect(),2.05)*1.034);
 // On a phone keep the narrow crop clear of the pole above the pupil.
 width=mix(width,max(width,1.26),at(.239,.314)*(1.-at(.335,.393)));
 width=mix(width,max(.75,.99*span()),at(.323,.362)*tracking());
 return vec2(width,-.75*width)*(1.067-.067*at(.183,.338));
}
// In tall viewports ease the outer rays towards the poles. The brighter
// stars and dust along the equator stay at their original coordinates.
vec2 skyUV(vec2 q){
 vec2 p=rot(-skyAngle())*(q-skyCenter())/skySize()+(groupUV-.5)*tracking();
 vec2 rim=max(abs(p)-.29,0.);
 return .5+p+sign(p)*(.21*tanh(rim/.21)-rim);
}
vec2 starPosition(vec2 uv){
 vec2 p=uv-.5,rim=max(abs(p)-.29,0.);
 p+=sign(p)*(.21*atanh(min(rim/.21,vec2(.999)))-rim);
 return rot(skyAngle())*((p-(groupUV-.5)*tracking())*skySize());
}
float trimSky(vec2 uv){
 vec2 d=min(uv,1.-uv);
 float edge=min(d.x,d.y);
 // The upper pole passes through the lens as it centres. Suppress
 // the elongated last few rows before magnification reveals them.
 return smoothstep(.0,.062,edge)*mix(1.,smoothstep(.009,.072,edge),tracking());
}
`;

// The measured field lives in the homepage's existing terrain texture.
// Kilometres east, north and up. The plate and the field share a projection.
const CAMERA=BASE+/* glsl */`
uniform sampler2D uHeight;
float mapSpan(){return min(62./1.07,71.78*min(1.,1./aspect()));}
float heightAt(vec2 xz){return textureLod(uHeight,xz/74.,0.).r;}
// A single approach. Move the eye on a descending arc until the
// ridgeline is just below it, then pivot around that eye to clear Earth.
float rise(){return 2.17*at(.011,.145);}
float pitchDown(){return .5*pi-1.666*at(.013,.193);}
float tilt(){return pitchDown()-1.02*at(.207,.324);}
float focus(){return .943-.184*at(.042,.204);}
vec4 camera(vec2 xz,float h){
 float a=pitchDown(),aim=tilt();
 float orbitHeight=.49*rise()+3.285*at(.027,.178)+.576*at(.132,.202);
 float approach=at(.0,.199);
 vec2 target=mix(vec2(37.),vec2(30.85,31.218),approach);
 float distance=exp(mix(log(mapSpan()*.943),log(9.43),approach));
 vec2 rel=rot(.179*at(.0,.199))*(xz-target);
 float forward=rel.y+distance*cos(a);
 float up=h*rise()-orbitHeight-distance*sin(a);
 float depth=forward*cos(aim)-up*sin(aim);
 vec2 p=vec2(rel.x,forward*sin(aim)+up*cos(aim))*focus();
 return vec4(2.*(rot(roll())*p)/screen(),.996*depth-.048,depth);
}
`;
export const NX=462, NZ=352;
export const EARTH_VS=CAMERA+/* glsl */`
out vec3 vLand;
out vec2 vPane;
void main(){
 vec2 xy=vec2(float(gl_VertexID/2)/${NX}.,float(gl_InstanceID+gl_VertexID%2)/${NZ}.);
 // Grade vertex density toward the little ring of mountains in the centre.
 vec2 delta=xy-.444;
 vec2 p=xy*74.;
 vec2 near=vec2(29.,30.)+delta*(30.+164.*delta*delta);
 p=mix(p,near,at(.006,.149));
 vPane=(p-37.)/mapSpan()/screen()+.5;
 float h=heightAt(p);
 gl_Position=camera(p,h);
 vLand=vec3(p,h);
}`;
export const EARTH_FS=CAMERA+/* glsl */`
uniform sampler2D uWindow;
uniform vec2 uSummit;
in vec3 vLand;
in vec2 vPane;
out vec4 o;
float ridge(float x){
 float w=max(fwidth(x),.006);
 float d=abs(fract(x+.5)-.5);
 return exp(-sq(d/(.73*w)))*(1.-smoothstep(.14,.62,w));
}
void main(){
 vec2 land=vLand.xy;
 float depth=1./gl_FragCoord.w;
 vec3 ground=textureLod(uHeight,land/74.,0.).rgb;
 float h=ground.r;
 vec2 e=vec2(max(.054,length(fwidth(land))*.53),0.);
 vec2 g=vec2(heightAt(land+e)-heightAt(land-e),heightAt(land+e.yx)-heightAt(land-e.yx))/(2.*e.x);
 float grain=noise(land*32.);
 float n=noise(land*2.7)+.53*noise(land*8.)+.24*grain;
 vec3 N=normalize(vec3(-g*2.52+.19*(n-.88),1.));
 // The selected pane loses its ruby light first. Cool colour runs
 // out along the high ground ahead of the valleys, then into the sky.
 vec2 offset=land-uSummit;
 float distanceToPane=length(offset*vec2(.82,.85));
 float wave=clock*447.-distanceToPane+(h-1.16)*7.;
 float wake=smoothstep(-4.,6.,wave)*at(.004,.039);
 float rim=exp(-abs(wave)*.27)*at(.0,.044);
 vec3 glass=texture(uWindow,vPane).rgb;
 float pane=exp(-distanceToPane*1.12);
 glass*=1.-vec3(.92,.52,.22)*pane*at(.0,.023);
 // A travelling return from the lead around the chosen pane. The
 // map and the first ridges project from exactly the same coordinates.
 float lead=length(fwidth(glass))*exp(-abs(wave)*.69)*at(.0,.012);
 vec3 reflected=mix(vec3(.78,.99,.83),vec3(.98,.61,.16),uNight);
 glass+=reflected*lead;
 float night=at(.052,.167);
 float shadow=dot(N,normalize(vec3(-.44,.98,.125)));
 float slope=max(0.,shadow);
 float up=smoothstep(.6,1.55,h);
 float lines=ridge(h*12.)*.47+ridge(h*4.)*.54;
 float north=smoothstep(-.35,.70,shadow+.12*(n-.93));
 vec3 ink=mix(vec3(.064,.146,.175),vec3(.24,.438,.352),north);
 ink=mix(ink,mix(vec3(.012,.037,.074),vec3(.045,.161,.22),north),uNight);
 ink+=pow(slope,2.7)*mix(vec3(.59,.633,.49),vec3(.19,.425,.505),uNight)*(.39+.53*up);
 vec3 relief=ink+.027*n+.073*up;
 relief+=lines*mix(vec3(.153,.45,.587),pearl,.53*up+.28*slope)*(.19+.35*up);
 vec3 basalt=mix(vec3(.012,.024,.048),vec3(.13,.209,.294),north)*(.5+.5*up);
 float ice=smoothstep(1.11,1.52,h+.102*(n-.8));
 basalt+=vec3(.583,.692,.791)*ice*(.23+.75*slope)*(.68+.57*grain);
 basalt+=vec3(.046,.116,.141)*pow(slope,2.1);
 basalt+=(n-.88)*.035;
 // The water carries a last patch of sky. Use the flight's actual
 // standing levels and stream channels, including on the shaded side.
 float water=max(smoothstep(.0009,.003,ground.g-h),smoothstep(.78,.99,ground.b)*.72);
 vec3 lake=mix(vec3(.63,.852,.831),vec3(.089,.397,.536),uNight);
 relief=mix(relief,lake,water);
 basalt*=mix(vec3(1.18,1.33,1.21),vec3(.66,.76,.93),uNight);
 basalt=mix(basalt,lake*(.67+.21*grain),water*(1.-at(.091,.18)));
 float valley=exp(-1.57*max(0.,h-.386));
 float fog=1.-exp(-max(0.,depth-4.)*.05);
 float vapor=noise(land*.56+vec2(clock*7.,0.))+.42*noise(land*1.12)+.24*noise(land*3.);
 float mist=smoothstep(.32,.98,.94-h+.51*(vapor-.57));
 vec3 haze=mix(vec3(.207,.313,.48),vec3(.105,.145,.32),at(.126,.267));
 haze+=mix(vec3(.113,.161,.072),-vec3(.052,.107,.119),uNight)*(1.-at(.171,.258));
 basalt=mix(basalt,haze,sat(fog*(.76+.24*valley)+.39*mist));
 basalt+=vec3(.162,.237,.327)*mist*.37;
 vec3 col=mix(mix(glass,relief,wake),basalt,night);
 col+=rim*(.077+lines*.49)*mix(reflected,mint,uNight)*(1.-night);
 col+=wake*(1.-night)*vec3(.026,.109,.183)*north*up;
 col*=.78+.22*exp(-length((gl_FragCoord.xy-.5*uPixels)/uPixels.y)*2.)+.06*night;
 col=mix(glass,col,at(0.,.034));
 float alpha=(1.-smoothstep(30.,45.,depth)*at(.072,.143))*(1.-at(.286,.325));
 o=vec4(col*alpha,alpha);
}`;

// Look up the actual Atacama negative. During blue hour only the
// brightest stars resolve. The faint dust and airglow follow them.
export const SKY=CAMERA+/* glsl */`
uniform sampler2D uGalaxy;
out vec4 o;
vec3 starlight(vec2 q){
 vec2 uv=skyUV(q);
 vec3 raw=texture(uGalaxy,uv,-.37).rgb;
 vec3 plate=nightPrint(raw);
 float value=dot(raw,vec3(.26,.6,.14));
 vec3 points=pearl*smoothstep(.19,.8,value);
 vec3 field=mix(points,plate,at(.121,.257));
 if(clock>.219&&clock<.365)
   field+=pearl*halation(uv)*(.86*at(.219,.311)+.15*at(.31,.35));
 return vec3(.004,.009,.027)+trimSky(uv)*field*at(.075,.171);
}
void main(){
 vec2 q=(gl_FragCoord.xy-uPixels*.5)/uPixels.y;
 vec3 col=starlight(q);
 vec2 earth=rot(-roll())*q;
 float altitude=earth.y-tan(clamp(tilt(),-1.14,.89))*focus();
 float h=altitude+.074;
 vec2 v=vec2(earth.x-.38*clock,h);
 float bands=.53*noise(v*vec2(4.,18.))+.27*noise(v*vec2(8.,38.))+.14*noise(v*vec2(17.,65.))+.06*noise(v*vec2(41.,131.));
 float air=1.-at(.215,.31);
 float layer=exp(-max(0.,h-.013)*6.5);
 vec3 glow=mix(vec3(.174,.277,.437),vec3(.08,.16,.34),at(.114,.261));
 // The last warm band stays low enough for each peak to cut into it.
 vec3 rim=mix(vec3(.561,.603,.309),vec3(.399,.181,.084),uNight);
 glow+=mix(vec3(.17,.227,.129),vec3(-.108,-.086,-.164),uNight)*(1.-at(.134,.246));
 glow+=mix(rim,vec3(.064,.111,.17),at(.147,.246))*exp(-abs(h-.028)*mix(11.,29.,uNight));
 glow+=vec3(.166,.119,.249)*bands;
 glow=mix(glow,vec3(.133,.223,.325)+.059*bands,1.-smoothstep(-.13,.012,h));
 col=mix(col,glow,layer*air);
 col+=vec3(.068,.136,.168)*air*exp(-sq((h-.15)/.23))*bands;
 col+=vec3(.104,.093,.147)*air*smoothstep(.48,.79,bands)*exp(-8.*abs(h-.127));
 // A reflection held by the outer glass, well clear of the four stars.
 vec2 edge=(q-skyCenter())/vec2(max(.61,aspect()*.64),.7);
 float radius=length(edge);
 float arcGlow=smoothstep(.42,.91,radius)*exp(-sq((radius-.83)/mix(.41,.092,uNight)));
 col+=mix(vec3(.132,.281,.392),vec3(.036,.098,.163),uNight)*arcGlow
      *smoothstep(-.96,.6,edge.y-edge.x)*at(.151,.244)*(1.-at(.282,.358));
 o=vec4(col*(1.-.21*smoothstep(.45,1.26,length(q))),1.);
}`;

// Anchor each trail to a measured peak in the same photograph. This
// is the forward transform of skyUV, including the upward tilt.
export const STAR_STEPS=24;
export const STAR_VS=BASE+/* glsl */`
layout(location=0) in vec3 aStar;
out vec4 vTrail;
out vec3 vLight;
void main(){
 float f=float(gl_VertexID/2)/${STAR_STEPS}.;
 float v=2.*float(gl_VertexID%2)-1.;
 float light=aStar.z;
 // This bright point in the Atacama plate is visible above the ridge
 // in both crops. Its arc anticipates the pupil before the field turns.
 float lead=1.-smoothstep(.001,.004,length(aStar.xy-guide[0]));
 float first=at(.197,.263)*(1.-at(.282,.341));
 float exposed=max(first*lead,uSky.z);
 float age=at(.123,.26)*(1.-at(.342,.36))*trimSky(aStar.xy);
 // Resolve the four stars into points while the outer arcs still turn.
 age*=1.-at(.308,.344)*(1.-smoothstep(.022,.071,length(aStar.xy-groupUV)));
 float width=max(.00063+.00162*light,1.12/uPixels.y);
 vec2 anchor=starPosition(aStar.xy);
 float r=max(.001,length(anchor));
 float base=width*(2.08+.59*light);
 float sweep=exposed*(.192+.88*light);
 float tail=min(1.14,sweep+base/r);
 vec2 p=rot((1.-f)*tail-.5*base/r)*anchor*(1.+v*width/r);
 vec3 color=mix(vec3(.23,.572,1.),pearl,light);
 vec3 warmth=vec3(1.,.774,.591);
 color=mix(color,warmth,.64*smoothstep(.71,.95,hash(aStar.xy*45.))*exposed);
 vLight=color*age*(.137+.654*light)*(.45+2.46*exposed)*(1.+.68*first*lead);
 vTrail=vec4(v,f,exposed,light);
 gl_Position=project(vec3(p+skyCenter(),0.),1.);
}`;
export const STAR_FS=BASE+/* glsl */`
in vec4 vTrail;
in vec3 vLight;
out vec4 o;
void main(){
 float v=vTrail.x,f=vTrail.y,k=vTrail.z;
 float trail=(.23+.77*sqrt(f))*smoothstep(.0,.205,f);
 float point=1.-smoothstep(.02,.52,abs(f-.5));
 float a=mix(point,trail,smoothstep(0.,.044,k));
 float light=.64*exp(-7.*v*v)+.36*exp(-39.*v*v);
 float hot=exp(-sq((1.-f)*66.));
 o=vec4(vLight*(light*a*(1.5-.67*k)+k*.82*hot*(1.-v*v)),0.);
}`;
// Diffusion is extracted from the image pyramid, after the metal, glass
// and highlights are combined. Leave white paper alone on landing.
export const GLOW=BASE+/* glsl */`
uniform sampler2D uScene;
uniform vec4 uShutter;
out vec4 o;
void main(){
 vec2 uv=gl_FragCoord.xy/uPixels;
 vec2 p=uv-.5;
 float heat=at(.004,.094)*(1.-ease(.784,.947));
 float impact=.024*bell(.373,.051);
 vec4 c=textureLod(uScene,uv,0.);
 // Integrate the motion of the frame about the moving optical axis.
 vec2 offset=p*screen()-uLens.zw;
 vec2 move=(offset*uShutter.x+vec2(-offset.y,offset.x)*uShutter.y+uShutter.zw)/screen();
 // The light-sensitive sheet sits in focus as the camera travels behind it.
 move*=1.-at(.368,.404)*(1.-at(.529,.576));
 if(uShutter.x>.00012){
   c=.28*c+.23*(textureLod(uScene,uv+.197*move,0.)+textureLod(uScene,uv-.197*move,0.))
      +.13*(textureLod(uScene,uv+.421*move,0.)+textureLod(uScene,uv-.421*move,0.));
 }
 vec2 v=p*impact*.0068;
 c.r=mix(c.r,textureLod(uScene,uv+v,0.).r,.56*impact);
 c.b=mix(c.b,textureLod(uScene,uv-v,0.).b,.63*impact);
 float l=max(0.,log2(uPixels.y/820.));
 vec3 bloom=textureLod(uScene,uv,l+2.2).rgb*.49+textureLod(uScene,uv,l+4.3).rgb*.31+textureLod(uScene,uv,l+5.87).rgb*.20;
 vec3 soft=max(vec3(0.),bloom-.19);
 c.rgb+=heat*(.108*bloom+.277*soft)*(.99-.86*c.rgb);
 c.rgb+=heat*(hash(gl_FragCoord.xy)-.5)*.013;
 o=c;
}`;
