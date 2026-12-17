import { SWIM_GLSL } from '../ink-swim.js';
import {MIST_ALPHA_CUTOFF,MIST_MAX_GAIN} from './ink-material-sheet-light.js';
import { TANK_GLSL, INK_PLUME_VORTEX_GLSL } from '../ink-tank.js';
import { INK_PLUME_ROLL } from './ink-plume-roll.js';
import { INK_FOLD_REACH } from '../ink-roll-flow.js';
import { SCULPTURE_PERIOD } from '../ink-material-clock.js';
import { INK_CURRENT_LIGHT } from './ink-current.js';
import { INK_KNIGHT_LIGHT } from './ink-knight.js';
import { INK_SCULPTURE_GLSL, TURNED_DRAW } from '../ink-sculpture.js';
import { PIECE_SHAPES, PIECE_MATERIAL, PIECE_VISIBILITY, PIECE_BOARD_LIGHT } from './board3d.js';
import { INK_MATERIAL_OPTICS } from './ink-material-optics.js';
import { INK_HEAD_FRAME, INK_HEAD_WARP, INK_SWIM_BOUNDS } from './ink-material-head.js';
import { INK_MATERIAL_MASK_MAIN, INK_MATERIAL_MASK_FS } from './ink-material-mask.js';
import { INK_MATERIAL_WATER_LIGHT } from './ink-material-water-light.js';
import { MEMBRANE_PROFILE_GLSL } from '../ink-material-membrane.js';
import { BODY_BOUNDS_GLSL } from '../ink-material-bounds.js';
import { BODY_KERNEL_EXTENT_SCALE,  CLOUD_GATHER_GLSL, INK_MATERIAL_APPROACH, INK_FREE_PLUNGE, MATERIAL_APPROACH_GLSL, INK_HEAD_MOMENT_BINS, INK_PLUME_COUNT, INK_ROLL_RADIAL_REACH, INK_ROLL_AXIAL_REACH } from '../ink-material-config.js';

// Every pass reads the same Hermite material coordinates. The density caches
// contain current material only; neither cache carries animation history.
const MATERIAL_NODE=/*glsl*/`
precision highp float;
precision highp int;
precision highp usampler2DArray;
uniform usampler2DArray uKeys;
uniform highp sampler2D uNodes,uSites;
uniform vec3 uBoundsMin,uBoundsMax;
uniform float uTangentScale,uEnd,uProgress,uMaterialP,uAspect;
uniform float uBodyTimes[32],uFreeScale[${INK_PLUME_COUNT}];
uniform int uBaseKey,uCount,uKeyCount;
uniform vec4 uCam;
${TANK_GLSL}
float materialEase(float a,float b,float x){float t=clamp((x-a)/(b-a),0.,1.);return t*t*t*(10.+t*(-15.+6.*t));}
// Once a free core enters its receiver it is reconstructed on that finer
// anatomical grid. The rest stays in the wide plume volume as an outer
// veil. Both splats use this partition of the same transported mass.
float receiverCoreShare(vec4 event,float q){
 return .965*materialEase(event.y,mix(event.y,event.z,.40),q);
}
vec4 meta(int id,int row){int i=id*4+row;return texelFetch(uNodes,ivec2(i%256,i/256),0);}
vec4 site(int id,int row){return texelFetch(uSites,ivec2(id,row),0);}
uvec4 record(int id,int k,int row){int i=id*2+row;return texelFetch(uKeys,ivec3(i%256,i/256,(clamp(k,uBaseKey,uBaseKey+3)&3)),0);}
vec3 position(uvec4 a){return mix(uBoundsMin,uBoundsMax,vec3(a.xyz)/65535.);}
float signed16(uint a){return float(a>32767u?int(a)-65536:int(a));}
vec3 tangent(uvec4 a,uvec4 b){return vec3(signed16(a.w),signed16(b.x),signed16(b.y))*uTangentScale/32767.;}
int plumeOf(float drop){return int(drop)%${INK_PLUME_COUNT};}
float materialTime(int id){
 vec4 m=meta(id,0);float hit=meta(id,2).x,q=uBodyTimes[int(m.z)];float born=clamp((uProgress-hit)/.035,0.,1.);born=born*born*born*(10.+born*(-15.+6.*born));q=uProgress+(q-uProgress)*born;return uProgress>=hit?max(hit,q):q;
}
void node(int id,out vec3 p,out float state,out float strain,out float q){
 q=materialTime(id);float k=clamp(q/uEnd*float(uKeyCount-1),0.,float(uKeyCount-1));int a=min(uKeyCount-2,int(floor(k)));float t=k-float(a),dt=uEnd/float(uKeyCount-1);
 uvec4 A=record(id,a,0),B=record(id,a,1),C=record(id,a+1,0),D=record(id,a+1,1);
 float t2=t*t,t3=t2*t;p=(2.*t3-3.*t2+1.)*position(A)+(t3-2.*t2+t)*dt*tangent(A,B)+(-2.*t3+3.*t2)*position(C)+(t3-t2)*dt*tangent(C,D);
 state=mix(float(B.z),float(D.z),t)/65535.;strain=mix(float(B.w),float(D.w),t)/65535.;
}
vec3 localPoint(vec3 p,int owner){
 vec4 a=site(owner,0),b=site(owner,1);vec3 screen=tankPoint(p,CARRIER_CAM,uAspect);
 float D=(a.z-screen.z)/.021,mag=5./(5.+D),scale=a.w/b.x;
 float dx=(screen.x-a.x)*max(1.,uAspect)/(scale*mag)+(a.x-.5)*.19*D;
 float v=(screen.y-a.y)/(scale*mag*min(1.,uAspect))+(a.y-.5)*.12*D;
 float dy=v*cos(.28)-D*sin(.28),wz=-v*sin(.28)-D*cos(.28);
 float wx=dx*cos(b.z)-dy*sin(b.z),y=dx*sin(b.z)+dy*cos(b.z);
 return vec3(wx*cos(b.y)-wz*sin(b.y),y,wx*sin(b.y)+wz*cos(b.y));
}
`;

// The same finite cubic support decides packet acceptance and deposition.
// Its rejected complement remains free ink, rather than silently falling
// outside the bounded receiver atlas during early collection.
const MATERIAL_BODY_ACCEPTANCE=/*glsl*/`
float bodyAcceptance(vec3 at,int cells){
 vec3 f=fract(at);ivec3 lower=ivec3(floor(at));
 vec3 w0=pow(1.-f,vec3(3))/6.,w1=(4.-6.*f*f+3.*f*f*f)/6.,w2=(1.+3.*f+3.*f*f-3.*f*f*f)/6.,w3=f*f*f/6.,accepted=vec3(0);
 for(int k=0;k<4;k++){
  ivec3 c=lower+k-1;vec3 w=k==0?w0:k==1?w1:k==2?w2:w3;
  accepted+=w*vec3(c.x>=0&&c.x<cells?1.:0.,c.y>=0&&c.y<cells?1.:0.,c.z>=0&&c.z<cells?1.:0.);
 }
 return clamp(accepted.x*accepted.y*accepted.z,0.,1.);
}
`;

// The current cache contains the same highp Hermite result used everywhere
// else, so repeated ribbon vertices and head slices need only one texel fetch.
const MATERIAL_CACHED_NODE=/*glsl*/`
uniform sampler2D uCurrent;
uniform bool uUseCurrent;
void drawNode(int id,out vec3 p,out float phase,out float strain,out float q){
 if(uUseCurrent){vec4 current=texelFetch(uCurrent,ivec2(id%256,id/256),0);p=current.xyz;phase=current.w;strain=0.;q=materialTime(id);}
 else node(id,p,phase,strain,q);
}
`;

export const INK_MATERIAL_HEAD_MASK_VS=/*glsl*/`#version 300 es
${MATERIAL_NODE}
${MATERIAL_CACHED_NODE}
${INK_HEAD_FRAME}
${SWIM_GLSL}
${INK_SWIM_BOUNDS}
${INK_MATERIAL_MASK_MAIN}
`;
export const INK_MATERIAL_HEAD_MASK_FS=INK_MATERIAL_MASK_FS;

// The free jet and the deposited anatomy have different local charts.
// Let the projected material inherit its collector's parallax as the
// branch twists off. Compact the outermost loose filaments smoothly.
const CARRIED_DYE=/*glsl*/`
uniform vec4 uCollector[32];
vec3 carriedDye(int owner,vec2 screen,float depth){
 float pull=smoothstep(.69,.815,uMaterialP);
 if(pull==0.)return vec3(screen,depth);
 vec4 cup=uCollector[owner],source=site(owner,0);
 float unit=source.w*min(1.,uAspect)/site(owner,1).x;
 vec2 local=(screen-source.xy)*vec2(uAspect,1.)/unit;
 float opening=1./sqrt(1.+.15*dot(local,local)*pull);
 return mix(vec3(screen,depth),vec3(cup.xy+local*opening*cup.w/vec2(uAspect,1.),cup.z+depth-source.z),pull);
}
`;

