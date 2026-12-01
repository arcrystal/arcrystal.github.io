// The ink itself is transported. These passes never relax it toward a picture.
//
// One shallow three-dimensional carrier. Velocity is staggered on a MAC grid
// whose depth layers are the pigment's own layers: u on each cell's +x face,
// v on its +y face, w on its +z face (towards the viewer), in horizontal
// velocity cells per second. A layer is uDepthCell cells thick, so the
// pressure projection couples the slabs as one incompressible volume and ink
// crosses between them through the same face fluxes that move the water.
import { CARRIER_CAMERA } from '../ink-tank.js';
import { MAX_BODIES } from '../ink-bodies.js';
export const MAX_SOURCES=48, MAX_VORTICES=4, MAX_PACKETS=16;
const H=/* glsl */`#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler2DArray;
uniform vec2 uCells;
bool bad(float x){return (floatBitsToUint(x)&0x7f800000u)==0x7f800000u;}
vec4 clean(vec4 a){return vec4(bad(a.x)?0.:a.x,bad(a.y)?0.:a.y,bad(a.z)?0.:a.z,bad(a.w)?0.:a.w);}
vec4 at(sampler2D t,ivec2 i){return texelFetch(t,clamp(i,ivec2(0),ivec2(textureSize(t,0))-1),0);}
`;
const O=H+'out vec4 o;\n';
// Every volume pass writes four layers per draw (uLayerBase..+3).
const V=H+/* glsl */`
uniform int uLayerBase,uLayerCount;
uniform float uDepthCell,uDt,uProgress;
layout(location=0)out vec4 layer0;
layout(location=1)out vec4 layer1;
layout(location=2)out vec4 layer2;
layout(location=3)out vec4 layer3;
void outputLayers(vec4 a,vec4 b,vec4 c,vec4 d){layer0=clean(a);layer1=clean(b);layer2=clean(c);layer3=clean(d);}
#define LAYERS(run) void main(){outputLayers(run(uLayerBase),uLayerBase+1<uLayerCount?run(uLayerBase+1):vec4(0),uLayerBase+2<uLayerCount?run(uLayerBase+2):vec4(0),uLayerBase+3<uLayerCount?run(uLayerBase+3):vec4(0));}
const ivec3 X=ivec3(1,0,0),Y=ivec3(0,1,0),Z=ivec3(0,0,1);
vec4 fetch3(sampler2DArray t,ivec3 c){return texelFetch(t,clamp(c,ivec3(0),textureSize(t,0)-1),0);}
// One component of a field at a point p in cell units (cell centres at i+.5).
// The array filters bilinearly within a layer; depth is interpolated here.
float layerLerp(sampler2DArray t,vec2 tc,float k,int ch){
 float n=float(textureSize(t,0).z);k=clamp(k,0.,n-1.);float k0=floor(k);
 return mix(texture(t,vec3(tc,k0))[ch],texture(t,vec3(tc,min(k0+1.,n-1.)))[ch],k-k0);
}
`;
// Staggered velocity sampling. Wall faces are zero; between the wall and the
// first interior face a component falls linearly to that zero.
const VELOCITY=/* glsl */`
uniform sampler2DArray uVel;
float faceSample(sampler2DArray t,vec3 p,int ch){
 vec3 n=vec3(textureSize(t,0));
 vec3 off=ch==0?vec3(1,.5,.5):ch==1?vec3(.5,1,.5):vec3(.5,.5,1);
 vec3 q=p-off; // fractional face index
 float v=layerLerp(t,(q.xy+.5)/n.xy,q.z,ch);
 float wall=ch==0?p.x:ch==1?p.y:p.z,far=(ch==0?n.x:ch==1?n.y:n.z)-(ch==0?p.x:ch==1?p.y:p.z);
 return v*clamp(wall,0.,1.)*clamp(far,0.,1.);
}
vec3 velAt(sampler2DArray t,vec3 p){return vec3(faceSample(t,p,0),faceSample(t,p,1),faceSample(t,p,2));}
vec3 velAt(vec3 p){return velAt(uVel,p);}
vec3 toCells(vec3 v){return v*vec3(1,1,1./uDepthCell);} // displacement in cell units
vec3 traceBack(vec3 p){vec3 v=velAt(p);return p-uDt*toCells(velAt(p-.5*uDt*toCells(v)));}
float uFace(ivec3 c){ivec3 n=textureSize(uVel,0);return any(lessThan(c,ivec3(0)))||c.x>=n.x-1||c.y>=n.y||c.z>=n.z?0.:texelFetch(uVel,c,0).x;}
float vFace(ivec3 c){ivec3 n=textureSize(uVel,0);return any(lessThan(c,ivec3(0)))||c.x>=n.x||c.y>=n.y-1||c.z>=n.z?0.:texelFetch(uVel,c,0).y;}
float wFace(ivec3 c){ivec3 n=textureSize(uVel,0);return any(lessThan(c,ivec3(0)))||c.x>=n.x||c.y>=n.y||c.z>=n.z-1?0.:texelFetch(uVel,c,0).z;}
`;
const B=CARRIER_CAMERA.map(v=>v.toFixed(4));
// Tank depth below the free surface of a carrier row (ink-tank.js carrierDepth).
const DEPTH=/* glsl */`float tankDepth(float cy,float z){return (${B[0]}+${B[1]}*(.5-z)-cy)/${B[2]};}\n`;
// The local material stage: 0 a heavy plume, 1 a rolled smoke sheet, 2 a
// cohesive liquid. It changes constitutive behaviour and light, never mass.
const STAGE=/* glsl */`
float stageSmoke(float s){return clamp(s,0.,1.);}
float stageLiquid(float s){return clamp(s-1.,0.,1.);}
// Interface compression: weak in rolled smoke (sheets stay crisp), full in liquid.
float stageCohesion(float s){return .12*smoothstep(.35,1.,s)+.88*clamp(s-1.,0.,1.);}
// A heavy plume rolls into smoke with its own age (seconds since release),
// dense cores later than thin fringes; the liquid stage still follows the story.
// matte: ink a seed is gathering keeps no story gloss (it is a smoky knot until the body forms).
float stageTarget(float P,float total,float age,float matte){
 float den=smoothstep(.03,.4,total);
 return smoothstep(8.,18.,age)*(1.-.6*den)+smoothstep(.71-.035*den,.83-.025*den,P)*mix(.35,1.,den)*(1.-matte);
}
`;
// The 32 seeds (ink-bodies.js records: one body a row, six texels). Lengths in
// screen heights; a body's centre in carrier UV with its depth as a slab fraction.
const BODIES=/* glsl */`
uniform sampler2D uBodies;
uniform int uBodyCount;
uniform float uSlab,uBodyAxial;
vec4 bodyTexel(int k,int j){return texelFetch(uBodies,ivec2(k,j),0);}
// The pull on each colour (sh/s): minus the gradient of a compact gaussian
// potential, elongated along the piece's spine and weaker along the disk's
// axis. Curl-free: the pull never twirls; only the water turns.
void bodyPull(vec3 X,vec2 metric,out vec3 black,out vec3 ivory){
 black=ivory=vec3(0);
 for(int j=0;j<${MAX_BODIES};j++){
  if(j>=uBodyCount)break;
  vec4 b0=bodyTexel(0,j),b5=bodyTexel(5,j);vec3 r=X-vec3(b0.xy*metric,b0.z*uSlab);
  if(dot(r,r)>=b5.z*b5.z)continue;
  vec4 b2=bodyTexel(2,j);if(b2.w<=0.)continue;
  vec4 b1=bodyTexel(1,j),b3=bodyTexel(3,j),b4=bodyTexel(4,j);
  vec3 n=b1.xyz,s=b2.xyz,t=cross(n,s);float h=dot(r,n),r1=dot(r,s),r2=dot(r,t),e2=b4.y*b4.y;
  float q=(r1*r1/e2+r2*r2+uBodyAxial*h*h)/(b3.z*b3.z);if(q>=4.)continue;
  vec3 U=-b2.w*exp(-q)*(1.-smoothstep(2.25,4.,q))*(1.-smoothstep(b3.w,1.6*b3.w,abs(h)))*(r1/e2*s+r2*t+uBodyAxial*h*n);
  if(b5.x<.5)black+=U;else ivory+=U;
 }
}
`;
// A seed stops pulling a colour where that colour is already near the cap in
// this slab (the densest texel, not a mean: a sub-cell ribbon must not collapse
// into a hair), and never pulls faster than the drift cap.
const PEAK=/* glsl */`
uniform sampler2DArray uDensity;
uniform float uBodyCap,uDriftCap;
vec2 layerPeak(vec2 uv,int z){
 ivec3 n=textureSize(uDensity,0);ivec2 c=ivec2(uv*vec2(n.xy));vec2 p=vec2(0);
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)p=max(p,texelFetch(uDensity,ivec3(clamp(c+ivec2(x,y),ivec2(0),n.xy-1),z),0).ba);
 return p;
}
void limit(inout vec3 b,inout vec3 i,vec2 uv,int z){
 vec2 sat=1.-smoothstep(vec2(.55*uBodyCap),vec2(uBodyCap),layerPeak(uv,z));
 b*=sat.x*min(1.,uDriftCap/max(length(b),1e-6));i*=sat.y*min(1.,uDriftCap/max(length(i),1e-6));
}
`;

