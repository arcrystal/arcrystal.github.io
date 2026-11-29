// The ink itself is transported. These passes never relax it toward a picture.
export const MAX_SOURCES=48, MAX_SINKS=32, MAX_VORTICES=4;
const H=/* glsl */`#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform vec2 uCells;
bool bad(float x){return (floatBitsToUint(x)&0x7f800000u)==0x7f800000u;}
vec4 clean(vec4 a){return vec4(bad(a.x)?0.:a.x,bad(a.y)?0.:a.y,bad(a.z)?0.:a.z,bad(a.w)?0.:a.w);}
vec4 at(sampler2D t,ivec2 i){return texelFetch(t,clamp(i,ivec2(0),ivec2(textureSize(t,0))-1),0);}
`;
const O=H+'out vec4 o;\n';
const TRANSPORT=/* glsl */`
uniform sampler2D uVelocity,uSource,uForward,uDrift;
uniform float uDt,uDye;
vec2 velocity(vec2 uv,int channel){
 vec2 cells=vec2(textureSize(uVelocity,0));
 // Stored components live on the right and top faces. Reconstruct each at
 // this material point instead of treating both as cell-centred samples.
 vec2 v=vec2(texture(uVelocity,uv-vec2(.5,0)/cells).r,texture(uVelocity,uv-vec2(0,.5)/cells).g)/cells;
 if(uDye>.5){vec4 d=texture(uDrift,uv);v+=channel==0?d.xy:d.zw;}
 return v;
}
vec2 origin(vec2 uv,int channel){return uv-uDt*velocity(uv,channel);}
float sampleChannel(sampler2D t,vec2 uv,int c){vec2 a=texture(t,uv).rg;return c==0?a.r:a.g;}
float corrected(vec2 uv,int channel){
 vec2 from=origin(uv,channel),back=uv+uDt*velocity(uv,channel);
 float f=sampleChannel(uForward,uv,channel);
 float r=f+.5*(sampleChannel(uSource,uv,channel)-sampleChannel(uForward,back,channel));
 vec2 p=from*vec2(textureSize(uSource,0))-.5;ivec2 i=ivec2(floor(p));
 float a=at(uSource,i)[channel],b=at(uSource,i+ivec2(1,0))[channel];
 float c=at(uSource,i+ivec2(0,1))[channel],d=at(uSource,i+ivec2(1,1))[channel];
 return clamp(r,min(min(a,b),min(c,d)),max(max(a,b),max(c,d)));
}
`;

