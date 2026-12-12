import { RIDGE_DONOR, RIDGE_PATH, RIDGE_ROWS, RIDGE_COLUMNS } from './ink-ridge.js';
import { CAMERA, PLUMES, TANK_GLSL } from '../ink-tank.js';
import { MOUNTAIN, PHOTO_ROUTES } from '../../mountain-print.js';

// Neighbouring grids exactly tile an exposure until the emulsion separates.
// Each one keeps its original donor UV all the way to its own impact site.
const streams=PHOTO_ROUTES.flatMap((ids,i)=>ids.map((id,k)=>[i,id,k/ids.length,(k+1)/ids.length]));
const vec4s=values=>values.map(row=>'vec4('+row.map(v=>v.toFixed(6)).join(',')+')').join(',');
const field = /* glsl */`
uniform vec4 uPrint,uRects[${PHOTO_ROUTES.length}];
uniform vec2 uScreen,uAtlas;
uniform vec4 uPose[${PHOTO_ROUTES.length}];
uniform float uProgress,uRain;
uniform sampler2D uPhoto;
const int mountain=${MOUNTAIN};
${RIDGE_DONOR}
vec2 crop(int i){
 float a=uRects[i].z/uRects[i].w/uPose[i].x;
 return min(vec2(1.),vec2(a,1./a));
}
vec2 frameUV(vec2 photo){
 float a=uPrint.z/uPrint.w/1.5;
 return (photo-.5)/min(vec2(1.),vec2(a,1./a))+.5;
}
vec2 atlasUV(int i,vec2 uv){
 vec2 size=vec2(textureSize(uPhoto,0)),cell=floor(size/uAtlas);
 vec2 origin=vec2(i%int(uAtlas.x),i/int(uAtlas.x))*cell;
 return (origin+clamp(uv*cell,vec2(.5),cell-.5))/size;
}
float releaseAt(int i){
 float distance=abs(float(i-mountain));
 return i==mountain?-.038:-.012+.0074*distance;
}
float luminance(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
`;
export const SNOW_COLUMNS=22, SNOW_ROWS=60;
export const MELT_COLUMNS=12, MELT_ROWS=72;

