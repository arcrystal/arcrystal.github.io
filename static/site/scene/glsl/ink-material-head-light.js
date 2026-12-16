import { INK_RECEIVER_LENS } from './ink-pigment-resolve.js';
import { CLOUD_GATHER_GLSL,CLOUD_SPLIT_END } from '../ink-material-config.js';
import { INK_MUSHROOM } from './ink-mushroom.js';
import { INK_INTAKE_BOUNDS } from './ink-material-head.js';
import { TANK_GLSL } from '../ink-tank.js';
import { SWIM_DISTANCE_GLSL } from '../ink-swim.js';
import { INK_MATERIAL_OPTICS } from './ink-material-optics.js';
import { INK_MATERIAL_VOLUME_SAMPLING } from './ink-material-volume-sampling.js';
import { INK_SMOKE_FLOW } from './ink-material-smoke.js';
import { INK_MATERIAL_WATER_LIGHT } from './ink-material-water-light.js';

// Each bounded source volume contains only its share of the current parcels.
// Integrate their density and folded optical thickness along each ray. The
// absorption centroid supplies the softbox normal, shadow and fine detail.
// Optical detail has support only inside the transported pigment.
export const INK_MATERIAL_HEAD_FS=/*glsl*/`#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uHeads,uDepth,uFigures,uHeadMask;
uniform int uHeadCells,uMaskCells,uCapCells;
uniform bool uNoReceiver;
uniform float uAspect;
uniform vec4 uCam;
uniform vec2 uSize;
${INK_RECEIVER_LENS}
flat in int vDrop;
flat in vec3 vHeadCenter,vHeadHalf;
flat in float vHeadWhite,vHeadPhase;
flat in vec4 vHeadScreen,vCloud;
flat in vec4 vCloudPull;
flat in vec2 vCloudSpan;
flat in float vCloudMass,vCloudMetric;
in vec2 vTankUV;
layout(location=0)out vec4 rear;
layout(location=1)out vec4 front;
layout(location=2)out vec4 visibleFold;
${TANK_GLSL}
${INK_MATERIAL_OPTICS}
${INK_MATERIAL_VOLUME_SAMPLING}
${INK_MATERIAL_WATER_LIGHT}
${INK_SMOKE_FLOW}

float headDensity(vec3 p){
 return inkVolumeDensity(uHeads,uHeadCells,vDrop,p,vHeadCenter,vHeadHalf);
}
// The ray lattice samples the centers of the actual atlas slices.
float headRayDensity(vec3 p,int slice){
 vec2 q=(p.xy-vHeadCenter.xy)/(2.*vHeadHalf.xy)+.5;
 if(any(lessThan(q,vec2(0)))||any(greaterThan(q,vec2(1))))return 0.;
 // Shadows, membrane occlusion and the collecting core read the same density.
 float pitch=float(uHeadCells+2);
 vec2 at=vec2(vDrop,slice)*pitch+q*float(uHeadCells)+1.;
 return texture(uHeads,at/vec2(textureSize(uHeads,0))).r;
}
uniform mat4 uSwim;
${SWIM_DISTANCE_GLSL}
// A ray at reciprocal distance k samples rayBase + k*rayOffset.
// At fixed tank z this makes optical depth d = baseDepth - shear*k.
// Both slopes of k(d) meet at d=.4. Evaluate that join first to pick
// the correct linear solve, then clamp the far end at the board.
vec2 rayBase,rayOffset;
float rayScale;
vec3 capOrigin,capSlope;
vec4 tankSlice(float z){
 vec3 p=tankRayPoint(rayBase,z,uCam,uAspect);
 vec2 shift=rayOffset*tankW(z,uCam)/vec2(1.,-uCam.z);
 float baseDepth=.22+.60*z-.13*p.y,shear=.13*shift.y;
 float join=swimInverse(.4);
 float slope=baseDepth>.4+shear*join?3.15:.5;
 float k=max(0.,(join+slope*(baseDepth-.4))/max(.0001,1.+slope*shear));
 // Recover the signed homogeneous divisor used by swimView. A parcel
 // behind the camera must never extinguish the water in front of it.
 return vec4(p.xy+shift*k,z,(1.-uSwim[2].w*k)*rayScale);
}
// Use a tangent for the compact lip's chord bounds. Both the lip
// and the gathering volume sample the curved ray at each depth.
vec3 headRay(vec2 uv,float z){
 return uSwim[3].z==0.?tankRayPoint(uv,z,uCam,uAspect):capOrigin+z*capSlope;
}
vec3 headView(vec2 uv){
 if(uSwim[3].z>0.)return (tankSlice(vHeadCenter.z+.025).xyz-tankSlice(vHeadCenter.z-.025).xyz)*vec3(uAspect,1.,1.)*20.;
 return (headRay(uv,1.)-headRay(uv,0.))*vec3(uAspect,1.,1.);
}
// Transport the optical coordinates with the gathering cloud. As its volume
// leaves the stem the reference folds follow its moving centre, while its
// own absorbed light and shadow are evaluated at the actual tank position.
vec3 gatheringOffset(vec4 params){
 float middle=.5*params.z;
 vec2 axis=plumeFlowFrame(middle,vDrop,params,uAspect).xy;
 return (vHeadCenter-vec3(axis.x,middle,axis.y))*smoothstep(.70,.89,uMaterialP);
}
// Carry the small folds from the rolling lip into each split current.
// The two ends move independently. Recover the local axis of the nearest
// eddy from their actual positions so the crease follows the banking ink.
vec2 intakeFold(vec3 p,float seed,float turn,float lod){
 vec3 chord=vec3(vCloudPull.x,-vCloudSpan.x*vCloudSpan.y,vCloudPull.y);
 vec3 local=(p-vCloud.xwy)*vec3(vCloudMetric,1.,1.)/vCloud.z;
 float h=smoothstep(.06,.94,dot(chord,local)/max(.09,dot(chord,chord)));
 local-=h*chord;
 // The wake widens behind a narrow inlet and tightens behind a broad one.
 local*=vCloud.z/(.052+.34*vCloud.z);
 float wave=seed+.63*turn+1.83*h;
 vec2 axis=vec2(cos(wave),sin(wave));
 vec3 fold=smokeRoll(local,axis,vec2(.42,-.09),.07,2.72+.57*sin(wave));
 fold=smokeRoll(fold,-axis,vec2(.48,.19),-.11,-2.35+.44*cos(wave));
 vec4 ply=textureLod(uInkEddies,.235*fold+vec3(.31*seed,-.074*turn,.46*h),0.)-.5;
 vec2 uv=vec2(.32*fold.x+.153*fold.z,.21*fold.y-.103*fold.z)+.13*ply.rg+vec2(seed,.41*seed);
 vec3 film=textureLod(uInkFolds,uv,lod+.65).rgb-.5;
 float roll=ply.a+.36*film.r;
 float lip=exp(-42.*roll*roll);
 return vec2(lip,.93*film.b+.44*film.g-.36*roll);
}
vec3 headLight(vec3 p,vec3 view,inout float tau,vec4 params,float turn,float suspension,float lod,float coarseLod,vec3 transport){
 vec3 cell=2.*vHeadHalf/float(uHeadCells),metric=vec3(uAspect,1,1);
 vec3 gradient=vec3(
  headDensity(p+vec3(cell.x,0,0))-headDensity(p-vec3(cell.x,0,0)),
  headDensity(p+vec3(0,cell.y,0))-headDensity(p-vec3(0,cell.y,0)),
  headDensity(p+vec3(0,0,cell.z))-headDensity(p-vec3(0,0,cell.z)))/(2.*cell*metric);
 vec3 V=normalize(view),N=length(gradient)>.00001?normalize(-gradient):V;
 // A luminous cloud has a broad forward-facing lobe even when its weighted
 // optical sample falls just behind a sharply curled sheet of pigment.
 float forward=dot(N,V);
 N=normalize(N+V*(.26+max(0.,-forward)));
 // Tank y points downward. The overhead softbox shines across the plume,
 // catching rolled lips while the thick core shadows its own lower folds.
 vec3 L=normalize(vec3(-.42,-.72,.55));
 float shadowTau=0.,distanceStep=1.50/length(L/(cell*metric));
 for(int j=1;j<=3;j++){
  float distance=distanceStep*float(j);
  float d=headDensity(p+L*distance/metric);
  shadowTau+=d*distanceStep*coreInkExtinction(vHeadPhase)*mix(.34,.195,vHeadWhite);
 }
 float shadow=exp(-min(6.,shadowTau));
 vec3 color=inkWaterLight(vHeadWhite,N,V,L,inkCohesion(vHeadPhase),tau,shadow);
 if(suspension>.001){
  float seed=inkJetSource[vDrop].z;
  float width=max(.019,params.y);
  vec3 position=p-transport;
  // The remainder of a shared kernel can sit in front of the resolved
  // lip. Shade it as dilute cap pigment to avoid projecting stripes from
  // the long shaft onto the lower, sharply turning end of a ray.
  float depth=(position.y-params.w)/width;
  float lip=smoothstep(-2.38,-1.14,depth)*(1.-smoothstep(.68,.79,uMaterialP));
  float shaft=(1.-lip)*(1.-smoothstep(.70,.83,uMaterialP));
  vec3 wallPoint=position;
  if(shaft>.001){
   // The chord's absorption centroid can cross several folds as its near
   // surface becomes transparent. Project the fine photographic detail
   // on the near wall of this curved feed. Only the light and integrated
   // density need the centroid. This avoids stretching a photograph into
   // concentric rings at a grazing view of a bend.
   vec3 ray=view/metric;ray/=ray.z;
   vec3 inletPlane=position+ray*(inkJetSource[vDrop].y-position.z);
   vec4 axis=plumeFlowFrame(inletPlane.y,vDrop,params,uAspect);
   vec3 mid=inletPlane+ray*(axis.y-inletPlane.z);
   axis=plumeFlowFrame(mid.y,vDrop,params,uAspect);
   float across=(mid.x-axis.x)*max(1.,uAspect)/width;
   float camber=.60*width*exp(-.90*across*across);
   wallPoint=mix(position,mid+ray*(axis.y-mid.z+camber),shaft);
  }
  vec3 material=smokeFlow(wallPoint,vDrop,params,turn,uAspect);
  vec2 study=smokeOptics(material,seed,lod);
  float resolved=study.x;
  float coarse=smokeOptics(material,seed,coarseLod).x;
  float fine=resolved-coarse;
  // A thin, partly occupied ray resolves the water gaps between lamellae.
  // At larger depth every fine fold lies in front of more milk or carbon.
  // The second channel is the folded volume's own dye. Transparent
  // troughs open between its rolling crests as the feed leaves the jet.
  float strand=smoothstep(-.21,.46,study.y+.18*fine);
  float ribbon=strand*(1.-shaft)*suspension;
  float fringe=1.25*fine;
  tau*=exp2(fringe*suspension*(1.-smoothstep(.72,2.8,tau)));
  // Thin only the outside of a turn. Its rolling heart stays continuous
  // when a smaller crease passes across the viewing ray.
  tau*=mix(1.,mix(.42,1.08,strand),suspension*(1.-shaft)*(1.-smoothstep(.45,2.35,tau)));
  vec3 upstream=wallPoint+L*.19*width/metric;
  vec3 upstreamFlow=smokeFlow(upstream,vDrop,params,turn,uAspect);
  float occluder=smokeOptics(upstreamFlow,seed,coarseLod).x;
  float fold=.70*coarse+.30*resolved;
  float localLight=clamp(fold-occluder,-.35,.35);
  float up=clamp(.50+.50*dot(N,L),0.,1.);
  float diffuse=.045+.46*pow(shadow,.80)+.48*up;
  float thin=exp(-.52*tau);
  vec3 carbon=vec3(.0018,.003,.007)+vec3(.006,.011,.028)*diffuse;
  carbon+=vec3(.018,.037,.067)*up*thin;
  vec3 milk=vec3(.156,.204,.252)+vec3(.88,.78,.635)*diffuse;
  // Integrate the resolved bulk along the ray. Its fine residual is sampled
  // once at the absorption centroid; repeating it on the sparse Z lattice
  // creates visible combs and dark slats as a filament crosses a slice.
  // Overlapping plies scatter one another's light. The broad bank still
  // turns toward the window, but a deep stack cannot flash a fine glint.
  float shaftLight=.95*fold+mix(.28,.83,thin)*fine+.81*localLight;
  vec3 cloud=mix(carbon,milk,vHeadWhite)*exp2(shaftLight*(1.-lip));
  cloud+=mix(vec3(.055,.083,.15),vec3(.32,.30,.24),vHeadWhite)
         *ribbon*ribbon*up*shadow*(.16+.84*thin);
  if(lip>.001){
   float face=clamp(.23+.77*dot(N,L),0.,1.);
   float fill=.035+.30*shadow+face*(.28+.82*shadow);
   vec3 diluted=mix(vec3(.002,.004,.005)+pow(fill,1.55)*vec3(.105,.125,.131),
                    vec3(.038,.068,.077)+fill*vec3(.64,.67,.64),vHeadWhite);
   cloud=mix(cloud,diluted,lip);
  }
  // The shaft's optical study measures extra absorption, independent of
  // illumination. Across a cupped wall its lit shoulder faces the window
  // and its hollow looks into the heavier column. Keep that broad shading
  // visible even when a fine crease moves across it.
  if(shaft>.001){
   float side=smoothstep(-.38,.93,dot(N,L));
   float scatter=(.15+.85*side)*(.34+.66*shadow);
   float facing=clamp(dot(N,V),0.,1.);
   float rim=(1.-facing)*(1.-facing)*(.18+.82*side);
   // Sample the same moving lamella a short distance toward the softbox.
   // Its lit edge and immediately adjacent shadow stay paired as it falls.
   float towardsLight=smokeOptics(material+vec3(-.13,-.09,.10),seed,lod).x;
   float relief=resolved-towardsLight;
   float wall=clamp(3.4*localLight+4.3*relief-1.10*fine,-1.28,.93);
   // A crease catches a narrow strip of grazing light on its thinner
   // side. Behind it the longer optical chord remains a soft grey hollow.
   float crease=smoothstep(.035,.29,occluder-resolved)*(.21+.79*side);
   vec3 charcoal=vec3(.002,.005,.007)+vec3(.033,.041,.044)*scatter
     +vec3(.080,.115,.124)*rim*(.24+.76*thin);
   vec3 ivory=vec3(.067,.100,.111)+vec3(.59,.66,.64)*scatter
     +vec3(.16,.18,.16)*rim;
   vec3 lit=mix(charcoal,ivory,vHeadWhite)*exp2(wall-2.9*fold);
   lit+=crease*mix(vec3(.075,.097,.105),vec3(.13,.15,.14),vHeadWhite);
   // Resolve the smaller ply only where the display can separate it. This
   // is high-frequency dye from the photograph in advected coordinates,
   // so subpixel filaments integrate away as the plume recedes.
   vec2 fiberUV=vec2(.52*material.x+.24*material.z,.19*material.y-.11*material.z)
    +vec2(.46+.03*sin(.85*material.y+seed),.39*seed);
   float film=textureLod(uInkFolds,fiberUV,lod+.75).b-.5;
   float softFilm=textureLod(uInkFolds,fiberUV,lod+3.15).b-.5;
   // Behind the front fold, a finer ply crosses it obliquely. Vary its
   // optical contribution as the face turns toward the side window.
   vec2 innerUV=vec2(1.87*fiberUV.x+.26*fiberUV.y,1.63*fiberUV.y-.23*fiberUV.x)
    +vec2(.19,.41)+.055*sin(material.yx*.91+seed);
   float inner=textureLod(uInkFolds,innerUV,lod+1.63).b-.5;
   float filament=.83*film-.48*softFilm+(.16+.22*side)*inner;
   lit*=exp2(1.38*filament);
   if(vHeadWhite<.5){
    // The same broad window catches the outside of the turning crease.
    float incidence=smoothstep(-.48,.68,dot(N,L)+1.5*relief);
    float shoulder=smoothstep(-.045,.31,relief+.28*filament);
    float exposed=incidence*(.18+.82*shadow);
    // Diffuse light on fine folded pigment replaces the broad smooth
    // glint of an unbroken surface, especially around the outside bend.
    lit=charcoal*exp2(.58*wall-1.28*fold+1.55*filament);
    float fineLip=smoothstep(-.075,.34,filament);
    lit+=vec3(.099,.112,.113)*exposed*(.06+.31*shoulder+.46*fineLip+.10*rim)
        +vec3(.020,.025,.026)*crease;
   }
   cloud=mix(cloud,lit,shaft);
  }
  float winding=smoothstep(.04,.82,max(vCloudPull.z,vCloudPull.w));
  if(winding>.001){
   vec2 ply=intakeFold(p,seed,turn,lod);
   // The lit crest sits beside a translucent hollow. Denser overlaps
   // bury this contrast as ink disappears inside the piece.
   float relief=clamp( .76*(ply.x-.42)+1.14*ply.y,-.8,.8);
   float contrast=winding*(.24+.76*thin);
   tau*=exp2(1.12*contrast*relief);
   vec3 carbonRim=mix(vec3(.037,.025,.105),vec3(.062,.105,.17),up);
   vec3 ivoryRim=mix(vec3(.095,.136,.193),vec3(.34,.303,.224),up);
   cloud*=exp2((relief*1.08-.23*vHeadWhite)*contrast);
   float crest=ply.x*(.39+.61*smoothstep(-.12,.32,ply.y));
   cloud+=mix(carbonRim,ivoryRim,vHeadWhite)*crest*contrast*thin*(.28+.72*shadow);
  }
  color=mix(color,cloud,.85*suspension);
 }
 // The extra water in front of a distant plume softens both pigments.
 float veil=.11*(1.-smoothstep(.08,.8,p.z))*(1.-smoothstep(.18,.45,vHeadPhase));
 return inkDisplay(mix(color,vec3(.019,.058,.12),veil));
}
${INK_INTAKE_BOUNDS}
${INK_MUSHROOM}
// Withdrawing a pigment fraction changes its optical depth. A short,
// dense curl can therefore hold its edge as a thinner veil clears.
vec4 receivingLayer(vec3 rgb,float tau,float gathering){
 // Integrate the withdrawn fraction before the opacity saturates. Diffuse
 // columns scatter less than folds where several streamlines converge.
 float scatter=mix(.18,.95,smoothstep(.08,1.33,tau));
 float alpha=1.-exp(-gathering*scatter*tau*ivoryDraw(tau,vHeadWhite));
 return vec4(rgb*alpha,alpha);
}
// A porous return fold covers only part of its pixel. Keep the
// uncovered portion in the stack with the other clouds, otherwise
// the first translucent wrinkle promotes a whole jet to the front.
// Preserve premultiplied transmission across both depth partitions.
void resolveFold(float solid){
 if(front.a<=0.||solid>=.86)return;
 float covered=smoothstep(.05,.86,solid);
 float gap=1.-covered*front.a;
 if(gap<.0001)return;
 rear=((1.-covered)*front+(1.-front.a)*rear)/gap;
 front*=covered;
}
void shadeHead(){
 vec2 uv=vTankUV;
 bool swimming=uSwim[3].z>0.;
 rayBase=uv;rayOffset=vec2(0);rayScale=1.;capOrigin=vec3(0);capSlope=vec3(0);
 if(swimming){
  vec2 scale=vec2(uAspect,1.);
  vec3 dir=mat3(uSwim)*vec3((uv-uSwim[3].xy)*scale,1.);
  if(dir.z<=.0001)discard;
  rayScale=1./dir.z;
  vec2 aim=dir.xy*rayScale;
  rayBase=uSwim[3].xy+aim/scale;
  rayOffset=(vec2(uSwim[0].w,uSwim[1].w)-aim*uSwim[2].w)/scale;
  if(min(vCloudPull.z,vCloudPull.w)<1.){
   float z=vCloud.y;
   capSlope=(tankSlice(z+.025).xyz-tankSlice(z-.025).xyz)*20.;
   capOrigin=tankSlice(z).xyz-z*capSlope;
  }
 }
 vec2 receiver=umReceiver(gl_FragCoord.xy/uSize);
 // A plume with two late receivers holds its large folds while the first
 // to bank has already begun to resolve into separate wisps.
 float gathering=${CLOUD_GATHER_GLSL}*mix(.34,1.,smoothstep(.01,.69,max(vCloudPull.z,vCloudPull.w)));
 float born=smoothstep(.002,.042,uMaterialP-inkJetSource[vDrop].w);
 float dilution=mix(.32,1.,smoothstep(.19,.79,vCloud.y));
 float surface=uNoReceiver?1.:1.-texture(uDepth,receiver).r,solid=uNoReceiver?0.:texture(uFigures,receiver).a;
 vec3 view=headView(uv);
 float split=1000.;
 if(solid>.01){
  vec2 atSurface=rayBase+rayOffset*swimInverse(surface);
  float y0=tankRayPoint(atSurface,0.,uCam,uAspect).y;
  float y1=tankRayPoint(atSurface,1.,uCam,uAspect).y;
  split=(surface-.22+.13*y0)/(.60-.13*(y1-y0));
 }
 vec4 frontCloud;
 // The transported plies and the analytic cap overlap during handoff.
 // Take their optical budget from the same source as the heads divide.
 // Once the branches bank independently the carried volume below
 // contains the jet. The common cap falls back to a soft wash. Let
 // the last opaque core disappear with its source, before stretching
 // between receivers can magnify a single planar crease across the eye.
 float pull=max(vCloudPull.z,vCloudPull.w);
 float spent=smoothstep(.72,.84,uMaterialP);
 float bank=smoothstep(.012,mix(.97,.39,spent),pull);
 float source=born*dilution*mix(sqrt(vCloudMass),vCloudMass,bank)
              *(1.-.44*gathering)*(1.-.974*bank);
 source*=ivoryDraw(1.36,vHeadWhite);
 // The leading carbon fans into two thinner layers as it turns.
 // Expose the deeper ivory just as its own lip catches the light.
 float roll=smoothstep(.305,.486,uMaterialP)*(1.-smoothstep(.701,.767,uMaterialP));
 float part=smoothstep(.510,.653,uMaterialP)*(1.-smoothstep(.717,.768,uMaterialP));
 // A wider frame also catches the two flanking carbon plumes.
 float flank=smoothstep(.66,1.45,uAspect)*part;
 float crest=part*smoothstep(.649,.697,uMaterialP);
 source*=mix(1.-.36*roll-.30*part-.135*flank-.088*crest,1.+.29*roll+.41*part+.33*flank+.32*crest,vHeadWhite);
 vec4 cloud=mushroomCloud(uv,vCloud,inkJetSource[vDrop].z,source,split,solid,frontCloud,visibleFold);
 visibleFold*=1.-solid;
 rear=cloud;front=frontCloud;resolveFold(solid);
 if(gathering<=.0001)return;
 float first,last;
 {
  // The mask and this ray use the same moving projection, including
  // the near and far sides of every kernel's interpolation footprint.
  vec2 grid=float(uMaskCells)/max(vHeadScreen.zw-vHeadScreen.xy,vec2(1e-8));
  ivec2 cell=clamp(ivec2(floor((uv-vHeadScreen.xy)*grid)),ivec2(0),ivec2(uMaskCells-1));
  // RG8 has at least six codes per slice at the 40-slice maximum.
  // Decode exact integer indices without moving the sampling lattice.
  vec2 spanZ=round(texelFetch(uHeadMask,ivec2(vDrop,0)*uMaskCells+cell,0).rg*float(uHeadCells));
  if(spanZ.x==0.)return;
  first=float(uHeadCells)-spanZ.x;last=spanZ.y-1.;
 }
 float dz=2.*vHeadHalf.z/float(uHeadCells),z=vHeadCenter.z+vHeadHalf.z-.5*dz;
 // The stationary eye admits exact linear slab clipping.
 vec3 rayStart=headRay(uv,z),rayStep=headRay(uv,z-dz)-rayStart;
 float rayLength=length(view);
 if(!swimming){
  vec3 lo=vHeadCenter-vHeadHalf,hi=vHeadCenter+vHeadHalf;
  for(int axis=0;axis<3;axis++){
   if(abs(rayStep[axis])<1e-9){if(rayStart[axis]<lo[axis]||rayStart[axis]>hi[axis]){return;}}
   else{float a=(lo[axis]-rayStart[axis])/rayStep[axis],b=(hi[axis]-rayStart[axis])/rayStep[axis];first=max(first,min(a,b)-.0001);last=min(last,max(a,b)+.0001);}
  }
  if(first>last){return;}
 }
 float rearTau=0.,frontTau=0.,rearWeight=0.,frontWeight=0.;

 vec3 rearPoint=vec3(0),frontPoint=vec3(0);
 vec4 params=plumeFlowParams(vDrop,uMaterialP,uAspect);
 float turn=plumeRollClock(vDrop,uMaterialP,uJetDrift),seed=inkJetSource[vDrop].z;
 float suspension=suspendedFolds(params.x,vHeadPhase);
 vec3 transport=gatheringOffset(params);
 float lod=smokeDetailMip(params,uSize.y,vHeadCenter.z);
 // A volume slice spans many fine optical texels in the near caps. Filter
 // for that path length as well as the projected footprint of a screen pixel.
 float coarseLod=max(lod+1.65,log2(max(1.,170.*dz*rayLength/max(.019,params.y))));
 for(int j=int(ceil(first));j<=int(floor(last));j++){
  vec4 parcel=swimming?tankSlice(z-float(j)*dz):vec4(rayStart+float(j)*rayStep,1.);
  if(parcel.w<=.075)continue;
  vec3 p=parcel.xyz;
  float rho=headRayDensity(p,uHeadCells-1-j)*smoothstep(.075,.18,parcel.w);
  if(rho>.000001){
   // The deposited parcels already contain two rotating pigment walls.
   // Integrate that actual density and shade its visible folds at their
   // absorption centroid. Repeating a second dye field on each slice
   // makes a thin film flicker as it crosses the depth grid.
   float tau=rho*coreInkExtinction(vHeadPhase)*dz*rayLength;
   float opticalDepth=.22+.60*p.z-.13*p.y;
   if(solid>.01&&opticalDepth>surface){
    float weight=exp(-frontTau)*(1.-exp(-tau));
    frontWeight+=weight;frontPoint+=weight*p;
    frontTau+=tau;
   }else{
    float weight=exp(-rearTau)*(1.-exp(-tau));
    rearWeight+=weight;rearPoint+=weight*p;
    rearTau+=tau;
   }
  }
  // Front-to-rear traversal leaves at most exp(-10) unintegrated light.
  if(frontTau>10.||rearTau>10.)break;
 }
 rear=vec4(0);front=vec4(0);
 if(rearWeight>.00001){
  vec3 rgb=headLight(rearPoint/rearWeight,view,rearTau,params,turn,suspension,lod,coarseLod,transport);
  rear=receivingLayer(rgb,rearTau,gathering);
 }
 if(frontWeight>.00001){
  vec3 rgb=headLight(frontPoint/frontWeight,view,frontTau,params,turn,suspension,lod,coarseLod,transport);
  front=receivingLayer(rgb,frontTau,gathering);
 }
 rear+=cloud*(1.-rear.a);front+=frontCloud*(1.-front.a);
 resolveFold(solid);
}
// The two intake branches now occupy separate regions of the bath.
// Transfer the last optical depth to their individual rolling volumes.
void main(){
 shadeHead();
 float share=1.-smoothstep(.758,${CLOUD_SPLIT_END},uMaterialP);
 rear*=share;front*=share;visibleFold*=share;
}`;
