import {EXPOSURE,GATE} from '../sidereal-motion.js';
import {BASE} from './sidereal.js';
import {PRINT_FEED} from '../../mountain-print.js';
// One set of world coordinates shared by the film, glints and paper.
// The screen tracks the lens until the camera and the strip both fit.
// All measurements after the feed slot are in 35 mm frame pitches.
export const PATH=BASE+/* glsl */`
uniform vec4 uGate;
bool tall(){return aspect()<1.;}
float W(){return min(1.95,aspect());}
float cols(){return tall()?4.:6.;}
// Keep the larger gate for frame 01 and divide the remaining length
// among the other prints on this run. Both returns stay in place.
float firstPitch(){return tall()?${EXPOSURE.tall}:${EXPOSURE.wide};}
float followingPitch(){return (cols()-firstPitch())/(cols()-1.);}
float mark(float s){
 if(s<0.)return s;
 if(s<firstPitch())return s/firstPitch();
 if(s<cols())return 1.+(s-firstPitch())/followingPitch();
 return s;
}
float lengthFilm(){return tall()?14.:13.;}
float bodyWidth(){return tall()?min(.59*W(),.48):.286*W();}
vec2 axis(){return tall()?vec2(-W()*.064,.285):vec2(-.348*W(),.181);}
float pitch(){return tall()?min(.159,W()*.195):W()*.113;}
float inlet(){return tall()?1.8:1.;}
uniform float uPeel;
// Frame 01 is in the gate at exposure. Keep its full width until the
// existing transport pulls the following eleven frames through.
float lead(){return max(firstPitch(),uSky.w);}
float rowIndex(float s){return clamp(floor((s+1.)/(cols()+1.)),0.,tall()?2.:1.);}
float hand(float row){return (mod(row,2.)<.5?1.:-1.)*(tall()?-1.:1.);}
float release(){return at(.786,.891);}
float sheet(float row){return tall()?.091-.171*row:.176-.345*row;}
// When the exposure is complete the camera drifts away. Stop composing
// our coordinates relative to its moving center before the paper lifts.
vec2 dolly(vec2 p){
 float scale=uLens.x/(bodyWidth()*(425./3200.));
 return mix(uLens.zw+rot(uLens.y)*(p-axis())*scale,p,at(.708,.764));
}
vec2 laneEnds(float row){
 float x0=tall()?(row<.5?-.318:-.355):(row<.5?-.186:-.419);
 // The upper shoulder draws inward as the hanging length grows.
 float sag=at(.625,.766)*(1.-release());
 float x1=(tall()?.354:.368)+(row<.5?-.022:.009)*sag;
 return vec2(x0,x1)*W()*(tall()?-1.:1.);
}
vec3 lane(float row,float u){
 vec2 ends=laneEnds(row);
 float x=mix(ends.x,ends.y,u);
 float r=release();
 float level=sheet(row)-r*(tall()?.017:.026);
 float phase=6.15*u+.57+2.74*row-(clock-.71)*6.2;
 // Relax the slope into the curved returns.
 float endTaper=.53+.47*smoothstep(0.,.22,min(u,1.-u));
 float amp=(tall()?.021:.044)*(1.-.59*r)*endTaper;
 float y=level+amp*(sin(phase)+.108*sin(phase*2.-1.));
 float z=.06*sin(phase-1.543)-.016*cos(phase*2.);
 if(row<.5){
   float bend=smoothstep(-.057,.264,u);
   float base=tall()?.091:axis().y-.0506*bodyWidth();
   // Across the close-up the strip is still held flat by the gate.
   bend*=.12+.88*at(.576,.688);
   y=mix(base-.024*r,y,bend);
   z=mix(-.02,z,bend);
 }
 return vec3(x,y,z);
}
vec3 rowAt(float row,float u){return lane(row,mod(row,2.)<.5?u:1.-u);}
vec3 rail(float s){
 float n=cols();
 float row=rowIndex(s);
 float u=s-row*(n+1.);
 if(s<0.){
  vec3 a=vec3(axis()+bodyWidth()*vec2(.337,-.0506),-.08);
  vec3 b=lane(0.,0.);
  float f=sat(1.+s/inlet());
  vec3 c=tall()?vec3(.449*W(),a.y,.016):a+vec3(.029*W(),0.,.018);
  vec3 d=tall()?vec3(.447*W(),b.y,.077):b-vec3(.031*W(),0.,.018);
  vec3 mid=mix(c,d,f);
  return mix(mix(mix(a,c,f),mid,f),mix(mid,mix(d,b,f),f),f);
 }
 if(u>=0.)return rowAt(row,u/n);
 // Cubic tangents are shared on both ends of the return. A bulge in
 // depth and a half-twist carry the perforations around the bend.
 vec3 a=rowAt(row-1.,1.),b=rowAt(row,0.);
 vec3 left=(a-rowAt(row-1.,.99))/(.01*n);
 vec3 right=(rowAt(row,.01)-b)/(.01*n);
 float v=u+1.,k=v*(1.-v),w=k*k*16.;
 // A strip under tension loads the upper shoulder first, then opens
 // the lower arc and recoils. Keep the derivatives at both joins, even
 // while the return is travelling. The two portrait bends respond in turn.
 float lag=lead()-(s-v)+.16;
 float load=smoothstep(0.,.96,lag)*(1.-smoothstep(.96,3.8,lag));
 float spring=load-.36*exp(-sq((lag-4.15)/1.23));
 // The loose side bows a little later in depth than in profile.
 // Skew the shoulders with functions flat at both ends, so neither
 // tangent breaks as the moving edge comes round the corner.
 float bias=(row<1.5?.032:-.044)+.038*spring;
 float side=v+bias*w,back=v-(.044+.038*spring)*w;
 float bow=16.*sq(side*(1.-side));
 float curl=16.*sq(back*(1.-back));
 vec3 p=mix(a,b,v*v*(3.-2.*v))+k*((1.-v)*left-v*right);
 p.x+=hand(row-1.)*(tall()?.023:.044)*W()*bow*(1.+.27*spring);
 p.y+=(a.y-b.y)*((.054+.051*spring)*bow-.039*curl);
 p.z+=curl*(.112+.053*spring)+.038*bow;
 return p;
}
float turnAt(float s){
 float u=s-rowIndex(s)*(cols()+1.);
 float lag=.061*sin(2.16*rowIndex(s)-6.*clock);
 float v=sat(u+1.);
 return s<0.?0.:1.-smoothstep(.0,.5,abs(v+lag*16.*sq(v*(1.-v))-.5));
}
// A little travelling deflection just behind the leading edge dissipates
// as tension leaves the film. The framing stays fixed to the material.
vec3 stock(float s,float across){
 vec3 p=rail(s);
 float bend=turnAt(s);
 float row=rowIndex(s);
 float entry=smoothstep(tall()?-1.49:-.648,.412,s);
 float flex=sin(1.11*s-7.8*clock+.96);
 float roll=.174*flex+.115*cos(.72*s+clock*5.);
 float settle=smoothstep(.0,1.,(s-cols()+.41)*.75);
 float width=pitch()*(1.+.63*p.z+(tall()?.0:.073)*settle);
 width=mix(.215*bodyWidth(),width,entry);
 float bow=mix(0.,.045*flex+.033*cos(.7*s-7.*clock),entry);
 float curl=hand(row)*bend;
 // Turn the emulsion towards the light on the leading shoulder and
 // let the return go almost edge-on just before it turns back.
 float twist=bend*(1.15+.158*cos(2.7*s-clock*15.));
 float shoulder=smoothstep(.45,.78,s-row*(cols()+1.)+1.);
 vec2 normal=vec2(bow-curl*mix(.439,-.255,shoulder),cos(roll+.96*twist));
 if(tall()&&s<0.){
   float theta=pi*smoothstep(-1.627,-.177,s);
   normal=rot(theta)*normal;
   normal.x=-normal.x;
 }else if(tall())normal=-normal;
 float front=lead()-s;
 float wave=exp(-sq((front-.337)/.91))*(1.-at(.728,.81))*entry*at(.594,.66);
 p.y+=wave*pitch()*.132;
 p.z+=wave*.054;
 p+=across*width*vec3(normal,sin(roll+.96*twist));
 p.xy=dolly(p.xy);
 return p;
}
vec2 tip(){return stock(lead(),0.).xy;}
float beamPosition(){return uPeel;}
float paperLift(float wave){return at(.783+.049*wave,.918+.023*wave);}
vec3 railLight(float bend){
 vec3 window=mix(pearl,vec3(1.,.525,.367),bend);
 vec3 ruby=mix(vec3(.43,.713,.975),vec3(1.,.214,.165),bend);
 return mix(window,ruby,uNight);
}
float veil(float s){
 float q=s-beamPosition();
 return exp(-sq(q/.786))*at(.763,.814)*(1.-at(.866,.925));
}
`;

