import { DROPS,PRECIPITATION,PLUME_COUNT,INK_PLUME_VORTEX_GLSL,TANK_GLSL,projectTank,tankCamera } from '../ink-tank.js';
import { INK_MATERIAL_WATER_CLOCK } from './ink-material-water-light.js';
import { INK_RECEIVER_LENS } from './ink-pigment-resolve.js';

// The same instance attributes supply flight and waves. Record zero is the
// wet edge of the filter. Subdraws use local bounds, even during long falls.
export const INK_DRIP_INSTANCES = new Float32Array([
  ...Array(12).fill(0),
  ...PRECIPITATION.flatMap(s => [s.x,s.z,s.ceiling,s.radius, s.gather,s.detach,s.hit,s.white,
    s.nozzleX,s.nozzleZ,s.seed,s.parent])
]);
const attributes=/* glsl */`
layout(location=0) in vec4 outlet;   // impact XZ, ceiling height, capillary radius
layout(location=1) in vec4 clock;    // wetting, detachment, contact, ivory
layout(location=3) in float vertexNumber;
layout(location=2) in vec4 pore;     // XZ at release, optical seed, parent
vec2 corner(int k){
 k=k%6;
 return vec2(k==1||k==2||k==4?1.:0.,k==2||k==4||k==5?1.:0.);
}
`;
// The free edge lies between real pores. Interpolate their pigments, with
// the larger drops making a slightly heavier local hem. Precompile the 1D
// interval lookup to five decisions; there is no per-pixel search for drops.
const filterPores=DROPS.map(s=>({
  x:projectTank(s.nozzleX,-s.ceiling,s.nozzleZ,tankCamera(0),1)[0],
  pigment:(s.white?1:-1)*s.radius
})).sort((a,b)=>a.x-b.x);
filterPores.unshift({...filterPores[0],x:-.1});
filterPores.push({...filterPores.at(-1),x:1.1});
function filterIntervals(first,last){
  if(first===last){
    const a=filterPores[first],b=filterPores[first+1];
    return 'return vec4('+[a.x,b.x,a.pigment,b.pigment].map(x=>x.toFixed(6)).join(',')+');';
  }
  const split=Math.ceil((first+last)/2);
  return 'if(x<'+filterPores[split].x.toFixed(6)+'){'+filterIntervals(first,split-1)+'}else{'+filterIntervals(split,last)+'}';
}
const filter=/* glsl */`
// A common lower contact line joins every pore to the same sheet of paint.
// The film retreats up the glass as the camera goes under the free surface.
vec4 poreSpan(float x){${filterIntervals(0,filterPores.length-2)}}
float filletDepth(float x,float P,vec4 pores){
 float b=sin(15.8*x+1.2*sin(5.6*x)+P*2.);
 float meander=.42*b+.29*sin(36.8*x+.9*b-P*4.)+.14*sin(63.*x+1.4*b+P*7.);
 vec2 dist=(vec2(x)-pores.xy)/(.004+.85*abs(pores.zw));
 vec2 loads=abs(pores.zw)*exp(-dist*dist);
 float extra=mix(loads.x,loads.y,smoothstep(pores.x,pores.y,x));
 return smoothstep(0.,.049,P)*(.025+.012*meander+.58*extra)*(1.-smoothstep(.39,.468,P));
}
float filterEdge(float x,float P){return 1.-filletDepth(x,P,poreSpan(x))+.115*smoothstep(.405,.516,P);}
`;
export const INK_IMPACT_VERTEX=/* glsl */`#version 300 es
precision highp float;
uniform vec2 uSize;
uniform float uProgress,uCameraP;
uniform bool uRibbonEntry;
${INK_RECEIVER_LENS}
${attributes}
${TANK_GLSL}
${INK_PLUME_VORTEX_GLSL}
${INK_MATERIAL_WATER_CLOCK}
${filter}
out vec2 p;
flat out vec4 life,material;
flat out vec2 axis;
flat out int part;
flat out float below;
void main(){
 float P=uProgress;
 below=0.;
 vec2 scale=uSize/min(uSize.x,uSize.y),uv=corner(int(vertexNumber));
 int draw=int(vertexNumber)/6;
 part=draw+1;
 life=vec4(0);material=vec4(0);axis=vec2(0,-1);p=vec2(0);
 gl_Position=vec4(-2,-2,0,1);
 if(uRibbonEntry){
   // Each print has already struck the bath once. The surface current
   // turns down at its own inlet. Subsequent parcels feed that same neck
   // through the volume pass and disturb the water through the ripple pass.
   if(draw!=2 || gl_InstanceID==0 || gl_InstanceID>${PLUME_COUNT} || P<=clock.z)return;
   below=inkWaterEntry(uCameraP);
   if(below>=1.)return;
   int drop=gl_InstanceID-1;
   float aspect=uSize.x/uSize.y;
   vec4 cam=waterCamera(uCameraP);
   vec4 flow=plumeFlowParams(drop,P,aspect);
   vec2 mouth=tankPoint(vec3(outlet.x,0.,outlet.y),cam,aspect).xy;
   // The submerged core takes over within the first few radii. Sample
   // its curved centreline there, keeping the feeding end on the surface
   // as the camera crosses the waterline.
   float depth=.142*(1.-exp(-flow.z/.142));
   vec2 shaft=plumeFlowFrame(depth,drop,flow,aspect).xy;
   vec2 tip=tankPoint(vec3(shaft.x,depth,shaft.y),cam,aspect).xy;
   float radius=outlet.w*tankScale(cam)/tankW(outlet.y,cam);
   axis=(tip-mouth)*scale/radius;
   // Match the bend at the shoulder as well as at the tip. The two
   // incoming folds turn on the same clock as the growing jet below.
   vec2 mid=plumeFlowFrame(.5*depth,drop,flow,aspect).xy;
   vec2 shoulder=tankPoint(vec3(mid.x,.5*depth,mid.y),cam,aspect).xy;
   float turn=plumeRollClock(drop,P,0.);
   life=vec4((shoulder.x-mouth.x)*scale.x/radius-.5*axis.x,
             plumePressure(drop,turn,-1.),turn,flow.x);
   material=vec4(clock.w,radius*min(uSize.x,uSize.y),pore.z,outlet.w);
   p=mix(vec2(-2.6+min(0.,axis.x),axis.y-.4),vec2(2.6+max(0.,axis.x),.65),uv);
   gl_Position=vec4(2.*umReceiver(mouth+p*radius/scale)-1.,0.,1.);
   return;
 }
 if(gl_InstanceID==0){
   if(draw!=0 || uCameraP>=.525)return;
   part=0;p=vec2(uv.x,mix(.934,1.,uv.y));
   material=vec4(uCameraP,uSize.y,scale.x,scale.y);
   gl_Position=vec4(2.*p-1.,0,1);return;
 }
 float dt=clock.z-clock.y,age=P-clock.y;
 if(P<=clock.x || P>=clock.z+.067)return;
 float f=clamp(age/dt,0.,1.),past=P-clock.z,aspect=uSize.x/uSize.y;
 float fed=smoothstep(clock.x,clock.y,P);
 vec4 cam=waterCamera(uCameraP);
 vec2 nozzle=tankPoint(vec3(pore.x,-outlet.z,pore.y),cam,aspect).xy;
 vec2 root=vec2(nozzle.x,filterEdge(nozzle.x,uCameraP)+.0045);
 vec2 contact=tankPoint(vec3(outlet.x,0.,outlet.y),cam,aspect).xy;
 // Pinch direction follows the oblique image of the tank's gravity vector.
 axis=normalize(vec2(clamp((contact.x-root.x)*scale.x*.7,-.18,.18),-1.));
 // The neck grows under load, then thins quickly. Airborne pigment keeps its
 // release velocity and relaxes toward a sphere with a damped capillary mode.
 float reach=.22+2.56*fed;
 vec3 falling=vec3(mix(pore.x,outlet.x,f),-outlet.z*(1.-f*f),mix(pore.y,outlet.y,f*f));
 vec2 air=tankPoint(falling,cam,aspect).xy+(1.-f*f)*(root-nozzle+axis*reach*outlet.w/scale);
 vec2 pivot=vec2(0),lo=vec2(-1),hi=vec2(1);
 life=vec4(fed,age,f,past);
 material=vec4(clock.w,outlet.w*min(uSize.x,uSize.y),pore.z,outlet.w);
 if(draw==0){
   if(age>=.030)return;
   pivot=root;
   lo=vec2(-2.9,-5.);hi=vec2(2.9,3.25);
 }else if(draw==1){
   // Contact transfers the whole charge to the plunging pigment. A solid
   // airborne bead never follows it below the free surface.
   if(age<0. || past>=0.)return;
   below=smoothstep(.55,.92,cam.w);
   pivot=air;
   lo=vec2(-1.47,-1.73);hi=-lo;
 }else{
   if(f<.60 || past>=.067)return;
   // Mirror the approaching drop about the contact plane. The contact
   // dimple, crown and submerged wake inherit exactly the same point.
   pivot=contact;
   lo=vec2(-3.5,-6.8);hi=vec2(3.5,2.9);
   // (Once the camera is under the surface the entry is seen from below, hanging from the waterline:
   // ink-impact's fourth look.)
   below=smoothstep(.55,.85,cam.w);
   pivot.y=mix(pivot.y,min(pivot.y,cam.x-.5*cam.y),below);
 }
 p=mix(lo,hi,uv);
 gl_Position=vec4(2.*(pivot+p*outlet.w/scale)-1.,0.,1.);
}`;
export const INK_IMPACT_FRAGMENT=/* glsl */`#version 300 es
precision highp float;
in vec2 p;
flat in vec4 life,material;
flat in vec2 axis;
flat in int part;
flat in float below;
uniform vec2 uSize;
uniform float uCameraP;
uniform sampler2D uBathRoom;
uniform bool uRibbonEntry;
out vec4 o;
${filter}
const vec3 blackPaint=vec3(.023,.014,.021),ivoryPaint=vec3(.85,.827,.759);
float unite(float a,float b,float k){
 float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;
}
vec3 lacquer(vec3 n,float white,float seed){
 vec3 r=reflect(vec3(0,0,-1),n);
 float grazing=pow(1.-max(n.z,0.),4.);
 vec2 L=(r.xy-vec2(-.43,.59))*vec2(3.3,6.4);
 float sky=exp(-dot(L,L));
 // A long softbox wraps one shoulder. Its smaller reflection stays on the
 // far return of the belly, separated from the brighter shoulder.
 float stroke=r.x+.56+.16*r.y*r.y-.025*r.y;
 float reflection=exp(-stroke*stroke*108.)*smoothstep(-.18,.22,r.y)*(1.-smoothstep(.68,.96,r.y));
 float strip=exp(-pow((r.y+.32+.18*r.x)*14.,2.))*smoothstep(.38,.79,r.x);
 vec3 body=mix(blackPaint,ivoryPaint*(.58+.23*n.y+.17*n.z),white);
 body+=vec3(.30,.058,.036)*(.12+.88*grazing)*(.50+.50*r.x);
 vec2 roomUV=vec2(.5+.37*atan(r.x,max(.13,r.z))+(gl_FragCoord.x/uSize.x-.5)*.17,.54-.40*r.y);
 vec3 room=textureLod(uBathRoom,clamp(roomUV,vec2(.004),vec2(.996)),1.7).rgb;
 float grazingRoom=.065+.35*pow(1.-max(0.,n.z),2.)+.08*sky;
 body+=room*(.53+.47*room)*grazingRoom*(1.-.30*white);
 return body+vec3(.81,.78,.71)*(.50*sky+.53*reflection+.27*strip)+grazing*vec3(.24,.15,.14);
}
vec4 wetLip(vec2 uv){
 float P=material.x,x=uv.x,y=uv.y;
 vec4 pores=poreSpan(x);
 float thick=filletDepth(x,P,pores),edge=1.-thick+.115*smoothstep(.405,.516,P);
 float h=(y-edge)/max(.0003,thick);
 float aa=1./material.y;
 float coverage=smoothstep(-aa,aa,y-edge)*smoothstep(.0,.013,P)*(1.-smoothstep(.416,.50,P));
 if(coverage<=.002)discard;
 // Black and ivory run through the same continuous sheet. Laminae bend
 // toward local drainage, with a thin grazing highlight on the wet hem.
 float bend=sin(13.4*x+.76*sin(6.8*x)-P*2.7);
 float grain=sin(38.*x+1.15*bend+.22*h);
 float u=clamp((x-pores.x)/max(.0001,pores.y-pores.x),0.,1.);
 float t=u+sin(3.14159*u)*(.095*sin(3.*h+bend+P*3.)+.054*grain+.05*h);
 float shape=smoothstep(.24,.77,t);
 float ivory=mix(step(0.,pores.z),step(0.,pores.w),shape);
 float ribbons=exp(-15.*abs(t-.44-.10*sin(3.4*h+bend)))+.46*exp(-19.*abs(t-.65+.07*sin(4.5*h+grain)));
 ivory=mix(ivory,1.-ivory,.24*ribbons*sin(3.14159*u));
 float curved=clamp(h/.65,0.,1.);
 vec3 n=normalize(vec3(.20*cos(28.*x+grain),-(1.-curved)*(1.-curved),.17+curved));
 vec3 col=lacquer(n,ivory,0.);
 float clearLip=exp(-abs(y-edge-.0018)*material.y*.68);
 float crease=exp(-abs(h-.36-.12*bend)*15.);
 col+=vec3(.35,.29,.25)*clearLip*(.39+.61*max(.0,grain));
 col*=1.-.18*crease;
 col*=1.-.30*smoothstep(.60,1.26,h);
 return vec4(col*coverage,coverage);
}
// At contact the paint entrains water and becomes a downward, folded plume.
// There is no submerged lacquered bead. A short silver cavity marks the
// surface crossing while the absorbing core stretches into curling mist.
vec4 entryFromBelow(float white,float aa,float past,float seed){
 float t=clamp(past/.067,0.,1.),go=1.-smoothstep(.52,1.,t);
 if(past<0.)return vec4(0);
 float front=.45+5.2*(1.-exp(-4.2*t)),depth=-p.y;
 float v=clamp(depth/front,0.,1.25);
 float cap=exp(-pow((v-.78)/.19,2.));
 float bend=(.15*sin(6.5*v-7.*t+seed)+.12*sin(11.*v+seed))*v;
 float width=.12+.30*v+.50*cap;
 float across=(p.x-bend)/width;
 float extent=smoothstep(-.09,.12,depth)*(1.-smoothstep(.90,1.13,v));
 float folds=.65+.35*cos(5.8*v+2.4*across-8.*t+seed);
 float density=exp(-2.6*across*across)*extent*(.34+.66*cap)*folds;
 // Two counter-rolling skirts peel off the dense core. Their shoulders
 // dissolve into thin filaments, already moving down at first contact.
 for(int k=0;k<2;k++){
   float side=k==0?-1.:1.,turn=6.3*v-5.4*t+seed+.8*float(k);
   float rail=bend+side*(.18+.90*cap)*(1.+.26*sin(turn));
   float skirt=exp(-pow((p.x-rail)/(.09+.17*v),2.))*extent;
   density+=skirt*(.12+.34*cap)*(.65+.35*cos(turn+v*4.));
 }
 float fog=exp(-pow((p.x-bend)/(.45+.73*v),2.))*extent*(.08+.13*cap);
 float alpha=(1.-exp(-2.2*density-fog))*go;
 // From underwater the volume already carries this drop down the shaft.
 // Keep only the brief disturbance within a drop radius of the interface,
 // where the closing cavity meets the new inlet.
 float mouth=(1.-smoothstep(.18,1.52,depth))*(1.-smoothstep(.12,.50,t));
 alpha*=mix(1.,mouth,below);
 vec3 ink=mix(vec3(.022,.014,.021),vec3(.79,.77,.71),white);
 float foldLight=pow(max(0.,sin(5.8*v+2.4*across-8.*t+seed)),5.)*exp(-abs(across)*1.3);
 ink+=vec3(.34,.31,.28)*foldLight*.15;
 // The bright rim belongs to the entry cavity, and closes before the
 // mist finishes entraining. It never encloses a surviving paint sphere.
 vec2 cavity=(p-vec2(.035*sin(seed),-.18-.36*t))/vec2(.56,.19+.22*t);
 float rim=exp(-pow((length(cavity)-1.)/(.11+aa),2.))*(1.-smoothstep(.15,.48,t))*.22;
 return vec4(ink*alpha+vec3(.75,.75,.72)*rim*(1.-alpha),alpha+rim*(1.-alpha));
}
// A folded tongue of the same pigment spans the short optical path
// between the surface film and the refracted column. Its width contracts
// below the interface and its light cools as the camera moves under it.
vec4 ribbonInlet(float white,float aa,float past,float seed){
 float depth=-p.y,span=max(.01,-axis.y),v=clamp(depth/span,0.,1.);
 float turn=seed-3.7*life.z+6.2*v;
 float shoulder=exp(-2.9*abs(depth));
 float fan=4.*v*(1.-v);
 float x=p.x-axis.x*v-fan*(life.x+.093*sin(turn));
 float width=(.39+.48*shoulder+.09*sin(turn+1.7*x)+.14*v)*(1.+.22*life.y);
 float across=x/(width+aa);
 float pleat=.5+.5*cos(5.2*across+turn+.54*sin(2.8*across-turn));
 float fold=abs(across)-1.06-.24*fan*sin(turn+.95*across);
 float density=exp(-1.67*across*across)*(.64+.62*pleat);
 density+=.37*exp(-3.4*abs(fold))*(.34+.66*pleat);
 float extent=smoothstep(-.38-aa,.04,depth)*(1.-smoothstep(.34*span,span+aa,depth));
 float wet=smoothstep(0.,.010,past)*(1.-below*below);
 float alpha=wet*extent*(1.-exp(-density*(1.04+.67*shoulder)));
 vec3 carbon=mix(vec3(.026,.032,.038),vec3(.031,.075,.108),below);
 vec3 ivory=mix(vec3(.87,.84,.77),vec3(.65,.81,.88),below);
 vec3 ink=mix(carbon,ivory,white)*(.77+.26*pleat);
 ink+=vec3(.12,.17,.19)*pleat*pleat*(shoulder+.42*fan);
 return vec4(ink*alpha,alpha);
}
void main(){
 if(part==0){o=wetLip(p);return;}
 float white=material.x,rad=material.y,seed=material.z;
 float fed=life.x,age=life.y,f=life.z,past=life.w;
 float aa=clamp(.78/rad,.012,.55),alpha=0.;
 vec3 col=vec3(0);
 if(uRibbonEntry){
   o=ribbonInlet(white,aa,past,seed);
   if(o.a<.002)discard;
   return;
 }
 if(part==3 && below>0.){
   vec4 e=entryFromBelow(white,aa,past,seed)*below;
   if(below>.999){o=e;if(o.a<.002)discard;return;}
   o=e;
 }
 if(part==3){
   // Before impact the reflected silhouette and its glint tighten under the
   // approaching belly. After crossing, a raised wet collar falls back.
   float pre=smoothstep(.59,.98,f)*(1.-smoothstep(-.004,.007,past));
   vec2 echo=(p+vec2(.25*(1.-f),.22+2.48*(1.-f)))/vec2(.93,.42);
   float mirror=(1.-smoothstep(.36,1.52,dot(echo,echo)))*pre*.37;
   float t=clamp(past/.032,0.,1.),slip=smoothstep(-.002,.003,past);
   float crownR=.50+2.5*t;
   vec2 rim=vec2(p.x,p.y/.42);
   float theta=atan(rim.y,rim.x+.00001);
   float fingers=pow(.5+.5*cos(7.*theta+1.2*sin(2.*theta)+seed),3.);
   float rimD=abs(length(rim)-crownR-.11*fingers*(1.-t));
   float lip=exp(-rimD*rimD/max(aa*aa,.034))*slip*(1.-smoothstep(.30,1.,t));
   float eject=sin(3.14159*t);
   float tooth=exp(-pow((length(vec2(p.x,(p.y-.46*fingers*eject)/.42))-crownR)/(.14+aa),2.))
      *fingers*eject*slip;
   float hollow=exp(-dot(rim,rim)/(.34+2.1*t))*slip*(1.-t);
   // The same plunging mist is visible through the dimple from above.
   // Its depth and curling skirt agree with the underwater entry.
   vec4 plunge=entryFromBelow(white,aa,past,seed)*.24;
   col=mix(vec3(.048,.021,.025),vec3(.65,.56,.51),white);
   alpha=mirror+.32*hollow;
   vec3 light=vec3(.81,.72,.64)*(.56+.44*max(0.,-rim.x/max(.0001,length(rim))));
   float shine=clamp(.57*lip+.40*tooth,0.,.87);
   vec4 crown=vec4(col*alpha*(1.-shine)+light*shine,alpha*(1.-shine)+shine);
   crown=plunge+crown*(1.-plunge.a);
   o=below>0.?o+crown*(1.-o.a):crown;
   if(o.a<.002)discard;
   return;
 }
 vec2 lateral=vec2(-axis.y,axis.x);
 vec2 q=vec2(dot(p,lateral),dot(p,axis));
 float radius=pow(max(.00001,fed),1./3.);
 float d=5.,bulb=5.;
 vec2 b=vec2(0);float roundness=1.;
 if(part==1){
   float retract=smoothstep(0.,.021,age);
   float reach=mix(.22+2.56*fed,.20,retract);
   float height=clamp(q.y/reach,0.,1.);
   // A viscous thread tapers roughly linearly in the last interval of its
   // life. After separation the upper remnant springs back into the film.
   float pinch=clamp(-age/.016,0.,1.);
   float throat=(.32*pow(2.*abs(height-.57),1.55)+.26*pinch+.012)*radius*(1.-.70*retract);
   vec2 neck=vec2(q.x,q.y-clamp(q.y,-.42,reach));
   float filament=length(neck)-throat;
   // The feed spreads upstream into the film. Its wet shoulders taper
   // continuously into the neck and retain a little paint after release.
   float above=max(0.,-q.y),bend=.17*sin(above*1.9+seed)*above;
   float spread=((.18+.91*exp(-max(0.,q.y+.15)*2.8))*(.25+.75*radius)+.39*above)*(1.-.20*retract);
   float feed=max(abs(q.x-bend)-spread,q.y-1.02*radius);
   d=unite(filament,feed,.24);
   if(age<0.){
     roundness=1.+(.25+7.2*material.w)*fed;
     b=vec2(q.x*sqrt(roundness),(q.y-reach)/roundness);
     // The upper shoulder stretches while the lower hemisphere stays round.
     b.x*=1.+.22*max(0.,-b.y);
     bulb=length(b)-radius;
     d=unite(d,bulb,.12+.06*pinch);
   }
 }else{
   // Viscous-capillary relaxation time scales with radius. Bigger beads
   // retain a long shoulder during their fall; small pearls recover early.
   float stretch=.25+7.2*material.w;
   float relax=exp(-f*(.056/(.007+material.w)));
   roundness=1.+stretch*relax*(.66+.34*cos(3.4*f))+.069*sin(3.14159*f);
   b=vec2(q.x*sqrt(roundness),q.y/roundness);
   b.x*=1.+.22*max(0.,-b.y)*relax;
   bulb=length(b)-1.;d=bulb;
 }
 alpha=1.-smoothstep(-aa,aa,d);
 if(part==2 && past>=0.)discard;
 // From below at a grazing angle, the silver underside reflects almost
 // all of the room. Airborne ink is visible through the remaining light.
 if(part==2)alpha*=mix(1.,.18,below);
 if(alpha<.002)discard;
 vec2 edgeNormal=normalize(vec2(dFdx(d),dFdy(d))+vec2(.00001));
 float slope=exp(-max(0.,-d)*2.25);
 vec3 n=normalize(vec3(edgeNormal*slope,sqrt(max(.001,1.-slope*slope))));
 if(bulb<d+.012){
   vec2 face=(b.x*lateral+b.y*axis)/max(.001,radius);
   n=normalize(vec3(face,sqrt(max(.001,1.-dot(face,face)))));
 }
 if(part==1){
   vec2 screen=gl_FragCoord.xy/uSize;
   float above=(screen.y-filterEdge(screen.x,uCameraP))*uSize.y/rad;
   // Inside the common wet rim, the pore's own pigment fans gradually
   // through the laminae instead of forming a circular collar.
   float shoulder=smoothstep(-.35,.75,above);
   vec3 sheet=normalize(vec3(.13*sin(q.x*2.+seed),-.80,.34+.3*max(0.,above)));
   n=normalize(mix(n,sheet,shoulder*.81));
   alpha*=(1.-smoothstep(-.06,2.54,above))*smoothstep(0.,.065,fed)*(1.-smoothstep(.016,.030,age));
   if(alpha<.002)discard;
 }
 col=lacquer(n,white,seed);
 o=vec4(col*alpha,alpha);
}`;

