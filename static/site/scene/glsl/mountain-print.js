import { RIDGE_DONOR, RIDGE_PATH, RIDGE_ROWS, RIDGE_COLUMNS } from './ink-ridge.js';
import { CAMERA, PLUMES, TANK_GLSL } from '../ink-tank.js';
import { precipitationAt } from '../ink-material-clock.js';
import { MOUNTAIN, PHOTO_ROUTES } from '../../mountain-print.js';

// Neighbouring grids exactly tile an exposure until the emulsion separates.
// Each one keeps its original donor UV all the way to its own impact site.
const streams=PHOTO_ROUTES.flatMap((ids,i)=>ids.map((id,k)=>[i,id,k/ids.length,(k+1)/ids.length]));
// Near and distant prints take turns releasing. For each pour, solve the
// airborne path at its rounded nose. Its contact starts the first wave and
// the surface current, which reaches the inlet on the submerged clock.
const release=[.036,-.038,.012,-.009,.003,-.023,.052,-.015,.041,.024,.067,.055];
const airEnd=1.35,nose=.053,headStart=.006,drag=1.8;
export const POUR_TIMES=streams.map(([lane,id])=>{
  const force=23+1.5*Math.sin(2.37*id),fall=airEnd-1-nose;
  const age=(drag*fall+Math.sqrt((drag*fall)**2+4*force*fall))/(2*force);
  const contact=release[lane]+age-headStart;
  return {id,force,contact,rain:precipitationAt(contact)};
});
const vectors=values=>values.map(row=>'vec'+row.length+'('+row.map(v=>v.toFixed(6)).join(',')+')').join(',');
const field = /* glsl */`
uniform vec4 uPrint,uRects[${PHOTO_ROUTES.length}];
uniform vec2 uScreen,uAtlas;
uniform vec3 uPose[${PHOTO_ROUTES.length}];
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
const float releaseAt[${release.length}]=float[${release.length}](${release.join(',')});
float luminance(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
`;
// Put more of the mesh along the fall, where the longest arcs occur.
export const SNOW_COLUMNS=18, SNOW_ROWS=80;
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
const vec4 streams[16]=vec4[16](${vectors(streams)});
const vec3 pours[16]=vec3[16](${vectors(POUR_TIMES.map(p=>[p.force,p.contact,p.rain]))});
const vec4 inlets[16]=vec4[16](${vectors(PLUMES.map(p=>[p.x,p.z,p.hit,p.white]))});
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
// The cross-current has a common rhythm, with a different phase in each
// stream. Displacement vanishes at the lip and the physical contact point.
float drift(float t,float seed){
 float bow=sin(3.14159*t);
 return bow*(.36+.64*bow)*sin((4.35+.36*cos(seed))*t+seed-15.*uProgress);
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
   if(uPaper==4){
     // Keep p33's snow seam inside its left pour as the two halves part.
     // Return to the original 3D path before the seam crosses the pool.
     float lip=origin.y+uPrint.w;
     float drop=clamp((pos.y-lip)/max(1.,screenPoint(vec2(.5,.296),cam).y-lip),0.,1.);
     float together=smoothstep(-.026,.085,uProgress)*(1.-smoothstep(1.63,2.18,station));
     pos.x=mix(pos.x,origin.x+uPrint.z*(.25+.022*local.x+.052*drift(drop,0.)),together);
   }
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
   vec3 pour=pours[streamID];
   float seed=stream.y*2.37,onset=releaseAt[lane];
   vec4 rect=uRects[lane];
   float lip=mix(stream.z,stream.w,.5+.093*sin(seed));
   vec2 mouth=mounted(lane,vec2(lip,1.));
   // The back row flows around the shoulders of the nearer prints.
   if(lane!=mountain)mouth.x+=.071*uPose[lane].z*uScreen.x;
   float z=lane==mountain?.296:.30+.06*uPose[lane].z+.044*mix(sin(float(lane)*2.3),sin(.83*seed),smoothstep(.0,.12,uProgress));
   vec2 pool=vec2(tankRayPoint(vec2(mouth.x/uScreen.x,.5),z,waterCamera(0.),uScreen.x/uScreen.y).x,z);
   vec2 water=screenPoint(pool,cam),delta=inlet.xy-pool;
   if(uPaper==6){
     // A shallow ellipse around the physical contact point. The two
     // wavelets run on pour time and retrace their phase on reverse.
     local=corner(gl_VertexID)*2.-1.;
     float radius=.096*min(uScreen.x,uScreen.y)*(.91+.15*sin(seed));
     pos=water+local*radius*vec2(1.,.235);
     sheet=vec4(uProgress-pour.y,seed,radius,0.);
   }else if(surface){
     vec2 grid=sheetUV(${MELT_COLUMNS},${MELT_ROWS});
     float t=grid.y,across=grid.x*2.-1.,fan=sin(3.14159*t);
     float front=clamp((uRain-pour.z)/(inlet.z-pour.z),0.,1.);
     float lead=front+front*front*(1.-front);
     float tail=smoothstep(onset+.305,onset+.51,uProgress);
     float sy=clamp(.96-.84*smoothstep(onset+.085,onset+.38,uProgress)+.22*t,.01,.99);
     donor=(vec2(mix(stream.z,stream.w,grid.x),sy)-.5)*crop(lane)+.5;
     float fold=.68*sin(21.*sy+seed+.85*across+14.*t)+.32*sin(43.*sy-1.5*across);
     vec2 plane=course(pool,delta,t,seed);
     vec2 side=mix(vec2(1.,0.),normalize(vec2(-delta.y,delta.x)+.0001)*sign(.0001-delta.y),smoothstep(.0,.36,t));
     // Carry the narrowing tail across the bath. Corrugations travel
     // toward the intake while the current bends around the other pours.
     float eddy=11.*t-37.*(uProgress-pour.y)+seed;
     float sway=sin(eddy+.82*fold)+.37*cos(1.9*eddy+across);
     plane+=side*(across*(.014+.034*fan*(1.+.32*fold))+.016*fan*sway);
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
     // A whole cross-section accelerates together. Pull the centre of
     // the leading drop ahead of its shoulders and round the trailing cap.
     // Pixel brightness shades the liquid without tearing its silhouette.
     float age=max(0.,uProgress-onset-.082*(1.-v)+${headStart});
     float slide=pour.x*age*age/(1.+${drag}*age);
     float wet=smoothstep(0.,.22,slide);
     float side=2.*u-1.,cap=1.-sqrt(max(0.,1.-side*side));
     float nose=(${nose}-.103*cap)*smoothstep(.75,1.,v);
     float tail=(.12*cap+.047*side*sin(seed+15.*uProgress))*(1.-smoothstep(.0,.32,v));
     float s=v+slide+(nose+tail)*smoothstep(.0,.14,slide);
     float roll=sin(7.*v+seed+2.*s)+.31*sin(12.*s+seed);
     float neck=(1.-exp(-8.*slide))*(.42+.58*smoothstep(.16,1.17,s));
     float width=mix(1.,.117+.043*roll,neck);
     width*=1.-.78*smoothstep(.54,1.08,slide)*(1.-smoothstep(.0,.22,v));
     float x=lip+(src.x-lip)*width;
     const float lipStart=1.,airEnd=${airEnd};
     pos=mounted(lane,vec2(x,min(s,lipStart)))+sink;
     float bend=smoothstep(.40,airEnd,s)*wet;
     pos.x+=bend*(water.x-mounted(lane,vec2(lip,1.)).x)
           +rect.z*neck*(1.-bend)*(.078*roll+.033*sin(4.*s+seed));
     if(s>lipStart){
       // Match the speed on both sides of the lip, even on tall screens.
       float fall=clamp((s-lipStart)/(airEnd-lipStart),0.,1.);
       float slope=min(1.6,(airEnd-lipStart)*rect.w/max(1.,water.y-pos.y));
       float drop=fall*mix(slope,1.,fall);
       float reach=clamp(.074*(water.y-pos.y),.052*rect.z,.19*rect.z);
       pos.x+=reach*drift(drop,seed);
       pos.y=mix(pos.y,water.y,drop);
       if(s>airEnd){
         float t=clamp((s-airEnd)/.69,0.,1.);
         pos=screenPoint(course(pool,delta,t,seed),cam)+vec2((x-lip)*rect.z,0.);
       }
     }
     local=grid;sheet=vec4(roll,s,wet,water.y-pos.y);
     if(uPaper==2){
       float d=max(0.,water.y-pos.y)/uScreen.y;
       float swell=sin(97.*d+9.*uProgress+.012*pos.x)+.37*sin(183.*d-11.*uProgress);
       pos.y=water.y+(.76*d+.0031*swell)*uScreen.y;
       pos.x+=uScreen.y*.005*(sin(140.*d+9.*uRain)+.36*sin(238.*d-21.*uRain));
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
   // The bright snow breaks into the carbon current just below the lip.
   // Lose the continuous paper edge first, then let a few fibres turn
   // with the plume, taking on the same blue-violet scattered light.
   float soaked=smoothstep(2.75,4.18,station+.36*study.y+.17*edge);
   float filaments=smoothstep(.18,.87,fibres+.46*study.x+.18*edge);
   alpha*=mix(1.,(.07+.27*filaments)*(1.-.65*shed),soaked);
   if(alpha<.004)discard;
   vec3 c=mix(photo,ink,wet);
   c=mix(c,vec3(.045,.086,.148)+vec3(.25,.32,.47)*snow,soaked);
   o=vec4(c*alpha,alpha);return;
 }
 float take=uOpacity;
 if(uPaper==1){
   vec2 size=uRects[lane].zw;
   vec2 margin=min(local,1.-local)*size;
   float edge=min(margin.x,margin.y);
   float damp=smoothstep(releaseAt[lane]-.009,releaseAt[lane]+.076,uProgress+.025*local.y);
   float width=clamp(.034*min(size.x,size.y),2.,5.);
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
 float lum=luminance(color);
 vec3 chess=mix(vec3(.026,.032,.038),vec3(.89,.88,.82),pearl);
 if(uPaper>=2){
   float roll=sheet.x,s=sheet.y,wet=sheet.z;
   // Let the emulsion develop into its own carbon or ivory before the
   // exposure stretches. A little of the donor colour stays in the neck.
   float tint=wet*(.35+.65*smoothstep(.31,1.26,s));
   float x=2.*local.x-1.,crossing=x+.23*(1.-x*x)*roll;
   float ridge=.5+.5*sin(6.*crossing+1.9*sin(8.*local.y+float(lane)));
   vec3 c=mix(color,chess*(.83+.26*lum),tint);
   c*=1.+wet*(.18*(ridge-.5)-.19*x*x);
   // A broad reflected strip and a fine opposite rim travel down each
   // curved stream. Widen highlights to a pixel in the thinnest threads.
   float pixel=clamp(fwidth(x),1./(uRects[lane].z*uPixelRatio),.36);
   float band=(crossing+.53)/(.094+pixel);
   float rim=(crossing-.81)/(.042+pixel);
   float gleam=sin(12.*crossing+3.1*roll+7.*s);
   float light=(.34*exp(-band*band)+.54*exp(-rim*rim))*(.82+.18*roll)
              +.11*pow(max(0.,gleam),6.)*(1.-smoothstep(.12,.36,pixel));
   float bead=1.-smoothstep(.0,.022,abs(uProgress-releaseAt[lane]-.082*(1.-local.y)+${headStart}));
   c+=vec3(1.,.89,.71)*(.17*bead*(.45+.55*ridge)+wet*light*.72);
   c+=vec3(.66,.84,.97)*wet*(.08*pow(ridge,5.)+.12*pow(abs(x),6.));
   float edge=smoothstep(0.,.032+pixel,1.-abs(x));
   float ends=smoothstep(0.,clamp(fwidth(local.y),.002,.10),min(local.y,1.-local.y));
   float coverage=mix(1.,edge*ends*(.71+.18*ridge+.11*abs(x)),wet);
   float fold=lane==mountain?ridgeCoverage(donor)*(1.-wet):0.;
   // Hand off at contact. The surface film carries the same pigment onward.
   float a=take*(1.-fold)*(1.-smoothstep(1.34,1.46,s))*coverage;
   if(uPaper==2){
     float d=sheet.w/uScreen.y;
     float calm=1.-smoothstep(-.018,.086,uProgress);
     a*=.23*smoothstep(-.146,-.074,uProgress)*smoothstep(0.,.025,d)*exp(-(7.-4.*calm)*max(d,0.))
       *(.76+.24*cos(202.*d+6.*uRain+.017*gl_FragCoord.x));
     c=mix(c,vec3(lum)*vec3(.96,.92,.88),.40*calm);
   }
   o=vec4(c*a,a);return;
 }
 float x=local.x,t=local.y;
 float support=smoothstep(0.,.15,sheet.x-t)*(1.-smoothstep(.0,.19,sheet.y-t));
 float pigment=mix(1.-smoothstep(.16,.65,lum),smoothstep(.20,.72,lum),pearl);
 float ridge=sin(6.*x+1.9*sin(14.*sheet.w+2.5*float(lane))+.75*sin(31.*sheet.w-2.*x)+sheet.z);
 float minor=sin(15.*x-7.*sheet.w+ridge);
 // The film diffuses fine grain. Keep broad tonal bands from the print
 // without stretching individual bright pixels into isolated white hairs.
 vec3 c=mix(color,chess*(.87+.18*lum),.83+.17*smoothstep(.0,.41,t));
 c*=1.+.13*ridge+.028*minor;
 c+=vec3(.108,.123,.121)*pow(max(0.,ridge),8.)*(.43+.57*pigment);
 float a=(1.-smoothstep(.58,1.,abs(x)))*support*mix(.50,.88,pigment);
 a*=.73*(1.-smoothstep(.75,1.,t))*(1.-smoothstep(${CAMERA.start},${CAMERA.end},uProgress));
 o=vec4(c*a,a);
}`;
