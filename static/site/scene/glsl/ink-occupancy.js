import { PIECE_SHAPES } from './board3d.js';

// The receiver is a real, bounded material volume. Free pigment is offered,
// capacity is reserved, and only the accepted fraction is removed from water.
const COMMON=/* glsl */`
uniform sampler2D uInfo,uCapacity,uState,uIds;
uniform vec2 uAtlasSize;
ivec2 occPixel(int index){int w=int(uAtlasSize.x);return ivec2(index%w,index/w);}
vec4 occInfo(int id,int row){return texelFetch(uInfo,ivec2(id,row),0);}
int occIndex(int id,ivec3 c){vec4 f=occInfo(id,0);int n=int(f.y);return int(f.x)+c.x+n*(c.y+n*c.z);}
vec4 occCapAt(int id,ivec3 c){vec4 f=occInfo(id,0);int n=int(f.y),local=c.x+n*(c.y+n*c.z);int index=int(occInfo(id,5).x)+local;vec2 a=texelFetch(uCapacity,occPixel(index),0).rg;return vec4(a,float(id+1),0.);}
vec4 occCap(int index){int id=int(round(texelFetch(uIds,ivec2(index/256,0),0).r*255.))-1;if(id<0)return vec4(0);vec4 f=occInfo(id,0);int n=int(f.y),local=index-int(f.x);if(local<0||local>=n*n*n)return vec4(0);return occCapAt(id,ivec3(local%n,(local/n)%n,local/(n*n)));}
vec2 occState(int index){return texelFetch(uState,occPixel(index),0).rg;}
ivec3 occCell(int local,int n){return ivec3(local%n,(local/n)%n,local/(n*n));}
`;
const HEAD=/* glsl */`#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
`+COMMON;
const OUT=HEAD+'out vec4 o;\n';
const WEIGHTS=/* glsl */`
uniform sampler2D uEntry,uOffer;
uniform vec2 uTransferSize;
int entryId(vec4 e){return int(round(e.a*32.))-1;}
float cornerWeight(vec3 f,int k){return ((k&1)==0?1.-f.x:f.x)*((k&2)==0?1.-f.y:f.y)*((k&4)==0?1.-f.z:f.z);}
ivec3 corner(int k){return ivec3(k&1,(k>>1)&1,(k>>2)&1);}
float validWeight(int id,ivec3 c,float w){int n=int(occInfo(id,0).y);if(any(lessThan(c,ivec3(0)))||any(greaterThanEqual(c,ivec3(n))))return 0.;return occCapAt(id,c).r>.00001?w:0.;}
float weightSum(int id,ivec3 base,vec3 f){float s=0.;for(int k=0;k<8;k++)s+=validWeight(id,base+corner(k),cornerWeight(f,k));return s;}
`;