export const PRINT_VERTEX=/* glsl */`#version 300 es
precision highp float;
precision highp int;
${field}
${TANK_GLSL}
${RIDGE_PATH}
uniform int uPaper;
uniform sampler2D uSurfaceRipples;
out vec2 local,donor;
out vec4 sheet;
flat out int lane;
flat out float pearl;
const vec4 streams[16]=vec4[16](${vec4s(streams)});
const vec4 inlets[16]=vec4[16](${vec4s(PLUMES.map(p=>[p.x,p.z,p.hit,p.white]))});
vec2 corner(int i){int v=i%6;return vec2(v==1||v==2||v==4?1.:0.,v==2||v==4||v==5?1.:0.);}
vec2 sheetUV(int cols,int rows){
 return vec2(float(gl_VertexID/2)/float(cols),
             float(gl_InstanceID%rows+1-gl_VertexID%2)/float(rows));
}
vec2 screenPoint(vec2 xz,vec4 cam){
 vec2 uv=tankPoint(vec3(xz.x,0.,xz.y),cam,uScreen.x/uScreen.y).xy;
 return vec2(uv.x,1.-uv.y)*uScreen;
}
vec2 mounted(int i,vec2 uv){
 float a=uPose[i].y,c=cos(a),s=sin(a);
 vec4 r=uRects[i];
 return r.xy+.5*r.zw+mat2(c,s,-s,c)*((uv-.5)*r.zw);
}
// The two passes follow the same curving course through the surface waves.
vec2 course(vec2 start,vec2 delta,float t,float seed){
 float curl=(.21+.10*sin(seed))*(1.+.4*cos(4.*t+seed));
 return start+t*delta+sin(3.14159*t)*curl*vec2(-delta.y,delta.x);
}
void main(){
 vec4 cam=waterCamera(uProgress);
 vec2 sink=vec2(0.,(.60-cam.x-.5*cam.y-.105*cam.w)*uScreen.y);
 vec2 origin=uPrint.xy+sink;
 vec2 pos;sheet=vec4(0);donor=vec2(0);lane=0;pearl=0.;
 if(uPaper==4||uPaper==5){
   local=sheetUV(${RIDGE_COLUMNS},${RIDGE_ROWS});local.x=2.*local.x-1.;
   donor=ridgeUV(local);float station;
   vec3 p=ridgePoint(local,origin,cam,station);
   vec3 image=tankPoint(p,cam,uScreen.x/uScreen.y);
   // A grazing ray is refracted across the same narrow band on either side.
   float meniscus=exp(-9.*abs(station-3.))*(1.-cam.w);
   image.x+=.0032*sin(23.*local.y+9.*uRain)*meniscus;
   pos=vec2(image.x,1.-image.y)*uScreen;
   sheet=vec4(local.x,station,image.z,cam.w);
 }else if(uPaper==1){
   lane=gl_InstanceID;
   local=corner(gl_VertexID);
   local+=(2.*local-1.)*24./uRects[lane].zw;
   pos=mounted(lane,local)+sink;
 }else{
   bool surface=uPaper==0;
   int streamID=uPaper==6?gl_InstanceID:gl_InstanceID/(surface?${MELT_ROWS}:${SNOW_ROWS});
   vec4 stream=streams[streamID],inlet=inlets[int(stream.y)];
   lane=int(stream.x);pearl=inlet.w;
   float seed=stream.y*2.37,onset=releaseAt(lane);
   vec4 rect=uRects[lane];
   float lip=mix(stream.z,stream.w,.5+.093*sin(seed));
   vec2 mouth=mounted(lane,vec2(lip,1.));
   // The back row flows around the shoulders of the nearer prints.
   if(lane!=mountain)mouth.x+=.071*uPose[lane].w*uScreen.x;
   float z=lane==mountain?.296:.30+.06*uPose[lane].w+.044*mix(sin(float(lane)*2.3),sin(.83*seed),smoothstep(.0,.12,uProgress));
   vec2 pool=vec2(tankRayPoint(vec2(mouth.x/uScreen.x,.5),z,waterCamera(0.),uScreen.x/uScreen.y).x,z);
   vec2 water=screenPoint(pool,cam),delta=inlet.xy-pool;
   if(uPaper==6){
     // A shallow ellipse around the physical contact point. The two
     // wavelets run on pour time and retrace their phase on reverse.
     local=corner(gl_VertexID)*2.-1.;
     float radius=.096*min(uScreen.x,uScreen.y)*(.91+.15*sin(seed));
     pos=water+local*radius*vec2(1.,.235);
     sheet=vec4(uProgress-onset-.087,seed,radius,0.);
   }else if(surface){
     vec2 grid=sheetUV(${MELT_COLUMNS},${MELT_ROWS});
     float t=grid.y,across=grid.x*2.-1.,fan=sin(3.14159*t);
     float lead=smoothstep(min(onset+.093,inlet.z-.034),inlet.z,uRain);
     float tail=smoothstep(onset+.32,onset+.50,uProgress);
     float sy=clamp(.96-.84*smoothstep(onset+.085,onset+.38,uProgress)+.22*t,.01,.99);
     donor=(vec2(mix(stream.z,stream.w,grid.x),sy)-.5)*crop(lane)+.5;
     float fold=.68*sin(21.*sy+seed+.85*across+14.*t)+.32*sin(43.*sy-1.5*across);
     vec2 plane=course(pool,delta,t,seed);
     vec2 side=mix(vec2(1.,0.),normalize(vec2(-delta.y,delta.x)+.0001)*sign(.0001-delta.y),smoothstep(.0,.36,t));
     plane+=side*across*(.014+.034*fan*(1.+.32*fold));
     pos=screenPoint(plane,cam);
     vec4 waves=textureLod(uSurfaceRipples,vec2(pos.x/uScreen.x,1.-pos.y/uScreen.y),0.);
     pos+=fan*uScreen.y*(vec2(waves.r-waves.g,waves.b-waves.a)*.016
       +vec2(.0009*sin(94.*plane.y+9.*uRain),.0008*cos(84.*plane.x-6.*uRain)));
     pos.y+=smoothstep(.77,1.,t)*.030*uScreen.y;
     local=vec2(across,t);sheet=vec4(lead,tail,fold,sy);
   }else{
     vec2 grid=sheetUV(${SNOW_COLUMNS},${SNOW_ROWS});
     float u=grid.x,v=grid.y;
     float divide=.5+.088*sin(5.*v+float(lane))+.028*cos(13.*v+float(lane));
     vec2 src=vec2(mix(stream.z==.5?divide:0.,stream.w==.5?divide:1.,u),v);
     donor=(src-.5)*crop(lane)+.5;
     vec3 pigment=textureLod(uPhoto,atlasUV(lane,donor),0.).rgb;
     float lum=luminance(pigment);
     // Bright edges bead first. Adjacent fibres run at different speeds,
     // drawing the actual colour boundaries out into curtains of liquid.
     float fold=sin(14.*u+2.4*sin(6.*v+seed))+.53*sin(34.*u-5.*v+seed);
     float roll=sin(15.*v+3.*u+seed)+.41*cos(32.*v-5.*u);
     float delay=.082*(1.-v)+.014*fold+.008*roll-.015*lum;
     float age=max(0.,uProgress-onset-delay);
     float slide=(22.+1.6*sin(seed)+1.8*fold+2.*lum)*age*age/(1.+1.8*age);
     float s=v+slide,wet=smoothstep(0.,.24,slide);
     float gather=(1.-exp(-4.*slide))*(.34+.66*smoothstep(.48,1.40,s));
     float x=mix(src.x,lip+(.24+.08*sin(6.*v+seed))*(src.x-lip),gather)
       +(.033*roll+.018*fold)*gather;
     pos=mounted(lane,vec2(x,min(s,1.)))+sink;
     const float airEnd=1.35;
     if(s>1.){
       float fall=clamp((s-1.)/(airEnd-1.),0.,1.);
       vec2 poolPos=water+vec2((x-lip)*.64*rect.z,0.);
       pos=mix(pos,poolPos,fall);
       pos.x+=rect.z*.087*sin(3.14159*fall)*(roll+.55*sin(fall*4.+3.*u)+uPose[lane].w);
       if(s>airEnd){
         float t=clamp((s-airEnd)/.69,0.,1.);
         pos=screenPoint(course(pool,delta,t,seed),cam);
         pos.x+=(poolPos.x-water.x)*(1.-smoothstep(0.,1.,t));
         pos.y+=.013*uScreen.y*sin(3.14159*t)*roll;
       }
     }
     local=grid;sheet=vec4(roll,s,wet,water.y-pos.y);
     if(uPaper==2){
       float d=max(0.,water.y-pos.y)/uScreen.y;
       float swell=sin(97.*d+9.*uProgress+.012*pos.x)+.52*sin(183.*d-11.*uProgress);
       pos.y=water.y+(.76*d+.0085*swell)*uScreen.y;
       pos.x+=uScreen.y*.01*(sin(140.*d+9.*uRain)+.45*sin(238.*d-21.*uRain));
     }
   }
 }
 gl_Position=vec4(pos/uScreen*vec2(2.,-2.)+vec2(-1.,1.),uPaper==5?1.-2.*sheet.z:0.,1.);
}
`;

