import { INK_FEED_GLSL } from '../ink-sculpture.js';
import { INK_RECEIVER_LENS } from './ink-pigment-resolve.js';

// A cross section through the water entrained by each rolling collector.
// Two depths ride the inward turn, one behind the deposit and one curling
// across its shoulder. They share the sculpture's dye, position and clock.
export const ENTRAINMENT_VS=/*glsl*/`#version 300 es
precision highp float;
uniform vec4 uSource[32],uFold[32];
uniform float uAngle,uAspect;
${INK_FEED_GLSL}
out vec2 vLocal;
flat out vec4 vDye;
flat out vec4 vTurn;
void main(){
 int id=gl_InstanceID/2;
 vec4 origin=uSource[id],fold=uFold[id];
 float seed=fold.x,side=float(gl_InstanceID%2)*2.-1.;
 float hand=sign(cos(seed*3.));float spin=seed+hand*uAngle;
 float loose=1.-smoothstep(.19,1.,fold.z);
 vec3 anchorFold=intakeOrbit(seed,side,fold.z,uAngle+seed,1.);
 float scale=origin.w*(.30+.31*loose);
 float depth=origin.z-.021*origin.w*anchorFold.z;
 vec2 anchor=origin.xy+origin.w*anchorFold.xy/vec2(uAspect,1.);
 vec2 corner=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;
 float bend=.46*hand+.31*cos(spin+side);
 float c=cos(bend),s=sin(bend);
 vec2 off=mat2(c,-s,s,c)*(corner*vec2(.81,1.15))*scale;
 vec2 point=anchor+off/vec2(uAspect,1.);

 vLocal=corner;
 vDye=vec4(fold.y,depth,fold.w*(side>0.?.61:1.),loose);
 vTurn=vec4(seed,hand,spin,side);
 if(vDye.z<.002)gl_Position=vec4(2.,2.,0.,1.);
 else gl_Position=vec4(point*2.-1.,0.,1.);
}`;

export const ENTRAINMENT_FS=/*glsl*/`#version 300 es
precision highp float;
precision highp sampler3D;
${INK_RECEIVER_LENS}
uniform sampler3D uRollVolume;
uniform sampler2D uDepth,uFigures;
uniform vec2 uSize;
in vec2 vLocal;
flat in vec4 vDye;
flat in vec4 vTurn;
layout(location=0)out vec4 rear;
layout(location=1)out vec4 front;
void main(){
 vec2 p=vLocal;
 float edge=dot(p,p);
 if(edge>1.)discard;
 float seed=vTurn.x,hand=vTurn.y,phase=vTurn.z,side=vTurn.w;
 // Backtrace a toroidal curl. The core moves in a slow arc while
 // the lip turns back on itself. Finer eddies ride the same stream.
 vec2 orbit=vec2(cos(phase),sin(phase));
 vec3 base=vec3(p*vec2(.79,.92)+.06*orbit,seed+side*.29+.072*orbit.x);
 vec4 billow=textureLod(uRollVolume,base,0.);
 vec2 delta=p+.174*(billow.xy-.5)-.17*orbit;
 float twist=hand*(2.4+.77*orbit.y)/(1.+6.*dot(delta,delta));
 float s=sin(twist),c=cos(twist);
 vec2 flow=mat2(c,s,-s,c)*delta+.19*orbit;
 vec3 at=vec3(flow*vec2(.61,.77)+.084*orbit,seed+.10*side+.115*orbit.y);
 vec4 coarse=textureLod(uRollVolume,at,0.);
 vec3 stream=at+.165*(coarse.xyz-.5);
 vec4 fine=textureLod(uRollVolume,stream*2.11,0.);
 vec4 trace=textureLod(uRollVolume,stream*4.8+.29*fine.xyz,0.);
 vec2 q=p+.41*(coarse.xy-.5)+.24*(billow.yz-.5)+.24*(fine.yz-.5)+.085*(trace.xz-.5);
 float fold=.29*coarse.a+.35*fine.a+.20*trace.a+.16*billow.a;
 float ridge=1.-abs(2.*fold-1.);
 float body=.39-dot(q,q)+.33*(fold-.5)+.34*(coarse.z-.5)+.30*(billow.a-.5);
 float mass=(1.-smoothstep(.56,1.,edge))*(.80*smoothstep(-.20,.32,body)+.20*ridge*smoothstep(-.40,.08,body));
 if(mass<.002)discard;
 vec2 uv=umReceiver(gl_FragCoord.xy/uSize);
 float solid=1.-texture(uDepth,uv).r;
 float ahead=smoothstep(-.023,.028,vDye.y-solid);
 float thickness=vDye.z*mass*(.60+fold+.19*trace.a);
 float alpha=1.-exp(-thickness);
 float light=clamp(.44+.28*q.y-.17*q.x+.52*(coarse.z-.42)+.33*(fine.x-.44)+.18*trace.a,0.,1.);
 float lip=smoothstep(.53,.94,ridge)*(.2+.8*light)*(1.-.63*mass);
 vec3 milk=mix(vec3(.31,.46,.56),vec3(1.,.961,.87),light)+lip*vec3(.13,.132,.14);
 vec3 blue=mix(vec3(.009,.015,.048),vec3(.084,.153,.237),light)+lip*vec3(.087,.117,.157);
 vec3 ink=mix(blue,milk,vDye.x);
 // Only the thin, near lip veils the wet carving. Everything else
 // scatters behind the solid and shares its shadow in the water pass.
 float veil=ahead*(1.-smoothstep(.0,.14,abs(vDye.y-solid)))*(.21+.43*vDye.w);
 if(solid>.01&&vDye.y-solid>.07)veil=mix(veil,.76,smoothstep(.07,.18,vDye.y-solid));
 veil*=smoothstep(.06,.83,texture(uFigures,uv).a);
 vec4 sampleInk=vec4(ink,1.);
 front=sampleInk*(alpha*veil);
 rear=sampleInk*(alpha*(1.-veil)/max(.001,1.-alpha*veil));
}`;