export const INK_MATERIAL_SPLAT_VS=/*glsl*/`#version 300 es
${MATERIAL_NODE}
${CARRIED_DYE}
${MATERIAL_CACHED_NODE}
${INK_HEAD_FRAME}
uniform int uLayer,uLayerCount;
out vec2 vPoint;
flat out vec2 vCurveA,vCurveC,vMass,vConnected;
flat out vec4 vRibbon;
flat out vec2 vJet;
flat out vec4 vMaterial;
flat out float vDepth,vPhase;
vec2 curve(vec2 a,vec2 c,float t){return a*(1.-t)*(1.-t)+c*t*t;}
void main(){
 int id=gl_InstanceID;
 // A membrane parcel has exactly one free-material representation. Its
 // signed chart links must never reach the old one-dimensional splat path.
 if(meta(id,3).z<0.){gl_Position=vec4(3,3,3,1);return;}
 vec4 m=meta(id,0),target=meta(id,1),event=meta(id,2),links=meta(id,3);
 float q=materialTime(id),born=smoothstep(event.x,event.x+.006,uProgress),attached=materialEase(event.y,event.z,q);
 if(born<=0.||attached>=1.){gl_Position=vec4(3,3,3,1);return;}
 vec3 p;float phase,strain;drawNode(id,p,phase,strain,q);vPhase=phase;
 vec3 at=tankPoint(p,uCam,uAspect);
 vec3 moving=carriedDye(int(m.z),at.xy,at.z);
 float center=clamp(moving.z,0.,1.)*float(uLayerCount)-.5;
 float z0=clamp(floor(center),0.,float(uLayerCount-1)),z1=clamp(floor(center)+1.,0.,float(uLayerCount-1));
 vDepth=(float(uLayer)==z0?1.-fract(center):0.)+(float(uLayer)==z1?fract(center):0.);
 if(born<=0.||attached>=1.||vDepth<=0.){gl_Position=vec4(3,3,3,1);return;}
 float nearEye=1.-smoothstep(.781,.825,uMaterialP)*(1.-smoothstep(0.,.017,uCollector[int(m.z)].w));
 if(nearEye==0.){gl_Position=vec4(3,3,3,1);return;}
 bool head=int(links.z)==id&&int(links.w)==id;
 float atlasShare=0.,sigma=0.;mat3 basis=mat3(1.);vJet=vec2(2.,0.);
 if(head){basis=headBasis(links.xy,event.w,max(0.,q-event.x));vec4 center,extent;headFrame(plumeOf(m.w),center,extent);sigma=headSigma(plumeOf(m.w),target.w,q,event.x,attached,born,extent.xyz,basis);atlasShare=headShare(p,center.xyz,extent.xyz,headSupport(sigma,basis));vJet=jetProfile(p,center.xyz,extent.xyz,q);}
 if(atlasShare>=1.){gl_Position=vec4(3,3,3,1);return;}
 vec3 pa=p,pb=p;float sa,sb,qa=q,qb=q,aa,ab;if(!head){drawNode(int(links.z),pa,sa,aa,qa);drawNode(int(links.w),pb,sb,ab,qb);}
 vec3 left=tankPoint(pa,uCam,uAspect),right=tankPoint(pb,uCam,uAspect);
 vec2 A=.5*(left.xy-at.xy)*vec2(uAspect,1),C=.5*(right.xy-at.xy)*vec2(uAspect,1);
 // Source columns use viewport-height units even on a narrow screen. Their
 // connected intervals must not inherit the short-side capture reach: that
 // clipped healthy phone stems into dashes before any receiver pulled them.
 // As either endpoint enters its curved approach, recover the bounded reach
 // that keeps differently owned material from spanning the whole viewport.
 vec4 previousEvent=meta(int(links.z),2),nextEvent=meta(int(links.w),2);
 float gathering=materialEase(max(event.x+${INK_FREE_PLUNGE},event.y-${INK_MATERIAL_APPROACH}),event.y,q);
 vec2 neighborGather=vec2(materialEase(max(previousEvent.x+${INK_FREE_PLUNGE},previousEvent.y-${INK_MATERIAL_APPROACH}),previousEvent.y,qa),materialEase(max(nextEvent.x+${INK_FREE_PLUNGE},nextEvent.y-${INK_MATERIAL_APPROACH}),nextEvent.y,qb));
 float va=meta(int(links.z),3).y,vb=meta(int(links.w),3).y;
 vec2 sourceReach=.04+.60*abs(vec2(va,vb)-links.y);
 vec2 capture=max(vec2(gathering),neighborGather);
 vec2 reach=mix(sourceReach,vec2(.075*min(1.,uAspect)),capture);
 vec2 taper=1.-smoothstep(reach,reach*2.,vec2(length(A),length(C)));
 // A fold can belong to two neighbours in the jet. When they feed different
 // pieces, retract both halves onto their own moving parcels. The normalized
 // short-arc kernel keeps the pigment as the connecting span contracts.
 bvec2 splitting=notEqual(vec2(meta(int(links.z),0).z,meta(int(links.w),0).z),vec2(m.z));
 taper*=mix(vec2(1.),1.-smoothstep(vec2(.04),vec2(.62),capture),splitting);
 vConnected=vec2(int(links.z)!=id?1.:0.,int(links.w)!=id?1.:0.)*taper*(1.-attached);
 A*=taper.x*(1.-attached);C*=taper.y*(1.-attached);
 float r=max(.0023,target.w*.54)*mix(1.04,.88,phase),arc=0.;vec2 prev=A;
 for(int j=1;j<=4;j++){vec2 next=curve(A,C,float(j)*.25);arc+=length(next-prev);prev=next;}
 // Reserve the full spread of both rolling lips and their filtering tails.
 float wide=r*2.25,margin=wide*2.8;vec2 lo=min(vec2(0),min(A,C))-margin,hi=max(vec2(0),max(A,C))+margin;
 vec2 corner=vec2(gl_VertexID & 1,gl_VertexID >> 1);
 vPoint=mix(lo,hi,corner);gl_Position=vec4(carriedDye(int(m.z),at.xy+vPoint/vec2(uAspect,1),at.z).xy*2.-1.,0,1);
 vCurveA=A;vCurveC=C;vRibbon=vec4(r,wide,arc,event.w);
 // At the shared midpoint both neighbours evaluate the same fold phase,
 // even when they are being gathered by different local clocks.
 vec3 materialAlong=vec3(va,links.y,vb)+.22*(vec3(qa,q,qb)-event.x);
 vMaterial=vec4(.5*(materialAlong.x+materialAlong.y),materialAlong.y,.5*(materialAlong.y+materialAlong.z),links.x);
 if(head){
  // Project an actual 3D Gaussian ellipsoid through the same tank camera.
  // Low-discrepancy toroidal parcels overlap into one rolled, entraining head.
  vec3 metric=vec3(max(1.,uAspect),1,1);
  vec2 x=(tankPoint(p+basis[0]*sigma*inkHeadAxes.x/metric,uCam,uAspect).xy-at.xy)*vec2(uAspect,1);
  vec2 y=(tankPoint(p+basis[1]*sigma*inkHeadAxes.y/metric,uCam,uAspect).xy-at.xy)*vec2(uAspect,1);
  vec2 z=(tankPoint(p+basis[2]*sigma*inkHeadAxes.z/metric,uCam,uAspect).xy-at.xy)*vec2(uAspect,1);
  float xx=max(1e-8,x.x*x.x+y.x*y.x+z.x*z.x),xy=x.x*x.y+y.x*y.y+z.x*z.y,yy=max(1e-8,x.y*x.y+y.y*y.y+z.y*z.y);
  float sx=sqrt(xx),shear=xy/sx,sy=sqrt(max(1e-9,yy-shear*shear));
  vCurveA=vec2(1./sx,-shear/(sx*sy));vCurveC=vec2(0,1./sy);
  vec2 extent=inkHeadProjectedSupport*sqrt(vec2(xx,yy));vPoint=mix(-extent,extent,corner);
  gl_Position=vec4(carriedDye(int(m.z),at.xy+vPoint/vec2(uAspect,1),at.z).xy*2.-1.,0,1);
  vConnected=vec2(-1);vRibbon=vec4(sigma,0,6.283185*sx*sy*.9801589,event.w);
 }
 vMass=nearEye*${CLOUD_GATHER_GLSL}*vec2(1.-m.y,m.y)*m.x*uFreeScale[plumeOf(m.w)]*born*(1.-attached)*(1.-atlasShare)*(head?1.-receiverCoreShare(event,q):1.);

}`;
export const INK_MATERIAL_SPLAT_FS=/*glsl*/`#version 300 es
precision highp float;
in vec2 vPoint;
flat in vec2 vCurveA,vCurveC,vMass,vConnected;
flat in vec4 vRibbon,vMaterial;
flat in vec2 vJet;
flat in float vDepth,vPhase;
out vec4 o;
${INK_HEAD_WARP}
vec2 curve(float t){return vCurveA*(1.-t)*(1.-t)+vCurveC*t*t;}
// A finite line convolved with a compact parabolic kernel. Adjacent ends
// join smoothly and its integral stays one even when a segment contracts.
float axialDensity(float s,float arc,float h){
 if(arc<.001*h){
  float x=(s-.5*arc)/h;
  return .75/h*max(0.,1.-x*x);
 }
 float lo=clamp((s-arc)/h,-1.,1.),hi=clamp(s/h,-1.,1.);
 return .75/arc*(hi-lo)*(1.-(hi*hi+hi*lo+lo*lo)/3.);
}
void main(){
 float pixelWidth=max(abs(dFdx(vPoint.x)),abs(dFdy(vPoint.y)));
 if(vConnected.x<0.){
  vec2 q=mat2(vCurveA,vCurveC)*vPoint;
  // Composed shears preserve area while carrying a rolled, irregular skin.
  q=inkHeadWarp(vec3(q,0),vRibbon.w).xy;
  float d=dot(q,q);if(d>7.84)discard;
  float profile=mix(exp(-.5*d),6.283185*.9801589*jetMarginal(d,vJet.x),vJet.y);
  vec2 mass=vMass*(profile/vRibbon.z*vDepth);o=vec4(mass,mass*vPhase);return;
 }
 vec2 chord=vCurveC-vCurveA;
 float t=clamp(dot(vPoint-vCurveA,chord)/max(dot(chord,chord),1e-10),0.,1.);
 if(dot(curve(.5)-vPoint,curve(.5)-vPoint)<dot(curve(t)-vPoint,curve(t)-vPoint))t=.5;
 vec2 dd=2.*(vCurveA+vCurveC);
 for(int i=0;i<3;i++){
  vec2 p=curve(t),d=2.*mix(-vCurveA,vCurveC,t);
  float den=dot(d,d)+dot(p-vPoint,dd);
  if(abs(den)>1e-9)t=clamp(t-dot(p-vPoint,d)/den,0.,1.);
 }
 vec2 delta=vPoint-curve(t),tangent=mix(-vCurveA,vCurveC,t);
 // At a strand tip the repeated endpoint has zero Bezier derivative.
 // Continue along the strand before convolving its cap in that frame.
 if(dot(tangent,tangent)<=1e-13)tangent=chord;
 tangent=dot(tangent,tangent)>1e-13?normalize(tangent):vec2(0.,1.);
 vec2 normal=vec2(-tangent.y,tangent.x);
 float along=vMaterial.x*(1.-t)*(1.-t)+2.*vMaterial.y*t*(1.-t)+vMaterial.z*t*t;
 float r=vRibbon.x,arc=vRibbon.z;
 float fromSpeed=length(vCurveA),toSpeed=length(vCurveC);
 float s=arc*(t+t*(1.-t)*(fromSpeed-toSpeed)/max(1e-8,fromSpeed+toSpeed))+dot(delta,tangent);
 float axial=axialDensity(s,arc,2.15*r);
 if(axial<=0.)discard;

 // Entrained pigment has a full cross-section even while its shoulders
 // roll away from the jet. The two shoulders carry equal and opposite
 // first moments around the heavier central fold.
 float theta=vRibbon.w+along*(8.4+5.2*along)+.85*sin(5.3*along-.7*vRibbon.w);
 float turn=sin(theta),connected=mix(vConnected.x,vConnected.y,t);
 float spread=r*turn*(2.8+.52*cos(.58*theta+vMaterial.w))*connected;
 vec3 massFraction=vec3(.18,.12,.70);
 vec3 axis=spread*vec3(massFraction.y,-massFraction.x,0.)/(massFraction.x+massFraction.y);
 vec3 widths=r*mix(vec3(1.,1.,1.14),vec3(.66,.87,1.14),connected);
 // Convolution with the pixel footprint keeps narrow rolled lips resolved
 // on the low-resolution optical layers. Each Gaussian is normalized again
 // at its filtered width, preserving pigment as sampling resolution changes.
 widths=sqrt(widths*widths+pixelWidth*pixelWidth/12.);
 vec3 x=(dot(delta,normal)-axis)/widths;
 vec3 profile=.39894228*exp(-.5*x*x)/widths;
 float kernel=axial*dot(massFraction,profile);
 vec2 mass=vMass*(kernel*vDepth);o=vec4(mass,mass*vPhase);
}
`;