export const PRINT_FRAGMENT=/* glsl */`#version 300 es
precision highp float;
precision highp int;
${field}
uniform float uOpacity,uPixelRatio;
uniform sampler2D uVeinFolds;
uniform vec4 uGallery;
uniform int uPaper;
in vec2 local,donor;
in vec4 sheet;
flat in int lane;
flat in float pearl;
out vec4 o;
void main(){
 if(uPaper==4||uPaper==5){
   float station=sheet.y;
   if((station>=3.)!=(uPaper==5))discard;
   vec2 sampleUV=(donor-ridgeCrop.xy)/ridgeCrop.zw;
   vec3 photo=texture(uPhoto,sampleUV).rgb;
   float wet=smoothstep(.18,2.05,station),shed=smoothstep(4.7,6.95,station);
   vec2 cloth=vec2(local.x*.46+.22*sin(local.y*6.),local.y*1.63+.14*local.x);
   vec2 study=texture(uVeinFolds,cloth).gb-.5;
   float edge=texture(uVeinFolds,2.1*cloth+.13*study).g-.5;
   // Draw the optical thickness of a wet ply. Water diffuses the boundary
   // between the two pigments; the creases carry the same exposure UV.
   vec2 scatter=wet*vec2(.032,.015);
   float gray=.38*luminance(photo)+.31*luminance(texture(uPhoto,sampleUV+scatter*(1.+study)).rgb)
                                  +.31*luminance(texture(uPhoto,sampleUV-scatter*(1.-study)).rgb);
   float snow=smoothstep(.10,.88,gray+.12*wet*study.x);
   float ply=sin(18.*local.y+3.5*local.x+1.25*study.y);
   float fibres=.5+.5*cos(12.*local.x+2.2*ply+5.*study.x);
   vec3 ink=mix(vec3(.11,.16,.18),vec3(.80,.84,.81),snow);
   ink*=.97+.14*study.y+.06*ply;
   float profile=ridgeCoverage(donor);
   float feather=smoothstep(0.,.80,1.-abs(local.x+.16*study.y));
   float tau=profile*feather*(.46+.89*snow+.52*fibres)*exp2(2.6*study.x+.74*edge);
   tau*=mix(1.,.34+.51*fibres+.12*snow,shed);
   float alpha=mix(profile,1.-exp(-tau),wet);
   if(uPaper==5)alpha*=mix(.64,1.,sheet.w);
   if(alpha<.004)discard;
   vec3 c=mix(photo,ink,wet);
   o=vec4(c*alpha,alpha);return;
 }
 // Cover the reel before its DOM opacity drops. Beyond the reel's clip
 // the photographs emerge into the darkroom on the take-over curve.
 float take=uOpacity;
 if(take<1.){
   vec2 px=vec2(gl_FragCoord.x/uPixelRatio,uScreen.y-gl_FragCoord.y/uPixelRatio);
   vec2 inside=min(px-uGallery.xy,uGallery.zw-px);
   take=mix(take,1.,smoothstep(0.,1.,min(inside.x,inside.y)));
 }
 if(uPaper==1){
   vec2 size=uRects[lane].zw;
   vec2 margin=min(local,1.-local)*size;
   float edge=min(margin.x,margin.y);
   float damp=smoothstep(releaseAt(lane)-.009,releaseAt(lane)+.076,uProgress+.025*local.y);
   float width=mix(8.,clamp(.034*min(size.x,size.y),2.,5.),smoothstep(-.20,-.09,uProgress));
   float rim=smoothstep(-.7,.7,edge+width)*(1.-smoothstep(-.4,.4,edge));
   float shadow=.23*exp(-.012*max(0.,-edge-width)*max(0.,-edge-width))*float(edge<0.);
   float glint=.5+.5*cos(7.*local.x+16.*damp+float(lane));
   vec3 paper=mix(vec3(.949,.933,.902),vec3(.96,.71,.45)*(.66+.5*glint),damp);
   float a=take*(1.-damp);
   o=vec4(paper*rim*a,max(rim,shadow)*a);return;
 }
 if(uPaper==6){
   float age=sheet.x,seed=sheet.y;
   vec2 q=local;
   float r=length(q),theta=atan(q.y,q.x);
   float wrinkle=.016*sin(7.*theta+seed-15.*age)+.011*sin(13.*theta+seed);
   r+=wrinkle*smoothstep(.0,.24,r);
   float glint=.5+.5*sin(6.*theta+4.*sin(3.*theta+seed)+age*11.);
   float reach=age*(4.1+.7*sin(seed));
   float falloff=smoothstep(.0,.052,age)*(1.-smoothstep(.30,.40,age));
   float ring=fract((r-reach)*2.+.5)-.5;
   float wave=exp(-240.*ring*ring)+.28*exp(-50.*ring*ring);
   float lobe=exp(-24.*r*r);
   float crest=wave*(.06+.48*glint*glint)+lobe*(.29+.38*glint);
   float a=falloff*(1.-smoothstep(.22,.97,r))*(1.-smoothstep(reach,reach+.14,r));
   a*=1.-smoothstep(${CAMERA.start},${CAMERA.end},uProgress);
   vec3 shine=mix(vec3(.78,.78,.74),vec3(1.,.86,.65),glint);
   o=vec4(shine*crest*a,(crest+.14*wave)*a);return;
 }
 vec3 color=texture(uPhoto,atlasUV(lane,donor)).rgb;
 if(uPose[lane].z>0. && uProgress<-.088){
   // Keep the undeveloped prints' brightness, contrast and sepia through
   // the hand-off. Their latent colours arrive as the two arcs settle.
   float tone=uPose[lane].z*(1.-smoothstep(-.191,-.088,uProgress));
   vec3 b=(clamp(color*(1.+.9*tone),0.,1.)-.5)*(1.-.75*tone)+.5;
   mat3 sepia=mat3(.393,.349,.272,.769,.686,.534,.189,.168,.131);
   color=mix(b,sepia*b,.6*tone);
 }
 float lum=luminance(color);
 vec3 chess=mix(vec3(.026,.032,.038),vec3(.89,.88,.82),pearl);
 if(uPaper>=2){
   float roll=sheet.x,s=sheet.y,wet=sheet.z;
   float ridge=.5+.5*sin(roll*2.6+8.*local.x+donor.y*12.);
   float fibre=sin(67.*local.x+3.2*sin(9.*local.y+roll))+.48*sin(121.*local.x-11.*local.y);
   // Retain the exposure above the water. In the pool the same streaks
   // acquire the optical density of their own ivory or carbon inlet.
   vec3 c=mix(color,chess*(.71+.38*lum),smoothstep(1.04,1.54,s));
   c*=1.+wet*(.16*(ridge-.5)+.035*fibre);
   c+=wet*.12*pow(ridge,6.)*vec3(.83,.96,1.);
   vec2 dx=dFdx(donor)/crop(lane),dy=dFdy(donor)/crop(lane);
   vec2 size=uRects[lane].zw*uPixelRatio;
   float dye=clamp(abs(dx.x*dy.y-dx.y*dy.x)*size.x*size.y,.035,4.);
   float fringe=min(local.x,1.-local.x);
   float boundary=smoothstep(-.008,.043+.022*sin(18.*local.y+float(lane)),fringe);
   float mist=(1.-boundary)*wet;
   float depth=dye*(2.65+.70*ridge+.42*fibre);
   float coverage=mix(1.,1.-exp(-depth),wet*.82);
   float fold=lane==mountain?ridgeCoverage(donor):0.;
   // Raking light catches the descending wet line, then breaks into
   // narrow silver filaments on the curled edges as the sheet stretches.
   float bead=1.-smoothstep(.004,.026,abs(uProgress-releaseAt(lane)-.082*(1.-local.y)+.006*fibre));
   float glint=pow(.5+.5*sin(16.*local.x+2.*fibre+roll*4.),9.);
   c+=vec3(1.,.88,.66)*(.19*bead*(.42+.58*ridge)+wet*glint*(.086+.29*mist));
   float a=take*(1.-fold)*(1.-smoothstep(1.40,1.96,s))*coverage*(1.-mist*(.63+.22*sin(roll*5.)));
   if(uPaper==2){
     float d=sheet.w/uScreen.y;
     float calm=1.-smoothstep(-.018,.086,uProgress);
     a*=.28*smoothstep(-.146,-.074,uProgress)*smoothstep(0.,.025,d)*exp(-(7.-4.*calm)*max(d,0.))
       *(.77+.23*cos(202.*d+6.*uRain+.017*gl_FragCoord.x));
     c=mix(c,vec3(lum)*vec3(.96,.92,.88),.40*calm);
   }
   o=vec4(c*a,a);return;
 }
 float x=local.x,t=local.y;
 float support=smoothstep(0.,.15,sheet.x-t)*(1.-smoothstep(.0,.19,sheet.y-t));
 float pigment=mix(1.-smoothstep(.16,.65,lum),smoothstep(.20,.72,lum),pearl);
 float ridge=sin(6.*x+1.9*sin(14.*sheet.w+2.5*float(lane))+.75*sin(31.*sheet.w-2.*x)+sheet.z);
 float minor=sin(15.*x-7.*sheet.w+ridge);
 vec3 c=mix(color,chess*(.78+.36*lum),.67+.33*smoothstep(.0,.41,t));
 c*=1.+.105*ridge+.028*minor;
 c+=vec3(.108,.123,.121)*pow(max(0.,ridge),8.)*(.43+.57*pigment);
 float a=(1.-smoothstep(.58,1.,abs(x)))*support*mix(.36,1.,pigment);
 a*=.73*(1.-smoothstep(.75,1.,t))*(1.-smoothstep(${CAMERA.start},${CAMERA.end},uProgress));
 o=vec4(c*a,a);
}`;
