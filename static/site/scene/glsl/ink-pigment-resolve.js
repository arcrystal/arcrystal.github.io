// After submersion the chamber and its overlapping volumes are already resolved.
// Share the same display-pitch fold filter between the direct and cached paths.
export const INK_FINE_LIGHT=/*glsl*/`
uniform vec3 uInkLens;
vec2 umLens(vec2 uv){return uInkLens.xy+(uv-uInkLens.xy)/uInkLens.z;}
float umFineLight(vec2 uv,vec2 displaySize){
 vec4 sampleFold=texture(uTerrain,uv);
 vec3 moments=sampleFold.xyz/max(.0001,sampleFold.a);
 vec2 dx=dFdx(moments.xy),dy=dFdy(moments.xy);
 if(sampleFold.a>.018){
  float variance=max(0.,moments.z-dot(moments.xy,moments.xy));
  float confidence=smoothstep(.018,.24,sampleFold.a)*exp(-35.*variance);
  float area=abs(dx.x*dy.y-dx.y*dy.x);
  float roundness=2.*area/max(1e-10,dot(dx,dx)+dot(dy,dy));
  confidence*=smoothstep(.045,.24,roundness)*(1.-smoothstep(.007,.030,max(length(dx),length(dy))));
  vec2 ratio=displaySize/vec2(textureSize(uTerrain,0));
  // A fine photographic crease modulates scattered light. Extinction
  // comes entirely from the volume so the outline stays with the ink.
  // Resolve the creases between the optical grid and an individual
  // pixel. The broad sample keeps the shoulder's modeled light intact.
  vec2 gx=dx*max(1.65,.90*ratio.x),gy=dy*max(1.65,.90*ratio.y);
  // A turning fold carries fine dye across the ray during one exposure.
  // Average the narrowest ridges over two study texels even on Retina.
  float exposure=max(1.,2./(float(textureSize(uPlate,0).x)*max(1.e-6,max(length(gx),length(gy)))));
  vec2 grain=textureGrad(uPlate,moments.xy,gx*exposure,gy*exposure).gb
            -textureGrad(uPlate,moments.xy,dx*max(7.,4.5*ratio.x),dy*max(7.,4.5*ratio.y)).gb;
  return exp2(confidence*clamp(dot(grain,vec2(.30,.49)),-.13,.14))-1.;
 }
 return 0.;
}
`;

export const INK_FINISH_FS=/*glsl*/`#version 300 es
precision highp float;
uniform sampler2D uInkAir,uTerrain,uPlate;
uniform vec4 uPixels;
uniform vec2 uBathPixels;
out vec4 color;
${INK_FINE_LIGHT}
void main(){
 vec2 uv=(gl_FragCoord.xy-uPixels.xy)/uPixels.zw;
 vec2 bathPx=clamp(uv*uBathPixels,vec2(.5),uBathPixels-.5);
 vec4 bath=texture(uInkAir,bathPx/vec2(textureSize(uInkAir,0)));
 float relief=umFineLight(umLens(uv),uPixels.zw*uInkLens.z);
 // Stationary sub-code-value dither preserves gradients in the clear water.
 vec3 n=fract(gl_FragCoord.xyx*.1031);n+=dot(n,n.yzx+33.33);
 float dither=(fract((n.x+n.y)*n.z)-.5)/255.;
 color=vec4(bath.rgb+relief*bath.a+dither,1.);
}
`;