// Every chart parcel owns one connected cell. The last two nodes split the
// final grid interval, so boundary material is neither discarded nor doubled.
// The fragment stage integrates this parcel's mass through the actual surface
// Jacobian; tessellation changes shape detail without adding pigment.
export const INK_MATERIAL_SHEET_VS=/*glsl*/`#version 300 es
${MATERIAL_NODE}
${CARRIED_DYE}
${INK_HEAD_FRAME}
${MEMBRANE_PROFILE_GLSL}
uniform sampler2D uCurrent,uPackets;
uniform int uSheetOffset,uSheetDivisions,uMistSamples;
uniform vec2 uSize;
out vec3 vTank,vNormal;
out float vCarriedDepth;
out vec2 vPatch,vGlobalUV;
out float vPhase,vMistDepth;
flat out float vMistRadius2;
flat out float vMass,vThickness,vWidth,vWhite,vProfileScale,vHeadPhase,vSheetSeed;
flat out int vDrop;
flat out vec3 vHeadCenter,vHeadHalf;
vec3 metric(vec3 p){return p*vec3(uAspect,1,1);}
vec4 currentNode(int id){return texelFetch(uCurrent,ivec2(id%256,id/256),0);}
// Catmull-Rom interpolation and its first derivative. At a chart border
// the clamped controls coincide. Add their weights before fetching them.
void sheetWeights(float t,int start,int count,out vec4 w,out vec4 slope){
 float t2=t*t,t3=t2*t;
 w=.5*vec4(-t+2.*t2-t3,2.-5.*t2+3.*t3,t+4.*t2-3.*t3,-t2+t3);
 slope=.5*vec4(-1.+4.*t-3.*t2,-10.*t+9.*t2,1.+8.*t-9.*t2,-2.*t+3.*t2);
 if(start==0){w.y+=w.x;slope.y+=slope.x;w.x=0.;slope.x=0.;}
 if(start==count-2){w.z+=w.w;slope.z+=slope.w;w.w=0.;slope.w=0.;}
}
void main(){
 int cell=gl_InstanceID/max(1,uMistSamples*uMistSamples);
 int texel=uSheetOffset+cell,id=int(texelFetch(uNodes,ivec2(texel%256,texel/256),0).r);
 vec4 m=meta(id,0),target=meta(id,1),event=meta(id,2),links=meta(id,3);
 vec4 current=currentNode(id);vec3 p=current.xyz;float q=materialTime(id),attached=materialEase(event.y,event.z,q);
 float born=smoothstep(event.x,event.x+.006,uProgress);
 float mist=inkMistShare(q);
 if(born<=0.||attached>=1.||(uMistSamples>0?mist<=0.:mist>=1.)){gl_Position=vec4(3,3,3,1);return;}
 int uid=-int(links.z)-1,vid=int(links.w);
 vec2 step=vec2(meta(uid,3).x-links.x,meta(vid,3).y-links.y);
 ivec2 dims=ivec2(round(1./abs(step)))+1,own=ivec2(round(links.xy*vec2(dims-1)));
 int base=id-own.y*dims.x-own.x;
 vec2 span=mix(vec2(1.),vec2(.5),greaterThanEqual(own,dims-2));
 int stride=uSheetDivisions+1;
 if(uMistSamples>0){
  int sampleId=gl_InstanceID%(uMistSamples*uMistSamples);
  vPatch=(vec2(sampleId%uMistSamples,sampleId/uMistSamples)+.5)/float(uMistSamples);
 }else{
  vPatch=vec2(gl_VertexID%stride,gl_VertexID/stride)/float(uSheetDivisions);
 }
 vec2 coordinate=vec2(own)+sign(step)*vPatch*span;
 ivec2 lower=min(ivec2(floor(coordinate)),dims-2);vec2 f=coordinate-vec2(lower);
 vGlobalUV=coordinate/vec2(dims-1);
 vec2 bounds0=links.xy,bounds1=links.xy+sign(step)*span/vec2(dims-1),delta=bounds1-bounds0;
 float ownedArea=abs(delta.x*delta.y),profileIntegral=inkMembraneCellIntegral(min(bounds0,bounds1),max(bounds0,bounds1));
 vProfileScale=ownedArea/max(profileIntegral,1e-12);
 vec4 wx,sx,wy,sy;
 sheetWeights(f.x,lower.x,dims.x,wx,sx);
 sheetWeights(f.y,lower.y,dims.y,wy,sy);
 vec4 samplePoint=vec4(0);vec3 du=vec3(0),dv=vec3(0);
 for(int y=0;y<4;y++){
  if(wy[y]==0.&&sy[y]==0.)continue;
  int row=base+(lower.y+y-1)*dims.x+lower.x-1;
  vec4 rowPoint=vec4(0);vec3 rowTangent=vec3(0);
  for(int x=0;x<4;x++){
   if(wx[x]==0.&&(sx[x]==0.||wy[y]==0.))continue;
   vec4 n=currentNode(row+x);
   rowPoint+=wx[x]*n;rowTangent+=sx[x]*n.xyz;
  }
  samplePoint+=wy[y]*rowPoint;du+=wy[y]*rowTangent;dv+=sy[y]*rowPoint.xyz;
 }
 vec3 surface=samplePoint.xyz;
 vPhase=clamp(samplePoint.w,0.,1.);vMistDepth=0.;vMistRadius2=0.;
 // A chart with just two controls across its throat still carries a bowed
 // free lip between them. Reconstruct that missing cross-sectional arc
 // from its live roots. Both boundary trajectories remain exact. The same
 // moving arc supplies the normal, so the light turns around its edge.
 if(dims.x==2&&mist>0.){
  float u=vGlobalUV.x,free=mist;
  vec3 root0=currentNode(base).xyz,root1=currentNode(base+1).xyz;
  vec3 lateral=vec3(1.,.18,1.),fromRoot=(surface-mix(root0,root1,u))*lateral;
  float bow=free*.88*4.*u*(1.-u),slope=free*3.52*(1.-2.*u);
  surface+=bow*fromRoot;
  du+=slope*fromRoot+bow*(du-(root1-root0))*lateral;
  dv+=bow*dv*lateral;
 }
 // A chart shares one source and one receiver. Its neighboring cells must
 // therefore evaluate the exact same cubic surface while it is gathered;
 // scaling cells about independent centers would tear open artificial seams.
 vTank=surface;
 vec3 U=metric(du*span.x),V=metric(dv*span.y);
 vNormal=normalize(cross(U,V)+vec3(1e-12));
 float accepted=0.;if(attached>0.)for(int packet=0;packet<4;packet++){int i=cell*4+packet;accepted+=texelFetch(uPackets,ivec2(i%256,i/256),0).w;}
 vMass=m.x*born*((1.-attached)*uFreeScale[plumeOf(m.w)]+attached*(1.-clamp(accepted,0.,1.)));vThickness=max(.00012,target.w);vWhite=m.y;vSheetSeed=event.w;
 // This finite-thickness bound is uniform for the whole parcel cell. Using
 // a per-vertex width with a flat varying would change optical depth at
 // every tessellation triangle even on a perfectly continuous surface.
 vec3 cellU=metric(currentNode(uid).xyz-p)*span.x,cellV=metric(currentNode(vid).xyz-p)*span.y;
 vWidth=max(2.*vThickness,sqrt(max(1e-12,length(cross(cellU,cellV)))));
 vec4 headCenter,headHalf;vDrop=plumeOf(m.w);headFrame(vDrop,headCenter,headHalf);vHeadCenter=headCenter.xyz;vHeadHalf=headHalf.xyz;vHeadPhase=headCurrentPhase(vDrop);
 float projectionW=tankW(vTank.z,uCam);
 vec3 point=tankPoint(vTank,uCam,uAspect);
 vec2 screen=point.xy;
 if(uMistSamples>0){
  // Resolve a suspended fold as a ribbon of overlapping three-dimensional
  // dye packets. Near a grazing turn the camera sees their finite thickness.
  // Each packet takes its exact area integral of the parent material cell.
  float count=float(uMistSamples);
  vec2 halfStep=.5*abs(delta)/count,center=vGlobalUV;
  float share=inkMembraneCellIntegral(center-halfStep,center+halfStep)/max(profileIntegral,1e-12);
  vec3 A=U*(.62*sign(step.x)/count),B=V*(.62*sign(step.y)/count);
  float feather=smoothstep(.12,.82,center.y);
  float normalSigma=vThickness*mix(.72,1.,vWhite)*(.33+.87*feather)*smoothstep(event.x,event.x+.055,q);
  vec3 C=vNormal*normalSigma;
  // Jacobian of the perspective projection in physical tank coordinates.
  float k=tankK(uCam);
  float shear=tankShear(1.,uCam,uAspect)-tankShear(0.,uCam,uAspect);
  vec3 jx=vec3(tankScale(uCam)/uAspect,0.,shear+(screen.x-.5)*k)/projectionW;
  vec3 jy=vec3(0.,-uCam.z,-uCam.y+(screen.y-uCam.x-.5*uCam.y)*k)/projectionW;
  vec3 x=vec3(dot(jx,A),dot(jx,B),dot(jx,C)),y=vec3(dot(jy,A),dot(jy,B),dot(jy,C));
  vec2 pixel=.45/uSize;
  float xx=dot(x,x)+pixel.x*pixel.x,xy=dot(x,y),yy=dot(y,y)+pixel.y*pixel.y;
  float det=max(1e-24,xx*yy-xy*xy);
  // Convert the projected column to area normal to the camera ray.
  // Every varying on this footprint is affine in vPatch. Tightening
  // the footprint therefore preserves the dye, depth and its gradients.
  vMass*=mist*share*length(cross(jx,jy))*inversesqrt(det);
  // A diminishing packet often cannot reach the fragment's optical
  // threshold, even at the maximum possible concentration of its dyes.
  // Invert the same finite Gaussian to exclude exactly these empty tails.
  float peak=inkMistKernel(0.)*vMass*240.*${MIST_MAX_GAIN}.*${CLOUD_GATHER_GLSL};
  if(peak<${MIST_ALPHA_CUTOFF}){gl_Position=vec4(3,3,3,1);return;}
  float tail=exp(-.5*INK_MIST_RADIUS*INK_MIST_RADIUS);
  float radius=sqrt(max(0.,-2.*log(tail+(1.-tail)*${MIST_ALPHA_CUTOFF}/peak)));
  vMistRadius2=radius*radius;vPatch=radius*(2.*vec2(gl_VertexID&1,gl_VertexID>>1)-1.);
  float sigmaX=sqrt(xx);
  vec2 offset=vec2(sigmaX*vPatch.x,(xy*vPatch.x+sqrt(det)*vPatch.y)/sigmaX);
  vec2 inverse=vec2(yy*offset.x-xy*offset.y,xx*offset.y-xy*offset.x)/det;
  vec3 conditional=x*inverse.x+y*inverse.y;
  vMistDepth=conditional.z;
  vTank+=(A*conditional.x+B*conditional.y+C*conditional.z)/vec3(uAspect,1,1);
  vGlobalUV+=delta*(.62/count)*conditional.xy;
  screen+=offset;
 }else vMass*=1.-mist;
 vec3 carried=carriedDye(int(m.z),screen,point.z);
 vMass*=1.-smoothstep(.781,.825,uMaterialP)*(1.-smoothstep(0.,.017,uCollector[int(m.z)].w));
 vCarriedDepth=carried.z;
 gl_Position=vec4((carried.xy*2.-1.)*projectionW,0,projectionW);
}`;

// A current-frame evaluation cache, never simulation state. The same sampled
// parcel positions support all bicubic chart vertices without repeating the
// four-key Hermite decoder for every control and tessellation vertex.
export const INK_MATERIAL_CURRENT_VS=/*glsl*/`#version 300 es
${MATERIAL_NODE}
${MATERIAL_APPROACH_GLSL}
${INK_PLUME_VORTEX_GLSL}
${INK_PLUME_ROLL}
uniform float uJetDrift;
out vec4 vCurrent;
void main(){
 int id=gl_VertexID;
 vec3 p;float phase,strain,q;
 node(id,p,phase,strain,q);
 // Displace the actual parcels before density deposition. The volume, mask,
 // membrane vertices and transfer kernels then see the same moving skin.
 int drop=plumeOf(meta(id,0).w);
 vec4 params=plumeFlowParams(drop,q,uAspect);
 float activeFlow=inkFreeLip(params,q);
 if(activeFlow>0.){
  vec4 frame=plumeFlowFrame(p.y,drop,params,uAspect);
  float width=max(.012,frame.z);
  vec2 radial=(p.xz-frame.xy)*vec2(max(1.,uAspect),1.)/width;
  vec3 local=vec3(radial.x,frame.w*frame.z/width,radial.y);
  float lipY=params.w+.006*jetRelease(params.x/.075);
  float tilt=plumeHeadTilt(p.y-.006*jetRelease(params.x/.075),params);
  vec4 pose=vec4(0.);
  if(tilt>0.){
   pose=plumeLipPose(drop,params,uAspect);
   local=mix(local,plumeLipSection(p,pose,lipY,width,uAspect),tilt);
  }
  float turn=plumeRollClock(drop,q,uJetDrift),seed=inkJetSource[drop].z;
  vec4 links=meta(id,3),event=meta(id,2);
  bool turning=int(links.z)==id&&int(links.w)==id&&links.y>=1.;
  float scrub=plumeRollClock(drop,q,0.);
  vec3 motion;
  vec3 limit=vec3(${INK_ROLL_RADIAL_REACH},${INK_ROLL_AXIAL_REACH},${INK_ROLL_RADIAL_REACH});
  if(turning){
   float angle=6.28318530718*links.x,mark=6.28318530718*fract(links.y);
   vec3 before=inkRollParcelPoint(angle,mark,seed,scrub,links.y>=2.);
   vec3 live=inkRollParcelPoint(angle,mark,seed,turn,links.y>=2.);
   // Start this displacement only when this splash has reached the
   // head. While it travels down the trunk the previous pulse keeps turning.
   int round=int(meta(id,0).w)/16;
   float age=max(0.,q-event.x);
   float join=round==0?1.:jetRelease(age/(.245+.014*float(round%3)));
   float born=jetRelease(age/.075);
   float widthRatio=born*(round==0?1.:.25+.75*join)/max(.0001,jetRelease(params.x/.075));
   float engagement=round==0?jetRelease((age-.020)/.132):jetRelease((age-.081)/(.164+.014*float(round%3)));
   engagement*=1.-materialEase(materialRollApproach(event),event.y,q);
   vec2 portrait=inkLipProjection(live.y,uAspect);
   live.xy*=portrait;
   motion=(live-before)*(engagement*widthRatio);
   limit=vec3(${INK_FOLD_REACH});
  }else{
   float along=clamp(p.y/max(.001,params.z),0.,1.);
   motion=inkBoundedSurge(local,inkFeedOffset(local,along,seed,turn,scrub),uAspect);
  }
  if(tilt>0.){
   // The packed bounds include the live motion in tank coordinates.
   // Turn the rim around its tangent, retaining those per-axis limits.
   motion=clamp(mix(motion,plumeTurnVector(motion,pose.zw),tilt),-limit,limit);
  }
  if(links.z<0.){
   // The issuing root shares the pressure wave of the dense feed. Its
   // trailing surface curls in a slower lateral eddy. This is applied to
   // the live material controls so neighboring cells and deposits agree.
   float margin=links.y,freeEdge=margin*margin*(3.-2.*margin);
   float chartSeed=meta(id,2).w;
   vec2 outward=normalize(radial+vec2(.0001)),side=vec2(-outward.y,outward.x);
   float crossSheet=links.x-.5;
   float beat=(.57+.09*sin(chartSeed))*turn+chartSeed;
   float delayed=beat+.46*sin(.63*beat+chartSeed)-2.8*margin+1.12*crossSheet;
   float opening=smoothstep(-.78,.82,sin(delayed));
   // A tongue of pigment opens first at one corner. As it folds inward
   // a slower cross-current holds its thin margin near the shedding depth.
   float lip=margin*margin*(.5+.5*sin(1.8*beat-4.1*margin+chartSeed));
   vec2 spread=outward*(.97*opening-.33-.26*lip)
                +side*((.36+.24*opening)*cos(delayed)+.56*crossSheet*opening);
   vec3 stirring=vec3(spread.x,.32*cos(delayed)-.29*lip+.24*crossSheet*opening,spread.y);
   motion=mix(motion,stirring,freeEdge);
  }
  p+=motion*width*activeFlow*smoothstep(0.,1.2*width,p.y)/vec3(max(1.,uAspect),1.,1.);
 }
 vCurrent=vec4(p,phase);gl_PointSize=1.;
 gl_Position=vec4((vec2(id%256,id/256)+.5)/vec2(256,(uCount+255)/256)*2.-1.,0,1);
}
`;
export const INK_MATERIAL_CURRENT_FS=/*glsl*/`#version 300 es
precision highp float;in vec4 vCurrent;out vec4 o;void main(){o=vCurrent;}
`;

