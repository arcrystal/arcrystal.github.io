import { INK_FEED_GLSL } from '../ink-sculpture.js';
import { INK_RECEIVER_LENS } from './ink-pigment-resolve.js';

// Span runs from the deposit out to its source. The same phase in
// the outer mist and in the film travels towards smaller spans as mass
// arrives. A held advance of one full turn returns to the same fold.
const intakeFlow=/*glsl*/`
float intakeTravel(float span,float mass){return span+.783*mass;}
float intakeCurrent(float travel,float phase){return 12.7*travel+phase;}
float intakeLag(float side){return side>0.?2.34:0.;}
`;

// The nearest intake can project to more than the entire viewport.
// Tighten the water and the free end of its film in the same frame,
// keeping the contact point fixed against the carving.
export const INK_INTAKE_SCALE=/*glsl*/`
${intakeFlow}
float intakeScale(float height){
 float narrow=1.-smoothstep(.41,1.,uAspect);
 float closePass=smoothstep(.18,1.22,height*(1.+.66*narrow));
 return 1.-smoothstep(.805,.825,uMaterialP)*(.19+(.26+.119*narrow)*closePass);
}
`;

// A cross section through the water entrained by each rolling collector.
// Two depths ride the inward turn, one behind the deposit and one curling
// across its shoulder. They share the sculpture's dye, position and clock.
export const ENTRAINMENT_VS=/*glsl*/`#version 300 es
precision highp float;
uniform vec4 uSource[32],uFold[32];
uniform float uAngle,uAspect,uMaterialP;
${INK_INTAKE_SCALE}
${INK_FEED_GLSL}
out vec2 vLocal;
flat out vec4 vDye,vTurn;
flat out vec3 vRoot,vSweep,vCurve;
void main(){
 int id=gl_InstanceID/2;
 vec4 origin=uSource[id],fold=uFold[id];
 float seed=fold.x,side=float(gl_InstanceID%2)*2.-1.;
 float mass=fold.z,phase=uAngle+seed;
 float extent=intakeScale(origin.w),scale=origin.w*extent;
 float loose=1.-smoothstep(.19,1.,mass);
 float supply=smoothstep(.013,.34,mass);
 // The outer half of the actual feeder. Interpolate its depth as well
 // as its bearing so the far arm can slip under the growing carving.
 vec3 root=intakeOrbit(seed,side,mass,phase,.53);
 vec3 crest=intakeOrbit(seed,side,mass,phase,.765);
 vec3 tip=intakeOrbit(seed,side,mass,phase,1.);
 vec3 control=2.*crest-.5*(root+tip);
 vRoot=root;vSweep=2.*(control-root);vCurve=tip-root-vSweep;
 // Use the convex hull of the three controls as a conservative bound.
 float border=.22+.20*loose;
 vec2 lo=min(root.xy,min(control.xy,tip.xy))-border;
 vec2 hi=max(root.xy,max(control.xy,tip.xy))+border;
 vec2 corner=vec2(gl_VertexID&1,gl_VertexID>>1);
 vLocal=mix(lo,hi,corner);
 vec2 point=origin.xy+scale*vLocal/vec2(uAspect,1.);
 float weight=fold.w*extent*(.32+.56*supply)*(side>0.?.76:1.);
 vDye=vec4(fold.y,origin.z,weight,loose);
 vTurn=vec4(seed,phase+intakeLag(side),mass,.021*scale);
 if(weight<.002)gl_Position=vec4(2.,2.,0.,1.);
 else gl_Position=vec4(point*2.-1.,0.,1.);
}`;