export const INK_SIM_SHADERS={
 // A full sculpture is rendered by the same ray/SDF as the eventual solid.
 // Keep points along its contour (a 2D jump flood on the collection grid).
 guideSeed:O+/* glsl */`
uniform sampler2D uGuide;
void main(){
 vec2 uv=gl_FragCoord.xy/uCells,step=.5/uCells;
 vec4 best=vec4(-1.);vec2 distance2=vec2(1e8);
 vec2 metric=vec2(uCells.x/uCells.y,1.);
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
  vec2 p=clamp(uv+vec2(float(x),float(y))*step,.001,.999);
  vec4 g=texture(uGuide,p);
  if(g.a<.03||g.b<.006)continue;
  vec2 lo=min(min(texture(uGuide,p+vec2(step.x,0)).rg,texture(uGuide,p-vec2(step.x,0)).rg),
              min(texture(uGuide,p+vec2(0,step.y)).rg,texture(uGuide,p-vec2(0,step.y)).rg));
  float d=dot((p-uv)*metric,(p-uv)*metric);
  if(g.r>.05 && lo.r<.05 && d<distance2.x){best.xy=p;distance2.x=d;}
  if(g.g>.05 && lo.g<.05 && d<distance2.y){best.zw=p;distance2.y=d;}
 }
 o=best;
}
`,
 guideJump:O+/* glsl */`
uniform sampler2D uNearest;
uniform int uJump;
void main(){
 ivec2 c=ivec2(gl_FragCoord.xy);vec2 uv=gl_FragCoord.xy/uCells;
 vec2 metric=vec2(uCells.x/uCells.y,1.);vec4 best=vec4(-1.);vec2 distance2=vec2(1e8);
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
  vec4 p=at(uNearest,c+uJump*ivec2(x,y));
  vec2 db=(p.xy-uv)*metric,dw=(p.zw-uv)*metric;
  float b=dot(db,db),w=dot(dw,dw);
  if(p.x>=0. && b<distance2.x){best.xy=p.xy;distance2.x=b;}
  if(p.z>=0. && w<distance2.y){best.zw=p.zw;distance2.y=w;}
 }
 o=best;
}
`,
 // Collection drift: flow out of the water into a forming solid's contour (its
 // supply until stage S7's capture; the seeds' own pull is BodyDrift). It is
 // kept apart from the projected, incompressible water velocity and acts on
 // each colour separately.
 collect:O+/* glsl */`
uniform sampler2D uNearest,uGuide;
uniform bool uHasGuide;
uniform float uGatherUrgency;
float anatomyDistance(vec2 uv,int channel){
 vec4 field=texture(uNearest,uv);
 vec2 point=channel==0?field.xy:field.zw;
 if(point.x<0.)return 0.;
 float d=length((point-uv)*vec2(uCells.x/uCells.y,1.));
 return texture(uGuide,uv)[channel]>.05?d:-d;
}
void main(){
 vec2 uv=gl_FragCoord.xy/uCells,metric=vec2(uCells.x/uCells.y,1);
 vec4 drift=vec4(0);
 if(uHasGuide){
  vec4 nearest=texture(uNearest,uv),local=texture(uGuide,uv);
  for(int channel=0;channel<2;channel++){
   vec2 point=channel==0?nearest.xy:nearest.zw;
   if(point.x<0.)continue;
   vec4 target=texture(uGuide,point);
   float activation=smoothstep(.006,.45,target.b)*target.a;
   if(activation<=0.)continue;
   vec2 d=(point-uv)*metric;
   float distance=length(d),inside=local[channel]*local.a;
   vec2 normal=d/max(distance,1e-5);
   if(inside>.05){
    // A central signed-distance gradient dies smoothly on medial ridges.
    vec2 e=1./uCells;
    vec2 grad=.5*uCells/metric*vec2(anatomyDistance(uv+vec2(e.x,0),channel)-anatomyDistance(uv-vec2(e.x,0),channel),
                                    anatomyDistance(uv+vec2(0,e.y),channel)-anatomyDistance(uv-vec2(0,e.y),channel));
    normal=grad*min(1.,1./max(length(grad),1e-5));
   }
   float reach=exp(-distance*distance/mix(.11,1.8,uGatherUrgency));
   float speed=mix(min(.45,.14+1.7*distance),.095,smoothstep(.02,.22,inside));
   float turn=(channel==0?-1.:1.)*.055*smoothstep(.012,.12,distance)*(1.-smoothstep(.0,.18,inside));
   vec2 flow=activation*reach*(speed*mix(1.,2.,uGatherUrgency)*normal+turn*vec2(-normal.y,normal.x))/metric;
   if(channel==0)drift.xy=mix(drift.xy,flow,activation*.94);
   else drift.zw=mix(drift.zw,flow,activation*.94);
  }
 }
 o=clean(clamp(drift,vec4(-.7),vec4(.7)));
}
`,
 // Divergence of the collection drift, per colour (1/s).
 continuity:O+/* glsl */`
uniform sampler2D uDrift;
void main(){
 ivec2 i=ivec2(gl_FragCoord.xy);
 vec4 dx=.5*uCells.x*(at(uDrift,i+ivec2(1,0))-at(uDrift,i-ivec2(1,0)));
 vec4 dy=.5*uCells.y*(at(uDrift,i+ivec2(0,1))-at(uDrift,i-ivec2(0,1)));
 o=clean(vec4(dx.x+dy.y,dx.z+dy.w,0,1));
}
`,
 // Each seed's pull on its own colour, per slab (uv/s; black xy, ivory zw).
 bodyDrift:V+BODIES+PEAK+/* glsl */`
vec4 run(int z){
 vec2 uv=gl_FragCoord.xy/uCells,metric=vec2(uCells.x/uCells.y,1.);
 vec3 b,i;bodyPull(vec3(uv*metric,(float(z)+.5)/float(uLayerCount)*uSlab),metric,b,i);
 if(dot(b,b)+dot(i,i)==0.)return vec4(0);
 limit(b,i,uv,z);return vec4(b.xy/metric,i.xy/metric);
}
LAYERS(run)
`,
 // The pull across the slabs (slabs/s, + towards the viewer) and the in-slab
 // drift's divergence (1/s), per colour: transport's conservative form.
 bodyDriftV:V+BODIES+PEAK+/* glsl */`
uniform sampler2DArray uDriftH;
vec4 run(int z){
 vec2 uv=gl_FragCoord.xy/uCells,metric=vec2(uCells.x/uCells.y,1.);ivec3 c=ivec3(ivec2(gl_FragCoord.xy),z);
 vec4 dx=.5*uCells.x*(fetch3(uDriftH,c+X)-fetch3(uDriftH,c-X)),dy=.5*uCells.y*(fetch3(uDriftH,c+Y)-fetch3(uDriftH,c-Y));
 vec3 b,i;bodyPull(vec3(uv*metric,(float(z)+.5)/float(uLayerCount)*uSlab),metric,b,i);vec2 w=vec2(0);
 if(dot(b,b)+dot(i,i)>0.){limit(b,i,uv,z);w=vec2(b.z,i.z)*float(uLayerCount)/uSlab;}
 return vec4(w,dx.x+dy.y,dx.z+dy.w);
}
LAYERS(run)
`,
 // Mean kinetic energy in screen heights per second, squared: tiles, then one value.
 energy:O+/* glsl */`
uniform sampler2DArray uCenter,uDensity,uAttr,uForce;
uniform sampler2D uTiles;
uniform int uFinal;
void main(){
 if(uFinal==1){
  ivec2 cells=textureSize(uTiles,0);float sum=0.,count=0.;
  for(int y=0;y<16;y++)for(int x=0;x<16;x++){if(x>=cells.x||y>=cells.y)continue;vec2 a=texelFetch(uTiles,ivec2(x,y),0).xy;sum+=a.x;count+=a.y;}
  o=vec4(sum/max(1.,count),0,0,1);return;
 }
 ivec3 cells=textureSize(uCenter,0);ivec2 base=ivec2(gl_FragCoord.xy)*16;
 float sum=0.,count=0.;
 for(int z=0;z<8;z++){if(z>=cells.z)break;
  for(int y=0;y<16;y++)for(int x=0;x<16;x++){
   ivec2 i=base+ivec2(x,y);if(any(greaterThanEqual(i,cells.xy)))continue;
   // Everything but a young plume: its own fall is not stirring to be damped.
   vec2 d=texelFetch(uDensity,ivec3(i,z),0).rg;
   float a=1.-smoothstep(.05,.4,d.x+d.y)*(1.-smoothstep(4.,8.,texelFetch(uAttr,ivec3(i,z),0).z));
   // Nor a seed's own turning water (the last step's mask): it is neither measured nor damped.
   a*=1.-texelFetch(uForce,ivec3(i,z),0).w;
   sum+=a*texelFetch(uCenter,ivec3(i,z),0).w/float(cells.y*cells.y);count+=a;
  }
 }
 o=vec4(sum,count,0,1);
}
`,
};

