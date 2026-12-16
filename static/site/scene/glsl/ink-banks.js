import { BANK_COUNT } from '../ink-banks.js';
import { INK_RECEIVER_LENS } from './ink-pigment-resolve.js';

// A folded current occupies a finite, world-aligned volume. The vertex
// stage clips a conservative box to the film. Each ray then follows its
// own chord, including when the eye crosses the near half of a billow.
export const BANK_VS=/*glsl*/`#version 300 es
precision highp float;
uniform vec4 uBank[${BANK_COUNT}],uDye[${BANK_COUNT}];
uniform float uAspect;
flat out vec4 vBank,vDye;
out vec2 vSlope;
void main(){
 vec4 bank=uBank[gl_InstanceID];vBank=bank;vDye=uDye[gl_InstanceID];
 float r=bank.w;
 vec2 a=bank.xy-r,b=bank.xy+r;
 float nearZ=max(.018,bank.z-r),farZ=max(.018,bank.z+r);
 vec2 clip=vec2(.5*uAspect,.5);
 vec2 lo=max(-clip,min(a/nearZ,a/farZ)),hi=min(clip,max(b/nearZ,b/farZ));
 vSlope=mix(lo,hi,vec2(gl_VertexID&1,gl_VertexID>>1));
 gl_Position=vec4(vSlope*2./vec2(uAspect,1.),0,1);
 if(bank.z+r<.02 || any(greaterThanEqual(lo,hi)))gl_Position=vec4(3,3,3,1);
}`;

