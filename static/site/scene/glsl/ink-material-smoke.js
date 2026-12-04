// The same material coordinates travel through the volume and its entrained
// sheets. At the descending head the dye turns outward around a toroidal lip.
// The carrier supplies the bend and roll phase in physical tank coordinates.
import { INK_PLUME_VORTEX_GLSL } from '../ink-tank.js';

export const INK_SMOKE_FLOW=/*glsl*/`
precision highp sampler3D;
uniform sampler3D uInkEddies;
uniform sampler2D uInkFolds;
uniform float uJetDrift;
${INK_PLUME_VORTEX_GLSL}
// Rotate a circular material section in its own plane. Angular displacement
// depends on radius and on the coordinate normal to that plane. Each such
// twist is invertible and preserves volume; composing two leaves the narrow
// strands coherent. Their finite, eccentric supports avoid an axial pole.
vec3 smokeRoll(vec3 local,vec2 axis,vec2 centre,float depthCentre,float angle){
 vec2 tangent=vec2(-axis.y,axis.x);
 vec2 section=vec2(dot(local.xz,axis)-centre.x,local.y-centre.y);
 float across=dot(local.xz,tangent)-depthCentre;
 float r2=dot(section,section)/.72+across*across/.93;
 float t=clamp(1.-r2,0.,1.);
 float a=angle*t*t*(3.-2.*t);
 float c=cos(a),s=sin(a);
 vec2 delta=mat2(c,s,-s,c)*section-section;
 return local+vec3(axis.x*delta.x,delta.y,axis.y*delta.x);
}
vec3 smokeFlow(vec3 p,int drop,vec4 params,float turn,float aspect){
 vec4 frame=plumeFlowFrame(p.y,drop,params,aspect);
 // The tiny first impact is below a pixel. Compressing a full optical
 // chart into that footprint would alias before suspended pigment develops.
 float width=max(.019,frame.z);
 vec2 radial=(p.xz-frame.xy)*vec2(max(1.,aspect),1.)/width;
 vec3 local=vec3(radial.x,frame.w*frame.z/width,radial.y);
 float seed=inkJetSource[drop].z;
 // A dense pulse distends the shaft and then draws the bands together
 // behind it. Backtrace the same pressure wave used by the parcels, so
 // the crease that approaches the throat travels with this change in girth.
 float shaft=1.-smoothstep(-2.4,-1.23,local.y);
 float incoming=turn-1.62*local.y;
 float swell=.18*cos(incoming)+.055*sin(2.*incoming+seed);
 local.xz/=1.+shaft*swell;
 if(abs(local.y)<1.2){
  float phase=.85*sin(seed)+.40*sin(.44*turn+seed);
  vec2 axis=vec2(cos(phase),sin(phase));
  vec2 crossAxis=mat2(.85,.527,-.527,.85)*axis;
  local=smokeRoll(local,axis,vec2(.54,-.03),.11,2.15+.52*sin(turn+seed));
  local=smokeRoll(local,crossAxis,vec2(-.46,-.14),-.25,-1.77+.53*cos(.93*turn-seed));
 }
 local.y+=(p.y/width)-(frame.w*frame.z/width)-.62*turn-.13*shaft*cos(incoming);
 return local;
}
// Back-traced sample of a finite dye volume. A projected light study adds
// small-scale optical structure in each occupied slice. Offsetting its
// coordinates through depth lets overlapping veils scatter independently.
vec2 smokeOptics(vec3 material,float seed,float lod){
 vec3 coord=material*vec3(.26,.16,.27)+seed*vec3(.37,.61,.83);
 vec4 eddies=textureLod(uInkEddies,coord,0.);
 vec3 bend=eddies.rgb-.5;
 vec2 sheetUV=vec2(.30*material.x+.145*material.z,.115*material.y-.057*material.z)
  +.065*bend.xy+vec2(.49+.065*sin(seed),.71*seed);
 float collect=smoothstep(.70,.83,uMaterialP);
 float fold=0.;
 if(collect<1.)fold=(1.-collect)*(textureLod(uInkFolds,sheetUV,lod).g-.5);
 if(collect>0.){
  vec2 uv=vec2(.37*material.x+.14*material.z,.30*material.y-.12*material.z)
   +.095*bend.xy+seed*vec2(.37,.71);
  fold+=collect*(textureLod(uInkFolds,uv,lod).r-.5);
 }
 return vec2(fold,eddies.a-.5);
}
// The material can be in a piece's wake while a neighbouring plume is still
// feeding. The local cohesion controls how long its translucent folds scatter.
float suspendedFolds(float age,float cohesion){
 return smoothstep(.018,.10,age)*(1.-smoothstep(.18,.85,cohesion));
}
float smokeDetailMip(vec4 params,float screenHeight,float z){
 return max(0.,log2(225.*(1.+.46*(1.-z))/(max(.001,params.y)*screenHeight)));
}
`;