export const INK_SIM_SHADERS={
 // A full sculpture is rendered by the same ray/SDF as the eventual solid.
 // Keep points along its contour. Inside that contour the distance gradient
 // reverses, driving pigment into its medial structure rather than parking
 // every incoming filament at the outline.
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
 copy:O+/* glsl */`
uniform sampler2D uSource;
void main(){o=clean(vec4(max(vec2(0),texture(uSource,gl_FragCoord.xy/uCells).rg),0,1));}
`,
 curl:O+/* glsl */`
uniform sampler2D uVelocity;
void main(){
 ivec2 i=ivec2(gl_FragCoord.xy);
 vec2 dx=.5*(at(uVelocity,i+ivec2(1,0)).xy-at(uVelocity,i-ivec2(1,0)).xy);
 vec2 dy=.5*(at(uVelocity,i+ivec2(0,1)).xy-at(uVelocity,i-ivec2(0,1)).xy);
 float w=dx.y-dy.x;o=clean(vec4(w,abs(w),0,0));
}
`,
 forces:H+/* glsl */`
layout(location=0)out vec4 o;
layout(location=1)out vec4 rates;
layout(location=2)out vec4 drift;
uniform sampler2D uVelocity,uCurl,uThermo,uDyeTexture,uNearest,uGuide;
uniform vec4 uSources[${MAX_SOURCES}],uSourceMotion[${MAX_SOURCES}];
uniform vec4 uSinks[${MAX_SINKS}],uSinkMotion[${MAX_SINKS}],uModes[6];
uniform int uSourceCount,uSinkCount;
uniform vec4 uVortices[${MAX_VORTICES}];
uniform int uVortexCount;
uniform bool uHasGuide;
uniform float uDt,uStir,uConfinement,uMaterialPhase,uGatherUrgency;
float anatomyDistance(vec2 uv,int channel){
 vec4 field=texture(uNearest,uv);
 vec2 point=channel==0?field.xy:field.zw;
 if(point.x<0.)return 0.;
 float d=length((point-uv)*vec2(uCells.x/uCells.y,1.));
 return texture(uGuide,uv)[channel]>.05?d:-d;
}
void main(){
 vec2 uv=gl_FragCoord.xy/uCells,metric=vec2(uCells.x/uCells.y,1),x=uv*metric;
 ivec2 i=ivec2(gl_FragCoord.xy);
 vec2 v=at(uVelocity,i).xy;
 vec2 g=.5*vec2(at(uCurl,i+ivec2(1,0)).y-at(uCurl,i-ivec2(1,0)).y,at(uCurl,i+ivec2(0,1)).y-at(uCurl,i-ivec2(0,1)).y);
 vec2 n=g/(length(g)+1e-5);
 vec2 force=uConfinement*at(uCurl,i).x*vec2(n.y,-n.x);
 vec2 lap=at(uVelocity,i+ivec2(1,0)).xy+at(uVelocity,i-ivec2(1,0)).xy+at(uVelocity,i+ivec2(0,1)).xy+at(uVelocity,i-ivec2(0,1)).xy-4.*v;
 // Condensed cores resist fine-scale strain while broad circulation survives.
 force+=mix(.04,1.4,clamp(uMaterialPhase,0.,1.))*lap;
 float energy=texelFetch(uThermo,ivec2(0),0).r;
 float target=.027*(1.+.65*uStir),gain=clamp(target/max(energy,.003),.2,2.5);
 for(int j=0;j<6;j++){
   vec4 m=uModes[j];vec2 k=m.xy;
   force+=uCells.y*gain*m.w*sin(dot(k,x)+m.z)*vec2(k.y,-k.x)/max(.01,length(k));
 }
 for(int j=0;j<${MAX_VORTICES};j++){
  if(j>=uVortexCount)break;
  vec4 ring=uVortices[j];vec2 d=(uv-ring.xy)*metric;
  float r2=dot(d,d),core=max(.008,ring.z),gamma=clamp(ring.w,-.35,.35);
  force+=uCells.y*gain*gamma*(1.-exp(-r2/(core*core)))/(6.2831853*max(1e-6,r2))*vec2(-d.y,d.x);
 }
 rates=vec4(0);drift=vec4(0);
 for(int j=0;j<${MAX_SOURCES};j++){
  if(j>=uSourceCount)break;
  vec4 s=uSources[j],m=uSourceMotion[j];vec2 d=(uv-s.xy)*metric;
  float radius=max(.003,s.z),e=s.w*exp(-dot(d,d)/(radius*radius));
  force+=e*18.*(m.xy*uCells.y-v);
  rates.rg+=e*max(vec2(0),m.zw);
 }
 for(int j=0;j<${MAX_SINKS};j++){
  if(j>=uSinkCount)break;
  vec4 s=uSinks[j],m=uSinkMotion[j];vec2 d=(uv-s.xy)*metric;
  float r2=dot(d,d),radius=max(.004,s.z),e=exp(-r2/(radius*radius));
  vec2 tangent=vec2(-d.y,d.x)/sqrt(r2+.00002);
  force+=uCells.y*3.*e*m.x*tangent;
  // Convergence stands for flow out of this 2D slice into a solid, so it is
  // kept separate from the projected, incompressible water velocity.
  vec2 pull=-d*s.w*e/metric;
  drift.xy+=pull*m.y;drift.zw+=pull*m.z;
  rates.zw+=s.w*exp(-r2/(.09*radius*radius))*m.yz;
 }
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
    // Normalizing a nearest-edge vector here would collide two finite-speed
    // streams at a singular seam through the middle of every narrow neck.
    vec2 e=1./uCells;
    vec2 grad=.5*uCells/metric*vec2(anatomyDistance(uv+vec2(e.x,0),channel)-anatomyDistance(uv-vec2(e.x,0),channel),
                                    anatomyDistance(uv+vec2(0,e.y),channel)-anatomyDistance(uv-vec2(0,e.y),channel));
    normal=grad*min(1.,1./max(length(grad),1e-5));
   }
   float reach=exp(-distance*distance/mix(.11,1.8,uGatherUrgency));
   float speed=mix(min(.45,.14+1.7*distance),.095,smoothstep(.02,.22,inside));
   // The last turn straightens into the material. A finite tangential floor
   // would strand dye in an orbit just outside a thin collar or narrow neck.
   float turn=(channel==0?-1.:1.)*.055*smoothstep(.012,.12,distance)*(1.-smoothstep(.0,.18,inside));
   vec2 flow=activation*reach*(speed*mix(1.,2.,uGatherUrgency)*normal+turn*vec2(-normal.y,normal.x))/metric;
   // Once anatomy is present its contours lead the convergence; the wide
   // family vortex remains a gentle carrier outside the exact silhouette.
   if(channel==0)drift.xy=mix(drift.xy,flow,activation*.94);
   else drift.zw=mix(drift.zw,flow,activation*.94);
  }
  rates.zw+=8.*local.rg*local.b*local.a;
 }
 vec2 pigment=texture(uDyeTexture,uv).rg;
 force.y+=uCells.y*(-.006*pigment.r+.002*pigment.g);
 float damping=.12+.8*max(0.,energy/target-1.);
 v=v*exp(-damping*uDt)+uDt*force;
 float speed=length(v),limit=uCells.y*1.05;
 v*=min(1.,limit/max(speed,.00001));
 o=clean(vec4(v,0,1));rates=clean(rates);drift=clean(clamp(drift,vec4(-.7),vec4(.7)));
}
`,
 advect:O+TRANSPORT+/* glsl */`
void main(){vec2 uv=gl_FragCoord.xy/uCells;o=clean(vec4(sampleChannel(uSource,origin(uv,0),0),sampleChannel(uSource,origin(uv,1),1),0,1));}
`,
 correct:O+TRANSPORT+/* glsl */`
uniform sampler2D uRates,uFigures,uContinuity,uDeposited,uGuide;
uniform bool uHasGuide,uRecordDeposit;
uniform float uClear,uAbsorb,uDissipation;
void main(){
 vec2 uv=gl_FragCoord.xy/uCells;
 vec2 a=vec2(corrected(uv,0),corrected(uv,1));
 if(uDye>.5){
  vec4 r=texture(uRates,uv);
  float coverage=texture(uFigures,uv).a;
  vec2 removal=r.zw*(uHasGuide?coverage*coverage:mix(.10,1.,coverage))*uAbsorb;
  // A finite pressure solve has a small residual divergence. Advect optical
  // density with its continuity correction rather than creating pigment as
  // that residual expands a region. This also handles intentional sink flow.
  a*=exp(clamp(-uDt*texture(uContinuity,uv).rg,vec2(-.2),vec2(.2)));
  vec2 available=(a+uDt*r.rg)*exp(-uDt*(uDissipation+uClear));
  a=available*exp(-uDt*removal);
  if(uRecordDeposit){
   // Pigment leaving the water remains on the actual receiving structure.
   // The surface can stay wet and visible after the incident stream clears.
   vec4 guide=texture(uGuide,uv);
   vec2 accumulated=max(vec2(0),texture(uDeposited,uv).rg)+max(vec2(0),available-a);
   accumulated*=smoothstep(.005,.06,guide.rg*guide.a);
   o=clean(vec4(clamp(accumulated,vec2(0),vec2(8)),0,1));return;
  }
  a=clamp(a,vec2(0),vec2(8));
 }
 o=clean(vec4(a,0,1));
}
`,
 divergence:O+/* glsl */`
uniform sampler2D uVelocity;
void main(){
 ivec2 i=ivec2(gl_FragCoord.xy);vec2 v=at(uVelocity,i).xy;
 if(i.x==int(uCells.x)-1)v.x=0.;if(i.y==int(uCells.y)-1)v.y=0.;
 float l=i.x==0?0.:at(uVelocity,i-ivec2(1,0)).x;
 float b=i.y==0?0.:at(uVelocity,i-ivec2(0,1)).y;
 o=vec4(v.x-l+v.y-b,0,0,1);
}
`,
 pressure:O+/* glsl */`
uniform sampler2D uPressure,uDivergence;
uniform float uWarm;
void main(){
 ivec2 i=ivec2(gl_FragCoord.xy);
 float s=at(uPressure,i-ivec2(1,0)).r+at(uPressure,i+ivec2(1,0)).r+at(uPressure,i-ivec2(0,1)).r+at(uPressure,i+ivec2(0,1)).r;
 float p=.25*(uWarm*s-at(uDivergence,i).r);o=vec4(bad(p)?0.:p,0,0,1);
}
`,
 project:O+/* glsl */`
uniform sampler2D uVelocity,uPressure;
void main(){
 ivec2 i=ivec2(gl_FragCoord.xy);float p=at(uPressure,i).r;
 vec2 v=at(uVelocity,i).xy-vec2(at(uPressure,i+ivec2(1,0)).r-p,at(uPressure,i+ivec2(0,1)).r-p);
 if(i.x==int(uCells.x)-1)v.x=0.;if(i.y==int(uCells.y)-1)v.y=0.;
 o=clean(vec4(v,0,1));
}
`,
 continuity:O+/* glsl */`
uniform sampler2D uVelocity,uDrift;
void main(){
 ivec2 i=ivec2(gl_FragCoord.xy);vec2 v=at(uVelocity,i).xy;
 float l=i.x==0?0.:at(uVelocity,i-ivec2(1,0)).x;
 float b=i.y==0?0.:at(uVelocity,i-ivec2(0,1)).y;
 float d=v.x-l+v.y-b;
 vec4 dx=.5*uCells.x*(at(uDrift,i+ivec2(1,0))-at(uDrift,i-ivec2(1,0)));
 vec4 dy=.5*uCells.y*(at(uDrift,i+ivec2(0,1))-at(uDrift,i-ivec2(0,1)));
 o=clean(vec4(d+dx.x+dy.y,d+dx.z+dy.w,0,1));
}
`,
 energy:O+/* glsl */`
uniform sampler2D uVelocity;
uniform int uFinal;
void main(){
 ivec2 cells=textureSize(uVelocity,0),base=ivec2(gl_FragCoord.xy)*16;
 float sum=0.,count=0.;
 for(int y=0;y<16;y++)for(int x=0;x<16;x++){
  ivec2 i=base+ivec2(x,y);if(any(greaterThanEqual(i,cells)))continue;
  vec2 a=texelFetch(uVelocity,i,0).xy;
  if(uFinal==0){vec2 v=a/float(cells.y);sum+=dot(v,v);count+=1.;}
  else{sum+=a.x;count+=a.y;}
 }
 o=uFinal==0?vec4(sum,count,0,1):vec4(sum/max(1.,count),0,0,1);
}
`,
};