export const INK_OCCUPANCY_SHADERS={
 capacity:PIECE_SHAPES+COMMON+/* glsl */`
void main(){
 int index=int(gl_FragCoord.x)+int(gl_FragCoord.y)*int(uAtlasSize.x),id=-1;
 for(int i=0;i<32;i++){vec4 f=occInfo(i,0);if(f.y<1.)continue;int n=int(f.y),a=int(f.x);if(index>=a&&index<a+n*n*n){id=i;break;}}
 if(id<0){o=vec4(0);return;}
 vec4 f=occInfo(id,0);int n=int(f.y);ivec3 c=occCell(index-int(f.x),n);
 vec3 q=(vec3(c)+.5)/float(n);q=vec3((q.x-.5)*1.1,q.y*f.z,(q.z-.5)*1.1);
 float cell=max(1.1,f.z)/float(n),d=shape(int(occInfo(id,1).x),q);
 float cap=(1.-smoothstep(-.62*cell,.62*cell,d))*pow(24./float(n),3.);
 vec3 local=q-vec3(0.,f.z*.5,0.);
 float a=length(local-occInfo(id,2).xyz),b=length(local-occInfo(id,3).xyz)+.03,c0=length(local-occInfo(id,4).xyz)+.07;
 float potential=min(a,min(b,c0))/max(.1,f.z);
 // Weak connected ridges guide different fingers without changing the cavity.
 potential+=.022*sin(q.y*15.+float(id))*(sin(q.x*21.+q.z*9.)*sin(q.z*17.-q.x*5.));
 o=vec4(cap,potential,0.,1.);
}
`,
 seed:OUT+/* glsl */`
void main(){
 int index=int(gl_FragCoord.x)+int(gl_FragCoord.y)*int(uAtlasSize.x);vec4 cap=occCap(index);int id=int(round(cap.b))-1;
 if(id<0||cap.r<=0.){o=vec4(0);return;}
 vec4 f=occInfo(id,0),s=occInfo(id,1);int n=int(f.y);ivec3 c=occCell(index-int(f.x),n);
 vec3 q=(vec3(c)+.5)/float(n);q=vec3((q.x-.5)*1.1,(q.y-.5)*f.z,(q.z-.5)*1.1);
 float d=min(length(q-occInfo(id,2).xyz),min(length(q-occInfo(id,3).xyz)+.03,length(q-occInfo(id,4).xyz)+.07));
 float fill=s.z<=.00001?0.:s.z>.999?1.:smoothstep(-.022,.022,s.y-d);
 float mass=cap.r*fill;o=vec4(mass,mass*s.w,0,1);
}
`,
 offer:OUT+/* glsl */`
uniform sampler2D uSource,uEntry;
uniform vec2 uTransferSize;
uniform float uOfferRate;
void main(){
 ivec2 cell=ivec2(gl_FragCoord.xy);vec2 uv=(vec2(cell)+.5)/uTransferSize;
 vec4 entry=texture(uEntry,uv);int id=int(round(entry.a*32.))-1;
 if(id<0||id>=32){o=vec4(0);return;}
 ivec2 size=textureSize(uSource,0);
 ivec2 lo=ivec2(ceil(vec2(cell)*vec2(size)/uTransferSize-.5));
 ivec2 hi=ivec2(ceil(vec2(cell+1)*vec2(size)/uTransferSize-.5));
 float sum=0.,count=0.;int channel=occInfo(id,0).w>.5?0:1;
 for(int y=0;y<16;y++)for(int x=0;x<16;x++){
  ivec2 p=lo+ivec2(x,y);if(any(greaterThanEqual(p,hi))||any(lessThan(p,ivec2(0)))||any(greaterThanEqual(p,size)))continue;
  int neighbor=int(round(texture(uEntry,(vec2(p)+.5)/vec2(size)).a*32.))-1;
  if(neighbor>=0&&neighbor!=id){o=vec4(0);return;}
  sum+=max(0.,texelFetch(uSource,p,0)[channel]);count+=1.;
 }
 float uptake=occInfo(id,5).y;
 float q=sum/max(1.,count)*uOfferRate*uptake;o=vec4(q,float(id+1),count,uptake);
}
`,
 commit:HEAD+/* glsl */`
uniform sampler2D uDemand;
layout(location=0)out vec4 state;
layout(location=1)out vec4 accepted;
void main(){
 ivec2 p=ivec2(gl_FragCoord.xy);int index=p.x+p.y*int(uAtlasSize.x);float cap=occCap(index).r;
 vec2 old=texelFetch(uState,p,0).rg;float demand=max(0.,texelFetch(uDemand,p,0).r);
 float candidate=min(cap,old.r+demand);
 // Calculate the delta actually representable by the RG16F state. Rounding
 // downward avoids accepting a tiny offer that would create a whole half ULP.
 float next=unpackHalf2x16(packHalf2x16(vec2(candidate,0))).x;
 if(next>candidate){float ulp=exp2(max(-24.,floor(log2(max(candidate,5.9604645e-8)))-10.));next=max(old.r,next-ulp);}
 float delta=max(0.,next-old.r);state=vec4(next,old.g,0,1);
 accepted=vec4(demand>1e-10?clamp(delta/demand,0.,1.):0.,0,0,1);
}
`,
 removal:OUT+WEIGHTS+/* glsl */`
uniform sampler2D uAccepted;
uniform float uOfferRate;
void main(){
 vec2 uv=gl_FragCoord.xy/uTransferSize;vec4 e=texture(uEntry,uv);int id=entryId(e);
 if(id<0||id>=32||texture(uOffer,uv).r<=0.){o=vec4(0);return;}
 int n=int(occInfo(id,0).y);vec3 p=clamp(e.rgb,0.,1.)*float(n)-.5,f=fract(p);ivec3 base=ivec3(floor(p));
 float norm=weightSum(id,base,f),a=0.;
 for(int k=0;k<8;k++){ivec3 c=base+corner(k);float w=validWeight(id,c,cornerWeight(f,k));if(w>0.)a+=w*texelFetch(uAccepted,occPixel(occIndex(id,c)),0).r;}
 a=norm>0.?uOfferRate*occInfo(id,5).y*a/norm:0.;bool black=occInfo(id,0).w>.5;
 o=vec4(black?a:0.,black?0.:a,0,1);
}
`,
 wet:OUT+/* glsl */`
uniform float uDt;
uniform int uWettingStride;
void main(){
 int index=int(gl_FragCoord.x)+int(gl_FragCoord.y)*int(uAtlasSize.x);vec4 cap=occCap(index);int id=int(round(cap.b))-1;
 if(id<0||cap.r<=.00001){o=vec4(0);return;}
 vec4 f=occInfo(id,0);int n=int(f.y);ivec3 c=occCell(index-int(f.x),n);vec2 old=occState(index);
 float si=clamp(old.r/cap.r,0.,1.),age=old.g/max(old.r,1e-9),mass=old.r,moment=old.g;
 for(int k=0;k<6;k++){
  int stride=max(1,uWettingStride);ivec3 step=ivec3(0);step[k/2]=(k&1)==0?-1:1;
  if(uWettingStride<0){int axis=k/2;step=axis==0?ivec3(1,1,0):axis==1?ivec3(0,1,1):ivec3(1,0,1);if((k&1)==0)step=-step;}
  ivec3 nc=c+step*stride;
  if(any(lessThan(nc,ivec3(0)))||any(greaterThanEqual(nc,ivec3(n))))continue;
  bool connected=true;
  for(int distance=1;distance<4;distance++){
   if(distance>=stride)break;ivec3 middle=c+distance*step;float middleCapacity=occCapAt(id,middle).r;
   if(middleCapacity<=.00001||occState(occIndex(id,middle)).r<middleCapacity*.0003)connected=false;
  }
  if(!connected)continue;
  int j=occIndex(id,nc);vec4 cj=occCapAt(id,nc);if(cj.r<=.00001)continue;
  vec2 other=occState(j);float sj=clamp(other.r/cj.r,0.,1.);
  float capillary=.14*pow(1.-max(si,sj),2.);
  float pressure=sj-si+capillary*clamp((cj.g-cap.g)*8.,-1.,1.);
  float flux=min(cap.r,cj.r)*uDt*32.*pressure;
  // Pairwise limiter is symmetric, conserving mass and moment while keeping
  // all six simultaneous transfers within both donor and receiver capacity.
  flux=flux>0.?min(flux,min(other.r,cap.r-old.r)/6.):max(flux,-min(old.r,cj.r-other.r)/6.);
  mass+=flux;moment+=flux*(flux>=0.?other.g/max(other.r,1e-9):age);
 }
 mass=clamp(mass,0.,cap.r);moment=max(0.,moment)+mass*uDt;
 // Explicit nearest-half conversion avoids the driver's systematically
 // downward float-target conversion draining a stopped, spreading filament.
 vec2 rounded=unpackHalf2x16(packHalf2x16(vec2(mass,min(moment,mass*8.))));
 o=vec4(rounded,0,1);
}
`,
 statsPartial:OUT+/* glsl */`
void main(){
 int chunk=int(gl_FragCoord.x),id=int(gl_FragCoord.y);vec4 f=occInfo(id,0);int n=int(f.y),base=chunk*128,capBase=int(occInfo(id,5).x);float mass=0.,capacity=0.,moment=0.,minSat=1.;
 for(int k=0;k<128;k++){int local=base+k;if(local>=n*n*n)break;float cap=texelFetch(uCapacity,occPixel(capBase+local),0).r;vec2 a=occState(int(f.x)+local);mass+=a.r;capacity+=cap;moment+=a.g;if(cap>.015)minSat=min(minSat,a.r/cap);}
 o=vec4(mass,capacity,moment,minSat);
}
`,
 statsMid:OUT+/* glsl */`
uniform sampler2D uPartial;
void main(){int group=int(gl_FragCoord.x),id=int(gl_FragCoord.y);vec3 sum=vec3(0);float minimum=1.;for(int k=0;k<32;k++){vec4 a=texelFetch(uPartial,ivec2(group*32+k,id),0);sum+=a.rgb;minimum=min(minimum,a.a);}o=vec4(sum,minimum);}
`,
 stats:OUT+/* glsl */`
uniform sampler2D uPartial;
void main(){int id=int(gl_FragCoord.x);vec3 sum=vec3(0);float minimum=1.;for(int z=0;z<16;z++){vec4 a=texelFetch(uPartial,ivec2(z,id),0);sum+=a.rgb;minimum=min(minimum,a.a);}o=vec4(sum.x/max(sum.y,1e-8),sum.z/max(sum.x,1e-8),minimum,sum.x);}
`,
 render:OUT+/* glsl */`
void main(){
 int index=int(gl_FragCoord.x)+int(gl_FragCoord.y)*int(uAtlasSize.x);vec4 cap=occCap(index);int id=int(round(cap.b))-1;
 if(id<0){o=vec4(0);return;}
 // A compact reconstruction kernel removes cell-scale lighting facets.
 // This is an optical footprint only: transactions and the mass ledger
 // continue to use the unchanged conservative state and true capacities.
 vec2 a=4.*occState(index);float capacity=4.*cap.r;
 vec4 f=occInfo(id,0);int n=int(f.y);ivec3 c=occCell(index-int(f.x),n);
 for(int k=0;k<6;k++){
  ivec3 step=ivec3(0);step[k/2]=(k&1)==0?-1:1;ivec3 nc=c+step;
  if(any(lessThan(nc,ivec3(0)))||any(greaterThanEqual(nc,ivec3(n))))continue;
  float other=occCapAt(id,nc).r;if(other<=.00001)continue;
  capacity+=other;a+=occState(occIndex(id,nc));
 }
 float saturation=clamp(a.r/max(capacity,1e-8),0.,1.),age=clamp(a.g/max(a.r,1e-8),.0001,8.);
 o=vec4(uintBitsToFloat(packHalf2x16(vec2(saturation,age))),0,0,1);
}
`,
 ready:OUT+/* glsl */`
uniform sampler2D uStats;
void main(){vec4 a=texelFetch(uStats,ivec2(int(gl_FragCoord.x),0),0);if(a.r<=.995||a.g<=.8||a.b<=.975)discard;o=vec4(1);}
`,

};

