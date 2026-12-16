import { INK_RECEIVER_LENS } from './ink-pigment-resolve.js';
// Bounded optical reconstruction. Gradients, shadows and silver linings follow
// the pigment; no screen-space noise or trail state changes during reversal.
import { INK_MATERIAL_OPTICS } from './ink-material-optics.js';

// Irradiance from an extended overhead window. Integrate its widening
// penumbra in tank-screen coordinates once on a small, linearly filtered
// grid. Nearby depths overlap even when the plunging head is only a bud.
export const INK_WATER_SHADOW_FS=/*glsl*/`#version 300 es
precision highp float;
uniform sampler2D uPigment;
uniform vec2 uShadowSize;
uniform float uAspect,uReach;
out vec4 shadow;
void main(){
 vec2 uv=gl_FragCoord.xy/uShadowSize;
 float blocked=0.;
 for(int k=0;k<16;k++){
  float t=(float(k)+.5)/16.,distance=uReach*t;
  vec2 center=uv+distance*vec2(-.32/uAspect,1.);
  if(center.y>=1.)break;
  float radius=(.003+.025*t)/uAspect;
  // These three positions integrate the first four spatial moments of
  // the softbox's five-point triangular profile. The shadow is broad
  // even where the casting fold has a sharp edge.
  float dx=1.0392305*radius;
  vec3 x=center.x+vec3(-dx,0.,dx);
  vec3 inside=step(vec3(0.),x)*(1.-step(vec3(1.),x));
  vec3 ink=vec3(texture(uPigment,vec2(x.x,center.y)).a,
                texture(uPigment,center).a,texture(uPigment,vec2(x.z,center.y)).a);
  blocked+=dot(ink*inside,vec3(2.,5.,2.))*(1.-t)*(2./(9.*16.));
 }
 shadow=vec4(blocked,0.,0.,1.);
}`;

export const INK_MATERIAL_COMPOSITE_FS=/*glsl*/`#version 300 es
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray uDensity;
uniform sampler2D uFigures,uDepth;
uniform vec2 uSize;
${INK_RECEIVER_LENS}
uniform int uLayerCount;
uniform bool uNoReceiver;
layout(location=0)out vec4 rear;
layout(location=1)out vec4 front;
${INK_MATERIAL_OPTICS}
float column(vec2 p,float z){return dot(texture(uDensity,vec3(p,z)).rg,vec2(1.));}
vec2 phaseColumns(vec4 matter){return clamp(matter.ba/max(matter.rg,vec2(1e-7)),vec2(0),vec2(1));}
vec2 opticalColumns(vec4 matter){
 vec2 phase=phaseColumns(matter);
 vec2 tau=matter.rg*vec2(freeInkExtinction(phase.r),freeInkExtinction(phase.g));
 tau.g*=ivoryDraw(tau.g,1.);
 // The outer plies occupy several depth planes. Keep a diffuse plane
 // transmissive so that stacked wakes do not become a wall of grey.
 // Evaluate each pigment separately for both the light and view rays.
 return tau*(.18+.52*smoothstep(vec2(.06),vec2(1.25),tau));
}
float opticalColumn(vec2 p,float z){return dot(opticalColumns(texture(uDensity,vec3(p,z))),vec2(1));}
void main(){
 vec2 uv=gl_FragCoord.xy/uSize,texel=1./vec2(textureSize(uDensity,0).xy);
 float surface=uNoReceiver?1.:1.-texture(uDepth,umReceiver(uv)).r,solid=uNoReceiver?0.:texture(uFigures,umReceiver(uv)).a;
 rear=vec4(0);front=vec4(0);
 const vec3 lamp=vec3(-.42,.72,.55);
 for(int z=0;z<6;z++){
  if(z>=uLayerCount)break;
  float layer=float(z);vec4 matter=texture(uDensity,vec3(uv,layer));
  float mass=matter.r+matter.g;if(mass<1e-7)continue;
  // Two pigment masses and their transported phase moments share each slab.
  // A concentrated initial cloud stays colloidal; it is not made wet merely
  // by being optically dark. Opposite pigments retain independent phases.
  vec2 phase=phaseColumns(matter),optical=opticalColumns(matter);
  float tau=optical.r+optical.g;
  float ivory=clamp(optical.g/max(tau,1e-7),0.,1.);
  float cohesion=inkCohesion(dot(phase,optical)/max(tau,1e-7));
  // An eight-point derivative avoids axial outlines and follows the folds.
  float l=column(uv-vec2(texel.x,0),layer),r=column(uv+vec2(texel.x,0),layer);
  float b=column(uv-vec2(0,texel.y),layer),t=column(uv+vec2(0,texel.y),layer);
  float lb=column(uv-texel,layer),rt=column(uv+texel,layer);
  float lt=column(uv+vec2(-texel.x,texel.y),layer),rb=column(uv+vec2(texel.x,-texel.y),layer);
  vec2 grad=vec2(2.*(l-r)+lb+lt-rb-rt,2.*(b-t)+lb+rb-lt-rt)/(8.*max(.0008,mass));
  // Reuse the slope stencil to find fine raised creases independent
  // of the pigment mass. Light the crest and shelter the return side.
  float relief=clamp((8.*mass-l-r-b-t-lb-rt-lt-rb)/(8.*max(.0008,mass)),-.24,.27);
  vec3 n=normalize(vec3(grad*2.8,.60));
  float facing=max(0.,dot(n,lamp)),rim=1.-exp(-3.2*length(grad));
  // A short cone toward the overhead softbox includes the neighboring depth
  // slab. Thick folds shadow one another while their thin edges transmit.
  vec2 lightStep=vec2(-.75,1.35)*texel;
  float shade=.48*opticalColumn(uv+lightStep*2.,layer)
    +.29*opticalColumn(uv+lightStep*4.5,layer)
    +.15*opticalColumn(uv+lightStep*8.,min(layer+1.,float(uLayerCount-1)))
    +.08*opticalColumn(uv+lightStep*13.,min(layer+1.,float(uLayerCount-1)));
  float transmission=exp(-shade*mix(.4,.1454545,ivory));
  float thin=exp(-tau*.42),diffuse=.28+.72*facing;
  vec3 charcoal=vec3(.005,.009,.024)*(.55+.45*diffuse);
  vec3 silver=vec3(.28,.46,.62);
  // Brilliance stays at the density's own folds. The head remains dark;
  // light does not introduce a separate screen-filling mist layer.
  charcoal+=silver*rim*(.10+.40*facing)*(.22+.78*thin)*(.40+.60*transmission);
  vec3 pearl=vec3(.88,.82,.70)*(.42+.58*diffuse)*(.46+.54*transmission);
  pearl+=vec3(.30,.32,.31)*rim*(.25+.45*facing);
  vec3 color=mix(charcoal,pearl,ivory);
  color*=1.+1.35*min(0.,relief);
  color+=mix(silver,vec3(.84,.85,.76),ivory)*max(0.,relief)*diffuse*transmission;
  vec3 halfLight=normalize(lamp+vec3(0,0,1));
  float wet=pow(max(0.,dot(n,halfLight)),mix(7.,32.,cohesion));
  color+=mix(vec3(.17,.22,.24),vec3(.27,.28,.25),ivory)*wet*cohesion*rim;
  float depth=(layer+.5)/float(uLayerCount);
  float alpha=1.-exp(-tau);
  vec4 ink=vec4(inkDisplay(color)*alpha,alpha);
  if(solid>.01&&depth>surface)front=ink+front*(1.-alpha);
  else rear=ink+rear*(1.-alpha);
 }
}`;