// ---- velocity: a staggered three-dimensional water field -------------------
Object.assign(INK_SIM_SHADERS,{
 // Pigment averaged over each velocity cell: the heavy part of the water.
 // While seeds gather, .ba also holds each colour's densest pigment texel in
 // the cell (the seeds' saturation must see a ribbon thinner than a cell; it
 // takes the maximum over neighbouring cells itself, so no margin here).
 velDensity:V+/* glsl */`
uniform sampler2DArray uLayers;
uniform bool uPeaks;
vec4 run(int z){
 vec2 sum=vec2(0),cell=floor(gl_FragCoord.xy);
 for(int a=0;a<3;a++)for(int b=0;b<3;b++){
  vec2 uv=(cell+(vec2(a,b)+.5)/3.)/uCells;
  sum+=max(vec2(0),texture(uLayers,vec3(uv,float(z))).rg);
 }
 vec2 peak=vec2(0);
 if(uPeaks){
  ivec2 D=textureSize(uLayers,0).xy;vec2 k=vec2(D)/uCells;ivec2 lo=ivec2(floor(cell*k)),hi=min(ivec2(ceil((cell+1.)*k))-1,D-1);
  for(int y=0;y<6;y++){if(lo.y+y>hi.y)break;for(int x=0;x<6;x++){if(lo.x+x>hi.x)break;peak=max(peak,texelFetch(uLayers,ivec3(lo+ivec2(x,y),z),0).rg);}}
 }
 return vec4(sum/9.,peak);
}
LAYERS(run)
`,
 // Cell-centred velocity and its squared speed.
 velCenter:V+VELOCITY+/* glsl */`
vec4 run(int z){
 ivec3 c=ivec3(ivec2(gl_FragCoord.xy),z);
 vec3 v=.5*vec3(uFace(c)+uFace(c-X),vFace(c)+vFace(c-Y),wFace(c)+wFace(c-Z));
 return vec4(v,dot(v,v));
}
LAYERS(run)
`,
 velCurl:V+/* glsl */`
uniform sampler2DArray uCenter;
vec3 C(ivec3 c){return fetch3(uCenter,c).xyz;}
vec4 run(int z){
 ivec3 c=ivec3(ivec2(gl_FragCoord.xy),z);
 vec3 dx=.5*(C(c+X)-C(c-X)),dy=.5*(C(c+Y)-C(c-Y)),dz=.5*(C(c+Z)-C(c-Z))/uDepthCell;
 vec3 w=vec3(dy.z-dz.y,dz.x-dx.z,dx.y-dy.x);
 return vec4(w,length(w));
}
LAYERS(run)
`,
 // Cell-centred body force (cells/s²): heavy pigment in a stratified bath,
 // finite impact impulses, momentum-only stirring and confinement.
 velForce:V+DEPTH+STAGE+BODIES+/* glsl */`
uniform sampler2DArray uCenter,uCurl,uDensity,uAttr,uAttr2;
uniform sampler2D uThermo;
uniform vec4 uSources[${MAX_SOURCES}],uSourceMotion[${MAX_SOURCES}];
uniform vec4 uModes[6];
uniform float uModeDepth[6];
uniform int uSourceCount;
uniform vec4 uVortices[${MAX_VORTICES}];
uniform int uVortexCount;
uniform float uConfinement,uBuoyancy,uDrag,uDragLate,uImpulseRate,uEnergyTarget,uBodyRelax;
float curlMag(ivec3 c){return fetch3(uCurl,c).w;}
vec4 run(int z){
 ivec3 c=ivec3(ivec2(gl_FragCoord.xy),z);
 vec2 uv=gl_FragCoord.xy/uCells,metric=vec2(uCells.x/uCells.y,1),x=uv*metric;
 float zt=(float(z)+.5)/float(uLayerCount);
 vec3 v=texelFetch(uCenter,c,0).xyz;
 vec4 A=texelFetch(uAttr,c,0),Bm=texelFetch(uAttr2,c,0);
 float smoke=stageSmoke(A.a),liquid=stageLiquid(A.a);
 vec2 pig=texelFetch(uDensity,c,0).rg;
 vec3 f=vec3(0);
 // The seeds turn the water in their own tilted disks toward a Lamb–Oseen
 // profile, azimuthally only and only inside their reach; the strength is the
 // seed's growth rate, so a paused frame's turn depends on its growth alone.
 // (Each seed is tested only within its swirl or the core of its pull, b0.w.)
 vec3 Xb=vec3(x,zt*uSlab),bodyFlow=vec3(0);float bodyMask=0.;
 for(int j=0;j<${MAX_BODIES};j++){
  if(j>=uBodyCount)break;
  vec4 b0=bodyTexel(0,j);vec3 r=Xb-vec3(b0.xy*metric,b0.z*uSlab);
  if(dot(r,r)>=b0.w*b0.w)continue;
  vec4 b1=bodyTexel(1,j),b2=bodyTexel(2,j),b3=bodyTexel(3,j),b4=bodyTexel(4,j),b5=bodyTexel(5,j);
  vec3 n=b1.xyz;float h=dot(r,n);vec3 rp=r-h*n;float rho=length(rp),axial=1.-smoothstep(b3.w,1.6*b3.w,abs(h));
  if(b3.x>0.&&rho<b3.x){
   float W=b5.y*axial*(1.-smoothstep(.6*b3.x,b3.x,rho));
   float q=rho*rho/(b3.y*b3.y),profile=q<1e-3?rho/(b3.y*b3.y)*(1.-.5*q):(1.-exp(-q))/rho;
   vec3 e=cross(n,rp)/max(rho,1e-6);float vt=b1.w*profile/6.2831853;
   f+=uCells.y*uBodyRelax*W*(vt-dot(v,e)/uCells.y)*e;bodyFlow+=W*vt*e;bodyMask=max(bodyMask,W);
  }
  vec3 s=b2.xyz,t=cross(n,s);float r1=dot(r,s),r2=dot(r,t);
  float qd=(r1*r1/(b4.y*b4.y)+r2*r2+uBodyAxial*h*h)/(b3.z*b3.z);
  bodyMask=max(bodyMask,b4.w*axial*(1.-smoothstep(.5,1.,qd)));
 }
 // Confinement keeps the coarse grid's rolling curls; rolled smoke sheets
 // keep more of them than heavy heads or cohesive liquid (and none is boosted
 // where a seed turns the water).
 vec4 w=texelFetch(uCurl,c,0);
 vec3 g=.5*vec3(curlMag(c+X)-curlMag(c-X),curlMag(c+Y)-curlMag(c-Y),(curlMag(c+Z)-curlMag(c-Z))/uDepthCell);
 f+=uConfinement*(1.-.75*bodyMask)*mix(.8,1.15,smoke*(1.-liquid))*cross(g/(length(g)+1e-5),w.xyz);
 float energy=texelFetch(uThermo,ivec2(0),0).r;
 // The controller only calms the broad currents, never drives them harder:
 // boosted, they spin the whole tank into gyres.
 float gain=clamp(uEnergyTarget/max(energy,.0008),.2,1.);
 // Broad divergence-free modes, tilted through depth so the slabs shear and
 // exchange water instead of sharing one planar velocity.
 vec3 X3=vec3(x,zt*uSlab);
 for(int j=0;j<6;j++){
  vec4 m=uModes[j];vec3 k=vec3(m.xy,uModeDepth[j]);
  vec3 dir=cross(k,normalize(vec3(.31,.22,1.)));dir*=inversesqrt(max(dot(dir,dir),1e-12));
  f+=uCells.y*gain*m.w*sin(dot(k,X3)+m.z)*dir;
 }
 // Two counter-rotating dipoles whose cores lean through the depth.
 for(int j=0;j<${MAX_VORTICES};j++){
  if(j>=uVortexCount)break;
  vec4 ring=uVortices[j];
  vec2 d=(uv-ring.xy)*metric+vec2(.035,-.02)*(zt-.5)*(j<2?1.:-1.);
  float r2=dot(d,d),core=max(.008,ring.z),gamma=clamp(ring.w,-.35,.35);
  f.xy+=uCells.y*gain*gamma*(.8+.4*zt)*(1.-exp(-r2/(core*core)))/(6.2831853*max(1e-6,r2))*vec2(-d.y,d.x);
 }
 // Impact impulses and stirring jets add momentum only.
 for(int j=0;j<${MAX_SOURCES};j++){
  if(j>=uSourceCount)break;
  vec4 s=uSources[j],m=uSourceMotion[j];
  vec2 d=(uv-s.xy)*metric;float dz=(zt-m.w)*uSlab,radius=max(.003,s.z);
  float e=s.w*exp(-(dot(d,d)+dz*dz)/(radius*radius));
  f+=e*uImpulseRate*(m.xyz*uCells.y-v);
 }
 // Pigment is heavier than the bath, and heaviest while young. The bath is
 // stratified softly and deeply: a head glides down to its own neutral level
 // (the restoring force fades near it, so it eases in without bouncing), and
 // slows as the water it takes in dilutes it, its cap billowing wider.
 float heavy=pig.r+.82*pig.g,age=A.z;
 // Settled ink holds its place: its pull towards the level fades with age,
 // so overlapping families cannot keep turning the tank over in big rings.
 float G=uBuoyancy*(.25+.75*exp(-age/8.)+exp(-age/6.))*mix(1.,.38,smoke)*mix(1.,.75,liquid);
 float dl=Bm.x-tankDepth(uv.y,zt);
 f.y-=uCells.y*G*heavy*tanh(dl/.25);
 // Drag on the fall only (the cap's own roll is free), stronger near the
 // level so a head glides in rather than overshooting; once a plume has
 // settled, full drag lets it rest there.
 float near=1.-smoothstep(.0,.3,abs(dl));
 // Ink turns with its seed's water, so drag acts on the motion relative to it.
 vec3 vr=v-uCells.y*bodyFlow;
 f-=min(heavy,3.)*(vec3(0,(uDrag+1.2*near)*vr.y,0)+uDragLate*smoothstep(3.,6.,age)*vr);
 return vec4(f,bodyMask);
}
LAYERS(run)
`,
 // Faces gain the average force of their two cells, viscosity and damping.
 velApply:V+VELOCITY+STAGE+BODIES+/* glsl */`
uniform sampler2DArray uForce,uAttr,uDensity;
uniform sampler2D uThermo;
uniform float uEnergyTarget,uBodyViscosity;
vec4 run(int z){
 ivec3 c=ivec3(ivec2(gl_FragCoord.xy),z),n=textureSize(uVel,0);
 vec3 v=vec3(uFace(c),vFace(c),wFace(c));
 vec3 fc=texelFetch(uForce,c,0).xyz;
 vec3 face=.5*vec3(fc.x+fetch3(uForce,c+X).x,fc.y+fetch3(uForce,c+Y).y,fc.z+fetch3(uForce,c+Z).z);
 vec3 lap=vec3(uFace(c+X)+uFace(c-X)+uFace(c+Y)+uFace(c-Y)-4.*v.x+(uFace(c+Z)+uFace(c-Z)-2.*v.x)/(uDepthCell*uDepthCell),
               vFace(c+X)+vFace(c-X)+vFace(c+Y)+vFace(c-Y)-4.*v.y+(vFace(c+Z)+vFace(c-Z)-2.*v.y)/(uDepthCell*uDepthCell),
               wFace(c+X)+wFace(c-X)+wFace(c+Y)+wFace(c-Y)-4.*v.z+(wFace(c+Z)+wFace(c-Z)-2.*v.z)/(uDepthCell*uDepthCell));
 // Condensed cores resist fine-scale strain while broad circulation survives.
 float liquid=stageLiquid(texelFetch(uAttr,c,0).a);
 // Excess stirring is damped everywhere but in a young, falling plume.
 float energy=texelFetch(uThermo,ivec2(0),0).r;
 vec2 d=texelFetch(uDensity,c,0).rg;
 float ambient=1.-smoothstep(.05,.4,d.x+d.y)*(1.-smoothstep(4.,8.,texelFetch(uAttr,c,0).z));
 // Near a forming body the water thickens (its arms arrive as syrup); the
 // viscosity lives only in the water, never in the stage, so it adds no gloss.
 float bodyMask=texelFetch(uForce,c,0).w,nearBody=0.;
 if(bodyMask>0.){
  vec2 metric=vec2(uCells.x/uCells.y,1.);vec3 Xc=vec3((vec2(c.xy)+.5)/uCells*metric,(float(z)+.5)/float(uLayerCount)*uSlab);
  for(int j=0;j<${MAX_BODIES};j++){
   if(j>=uBodyCount)break;vec4 b4=bodyTexel(4,j);if(b4.z<=0.)continue;
   // (The thickening has fallen to 2% four body radii out.)
   vec4 b0=bodyTexel(0,j),b3=bodyTexel(3,j);float reach=min(max(b3.x,2.*b3.z),4.*b4.x),dist=length(Xc-vec3(b0.xy*metric,b0.z*uSlab));
   if(dist>=reach)continue;float u=(dist-b4.x)/(1.5*b4.x);
   nearBody+=b4.z*exp(-u*u)*(1.-smoothstep(.6*reach,reach,dist));
  }
 }
 float damping=.12+.8*max(0.,energy/uEnergyTarget-1.)*ambient*(1.-bodyMask);
 float nu=min(mix(.04,1.4,liquid)+uBodyViscosity*min(nearBody,1.),.45/(uDt*(4.+2./(uDepthCell*uDepthCell))));
 v=v*exp(-damping*uDt)+uDt*(face+nu*lap);
 v*=min(1.,uCells.y*.75/max(length(v),1e-5));
 if(c.x>=n.x-1)v.x=0.;if(c.y>=n.y-1)v.y=0.;if(c.z>=n.z-1)v.z=0.;
 return vec4(v,0);
}
LAYERS(run)
`,
 // Semi-Lagrangian advection of each staggered component (forward half of MacCormack).
 velAdvect:V+VELOCITY+/* glsl */`
vec4 run(int z){
 vec3 base=vec3(floor(gl_FragCoord.xy),float(z));
 return vec4(faceSample(uVel,traceBack(base+vec3(1,.5,.5)),0),
             faceSample(uVel,traceBack(base+vec3(.5,1,.5)),1),
             faceSample(uVel,traceBack(base+vec3(.5,.5,1)),2),0);
}
LAYERS(run)
`,
 velCorrect:V+VELOCITY+/* glsl */`
uniform sampler2DArray uVelF;
float corrected(ivec3 c,vec3 p,int ch){
 vec3 v=toCells(velAt(p)),from=traceBack(p);
 float f=texelFetch(uVelF,c,0)[ch];
 float r=f+.5*(texelFetch(uVel,c,0)[ch]-faceSample(uVelF,p+uDt*v,ch));
 vec3 off=ch==0?vec3(1,.5,.5):ch==1?vec3(.5,1,.5):vec3(.5,.5,1);
 ivec3 i0=ivec3(floor(from-off));float lo=1e9,hi=-1e9;
 for(int k=0;k<8;k++){float a=fetch3(uVel,i0+ivec3(k&1,(k>>1)&1,(k>>2)&1))[ch];lo=min(lo,a);hi=max(hi,a);}
 return clamp(r,lo,hi);
}
vec4 run(int z){
 ivec3 c=ivec3(ivec2(gl_FragCoord.xy),z),n=textureSize(uVel,0);vec3 base=vec3(c);
 vec3 v=vec3(corrected(c,base+vec3(1,.5,.5),0),corrected(c,base+vec3(.5,1,.5),1),corrected(c,base+vec3(.5,.5,1),2));
 if(c.x>=n.x-1)v.x=0.;if(c.y>=n.y-1)v.y=0.;if(c.z>=n.z-1)v.z=0.;
 return vec4(v,0);
}
LAYERS(run)
`,
 velDivergence:V+VELOCITY+/* glsl */`
vec4 run(int z){
 ivec3 c=ivec3(ivec2(gl_FragCoord.xy),z);
 return vec4(uFace(c)-uFace(c-X)+vFace(c)-vFace(c-Y)+(wFace(c)-wFace(c-Z))/uDepthCell,0,0,1);
}
LAYERS(run)
`,
 // Jacobi relaxation of the anisotropic Poisson equation, closed walls.
 velPressure:V+/* glsl */`
uniform sampler2DArray uPressure,uDivergence;
uniform float uWarm;
vec4 run(int z){
 ivec3 c=ivec3(ivec2(gl_FragCoord.xy),z),n=textureSize(uPressure,0);
 float s=0.,weight=0.,zw=1./(uDepthCell*uDepthCell);
 if(c.x>0){s+=texelFetch(uPressure,c-X,0).r;weight+=1.;}
 if(c.x<n.x-1){s+=texelFetch(uPressure,c+X,0).r;weight+=1.;}
 if(c.y>0){s+=texelFetch(uPressure,c-Y,0).r;weight+=1.;}
 if(c.y<n.y-1){s+=texelFetch(uPressure,c+Y,0).r;weight+=1.;}
 if(c.z>0){s+=zw*texelFetch(uPressure,c-Z,0).r;weight+=zw;}
 if(c.z<n.z-1){s+=zw*texelFetch(uPressure,c+Z,0).r;weight+=zw;}
 float p=(uWarm*s-texelFetch(uDivergence,c,0).r)/max(weight,1e-6);
 return vec4(bad(p)?0.:p,0,0,1);
}
LAYERS(run)
`,
 velProject:V+VELOCITY+/* glsl */`
uniform sampler2DArray uPressure;
vec4 run(int z){
 ivec3 c=ivec3(ivec2(gl_FragCoord.xy),z),n=textureSize(uVel,0);
 float p=texelFetch(uPressure,c,0).r;
 vec3 v=vec3(uFace(c),vFace(c),wFace(c));
 v-=vec3(fetch3(uPressure,c+X).r-p,fetch3(uPressure,c+Y).r-p,(fetch3(uPressure,c+Z).r-p)/uDepthCell);
 if(c.x>=n.x-1)v.x=0.;if(c.y>=n.y-1)v.y=0.;if(c.z>=n.z-1)v.z=0.;
 return vec4(v,0);
}
LAYERS(run)
`,
});