// Fine afterglow hugs the two edges of the stock. Each filament dies
// where its leading edge has already touched down.
export const TRAILS=16, SEGMENTS=164;
export const TRAIL_VS=PATH+/* glsl */`
out vec4 vTint;
out vec2 vUV;
void main(){
 float id=float(gl_InstanceID),a=rand(id+13.),b=rand(id+187.),c=rand(id+281.);
 float u=float(gl_VertexID/2)/${SEGMENTS}.;
 float side=2.*float(gl_VertexID%2)-1.;
 float width=.00048+.00074*b;
 float full=max(width,1.18/uPixels.y);
 float s=lead()-(1.-u)*(1.779+4.36*c);
 float sideY=mod(id,2.)<.5?1.:-1.;
 float flutter=.115+.059*sin(2.79*s+8.*a-clock*33.);
 float edge=.448+(1.-u)*(.188+a*.571)+flutter*(1.-u);
 vec2 p=stock(s,sideY*edge+side*full/pitch()).xy;
 float alpha=at(.613,.662)*(1.-at(.741,.835))*sin(pi*u)*smoothstep(-.54,.14,s)*(.068+.111*a);
 vec3 color=railLight(b);
 gl_Position=project(vec3(p,0.),1.);
 vUV=vec2(side,u);vTint=vec4(color,alpha*width/full);
}`;
export const TRAIL_FS=BASE+/* glsl */`
in vec2 vUV;in vec4 vTint;
out vec4 o;
void main(){o=vec4((1.-sq(vUV.x))*vTint.rgb*vTint.a,0.);}
`;