export const INK_OCCUPANCY_SPLAT_VERTEX=HEAD+WEIGHTS+/* glsl */`
uniform float uMassScale;
flat out float vMass;
void main(){
 int sampleIndex=gl_VertexID/8,k=gl_VertexID%8;ivec2 s=ivec2(sampleIndex%int(uTransferSize.x),sampleIndex/int(uTransferSize.x));vec2 uv=(vec2(s)+.5)/uTransferSize;
 vec4 e=texture(uEntry,uv);int id=entryId(e);vMass=0.;gl_PointSize=1.;gl_Position=vec4(2,2,0,1);
 if(id<0||id>=32)return;float q=texelFetch(uOffer,s,0).r;if(q<=0.)return;
 int n=int(occInfo(id,0).y);vec3 p=clamp(e.rgb,0.,1.)*float(n)-.5,f=fract(p);ivec3 base=ivec3(floor(p)),c=base+corner(k);
 float w=validWeight(id,c,cornerWeight(f,k));if(w<=0.)return;float norm=weightSum(id,base,f);if(norm<=0.)return;
 ivec2 pixel=occPixel(occIndex(id,c));gl_Position=vec4((vec2(pixel)+.5)/uAtlasSize*2.-1.,0,1);vMass=q*uMassScale*w/norm;
}
`;
export const INK_OCCUPANCY_SPLAT_FRAGMENT=/* glsl */`#version 300 es
precision highp float;
flat in float vMass;out vec4 o;void main(){o=vec4(vMass,0,0,1);}
`;
export const INK_OCCUPANCY_PROGRAMS=[
 ...Object.entries(INK_OCCUPANCY_SHADERS).map(([key,fs])=>({name:'inkOcc'+key[0].toUpperCase()+key.slice(1),fs})),
 {name:'inkOccSplat',vs:INK_OCCUPANCY_SPLAT_VERTEX,fs:INK_OCCUPANCY_SPLAT_FRAGMENT},
];