// Four Gaussian packets carry the finite mass of an owned membrane cell
// into the body cache. The static profile-adapted rule integrates bicubic
// first moments exactly; its four weights always sum to the original parcel.
export const INK_MATERIAL_PACKET_VS=/*glsl*/`#version 300 es
${MATERIAL_NODE}
${MATERIAL_BODY_ACCEPTANCE}
uniform sampler2D uCurrent,uQuadrature;
uniform int uSheetOffset,uSheetCount,uCells;
out vec4 vCurrent;
vec3 currentPosition(int id){return texelFetch(uCurrent,ivec2(id%256,id/256),0).xyz;}
vec3 packetCubic(vec3 a,vec3 b,vec3 c,vec3 d,float t){return .5*(2.*b+(-a+c)*t+(2.*a-5.*b+4.*c-d)*t*t+(-a+3.*b-3.*c+d)*t*t*t);}
int ruleIndex(int dimension,int own){return dimension*(dimension-1)/2-1+own;}
void main(){
 int packet=gl_VertexID,index=packet/4,corner=packet%4,list=uSheetOffset+index;
 int id=int(texelFetch(uNodes,ivec2(list%256,list/256),0).r);
 vec4 links=meta(id,3),event=meta(id,2);
 int uid=-int(links.z)-1,vid=int(links.w);
 vec2 step=vec2(meta(uid,3).x-links.x,meta(vid,3).y-links.y);
 ivec2 dims=ivec2(round(1./abs(step)))+1,own=ivec2(round(links.xy*vec2(dims-1)));
 int base=id-own.y*dims.x-own.x;
 ivec2 lower=own-ivec2(own.x==dims.x-1?1:0,own.y==dims.y-1?1:0);
 vec4 U=texelFetch(uQuadrature,ivec2(ruleIndex(dims.x,own.x),0),0),V=texelFetch(uQuadrature,ivec2(ruleIndex(dims.y,own.y),1),0);
 int ix=corner%2,iy=corner/2;vec2 t=vec2(ix==0?U.x:U.y,iy==0?V.x:V.y);
 vec3 rows[4];
 for(int y=0;y<4;y++){
  vec3 points[4];for(int x=0;x<4;x++){ivec2 at=clamp(lower+ivec2(x-1,y-1),ivec2(0),dims-1);points[x]=currentPosition(base+at.y*dims.x+at.x);}
  rows[y]=packetCubic(points[0],points[1],points[2],points[3],t.x);
 }
 vec3 surface=packetCubic(rows[0],rows[1],rows[2],rows[3],t.y),nodePosition=currentPosition(id);
 float attached=materialEase(event.y,event.z,materialTime(id)),pull=materialEase(0.,1.,attached);
 float weight=(ix==0?U.z:U.w)*(iy==0?V.z:V.w);
 // Collapse onto the same original target parcel with zero velocity and
 // acceleration at either endpoint. Reference support is unchanged at one.
 vec3 transferred=mix(surface,nodePosition,pull);int owner=int(meta(id,0).z);
 float tall=site(owner,1).x;vec3 extent=${BODY_KERNEL_EXTENT_SCALE.toFixed(5)}*vec3(1.5,max(1.4,tall*1.4),1.5);
 float accepted=bodyAcceptance((localPoint(transferred,owner)/extent+.5)*float(uCells)-.5,uCells);
 vCurrent=vec4(transferred,weight*accepted);gl_PointSize=1.;
 gl_Position=vec4((vec2(packet%256,packet/256)+.5)/vec2(256,(uSheetCount*4+255)/256)*2.-1.,0,1);
}`;
export const INK_MATERIAL_PACKET_FS=INK_MATERIAL_CURRENT_FS;

// A current-frame reduction, not a prepared global-time average: each source
// receives its actual still-free core mass and its transported phase moment.
// Scaling both moments keeps tiny newborn masses out of half-float underflow;
// the scale cancels exactly when reconstructing the local mean phase. Each
// source distributes its own parcels evenly over the partial sums.
export const INK_MATERIAL_HEAD_PHASE_VS=/*glsl*/`#version 300 es
${MATERIAL_NODE}
${MATERIAL_CACHED_NODE}
out vec2 vMoments;
void main(){
 int list=uCount*4+gl_VertexID;
 vec2 entry=texelFetch(uNodes,ivec2(list%256,list/256),0).rg;int id=int(entry.x);
 vec4 m=meta(id,0),event=meta(id,2);vec3 p;float phase,strain,q;drawNode(id,p,phase,strain,q);
 float born=smoothstep(event.x,event.x+.006,uProgress),attached=materialEase(event.y,event.z,q);
 float mass=4096.*m.x*uFreeScale[plumeOf(m.w)]*born*(1.-attached);vMoments=mass*vec2(1,clamp(phase,0.,1.));
 gl_PointSize=1.;gl_Position=vec4((float(plumeOf(m.w))+.5)/${INK_PLUME_COUNT}.*2.-1.,(entry.y+.5)/${INK_HEAD_MOMENT_BINS}.*2.-1.,0,1);
 if(mass<=0.)gl_Position=vec4(3,3,3,1);
}`;
export const INK_MATERIAL_HEAD_PHASE_FS=/*glsl*/`#version 300 es
precision highp float;in vec2 vMoments;out vec4 o;void main(){o=vec4(vMoments,0,0);}
`;
export const INK_MATERIAL_HEAD_PHASE_SUM_FS=/*glsl*/`#version 300 es
precision highp float;precision highp int;
uniform sampler2D uMoments;out vec4 o;
void main(){vec2 sum=vec2(0);for(int i=0;i<${INK_HEAD_MOMENT_BINS};i++)sum+=texelFetch(uMoments,ivec2(int(gl_FragCoord.x),i),0).rg;o=vec4(sum,0,0);}
`;

// Cache each live kernel in GPU memory. Every depth slice consumes the same
// pose, basis, optical moments and support; only its sample plane differs.
export const HEAD_KERNEL_FIELDS=['bounds','origin','stepAndDrop','kernel','axisX','axisY','axisZ'];
export const INK_MATERIAL_HEAD_KERNEL_VS=/*glsl*/`#version 300 es
${MATERIAL_NODE}
${MATERIAL_CACHED_NODE}
${INK_HEAD_FRAME}
${HEAD_KERNEL_FIELDS.map(name=>'out vec4 '+name+';').join('\n')}
void main(){
 gl_Position=vec4(0);gl_PointSize=1.;
 axisX=vec4(0);
 int list=uCount*4+gl_VertexID,id=int(texelFetch(uNodes,ivec2(list%256,list/256),0).r);
 vec4 m=meta(id,0),target=meta(id,1),event=meta(id,2),links=meta(id,3);
 float q=materialTime(id),born=smoothstep(event.x,event.x+.006,uProgress),attached=materialEase(event.y,event.z,q);
 if(born<=0.||attached>=1.)return;
 vec3 p;float phase,strain;drawNode(id,p,phase,strain,q);
 int drop=plumeOf(m.w);vec4 center,extent;headFrame(drop,center,extent);
 mat3 basis=headBasis(links.xy,event.w,max(0.,q-event.x));
 float sigma=headSigma(drop,target.w,q,event.x,attached,born,extent.xyz,basis);
 vec3 support=headSupport(sigma,basis);
 float share=headShare(p,center.xyz,extent.xyz,support);
 if(share<=0.)return;
 float cells=float(uHeadCells);
 bounds=vec4(max(vec2(0),floor(((p.xy-support.xy-center.xy)/(2.*extent.xy)+.5)*cells)),
             min(vec2(cells),ceil(((p.xy+support.xy-center.xy)/(2.*extent.xy)+.5)*cells)));
 vec3 stepSize=2.*extent.xyz/cells;
 origin=vec4(center.xyz-extent.xyz-p+vec3(0,0,.5*stepSize.z),support.z);
 stepAndDrop=vec4(stepSize,float(drop));
 vec2 jet=jetProfile(p,center.xyz,extent.xyz,q);
 kernel=vec4(sigma,jet.y,materialEase(event.x,event.x+.075,q)*(1.-attached),0.);
 if(uHeadCells<=28){
  vec3 voxel=stepSize*vec3(max(1.,uAspect),1,1);
  for(int axis=0;axis<3;axis++){
   vec3 delta=voxel*basis[axis]/(sigma*inkHeadAxes[axis]);
   kernel.w+=dot(delta,delta)/3.;
  }
 }
 float volume=15.74961*sigma*sigma*sigma*inkHeadAxes.x*inkHeadAxes.y*inkHeadAxes.z*min(1.,uAspect)*.9707091;
 axisX=vec4(basis[0],m.x*uFreeScale[drop]*born*(1.-attached)*(1.-receiverCoreShare(event,q))*share/volume);
 axisY=vec4(basis[1],event.w);axisZ=vec4(basis[2],jet.x);
}`;
export const INK_MATERIAL_HEAD_KERNEL_FS=/*glsl*/`#version 300 es
precision highp float;out vec4 o;void main(){o=vec4(0);}
`;
export const INK_MATERIAL_HEAD_DEPOSIT_VS=/*glsl*/`#version 300 es
precision highp float;precision highp int;
${HEAD_KERNEL_FIELDS.map((name,i)=>'layout(location='+i+') in vec4 '+name+';').join('\n')}
layout(location=7)in float aCorner;
uniform int uHeadCells;
uniform float uAspect;
uniform vec2 uAtlasSize;
out vec3 vDelta;
flat out vec4 vKernel;
flat out mat3 vBasis;
flat out float vDensity,vSeed;
flat out vec2 vJet;
void main(){
 int layer=gl_InstanceID%uHeadCells;
 float z=origin.z+float(layer)*stepAndDrop.z;
 if(axisX.w<=0.||abs(z)>origin.w){gl_Position=vec4(3,3,3,1);return;}
 int id=int(aCorner);
 vec2 grid=mix(bounds.xy,bounds.zw,vec2(id&1,id>>1));
 vec2 tile=vec2(stepAndDrop.w,float(layer))*float(uHeadCells+2);
 gl_Position=vec4((tile+grid+1.)/uAtlasSize*2.-1.,0,1);
 vDelta=vec3(origin.xy+grid*stepAndDrop.xy,z)*vec3(max(1.,uAspect),1,1);
 vBasis=mat3(axisX.xyz,axisY.xyz,axisZ.xyz);
 vKernel=kernel;vDensity=axisX.w;vSeed=axisY.w;vJet=vec2(axisZ.w,kernel.y);
}`;
export const INK_MATERIAL_HEAD_DEPOSIT_FS=/*glsl*/`#version 300 es
precision highp float;
in vec3 vDelta;
flat in vec4 vKernel;
flat in mat3 vBasis;
flat in float vDensity,vSeed;
flat in vec2 vJet;
out vec4 o;
${INK_HEAD_WARP}
void main(){
 vec3 q=transpose(vBasis)*vDelta/(vKernel.x*inkHeadAxes);
 q=inkHeadWarp(q,vSeed);
 float distanceSquared=dot(q,q);
 if(distanceSquared>9.)discard;
 // Roll two opposing pigment walls around the local material axis. In a
 // circular slice the wall is (1 + a*cos(2*theta - turn))^2. Its angular
 // mean is exactly 1+a^2/2 for every radius, depth and attachment fraction.
 // Dividing by that mean preserves the mass of the clipped Gaussian even
 // as its inner folds roll. The axis is regular because a tends to zero.
 float radialSquared=dot(q.xy,q.xy);
 float pitch=1.10,axialTwist=.55,strength=.96*vKernel.z;
 if(vKernel.w>0.){
  // Broader turns on a coarse atlas. Taper their angular contrast as the
  // estimated phase advance crosses pi radians per voxel (Nyquist).
  pitch=.40;axialTwist=.35;
  float slopeSquared=4./max(radialSquared,.001)+4.*pitch*pitch*radialSquared+axialTwist*axialTwist;
  strength*=1.-smoothstep(2.4674011,9.8696044,vKernel.w*slopeSquared);
 }
 float radialScale=strength/(radialSquared+.30);
 float amplitude=radialSquared*radialScale;
 float turn=pitch*radialSquared+axialTwist*q.z+vSeed;
 vec2 doubleAngle=vec2(q.x*q.x-q.y*q.y,2.*q.x*q.y);
 float wall=1.+radialScale*dot(doubleAngle,vec2(cos(turn),sin(turn)));
 // Fold density around a persistent bulk interior. The angular integral
 // remains one for every slice, including the smallest mobile kernels.
 float normalizedWall=mix(1.,wall*wall/(1.+.5*amplitude*amplitude),.66);
 float profile=mix(exp(-.5*distanceSquared),15.74961*.9707091*jetVolume(distanceSquared,vJet.x),vJet.y);
 float mass=vDensity*profile*normalizedWall;
 o=vec4(mass,0,0,0);
}`;

export const INK_MATERIAL_BODY_BOUNDS_VS=/*glsl*/`#version 300 es
${MATERIAL_NODE}
${BODY_BOUNDS_GLSL}
uniform int uCells,uBodyMode,uSheetOffset;
uniform sampler2D uPackets,uCurrent;
uniform bool uUseCurrent;
out vec3 vMin,vNegMax;
void main(){
 int id=gl_VertexID,packet=gl_VertexID;
 if(uBodyMode==2){int list=uSheetOffset+packet/4;id=int(texelFetch(uNodes,ivec2(list%256,list/256),0).r);}
 vMin=vec3(65504);vNegMax=vec3(65504);gl_Position=vec4(3,3,3,1);gl_PointSize=1.;
 if(uBodyMode==1&&meta(id,3).z<0.)return;
 vec4 m=meta(id,0),target=meta(id,1),event=meta(id,2);int owner=int(m.z);bool settled=uBodyMode==3;
 float q=settled?uEnd:materialTime(id);if(m.x<=0.||(!settled&&q<=event.y))return;
 vec3 p;float phase,strain;
 if(settled)p=target.xyz;
 else if(uBodyMode==2){vec4 packetData=texelFetch(uPackets,ivec2(packet%256,packet/256),0);if(packetData.w<=0.)return;p=packetData.xyz;}
 else if(uUseCurrent)p=texelFetch(uCurrent,ivec2(id%256,id/256),0).xyz;
 else node(id,p,phase,strain,q);
 vec3 local=settled?target.xyz:localPoint(p,owner);float tall=site(owner,1).x;
 vec3 extent=${BODY_KERNEL_EXTENT_SCALE.toFixed(5)}*vec3(1.5,max(1.4,tall*1.4),1.5),lo,hi;
 if(!bodyDepositBounds(local,extent,uCells,lo,hi))return;
 vMin=lo;vNegMax=-hi;gl_Position=vec4((float(owner)+.5)/32.*2.-1.,0,0,1);
}`;
export const INK_MATERIAL_BODY_BOUNDS_FS=/*glsl*/`#version 300 es
precision highp float;
in vec3 vMin,vNegMax;
layout(location=0)out vec4 lo;
layout(location=1)out vec4 negHi;
void main(){lo=vec4(vMin,0);negHi=vec4(vNegMax,0);}
`;