export const BANK_FS=/*glsl*/`#version 300 es
precision highp float;
precision highp sampler3D;
${INK_RECEIVER_LENS}
uniform sampler3D uEddy;
uniform sampler2D uStudy,uDepth,uFigures;
uniform mat4 uSwim;
uniform vec2 uSize;
uniform float uTurn;
flat in vec4 vBank,vDye;
in vec2 vSlope;
layout(location=0)out vec4 rear;
layout(location=1)out vec4 front;
mat2 spinBank(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
void main(){
 vec3 ray=normalize(vec3(vSlope,1.));
 float radius=vBank.w;
 float along=dot(vBank.xyz,ray);
 vec3 normal=(along*ray-vBank.xyz)/radius;
 float chord2=1.-dot(normal,normal);
 if(chord2<=0.)discard;
 float h=radius*sqrt(chord2);
 float back=along+h,first=max(.055,along-h);
 if(back<=first)discard;
 float seed=vDye.x,ivory=vDye.y,body=vDye.w;
 float theta=seed+uTurn;
 mat3 frame=mat3(uSwim);
 if(uSwim[3].z==0.)frame=mat3(1.);
 // Work in the dye's frame. A secondary roll trails the advancing lip.
 // Its axis is oblique, so flying underneath exposes the hollow fold.
 mat2 tilt=spinBank(1.37*seed+.31*sin(theta));
 mat2 yaw=spinBank(3.45*seed+.23*cos(theta));
 vec3 axis=frame*ray,offset=frame*normal;
 axis.xz=yaw*axis.xz;offset.xz=yaw*offset.xz;
 axis.xy=tilt*axis.xy;offset.xy=tilt*offset.xy;
 vec3 bias=seed*vec3(.31,.83,.17)+vec3(.047*cos(theta),.062*sin(theta),.091*sin(theta+.79));
 vec2 whirl=vec2(.26*cos(theta),-.11+.15*sin(theta));
 float attenuation=1.,lightSum=0.,zSum=0.;
 vec3 center=vec3(0);
 // Smooth the integrated chord before sampling fine detail. Defocus
 // the near water so a filament never magnifies into a flat band.
 float stride=(back-first)/10.;
 for(int i=0;i<10;i++){
  float t=first+stride*(float(i)+.5);
  vec3 p=offset+axis*((t-along)/radius);
  float edge=dot(p,p);
  vec3 q=p;
  q.xy-=whirl;
  q.xy=spinBank((2.58+.81*sin(theta))/(1.+4.4*dot(q.xy,q.xy))+.48*q.z)*q.xy;
  q.xy+=whirl;
  vec4 eddy=textureLod(uEddy,.49*q+bias,0.)-.5;
  vec3 flow=.82*q+bias+.143*eddy.xyz;
  vec4 curl=textureLod(uEddy,flow,0.);
  vec3 lobe=q+eddy.xyz*.48+(curl.xyz-.5)*.25;
  lobe.y+=.14*sin(5.*lobe.x+2.*lobe.z+theta);
  float cap=.46-dot(lobe,lobe*vec3(.82,1.12,1.43));
  float lip=1.-abs(2.*curl.a-1.);
  float core=smoothstep(-.16,.26,cap+.22*eddy.a);
  float ply=smoothstep(-.31,.08,cap)*lip*lip;
  float density=(core*(.59+.71*curl.a)+ply*.66)*(1.-smoothstep(.44,.99,edge));
  float tau=density*(stride/radius)*vDye.z*smoothstep(.056,.27,t);
  float weight=attenuation*(1.-exp(-tau));
  float sun=.51+.30*eddy.g+.31*curl.y+.24*eddy.a-.36*core;
  lightSum+=sun*weight;
  zSum+=t*weight;
  center+=flow*weight;
  attenuation-=weight;
 }
 float alpha=1.-attenuation;
 if(alpha<.002)discard;
 center/=alpha;
 float z=ray.z*zSum/alpha;
 // The relief and the two counter-rotating lamellae travel on the same
 // three-dimensional streamline as the opacity, even on the return view.
 vec4 fold=textureLod(uEddy,center*1.37,0.)-.5;
 vec4 fine=textureLod(uEddy,center*2.91+.23*fold.xyz,0.)-.5;
 vec2 chart=center.xy+.29*center.z+fold.xy*.085+fine.yz*.032;
 float focus=smoothstep(.13,.63,z);
 float lod=max(0.,log2(460.*z/(uSize.y*radius)))+1.5*(1.-focus);
 vec3 ply=textureLod(uStudy,chart,lod).rgb-.5;
 vec3 thread=textureLod(uStudy,2.16*chart+.23*ply.rg,lod+.7).rgb-.5;
 float vein=.57*ply.x+.39*ply.z+.36*thread.x+.25*fine.a;
 float filigree=1.-smoothstep(.01,.14,abs(fold.a+.46*vein));
 float shine=clamp(lightSum/alpha+.46*vein+.18*fold.z+.11*filigree,0.,1.);
 float pearl=shine*shine;
 vec3 carbon=vec3(.003,.009,.026)+vec3(.10,.173,.262)*pearl;
 vec3 milk=mix(vec3(.109,.219,.302),vec3(1.,.968,.88),smoothstep(.06,.93,shine));
 vec3 color=mix(carbon,milk,ivory);
 color+=vec3(.083,.117,.138)*shine*filigree*(1.-.65*alpha);
 float haze=smoothstep(.64,6.4,z);
 color=mix(color,vec3(.069,.237,.292),.64*haze);
 alpha*=clamp(.97+.36*vein,.35,1.)*(1.-.69*haze)*(.61+.39*focus);
 // Split at the first receiving surface. Transparent liquid still admits
 // the rear volume, while a close bank can briefly obscure the next gate.
 vec2 uv=umReceiver(gl_FragCoord.xy/uSize);
 float surface=1.-texture(uDepth,uv).r;
 float covered=smoothstep(.04,.87,texture(uFigures,uv).a);
 float nearZ=.096+.884/(1.+.41*z);
 float veil=covered*smoothstep(-.022,.046,nearZ-surface)*mix(.76,.33,body);
 vec4 pigment=vec4(color,1.);
 front=pigment*(alpha*veil);
 rear=pigment*(alpha*(1.-veil)/max(.001,1.-alpha*veil));
}`;
