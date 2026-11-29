import { INK_FLUID_MATERIAL } from './ink-fluid-material.js';

// The free flow and a forming piece use the same display-space light from
// the same transported concentration, including every thin optical fringe.
export const INK_FLUID_DRAW=/* glsl */`#version 300 es
precision highp float;
uniform sampler2D uDye,uRear,uFront,uFigures,uFigureDepth;
uniform highp sampler2DArray uLayers,uAttributes;
uniform highp sampler2DArray uLightLayers;
uniform int uLayerCount;
uniform bool uLayered;
uniform vec2 uSize;
uniform float uMix,uProgress;
layout(location=0) out vec4 rear;
layout(location=1) out vec4 front;
${INK_FLUID_MATERIAL}
void main(){
 vec2 uv=gl_FragCoord.xy/uSize;
 if(uLayered){
  rear=vec4(0);front=vec4(0);
  float piece=texture(uFigures,uv).a,depth=1.-texture(uFigureDepth,uv).r;
  for(int z=0;z<6;z++){
   if(z>=uLayerCount)break;
   vec4 ink=texture(uLightLayers,vec3(uv,float(z)));
   float center=(float(z)+.5)/float(uLayerCount);
   // Each slab is clipped continuously by the receiving surface depth.
   float nearShare=depth>.001?smoothstep(depth-.5/float(uLayerCount),depth+.5/float(uLayerCount),center)*(1.-piece):0.;
   float af=1.-pow(max(1e-6,1.-ink.a),nearShare),ar=1.-pow(max(1e-6,1.-ink.a),1.-nearShare);
   vec3 c=ink.rgb/max(ink.a,1e-6);
   front=vec4(c*af,af)+front*(1.-af);rear=vec4(c*ar,ar)+rear*(1.-ar);
  }
  return;
 }
 vec4 mist=inkFluidLight(uDye,uv,uProgress);
 float a=mist.a;vec3 c=mist.rgb/max(a,1e-5);
 float piece=texture(uFigures,uv).a;
 float depth=1.-texture(uFigureDepth,uv).r;
 // A concentration column has a broad central depth. Split its extinction
 // around a real figure rather than drawing a duplicate opaque veil over it.
 float nearShare=depth>.001?clamp((.70-depth)/.52,0.,1.)*(1.-piece):0.;
 float af=1.-pow(max(1e-6,1.-a),nearShare);
 float ar=1.-pow(max(1e-6,1.-a),1.-nearShare);
 vec4 liveRear=vec4(c*ar,ar),liveFront=vec4(c*af,af);
 if(uMix<.999){
   rear=mix(texture(uRear,uv),liveRear,uMix);
   front=mix(texture(uFront,uv),liveFront,uMix);
 }else{rear=liveRear;front=liveFront;}
}`;

// Shade each material cell once, preserving half-float wisps. The native
// composite only clips these six optical slabs around the actual sculpture.
export const INK_FLUID_LIGHT=/* glsl */`#version 300 es
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray uLayers,uAttributes;
uniform vec2 uSize;
uniform int uLayerCount,uLayerBase;
uniform float uProgress;
layout(location=0)out vec4 light0;
layout(location=1)out vec4 light1;
layout(location=2)out vec4 light2;
layout(location=3)out vec4 light3;
${INK_FLUID_MATERIAL}
vec4 shade(int z){return inkLayerLight(uLayers,uAttributes,gl_FragCoord.xy/uSize,min(z,uLayerCount-1),uLayerCount,uProgress);}
void main(){light0=shade(uLayerBase);light1=shade(uLayerBase+1);light2=shade(uLayerBase+2);light3=shade(uLayerBase+3);}
`;