// Compact cubic B-spline deposits have a fixed mass sum. A subsequent local
// reconstruction smooths only the represented material, never an empty target.
export const INK_MATERIAL_BODY_VS=/*glsl*/`#version 300 es
${MATERIAL_NODE}
${MATERIAL_BODY_ACCEPTANCE}
uniform int uCells,uAtlasWidth,uAtlasHeight,uBodyMode,uSheetOffset;
uniform sampler2D uPackets,uCurrent;
uniform bool uReference,uUseCurrent;
flat out ivec2 vStencilOrigin;
flat out vec4 vWeightsX,vWeightsY;
flat out float vWeightZ,vParcelDensity,vRepresented,vPacketWeight;
flat out vec2 vMoments;
void main(){
 if(uBodyMode==4){
  gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0,1);return;
 }
 // One clipped rectangle per z slice. Instance order remains parcel, then z.
 gl_Position=vec4(3,3,3,1);
 int packet=gl_InstanceID/4,id=packet,zTap=gl_InstanceID%4;
 if(uBodyMode==2){int list=uSheetOffset+packet/4;id=int(texelFetch(uNodes,ivec2(list%256,list/256),0).r);}
 if(uBodyMode==1&&meta(id,3).z<0.)return;
 vec4 m=meta(id,0),target=meta(id,1),event=meta(id,2);int owner=int(m.z);
 bool finalDeposit=uReference||uBodyMode==3;
 // An uncollected parcel has exactly zero body contribution. Reject its
 // entire deposit before decoding Hermite positions or constructing weights.
 float q=finalDeposit?uEnd:materialTime(id);
 if(!finalDeposit&&q<=event.y)return;
 vec4 packetData=vec4(0);if(uBodyMode==2&&!uReference){packetData=texelFetch(uPackets,ivec2(packet%256,packet/256),0);if(packetData.w<=0.)return;}
 vec3 p;float phase=1.,strain=0.;
 if(finalDeposit)p=target.xyz;
 else if(uUseCurrent){vec4 current=texelFetch(uCurrent,ivec2(id%256,id/256),0);p=current.xyz;phase=current.w;}
 else node(id,p,phase,strain,q);
 float packetWeight=1.;
 if(uBodyMode==2&&!uReference){p=packetData.xyz;packetWeight=packetData.w;}
 vec3 local=finalDeposit?target.xyz:localPoint(p,owner);float attached=finalDeposit?1.:materialEase(event.y,event.z,q);
 float tall=site(owner,1).x;vec3 extent=${BODY_KERNEL_EXTENT_SCALE.toFixed(5)}*vec3(1.5,max(1.4,tall*1.4),1.5);
 vec3 at=(local/extent+.5)*float(uCells)-.5,f=fract(at);
 ivec3 first=ivec3(floor(at))-1;
 int z=first.z+zTap;
 ivec2 lo=max(first.xy,ivec2(0)),hi=min(first.xy+4,ivec2(uCells));
 if(attached<=0.||z<0||z>=uCells||any(greaterThanEqual(lo,hi)))return;
 if(uBodyMode==2&&!uReference){float accepted=bodyAcceptance(at,uCells);packetWeight=accepted>0.?packetWeight/accepted:0.;}
 vec3 w0=pow(1.-f,vec3(3))/6.,w1=(4.-6.*f*f+3.*f*f*f)/6.,w2=(1.+3.*f+3.*f*f-3.*f*f*f)/6.,w3=f*f*f/6.;
 vWeightsX=vec4(w0.x,w1.x,w2.x,w3.x);vWeightsY=vec4(w0.y,w1.y,w2.y,w3.y);
 vWeightZ=zTap==0?w0.z:zTap==1?w1.z:zTap==2?w2.z:w3.z;
 int pitch=uCells+2;
 ivec2 chart=ivec2((owner%8)*pitch+1,((owner/8)*uCells+z)*pitch+1);
 // Intersect in chart coordinates, but keep the uncut origin for weight indexing.
 vStencilOrigin=chart+first.xy;
 ivec2 corner=ivec2((gl_VertexID&1)==0?lo.x:hi.x,gl_VertexID<2?lo.y:hi.y);
 gl_Position=vec4(vec2(chart+corner)/vec2(uAtlasWidth,uAtlasHeight)*2.-1.,0,1);
 float volume=extent.x*extent.y*extent.z/pow(float(uCells),3.);
 float scale=site(owner,0).w/tall*min(1.,uAspect);
 float represented=attached;
 if(!finalDeposit){
  vec4 links=meta(id,3);
  if(int(links.z)==id && int(links.w)==id)
   represented+=(1.-attached)*receiverCoreShare(event,q)*uFreeScale[plumeOf(m.w)];
 }
 vParcelDensity=m.x/max(1e-9,volume*scale*scale*scale);
 // The reference splat is static. Store arrival relative to a nearby
 // origin to preserve the short interval between deposits in half floats.
 // Apply the exact same clipped B-spline weights to both components.
 vRepresented=represented;vPacketWeight=packetWeight;
 vMoments=vec2(uReference?event.z-.83:phase,strain);
}`;
export const INK_MATERIAL_BODY_FS=/*glsl*/`#version 300 es
precision highp float;
precision highp int;
uniform int uBodyMode;
uniform highp sampler2D uSettled;
flat in ivec2 vStencilOrigin;
flat in vec4 vWeightsX,vWeightsY;
flat in float vWeightZ,vParcelDensity,vRepresented,vPacketWeight;
flat in vec2 vMoments;
out vec4 o;
void main(){
 if(uBodyMode==4){
  float density=texelFetch(uSettled,ivec2(gl_FragCoord.xy),0).r;
  o=vec4(density,density,0.,density);return;
 }
 ivec2 tap=ivec2(gl_FragCoord.xy)-vStencilOrigin;
 float weight=vWeightsX[tap.x]*vWeightsY[tap.y]*vWeightZ;
 float density=vParcelDensity*weight*vRepresented*vPacketWeight;
 o=vec4(density,density*vMoments.x,density*vMoments.y,density);
}
`;

export const INK_FIGURE_MARCH=Object.freeze({steps:64,bisections:5,radius:.85,hitLevel:.00005,earlyStep:.035,minStep:.0015,maxStep:.07,guidanceScale:.8,guidanceStart:.995,guidanceEnd:.9999});

// Project the actual deposited cells once per corner. The perspective extrema
// of a box in front of the eye occur at its eight projected vertices.
export const INK_MATERIAL_FIGURE_VS=/*glsl*/`#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uBodyMin,uBodyNegMax;
uniform int uBodyId;
uniform vec4 uPose,uTurn;
uniform vec2 uSlope,uSize;
flat out vec3 vBodyMin,vBodyMax;
${BODY_BOUNDS_GLSL}
void main(){
 vBodyMin=texelFetch(uBodyMin,ivec2(uBodyId,0),0).xyz;
 vBodyMax=-texelFetch(uBodyNegMax,ivec2(uBodyId,0),0).xyz;
 if(any(greaterThan(vBodyMin,vBodyMax))){gl_Position=vec4(3,3,0,1);return;}
 vec3 lo=vBodyMin,hi=vBodyMax;bodyPaddedBounds(lo,hi);
 vec2 screenLo=uSize,screenHi=vec2(0.);
 vec3 cs=cos(uTurn.xyz),sn=sin(uTurn.xyz);
 mat2 yaw=mat2(cs.x,-sn.x,sn.x,cs.x),roll=mat2(cs.y,-sn.y,sn.y,cs.y);
 vec3 up=vec3(0,cs.z,-sn.z),forward=vec3(0,-sn.z,-cs.z);
 for(int i=0;i<8;i++){
  vec3 p=mix(lo,hi,vec3(i&1,(i>>1)&1,(i>>2)&1));
  p.xz=yaw*p.xz;p.xy=roll*p.xy;
  float distance=uPose.w+dot(p,forward);
  if(distance<=.001){screenLo=vec2(0.);screenHi=uSize;break;}
  vec2 view=vec2(p.x,dot(p,up))+uPose.w*uSlope;
  vec2 screen=uPose.xy+(view/distance-uSlope)*uPose.w*uPose.z;
  screenLo=min(screenLo,screen);screenHi=max(screenHi,screen);
 }
 // Keep helper lanes for optical normals and filtered boundary coverage.
 vec2 corner=vec2(gl_VertexID&1,(gl_VertexID>>1)&1);
 vec2 pixel=mix(floor(screenLo)-2.,ceil(screenHi)+2.,corner);
 gl_Position=vec4(2.*pixel/uSize-1.,0,1);
}`;

