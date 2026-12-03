import { TANK_GLSL } from '../ink-tank.js';
import { INK_MATERIAL_OPTICS } from './ink-material-optics.js';
import { INK_MATERIAL_VOLUME_SAMPLING } from './ink-material-volume-sampling.js';
import { INK_CAP_STUDY } from './ink-material-cap.js';
import { INK_CAP_FRAME } from './ink-cap-volume.js';
import { INK_SMOKE_FLOW } from './ink-material-smoke.js';
import { INK_MATERIAL_WATER_LIGHT } from './ink-material-water-light.js';

// Each bounded source volume contains only its share of the current parcels.
// Integrate their density and folded optical thickness along each ray. The
// absorption centroid supplies the softbox normal, shadow and fine detail.
// Optical detail has support only inside the transported pigment.
export const INK_MATERIAL_HEAD_FS=/*glsl*/`#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uHeads,uDepth,uFigures,uHeadMask,uCapVolume;
uniform int uHeadCells,uMaskCells,uCapCells;
uniform bool uNoReceiver;
uniform float uAspect;
uniform vec4 uCam;
uniform vec2 uSize,uOpticalOrigin;
flat in int vDrop;
flat in vec3 vHeadCenter,vHeadHalf;
flat in float vHeadWhite,vHeadPhase;
flat in vec4 vHeadScreen;
layout(location=0)out vec4 rear;
layout(location=1)out vec4 front;
${TANK_GLSL}
${INK_MATERIAL_OPTICS}
${INK_MATERIAL_VOLUME_SAMPLING}
${INK_MATERIAL_WATER_LIGHT}
${INK_SMOKE_FLOW}
${INK_CAP_STUDY}
${INK_CAP_FRAME}

float headDensity(vec3 p){
 return inkVolumeDensity(uHeads,uHeadCells,vDrop,p,vHeadCenter,vHeadHalf);
}
// The ray lattice samples the centers of the actual atlas slices.
float headRayDensity(vec3 p,int slice){
 vec2 q=(p.xy-vHeadCenter.xy)/(2.*vHeadHalf.xy)+.5;
 if(any(lessThan(q,vec2(0)))||any(greaterThan(q,vec2(1))))return 0.;
 // Red is the complete source for shadowing and membrane occlusion.
 // Green is the complementary pigment left outside the fine cap volume.
 float pitch=float(uHeadCells+2);
 vec2 at=vec2(vDrop,slice)*pitch+q*float(uHeadCells)+1.;
 return texture(uHeads,at/vec2(textureSize(uHeads,0))).g;
}
vec3 headRay(vec2 uv,float z){return tankRayPoint(uv,z,uCam,uAspect);}
vec3 headView(vec2 uv){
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
vec3 headLight(vec3 p,vec3 view,inout float tau,vec4 params,float turn,float suspension,float integratedFold,float lod,float coarseLod,vec3 transport){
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
  shadowTau+=d*distanceStep*freeInkExtinction(vHeadPhase)*mix(.396,.238,vHeadWhite);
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
  float resolved=smokeOptics(material,seed,lod).x;
  float coarse=smokeOptics(material,seed,coarseLod).x;
  float fine=resolved-coarse;
  // A thin, partly occupied ray resolves the water gaps between lamellae.
  // At larger depth every fine fold lies in front of more milk or carbon.
  float fringe=4.3*fine;
  tau*=exp2(fringe*suspension*(1.-smoothstep(.72,2.8,tau)));
  vec3 upstream=wallPoint+L*.19*width/metric;
  vec3 upstreamFlow=smokeFlow(upstream,vDrop,params,turn,uAspect);
  float occluder=smokeOptics(upstreamFlow,seed,coarseLod).x;
  float fold=mix(integratedFold,coarse,.40);
  float localLight=clamp(fold-occluder,-.35,.35);
  float up=clamp(.50+.50*dot(N,L),0.,1.);
  float diffuse=.045+.46*pow(shadow,.80)+.48*up;
  float thin=exp(-.52*tau);
  vec3 carbon=vec3(.002,.005,.008)+vec3(.033,.045,.054)*diffuse;
  carbon+=vec3(.035,.046,.051)*up*(.18+.82*thin);
  vec3 milk=vec3(.068,.111,.125)+vec3(.73,.80,.78)*diffuse;
  // Integrate the resolved bulk along the ray. Its fine residual is sampled
  // once at the absorption centroid; repeating it on the sparse Z lattice
  // creates visible combs and dark slats as a filament crosses a slice.
  float shaftLight=2.35*fold+3.15*fine+.85*localLight;
  vec3 cloud=mix(carbon,milk,vHeadWhite)*exp2(shaftLight*(1.-lip));
  if(lip>.001){
   vec3 window=normalize(vec3(-.71,-.34,.61));
   float face=clamp(.23+.77*dot(N,window),0.,1.);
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
    // Carbon takes very little frontal fill. A broad window beside the
    // tank lights the face of a turning crease; the adjacent pocket looks
    // back into dense pigment and stays dark.
    vec3 window=normalize(vec3(-.81,-.21,.55));
    float stepSize=1./length(window/(cell*metric));
    float pathDensity=headDensity(p+window*stepSize/metric)
      +headDensity(p+window*(2.5*stepSize)/metric);
    float access=exp(-.31*freeInkExtinction(vHeadPhase)*stepSize*pathDensity);
    float incidence=smoothstep(-.48,.68,dot(N,window)+1.5*relief);
    float shoulder=smoothstep(-.045,.31,relief+.28*filament);
    float exposed=incidence*(.18+.82*access);
    // Diffuse light on fine folded pigment replaces the broad smooth
    // glint of an unbroken surface, especially around the outside bend.
    lit=charcoal*exp2(.58*wall-1.28*fold+1.55*filament);
    float fineLip=smoothstep(-.075,.34,filament);
    lit+=vec3(.099,.112,.113)*exposed*(.06+.31*shoulder+.46*fineLip+.10*rim)
        +vec3(.020,.025,.026)*crease;
   }
   cloud=mix(cloud,lit,shaft);
  }
  color=mix(color,cloud,.85*suspension);
 }
 // The extra water in front of a distant plume softens both pigments.
 float veil=.22*(1.-smoothstep(.08,.8,p.z))*(1.-smoothstep(.18,.45,vHeadPhase));
 return inkDisplay(mix(color,vec3(.044,.115,.15),veil));
}
// Resolve both sides of the occupied cap before the whole-column lighting.
// In particular the near, returned fold can occlude the advancing back lobe.
struct CapLight{vec4 layer;float z;};
CapLight marchCap(vec2 uv,vec3 view,vec4 params,vec4 pose,float turn,float lod,vec2 depthRange){
 CapLight result;result.layer=vec4(0);result.z=pose.y;
 if(capReach(params,uMaterialP)<=0.)return result;
 vec3 base=headRay(uv,pose.y);
 vec3 q0=capPosition(base,pose,params,uAspect);
 vec3 forward=plumeTurnVector(view*vec3(max(1.,uAspect)/uAspect,1,1),-pose.zw)/max(.012,params.y);
 // q = q0 + forward * (z - pose.y). Intersect that ray with the
 // tangent-aligned head, starting at the face nearest the camera.
 vec3 inv=sign(forward+vec3(1e-15))/max(abs(forward),vec3(1e-7));
 vec3 ta=(capCenter-capHalf-q0)*inv,tb=(capCenter+capHalf-q0)*inv;
 vec3 lo=min(ta,tb),hi=max(ta,tb);
 float a=max(depthRange.x-pose.y,max(lo.x,max(lo.y,lo.z))),b=min(depthRange.y-pose.y,min(hi.x,min(hi.y,hi.z)));
 if(b<=a)return result;
 vec3 delta=forward*(a-b);
 float cells=max(abs(delta.x)/capHalf.x,max(abs(delta.y)/capHalf.y,abs(delta.z)/capHalf.z))*.5*float(capCellsFor(vDrop,uCapCells));
 int n=max(1,int(ceil(cells*1.30)));
 float dz=(b-a)/float(n),ds=dz*length(view),T=1.,energy=0.,weightedZ=0.;
 vec3 q=q0+forward*(b-.5*dz),dq=-dz*forward;
 vec3 nearDye=vec3(0),farDye=vec3(0);vec2 dyeWeights=vec2(0);
 for(int j=0;j<n;j++){
  vec2 field=capSample(uCapVolume,uCapCells,vDrop,q);
  if(field.r>.00001){
   float thickness=field.r*freeInkExtinction(vHeadPhase)*ds;
   float absorp=1.-exp(-thickness),w=T*absorp;
   energy+=w*field.g/field.r;
   // Preserve the fine photographed ply at two distinct optical depths.
   // Meridional positions are smooth through the narrow central streamline.
   // The broad labelled dye mark and its shadow are already fully integrated.
   float nearFace=smoothstep(.22,.79,T*(1.-.5*absorp));
   vec2 weights=w*vec2(nearFace,1.-nearFace);
   nearDye+=weights.x*q;farDye+=weights.y*q;dyeWeights+=weights;
   weightedZ+=w*(pose.y+b-(float(j)+.5)*dz);
   T*=1.-absorp;
   if(T<.0002)break;
  }
  q+=dq;
 }
 float alpha=1.-T;
 if(alpha<.00002)return result;
 float fibre=0.;
 if(dyeWeights.x>.0001)fibre+=dyeWeights.x*inkCapGrain(nearDye/dyeWeights.x,vDrop,turn,inkJetSource[vDrop].z,lod+.45);
 if(dyeWeights.y>.0001)fibre+=dyeWeights.y*inkCapGrain(farDye/dyeWeights.y,vDrop,turn,inkJetSource[vDrop].z,lod+1.4);
 float flux=max(0.,energy/alpha)*exp2(.72*fibre/alpha);
 float incident=flux/(1.+.22*flux);
 // Charcoal carries a broad, diffuse strip of side light and an almost
 // black sheltered pocket. Multiple scattering gives ivory a cool fill.
 vec3 carbon=vec3(.0013,.0031,.0040)+pow(incident,1.68)*vec3(.118,.143,.148);
 vec3 ivory=vec3(.016,.031,.038)+pow(incident,1.56)*vec3(.76,.79,.76);
 vec3 rgb=inkDisplay(mix(carbon,ivory,vHeadWhite));
 float veil=.20*(1.-smoothstep(.08,.8,pose.y));
 rgb=mix(rgb,inkDisplay(vec3(.044,.115,.15)),veil);
 result.layer=vec4(rgb*alpha,alpha);result.z=weightedZ/alpha;
 return result;
}
vec4 spliceCap(vec4 shaft,vec4 cap,float before){
 // The near shaft, depth-integrated head and far shaft form three
 // premultiplied layers. Their allocated masses are complementary.
 float through=1.-shaft.a,nearT=clamp(exp(-before),through,1.);
 vec3 shaftRGB=shaft.a>.00001?shaft.rgb/shaft.a:vec3(0);
 return vec4(shaft.rgb+(cap.rgb-shaftRGB*(1.-through/max(nearT,.00001))*cap.a)*nearT,1.-through*(1.-cap.a));
}
void main(){
 vec2 uv=(gl_FragCoord.xy-uOpticalOrigin)/uSize;
 {
  vec2 at=(uv-vHeadScreen.xy)/max(vHeadScreen.zw-vHeadScreen.xy,vec2(1e-8));
  ivec2 cell=clamp(ivec2(floor(at*float(uMaskCells))),ivec2(0),ivec2(uMaskCells-1));
  ivec2 origin=ivec2(vDrop,0)*uMaskCells;
  if(texelFetch(uHeadMask,origin+cell,0).r==0.){rear=vec4(0);front=vec4(0);return;}
 }
 float surface=uNoReceiver?1.:1.-texture(uDepth,uv).r,solid=uNoReceiver?0.:texture(uFigures,uv).a;
 float dz=2.*vHeadHalf.z/float(uHeadCells),z=vHeadCenter.z+vHeadHalf.z-.5*dz;
 // Perspective changes the ray direction, but position along each ray is linear in z.
 vec3 rayStart=headRay(uv,z),rayStep=headRay(uv,z-dz)-rayStart;
 float rayLength=length(headView(uv)),first=0.,last=float(uHeadCells-1);
 {
  vec3 lo=vHeadCenter-vHeadHalf,hi=vHeadCenter+vHeadHalf;
  for(int axis=0;axis<3;axis++){
   if(abs(rayStep[axis])<1e-9){if(rayStart[axis]<lo[axis]||rayStart[axis]>hi[axis]){rear=vec4(0);front=vec4(0);return;}}
   else{float a=(lo[axis]-rayStart[axis])/rayStep[axis],b=(hi[axis]-rayStart[axis])/rayStep[axis];first=max(first,min(a,b)-.0001);last=min(last,max(a,b)+.0001);}
  }
  if(first>last){rear=vec4(0);front=vec4(0);return;}
 }
 float rearTau=0.,frontTau=0.,rearWeight=0.,frontWeight=0.;
 float rearBulk=0.,frontBulk=0.,rearFold=0.,frontFold=0.;
 vec3 rearPoint=vec3(0),frontPoint=vec3(0);
 vec4 params=plumeFlowParams(vDrop,uMaterialP);
 float turn=plumeRollClock(vDrop,uMaterialP,uJetDrift),seed=inkJetSource[vDrop].z;
 float suspension=suspendedFolds(params.x,vHeadPhase);
 vec3 transport=gatheringOffset(params);
 float radius=max(.019,params.y),lipY=params.w+.006*jetRelease(params.x/.075);
 // The lip cuts a circle across the moving head's own axis. All depth
 // slices share the same tilted basis as the billowing pigment parcels.
 vec4 lipPose=plumeLipPose(vDrop,params,uAspect);
 lipPose.zw*=plumeHeadTilt(params.w,params);
 float lod=smokeDetailMip(params,uSize.y,vHeadCenter.z);
 vec3 view=headView(uv);
 float split=1000.;
 if(solid>.01){
  float atZero=.22-.13*headRay(uv,0.).y;
  split=(surface-atZero)/(.60-.13*view.y);
 }
 CapLight cap=marchCap(uv,view,params,lipPose,turn,lod,vec2(-1000.,split));
 CapLight nearCap;nearCap.layer=vec4(0);nearCap.z=lipPose.y;
 if(solid>.01)nearCap=marchCap(uv,view,params,lipPose,turn,lod,vec2(split,1000.));
 float beforeFront=0.,beforeRear=0.;


 float bell=suspension*(1.-smoothstep(.69,.80,uMaterialP))*smoothstep(.025,.15,params.z);

 // A volume slice spans many fine optical texels in the near caps. Filter
 // for that path length as well as the projected footprint of a screen pixel.
 float coarseLod=max(lod+1.65,log2(max(1.,170.*dz*rayLength/max(.019,params.y))));
 for(int j=int(ceil(first));j<=int(floor(last));j++){
  vec3 p=rayStart+float(j)*rayStep;
  float rho=headRayDensity(p,uHeadCells-1-j);
  if(rho>.000001){
   float bulk=rho*freeInkExtinction(vHeadPhase)*dz*rayLength;
   float tau=bulk,fold=0.;
   if(suspension>.001){
    vec3 flow=smokeFlow(p-transport,vDrop,params,turn,uAspect);
    vec2 sampleOptics=smokeOptics(flow,seed,coarseLod);
    fold=sampleOptics.x;
    // A tilted lamella alternates concentrated pigment and clear water in
    // a short optical chord. The coarse chart is centered on its mean. The
    // uninterrupted feed supplies its independently measured bulk depth.
    float thickness=mix(.79,.96,smoothstep(0.,6.,coarseLod))*exp2(5.45*fold+.55*sampleOptics.y);
    float localY=(p.y-transport.y-lipY)/radius;
    // A falling jet has a narrow pigment-rich axis. The outer volume is
    // mostly entrained water; its separate folded sheets carry the veil.
    // The material coordinates follow the bend, including in oblique views.
    float shaft=bell*(1.-smoothstep(-2.35,-1.28,localY));
    if(shaft>.001){
     float radial2=dot(flow.xz,flow.xz);
     float concentration=.09+2.10*exp(-2.15*radial2);
     bulk*=mix(1.,concentration,shaft);
    }
    tau=bulk*mix(1.,thickness,suspension);
   }
   float opticalDepth=.22+.60*p.z-.13*p.y;
   if(solid>.01&&opticalDepth>surface){
    float weight=exp(-frontTau)*(1.-exp(-tau));
    frontBulk+=bulk;frontFold+=weight*fold;
    frontWeight+=weight;frontPoint+=weight*p;
    frontTau+=tau;beforeFront+=tau*clamp(.5+(p.z-nearCap.z)/dz,0.,1.);
   }else{
    float weight=exp(-rearTau)*(1.-exp(-tau));
    rearBulk+=bulk;rearFold+=weight*fold;
    rearWeight+=weight;rearPoint+=weight*p;
    rearTau+=tau;beforeRear+=tau*clamp(.5+(p.z-cap.z)/dz,0.,1.);
   }
  }
  // Front-to-rear traversal leaves at most exp(-10) unintegrated light.
  if((frontBulk>10.&&frontTau>10.)||(rearBulk>10.&&rearTau>10.))break;
 }
 rear=vec4(0);front=vec4(0);
 // A short chord resolves the veil optically; many plies give way to the
 // homogeneous opacity of the dense core. Light was integrated through all.
 rearTau=mix(rearTau,rearBulk,smoothstep(1.25,3.9,rearBulk));
 frontTau=mix(frontTau,frontBulk,smoothstep(1.25,3.9,frontBulk));
 if(rearWeight>.00001){
  vec3 rgb=headLight(rearPoint/rearWeight,headView(uv),rearTau,params,turn,suspension,rearFold/rearWeight,lod,coarseLod,transport);
  float alpha=1.-exp(-rearTau);rear=vec4(rgb*alpha,alpha);
 }
 if(frontWeight>.00001){
  vec3 rgb=headLight(frontPoint/frontWeight,headView(uv),frontTau,params,turn,suspension,frontFold/frontWeight,lod,coarseLod,transport);
  float alpha=1.-exp(-frontTau);front=vec4(rgb*alpha,alpha);
 }
 if(cap.layer.a>0.)rear=spliceCap(rear,cap.layer,beforeRear);
 if(nearCap.layer.a>0.)front=spliceCap(front,nearCap.layer,beforeFront);
}`;