// Dust only catches light close to the moving film or the release wave.
export const SPARKS=1024;
export const SPARK_VS=PATH+/* glsl */`
out vec3 vGlow;
out vec2 vUV;
void main(){
 float id=float(gl_InstanceID);
 float x=rand(id+11.),y=rand(204.+id),z=rand(id+914.);
 vec2 uv=vec2(gl_VertexID%2,gl_VertexID/2)*2.-1.;
 float weight=pow(y,5.);
 vec3 tint=railLight(x);
 float alpha=.0,w=.0012+.005*weight;
 vec2 p;
 if(id<706.){
   float s=mix(-.45,lengthFilm()+.125,z);
   bool freeing=id>241.;
   float side=mod(id,2.)<.5?1.:-1.;
   float age=freeing?(beamPosition()-s+.45)/(1.61+3.*x):(lead()-s+.032)/(1.143+2.14*x);
   if(age<0.||age>1.){gl_Position=vec4(3.,3.,0.,1.);return;}
   p=stock(s,side*.403).xy;
   p+=span()*age*vec2((x-.5)*.126,side*(.023+.129*y));
   alpha=sin(pi*age)*(.28+.62*weight)*(freeing?1.-at(.88,.939):1.-at(.734,.791));
   w*=1.+age;
 }else{
   p=(vec2(x,y)-.5)*screen()*1.18;
   p+=.034*vec2(sin(9.*clock+z),cos(7.*clock+z*24.));
   w=(.002+.009*pow(z,5.))*max(.65,span());
   alpha=at(.462,.568)*(1.-at(.761,.892))*(.081+.251*sq(.5+.5*sin(clock*18.+143.*z)));
 }
 w=max(w,1.61/uPixels.y);
 gl_Position=project(vec3(p+uv*w,0.),1.);
 vUV=uv;vGlow=tint*alpha*(.067*at(.552,.594)+.783*at(.606,.663));
}`;
export const SPARK_FS=BASE+/* glsl */`
in vec3 vGlow;
in vec2 vUV;
out vec4 o;
void main(){
 float d=length(vUV);
 o=vec4(vGlow*(exp(-9.*d*d)+.16*exp(-4.*d*d)),0.);
}`;
export const FLARE=PATH+/* glsl */`
out vec4 o;
float glint(vec2 p){
 float r=length(p);
 return .83*exp(-74.*r)+.23*exp(-14.*r)+.49*exp(-428.*abs(p.y)-9.*r);
}
void main(){
 vec2 q=(gl_FragCoord.xy-.5*uPixels)/uPixels.y;
 vec2 v=(q-tip())/max(.68,span());
 float flash=.58*at(.613,.663)*(1.-at(.742,.79));
 vec3 col=vec3(.596,.833,1.)*glint(v)*flash;
 float s=beamPosition();
 vec2 a=stock(s,.386).xy,b=stock(s,-.386).xy;
 col+=railLight(.74)*(glint(q-a)+.66*glint(q-b))*.53*at(.773,.811)*(1.-at(.877,.918));
 o=vec4(col,0.);
}`;

