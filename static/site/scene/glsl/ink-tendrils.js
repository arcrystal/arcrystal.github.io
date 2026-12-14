import { INK_SCULPTURE_GLSL } from '../ink-sculpture.js';
import { PLUMES, PLUME_MIN_ASPECT, TANK_GLSL, INK_PLUME_VORTEX_GLSL } from '../ink-tank.js';
import { CLOUD_INTAKE_GLSL, CLOUD_GATHER_END } from '../ink-material-config.js';

// The foremost drops cast a large outer scroll, a returning sheet and
// smaller rolls in their wake. Distant drops lose the finer sheets to
// depth. Each record holds source, side of the jet, reach and phase.
const ribbons=PLUMES.flatMap(({id,seed,z})=>{
  const side=id%3===0?-1:1;
  const reach=id===0?1.08:id===1?.99:id<4?.86:.65+.18*Math.sin(1.3*seed);
  const rolls=[[id,side,reach,seed]];
  if(id<10)rolls.push([id,-side,reach*.86,seed+2.47]);
  if(id<4)rolls.push([id,side,.58,seed+4.26]);
  if(id<2)rolls.push([id,-side,.63,seed+5.8]);
  return rolls.map((roll,i)=>({roll,depth:z+.047*i}));
}).sort((a,b)=>a.depth-b.depth).map(s=>s.roll);
const along=52,across=8;
export const TENDRIL_COUNT=ribbons.length*across, INTAKE_COUNT=96*across;
export const TENDRIL_VERTICES=(along+1)*2;