// A shallow material volume: each layer carries pigment, not an image to fade.
// Array layers share one pressure-projected water field, with a small analytic
// depth shear. Attribute XYZ is transported with it, so detail cannot swim
// through a stationary texture as the suspension condenses.
const LAYER=H+/* glsl */`
precision highp sampler2DArray;
uniform sampler2DArray uLayers,uForwardLayers,uAttributes,uSeedLayers,uSourceLayers;
uniform sampler2D uVelocity,uDrift,uRates,uContinuity,uColumn,uAccepted,uSource;
uniform int uLayerBase,uLayerCount;
uniform bool uHasSeedLayers,uHasSourceLayers,uRemovalFraction;
uniform float uDt,uProgress,uElapsed,uDissipation,uClear,uDepthShear,uSourceScale;
layout(location=0)out vec4 layer0;
layout(location=1)out vec4 layer1;
layout(location=2)out vec4 layer2;
layout(location=3)out vec4 layer3;
vec2 ld(sampler2DArray t,vec2 uv,int z){return max(vec2(0),texture(t,vec3(clamp(uv,vec2(0),vec2(1)),float(clamp(z,0,uLayerCount-1)))).rg);}
vec2 lv(vec2 uv,int z,int pigment){
 vec2 cells=vec2(textureSize(uVelocity,0));
 vec2 v=vec2(texture(uVelocity,uv-vec2(.5,0)/cells).r,texture(uVelocity,uv-vec2(0,.5)/cells).g)/cells;
 vec4 d=texture(uDrift,uv);v+=pigment==0?d.xy:d.zw;
 float depth=(float(z)+.5)/float(uLayerCount)-.5;
 vec2 metric=vec2(cells.x/cells.y,1.);
 float wave=dot(uv*metric,vec2(4.2,3.1))+.22*uElapsed;
 v+=uDepthShear*.018*depth*cos(wave)*vec2(3.1,-4.2)/metric;
 return v;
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
void outputLayers(vec4 a,vec4 b,vec4 c,vec4 d){layer0=clean(a);layer1=clean(b);layer2=clean(c);layer3=clean(d);}
`;