export const INK_MATERIAL_FIGURE_FS=PIECE_SHAPES+PIECE_VISIBILITY+PIECE_MATERIAL+PIECE_BOARD_LIGHT+INK_MATERIAL_OPTICS+INK_MATERIAL_WATER_LIGHT+BODY_BOUNDS_GLSL+/*glsl*/`
// A thin liquid bridge can have a signed arrival moment below 1e-4.
// Keep that precision through the trilinear reads on mobile GPUs.
uniform highp sampler2D uBody,uReference;
uniform sampler2D uWallStudy;
flat in vec3 vBodyMin,vBodyMax;
uniform highp sampler3D uRollVolume;
uniform int uCells,uAtlasWidth,uBodyId;
uniform vec4 uPose,uTurn,uModel;
uniform float uNearFade;
uniform vec2 uSlope;
uniform vec3 uDepositionTimes;
uniform float uMagnification;
uniform float uMassFraction,uVariant,uLandingBlend,uDenseDensity,uSculptSeed,uSculptureYaw,uFoldTime;
const float skinStart=.50;
float polishFraction(){return smoothstep(skinStart,.995,uMassFraction);}
vec3 rotateBody(vec3 p){float c=cos(uTurn.y),s=sin(uTurn.y);p.xy=mat2(c,s,-s,c)*p.xy;c=cos(uTurn.x);s=sin(uTurn.x);p.xz=mat2(c,s,-s,c)*p.xz;return p;}
// Both atlases use identical footprints. Delay the two reference
// fetches until the ray has found current matter near the meniscus.
vec2 sliceDensity(highp sampler2D volume,vec2 xy,int z){
 if(z<0||z>=uCells||any(lessThan(xy,vec2(-1)))||any(greaterThan(xy,vec2(uCells))))return vec2(0);
 float pitch=float(uCells+2);vec2 origin=vec2(float(uBodyId%8)*pitch,float((uBodyId/8)*uCells+z)*pitch);
 vec2 uv=(origin+xy+1.5)/vec2(textureSize(uBody,0));
 return textureLod(volume,uv,0.).rg/uDenseDensity;
}
vec2 bodyMoments(highp sampler2D volume,vec3 p){
 vec3 extent=${BODY_KERNEL_EXTENT_SCALE.toFixed(5)}*vec3(1.5,max(1.4,uModel.z*1.4),1.5),v=(p/extent+.5)*float(uCells)-.5;
 int z=int(floor(v.z));
 return mix(sliceDensity(volume,v.xy,z),sliceDensity(volume,v.xy,z+1),fract(v.z));
}
vec4 density(vec3 p){
 return vec4(bodyMoments(uBody,p),bodyMoments(uReference,p)).xzyw;
}
// Interpolate both moments spatially before dividing. Outside the final
// cut the advancing sheet still has its own age and no borrowed mass.
float arrivalTime(float amount,float moment,float fallback){
 return amount>0.?mix(fallback,.83+moment/amount,smoothstep(.0001,.006,amount)):fallback;
}
float bodyPhase(vec3 represented){
 // Recover the transported phase before any density/reference correction.
 // Compression, concentration and target normalization cannot age the ink.
 return represented.x>0.?clamp(represented.z/represented.x,0.,1.):0.;
}
// Undo the worker's loose spiral in piece space so the same folds stay
// registered to their foot, collar and crown as the volume tightens.
vec3 sculptureCoordinates(vec3 q){
 float m=clamp(uMassFraction*(int(uModel.x)==3?1.:${TURNED_DRAW}),0.,1.);
 float smoke=1.-m*m*m*(10.+m*(-15.+6.*m));
 if(smoke==0.)return q+vec3(0,uModel.z*.5,0);
 float y=q.y/(1.+.13*smoke),h=y/uModel.z+.5;
 float winding=smoke*(1.8*(h-.5)+.37*sin(5.4*h+uSculptSeed));
 float skirt=1.+smoke*(.18+.11*cos(8.*h+uSculptSeed));
 vec2 bow=smoke*uModel.z*vec2(.074*sin(5.7*h+.37*uSculptSeed),.042*sin(5.*h+uSculptSeed));
 vec2 radial=(q.xz-bow)/skirt;
 float c=cos(winding),s=sin(winding);
 radial=mat2(c,-s,s,c)*radial;
 y=(q.y-smoke*.065*(radial.x*sin(7.*h)+radial.y))/(1.+.13*smoke);
 return vec3(radial.x,y+.5*uModel.z,radial.y);
}
// The order of the branches follows sculptureRise in the material plan.
float sculptureRise(vec3 section){
 int type=int(uModel.x);
 float h=clamp(section.y/uModel.z,0.,1.),x=section.x,z=section.z;
 if(type==3)return (1.-h)*(1.-.96*smoothstep(.23,.51,h)*smoothstep(-.12,.36,x));
 float delay=type==0?.76*abs(x)-.045:
   type==1?.37*x+.18*z:
   type==2?-.54*x:
   type==4?1.55*x*z+.15*z:.41*z-.18*x;
 return h+smoothstep(.39,.75,h)*delay;
}
${INK_SCULPTURE_GLSL}
// Cross the stem twice. In the moving frame of the strand, x distinguishes
// the leading crest from the sheltered return. The transverse y coordinate
// puts a second, thinner curl behind it. Keep the axis nonsingular.
float settingFront(vec3 section,float phase,vec4 pigment,out vec2 wrap){
 float rise=sculptureRise(section);
 float h=clamp(section.y/uModel.z,0.,1.);
 float angle=sculptureAngle(uSculptSeed,h);
 vec2 radial=section.xz*inversesqrt(.0121+dot(section.xz,section.xz));
 wrap=mat2(cos(angle),-sin(angle),sin(angle),cos(angle))*radial;
 wrap.y*=sculptureHand(uSculptSeed);
 float start=uDepositionTimes.x,span=uDepositionTimes.y-start;
 float lead=(int(uModel.x)==3?.045:.074)*wrap.x;
 float forecast=.38+.62*clamp(rise-lead,0.,1.);
 float arrival=arrivalTime(pigment.y,pigment.w,start+span*forecast);
 float age=(uMaterialP-start)/span-mix(forecast,clamp((arrival-start)/span,0.,1.),.83);
 // Each material point crosses zero just as the contracting fold reaches
 // its seat. The same event steers the meniscus, colour and reflection.
 return .84*age+.16*(phase-.68)+.113+lead;
}
// The outer liquid takes the shape of the receiver before the reflected
// image becomes sharp. Preserve extra depth for the moving horse's mane.
float drawIn(){
 return int(uModel.x)==3?0.:.86*smoothstep(.33,.815,uMassFraction);
}
// Capillary tension gathers small drops into the queen's tines and the
// king's narrow cross sooner than the much broader folds on the shoulders.
// Only the meniscus tightens here. The polish waits for the local arrival.
float crestAt(float h){
 return int(uModel.x)<2?smoothstep(.59,.835,h)*smoothstep(.58,.87,uMassFraction):0.;
}
float skinAt(float pressure,float crest){
 float drawn=mix(drawIn(),.964,crest);
 return mix(smoothstep(-.178,.110,pressure),1.,drawn);
}
float wetSkirt(float skin,vec2 wrap){
 return (.118+(uVariant==1.?.046:.032)*wrap.x)*(1.-skin);
}

// Signed arrival of the actual wet boundary. The angular lead winds
// each new layer around one side before it fills the hollow behind it.
// Measure in untwisted material space so the surface keeps the same
// moving contact line as the incoming film, including on a held scroll.
float depositFront(vec3 section){
 if(uMassFraction>=.96)return -.18;
 int type=int(uModel.x);
 float h=section.y/uModel.z;
 float phase=6.28318531*uFoldTime/${SCULPTURE_PERIOD.toFixed(1)}+uSculptSeed;
 vec2 radial=section.xz;
 float station=h,arrival=feedArrival(stemPath,sculptureRise(section));
 if(type==3){
  // The cheek is the junction of two currents. Follow the bend of
  // the neck down to its base and the shorter branch out to the nose.
  float x=section.x;
  float jaw=smoothstep(-.065,.12,x)*smoothstep(.355,.565,h);
  float neck=clamp(.235+.533*(h-.245)+.13*smoothstep(.62,.80,h),.235,.69);
  neck=mix(h,neck,smoothstep(.18,.28,h));
  float along=clamp(.692+.82*(x-.027),.58,1.);
  station=mix(neck,along,jaw);
  float axis=-.148*sin(5.48*clamp(h-.185,0.,.576));
  radial.x=mix(x-axis,h-.798+.51*max(0.,x-.047),jaw);
  float mane=feedArrival(manePath,neck);
  // A returning tongue wets the underside of the plinth while the
  // mane is descending. The two loose lips meet at the first collar.
  mane=min(mane,.592+1.35*max(0.,h)+.17*abs(x));
  float muzzle=feedArrival(jawPath,along);
  arrival=mix(max(.105,mane),muzzle,jaw);
  // The two ears curl up from the poll after the heavier head has set.
  arrival=max(arrival,.13+2.77*(h-.795));
 }
 float angle=windingAngle(uSculptSeed,station,uMassFraction,phase);
 vec2 strand=vec2(cos(angle),sin(angle));
 vec2 wrap=vec2(dot(radial,strand),dot(radial,vec2(-strand.y,strand.x)))*inversesqrt(.007+dot(radial,radial));
 float r=length(radial);
 float lip=.136*wrap.x+.052*wrap.y+.044*sin(18.*h+2.8*wrap.y+phase);
 float edge=.42*(r-.105)+.024*sin(19.*section.x+17.*section.z-8.*h+phase);
 float lag=arrival+edge-lip-uMassFraction;
 return mix(.29*lag,-.18,smoothstep(.795,.96,uMassFraction));
}
float wetFill(vec3 section){
 return 1.-smoothstep(-.027,.005,depositFront(section));
}
float bodyField(vec3 p,out float target,bool seeking){
 vec3 q=rotateBody(p);
 target=uMassFraction>${INK_FIGURE_MARCH.guidanceStart}?shape(int(uModel.x),q+vec3(0,uModel.z*.5,0)):1.;
 // The terminal surface cannot extend outside the carved silhouette.
 // Misses still take the exact same step, without sampling four layers.
 if(seeking && uMassFraction>=${INK_FIGURE_MARCH.guidanceEnd} && target>=${INK_FIGURE_MARCH.hitLevel})return target;
 vec4 d;d.xz=bodyMoments(uBody,q);if(d.x<.00002)return .04;
 float drawn=drawIn();
 float implicit=(mix(.016,.004,drawn)-d.x)*.13;
 // Before terminal normalization the carving can only raise this field.
 // A miss keeps its original stride and needs no silhouette lookups.
 if(seeking && uMassFraction<=skinStart && d.x<.0015)return implicit;
 float cloud=implicit;
 float correction=polishFraction(),frontEdge=-.18;
 if(uMassFraction<=${INK_FIGURE_MARCH.guidanceStart}){
  vec3 section=sculptureCoordinates(q);
  frontEdge=depositFront(section);
  if(seeking && frontEdge>.0001)return frontEdge;
  // For a tightly drawn profile the largest possible outward skirt is
  // .164*(1-drawn). The remaining implicit term contributes at worst
  // -.13*d.x*(1-drawn). A ray beyond both cannot hit, independent of
  // local arrival, azimuth and polish. Only skip work on search rays.
  bool tight=seeking&&drawn>.72;
  if(tight){
   target=shape(int(uModel.x),section);
   if(target>(1.-drawn)*(.164+.13*d.x/drawn)+.0001)return target;
  }
  vec2 wrap;
  d.yw=bodyMoments(uReference,q);
  float pressure=settingFront(section,bodyPhase(d.xyz),d,wrap);
  // Above the rolling lip only the parcel density defines a surface.
  // The shoulder pinches in as the meniscus passes. Its last few wet
  // millimetres settle against the same cut used on the board.
  if(pressure<=-.178 && drawn==0. && uMassFraction<=skinStart)return max(implicit,frontEdge);
  if(!tight)target=shape(int(uModel.x),section);
  float skin=skinAt(pressure,crestAt(section.y/uModel.z));
  correction*=mix(skin,1.,smoothstep(.86,.995,uMassFraction));
  float skirt=wetSkirt(skin,wrap);
  // The body is still liquid when its outline first reads. As the
  // current thickens, even the thin edges can join their neighbours.
  float flooded=(mix(.016,.002,skin)-d.x)*.13;
  cloud=mix(implicit,max(flooded,target-skirt),skin);
 }else d.yw=bodyMoments(uReference,q);
 float support=smoothstep(.00002,.002,d.x)*smoothstep(.00001,.001,d.y);
 // A thin section can be full of moving liquid before it has its final
 // concentration. Let the shell draw in first. Comparing a wet mitre
 // with its finished mass too early would tear it away from the stem.
 float threshold=.68*smoothstep(.83,.995,uMassFraction);
 float front=(threshold-d.x/max(.00001,d.y))*.11;
 return max(frontEdge,mix(cloud,max(target,front),correction*support));
}
float bodyField(vec3 p){float target;return bodyField(p,target,false);}
vec2 suspendedPortrait(int type,float yaw,vec3 section,float tall){
 float rank=float(type);
 if(type==5)rank+=mod(floor(uVariant*.5),2.);
 vec2 dims=vec2(textureSize(uRegistration,0));
 float h=section.y/tall,inside=clamp(h,0.,1.);
 vec2 row=vec2(.5+inside*(dims.x-1.),2.*rank+1.5)/dims;
 vec4 chart=textureLod(uRegistration,row,0.);
 float x=chart.z+chart.w*dot(section.xz,vec2(cos(yaw),sin(yaw)));
 vec2 tissue=clamp(vec2(x,chart.x-.82*(h-inside)),.002,.998);
 float cell=rank-step(3.5,rank);
 vec2 uv=(vec2(mod(cell,3.),floor(cell/3.))+tissue)/vec2(3.,2.);
 return vec2(textureLod(uFigurePigment,uv,1.).r,textureLod(uFigurePigment,uv+vec2(-.001,-.002),1.).r);
}
vec2 suspendedInk(int type,float yaw,vec3 section){
 if(type!=3)return suspendedPortrait(type,yaw,section,uModel.z);
 // One continuous mapping across the horse's muzzle, neck and mane.
 // The jaws open into clear water without stretching a dark texel across it.
 float h=section.y/uModel.z;
 vec2 uv=vec2(.458+1.06*section.x+.18*smoothstep(.60,.99,h),1.09-1.06*h);
 vec2 face=vec2(textureLod(uKnightPigment,uv,1.).r,textureLod(uKnightPigment,uv+vec2(-.003,-.004),1.).r);
 // The turned foot draws from the lower folds of the same pawn study used
 // for the carved plinth. They run into the chest in overlapping layers.
 vec3 foot=vec3(section.x*.81,section.y*.86,section.z*.81);
 vec2 plinth=suspendedPortrait(5,yaw,foot,TALLS[5]);
 return pow(max(plinth,vec2(.009)),vec2(1.-smoothstep(.11,.31,h)))*mix(vec2(1.),face,smoothstep(.06,.23,h));
}
mat2 wheel(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
// Inverse paths through each anatomy. In the horse the centre of circulation
// sits under the jaw: the near sheet rises up the breast, turns over the neck
// and travels out along the muzzle. The brow has its own smaller return curl.
vec3 circulatingInk(int type,vec3 section,float theta,float wet){
 vec3 q=section/uModel.z;
 float h=q.y,seed=uSculptSeed;
 float loose=1.-wet;
 float drift=theta+.29*sin(theta+seed)+sculptureHand(seed)*3.1*smoothstep(.02,.90,uMassFraction);
 if(type==3){
  vec2 hub=vec2(.075,.48);
  vec2 radial=q.xy-hub;
  float radius=length(radial);
  float lip=.58*sin(theta+5.6*radius+seed)+.29*sin(2.*theta-3.*q.z);
  q.xy=wheel(drift+loose*lip+.97*radius+1.7*q.z)*radial;
  float brow=1.-smoothstep(.05,.34,length(section.xy/uModel.z-vec2(.055,.84)));
  q.yz=wheel(brow*(1.17*sin(theta-.8)+3.*h))*q.yz;
 }else{
  // Broad paint curls around the barrel. The upper edges of the bishop's
  // mitre, rook's merlons and queen's fingers turn independently of the foot.
  float top=smoothstep(.47,.90,h);
  float turn=drift+1.32*h+.33*sin(6.*h-theta+seed)+.26*sin(3.7*h+2.*theta);
  if(type==4)turn+=top*(.54*sin(2.*theta+seed)+1.9);
  if(type==2)q.x+=.14*top*sin(theta+2.8*h);
  if(type==0)q.x+=.09*top*sin(theta+7.*h);
  if(type==1)turn+=top*.5*sin(3.*theta+seed);
  if(type==5)q.yz=wheel(.38*top*sin(theta+.8))*vec2(q.y-.78,q.z)+vec2(.78,0.);
  // A return eddy under the shoulder overturns the rising annulus.
  // Rotate about a drifting centre so a thickening sheet keeps its
  // width, even when the two sides are travelling in opposite directions.
  float grip=smoothstep(.25,1.,wet);
  float rock=.55*sin(7.*h-theta+seed)+.29*sin(theta+4.*h);
  q.xz=wheel(turn+rock*grip)*q.xz;
  vec2 core=vec2(.60+.062*sin(seed+theta),.065*cos(theta+seed));
  vec2 radial=q.yz-core;
  float curl=exp(-21.*dot(radial,radial));
  q.yz=core+wheel(curl*(2.36+.81*sin(theta+3.*q.x)))*radial;
  q.y+=(1.-.72*grip)*(.11*sin(theta+3.4*h+4.3*q.z)+.084*cos(2.*theta-3.6*q.x));
  return q;
 }
 return mix(q,section/uModel.z,.87*smoothstep(.32,1.,wet));
}
// Sample a physical section through a folded sheet. The photographed creases
// modulate a three-dimensional rolled field; adjacent ray samples can lie in
// separate walls with a clear volume between them.
vec3 inkWall(vec3 q,float seed,float wet,float lod){
 vec3 at=q*vec3(1.24,1.06,1.30)+seed*vec3(.23,.53,.38);
 vec4 fold=textureLod(uRollVolume,at,0.);
 vec2 uv=vec2(.74*q.x+.29*q.z,.82*q.y-.33*q.z)+.085*fold.rg+seed*vec2(.13,.67);
 vec3 ply=textureLod(uWallStudy,uv,lod).rgb-.5;
 float crease=ply.r;
 float sheet=abs(fold.a*2.-1.+.40*crease);
 // Thin translucent plies still have the footprint of one ray step.
 // Integrate that width so the edges do not strobe as they drift.
 float spread=mix(.244,.43,wet);
 float layer=exp(-sheet*sheet/(spread*spread));
 // A broad curled veil carries several finer eddies on its margin.
 float arch=q.z+.58*q.x+.13*sin(6.4*q.y+2.3*q.x+seed)+.072*(fold.g-.5);
 float veil=exp(-arch*arch/mix(.0048,.018,wet));
 layer=1.-(1.-layer)*(1.-.81*veil);
 // Thickness at a neighbouring light-facing sample models a self-shadow
 // on one lip. Its opposite thin edge transmits a silver or pearl highlight.
 float other=textureLod(uRollVolume,at+vec3(-.028,.042,.024),0.).a;
 float lighting=clamp(.44+1.95*(other-fold.a)+.79*crease,.055,1.);
 return vec3(layer,lighting,ply.b+.46*ply.g);
}
${INK_KNIGHT_LIGHT}
${INK_CURRENT_LIGHT}
void main(){
 if(uNearFade<.002)discard;
 vec2 off=(gl_FragCoord.xy-uPose.xy)/uPose.z;float el=uTurn.z;
 vec3 right=vec3(1,0,0),up=vec3(0,cos(el),-sin(el)),fwd=vec3(0,-sin(el),-cos(el));
 vec3 cr=fwd+uSlope.x*right+uSlope.y*up,ro=-uPose.w*cr,rd=normalize(cr+(off.x*right+off.y*up)/uPose.w);
 float along=-dot(ro,rd),R=${INK_FIGURE_MARCH.radius},chord=R*R-dot(ro+along*rd,ro+along*rd);if(chord<=0.)discard;
 // This is an occupied level set, not a distance field: a pixel-sized hit
 // tolerance would accept faint positive-density halos on small figures.
 // Keep its zero threshold independent of screen size. Optical thickness
 // provides edge coverage after a real crossing has been found.
 // Search broad, uncollected folds on a coarser lattice only while
 // they are far away. At half mass every rim gets the fine stride.
 float earlyStep=${INK_FIGURE_MARCH.earlyStep}+.020*(1.-smoothstep(72.,200.,uPose.z*uModel.z))*(1.-smoothstep(.25,.50,uMassFraction));
 float t=along-sqrt(chord),end=along+sqrt(chord),hit=${INK_FIGURE_MARCH.hitLevel},d=1.;vec3 p;bool found=false;
 vec2 occupiedSpan;
 if(!bodyRayBounds(rotateBody(ro),rotateBody(rd),vBodyMin,vBodyMax,t,end,occupiedSpan))discard;
 // Both the surface and every scattering slice need deposited material.
 // The padded back plane bounds them even when the water is transparent.
 end=occupiedSpan.y;
 // Low-density field values are not distances. As the body finishes, its
 // shared target SDF supplies conservative small steps near carved crests;
 // this cannot expose a target cell without represented ink. Query count
 // stays bounded, and every successful crossing receives the same bisection.
 float before=t,marchMix=smoothstep(${INK_FIGURE_MARCH.guidanceStart},${INK_FIGURE_MARCH.guidanceEnd},uMassFraction),target;
 for(int i=0;i<${INK_FIGURE_MARCH.steps};i++){
  if(t>end)break;
  // Retain the original fixed-step sample locations and bisection interval,
  // including their floating-point increments up to the occupied front.
  if(marchMix==0. && t<occupiedSpan.x){before=t;t+=earlyStep;continue;}
  p=ro+t*rd;d=bodyField(p,target,true);
  if(d<hit){found=true;break;}
  before=t;t+=mix(earlyStep,clamp(target*${INK_FIGURE_MARCH.guidanceScale},${INK_FIGURE_MARCH.minStep},${INK_FIGURE_MARCH.maxStep}),marchMix);
 }
 if(!found)discard;
 for(int j=0;j<${INK_FIGURE_MARCH.bisections};j++){float mid=.5*(before+t);if(bodyField(ro+mid*rd)<hit)t=mid;else before=mid;}p=ro+t*rd;
 vec3 n=-rd;
 float crest=crestAt(rotateBody(p).y/uModel.z+.5);
 // A whole cloud with no wet surface uses only its integrated scatter.
 // Degenerate gradients at very thin crests must keep a finite normal.
 if(uMassFraction>.03){
  // Average the normal across several profile texels on the broad
  // polished barrels. Keep the fine stencil on crowns and at landing.
  float polishedStep=mix(.012,.004,max(crest,uLandingBlend));
  vec2 e=vec2(mix(mix(.026,.011,crest),polishedStep,smoothstep(.85,.999,uMassFraction)),0);
  vec3 gradient=vec3(bodyField(p+e.xyy)-bodyField(p-e.xyy),bodyField(p+e.yxy)-bodyField(p-e.yxy),bodyField(p+e.yyx)-bodyField(p-e.yyx));
  if(dot(gradient,gradient)>1e-12)n=normalize(gradient);
 }
 vec3 q=rotateBody(p)+vec3(0,uModel.z*.5,0);
 int type=int(uModel.x);bool black=uModel.y>.5;
 float flight=uTurn.w,theta=6.28318531*uFoldTime/${SCULPTURE_PERIOD.toFixed(1)}+uSculptSeed;
 // The last wet folds settle on the material clock. Flight changes the
 // illumination only. A stopped scroll cannot cause a piece to harden.
 float start=uDepositionTimes.x,full=uDepositionTimes.y,land=uDepositionTimes.z;
 float sealing=smoothstep(mix(start,full,.86),mix(full,land,.32),uMaterialP)*smoothstep(.77,.999,uMassFraction);
 float settled=smoothstep(.40,.97,uMassFraction);
 float correction=polishFraction();
 // The thin, occupied crests need a smaller optical step to resolve the
 // liquid bridges. The solid material retains the shared board sampling.
 float stepSize=mix(mix(.028,.015,crest),.020,correction),worldScale=uPose.z/(uSize.y*max(1.,uMagnification));
 // Thin finials and close silhouettes keep all their samples. On the
 // far side of the tank integrate wider slabs, retaining optical depth.
 float distant=1.-smoothstep(80.,215.,uPose.z*uModel.z);
 stepSize*=1.+.62*distant*(1.-correction);
 float cutoff=mix(5.65,4.8,distant);
 float lod=max(0.,log2(420./max(1.,uPose.z*uModel.z)));
 // At portrait scale a dedicated light integral reads the actual ink
 // behind this hit. Only pay for the two integrals together at the joins.
 float closing=smoothstep(.01,.12,uMassFraction);
 // A fresh fold catches a narrow, broken reflection only at contact.
 // It rides the advancing edge, fading into the liquid behind it.
 vec3 contactLight=vec3(0.);
 if(uMassFraction<.95){
  float front=depositFront(sculptureCoordinates(rotateBody(p)));
  float lip=1.-smoothstep(.001,.023,abs(front));
  float window=.26+.74*smoothstep(-.7,.78,n.y-.62*n.x);
  float wet=lip*window*smoothstep(.09,.42,uMassFraction)*(1.-smoothstep(.76,.95,uMassFraction));
  contactLight=wet*(black?vec3(.018,.051,.078):vec3(.19,.15,.09));
 }
 float portrait=uVariant==1.?smoothstep(.724,.755,uCameraP)*(1.-smoothstep(.865,.917,uCameraP)):0.;
 vec3 hero=vec3(0);float coverage=0.;
 if(portrait>0.){
  gInk=vec2(-1.);
  hero=knightLight(q,n,-rd,finishPiece(true,q,n,-rd,1.,.9,0.),theta,lod,coverage);
  if(portrait>=1.){
   coverage*=closing;
   if(coverage<.002)discard;
   o=vec4(inkDisplay(hero+contactLight)*coverage,coverage)*uNearFade;
   gl_FragDepth=1.-clamp(uModel.w+.021*dot(p,-fwd),.01,.98);return;
  }
 }
 float optical=0.,weight=0.,phaseSum=0.,dryWeight=0.,wetWeight=0.,lipWeight=0.,troughWeight=0.;
 vec3 folds=vec3(0.);
 vec2 frontWrap=vec2(0.);
 float frontAge=0.;
 float interior=0.;
 vec3 smokeLight=vec3(0),undercoat=vec3(0);
 // These two sections are attached to the sculpture. Together with the 3D
 // wall they have depth and parallax, also when the camera turns at landing.
 float yaw=uSculptureYaw;
 vec2 frontStudy=vec2(.48),backStudy=frontStudy;
 if(sealing<1. && uStudies>.5){
  vec3 surface=sculptureCoordinates(rotateBody(p));
  vec3 behind=sculptureCoordinates(rotateBody(p+rd*.23*uModel.z));
  float settling=smoothstep(.25,.92,uMassFraction);
  float drift=.125*uModel.z*(1.-settling);
  surface+=drift*(circulatingInk(type,surface,theta,settling)-circulatingInk(type,surface,uSculptSeed,settling));
  behind+=drift*(circulatingInk(type,behind,theta,settling)-circulatingInk(type,behind,uSculptSeed,settling));
  frontStudy=suspendedInk(type,yaw,surface);
  backStudy=suspendedInk(type,yaw+.36,behind);
 }
 for(int j=0;j<40;j++){
  float at=t+(float(j)+.5)*stepSize;
  if(at>end||optical>cutoff)break;
  vec3 local=rotateBody(ro+at*rd);
  vec4 represented=density(local);
  if(represented.x<.00002)continue;
  float rho=represented.x,phase=bodyPhase(represented.xyz);
  vec3 section=sculptureCoordinates(local);
  vec2 wrap=vec2(0);
  float pressure=0.,crestHere=0.,skin=1.;
  if(sealing<1.){
   pressure=settingFront(section,phase,represented,wrap);
   crestHere=crestAt(section.y/uModel.z);
   skin=skinAt(pressure,crestHere);
  }
  float boundary=skin>0.||correction>0.?shape(type,section):0.;
  interior=max(interior,-boundary);
  float fringe=wetSkirt(skin,wrap)+.012*(1.-sealing);
  if(skin==1. && sealing==0. && boundary>=fringe+.006)continue;
  float support=smoothstep(.00002,.002,represented.x)*smoothstep(.00001,.001,represented.y);
  if(correction>0. && represented.y>.00001){
   float inside=1.-smoothstep(0.,.015,boundary);
   rho=mix(rho,represented.x/represented.y,correction*inside*support*mix(skin,1.,smoothstep(.86,.995,uMassFraction)));
  }
  float solidTau=rho*uDenseDensity*inkExtinction(phase)*worldScale*stepSize;
  float dry=1.,wet=0.,lip=0.,trough=0.,tau=solidTau;
  vec3 scatter=vec3(0),wall=vec3(0);
  // At this pressure even the deepest crease is past the last
  // moving ridge. No wall or light study can affect a dry sample.
  if(sealing<1. && (settled<1. || pressure<.47)){
   float abundance=1.-exp(-(5.8+3.4*drawIn()+7.*crestHere)*represented.x);
   vec2 study=mix(frontStudy,backStudy,smoothstep(0.,.26*uModel.z,at-t));
   float printDensity=1.-smoothstep(.025,.96,study.x);
   float localAge=pressure+.044*(abundance-.52);
   wet=smoothstep(-.16,.13,localAge);
   vec3 flow=circulatingInk(type,section,theta,wet);
   wall=inkWall(flow,uSculptSeed,wet,lod);
   // The leading fold casts a curved shadow into the hollow behind it.
   // Carry both around the stem with the depositing parcel stream.
   float s=wrap.y+.29*sin(theta+7.*section.y/uModel.z)+.35*wall.z;
   float curl=smoothstep(-.14,.55,wrap.x)*exp(-6.4*s*s);
   float backwash=exp(-17.*(s+.48)*(s+.48))*(1.-smoothstep(-.53,.30,wrap.x));
   float shoulder=1.-smoothstep(.028,.235,abs(localAge-.057));
   float ridge=shoulder*(curl+.48*backwash);
   trough=(1.-ridge)*shoulder*(.52+.48*smoothstep(-.53,.36,s));
   localAge+=.033*(wall.x-.46)+.031*ridge;
   wet=mix(smoothstep(-.17,.14,localAge),1.,mix(.43*drawIn(),.79,crestHere))*smoothstep(.03,.13,uMassFraction);
   lip=(.46+1.28*ridge)*(1.-smoothstep(.012,.114,abs(localAge-.045)));
   dry=mix(settled*smoothstep(.16,.50,localAge),1.,sealing);
   float carve=1.-skin*smoothstep(-.014,fringe+.009,boundary);
   // Only occupied three-dimensional curls set the optical depth. The
   // photographed study contributes fine variations to the wet grain.
   // Accumulate the loose ink through the full occupied chord. Faint
   // wisps remain translucent, but the overlapping walls read as one
   // dense pool before any part of the final material is uncovered.
   float fill=.235+(.83-.09*shoulder)*wall.x+ridge*(.54+.22*wall.x)+wet*(.28+.12*printDensity+.10*lip);
   fill*=1.-.18*trough;
   float fluidTau=stepSize/uModel.z*abundance*carve*fill*mix(30.,41.,wet)*(1.+1.62*crestHere);
   tau=mix(fluidTau,solidTau,dry*dry);
   float light=wall.y,crease=abs(study.y-study.x)*wet;
   float edge=light*(1.-abundance)*wall.x;
   // The thin side of a rolled ply transmits the violet and cyan tank
   // light. Across the throat the dye darkens before taking a polish.
   vec3 carbon=vec3(.001,.002,.006)+vec3(.021,.048,.10)*light*light;
   carbon+=vec3(.075,.16,.24)*(edge+crease);
   // Subtle cool valleys between the warm, backlit folds keep white
   // pigment readable under the bright overhead window.
   float milk=light*light*(.46+.54*wall.x);
   vec3 ivory=vec3(.040,.064,.086)+vec3(.95,.85,.71)*milk+vec3(.18,.23,.27)*(edge+crease);
   vec3 gleam=black?vec3(.062,.14,.25):vec3(.42,.35,.28);
   scatter=((black?carbon:ivory)+gleam*ridge*(.35+light))*exp2(1.31*wall.z);
   scatter*=1.-vec3(.56,.49,.31)*trough;
  }
  tau*=wetFill(section);
  float absorb=exp(-optical)*(1.-exp(-tau));
  float hard=absorb*dry,liquid=(absorb-hard)*wet;
  dryWeight+=hard;wetWeight+=liquid;lipWeight+=lip*liquid;troughWeight+=trough*liquid;
  smokeLight+=scatter*(absorb-hard-liquid);
  // Keep the light transmitted through the wet interior. The first
  // reflection can seal over a deep curl long before its flow stops.
  undercoat+=scatter*liquid;
  folds+=wall*liquid;frontAge+=pressure*liquid;frontWrap+=wrap*liquid;
  phaseSum+=phase*absorb;weight+=absorb;optical+=tau;
 }
 float alpha=1.-exp(-optical);
 // A grazing ray can cross fewer than one pixel of polished surface.
 // Weight only its actual interior chord. Never extend into a missed ray.
 alpha*=mix(1.,smoothstep(-.12,.89,interior*uPose.z),correction*(1.-uLandingBlend));
 if(alpha*closing<.002)discard;
 if(uMassFraction<=.03){
  alpha*=closing;
  o=vec4(inkDisplay(smokeLight/max(weight,.00001))*alpha,alpha)*uNearFade;
  gl_FragDepth=1.-clamp(uModel.w+.021*dot(p,-fwd),.01,.98);return;
 }
 float meanPhase=phaseSum/max(weight,.00001);
 gInk=uStudies>.5?studyInk(type,uVariant,0.,q,uModel.z):vec2(-1.);
 // A newly sealed base still looks out at the underwater skylight.
 // Turn from its cool reflected colour to the board's own room light
 // as it dives. This also matches the passing knight's black lacquer.
 vec3 c=finishPiece(black,q,n,-rd,1.,.9,0.);
 float bath=1.-smoothstep(.04,.76,flight);
 vec3 reflection=reflect(rd,n);
 float pane=reflection.x+.21*reflection.y+.09*sin(7.*q.y+theta);
 float sky=exp(-62.*pane*pane)*smoothstep(-.29,.83,reflection.y);
 float edge=1.-clamp(dot(n,-rd),0.,1.);
 // Soft warm direct light on milk, cool multiply-scattered light in
 // the hollows. A slim second reflection splits off the window in the
 // curved shoulders of polished carbon and catches the porcelain lip.
 float upLight=smoothstep(-.42,.64,dot(n,LKEY));
 float polishedRim=edge*edge*smoothstep(-.69,.68,n.y-.48*n.x);
 float slit=reflection.y-.48-.24*reflection.x;
 float shoulder=exp(-144.*slit*slit)*smoothstep(-.18,.71,reflection.z);
 vec3 cool=black?c*vec3(.16,.225,.34)+vec3(.0007,.0011,.0033)
                :c*mix(vec3(.41,.59,.82),vec3(.98,.94,.89),upLight);
 cool+=(black?vec3(.26,.57,.72):vec3(.92,.84,.72))*(.34*sky+.24*polishedRim+.12*shoulder);
 cool+=lamp(n,-rd,LKEY,KEY,vec3(.03),.14)*.49;
 c=mix(c,cool,bath);
 if(uLandingBlend>0.){
  // Carry the same occupied point and viewing direction into its destination
  // frame. The board's own visibility, normal, grain and finish then agree
  // exactly at landing, including the floor and already arrived neighbours.
  int slot=int(uVariant);vec4 a=uP[slot],b=uQ[slot];
  mat2 intoWorld=mat2(cos(b.y),-sin(b.y),sin(b.y),cos(b.y));
  vec3 worldPoint=q,worldView=rotateBody(-rd);
  worldPoint.xz=intoWorld*worldPoint.xz;worldPoint+=vec3(a.x,a.w,a.y);
  worldView.xz=intoWorld*worldView.xz;
  c=mix(c,pieceColour(slot,worldPoint,-normalize(worldView),false),uLandingBlend);
 }
 if(wetWeight>0. || dryWeight<weight){
  // Use the moving 3-D dye field for relief. Screen derivatives of the
  // optical depth are undefined on discarded lanes at the silhouette.
  float polish=dryWeight/max(weight,.00001);
  vec3 skinPoint=sculptureCoordinates(rotateBody(p));
  vec3 curl=circulatingInk(type,skinPoint,theta,.50+.45*polish);
  vec4 ripple=textureLod(uRollVolume,curl*vec3(1.24,1.06,1.30)+uSculptSeed*vec3(.23,.53,.38),max(0.,lod-1.8));
  vec3 ridge=folds/max(wetWeight,.00001);
  // Keep the fine dye bands from the free plume. Wrap them around each
  // turned barrel, and bend the knight's leading fold along its jaw.
  float h=skinPoint.y/uModel.z;
  float winding=sculptureAngle(uSculptSeed,h)+.42*sin(8.*h+uSculptSeed-theta);
  vec2 turn=wheel(-winding)*skinPoint.xz/uModel.z;
  vec2 chart=vec2(1.25*turn.x+.34*curl.z,.74*h+.19*curl.y);
  if(type==3)chart=mix(chart,curl.xy+.18*turn,smoothstep(.20,.56,h));
  vec2 uv=chart+.103*ripple.gb+uSculptSeed*vec2(.13,.67);
  vec3 filament=textureLod(uWallStudy,uv,max(0.,lod-.62)).rgb-.5;
  float eddy=turn.x+.17*curl.y+.067*ripple.a+.065*filament.y;
  float seam=1.-smoothstep(.004,.042,abs(eddy-.102));
  float sheen=smoothstep(-.18,.25,filament.x+.44*filament.y);
  vec3 relief=(ripple.rgb-.5)*(.19+.22*ridge.x)+vec3(filament.zy,0.)*.16;
  vec3 wetNormal=normalize(n+(1.-polish)*(relief-dot(n,relief)*n));
  vec3 waterNormal=vec3(dot(wetNormal,right),dot(wetNormal,up),dot(wetNormal,-fwd));
  vec3 waterView=vec3(dot(-rd,right),dot(-rd,up),dot(-rd,-fwd));
  vec3 pearl=inkWaterLight(1.-uModel.y,waterNormal,waterView,normalize(vec3(-.42,.72,.55)),meanPhase,optical,1.);
  float nv=clamp(dot(wetNormal,-rd),0.,1.);
  vec3 window=env(reflect(rd,wetNormal))*fres(vec3(.048),nv);
  float curlLight=.47*ridge.y+.28*ripple.a+.25*sheen;
  vec3 wet=mix(pearl,c,.14+.30*polish)*(.24+1.20*curlLight)+window*(.82-.38*polish);
  // The tensioned surface retains the marbling of the last turn
  // until a fresh fold pushes the wet edge on to the next collar.
  vec2 eddyUV=uv*1.82+.081*filament.rg+.067*vec2(sin(theta),cos(theta));
  vec3 fine=textureLod(uWallStudy,eddyUV,lod+.47).rgb-.5;
  float vein=.49*filament.r+.37*filament.b+.29*fine.g+.56*(ripple.a-.5)+.34*ridge.z;
  float thread=(.032+.088*seam)*sheen*(.32+.68*ridge.x);
  float wetLip=exp(-248.*vein*vein)*(.5+.5*ridge.y);
  float fold=clamp(.54+1.8*vein+.40*fine.b,0.,1.);
  float nacre=smoothstep(-.22,.28,vein+.16*sheen-.063);
  wet*=black?vec3(.14,.23,.405)*(.32+1.04*fold):mix(vec3(.087,.168,.249),vec3(.96,.91,.80),nacre);
  wet+=(black?vec3(.021,.056,.11):vec3(.22,.20,.16))*wetLip*(.34+.66*ridge.x);
  wet+=(black?vec3(.14,.32,.51):vec3(.85,.78,.61))*(.15*sky+.065*edge*edge);
  wet+=black?vec3(.27,.48,.61)*thread:-vec3(.54,.29,.16)*thread;
  float stripe=waterNormal.x+.24*waterNormal.z;
  float silver=exp(-66.*stripe*stripe)*smoothstep(-.42,.55,waterNormal.y);
  wet+=vec3(.65,.89,.95)*(.016+.087*ridge.x)*silver;
  float overhead=smoothstep(.48,.86,h)*smoothstep(-.24,.87,dot(waterNormal,normalize(vec3(-.41,.76,.38))));
  wet+=(black?vec3(.061,.14,.24):vec3(.33,.29,.22))*overhead*(.07+.93*fold);
  // The overhead reflection breaks up in the moving valleys on
  // broad, horizontal crowns. The narrow finials keep their rim.
  if(black)wet*=1.-crest*overhead*(.62-.49*fold);
  wet+=(black?vec3(.059,.128,.206):vec3(.27,.24,.18))*crest*(.48*edge*edge+overhead*(.09+.72*sheen*fold));
  // The free surface catches a moving thread of skylight, brightest
  // where the folded edge turns towards the window.
  float catchLight=max(0.,dot(waterNormal,normalize(vec3(-.53,.71,.46))));
  // Looking down into a pool reveals several wet layers. At glancing
  // incidence the overhead light takes over in its thin rolling edge.
  float through=(.26+.34*nv)*(1.-.8*polish);
  wet=mix(wet,undercoat/max(wetWeight,.00001),through);
  wet+=lamp(wetNormal,-rd,LKEY,KEY,vec3(.038),mix(.25,.15,polish))*.51;
  vec3 opal=mix(vec3(.26,.15,.39),vec3(.31,.66,.73),smoothstep(-.32,.35,vein+.24*nv));
  float thinFilm=(1.-nv)*(1.-nv)*(.17+.83*catchLight);
  wet+=opal*thinFilm*(.23+.44*wetLip+.33*thread);
  vec3 glint=(black?vec3(.13,.28,.42):vec3(.75,.63,.44))*(.09+.58*catchLight)*(1.-.54*nv);
  vec3 litWeight=vec3(wetWeight)-vec3(.53,.41,.32)*troughWeight;
  c=(c*dryWeight+wet*litWeight+glint*lipWeight+smokeLight)/max(weight,.00001);
 }
 // The finishing glint stays on the last wet strand as it seals. Restrict
 // it to the observed meniscus, including its curl around the far cheek.
 float glaze=smoothstep(.06,.38,uMassFraction)*(1.-sealing);
 if(glaze>0. && wetWeight>.00001){
  vec2 wrap=frontWrap/wetWeight;
  float front=frontAge/wetWeight;
  float height=q.y/uModel.z;
  float wet=wetWeight/max(.00001,weight);
  c+=glaze*currentLight(black,n,-rd,wrap,front,theta,wet,height,lod);
 }
 c=mix(c,hero,portrait)+contactLight;
 alpha=mix(alpha,coverage,portrait)*closing;
 c=inkDisplay(c);
 // Distance in the bath costs contrast. The far silhouettes lose
 // their warm highlights first, while the close pair stays clear.
 float spanWater=(1.-smoothstep(.20,.65,uModel.w))*smoothstep(.792,.83,uCameraP)*(1.-smoothstep(.864,.920,uCameraP));
 vec3 scatter=mix(vec3(.039,.120,.167),vec3(.179,.376,.434),gl_FragCoord.y/uSize.y);
 c=mix(c,scatter,spanWater*vec3(.47,.34,.27));
 // The weakest silhouettes are edge lit against the deep channel.
 // Restrict the cold glint to the water, leaving the board light exact.
 float window=smoothstep(.782,.818,uCameraP)*(1.-smoothstep(.920,1.016,uCameraP));
 float rim=pow(1.-clamp(dot(n,-rd),0.,1.),3.);
 c+=window*rim*vec3(.09,.18,.22)*(.64+.36*n.y);
 o=vec4(c*alpha,alpha)*uNearFade;gl_FragDepth=1.-clamp(uModel.w+.021*dot(p,-fwd),.01,.98);
}`;

export { INK_MATERIAL_COMPOSITE_FS } from './ink-material-light.js';