export const INK_TENDRIL_VS=/*glsl*/`#version 300 es
precision highp float;
precision highp int;
uniform vec4 uCam,uCloudIntakes[32];
uniform float uAspect,uMaterialP,uJetDrift,uBloomP,uFilmHeight;
uniform sampler2D uSites;
uniform highp sampler3D uInkEddies;
uniform vec4 uIntake[32]; // received mass, wet turn, seed, ivory
uniform vec2 uGrowth[32]; // local progress, piece type
${INK_SCULPTURE_GLSL}
${TANK_GLSL}
${INK_PLUME_VORTEX_GLSL}
${CLOUD_INTAKE_GLSL}
const vec4 ribbons[${ribbons.length}]=vec4[${ribbons.length}](${ribbons.map(row=>'vec4('+row.map(x=>x.toFixed(6)).join(',')+')').join(',')});
out vec4 vSurface;
out float vDepth;
out vec2 vCloth;
out float vAcross,vAlong,vDensity,vFold,vRay;
flat out float vWhite;

// Thin curls can be narrower than a pixel. Carry the sheet's own tangent
// frame and projected half-width across a triangle, so its highlights and
// texture filtering stay attached even when it crosses a pixel boundary.
void shadePly(vec3 normal,float radius,float depth){
 normal*=inversesqrt(max(dot(normal,normal),.000001));
 float projected=uFilmHeight*radius*(.42+.58*abs(normal.z));
 vSurface=vec4(normal,max(0.,log2(160./max(.5,projected))));
 vDepth=depth;
}

// Roll a thin sheet over an oblique toroidal lip. Travel slows towards
// the centre of its eddy, pulling a long outer skirt into a tight second
// turn. Vary depth, pitch and phase across the sheet, leaving gaps where
// a narrow backlit edge lifts from the face of the underlying cloud.
vec3 scrollPly(float s,float v,float seed,float turn,float reach,float side,out vec3 normal,out float width){
 float tide=.35*turn+seed;
 float luff=sin(.68*turn-1.2*seed);
 float wave=9.6*s-.55*turn+seed;
 float sweep=8.26+1.67*sin(1.71*seed)+1.15*luff+.75*v;
 float a=2.94+.27*sin(tide)-sweep*s;
 float pitch=1.43+.28*sin(2.33*seed);
 float radius=exp(-pitch*s);
 vec2 ray=vec2(cos(a),sin(a));
 vec2 axes=vec2(.91+.12*luff,.74+.16*cos(seed));
 float rise=.30+.13*sin(seed+1.1)+.21*sin(tide);
 float depth=.48+.32*sin(seed*.75);
 vec3 hub=vec3(.896+.127*cos(tide),-.17,depth);
 vec3 center=hub+vec3(axes*radius*ray,.22*sin(a+seed));
 center.y-=s*rise;
 center.z+=.28*sin(4.8*s+tide)+.17*ray.x;
 vec2 velocity=axes*radius*(sweep*vec2(ray.y,-ray.x)-pitch*ray);
 vec3 tangent=normalize(vec3(velocity.x,velocity.y-rise,1.344*cos(4.8*s+tide)+sweep*(.17*ray.y-.22*cos(a+seed))));
 vec3 outwards=normalize(vec3(-tangent.y,tangent.x,0.));
 vec3 axle=cross(tangent,outwards);
 // A crimp travels out into the margin and is stretched into tiny hooks.
 float knot=sin(wave+1.25*v+.77*cos(2.15*wave+v));
 float tip=smoothstep(.47,.94,s);
 float flare=sin(1.73*a+.85*turn+seed);
 float cant=.71*sin(1.4*a+.29*turn+seed)+.52*flare;
 width=(.347+.116*sin(wave)+.082*flare)*(1.-.63*tip);
 float fan=v*width;
 float cup=.55*width*(1.-v*v)*cos(1.5*a+seed);
 float lip=.085*sin(16.8*s-.73*turn+seed)+.074*knot;
 center+=outwards*(fan*cos(cant)+cup+lip)+axle*(fan*sin(cant)+.08*knot+.15*v);
 center.x+=.14*sin(tide)*center.y+.06*knot*s;
 center.y+=.085*sin(1.24*wave+.6*v)+.12*luff*ray.x;
 // A second, smaller current shears the lifting margin into rolling
 // tongues. Sample it before projection so the wisps curl in depth.
 vec3 field=vec3(.98*s-.047*turn,.32*v+.087*ray.x,.136*cos(tide))+seed;
 vec3 delta=textureLod(uInkEddies,field,.68).rgb-.5;
 vec3 back=textureLod(uInkEddies,2.61*field+.17*delta,1.25).rgb-.5;
 center+=(.36*delta+.18*back)*(.53+.67*abs(v)+.29*tip);
 vec3 across=outwards*(cos(cant)-1.1*v*cos(1.5*a+seed))+axle*(sin(cant)+.15/width);
 normal=cross(tangent,across)+.39*delta;
 center.x*=side;normal.x*=side;
 // Smaller shed eddies run over the front of the advancing nose.
 float shed=1.-smoothstep(.58,.83,reach);
 center=reach*center+vec3(side*.21,.036+.20*cos(seed),.56)*shed;
 width*=reach;
 return center;
}

// A moving receiver draws two streams from a plume. Start with a rolled
// crest and let its tail catch up a little later. Once the crest lands it
// bends round the receiver, and the trailing ink winds onto the same form.
void wakePly(int branch,float span,float v){
 int id=branch/2;
 vec4 site=uCloudIntakes[branch];
 float start=site.w;
 float age=(uMaterialP-start+.037)/.148;
 if(age<=0. || age>=1.){gl_Position=vec4(3,3,3,1);return;}
 float seed=inkJetSource[id].z+float(branch%2)*2.41;
 vec4 params=plumeFlowParams(id,uMaterialP,uAspect),pose=plumeLipPose(id,params,uAspect);
 float top=float(branch%2==0);
 float metric=max(1.,uAspect);
 vec3 source=vec3(pose.x,params.w*(1.-.42*top),pose.y);
 float turn=plumeRollClock(id,uMaterialP,uJetDrift);
 float head=smoothstep(0.,.64,age),tail=smoothstep(.21,1.,age);
 float t=mix(tail,head,span);
 float wake=sin(3.141593*age);
 float twist=seed+.62*turn-6.9*t+1.2*sin(5.*t+seed);
 float flutter=sin(11.3*t-.38*turn+1.93*v);
 float coil=twist+.22*v+.37*flutter;
 vec3 p=intakeArc(source,site.xyz,t,inkJetSource[id].z+1.7*top,metric);
 float r=mix(.64*params.y,.034,t)*(.81+.28*flutter);
 float curl=.15+.66*t;
 vec3 spiral=vec3(cos(coil),sin(coil),sin(1.4*coil+seed));
 float halfWidth=(.028+.31*params.y)*(.73+.24*sin(8.7*t+seed))*(1.-.63*t);
 float width=halfWidth*v;
 vec3 edge=vec3(-spiral.y,spiral.x,cos(coil));
 vec3 sweep=textureLod(uInkEddies,vec3(.93*t-.038*turn,.27*v,age)+seed,1.).rgb-.5;
 vec3 shift=r*spiral+width*(edge+.83*sweep)+curl*.026*sin(4.*coil)*spiral;
 p+=shift/vec3(metric,1,1);
 vec3 screen=tankPoint(p,uCam,uAspect);
 gl_Position=vec4(screen.xy*2.-1.,1.-2.*screen.z,1.);
 vec3 tangent=(site.xyz-source)*vec3(metric,1,1)-6.9*r*edge;
 shadePly(cross(tangent,edge),halfWidth,p.z);
 vWhite=float(id%2);vAcross=v;vAlong=span;vFold=flutter;
 float line=.5+.5*sin(9.5*t-.83*turn+seed);
 vRay=wake*line*line;
 vDensity=wake*wake*smoothstep(.0,.31,span)*(.80+.37*sin(seed+4.4*span)+.33*line);
 vCloth=vec2(.78*t-.076*turn+.098*flutter,.24*v+.08*sin(coil))+seed;
}
// A tapering intake catches the moving edge of the sculpture. Its first
// turn follows the same pitch and hand as the parcel order in the worker.
// Further out, water draws the unbound end up and around a second eddy.
void intakeFold(int id,float span,float v,float loose){
 vec4 flow=uIntake[id];
 float mass=flow.x,age=uGrowth[id].x;
 if(age<-.11 || mass>.999 || age>=1.){gl_Position=vec4(3,3,3,1);return;}
 vec4 site=texelFetch(uSites,ivec2(id,0),0);
 vec4 pose=texelFetch(uSites,ivec2(id,1),0);
 float seed=flow.z,hand=sculptureHand(seed);
 float beat=flow.y+seed,turn=2.*beat+seed;
 // The foot takes the first dense wash, the narrow neck goes by quickly,
 // then the crest opens. Keep the last thread attached as the crown sets.
 float h=clamp((mix(age,mass,.30)-.181)/.675,0.,1.);
 float angle=sculptureAngle(seed,h)-pose.y;
 float paint=smoothstep(.0,.42,span),slack=span*span;
 float plume=1.-smoothstep(.48,1.,mass);
 float tip=smoothstep(.52,1.,span);
 float lag=loose*(.77+.33*sin(beat));
 float billow=sin(8.7*span+turn+.41*v-lag);
 float lift=.36*sin(beat+span*4.3)+.64*cos(8.1*span+2.*beat);
 float spread=(.84+.16*sin(seed+beat))*(1.-.36*mass);
 float swing=span*(6.36+1.58*cos(seed)+.48*lift);
 float a=angle-hand*(swing+lag+.29*paint*billow)+paint*.56*sin(turn+span*3.);
 float foot=1.-smoothstep(.055,.31,h);
 float head=smoothstep(.48,.71,h)*(1.-smoothstep(.84,1.,h));
 float knight=float(uGrowth[id].y==3.);
 float waist=.158+.183*foot+.101*head+.046*knight;
 float r=waist+paint*(.077+.064*lift)+spread*slack*(.19+.23*loose+.22*plume);
 float y=(h-.5)*pose.x+span*(.14+.23*plume-h*.28)+paint*(.083*billow+.127*lift)+loose*.079*paint;
 // Thin films peel off the thick edge and stream back into the wake.
 // Drift in the rotating frame so the same glints follow each wrinkle.
 vec3 sampleAt=vec3(.91*span+.064*turn,.16*v+.27*loose,.13*sin(beat))+seed;
 vec3 current=textureLod(uInkEddies,sampleAt,.75).xyz-.5;
 float cant=4.6*span+.68*lift+beat;
 // Shear the fringe while leaving the internal spine intact.
 vec3 jets=textureLod(uInkEddies,2.7*sampleAt+.29*current,1.15).gbr-.5;
 float halfWidth=mix(.136,.081,loose)*(.72+.32*paint+.28*billow)*(1.-.74*tip);
 float width=halfWidth*v;
 r+=width*sin(cant);
 vec2 radial=vec2(cos(a),sin(a));
 vec3 q=vec3(r*radial.x,y+width*cos(cant),r*radial.y);
 q+=(current+.47*jets)*paint*(.09+.21*span);
 // The dense end sits inside the rising skin. The loose tail moves
 // through depth, in front of the body for only part of each orbit.
 q.xz*=.61+.39*smoothstep(.0,.16,span);
 mat2 lean=mat2(cos(pose.z),-sin(pose.z),sin(pose.z),cos(pose.z));
 q.xy=lean*q.xy;
 float distance=-dot(q.yz,vec2(sin(.28),cos(.28)));
 vec2 slope=(site.xy-.5)*vec2(.19,.12);
 vec2 local=vec2(q.x,q.y*cos(.28)-q.z*sin(.28));
 vec2 offset=(local-slope*distance)*(5./(5.+distance))*site.w/pose.x;
 vec2 uv=site.xy+offset*vec2(1./max(1.,uAspect),min(1.,uAspect));
 float depth=site.z-.021*distance;
 gl_Position=vec4(uv*2.-1.,1.-2.*depth,1.);
 vec3 along=hand*vec3(radial.y,0.,-radial.x)*r*6.5+vec3(0.,.21+.6*lift,0.);
 vec3 across=vec3(radial.x*sin(cant),cos(cant),radial.y*sin(cant));
 vec3 normal=cross(along,across);
 normal.xy=lean*normal.xy;
 normal.yz=mat2(cos(.28),sin(.28),-sin(.28),cos(.28))*normal.yz;
 normal.y=-normal.y;
 shadePly(normal,halfWidth*site.w/pose.x*min(1.,uAspect),depth);
 vAcross=v;vAlong=span;vWhite=flow.w;vFold=billow;
 float wet=smoothstep(-.11,.17,age)*(1.-smoothstep(.70,.989,mass));
 float racing=.5+.5*cos(9.*span+turn+12.*mass);
 vDensity=wet*mix(1.48,.83,loose)*smoothstep(0.,.15,span)*(.55+.74*racing)*(1.-.64*tip);
 vRay=wet*(.31+.69*paint)*pow(racing,4.);
 vCloth=vec2(.82*span+.43*mass+.065*turn+.048*lift,.29*v+.069*billow)+seed+loose;
}
void main(){
 vRay=0.;
 int strip=gl_InstanceID/${across};
 float span=float(gl_VertexID/2)/${along}.;
 float v=-1.+2.*float(gl_InstanceID%${across} + gl_VertexID%2)/${across}.;
 if(strip>=${ribbons.length}+32){
  int arm=strip-${ribbons.length}-32;
  intakeFold(arm/2,span,v,float(arm%2));return;
 }
 if(strip>=${ribbons.length}){wakePly(strip-${ribbons.length},span,v);return;}
 if(uMaterialP>=${CLOUD_GATHER_END}){gl_Position=vec4(3.,3.,0.,1.);return;}
 vec4 record=ribbons[strip];int id=int(record.x);
 vec4 params=plumeFlowParams(id,uMaterialP,uAspect),pose=plumeLipPose(id,params,uAspect);
 if(id==0)params.y*=ridgeBloom(uBloomP);
 float seed=record.w,reach=record.z;
 vec4 upper=uCloudIntakes[2*id],lower=uCloudIntakes[2*id+1];
 vec2 pull=vec2(inkPull(upper.w,uMaterialP),inkPull(lower.w,uMaterialP));
 float opening=smoothstep(.048+.026*cos(seed),.264+.059*sin(seed)+.16*(1.-reach),params.x);
 float turn=plumeRollClock(id,uMaterialP,uJetDrift);
 float front=opening*(.94+.06*sin(.48*turn+seed))*(1.-smoothstep(.32,1.,pull.y));
 if(front<.003){gl_Position=vec4(3.,3.,0.,1.);return;}
 // A streak emerging from one face of the cap lags behind its neighbour.
 float s=span*front*(1.-.17*smoothstep(-.1,.72,v)*span);
 vec3 normal;float width;
 vec3 q=scrollPly(s,v,seed,turn,reach,record.y,normal,width);
 vec2 tilt=pose.zw*plumeHeadTilt(params.w,params);
 q=plumeTurnVector(q,tilt);normal=plumeTurnVector(normal,tilt);
 // Follow the same pressure wave as the bank underneath. The
 // leading edge lifts before the distal roll swings out above it.
 float surge=plumePressure(id,turn,1.52+4.6*s);
 float lift=plumePressure(id,turn,2.2+4.6*s);
 q.xz*=1.+.21*surge;
 q.y-=.30*lift*s+.12*surge;
 float metric=mix(max(${PLUME_MIN_ASPECT},uAspect),max(1.,uAspect),.5*(pull.x+pull.y));
 vec3 origin=vec3(pose.x,params.w,pose.y);
 vec3 cap=intakeArc(origin,lower.xyz,pull.y,inkJetSource[id].z,metric);
 float winding=(sin(inkJetSource[id].z)<0.?-1.:1.)*2.85*pull.y;
 mat2 wind=mat2(cos(winding),sin(winding),-sin(winding),cos(winding));
 q.xz=wind*q.xz;normal.xz=wind*normal.xz;
 float size=(1.-.79*pull.y)*params.y;
 vec3 tank=cap+q*size/vec3(metric,1,1);
 vec3 screen=tankPoint(tank,uCam,uAspect);
 gl_Position=vec4(screen.xy*2.-1.,1.-2.*screen.z,1.);
 shadePly(normal,width*size,tank.z);
 float label=s-.046*turn;
 vWhite=float(id%2);vAcross=v;vAlong=span;vFold=sin(12.6*label+seed);
 // A travelling edge of light rounds the outside, then breaks up
 // inside the scroll. Follow the roll in both directions of travel.
 float line=.56*lift+.22+.22*cos(8.4*s-.56*turn+seed+.67*vFold);
 vRay=line*line*(.64+.47*reach);
 vDensity=(.92+.57*line)*smoothstep(.04,.51,opening)*(1.-smoothstep(.4,.88,pull.y))
          *smoothstep(0.,.13,span)*(.43+.45*reach);
 vCloth=vec2(1.4*label+.071*v+.079*sin(7.1*s+.28*turn),.38*v+.14*sin(6.*s+seed))+vec2(.19,.31)*seed;
}`;