// ---- pigment: concentration per layer, at the optical resolution ---------
const LAYER=V+VELOCITY+/* glsl */`
uniform sampler2DArray uLayers,uForwardLayers,uDriftH,uDriftV;
uniform sampler2D uDrift,uContinuity;
uniform float uDissipation,uClear,uBodyCap;
vec2 ld(sampler2DArray t,vec2 uv,int z){return max(vec2(0),texture(t,vec3(clamp(uv,vec2(0),vec2(1)),float(clamp(z,0,uLayerCount-1)))).rg);}
// In-layer velocity (uv per second) of pigment c, including its seeds' pull and
// the collection drift into its piece.
vec2 lv(vec2 uv,int z,int pigment){
 vec2 n=vec2(textureSize(uVel,0).xy);vec3 p=vec3(uv*n,float(z)+.5);
 vec2 v=vec2(faceSample(uVel,p,0),faceSample(uVel,p,1))/n;
 vec4 d=texture(uDriftH,vec3(uv,float(z)))+texture(uDrift,uv);return v+(pigment==0?d.xy:d.zw);
}
vec2 lo(vec2 uv,int z,int c){vec2 v=lv(uv,z,c);return uv-uDt*lv(uv-.5*uDt*v,z,c);}
float lc(sampler2DArray t,vec2 uv,int z,int c){return ld(t,uv,z)[c];}
float mc(vec2 uv,int z,int c){
 vec2 from=lo(uv,z,c),back=uv+uDt*lv(uv,z,c);
 float f=lc(uForwardLayers,uv,z,c);
 float r=f+.5*(lc(uLayers,uv,z,c)-lc(uForwardLayers,back,z,c));
 ivec2 cells=textureSize(uLayers,0).xy,i0=ivec2(floor(from*vec2(cells)-.5));
 vec4 v=vec4(texelFetch(uLayers,ivec3(clamp(i0,ivec2(0),cells-1),z),0)[c],
 texelFetch(uLayers,ivec3(clamp(i0+ivec2(1,0),ivec2(0),cells-1),z),0)[c],
 texelFetch(uLayers,ivec3(clamp(i0+ivec2(0,1),ivec2(0),cells-1),z),0)[c],
 texelFetch(uLayers,ivec3(clamp(i0+ivec2(1,1),ivec2(0),cells-1),z),0)[c]);
 return clamp(r,min(min(v.x,v.y),min(v.z,v.w)),max(max(v.x,v.y),max(v.z,v.w)));
}
// Horizontal divergence of the water within this slab (1/s). With the slab's
// vertical fluxes below it completes the conservative form of transport.
float divh(vec2 uv,int z){
 vec2 n=vec2(textureSize(uVel,0).xy);vec3 p=vec3(uv*n,float(z)+.5);
 return faceSample(uVel,p+vec3(.5,0,0),0)-faceSample(uVel,p-vec3(.5,0,0),0)+faceSample(uVel,p+vec3(0,.5,0),1)-faceSample(uVel,p-vec3(0,.5,0),1);
}
// Upwind flux through the face above slab z (towards z+1), from one state,
// so the two slabs sharing a face see the same equal and opposite exchange:
// the water's, plus each colour's seed pull across the slabs (never into a
// slab already near the cap).
vec2 faceFlux(vec2 uv,int z){
 if(z<0||z>=uLayerCount-1)return vec2(0);
 vec2 n=vec2(textureSize(uVel,0).xy);
 float w=faceSample(uVel,vec3(uv*n,float(z)+1.),2)/uDepthCell;
 vec2 lo=ld(uLayers,uv,z),hi=ld(uLayers,uv,z+1);
 vec2 vd=.5*(texture(uDriftV,vec3(uv,float(z))).rg+texture(uDriftV,vec3(uv,float(z+1))).rg);
 vec2 gate=uBodyCap>0.?1.-smoothstep(vec2(.55*uBodyCap),vec2(uBodyCap),mix(lo,hi,step(0.,vd))):vec2(1);
 vec2 k=clamp((w+vd*gate)*uDt,vec2(-.45),vec2(.45));
 return vec2(k.x>0.?k.x*lo.x:k.x*hi.x,k.y>0.?k.y*lo.y:k.y*hi.y);
}
`;
// Packets: a drop's finite pigment, released once at its impact: a compact,
// gently lobed ball (low orders only, carried in the mass, never in the light)
// and the narrow column it left from the surface. The water makes the rest:
// its own fall and buoyancy roll it into a mushroom and build the stem.
const PACKET=/* glsl */`
uniform vec4 uPacket[${MAX_PACKETS}],uPacketShape[${MAX_PACKETS}];
uniform float uPacketLevel[${MAX_PACKETS}],uPacketAge[${MAX_PACKETS}];
uniform int uPacketCount;
uniform float uAspect,uSlab,uFreshStage;
float packetShape(vec3 d,float R,float top,float y,float y0,float s0){
 float r=length(d);vec3 n=d/max(r,1e-5);
 float lobes=.10*sin(3.1*n.x+2.3*n.y+s0)+.08*sin(4.7*n.z-3.3*n.y+2.*s0)+.06*sin(2.2*n.x+5.1*n.z+3.*s0);
 float Rr=R*(1.+lobes),ball=exp(-2.*r*r/(Rr*Rr));
 float along=clamp((y-y0)/max(1e-4,top-y0),0.,1.);
 float inside=smoothstep(y0,y0+.4*R,y)*(1.-smoothstep(top-.01,top,y));
 float sw=R*(.40+.12*(1.-along));
 return ball+inside*exp(-dot(d.xz,d.xz)/(sw*sw))*.15*(1.-.5*along);
}
// Returns pigment added at (uv, slab); weighted material offset, level and age (offset.z) in the out values.
vec2 packetInk(vec2 uv,float layer,out vec3 offset,out float level){
 vec2 sum=vec2(0);offset=vec3(0);level=0.;float weight=0.,th=uSlab/float(uLayerCount);
 for(int j=0;j<${MAX_PACKETS};j++){
  if(j>=uPacketCount)break;
  vec4 P=uPacket[j],S=uPacketShape[j];
  float R=P.z;vec2 d=(uv-P.xy)*vec2(uAspect,1.);float dz=(layer-P.w)*th;
  if(abs(dz)>1.6*R+th||d.x*d.x>4.*R*R+.002||d.y< -1.8*R||uv.y>S.z+.01)continue;
  float shape=0.;
  for(int k=-1;k<=1;k++)shape+=packetShape(vec3(d.x,d.y,dz+float(k)*th/3.),R,S.z,uv.y,P.y,6.2831853*S.w)/3.;
  vec2 ink=shape*S.xy;sum+=ink;
  float m=ink.x+ink.y;weight+=m;
  offset+=m*vec3(fract(S.w*17.13)*9.,fract(S.w*29.71)*9.,uPacketAge[j]);level+=m*uPacketLevel[j];
 }
 offset/=max(weight,1e-8);level/=max(weight,1e-8);
 return sum;
}
`;