// The film advances. Each exposure develops just behind the tip, with
// a little residual slip as the strip draws taut. The pictures never
// travel through a return bend or appear on the wrong side of the film.
export const X=52,Y=10;
// The exposed image, its edge number and its landing all refer to the
// same negative. Resolve the two feed paths before the prints peel off.
const FEED=/* glsl */`
int negativeAt(int frame){
 const int wide[12]=int[12](${PRINT_FEED.wide.join(',')});
 const int portrait[12]=int[12](${PRINT_FEED.tall.join(',')});
 return tall()?portrait[frame]:wide[frame];
}
`;
export const RIBBON_VS=PATH+FEED+/* glsl */`
uniform vec2 uViewport;
uniform vec4 uTo[12];
uniform vec3 uPose[12];
uniform int uLayer;
out vec2 vUV,vIndex;
out vec3 vPoint;
out vec2 vBend;
// The emulsion and both perforated edges follow one cylinder, with
// tangent flats under tension on either side of it. The length of stock
// traversed through the curved part is radius times its turning angle.
vec3 throughGate(float pos,float v,vec3 held){
 float u=hand(0.)*(pos/firstPitch()-.5)/.939;
 float y=hand(0.)*v/.634;
 vec2 plane=vec2(u,.75*y);
 float exit=at(.506,${GATE.flat});
 float lift=at(.422,.491)*(1.-at(.526,.588));
 float crease=mix(-.375,.502,at(.42,.585));
 float angle=-.485+.647*at(.44,.583);
 vec2 axis=dir(angle);
 float d=dot(plane,axis)-crease;
 float arcLength=clamp(d,-.288,.288),tail=d-arcLength;
 float rad=.328;
 float theta=arcLength/rad;
 float projected=rad*sin(theta)+tail*cos(theta);
 float h=rad*(cos(theta)-1.)-tail*sin(theta);
 vec2 warped=plane+axis*(projected-d)*lift;
 // Under the lens the same star that closed the shutter is on axis.
 // The negative draws away from the eye as its free end bends back.
 vec2 centre=(groupUV-.5)*vec2(1.,-.75)*(1.-at(.379,.433));
 centre.x-=.127*(1.-smoothstep(.46,1.2,aspect()))*at(.379,.423)*(1.-at(.497,.56));
 float scale=max(1.364,aspect())*(1.359-.593*at(.42,.525));
 scale=mix(max(.75,.99*span()),scale,at(.371,.424));
 float depth=h*lift;
 float distance=1.-.93*depth;
 vec2 xy=rot(.027-.191*at(.407,.532))*(warped-centre)*scale/distance;
 vBend=vec2(theta,lift);
 vec3 photo=mix(vec3(xy,depth*.48),held,exit);
 // The leader is still caught between rollers at the camera shoulder.
 // Project its fixed end with the same frame used to draw the housing.
 if(!tall()&&pos<0.){
   vec3 slot=held+vec3(uGate.zw-uLens.zw,0.);
   photo=mix(photo,slot,smoothstep(.0,.87,-pos/inlet())*at(.446,.481));
 }
 return photo;
}
flat out vec3 vData;
void main(){
 bool paper=uLayer!=0;
 float f=float(gl_InstanceID/${Y});
 vec2 uv=vec2(gl_VertexID/2,gl_InstanceID%${Y}+gl_VertexID%2)/vec2(${X}.,${Y}.);
 float row=floor(f/cols());
 float inv=hand(row);
 int index=paper?negativeAt(int(f)):0;
 if(uLayer==2){
   // Leave enough stock around small phone prints for the full shadow.
   vec2 margin=max(vec2(.36),vec2(94.)/uTo[index].zw);
   uv=(uv-.5)*(1.+mix(vec2(.36),margin,at(.851,.928)))+.5;
 }else if(uLayer==1){
   // Reserve a sampling fringe outside the mount on the final approach.
   uv+=(uv-.5)*2.*at(.889,.94)/uTo[index].zw;
 }
 float stepSize=f<.5?firstPitch():(row<.5?followingPitch():1.);
 float frame=f+row+.5;
 if(row<.5)frame=f<.5?.5*firstPitch():firstPitch()+(f-.5)*stepSize;
 // Use one continuous displacement field. Moving independent frames
 // would let a printing frame cross the edge of the previous one.
 float material=frame+inv*(uv.x-.5)*.939*stepSize;
 float slip=.137*smoothstep(firstPitch(),firstPitch()+.84,material)*(1.-smoothstep(-.344,1.68,lead()-material))*(1.-at(.722,.774));
 float pos=paper?material-slip:(uv.x+f)*(lengthFilm()+inlet()+.38)/16.-inlet();
 float v=paper?(.5-uv.y)*.634*(tall()?-1.:1.):(uv.y-.5)*.897;
 vec3 p=stock(pos,v);
 vBend=vec2(0.);
 if(clock<${GATE.flat})p=throughGate(pos,v,p);
 float wave=frame/lengthFilm();
 float peel=paperLift(wave);
 if(paper){
   vec4 b=uTo[index];
   float lift=sin(pi*peel);
   float border=clamp(.034*min(b.z,b.w),2.,5.);
   vec2 q=rot(-uPose[index].x)*((uv-.5)*vec2(1.,-1.)*(b.zw+2.*border))/uViewport.y;
   vec2 dest=(b.xy+.5*b.zw-.5*uViewport)/uViewport.y*vec2(1.,-1.);
   float curl=sin(pi*uv.x+.77*pi*peel+f*.388);
   float side=sign(dest.x);
   float alpha=side*(.047+.027*sin(f*1.6))*lift;
   p.xy=mix(p.xy,dest+q,peel)+span()*lift*vec2(.009*side,.026+.012*sin(f*2.)+.008*curl);
   p.xy+=rot(alpha)*q*(1.+.066*lift)-q;
   p.z=mix(p.z+.002,.12,peel)+.25*lift+.021*curl*lift;
 }
 gl_Position=project(vec3(p.xy,.23+p.z*.55),1.);
 vData=vec3(float(index),peel,wave);
 vPoint=p;
 vUV=uv;vIndex=vec2(pos,v);
}
`;
// All three colour layers develop in the sheet's local coordinates.
// The densest silver grains mark stars. Dye appears first in those
// grains, then spreads into the luminous clouds and their dark lanes.
const EMULSION=/* glsl */`
uniform sampler2D uGalaxy;
vec3 develop(vec2 uv,vec3 raw){
 vec3 sky=nightPrint(raw);
 if(clock>=.626)return sky;
 vec2 xy=uv*vec2(4.,3.);
 vec3 dust=textureLod(uGalaxy,uv,4.).rgb;
 float focus=smoothstep(.023,.19,length((uv-groupUV)*vec2(1.,.75)));
 raw=mix(raw,dust,.66*focus*(1.-at(.376,.413)));
 float value=dot(raw,vec3(.239,.635,.126));
 float cloud=dot(dust,vec3(.239,.635,.126));
 float silver=smoothstep(.024,.226,value-cloud);
 float grain=hash(floor(uv*vec2(1300.,975.)))-.5;
 float wash=.44*noise(xy)+.31*noise(2.63*xy)+.18*noise(7.9*xy)+.07*noise(26.*xy);
 float density=1.-exp(-2.66*value);
 vec3 mono=vec3(.009,.016,.039)+mix(vec3(.932,.938,.96),vec3(.669,.802,.968),uNight)*density;
 mono+=vec3(.623,.68,.79)*silver+.024*grain;
 mono+=mix(vec3(.248,.22,.185),vec3(.101,.153,.196),uNight)*smoothstep(.05,.35,cloud);
 // A broad shoulder of skylight falls across the first silver grains.
 float band=uv.x+.47*uv.y-.512-.42*at(.371,.467);
 mono+=pearl*.191*exp(-sq(band/.114))*density*(1.-at(.409,.487))*(1.-uNight);
 float group=halation(uv)*(1.-at(.545,.614));
 float soak=at(.48,.632)-.398+.77*(wash-.5)+.044*grain;
 soak+=.218*silver+.68*(cloud-.106)-.36*distance(uv,vec2(.47,.538));
 float dye=smoothstep(-.117,.167,soak)*at(.476,.514);
 dye=mix(dye,1.,at(.572,.626));
 vec3 colour=sky+vec3(.019,.116,.18)*exp(-sq((soak-.11)/.21))*(1.-at(.56,.626));
 return mix(mono,colour,dye)+pearl*group;
}
// The moving crease picks up a long overhead strip of light. Feather
// its two thin edges at a constant projected width as the sheet turns.
vec3 gateLight(vec2 bend,vec2 stockPoint){
 float y=stockPoint.y;
 float x=bend.x-.117-.367*y;
 float w=max(.018,fwidth(x)*.68);
 float key=.221*exp(-sq(x/.174))+.263*exp(-sq((x+.049)/w));
 key*=exp(-sq((y+.137)/.348));
 float fill=.241*exp(-sq((x-.264)/.183))+.362*exp(-sq((x+.231)/.317));
 float strip=.094*exp(-sq((x+.135)/.036))*(.61-.57*y);
 float grain=hash(floor(stockPoint*1024.));
 vec3 source=mix(vec3(1.,.945,.851),vec3(.71,.869,1.),uNight);
 vec3 returnLight=mix(vec3(.696,.789,.983),vec3(.205,.426,.732),uNight);
 return bend.y*(key*source+fill*returnLight+strip*pearl)*(.947+.106*grain);
}
`;
export const RIBBON_FS=PATH+FEED+EMULSION+/* glsl */`
uniform sampler2D uPrints,uCodes;
uniform float uPrinted;
uniform float uAspects[12];
uniform vec4 uTo[12];
uniform int uLayer;
in vec2 vUV,vIndex;
in vec3 vPoint;
in vec2 vBend;
flat in vec3 vData;
out vec4 o;
void main(){
 float pos=vIndex.x;
 float p=vData.y;
 if(uLayer==2){
   vec2 q=abs(vUV-.5)-.5;
   float d=length(max(q,vec2(0.)))+min(0.,max(q.x,q.y));
   float swipe=exp(-sq((vUV.x-.36*vUV.y+1.1-3.3*p)/.463));
   vec3 color=railLight(vData.z);
   float gleam=sin(pi*p)*(.074+.356*swipe)*exp(-22.*abs(d));
   // The glint is additive. As the stock settles, its underside casts
   // the gallery's 0 12px 26px -6px shadow onto the exposed wall.
   vec2 size=uTo[int(vData.x)].zw;
   float border=clamp(.034*min(size.x,size.y),2.,5.);
   vec2 delta=(vUV-.5)*(size+2.*border)-vec2(0.,12.);
   vec2 gap=(abs(delta)-.5*size+6.)/13.;
   vec2 cover=.5-.5*tanh(.797885*gap*(1.+.044715*gap*gap));
   float a=.702*cover.x*cover.y*smoothstep(.65,1.,p);
   // The live copies sit over this layer during the handoff. Subtract
   // their contribution so the shadow's density stays constant.
   a*= (1.-uPrinted)/(1.-uPrinted*a);
   o=vec4(color*gleam+a*vec3(.02745,.01176,.02353),a);
   return;
 }
 float remain=lead()-pos;
 vec3 N=normalize(cross(dFdx(vPoint),dFdy(vPoint)));
 float light=pow(abs(dot(N,normalize(vec3(-.38,.206,1.)))),16.);
 float glint=pow(.5+.5*cos(2.296*pos-clock*18.3+vIndex.y*2.3),6.);
 float beam=veil(pos);
 float running=at(.604,.656);
 float shine=exp(-sq((remain-.109)/.366))*(1.-at(.737,.793))*(.102+.898*running);
 float back=smoothstep(-.29,.41,N.x-.16*N.y);
 vec3 silk=railLight(.12+.85*back)*mix(.98,.84,uNight);
 // A reflection from the camera shoulder travels down the blank
 // leader and onto frame 01. It stays attached to the perforations
 // when the leader folds over on the portrait return.
 float pass=mix(-inlet()-.33,1.53,at(.548,.796));
 float graze=exp(-sq((pos-pass+.31*vIndex.y)/.427))*at(.534,.619)*(1.-at(.766,.817));
 vec3 skylight=mix(vec3(1.,.781,.609),vec3(.613,.784,1.),uNight);
 float coral=at(.58,.656)*(1.-uNight);
 if(uLayer==0){
   float y=abs(vIndex.y),d=.447-y;
   float tension=(1.-smoothstep(.0,1.968,remain))*(1.-at(.726,.779));
   float u=mark(pos)+.092*tension*running;
   vec2 h=vec2(abs(fract(u*8.)-.5)*.125-.028,abs(y-.372)-.028);
   float cut=length(max(h,0.))+min(0.,max(h.x,h.y))-.006;
   // The star cores come into focus ahead of the film stock. Bring
   // holes, edge codes and their narrow reflected rims in together.
   float defocus=1.-at(.48,.547);
   float aa=min(.027,max(fwidth(vIndex.y),fwidth(pos))*.59+.001)+.014*defocus;
   bool verso=hand(rowIndex(pos))<0.;
   // Each return uses one unnumbered frame pitch.
   float frame=floor(u),row=floor(frame/(cols()+1.));
   bool numbered=frame>=0.&&frame<lengthFilm()&&frame-row*(cols()+1.)<cols();
   float key=float(negativeAt(int(clamp(frame-row,0.,11.))))+(verso?1.-fract(u):fract(u));
   vec2 tx=vec2(key/16.,(.448-vIndex.y)/.896);
   if(tall())tx.y=1.-tx.y;
   float code=texture(uCodes,tx,2.9*defocus).r*float(numbered);
   if(remain<0.)discard;
   vec3 base=vec3(.013,.019,.038)+silk*(.094*light+.064*glint+.061);
   float fold=turnAt(pos);
   float glaze=pow(abs(dot(N,normalize(vec3(.74,.37,.56)))),7.);
   base+=fold*(.16*silk+(.19*pearl+.21*silk)*glaze);
   vec3 reflected=railLight(mix(.92,.11,step(.0,vIndex.y)));
   base+=reflected*(.072+.129*glaze)*smoothstep(.31,.431,y)*at(.46,.551);
   base+=silk*(.084+.267*beam)*smoothstep(.303,.443,y);
   float sharp=mix(mix(246.,118.,running),82.,defocus);
   base+=pearl*.662*code+reflected*(.399*exp(-abs(cut)*sharp)+.418*exp(-abs(d)*sharp))*(1.-.68*defocus);
   float edges=exp(-abs(cut)*45.)+.71*exp(-abs(d)*60.);
   float leader=(1.-smoothstep(-.24,.25,pos))*running;
   base+=skylight*(.082+.57*edges+.132*glaze)*(.39*leader+.96*graze);
   base+=vec3(1.,.37,.263)*coral*at(.642,.734)*(.067+.196*fold+.098*glaze)*(.62+.38*back);
   base+=silk*(.39*shine+.23*beam)*(.57+1.63*smoothstep(.302,.432,y));
   base+=pearl*(1.-at(.741,.794))*(.105+.469*running)*exp(-abs(remain)*34.);
   float burn=beamPosition()-pos;
   burn+=.127*(noise(vec2(pos*18.,y*38.))-.5)+.183*(y-.236);
   float coverage=(1.-smoothstep(-.19,1.54,burn)*at(.768,.814))*(1.-at(.879,.934));
   // The leading end leaves the flare before the prints spring free.
   base+=silk*.17*beam*exp(-19.*abs(d));
   base+=gateLight(vBend,vIndex);
   float alpha=smoothstep(-aa,aa,cut)*smoothstep(-aa,aa,d)*coverage;
   if(alpha<.002)discard;
   o=vec4(base*alpha,alpha);
 }else{
   int i=int(vData.x);
   vec2 size=uTo[i].zw;
   float widthScale=vData.z*lengthFilm()<cols()?followingPitch():1.;
   float filmAspect=i==0?uAspects[i]:(tall()?1.419:mix(1.261,1.68,step(.51,vData.z)))*widthScale;
   float ratio=mix(filmAspect,size.x/size.y,p)/uAspects[i];
   vec2 uv=vUV;
   float edgeSize=clamp(.034*min(size.x,size.y),2.,5.);
   vec2 margin=edgeSize/(size+2.*edgeSize);
   vec2 inner=margin*p;
   uv=(uv-inner)/(1.-2.*inner);
   vec2 crop=min(vec2(1.),vec2(ratio,1./ratio));
   vec2 loc=(uv-.5)*crop+.5;
   vec3 col;
   if(i==0){
     // The actual first exposure develops on this sheet of paper.
     // Its projection light falls away to the original photo at landing.
     vec3 raw=texture(uGalaxy,loc,-.45).rgb;
     vec3 image=develop(loc,raw);
     image*=1.-vBend.y*.68*sq(sin(vBend.x));
     image+=gateLight(vBend,vIndex)*(1.-.8*image);
     col=mix(image+pearl*(.012*light+.009*glint),raw,p);
   }else{
     if(i==11)loc.y-=.47*(1.-crop.y)*(1.-p); // Keep the tops of the Torres in frame.
     vec2 tile=(vec2(i%4,i/4)+clamp(loc,.003,.997))/vec2(4.,3.);
     vec3 photo=texture(uPrints,tile,-.52*p).rgb;
     float developed=smoothstep(.123,1.275,remain+at(.724,.777)*1.3);
     float luminance=dot(photo,vec3(.25,.61,.14));
     vec3 exposed=mix(luminance*vec3(.633,.728,.915),photo,developed);
     exposed*=.753+.247*developed;
     float shade=.042*light+.038*glint;
     col=exposed*(.977+.023*p)+(1.-p)*(shade*pearl+.128*shine*silk);
   }
   col+=beam*.147*silk*(1.-p);
   col+=(1.-p)*(.142*skylight*graze+vec3(1.,.414,.317)*.094*coral*(glint+.53*shine))*(1.-col);
   float swipe=abs(vUV.x-.32*vUV.y+1.19-3.7*p);
   col+=sin(pi*p)*(.111*pearl*exp(-12.*swipe)+.061*silk*exp(-3.8*swipe));
   vec2 edge=min(uv,1.-uv)/max(vec2(.00001),fwidth(uv));
   float rim=min(edge.x,edge.y);
   col=mix(vec3(.949,.933,.902),col,smoothstep(-.54,.54,rim+1.-p));
   if(remain<0.)discard;
   float alpha=i==0?1.:smoothstep(.016,.45,remain+at(.724,.777)*1.3);
   vec2 outer=min(vUV,1.-vUV)/max(vec2(.00001),fwidth(vUV));
   alpha*=mix(1.,clamp(min(outer.x,outer.y)+.5,0.,1.),at(.889,.94));
   o=vec4(col*alpha,alpha);
 }
}
`;