const CONDENSE=/* glsl */`
float densityScore(vec2 d){float r=d.x+d.y;return log(.018+r)-r/.82;}
// Pairwise positive donor flux. Every edge uses the same two endpoint values
// and at most one donor; six bounded withdrawals cannot empty a cell.
float outgoing(vec2 here,vec2 there,float phase){return min(.04,.75*uDt)*phase*tanh(1.8*(densityScore(there)-densityScore(here)));}
vec4 attrAt(vec2 uv,int z){return texture(uAttributes,vec3(clamp(uv,vec2(0),vec2(1)),float(clamp(z,0,uLayerCount-1))));}
vec4 gather(vec2 uv,int z,bool attributes){
 vec2 c=ld(uLayers,uv,z);vec4 value=attrAt(uv,z);
 float mass=c.x+c.y;vec2 density=c;vec4 weighted=value*mass;float occupied=mass;
 vec2 texel=2./vec2(textureSize(uLayers,0).xy);
 for(int n=0;n<6;n++){
  vec2 p=uv;int layer=z;
  if(n==0)p.x-=texel.x;else if(n==1)p.x+=texel.x;
  else if(n==2)p.y-=texel.y;else if(n==3)p.y+=texel.y;
  else if(n==4)layer--;else layer++;
  if(layer<0||layer>=uLayerCount||any(lessThan(p,vec2(0)))||any(greaterThan(p,vec2(1))))continue;
  vec2 other=ld(uLayers,p,layer);vec4 ov=attrAt(p,layer);
  float phase=.5*(value.a+ov.a),f=outgoing(c,other,phase);
  vec2 transfer=f>0.?f*c:f*other;
  float amount=transfer.x+transfer.y;
  density-=transfer;occupied-=amount;weighted-=amount*(f>0.?value:ov);
 }
 return attributes?(occupied>1e-7?weighted/occupied:value):vec4(max(vec2(0),density),0,1);
}
`;
Object.assign(INK_SIM_SHADERS,{
 layerCondense:LAYER+CONDENSE+`void main(){vec2 uv=gl_FragCoord.xy/uCells;outputLayers(gather(uv,uLayerBase,false),gather(uv,min(uLayerBase+1,uLayerCount-1),false),gather(uv,min(uLayerBase+2,uLayerCount-1),false),gather(uv,min(uLayerBase+3,uLayerCount-1),false));}`,
 attributeCondense:LAYER+CONDENSE+`void main(){vec2 uv=gl_FragCoord.xy/uCells;outputLayers(gather(uv,uLayerBase,true),gather(uv,min(uLayerBase+1,uLayerCount-1),true),gather(uv,min(uLayerBase+2,uLayerCount-1),true),gather(uv,min(uLayerBase+3,uLayerCount-1),true));}`,
 layerMass:H+/* glsl */`
precision highp sampler2DArray;
uniform sampler2DArray uLayers,uSourceLayers;
uniform sampler2D uRates,uAccepted;
uniform int uLayerCount;
uniform bool uHasSourceLayers,uTransaction,uRemovalFraction;
uniform float uSourceScale;
out vec4 o;
void main(){
 ivec2 cells=textureSize(uLayers,0).xy,base=ivec2(gl_FragCoord.xy)*16;vec4 sum=vec4(0);
 for(int y=0;y<16;y++)for(int x=0;x<16;x++){
  ivec2 p=base+ivec2(x,y);if(any(greaterThanEqual(p,cells)))continue;
  vec2 uv=(vec2(p)+.5)/vec2(cells),dye=vec2(0),source=max(vec2(0),texture(uRates,uv).rg);
  for(int z=0;z<6;z++){if(z>=uLayerCount)break;dye+=max(vec2(0),texelFetch(uLayers,ivec3(p,z),0).rg);if(uHasSourceLayers)source+=uSourceScale*max(vec2(0),texture(uSourceLayers,vec3(uv,float(z))).rg);}
  if(uTransaction){vec2 a=max(vec2(0),texture(uAccepted,uv).rg);source=uRemovalFraction?dye*clamp(a,vec2(0),vec2(1)):min(a,dye);}
  sum+=vec4(dye,source);
 }
 o=clean(sum);
}
`,
 layerMassSum:H+/* glsl */`
uniform sampler2D uSource;out vec4 o;
void main(){ivec2 cells=textureSize(uSource,0);vec4 sum=vec4(0);for(int y=0;y<32;y++)for(int x=0;x<32;x++){if(x>=cells.x||y>=cells.y)continue;sum+=texelFetch(uSource,ivec2(x,y),0);}o=clean(sum);}
`,
 layerMassLedger:H+/* glsl */`
uniform sampler2D uPrevious,uMeasured;uniform bool uTransaction,uInitialize;uniform float uDt,uDissipation,uClear;out vec4 o;
void main(){vec4 measured=texelFetch(uMeasured,ivec2(0),0);vec2 previous=texelFetch(uPrevious,ivec2(0),0).rg;vec2 expected=uInitialize?measured.rg:uTransaction?max(vec2(0),previous-measured.ba):(previous+uDt*measured.ba)*exp(-uDt*(uDissipation+uClear));o=clean(vec4(expected,0,1));}
`,
 layerBalance:LAYER+/* glsl */`
uniform sampler2D uMeasured,uExpected;
vec4 run(int z){vec2 uv=gl_FragCoord.xy/uCells,mass=texelFetch(uMeasured,ivec2(0),0).rg,want=texelFetch(uExpected,ivec2(0),0).rg;vec2 ratio=clamp(want/max(mass,vec2(1e-8)),vec2(.96),vec2(1.04));return vec4(ld(uLayers,uv,z)*ratio,0,1);}
void main(){outputLayers(run(uLayerBase),run(min(uLayerBase+1,uLayerCount-1)),run(min(uLayerBase+2,uLayerCount-1)),run(min(uLayerBase+3,uLayerCount-1)));}
`,
 layerSeed:LAYER+/* glsl */`
vec4 run(int z){
 vec2 uv=gl_FragCoord.xy/uCells;
 vec2 pigment=uHasSeedLayers?ld(uSeedLayers,uv,z):max(vec2(0),texture(uSource,uv).rg)/float(uLayerCount);
 return vec4(pigment,0,1);
}
void main(){outputLayers(run(uLayerBase),run(min(uLayerBase+1,uLayerCount-1)),run(min(uLayerBase+2,uLayerCount-1)),run(min(uLayerBase+3,uLayerCount-1)));}
`,
 attributeSeed:LAYER+/* glsl */`
vec4 run(int z){vec2 uv=gl_FragCoord.xy/uCells;return vec4(uv,(float(z)+.5)/float(uLayerCount),smoothstep(.655,.82,uProgress));}
void main(){outputLayers(run(uLayerBase),run(min(uLayerBase+1,uLayerCount-1)),run(min(uLayerBase+2,uLayerCount-1)),run(min(uLayerBase+3,uLayerCount-1)));}
`,
 layerAdvect:LAYER+/* glsl */`
vec4 run(int z){vec2 uv=gl_FragCoord.xy/uCells;return vec4(lc(uLayers,lo(uv,z,0),z,0),lc(uLayers,lo(uv,z,1),z,1),0,1);}
void main(){outputLayers(run(uLayerBase),run(min(uLayerBase+1,uLayerCount-1)),run(min(uLayerBase+2,uLayerCount-1)),run(min(uLayerBase+3,uLayerCount-1)));}
`,
 layerCorrect:LAYER+/* glsl */`
vec4 run(int z){
 vec2 uv=gl_FragCoord.xy/uCells,a=vec2(mc(uv,z,0),mc(uv,z,1));
 a*=exp(clamp(-uDt*texture(uContinuity,uv).rg,vec2(-.2),vec2(.2)));
 // Closed neighboring slabs exchange material in equal and opposite fluxes.
 // This deliberately weak term avoids collapsing disjoint depth lobes.
 vec2 center=ld(uLayers,uv,z),before=z>0?ld(uLayers,uv,z-1):center,after=z+1<uLayerCount?ld(uLayers,uv,z+1):center;
 a+=min(.06,uDt*.035)*(before+after-2.*center);
 vec2 source=texture(uRates,uv).rg/float(uLayerCount);
 if(uHasSourceLayers)source+=uSourceScale*ld(uSourceLayers,uv,z);
 a=max(vec2(0),a+uDt*source)*exp(-uDt*(uDissipation+uClear));
 return vec4(clamp(a,vec2(0),vec2(8)),0,1);
}
void main(){outputLayers(run(uLayerBase),run(min(uLayerBase+1,uLayerCount-1)),run(min(uLayerBase+2,uLayerCount-1)),run(min(uLayerBase+3,uLayerCount-1)));}
`,
 attributeAdvect:LAYER+/* glsl */`
vec4 run(int z){
 vec2 uv=gl_FragCoord.xy/uCells,pigment=ld(uLayers,uv,z);
 float white=pigment.y/max(1e-6,pigment.x+pigment.y);
 vec2 from=mix(lo(uv,z,0),lo(uv,z,1),white);
 vec4 a=texture(uAttributes,vec3(clamp(from,vec2(0),vec2(1)),float(z)));
 float total=pigment.x+pigment.y;
 // A local constitutive variable. Neither density nor optical coverage is
 // multiplied by it; sparse skirts stay gaseous after the core becomes wet.
 float target=smoothstep(.655,.82,uProgress)*mix(.42,1.,smoothstep(.015,.30,total));
 a.a=mix(a.a,target,1.-exp(-uDt/1.2));
 if(total<1e-5)a.xyz=vec3(uv,(float(z)+.5)/float(uLayerCount));
 return vec4(a.xyz,clamp(a.a,0.,1.));
}
void main(){outputLayers(run(uLayerBase),run(min(uLayerBase+1,uLayerCount-1)),run(min(uLayerBase+2,uLayerCount-1)),run(min(uLayerBase+3,uLayerCount-1)));}
`,
 layerRemove:LAYER+/* glsl */`
vec4 run(int z){vec2 uv=gl_FragCoord.xy/uCells,column=max(vec2(0),texture(uColumn,uv).rg),accepted=max(vec2(0),texture(uAccepted,uv).rg);vec2 fraction=uRemovalFraction?clamp(accepted,vec2(0),vec2(1)):clamp(accepted/max(column,vec2(1e-8)),vec2(0),vec2(1));return vec4(ld(uLayers,uv,z)*(1.-fraction),0,1);}
void main(){outputLayers(run(uLayerBase),run(min(uLayerBase+1,uLayerCount-1)),run(min(uLayerBase+2,uLayerCount-1)),run(min(uLayerBase+3,uLayerCount-1)));}
`,
 layerColumn:H+/* glsl */`
precision highp sampler2DArray;
uniform sampler2DArray uLayers;
uniform int uLayerCount;
out vec4 o;
void main(){vec2 uv=gl_FragCoord.xy/uCells,sum=vec2(0);for(int z=0;z<6;z++){if(z>=uLayerCount)break;sum+=max(vec2(0),texture(uLayers,vec3(uv,float(z))).rg);}o=clean(vec4(sum,0,1));}
`,
});
export const INK_SIM_PROGRAMS=Object.entries(INK_SIM_SHADERS).map(([key,fs])=>({name:'inkSim'+key[0].toUpperCase()+key.slice(1),fs}));