// Attributes live on the velocity grid: A = material coordinates (x, y), age in
// seconds since release and stage; B = neutral level (tank depth), wet age. Both ride the same 3D trajectories.
const ATTRIBUTE=V+VELOCITY+DEPTH+STAGE+/* glsl */`
uniform sampler2DArray uAttr,uAttr2,uDensity,uLayers,uDriftH,uDriftV,uForce;
uniform sampler2D uDrift;
uniform float uBodyMatte,uBodyLevel;
// A parcel's departure point: the water's trajectory plus the seeds' pull and
// the collection drift its pigment rides, in and across the slabs (each
// colour's, weighted by the parcel's own ink).
vec3 attrBack(vec3 p,int z){
 vec3 q=traceBack(p),at=vec3(p.xy/uCells,float(z));vec4 dr=texture(uDriftH,at)+texture(uDrift,p.xy/uCells);vec2 dz=texture(uDriftV,at).rg;
 vec2 d=texelFetch(uDensity,ivec3(ivec2(p.xy),z),0).rg;float m=max(d.x+d.y,1e-6);
 q.xy-=uDt*(d.x*dr.xy+d.y*dr.zw)/m*uCells;q.z-=uDt*(d.x*dz.x+d.y*dz.y)/m;return q;
}
// Mass-weighted trilinear sample: a parcel's attributes travel with its pigment
// and are never diluted by the empty water it moves into.
vec4 attrWeighted(sampler2DArray t,vec3 p,out float mass,float sharp){
 ivec3 n=textureSize(t,0);vec3 q=p-.5;ivec3 i0=ivec3(floor(q));vec3 f=q-vec3(i0);
 vec4 sum=vec4(0),plain=vec4(0);float wsum=0.;mass=0.;
 for(int k=0;k<8;k++){
  ivec3 o=ivec3(k&1,(k>>1)&1,(k>>2)&1),c=clamp(i0+o,ivec3(0),n-1);
  float w=(o.x==1?f.x:1.-f.x)*(o.y==1?f.y:1.-f.y)*(o.z==1?f.z:1.-f.z);
  vec2 d=texelFetch(uDensity,c,0).rg;float m=w*(d.x+d.y),q=w*pow(d.x+d.y,sharp);
  vec4 a=texelFetch(t,c,0);sum+=q*a;wsum+=q;mass+=m;plain+=w*a;
 }
 return wsum>1e-7?sum/wsum:plain;
}
`;
Object.assign(INK_SIM_SHADERS,{
 layerAdvect:LAYER+/* glsl */`
vec4 run(int z){vec2 uv=gl_FragCoord.xy/uCells;return vec4(lc(uLayers,lo(uv,z,0),z,0),lc(uLayers,lo(uv,z,1),z,1),0,1);}
LAYERS(run)
`,
 layerCorrect:LAYER+/* glsl */`
vec4 run(int z){
 vec2 uv=gl_FragCoord.xy/uCells,a=vec2(mc(uv,z,0),mc(uv,z,1));
 a*=exp(clamp(-uDt*(divh(uv,z)+texture(uDriftV,vec3(uv,float(z))).ba+texture(uContinuity,uv).rg),vec2(-.2),vec2(.2)));
 a+=faceFlux(uv,z-1)-faceFlux(uv,z);
 // A deliberately weak exchange between neighbouring slabs (molecular).
 vec2 center=ld(uLayers,uv,z),before=z>0?ld(uLayers,uv,z-1):center,after=z+1<uLayerCount?ld(uLayers,uv,z+1):center;
 a+=min(.03,uDt*.02)*(before+after-2.*center);
 a=max(vec2(0),a)*exp(-uDt*(uDissipation+uClear));
 return vec4(clamp(a,vec2(0),vec2(8)),0,1);
}
LAYERS(run)
`,
 layerSplat:LAYER+PACKET+/* glsl */`
vec4 run(int z){vec2 uv=gl_FragCoord.xy/uCells;vec3 o;float l;return vec4(clamp(ld(uLayers,uv,z)+packetInk(uv,float(z),o,l),vec2(0),vec2(8)),0,1);}
LAYERS(run)
`,
 attributeAdvect:ATTRIBUTE+/* glsl */`
vec4 run(int z){
 vec3 p=vec3(gl_FragCoord.xy,float(z)+.5);float total;
 vec4 a=attrWeighted(uAttr,attrBack(p,z),total,1.);
 if(total<1e-5)a.xyz=vec3(gl_FragCoord.xy/uCells,60.);
 // Dense cores advance sooner than dilute fringes; the stage relaxes locally.
 float matte=uBodyMatte*texelFetch(uForce,ivec3(ivec2(gl_FragCoord.xy),z),0).w;
 a.a=mix(a.a,stageTarget(uProgress,total,a.z,matte),1.-exp(-uDt/1.));
 return vec4(a.xy,min(a.z+uDt,60.),clamp(a.a,0.,2.));
}
LAYERS(run)
`,
 attribute2Advect:ATTRIBUTE+/* glsl */`
vec4 run(int z){
 vec3 p=vec3(gl_FragCoord.xy,float(z)+.5);float total;
 // A parcel's level is weighted by the square of its ink: a dense head keeps
 // its own family's level instead of averaging it away with the haze it meets.
 vec4 b=attrWeighted(uAttr2,attrBack(p,z),total,2.);
 // A gathering seed's ink is at home where it is: its level follows it, so
 // the bath's stratification does not pull it back out of the knot.
 if(total<1e-5)b=vec4(.5,0,0,0);
 else b.x=mix(b.x,tankDepth(gl_FragCoord.y/uCells.y,(float(z)+.5)/float(uLayerCount)),1.-exp(-uDt*uBodyLevel*texelFetch(uForce,ivec3(ivec2(gl_FragCoord.xy),z),0).w));
 return vec4(b.x,min(b.y+uDt,60.),0,0);
}
LAYERS(run)
`,
 // New material is mass-weighted into the attributes it arrives among.
 attributeSplat:ATTRIBUTE+PACKET+/* glsl */`
vec4 run(int z){
 ivec3 c=ivec3(ivec2(gl_FragCoord.xy),z);vec2 uv=gl_FragCoord.xy/uCells;vec3 off;float level;
 vec2 add=packetInk(uv,float(z),off,level),old=max(vec2(0),texture(uLayers,vec3(uv,float(z))).rg);
 float m=add.x+add.y,mo=old.x+old.y;vec4 a=texelFetch(uAttr,c,0);
 vec4 fresh=vec4(uv+off.xy,off.z,uFreshStage);
 return m>1e-6?(a*mo+fresh*m)/(mo+m):a;
}
LAYERS(run)
`,
 attribute2Splat:ATTRIBUTE+PACKET+/* glsl */`
vec4 run(int z){
 ivec3 c=ivec3(ivec2(gl_FragCoord.xy),z);vec2 uv=gl_FragCoord.xy/uCells;vec3 off;float level;
 vec2 add=packetInk(uv,float(z),off,level),old=max(vec2(0),texture(uLayers,vec3(uv,float(z))).rg);
 float m=add.x+add.y,mo=old.x+old.y;vec4 b=texelFetch(uAttr2,c,0);
 float km=m*m,ko=mo*mo;
 return m>1e-6?(b*ko+vec4(level,0,0,0)*km)/(ko+km):b;
}
LAYERS(run)
`,
 attributeSeed:ATTRIBUTE+`vec4 run(int z){return vec4(gl_FragCoord.xy/uCells,60.,stageTarget(uProgress,1.,60.,0.));}\nLAYERS(run)\n`,
 attribute2Seed:ATTRIBUTE+`vec4 run(int z){return vec4(.5,0,0,0);}\nLAYERS(run)\n`,
 layerCopy:LAYER+/* glsl */`
uniform sampler2DArray uSeedLayers;
vec4 run(int z){return vec4(ld(uSeedLayers,gl_FragCoord.xy/uCells,z),0,1);}
LAYERS(run)
`,
 layerMass:H+/* glsl */`
uniform sampler2DArray uLayers;
uniform sampler2D uAccepted;
uniform int uLayerCount;
uniform bool uTransaction,uRemovalFraction;
out vec4 o;
void main(){
 ivec2 cells=textureSize(uLayers,0).xy,base=ivec2(gl_FragCoord.xy)*16;vec4 sum=vec4(0);
 for(int y=0;y<16;y++)for(int x=0;x<16;x++){
  ivec2 p=base+ivec2(x,y);if(any(greaterThanEqual(p,cells)))continue;
  vec2 uv=(vec2(p)+.5)/vec2(cells),dye=vec2(0),removed=vec2(0);
  for(int z=0;z<8;z++){if(z>=uLayerCount)break;dye+=max(vec2(0),texelFetch(uLayers,ivec3(p,z),0).rg);}
  if(uTransaction){vec2 a=max(vec2(0),texture(uAccepted,uv).rg);removed=uRemovalFraction?dye*clamp(a,vec2(0),vec2(1)):min(a,dye);}
  sum+=vec4(dye,removed);
 }
 o=clean(sum);
}
`,
 layerMassSum:H+/* glsl */`
uniform sampler2D uSource;out vec4 o;
void main(){ivec2 cells=textureSize(uSource,0);vec4 sum=vec4(0);for(int y=0;y<32;y++)for(int x=0;x<32;x++){if(x>=cells.x||y>=cells.y)continue;sum+=texelFetch(uSource,ivec2(x,y),0);}o=clean(sum);}
`,
 // The global pigment ledger: initialized, decayed only by explicit solvent
 // loss, reduced by accepted transactions, increased by released packets.
 layerMassLedger:H+/* glsl */`
uniform sampler2D uPrevious,uMeasured,uBefore;uniform int uMode;uniform float uDt,uDissipation,uClear;out vec4 o;
void main(){
 vec4 measured=texelFetch(uMeasured,ivec2(0),0);vec2 previous=texelFetch(uPrevious,ivec2(0),0).rg;
 vec2 expected=uMode==1?measured.rg:uMode==2?max(vec2(0),previous-measured.ba):uMode==3?previous+max(vec2(0),measured.rg-texelFetch(uBefore,ivec2(0),0).rg):previous*exp(-uDt*(uDissipation+uClear));
 o=clean(vec4(expected,0,1));
}
`,
 layerBalance:LAYER+/* glsl */`
uniform sampler2D uMeasured,uExpected;
vec4 run(int z){vec2 uv=gl_FragCoord.xy/uCells,mass=texelFetch(uMeasured,ivec2(0),0).rg,want=texelFetch(uExpected,ivec2(0),0).rg;vec2 ratio=clamp(want/max(mass,vec2(1e-8)),vec2(.96),vec2(1.04));return vec4(ld(uLayers,uv,z)*ratio,0,1);}
LAYERS(run)
`,
 layerRemove:LAYER+/* glsl */`
uniform sampler2D uColumn,uAccepted;
uniform bool uRemovalFraction;
vec4 run(int z){vec2 uv=gl_FragCoord.xy/uCells,column=max(vec2(0),texture(uColumn,uv).rg),accepted=max(vec2(0),texture(uAccepted,uv).rg);vec2 fraction=uRemovalFraction?clamp(accepted,vec2(0),vec2(1)):clamp(accepted/max(column,vec2(1e-8)),vec2(0),vec2(1));return vec4(ld(uLayers,uv,z)*(1.-fraction),0,1);}
LAYERS(run)
`,
 layerColumn:H+/* glsl */`
uniform sampler2DArray uLayers;
uniform int uLayerCount;
out vec4 o;
void main(){vec2 uv=gl_FragCoord.xy/uCells,sum=vec2(0);for(int z=0;z<8;z++){if(z>=uLayerCount)break;sum+=max(vec2(0),texture(uLayers,vec3(uv,float(z))).rg);}o=clean(vec4(sum,0,1));}
`,
});
// Sampler uniforms that bind a TEXTURE_2D_ARRAY.
export const INK_SIM_ARRAYS=new Set(['uLayers','uForwardLayers','uSeedLayers','uVel','uVelF','uCenter','uCurl','uForce','uDensity','uAttr','uAttr2','uPressure','uDivergence','uDriftH','uDriftV']);
export const INK_SIM_PROGRAMS=Object.entries(INK_SIM_SHADERS).map(([key,fs])=>({name:'inkSim'+key[0].toUpperCase()+key.slice(1),fs}));