export const ENTRAINMENT_FS=/*glsl*/`#version 300 es
precision highp float;
precision highp sampler3D;
${INK_RECEIVER_LENS}
${intakeFlow}
uniform sampler3D uRollVolume;
uniform sampler2D uDepth,uFigures;
uniform vec2 uSize;
in vec2 vLocal;
flat in vec4 vDye,vTurn;
flat in vec3 vRoot,vSweep,vCurve;
layout(location=0)out vec4 rear;
layout(location=1)out vec4 front;
void main(){
 vec2 p=vLocal-vRoot.xy,chord=vSweep.xy+vCurve.xy;
 float t=clamp(dot(p,chord)/max(.0001,dot(chord,chord)),0.,1.);
 // Find the local station on the curl, then follow the dye along
 // that curve. Rounded ends keep the dilute margin continuous.
 for(int j=0;j<2;j++){
  vec2 tangent=vSweep.xy+2.*t*vCurve.xy;
  vec2 delta=p-t*(vSweep.xy+t*vCurve.xy);
  t=clamp(t+dot(tangent,delta)/max(.0001,dot(tangent,tangent)),0.,1.);
 }
 vec3 curve=vRoot+t*(vSweep+t*vCurve);
 vec2 axis=normalize(vSweep.xy+2.*t*vCurve.xy+vec2(.00001));
 float width=(.22+.20*vDye.w)*(.34+.66*t);
 vec2 diff=(vLocal-curve.xy)/width;
 float edge=dot(diff,diff);
 if(edge>=1.)discard;
 float seed=vTurn.x,phase=vTurn.y,mass=vTurn.z;
 float span=.53+.47*t;
 vec2 q=vec2(dot(diff,axis),dot(diff,vec2(-axis.y,axis.x)));
 // Broad shoulders in the mist stretch into two thin pleats. Use a
 // continuous length coordinate from the loose end to the seam.
 float travel=intakeTravel(span,mass)+.13*q.x;
 float wind=intakeCurrent(travel,phase);
 vec3 at=vec3(1.24*travel,.25*q.y+.09*sin(wind),.19*cos(phase)+.17*cos(wind))+seed;
 vec4 coarse=textureLod(uRollVolume,at,0.)-.5;
 vec3 stream=at+.21*coarse.xyz;
 vec4 fine=textureLod(uRollVolume,stream*2.11,0.)-.5;
 vec4 trace=textureLod(uRollVolume,stream*4.8+.29*fine.xyz,.7)-.5;
 float slip=q.y+.38*coarse.x+.21*fine.g+.17*sin(wind+1.53*coarse.g);
 float split=.26+.08*sin(wind+.71)+.11*fine.z;
 float primary=exp(-14.*slip*slip);
 float seam=abs(slip)-split;
 float thread=exp(-65.*seam*seam);
 float fold=.5+.48*coarse.a+.31*fine.a+.21*trace.a;
 float veil=(1.-smoothstep(.17,1.,edge))*smoothstep(.02,.72,fold+.2*thread);
 float wave=.50+.50*cos(wind+.93*slip+.7*coarse.b);
 float stain=(.18+.43*primary+.37*thread+.10*t)*(.74+.46*wave);
 float thickness=vDye.z*veil*stain*(.69+.31*smoothstep(.0,.35,t));
 float alpha=1.-exp(-thickness);
 if(alpha<.003)discard;
 float light=clamp(.56+.46*coarse.z+.36*fine.x+.16*trace.a+.14*thread-.16*primary,0.,1.);
 float lip=thread*(.21+.79*light)*wave;
 vec3 milk=mix(vec3(.31,.46,.56),vec3(1.,.961,.87),light)+lip*vec3(.13,.132,.14);
 vec3 blue=mix(vec3(.009,.015,.048),vec3(.084,.153,.237),light)+lip*vec3(.087,.117,.157);
 vec3 ink=mix(blue,milk,vDye.x);
 // Leave the silhouette readable as the lip feeds under the surface.
 vec2 uv=umReceiver(gl_FragCoord.xy/uSize);
 float depth=vDye.y-vTurn.w*curve.z;
 float solid=1.-texture(uDepth,uv).r;
 float ahead=smoothstep(-.023,.028,depth-solid);
 float cover=ahead*(.12+.29*vDye.w)*smoothstep(.06,.83,texture(uFigures,uv).a);
 vec4 sampleInk=vec4(ink,1.);
 front=sampleInk*(alpha*cover);
 rear=sampleInk*(alpha*(1.-cover)/max(.001,1.-alpha*cover));
}`;
