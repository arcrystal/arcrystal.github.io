import { INK_FLUID_MATERIAL } from './ink-fluid-material.js';
import { TANK_GLSL } from '../ink-tank.js';

// The free flow and a forming piece use the same display-space light from
// the same transported concentration, including every thin optical fringe.
// The carrier is stored as the underwater camera sees it (ink-tank.js
// CARRIER_CAMERA); each slab is re-projected through the current camera, so
// the same ink stays put in the tank while the camera dives and returns.
export const INK_FLUID_DRAW=/* glsl */`#version 300 es
precision highp float;
uniform sampler2D uDye,uRear,uFront,uFigures,uFigureDepth;
uniform highp sampler2DArray uLayers,uAttributes;
uniform highp sampler2DArray uLightLayers,uLightPrevious,uVelocity;
uniform int uLayerCount;
uniform bool uLayered;
uniform vec2 uSize;
// The film between two steps of the water (in slow motion a step comes only
// every few frames): uBlend 0 … 1 from the previous step's light to the
// current one, each carried along its own water velocity (cells per second)
// to this moment, so every frame is made of real states (no jumps at a step).
uniform float uMix,uProgress,uAspect,uBlend,uStepSeconds;
uniform vec4 uCam;
layout(location=0) out vec4 rear;
layout(location=1) out vec4 front;
${TANK_GLSL}
${INK_FLUID_MATERIAL}
// Cubic B-spline reconstruction (four bilinear taps) of the shaded slab: the
// light cache is several screen pixels per cell, and plain bilinear shows its
// cells as stair-steps along every crisp liquid edge.
vec4 smoothLight(highp sampler2DArray light,vec2 uv,int z){
 vec2 size=vec2(textureSize(light,0).xy),p=uv*size-.5,i=floor(p),f=p-i;
 vec2 w0=(1.-f)*(1.-f)*(1.-f)/6.,w1=(4.-6.*f*f+3.*f*f*f)/6.,w2=(1.+3.*f+3.*f*f-3.*f*f*f)/6.,w3=f*f*f/6.;
 vec2 g0=w0+w1,g1=w2+w3,h0=(i-.5+w1/g0)/size,h1=(i+1.5+w3/g1)/size;
 float k=float(z);
 return g0.y*(g0.x*texture(light,vec3(h0,k))+g1.x*texture(light,vec3(h1.x,h0.y,k)))
       +g1.y*(g0.x*texture(light,vec3(h0.x,h1.y,k))+g1.x*texture(light,vec3(h1,k)));
}
vec4 filmLight(vec2 c,int z,vec2 texel){
 vec2 at=vec2(c.x,min(c.y,1.-.5*texel.y));
 if(uBlend>=.999)return smoothLight(uLightLayers,at,z);
 vec2 travel=uStepSeconds*texture(uVelocity,vec3(at,float(z))).xy/vec2(textureSize(uVelocity,0).xy);
 vec4 previous=smoothLight(uLightPrevious,at-uBlend*travel,z),current=smoothLight(uLightLayers,at+(1.-uBlend)*travel,z);
 return mix(previous,current,uBlend);
}
void main(){
 vec2 uv=gl_FragCoord.xy/uSize;
 rear=vec4(0);front=vec4(0);
 float piece=texture(uFigures,uv).a,depth=1.-texture(uFigureDepth,uv).r;
 vec2 texel=1./vec2(textureSize(uLightLayers,0).xy);
 for(int z=0;z<8;z++){
  if(z>=uLayerCount)break;
  float center=(float(z)+.5)/float(uLayerCount);
  // Under the free surface only; nothing outside the stored volume.
  // Between the free surface and the stored volume's top row the top row
  // continues (the stems reach the surface); the sides and floor fade out.
  vec3 c=carrierFromScreen(uv,center,uCam,uAspect);
  float inside=smoothstep(-.004,.004,c.z)*smoothstep(-texel.x,0.,c.x)*smoothstep(-texel.x,0.,1.-c.x)*smoothstep(-texel.y,0.,c.y);
  if(inside<=0.)continue;
  vec4 ink=filmLight(c.xy,z,texel)*inside;
  // Each slab is clipped continuously by the receiving surface depth.
  float nearShare=depth>.001?smoothstep(depth-.5/float(uLayerCount),depth+.5/float(uLayerCount),center)*(1.-piece):0.;
  float af=1.-pow(max(1e-6,1.-ink.a),nearShare),ar=1.-pow(max(1e-6,1.-ink.a),1.-nearShare);
  vec3 col=ink.rgb/max(ink.a,1e-6);
  front=vec4(col*af,af)+front*(1.-af);rear=vec4(col*ar,ar)+rear*(1.-ar);
 }
}`;

// Shade each material cell once, preserving half-float wisps. The native
// composite only clips these optical slabs around the actual sculpture.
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