export const INK_TENDRIL_FS=/*glsl*/`#version 300 es
precision highp float;
in vec4 vSurface;
in float vDepth;
in vec2 vCloth;
in float vAcross,vAlong,vDensity,vFold,vRay;
flat in float vWhite;
uniform sampler2D uInkFolds;
out vec4 ink;
void main(){
 // Both studies travel with the same piece of dye. Footprint-filter the
 // smaller striations before they reach a pixel in the distant plumes.
 vec3 normal=vSurface.xyz;
 normal*=inversesqrt(max(dot(normal,normal),1.e-24));
 normal.xy*=2.*smoothstep(-.12,.12,normal.z)-1.;
 normal.z=abs(normal.z);
 float grazing=1.-smoothstep(.16,.79,normal.z);
 vec3 study=textureLod(uInkFolds,vCloth,vSurface.w).rgb-.5;
 vec2 grain=textureLod(uInkFolds,1.75*vCloth+.13*study.bg,vSurface.w+1.).gb-.5;
 float edge=abs(vAcross+.28*study.g+.13*grain.x);
 float margin=(1.-smoothstep(.21,1.,edge))*(1.-smoothstep(.71,.994,abs(vAcross)));
 float tip=1.-smoothstep(.53,1.,vAlong);
 // Fade fine veins with the projected width used for the fold texture.
 // Neighbouring fragment derivatives vary on the subpixel triangles at
 // a folded lip, even on an exact rewind to the same pose.
 float footprint=exp2(vSurface.w)*(1.67+.98*grazing)/160.;
 float fine=1.-smoothstep(.11,.50,footprint);
 margin*=1./(1.+3.7*footprint*footprint);
 float offset=.22*vFold+.57*study.b+.19*grain.x;
 float primary=vAcross+.20-offset,secondary=vAcross-.56-.43*study.g-.14*vFold;
 float warp=sin(12.*vCloth.y+2.83*vFold+.68*grain.x);
 float threads=.5+.5*fine*cos(22.*(vAcross-offset)+2.8*warp+3.91*grain.x);
 float layers=exp(-6.8*primary*primary)+.62*exp(-24.*secondary*secondary);
 float pocket=smoothstep(-.22,.18,study.g+.48*grain.x+.085*vFold);
 float lace=(.13+1.63*pocket*pocket)*(.73+.39*threads);
 float wash=(.13+.29*smoothstep(-.23,.21,study.b+.36*grain.x))*exp(-1.9*vAcross*vAcross);
 float tau=vDensity*margin*tip*(.62+.24*vFold)*(layers*lace+wash)*(1.-.36*grazing);
 float vein=exp(-65.*primary*primary)+.73*exp(-111.*secondary*secondary);
 float charge=vRay*mix(.18,vein,fine)*(.36+.64*pocket)*(.37+.63*threads);
 float coverage=1.-exp(-tau-1.11*vDensity*margin*tip*charge);
 if(coverage<.007)discard;
 float sideLight=.5+.5*dot(normal,vec3(-.73,-.38,.56));
 float silver=clamp(.11+.58*sideLight+.91*study.b+.24*grain.y+.12*(1.-pocket)+.11*grazing,0.,1.);
 vec3 carbon=mix(vec3(.008,.015,.048),vec3(.29,.425,.656),silver*silver);
 vec3 pearl=mix(vec3(.225,.347,.50),vec3(1.,.937,.849),silver);
 float shine=.41*threads*threads*grazing*(.2+.8*pocket);
 carbon+=vec3(.38,.56,.53)*shine;
 pearl+=vec3(.43,.56,.57)*shine;
 // Glancing light passes through the thin folds. Let it pick up
 // ultramarine on the dark side and warm nacre on the light side.
 carbon+=vec3(.163,.185,.409)*vRay*.52+vec3(.24,.58,.73)*charge;
 pearl+=vec3(.20,.16,.084)*vRay+vec3(.53,.55,.55)*charge;
 vec3 dye=mix(carbon,pearl,vWhite);
 dye=mix(dye,vec3(.14,.33,.39),.33*(1.-smoothstep(.06,.80,vDepth)));
 ink=vec4(dye*coverage,coverage);
}`;
