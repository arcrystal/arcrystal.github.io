import { HEAD_SHARE_EDGE, HEAD_KERNEL_AXES, HEAD_KERNEL_SHEARS, HEAD_KERNEL_SUPPORT, CLOUD_INTAKE_GLSL, CLOUD_GATHER_END } from '../ink-material-config.js';
import {TANK_GLSL,INK_PLUME_VORTEX_GLSL,PLUME_MIN_ASPECT} from '../ink-tank.js';
import { SWIM_GLSL } from '../ink-swim.js';

const HEAD_SHAPE=/*glsl*/`
const vec3 inkHeadAxes=vec3(${HEAD_KERNEL_AXES.map(x=>x.toFixed(8)).join(',')});
const float inkHeadSupport=${HEAD_KERNEL_SUPPORT.toFixed(8)};
const float inkHeadProjectedSupport=${(2.8+Math.hypot(...HEAD_KERNEL_SHEARS.slice(0,2))+.02).toFixed(8)};
`;

// A turning cross section can put its original long X axis into Z. Include
// the bowed centreline too, in both the screen quad and ray intersection.
export const INK_INTAKE_BOUNDS=/*glsl*/`
vec2 intakeReach(vec2 pull){
 float early=min(pull.x,pull.y),late=max(pull.x,pull.y);
 vec2 extent=min(vec2(3.),vec2(2.4,1.8)+min(1.,2.85*late)*vec2(1.8,2.4));
 float bend=.22*min(1.,3.14159*min(late,1.-early));
 return extent*(1.-.79*early)+bend;
}
`;

// Two RGBA records per source and shared key: center/colour, half extents/phase.
// The final row holds draw order, core mass, immutable impact time and owner+1.
export const INK_HEAD_FRAME=/*glsl*/`
${HEAD_SHAPE}
uniform sampler2D uHeadFrames;
uniform sampler2D uHeadPhase;
uniform int uHeadCells;
uniform float uHeadSampling;
float headCurrentPhase(int id){
 vec2 moments=texelFetch(uHeadPhase,ivec2(id,0),0).rg;
 return moments.x>0.?clamp(moments.y/moments.x,0.,1.):0.;
}
vec4 headCurve(ivec2 at,int a,int b,float t){
 vec4 A=texelFetch(uHeadFrames,ivec2(at.x,a),0),B=texelFetch(uHeadFrames,ivec2(at.x,b),0);
 // Prepared envelopes cover both adjacent intervals and the owner-clock
 // offsets. Convex interpolation cannot overshoot their certified support.
 return mix(A,B,t);
}
float headFrameTime(int id){
 vec4 header=texelFetch(uHeadFrames,ivec2(id*2,uKeyCount),0);
 int owner=int(header.a)-1;if(owner<0)return uMaterialP;
 // Identical impact clamp to materialTime: source and all of its material
 // use the same clock, including the first 0.035 progress after entry.
 float hit=header.b,born=clamp((uProgress-hit)/.035,0.,1.);born=born*born*born*(10.+born*(-15.+6.*born));
 float q=uProgress+(uBodyTimes[owner]-uProgress)*born;
 return uProgress>=hit?max(hit,q):q;
}
void headFrame(int id,out vec4 center,out vec4 halfExtent){
 float k=clamp(headFrameTime(id)/uEnd*float(uKeyCount-1),0.,float(uKeyCount-1));
 int a=int(floor(k)),b=min(uKeyCount-1,a+1);float t=k-float(a);
 center=headCurve(ivec2(id*2,0),a,b,t);halfExtent=headCurve(ivec2(id*2+1,0),a,b,t);
 halfExtent.xyz=max(halfExtent.xyz,vec3(.012));
 halfExtent.w=clamp(halfExtent.w,0.,1.);
}
// Shared by the actual volume quad and its conservative screen occupancy mask.
void headScreenBounds(vec3 center,vec3 halfExtent,out vec2 lo,out vec2 hi){
 lo=vec2(2);hi=vec2(-1);
 for(int i=0;i<8;i++){
  vec3 corner=vec3((i&1)==0?-1.:1.,(i&2)==0?-1.:1.,(i&4)==0?-1.:1.);
  vec2 p=tankPoint(center+halfExtent*corner,uCam,uAspect).xy;
  lo=min(lo,p);hi=max(hi,p);
 }
}
// The long axis follows the transported toroidal roll, rather than gravity.
// The three columns form an orthonormal, right-handed physical-space basis;
// rotating it changes neither the Gaussian determinant nor its pigment mass.
mat3 headBasis(vec2 material,float seed,float age){
 float alpha=6.283185*material.x+.18*sin(age*3.+seed);
 float theta=6.283185*material.y+age*3.2+.45*sin(2.*alpha+seed);
 vec3 radial=vec3(cos(alpha),0,sin(alpha)),around=vec3(-sin(alpha),0,cos(alpha));
 vec3 roll=normalize(-sin(theta)*radial+vec3(0,1.15*cos(theta),0));
 return mat3(normalize(cross(roll,around)),roll,around);
}
vec3 headAxisScale(mat3 basis){
 vec3 a=inkHeadAxes.x*basis[0],b=inkHeadAxes.y*basis[1],c=inkHeadAxes.z*basis[2];
 return sqrt(a*a+b*b+c*c);
}
float headSigma(int drop,float radius,float q,float hit,float attached,float born,vec3 halfExtent,mat3 basis){
 float sigma=radius*(.18+.82*materialEase(hit,hit+.075,q))*mix(1.,.55,attached);
 vec3 cell=2.*halfExtent*vec3(max(1.,uAspect),1,1)/float(uHeadCells),axis=headAxisScale(basis);
 vec3 minimum=uHeadSampling*cell/axis;float sampling=max(minimum.x,max(minimum.y,minimum.z));
 float mass=texelFetch(uHeadFrames,ivec2(drop*2,uKeyCount),0).g;
 float safe=pow(max(0.,mass*born)/(20000.*15.74961*inkHeadAxes.x*inkHeadAxes.y*inkHeadAxes.z*min(1.,uAspect)),1./3.);
 return max(sigma,max(sampling,safe));
}
vec3 headSupport(float sigma,mat3 basis){
 return inkHeadSupport*sigma*headAxisScale(basis)/vec3(max(1.,uAspect),1,1);
}
float headShare(vec3 p,vec3 center,vec3 halfExtent,vec3 support){
 vec3 edge=(abs(p-center)+support)/max(halfExtent,vec3(.001));
 return 1.-smoothstep(${HEAD_SHARE_EDGE.toFixed(5)},1.,max(edge.x,max(edge.y,edge.z)));
}
vec2 jetProfile(vec3 p,vec3 center,vec3 extent,float clock){
 float axial=clamp(.5+.5*(p.y-center.y)/extent.y,0.,1.);
 // The inlet is sharply bounded. Entrained water opens the shoulder behind
 // the falling nose, then the same mass relaxes into the collection kernel.
 return vec2(mix(1.86,2.40,smoothstep(.46,.83,axial)),1.-smoothstep(.68,.81,clock));
}
`;

