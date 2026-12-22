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
// Only the camera moves. The dust slips through several planes of
// focus before the stars come to rest on the emulsion.
float gust(){return uSky.x;}
float focusPull(){return uSky.z;}
// Use the same exposure curve in the sky, the glass and frame 01.
// Hold the black point and roll bright star cores gently into white.
vec3 nightPrint(vec3 raw){
 vec3 radiant=raw*(1.83-.83*raw);
 return radiant+vec3(.003,.007,.019)*(1.-radiant);
}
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
float tracking(){return at(.207,.337)*(1.-at(.365,.435));}
vec2 skyCenter(){
 float dip=.188*(1.-at(.119,.205))+.219*(1.-at(.178,.283));
 return vec2((.073+.053*span())*(1.-at(.165,.265)),dip);
}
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
 vec2 p=(q-skyCenter())/skySize()+(groupUV-.5)*tracking();
 vec2 rim=max(abs(p)-.29,0.);
 return .5+p+sign(p)*(.21*tanh(rim/.21)-rim);
}
vec2 starPosition(vec2 uv){
 vec2 p=uv-.5,rim=max(abs(p)-.29,0.);
 p+=sign(p)*(.21*atanh(min(rim/.21,vec2(.999)))-rim);
 return (p-(groupUV-.5)*tracking())*skySize();
}
float trimSky(vec2 uv){
 vec2 d=min(uv,1.-uv);
 float edge=min(d.x,d.y);
 // The upper pole passes through the lens as it centres. Suppress
 // the elongated last few rows before magnification reveals them.
 return smoothstep(.0,.062,edge)*mix(1.,smoothstep(.009,.072,edge),tracking());
}
`;

// Use the Outdoors field both as relief in the leaded window and as
// the skyline that actually eclipses the sun. All distances are in km.
const CAMERA=BASE+/* glsl */`
uniform sampler2D uHeight;
uniform vec4 uEye,uViewRay,uSun;
float mapSpan(){return min(62./1.07,71.78*min(1.,1./aspect()));}
float heightAt(vec2 xz){return textureLod(uHeight,xz/74.,0.).r;}
vec4 camera(vec2 xz,float h){
 vec2 rel=rot(uViewRay.z)*(xz-uEye.xy);
 float up=h*uEye.w-uEye.z;
 float depth=dot(vec2(rel.y,-up),uViewRay.xy);
 vec2 p=vec2(rel.x,dot(vec2(up,rel.y),uViewRay.xy))*uViewRay.w;
 return vec4(2.*p/screen(),.996*depth-.048,depth);
}
// The same atmosphere on both sides of the terrain silhouette.
float twilight(){return at(.126,.214);}
vec3 sunset(){
 return mix(vec3(1.,.54,.217),vec3(1.,.32,.157),uNight);
}
vec3 airLight(float dx){
 vec3 west=mix(vec3(.997,.754,.526),vec3(.762,.367,.369),uNight);
 vec3 east=mix(vec3(.559,.642,.752),vec3(.278,.282,.498),uNight);
 vec3 far=mix(east,west,exp(-1.96*abs(dx)));
 return mix(far,mix(vec3(.285,.385,.585),vec3(.124,.176,.368),uNight),twilight());
}
`;
export const NX=462, NZ=352;
export const EARTH_VS=CAMERA+/* glsl */`
out vec3 vLand;
out vec2 vPane;
out float vSun;
void main(){
 vec2 xy=vec2(float(gl_VertexID/2)/${NX}.,float(gl_InstanceID+gl_VertexID%2)/${NZ}.);
 // Keep the edges at the edge of the map. Densify the mesh where
 // Lincoln's shoulder passes the eye, west of the main divide.
 vec2 d=xy-vec2(.408,.455);
 vec2 close=vec2(23.4,30.1)+d*(14.+d*d*mix(vec2(256.,233.),vec2(204.,226.),step(vec2(0.),d)));
 vec2 p=mix(xy*74.,close,at(.007,.131));
 vPane=(p-37.)/mapSpan()/screen()+.5;
 float h=heightAt(p);
 gl_Position=camera(p,h);
 vLand=vec3(p,h);
 // Sample the angular skyline in the direction of the setting sun.
 // A broad penumbra remains as the valleys lose the light first.
 vec2 towards=vec2(sin(uSun.z),cos(uSun.z));
 float horizon=-1.,range=.135;
 for(int i=0;i<8;i++){
   float next=heightAt(p+towards*range);
   horizon=max(horizon,(next-h-.013)*uEye.w/range);
   range*=1.883;
 }
 float elevation=uSun.w+.264*(1.-at(.062,.146));
 vSun=smoothstep(-.083,.045,elevation-horizon);
}`;
export const EARTH_FS=CAMERA+/* glsl */`
uniform sampler2D uWindow,uTerrainDetail;
uniform vec2 uSummit;
in vec3 vLand;
in vec2 vPane;
in float vSun;
out vec4 o;
float ridge(float x){
 float w=max(fwidth(x),.006);
 float d=abs(fract(x+.5)-.5);
 return exp(-sq(d/(.73*w)))*(1.-smoothstep(.14,.62,w));
}
// Look through a layer of low cloud. Sample only the part between
// the rock and the eye, so the near outcrops stay sharp against it.
float inversion(vec2 land,float h,float depth){
 float band=2.125+.12*noise(land*.45);
 float below=band-h;
 float dx=max(.01,uEye.z-h);
 vec2 stepRay=(uEye.xy-land)/dx;
 vec2 wind=vec2(-clock*31.,clock*7.);
 float optical=0.;
 for(int i=0;i<4;i++){
   float gap=below+(float(i)-1.5)*.28;
   vec2 p=land+stepRay*clamp(gap,0.,dx);
   float f=textureLod(uTerrainDetail,(p+wind)*.028,1.).g;
   f+=.47*textureLod(uTerrainDetail,(p+1.24*wind)*.105,.6).g;
   float layer=gap-below-.37*f;
   optical+=smoothstep(-.12,.19,gap)*exp(-sq(layer/.324))*(.64+.5*f);
 }
 return 1.-exp(-optical*min(1.7,depth/dx)*.84);
}
void main(){
 vec2 land=vLand.xy;
 vec2 q=(gl_FragCoord.xy-.5*uPixels)/uPixels.y;
 float depth=1./gl_FragCoord.w;
 vec3 ground=textureLod(uHeight,land/74.,0.).rgb;
 float h=ground.r;
 float footprint=length(fwidth(land));
 vec2 e=vec2(max(.048,footprint*.53),0.);
 vec2 g=vec2(heightAt(land+e)-heightAt(land-e),heightAt(land+e.yx)-heightAt(land-e.yx))/(2.*e.x);
 // Fractures cut across the slope. Warp the fine strata by the local
 // height so the two sides of a col pick up different snow coverage.
 vec2 uv=land+.28*vec2(h,-h);
 vec2 rock=vec2(dot(uv,vec2(.74,.67)),dot(uv,vec2(-.67,.74)));
 float fault=texture(uTerrainDetail,rock*vec2(.575,1.46)).g;
 rock.y+=.031*fault;
 float shale=texture(uTerrainDetail,rock*vec2(1.86,5.42)).g;
 vec4 pine=texture(uTerrainDetail,land/.163);
 float talus=fault+.58*shale+.24*pine.g;
 vec3 N=normalize(vec3(-g*2.17+vec2(talus,-shale)*.26+pine.ba*.16,1.));
 float late=twilight();
 float side=dot(N,normalize(vec3(-.78,.32,.39)));
 float crown=smoothstep(1.008,1.57,h+.138*talus);
 float ice=smoothstep(.345,.856,crown+.78*(N.z-.724)+.42*talus+.048*pine.r);
 vec3 light=normalize(vec3(sin(uSun.z),cos(uSun.z),.095+.3*(1.-at(.05,.141))));
 float grazing=sat(dot(N,light));
 float key=vSun*(.23+.77*sqrt(grazing))*(1.-at(.151,.19));
 float sheen=.5+.5*side;
 float scatter=1.-exp(-max(0.,depth-2.)*mix(.009,.069,at(.082,.144)));
 float air=at(.063,.131);
 float fog=clock>.063?inversion(land,h*uEye.w,depth)*air:0.;
 // Retain the cool skylight in the shadows even at the warmest moment.
 vec3 forest=mix(vec3(.042,.131,.153),vec3(.207,.344,.332),sheen);
 vec3 stone=mix(vec3(.066,.119,.206),vec3(.30,.376,.46),sheen);
 vec3 snow=mix(vec3(.233,.356,.552),vec3(.721,.797,.86),sheen);
 vec3 landColor=mix(mix(forest,stone,crown),snow,ice);
 landColor+=vec3(.072,.086,.104)*(talus+.61*pine.r);
 landColor*=mix(vec3(1.09,1.07,1.03),vec3(.422,.536,.744),uNight);
 landColor=mix(landColor,landColor*vec3(.24,.352,.493)+vec3(.004,.017,.052),late);
 vec3 direct=mix(vec3(1.,.694,.318),vec3(1.,.323,.183),at(.086,.156));
 landColor+=direct*key*mix(.41,.82,crown)*mix(1.,.84,uNight);
 float water=max(smoothstep(.0009,.003,ground.g-h),smoothstep(.78,.99,ground.b)*.67);
 landColor=mix(landColor,mix(vec3(.277,.62,.663),vec3(.073,.224,.367),uNight)+key*sunset(),water*(1.-late));
 vec3 distant=airLight(q.x-uSun.x)*(.69+.31*air);
 vec3 vapor=mix(vec3(.558,.75,.824),vec3(.275,.39,.596),uNight);
 vapor=mix(vapor,distant,.62+.38*key);
 vapor+=vec3(.119,.082,.023)*key;
 vapor*=1.-.45*late;
 vec3 col=mix(landColor,vapor,.81*fog);
 col=mix(col,distant,scatter*(.22+.78*air));
 // The first light rakes the high points of the relief. Keep the
 // window's lead and ruby panes on the lifting surface until it passes.
 if(clock<.098){
   vec3 glass=texture(uWindow,vPane).rgb;
   float distanceToPane=length(land-uSummit);
   float path=clock*732.-distanceToPane+6.*(h-1.);
   float develop=smoothstep(-5.2,6.4,path)*at(.001,.025);
   float foil=exp(-abs(path)*.19)*at(.0,.017);
   float lines=.48*ridge(h*12.)+.64*ridge(h*4.);
   vec3 metal=mix(vec3(1.,.76,.357),vec3(1.,.545,.223),uNight);
   float edge=sat(length(fwidth(glass))*1.63);
   float ruby=exp(-distanceToPane*1.48)*at(0.,.016);
   glass+=metal*(ruby+.39*edge*foil);
   vec3 enamel=mix(glass,col,.46+.45*at(.022,.086));
   enamel+=metal*lines*(.51+.28*sheen);
   col=mix(glass,mix(enamel,col,at(.037,.095)),develop);
   col+=metal*foil*(.126+.49*lines+.286*edge);
 }
 // Only the high, fractured snow catches the last light. The gust
 // travels up the divide, so these glints precede grains in the air.
 if(clock>.154&&clock<.254){
   float nearCrest=exp(-sq((land.x-24.22)/.96)-sq((land.y-30.8)/1.94));
   float lighting=bell(.186+.012*(land.y-30.),.018);
   float fleck=smoothstep(-.16,.49,fault+.65*shale+.24*pine.r);
   vec3 gold=mix(vec3(1.,.665,.29),vec3(1.,.413,.214),uNight);
   float lit=lighting*nearCrest*at(.154,.175)*(1.-at(.22,.254));
   col+=lit*(.12+.88*ice)*(.41+.61*sheen)*(.25+1.18*fleck)*mix(gold,pearl,.56*fleck);
 }
 float dusk=at(.235,.273);
 float alpha=(1.-smoothstep(29.,43.,depth)*at(.063,.112))*(1.-dusk);
 o=vec4(col*alpha,alpha);
}`;
// A time exposure above the White Mountains. Cirrus is fixed in the
// world, except for the west wind. Its sunward edge catches light well
// after the last sun has left the surface.
export const SKY=CAMERA+/* glsl */`
uniform sampler2D uGalaxy;
out vec4 o;
uniform sampler2D uTerrainDetail;
// Advect three layers along the oblique dust lane in the negative.
// The low frequencies and gaps in the glow come from the photograph.
// The nearer folds slip across them faster as the eye climbs.
float cloudlet(vec2 p){
 return textureLod(uTerrainDetail,p,0.).g;
}
vec3 drift(vec2 uv,vec3 plate,float dust){
 vec2 d=(uv-vec2(.467,.573))*vec2(1.,-.75);
 vec2 b=mat2(.877,-.48,.48,.877)*d;
 float wind=gust();
 float flight=1.-focusPull();
 float snow=at(.153,.205);
 float flare=bell(.229,.033);
 vec2 v=b;
 v.x-=.31*wind;
 v.y+=.034*sin(10.*v.x+2.6*wind)-.048*(1.-wind);
 // Curl the high frequencies with the coarser field.
 vec2 shear=vec2(cloudlet(v*.63+.27),cloudlet(v*.78-.23));
 vec2 q=v+shear*.083;
 float n=cloudlet(q*vec2(.83,1.33)-.3);
 q.y+=.028*n;
 float lace=cloudlet(q*vec2(2.2,3.8))+.47*cloudlet(q*vec2(5.,9.)+.21);
 float veil=cloudlet((b-vec2(wind*.073,-.16))*.66);
 float ridge=b.y+.017+.042*veil+.036*n+.016*lace;
 float depth=sat((dust-.045)*3.44);
 float wave=bell(.248+.094*b.x+.009*n,.029+.008*depth);
 float reach=exp(-sq((b.x+.03)/.424));
 float milk=exp(-sq(ridge/(.098+.047*depth)));
 float wisp=exp(-abs(ridge)*31.);
 float density=.71+.84*veil+.73*n+.45*lace;
 float filament=exp(-5.*abs(.32-lace-n));
 vec3 gold=mix(vec3(1.,.493,.113),vec3(1.,.291,.118),uNight);
 vec3 blue=mix(vec3(.098,.422,.927),vec3(.141,.277,.989),uNight);
 vec3 edge=mix(vec3(.184,.814,.959),vec3(.662,.364,1.),uNight);
 float fire=sat(.66-.57*veil+.67*lace+ridge*4.-.43*focusPull());
 vec3 scatter=mix(blue,edge,.65+.28*veil);
 vec3 source=mix(scatter,gold,fire);
 float body=reach*wave*(.27+.86*depth);
 float cloud=smoothstep(.23,1.48,density);
 vec3 lit=source*body*milk*(.47+1.46*cloud)+scatter*milk*reach*.32;
 float heat=(1.65*cloud+.44*filament)*body*wisp;
 lit+=mix(gold,pearl,.62)*heat;
 // A ragged lane of unlit dust cuts into the light from the front.
 vec2 close=b-vec2(.251*wind,-.022);
 float fine=cloudlet(close*vec2(1.34,1.96)+.041*shear);
 float split=ridge+.072*fine+.016*lace-.013;
 float occlude=exp(-abs(split)*63.)*(.5+.48*smoothstep(-.12,.21,fine));
 lit*=1.-.39*occlude;
 float halo=exp(-sq((b.x+.146)/.16)-sq((b.y-.03)/.112));
 lit+=gold*halo*flare*(.28+.42*cloud);
 // Near columns pass the eye as the ridge falls away. The knots
 // closest to us move fastest, largely across the line of sight.
 float pass=at(.179,.284);
 float swell=at(.172,.246)*(1.-at(.254,.319));
 vec2 inFront=(b+vec2(.12,-.067))/(.66+1.17*pass);
 inFront+=vec2(-.271*pass,.043*pass);
 float bank=cloudlet(inFront*.865+.004);
 vec2 curl=inFront+vec2(.022*lace,.039*bank);
 float tuft=cloudlet(curl*vec2(1.79,2.81)+.046*bank);
 float silk=cloudlet((curl+.013*tuft)*vec2(4.,6.3));
 float wall=inFront.y+.121-.032*bank-.024*tuft-.008*silk;
 float densityFront=smoothstep(-.14,.42,.7*bank+.56*tuft+.47*silk);
 float mids=sat(.59+.46*bank+.54*tuft);
 float shape=exp(-abs(wall)*21.)*(.26+1.54*densityFront);
 float screenLight=bell(.226+.077*b.x,.022);
 float radiant=swell*max(.0,.34+.66*depth)*reach;
 vec3 ray=mix(blue,gold,.1+.73*screenLight);
 lit=lit*(1.-swell*shape*.46)+ray*radiant*shape*mids*1.42;
 lit+=radiant*screenLight*(.41*milk+1.86*wisp)*mix(gold,pearl,.18+.52*cloud);
 lit+=radiant*.57*blue*milk*(1.-cloud);
 // Warm edges face the burst, with the cold face to the viewer.
 float dustline=abs(split-.014*fine);
 float mist=exp(-dustline*(16.+19.*densityFront));
 float column=max(0.,(1.24*mist+.39*occlude)*(.66+.69*fine+.71*n+.38*silk));
 float fog=1.-exp(-1.54*column);
 float rim=exp(-sq((dustline-.036-.019*tuft)/.029));
 lit+=swell*body*rim*gold*(.24+2.54*densityFront);
 lit*=1.-.856*fog;
 // A soft shoulder keeps colour in illuminated dust.
 vec3 sky=plate*(1.-.58*fog*flight*snow);
 vec3 beam=max(vec3(0.),lit)*snow*flight;
 return sky+beam/(1.+beam)*(.994-.71*sky);
}
vec3 starlight(vec2 q){
 vec2 uv=skyUV(q);
 vec3 raw=texture(uGalaxy,uv,-.37).rgb;
 vec3 photo=nightPrint(raw);
 vec3 cloud=nightPrint(textureLod(uGalaxy,uv,3.4).rgb);
 float dust=dot(cloud,vec3(.24,.55,.21));
 float value=dot(raw,vec3(.26,.6,.14));
 vec3 field=mix(pearl*smoothstep(.18,.79,value),photo,.33*at(.139,.204)+.67*at(.205,.295));
 if(clock>.153&&clock<.325){
   float contrast=max(0.,dust-1.54*value);
   field+=at(.159,.241)*(1.-focusPull())*(.32*photo-contrast*.86);
   field=drift(uv,field,dust);
 }
 field+=pearl*halation(uv)*at(.202,.32);
 return vec3(.004,.009,.027)+trimSky(uv)*field*at(.108,.19);
}
float cirrus(vec2 p){
 p*=vec2(3.6,17.);
 p.y+=.64*noise(vec2(p.x*1.3,p.y*.38))+.48*sin(.9*p.x+clock*11.);
 vec2 u=p;
 float wisps=0.,gain=.516;
 for(int i=0;i<5;i++){
   wisps+=gain*noise(u);
   u=mat2(2.05,.37,-.23,2.13)*u+vec2(1.63,5.54);
   gain*=.51;
 }
 return wisps;
}
void main(){
 vec2 q=(gl_FragCoord.xy-uPixels*.5)/uPixels.y;
 vec3 col=clock>.108?starlight(q):vec3(0.);
 if(clock<.279){
   float altitude=atan(q.y,uViewRay.w)-atan(uViewRay.y,uViewRay.x);
   float az=atan(q.x,uViewRay.w)+uViewRay.z;
   float h=altitude+.095;
   vec2 delta=q-uSun.xy;
   float r=length(delta);
   float dusk=twilight();
   vec3 air=airLight(delta.x);
   float warm=(1.-at(.148,.215))*exp(-abs(delta.x)*2.26);
   vec3 ember=sunset();
   vec3 violet=mix(vec3(.396,.385,.565),vec3(.212,.146,.375),uNight);
   vec3 upper=mix(vec3(.109,.323,.55),vec3(.045,.086,.217),uNight)*(1.-.9*dusk);
   vec3 horizon=mix(air,violet,smoothstep(.01,.26,h));
   vec3 glow=mix(horizon,upper,smoothstep(.123,.55,h));
   glow+=ember*warm*(.38*exp(-2.5*abs(h-.085))+.39*exp(-sq((h-.081)/.052)));
   glow+=vec3(.617,.315,.196)*warm*exp(-5.4*r);
   vec2 v=vec2(az-.94*clock,altitude+.042*az);
   float n=clock>.077?cirrus(v):0.;
   float cloud=smoothstep(.408,.745,n)*smoothstep(-.049,.137,h);
   float rim=exp(-sq((n-.537)/.082));
   vec3 smoke=mix(glow*.585+violet*.38,air,.28);
   smoke+=vec3(1.,.544,.286)*warm*rim*.387;
   smoke+=vec3(.197,.163,.279)*smoothstep(.44,.85,n)*(1.-.76*dusk);
   glow=mix(glow,smoke,cloud);
   glow+=ember*.31*warm*exp(-16.*r);
   // Keep a shoulder of colour between the cloud and the solar limb.
   vec3 high=max(glow-.48,0.);
   glow=min(glow,vec3(.48))+.52*high/(.52+high);
   // The solar limb is drawn behind the depth-tested terrain. Its
   // diffraction is added to the final composite only while visible.
   float limb=1.-smoothstep(.024,.026,r);
   glow+=vec3(1.,.894,.643)*limb*(1.-at(.156,.169));
   float airCover=(1.-at(.18,.277))*(1.-smoothstep(.1,.68,h)*at(.123,.202));
   airCover=max(airCover,.68*cloud*(1.-at(.173,.245)));
   col=mix(col,glow,sat(airCover));
 }
 o=vec4(col*(1.-.26*smoothstep(.38,1.18,length(q))),1.);
}`;

// One vertex for each measured point of light, accompanied by smaller
// grains of windblown snow. Project from the same raised surface as
// the terrain and let its depth buffer decide which grains emerge.
export const STAR_VS=CAMERA+/* glsl */`
layout(location=0) in vec3 aStar;
out vec3 vLight;
out vec3 vShutter;
out float vFocus;
void main(){
 bool star=gl_VertexID==0;
 vec2 id=vec2(float(gl_InstanceID),float(gl_VertexID));
 float u=hash(id+37.11),v=hash(id+2.45),k=hash(id+71.1);
 float x=hash(id+42.45),r=hash(id+12.8),s=hash(id+7.17);
 float along=mix(29.52,32.18,u);
 float wave=sin(6.3*along);
 vec2 land=vec2(24.10+.067*wave+(.11+.81*r)*(v-.6),along);
 float height=heightAt(land);
 float launch=.162+.011*(along-29.53)+.024*s;
 float age=max(0.,clock-launch);
 float life=smoothstep(.0,.011,age);
 vec4 base=camera(land,height+.004);
 vec2 origin=base.xy*screen()*.5/max(.48,base.w);
 vec2 projected;
 vec2 motion=vec2(0.);
 float z,width,energy;
 vec3 tint;
 vec3 warm=mix(vec3(1.,.675,.235),vec3(1.,.48,.243),uNight);
 vec3 cold=mix(vec3(.196,.693,1.),vec3(.348,.53,1.),uNight);
 float gold=hash(id+2.11);
 if(star){
   // Give each star one continuous path. It follows the gust away
   // from the ridge, then holds its exact place within the photograph.
   float resolve=smoothstep(launch,.249+.051*k,clock);
   float lift=resolve*(1.-resolve);
   vec2 target=starPosition(aStar.xy)+skyCenter();
   projected=mix(origin,target,resolve)+lift*vec2(.19*v,.46+.23*x);
   z=mix(base.z/max(.48,base.w),.993,resolve);
   float key=bell(.288+.047*(aStar.x-.4),.016);
   float flux=sqrt(aStar.z);
   float aperture=(1.-focusPull())*resolve*(.002+.012*r*r*r);
   width=.0014+.0036*flux+aperture;
   energy=mix(life*.48,trimSky(aStar.xy)*(.22+.86*flux)*(1.+key*1.95),resolve);
   energy*=(1.-at(.312,.353))*(1.-.67*sat(aperture/.01));
   tint=mix(mix(cold,warm,gold),pearl,.19+.51*flux);
   vFocus=sat(aperture/.01);
 }else{
   vec2 side=vec2(.782,-.623),front=vec2(.623,.782);
   float lift=age*(7.+37.*age);
   float curl=sin(8.*along+8.*lift+v*2.);
   float speed=.82+1.06*k*k+.23*wave;
   float spread=(x-.7)*1.65-.35*r;
   vec2 offset=side*(.58+.46*curl+.54*v)*speed+front*(spread*3.25);
   float rise=(2.62+.65*r+.48*curl+.36*cos(11.*along+7.*lift))*speed;
   vec4 clip=camera(land+offset*lift,height+(rise*lift+.013)/uEye.w);
   projected=clip.xy*screen()*.5/max(.33,clip.w);
   z=clip.z/max(.33,clip.w);
   // Integrate a short exposure in the local direction of flight.
   motion=(projected-origin)*(.00057/max(.01,age));
   float power=pow(r,8.);
   float blur=smoothstep(.12,.98,1.22-clip.w)*k;
   width=.00146+.00274*power+.00151*r+.024*blur;
   float near=1.-smoothstep(.6,3.,clip.w);
   float eddy=.5+.5*sin(along*16.+v*3.+lift*8.);
   float scatter=.5+.5*sin(19.*along+8.*k+.7*wave);
   energy=life*smoothstep(.32,.86,clip.w)*(.19+1.58*eddy*scatter);
   energy*=(.75+1.66*power)*(.71+.62*near);
   energy*=1.-smoothstep(.029+.032*x,.072+.031*x,age);
   energy*=1.-at(.241,.284);
   energy*=(1.-.94*blur)*(1.-(1.-span())*.39*power);
   tint=mix(mix(warm,pearl,.14+.42*gold),mix(cold,pearl,gold),at(.202,.254));
   vFocus=blur;
 }
 gl_Position=vec4(projected*2./screen(),z,1.);
 float pixels=width*uPixels.y;
 float diameter=max(1.79,pixels);
 vec2 move=motion*uPixels.y;
 float smear=min(12.,length(move));
 gl_PointSize=diameter+smear;
 vShutter=vec3(move/max(.001,length(move)),1.+smear/diameter);
 vLight=energy*tint*min(1.,pixels/diameter)*inversesqrt(vShutter.z);
}`;
export const STAR_FS=BASE+/* glsl */`
in vec3 vLight;
in vec3 vShutter;
in float vFocus;
out vec4 o;
void main(){
 vec2 v=gl_PointCoord*2.-1.;
 float r=dot(v,v);
 // Point coordinates run down the screen, the projected wind runs up.
 float axis=dot(v,vShutter.yx);
 r+=axis*axis*(vShutter.z*vShutter.z-1.);
 float core=exp(-4.14*r);
 float glass=.32+.24*exp(-sq((r-.69)*5.));
 float pupil=1.-smoothstep(.56,1.,r);
 o=vec4(vLight*mix(core,glass,vFocus)*pupil,0.);
}`;
// Diffusion is extracted from the image pyramid, after the metal, glass
// and highlights are combined. Leave white paper alone on landing.
export const GLOW=BASE+/* glsl */`
uniform sampler2D uScene;
uniform vec4 uShutter,uSun;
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
 // The ridge is a knife edge in front of the low sun. Measure the
 // uncovered light on the same image pyramid used for diffusion.
 if(clock>.086&&clock<.175){
   vec2 pos=.5+uSun.xy/screen();
   float uncovered=textureLod(uScene,pos,l+4.51).g;
   float visible=smoothstep(.48,.85,uncovered)*at(.093,.131)*(1.-at(.155,.171));
   vec2 delta=p*screen()-uSun.xy;
   float r=length(delta);
   float angle=atan(delta.y,delta.x);
   // Eighteen rays for the nine edges of the aperture.
   float edge=abs(sin(9.*angle));
   float flare=exp(-r*(8.+edge*68.))*(.73+.27*sin(53.*r));
   vec3 amber=mix(vec3(1.,.67,.293),vec3(1.,.398,.211),uNight);
   vec3 key=amber*(.222*exp(-r*5.)+1.23*flare+.366*exp(-23.*r));
   c.rgb+=visible*key*(1.-.74*c.rgb);
 }
 // The first star catches the same iris as the sun. The reflection
 // moves across two coated surfaces while the barrel comes into focus.
 if(clock>.192&&clock<.354){
   vec2 q=p*screen(),axis=skyCenter();
   vec2 star=starPosition(guide[0])+axis;
   vec2 d=q-star;
   float r=length(d);
   float spoke=abs(sin(9.*atan(d.y,d.x)));
   float starburst=exp(-r*(11.+154.*spoke));
   float key=(.41*bell(.226,.04)+2.36*bell(.291,.019))*at(.192,.209)*(1.-at(.336,.354));
   vec3 glint=mix(vec3(1.,.63,.213),iceBlue,at(.204,.293));
   vec3 sky=key*(pearl*.65*starburst+glint*(.48*exp(-28.*r)+.093*exp(-8.*r)));
   sky+=glint*.063*key*exp(-sq((d.y-d.x*.05)/.0028)-abs(d.x)*3.);
   // The star itself burns white. Its oblique reflection on the lens
   // carries the last colour of the snow until the aperture takes over.
   vec2 streak=mat2(.877,-.48,.48,.877)*d;
   vec3 coat=mix(vec3(1.,.498,.156),vec3(.196,.298,1.),uNight);
   float falloff=sq(streak.x/.47)+sq(streak.y/.146);
   sky+=coat*bell(.291,.026)*(.148*exp(-falloff)+.054*exp(-.32*falloff))
      *(1.-at(.31,.34));
   vec2 v=(q-axis)/uLens.x;
   float side=dot(v,vec2(.64,-.77));
   float catchLight=at(.226,.294)*(1.-at(.297,.352));
   float outer=length(v+.29*star)-.842;
   float inner=length(v-.48*star)-.722;
   vec3 amber=mix(vec3(1.,.598,.263),vec3(.89,.288,.34),uNight);
   sky+=catchLight*(amber*(.32*exp(-abs(outer)*38.)+.092*exp(-9.*abs(outer)))*smoothstep(.16,.81,side)
       +iceBlue*.257*exp(-abs(inner)*21.)*smoothstep(.13,.69,-side));
   c.rgb+=sky*(1.-c.rgb);
 }
 vec3 bloom=textureLod(uScene,uv,l+2.2).rgb*.49+textureLod(uScene,uv,l+4.3).rgb*.31+textureLod(uScene,uv,l+5.87).rgb*.20;
 vec3 soft=max(vec3(0.),bloom-.19);
 c.rgb+=heat*(.108*bloom+.277*soft)*(.99-.86*c.rgb);
 c.rgb+=heat*(hash(gl_FragCoord.xy)-.5)*.013;
 o=c;
}`;