export const INK_RIPPLE_VERTEX=/* glsl */`#version 300 es
precision highp float;
uniform vec2 uSize;uniform float uProgress,uCameraP;

${TANK_GLSL}
${attributes}
out vec2 plane;
flat out vec3 wave;
void main(){
 vec4 cam=waterCamera(uCameraP);
 float age=uProgress-clock.z,extent=.016+1.64*max(0.,age);
 plane=(corner(int(vertexNumber))*2.-1.)*extent;
 float aspect=uSize.x/uSize.y;
 float z=outlet.y+.66*plane.y,w=tankW(z,cam);
 vec2 pt=tankPoint(vec3(outlet.x+plane.x/aspect,0.,z),cam,aspect).xy;
 // Retain clip W so interpolated wave coordinates lie on the water plane.
 gl_Position=vec4((2.*pt-1.)*w,0.,w);wave=vec3(age,outlet.w,pore.z);
 if(gl_InstanceID==0 || age<0. || age>.245)gl_Position=vec4(-2,-2,0,1);
}`;
export const INK_RIPPLE_FRAGMENT=/* glsl */`#version 300 es
precision highp float;
in vec2 plane;flat in vec3 wave;out vec4 o;
void main(){
 float r=length(plane),age=wave.x,signal=0.;
 // At these short wavelengths, capillary and gravity waves separate after the
 // same impulse. The diminishing circular packets refract whatever is below.
 for(int j=0;j<3;j++){
   float k=110.+float(j)*61.,g=75.,cap=.0017;
   float omega=sqrt(g*k+cap*k*k*k),cg=(g+3.*cap*k*k)/(2.*omega);
   float sigma=.013+.084*age,front=(r-cg*age)/sigma;
   signal+=exp(-.5*front*front)*cos(k*r-omega*age)*(.41-.083*float(j));
 }
 signal*=.75*sqrt(wave.y/(wave.y+r))*exp(-11.*age)*smoothstep(0.,.004,age)*(1.-smoothstep(.18,.245,age));
 vec2 grad=plane/max(.0001,r)*signal;
 o=vec4(max(grad.x,0.),max(-grad.x,0.),max(grad.y,0.),max(-grad.y,0.));
}`;