export const INK_SWIM_BOUNDS=/*glsl*/`
// The projected extent of a cap includes both its near and far sides.
// Optical depth maps monotonically to reciprocal distance, so each box
// in screen x/y and reciprocal distance has eight homogeneous corners.
void swimBounds(vec3 center,vec3 halfExtent,inout vec2 lo,inout vec2 hi){
 if(uSwim[3].z==0.)return;
 float depth=tankPoint(center,uCam,uAspect).z;
 float reach=dot(vec2(.13,.60),halfExtent.yz);
 vec2 a=lo,b=hi,scale=vec2(uSwim[3].z,1.);
 vec3 lower=vec3(1e8),upper=vec3(-1e8);
 lo=vec2(2);hi=vec2(-1);
 for(int i=0;i<8;i++){
  vec2 uv=mix(a,b,vec2(i&1,(i>>1)&1));
  vec3 v=swimView(uv,depth+((i&4)==0?-reach:reach));
  lower=min(lower,v);upper=max(upper,v);
  vec2 at=uSwim[3].xy+v.xy/(max(.075,v.z)*scale);
  lo=min(lo,at);hi=max(hi,at);
 }
 if(upper.z<=.075){lo=vec2(-1);hi=lo;return;}
 // Extra vertices on the cut have the same divisor. Their numerators
 // lie inside the original box. Enclose that cross-section without
 // expanding every passing peripheral curl to the full screen.
 if(lower.z<.075){
  lo=min(lo,uSwim[3].xy+lower.xy/(.075*scale));
  hi=max(hi,uSwim[3].xy+upper.xy/(.075*scale));
 }
 lo=clamp(lo,0.,1.);hi=clamp(hi,0.,1.);
}
`;

export const INK_MATERIAL_HEAD_VS=/*glsl*/`#version 300 es
precision highp float;
precision highp int;
uniform float uMaterialP,uProgress,uEnd,uAspect;
uniform float uBodyTimes[32];
uniform vec4 uCloudIntakes[32];
uniform float uBloomP;
uniform int uKeyCount;
uniform vec4 uCam;
${TANK_GLSL}
${SWIM_GLSL}
float materialEase(float a,float b,float x){float t=clamp((x-a)/(b-a),0.,1.);return t*t*t*(10.+t*(-15.+6.*t));}
${INK_HEAD_FRAME}
${INK_PLUME_VORTEX_GLSL}
${CLOUD_INTAKE_GLSL}
${INK_INTAKE_BOUNDS}
flat out int vDrop;
flat out vec4 vCloud;
flat out vec4 vCloudPull;
flat out vec2 vCloudSpan;
flat out float vCloudMass,vCloudMetric;
flat out vec3 vHeadCenter,vHeadHalf;
flat out vec4 vHeadScreen;
flat out float vHeadWhite,vHeadPhase;
out vec2 vTankUV;
${INK_SWIM_BOUNDS}
void main(){
 int drop=int(texelFetch(uHeadFrames,ivec2(gl_InstanceID*2,uKeyCount),0).r);
 vec4 center,halfExtent;headFrame(drop,center,halfExtent);
 vDrop=drop;vHeadCenter=center.xyz;vHeadHalf=halfExtent.xyz;vHeadWhite=center.w;vHeadPhase=headCurrentPhase(drop);
 vec2 lo,hi;headScreenBounds(center.xyz,halfExtent.xyz,lo,hi);
 swimBounds(center.xyz,halfExtent.xyz,lo,hi);vHeadScreen=vec4(lo,hi);
 vec4 params=plumeFlowParams(drop,uMaterialP,uAspect),pose=plumeLipPose(drop,params,uAspect);
 // A narrow entering sheet broadens under its own supply. Its tip and
 // the photo ribbon share the same radius through the camera crossing.
 if(drop==0)params.y*=ridgeBloom(uBloomP);
 vec3 origin=vec3(pose.x,params.w,pose.y);
 vec4 upper=uCloudIntakes[drop*2],lower=uCloudIntakes[drop*2+1];
 vec2 pull=vec2(inkPull(upper.w,uMaterialP),inkPull(lower.w,uMaterialP));
 vCloudMetric=mix(max(${PLUME_MIN_ASPECT},uAspect),max(1.,uAspect),.5*(pull.x+pull.y));
 float seed=inkJetSource[drop].z;
 vec3 shoulder=intakeArc(vec3(origin.x,0.,origin.z),upper.xyz,pull.x,seed+1.7,vCloudMetric);
 vec3 cap=intakeArc(origin,lower.xyz,pull.y,seed,vCloudMetric);
 float inlet=origin.y/params.y,axial=max(.05*params.y,(cap.y-shoulder.y)/max(.00001,inlet));
 vCloud=vec4(cap.xz,params.y,cap.y);
 vCloudPull=vec4((shoulder.xz-cap.xz)*vec2(vCloudMetric,1.)/params.y,pull);
 vCloudSpan=vec2(inlet,axial/params.y);
 float supply=texelFetch(uHeadPhase,ivec2(drop,0),0).r;
 float reserve=texelFetch(uHeadFrames,ivec2(drop*2,uKeyCount),0).g;
 vCloudMass=clamp(supply/max(.000001,4096.*reserve),0.,1.);
 if(uMaterialP<${CLOUD_GATHER_END}){
  vec2 reach=intakeReach(pull)*params.y/vec2(vCloudMetric,1.);
  vec3 lowerBound=min(shoulder,cap)-vec3(reach.x,0.,reach.y);
  float noseScale=1.-.79*pull.y;
  vec3 upperBound=max(shoulder,cap)+vec3(reach.x,1.10*params.y*noseScale,reach.y);
  vec2 cloudLo,cloudHi;headScreenBounds(.5*(lowerBound+upperBound),.5*(upperBound-lowerBound),cloudLo,cloudHi);
  swimBounds(.5*(lowerBound+upperBound),.5*(upperBound-lowerBound),cloudLo,cloudHi);
  if(hi.x<0.){lo=cloudLo;hi=cloudHi;}
  else if(cloudHi.x>=0.){lo=min(lo,cloudLo);hi=max(hi,cloudHi);}
 }
 vec2 corner=vec2(gl_VertexID & 1,gl_VertexID >> 1);
 // Interpolate projected coordinates. The fragment shader now bends
 // the viewing ray back to tank coordinates at each sampled layer.
 vTankUV=mix(lo,hi,corner);
 gl_Position=vec4(vTankUV*2.-1.,0,1);
 if(uProgress<texelFetch(uHeadFrames,ivec2(drop*2,uKeyCount),0).b||texelFetch(uHeadPhase,ivec2(drop,0),0).r<=0.)gl_Position=vec4(3,3,3,1);
}`;

// Composed shears have unit Jacobian. They fold the same Gaussian material
// without a multiplying noise mask or changing its integrated mass.
export const INK_HEAD_WARP=/*glsl*/`
${HEAD_SHAPE}
vec3 inkHeadWarp(vec3 q,float seed){
 q.x+=${HEAD_KERNEL_SHEARS[0].toFixed(8)}*sin(2.4*q.y+seed);
 q.y+=${HEAD_KERNEL_SHEARS[1].toFixed(8)}*sin(2.1*q.x-seed);
 q.z+=${HEAD_KERNEL_SHEARS[2].toFixed(8)}*sin(2.6*q.y+.7*seed);
 return q;
}
// Integrals of (1-s)^2(1+2s), s=dot(q,q)/R^2, over the ball and along
// its viewing chord. The volume is (32 pi/63) R^3. Both reconstructions
// have unit mass, a flat centre and a compact zero-slope outer surface.
const float jetIntegral=1.59572960;
float jetVolume(float d2,float R){
 float s=min(1.,d2/(R*R)),edge=1.-s;
 return edge*edge*(1.+2.*s)/(jetIntegral*R*R*R);
}
float jetMarginal(float d2,float R){
 float s=min(1.,d2/(R*R)),edge=1.-s;
 return edge*edge*sqrt(edge)*((16./15.)*(1.+2.*s)+(32./105.)*edge)/(jetIntegral*R*R);
}
`;
