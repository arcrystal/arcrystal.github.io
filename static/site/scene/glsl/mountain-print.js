import { INK_RECEIVER_LENS } from './ink-pigment-resolve.js';
import { RIDGE_DONOR, RIDGE_PATH, RIDGE_ROWS, RIDGE_COLUMNS } from './ink-ridge.js';
import { CAMERA, PLUMES, TANK_GLSL } from '../ink-tank.js';
import { precipitationAt } from '../ink-material-clock.js';
import { MOUNTAIN, PHOTO_ROUTES } from '../../mountain-print.js';

// Neighbouring grids exactly tile an exposure until the emulsion separates.
// Each one keeps its original donor UV all the way to its own impact site.
const streams=PHOTO_ROUTES.flatMap((ids,i)=>ids.map((id,k)=>[i,id,k/ids.length,(k+1)/ids.length]));
// Print numbers alternate between drying lines. Paint from a rear print
// must pass behind the paper and falling ink of every nearer line.
const backToFront=rows=>streams.map((_,i)=>i).sort((a,b)=>streams[a][0]%rows-streams[b][0]%rows);
// Near and distant prints take turns releasing. For each pour, solve the
// airborne path at its rounded nose. Its contact starts the first wave and
// the surface current, which reaches the inlet on the submerged clock.
const release=[.036,-.038,.012,-.009,.003,-.023,.052,-.015,.041,.024,.067,.055];
// More emulsion travels in each falling sheet. Its two ends use the
// same flight law, while the wetting front travels up the print more slowly.
export const POUR_WICK=.217;
const airEnd=1.35,nose=.053,headStart=.006,drag=1.8,wick=POUR_WICK,drawIn=2.2;
// A full grid row is shared by the surface and the submerged neck.
const mouthStation=.875;
export const POUR_TIMES=streams.map(([lane,id])=>{
  const force=23+1.5*Math.sin(2.37*id),fall=airEnd-1-nose;
  // Solve the same quadratic for both ends of a jet. The very last
  // row has one extra sheet length to travel, shortened by the draw-in.
  const arrival=d=>release[lane]-headStart+(drag*d+Math.sqrt((drag*d)**2+4*force*d))/(2*force);
  const b=1-drawIn*fall;
  const contact=arrival(fall),finish=wick+arrival((Math.sqrt(b*b+4*drawIn*(1+fall))-b)/(2*drawIn));
  return {id,force,contact,rain:precipitationAt(contact),finish};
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
float beadCentre(float k,float count,float seed){
 return k==0.||k==count?k:k+.142*sin(1.82*(seed+2.16*k));
}
`;
// Put more of the mesh along the fall, where the longest arcs occur.
export const SNOW_COLUMNS=24, SNOW_ROWS=96;
export const MELT_COLUMNS=16, MELT_ROWS=80;

export const PRINT_VERTEX=/* glsl */`#version 300 es
precision highp float;
precision highp int;
${field}
${TANK_GLSL}
${INK_RECEIVER_LENS}
uniform int uPaper;
uniform sampler2D uSurfaceRipples;
out vec2 local,donor;
out vec4 sheet,jet;
flat out int lane;
flat out float pearl;
flat out vec2 beadPhase;
const int streamCount=${streams.length};
const int landscape[streamCount]=int[streamCount](${backToFront(2)});
const int portrait[streamCount]=int[streamCount](${backToFront(3)});
const vec4 streams[streamCount]=vec4[streamCount](${vectors(streams)});
const vec4 pours[streamCount]=vec4[streamCount](${vectors(POUR_TIMES.map(p=>[p.force,p.contact,p.rain,p.finish]))});
const vec4 inlets[streamCount]=vec4[streamCount](${vectors(PLUMES.map(p=>[p.x,p.z,p.hit,p.white]))});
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
// On portrait screens the end prints cross nearly the entire bath.
// Bank away from the back wall before the film runs out of water.
vec2 course(vec2 start,vec2 delta,float t,float seed){
 float curl=(.19+.088*sin(seed))*(1.+.4*cos(4.*t+seed));
 // At phone aspect ratios a wide arc in X can run past its target in Z.
 // Shorten the bow across those long, almost horizontal reaches.
 curl/=1.+abs(delta.x)*max(0.,uScreen.y/uScreen.x-1.);
 vec2 p=start+t*delta,bow=sin(3.14159*t)*curl*vec2(-delta.y,delta.x);
 float limit=min(0.,bow.y)/max(.055,p.y-.10);
 bow.y*=inversesqrt(1.+limit*limit);
 // All currents arrive normal to the lip. This also prevents the
 // outer bank doubling back over the neck on long diagonal runs.
 vec2 approach=start+delta-vec2(0.,(1.-t)*sign(delta.y)*min(.51,length(delta)));
 return mix(p+bow,approach,smoothstep(.42,1.,t));
}
// A finite core turns both edges of every film that reaches it. In the
// slower skirt the same turn draws a long curl out of the neighbouring
// pigment. Work in the plane of the water, before the perspective divide.
float whirl(inout vec2 point,vec2 centre,vec2 reach,float angle){
 vec2 d=(point-centre)/reach;
 float weight=exp(-dot(d,d));
 float turn=angle*weight,c=cos(turn),s=sin(turn);
 point+=reach*(mat2(c,s,-s,c)*d-d);
 return weight;
}
${RIDGE_PATH}
vec2 printUV(vec4 stream,float u,float v){
 float divide=.5+.088*sin(5.*v+stream.x)+.028*cos(13.*v+stream.x);
 float x=mix(stream.z==.5?divide:0.,stream.w==.5?divide:1.,u);
 return vec2(x,v);
}
// Each stripe has its own age and draw-in. The last component is the
// derivative along the donor, used both in flight and at the meniscus.
vec4 releaseRow(float v,float clock,float force,float lag){
 float elapsed=clock-${wick}*(1.-v)+${headStart};
 // Keep the uneven front on the paper. Once the stream has stretched
 // clear, the whole cross section falls at the same speed.
 float h=clamp((elapsed-.012)/.073,0.,1.);
 float delay=lag*(1.-h*h*(3.-2.*h));
 float age=max(0.,elapsed-delay*v);
 float gradient=${wick}-delay+${wick}*v*lag*6.*h*(1.-h)/.073;
 float slide=force*age*age/(1.+${drag}*age);
 float pull=1./(1.+${drawIn}*slide);
 float s=1.-(1.-v)*pull+slide+${nose}*smoothstep(.0,.14,slide);
 float ramp=clamp(slide/.14,0.,1.);
 float speed=force*age*(2.+${drag}*age)/pow(1.+${drag}*age,2.);
 float rate=pull+gradient*speed*(1.+(1.-v)*${drawIn}*pull*pull+${nose}*6.*ramp*(1.-ramp)/.14);
 return vec4(age,slide,s,rate);
}
// Invert the falling sheet at the waterline. A bead, its reflection,
// the splash and the surface streak retain the same donor row in reverse.
float contactRow(float progress,float onset,vec4 pour){
 float v=1.-clamp((progress-pour.y)/(pour.w-pour.y),0.,1.);
 for(int j=0;j<3;j++){
   vec4 row=releaseRow(v,progress-onset,pour.x,0.);
   v=clamp(v+(${airEnd}-row.z)/row.w,0.,1.);
 }
 return v;
}
void main(){
 vec4 cam=waterCamera(uProgress);
 vec2 sink=vec2(0.,(.60-cam.x-.5*cam.y-.105*cam.w)*uScreen.y);
 vec2 origin=uPrint.xy+sink;
 vec2 pos;sheet=vec4(0);jet=vec4(0);donor=vec2(0);lane=0;pearl=0.;beadPhase=vec2(0.);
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
     float together=smoothstep(-.026,.085,uProgress)*(1.-smoothstep(1.,2.,station));
     pos.x=mix(pos.x,origin.x+uPrint.z*(.25+.022*local.x),together);
   }
   // The submerged snow breaks into translucent fibres. Let the film
   // relinquish its opaque depth as it soaks through, so neighbouring
   // tendrils can pass through the gaps without a cutout of the print.
   float barrier=1.-smoothstep(3.15,4.35,station);
   sheet=vec4(local.x,station,image.z*barrier,cam.w);
 }else if(uPaper==1){
   lane=gl_InstanceID;
   local=corner(gl_VertexID);
   local+=(2.*local-1.)*24./uRects[lane].zw;
   pos=mounted(lane,local)+sink;
 }else{
   bool surface=uPaper==0;
   int index=uPaper==6?gl_InstanceID:gl_InstanceID/(surface?${MELT_ROWS}:${SNOW_ROWS});
   int streamID=uScreen.x<uScreen.y?portrait[index]:landscape[index];
   vec4 stream=streams[streamID],inlet=inlets[int(stream.y)];
   lane=int(stream.x);pearl=inlet.w;
   vec4 pour=pours[streamID];
   bool wetPass=surface||uPaper==6;
   if(wetPass?uProgress<=pour.y:uProgress>pour.w+.001){
     gl_Position=vec4(3.,3.,0.,1.);return;
   }
   float seed=stream.y*2.37,onset=releaseAt[lane];
   vec4 rect=uRects[lane];
   float lip=mix(stream.z,stream.w,.5+.093*sin(seed));
   vec2 lipPos=mounted(lane,vec2(lip,1.)),mouth=lipPos;
   // The back row flows around the shoulders of the nearer prints.
   if(lane!=mountain)mouth.x+=(.039*uPose[lane].z+.011*sin(seed))*uScreen.x;
   float z=lane==mountain?.296:.30+.06*uPose[lane].z+.044*sin(.83*seed);
   vec2 pool=vec2(tankRayPoint(vec2(mouth.x/uScreen.x,.5),z,waterCamera(0.),uScreen.x/uScreen.y).x,z);
   vec2 water=screenPoint(pool,cam),delta=inlet.xy-pool;
   float stripe=rect.z*(stream.w-stream.z);
   float radius=max(3.35,.082*stripe)*(.985+.074*cos(seed*1.3))*(1.09-.09*pearl);
   float lengthAtRest=screenPoint(pool,waterCamera(0.)).y-lipPos.y;
   float beads=floor(clamp(2.75+.17*lengthAtRest/radius,5.,10.));
   if(uPaper==6){
     // A shallow ellipse around the physical contact point. The two
     // wavelets run on pour time and retrace their phase on reverse.
     local=corner(gl_VertexID)*2.-1.;
     float wake=max(4.8*radius,.092*min(uScreen.x,uScreen.y))*(1.+.085*sin(seed));
     pos=water+local*wake*vec2(1.,.235);
     sheet=vec4(uProgress-pour.y,seed,wake,uProgress-pour.w);
     vec2 run=screenPoint(course(pool,delta,.12,seed),cam)-water;
     jet.xy=normalize(run*vec2(1.,1./.235)+vec2(.001));
     float v=contactRow(uProgress,onset,pour);
     donor=(printUV(stream,.5,v)-.5)*crop(lane)+.5;
     float at=(1.-v)*beads;
     // The interval between consecutive bulges drives the rise and
     // collapse of a smaller crown. It starts when that bulge reaches
     // the pool and clears before the next one lands.
     float k=floor(at+.5);
     if(at<beadCentre(k,beads,seed))k-=1.;
     k=clamp(k,0.,beads-1.);
     float prev=beadCentre(k,beads,seed),next=beadCentre(k+1.,beads,seed);
     float hit=min(at-prev,next-at);
     jet.z=exp(-15.*hit*hit)*(1.-smoothstep(.0,.012,sheet.w));
     beadPhase=vec2((at-prev)/(next-prev),k);
     jet.w=radius/wake;
   }else if(surface){
     vec2 grid=sheetUV(${MELT_COLUMNS},${MELT_ROWS});
     // The final grid rows bend through the waterline into the actual
     // volume. Reach its centre exactly as the corresponding jet is born.
     const float atLip=${mouthStation};
     float t=grid.y,across=grid.x*2.-1.;
     float reach=clamp((uRain-pour.z)/(inlet.z-pour.z),0.,1.4);
     // Ease towards the inlet, then carry the incoming velocity
     // through it as the submerged neck becomes visible.
     float lead=atLip*(reach+.35*min(1.,reach)*(1.-reach));
     float tail=1.22*smoothstep(pour.w,pour.w+.165,uProgress);
     float a=min(t/atLip,1.);
     float run=a*(1.+.43*a*(1.-a)),fan=4.*run*(1.-run);
     // Flow away from the strike with a short delay. The leading tip
     // and the last trace both run off the edge of the same donor UV.
     float sy=contactRow(uProgress-.112*run,onset,pour);
     donor=(printUV(stream,grid.x,sy)-.5)*crop(lane)+.5;
     float fold=.68*sin(15.*sy+seed+.72*across+10.*t)+.32*sin(31.*sy-1.5*across);
     vec2 plane=course(pool,delta,run,seed);
     vec2 tangent=course(pool,delta,run+.01,seed)-course(pool,delta,run-.01,seed);
     vec2 side=normalize(vec2(-tangent.y,tangent.x)+.000001)*sign(.0001-delta.y);
     // Let the two banks wrap around the submerged shaft instead of
     // collapsing to a point when the film arrives almost side-on.
     float aspect=uScreen.x/uScreen.y;
     int id=int(stream.y);
     float throat=inkJetSize[id].y/max(1.,aspect);
     float swell=smoothstep(.72,.96,a);
     float eddy=9.*t-28.*(uProgress-pour.y)+seed;
     float sway=sin(eddy+.48*fold)+.31*cos(1.9*eddy+across);
     float gather=smoothstep(.55,.97,a);
     float width=radius/uScreen.x*tankW(z,cam)/(1.+.22*(1.-cam.w));
     float poolWidth=width*(1.7+.93*smoothstep(.0,.075,uProgress-pour.y));
     float spread=mix(poolWidth,.013+.47*throat,run)+.047*fan*(1.+.18*fold);
     spread+=swell*(.010+.005*sin(eddy+3.*across))*(1.-smoothstep(atLip,1.,t));
     vec2 bank=mix(side,vec2(1.,0.),gather);
     bank/=max(.6,length(bank));
     plane+=bank*(across*spread+.008*fan*sway)*smoothstep(.0,.12,plane.y);
     // Adjacent currents entrain one another between the two fixed
     // ends. The first turns under the snow, the next wraps the ivory
     // and carbon folds together, the last swings round the right inlet.
     float free=fan*min(1.,length(delta)/.39);
     float rise=smoothstep(.085,.39,uProgress);
     float wake=13.*uProgress;
     float left=whirl(plane,vec2(.095+.022*sin(wake),.398+.072*rise),
                      vec2(.107,.136),-free*(.38+1.46*rise));
     float middle=whirl(plane,vec2(.368+.014*cos(wake),.417+.105*rise),
                        vec2(.124,.175),-free*(.38+1.84*rise));
     float right=whirl(plane,vec2(.680+.037*rise,.397+.035*sin(wake-.8)),
                       vec2(.113,.146),free*(.31+1.53*rise));
     float shear=free*max(middle,max(left,right));
     pos=screenPoint(plane,cam);
     vec4 waves=textureLod(uSurfaceRipples,vec2(pos.x/uScreen.x,1.-pos.y/uScreen.y),0.);
     pos+=fan*uScreen.y*(vec2(waves.r-waves.g,waves.b-waves.a)*.012
       +vec2(.0009*sin(94.*plane.y+9.*uRain),.0008*cos(84.*plane.x-6.*uRain)));
     if(t>atLip){
       float plunge=(t-atLip)/(1.-atLip);
       vec4 params=plumeFlowParams(id,uRain,aspect);
       // Inherit the approach speed where the current rolls towards
       // the camera, then accelerate down the axis of the real plume.
       float span=min(.096,params.z);
       float slope=min(.51,length(delta))*.57*(1.-atLip)/atLip;
       slope*=max(0.,sign(delta.y))*cam.y/(cam.z*max(.001,span));
       float depth=span*plunge*mix(min(1.,slope),1.,plunge);
       vec2 bend=plumeBendAt(id,depth,false,params,aspect).xy/vec2(max(1.,aspect),1.);
       vec2 xz=plane+bend;
       vec2 below=tankPoint(vec3(xz.x,depth,xz.y),cam,aspect).xy;
       pos=vec2(below.x,1.-below.y)*uScreen;
     }
     local=vec2(across,t);sheet=vec4(lead,tail,fold,shear);
     jet=vec4(.54*t-1.48*uProgress+.030*fold,.108*across+.029*sway,seed,eddy);
   }else{
     vec2 grid=sheetUV(${SNOW_COLUMNS},${SNOW_ROWS});
     float u=grid.x,v=grid.y;
     vec2 src=printUV(stream,u,v);
     donor=(src-.5)*crop(lane)+.5;
     // Capillary adhesion holds the outside corners longest. The front
     // opens in lobes, then draws level across the trailing shoulder.
     float side=2.*u-1.;
     float flute=.5+.5*sin(8.*side+.9*sin(13.*side+seed)+seed);
     float lag=(.022+.006*cos(1.61*seed))*side*side+.018*flute*abs(side);
     vec4 row=releaseRow(v,uProgress-onset,pour.x,lag);
     float slide=row.y,s=row.z,rate=row.w;
     float wet=smoothstep(0.,.051,slide);
     float roll=sin(8.*v+seed)+.38*sin(17.*v+seed)+.34*sin(10.*s+seed);
     float shoulder=.082+.014*sin(1.4*seed)+.009*sin(7.*side+seed);
     float neck=smoothstep(.001,shoulder,slide);
     float x=mix(src.x,lip+side*(2.34*radius+1.)/rect.z,neck);
     const float lipStart=1.,airEnd=${airEnd};
     pos=mounted(lane,vec2(x,min(s,lipStart)))+sink;
     // Turn gradually across the sheet, then keep lateral speed as
     // gravity accelerates the jet. Match slope at the outlet.
     float turn=min(1.,s);
     float travel=(.5*turn*turn+max(0.,s-1.))/(airEnd-.5);
     // Fade the twist out at the landing so that every width and tilt
     // strikes the very same centre as its reflected wake.
     pos.x+=wet*travel*(water.x-lipPos.x)+radius*neck*(1.-travel)*.81*roll;
     pos.y+=neck*travel*(lipPos.y-mounted(lane,vec2(x,1.)).y);
     float gap=max(1.,water.y-lipPos.y-sink.y);
     float stretch=rect.w;
     if(s>lipStart){
       // Match the speed on both sides of the lip, even on tall screens.
       // Extend the last triangle through the contact plane and clip in
       // the fragment pass. Clamping the vertex itself loses the final
       // few pixels on every crossing, especially on tall screens.
       float fall=(s-lipStart)/(airEnd-lipStart);
       float slope=min(1.6,(airEnd-lipStart)*rect.w/gap);
       float drop=fall*mix(slope,1.,min(1.,fall))+max(0.,fall-1.)*(1.-slope);
       stretch=gap*(slope+2.*min(1.,fall)*(1.-slope))/(airEnd-lipStart);
       pos.y=mix(pos.y,water.y,drop);
     }
     // A shoulder drawn out of the print travels down the suspended
     // length. Give both ends zero lateral velocity. Where a print
     // divides, its two ribbons lean together then pass one another.
     float reach=clamp(1.-(water.y-pos.y)/(gap+.28*rect.w),0.,1.);
     float loose=4.*reach*(1.-reach);
     float swing=4.3*reach-29.*uProgress+seed;
     float drift=sin(swing)+.26*cos(2.1*swing+.73*seed);
     float bend=min(1.23*radius,.116*gap)*drift;
     // A common cross-current catches the longer falls together.
     // Their different weights put the lighter tendrils a little ahead.
     float crossflow=17.*lipPos.x/uScreen.x+2.8*reach-23.*uProgress;
     bend+=min(.066*gap,2.6*radius)*sin(crossflow+.58*pearl);
     if(stream.w-stream.z<.75 && lane!=mountain){
       int hand=stream.z==0.?1:-1;
       vec4 other=streams[streamID+hand];
       float lip2=mix(other.z,other.w,.5+.093*sin(2.37*other.y));
       float join=.5+.5*cos(2.8*reach-37.*(uProgress-onset)+2.1*stream.x);
       float separation=(lip2-lip)*rect.z;
       bend+=separation*(.07+.60*join)*min(1.,.54*gap/abs(separation));
     }
     pos.x+=neck*loose*loose*bend;
     jet=vec4(seed,radius,beads,rate*stretch/radius);
     local=grid;sheet=vec4(row.x,s,wet,water.y-pos.y);
     // During the lift, the lower row passes in front of the future
     // waterline. Only clip the falling ink once it has left the paper.
     if(uPaper==3 && s<=lipStart)sheet.w=max(1.,sheet.w);
     if(uPaper==2){
       float d=max(0.,water.y-pos.y)/uScreen.y;
       float swell=sin(97.*d+9.*uProgress+.012*pos.x)+.37*sin(183.*d-11.*uProgress);
       pos.y=water.y+(.76*d+.0031*swell)*uScreen.y;
       pos.x+=uScreen.y*.0031*(sin(86.*d+9.*uRain)+.37*sin(162.*d-21.*uRain));
     }
   }
 }
 gl_Position=vec4(pos/uScreen*vec2(2.,-2.)+vec2(-1.,1.),uPaper==5?1.-2.*sheet.z:0.,1.);
 if(uPaper==5)gl_Position.xy=2.*umReceiver(.5+.5*gl_Position.xy)-1.;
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
in vec4 sheet,jet;
flat in int lane;
flat in float pearl;
flat in vec2 beadPhase;
out vec4 o;
float sq(float x){return x*x;}
// A glossy curtain contracts into a column, flanked by strands of
// emulsion drawn from the same print. Undulations travel with the paint.
// Thin necks open between lobes only as their supply runs out.
vec4 liquid(float x,float v,float s,float age,vec3 ink,float lum){
 float seed=jet.x,r=jet.y,count=jet.z;
 // As the foot spreads, the vertical highlight curves onto the basin.
 float foot=exp(-max(0.,sheet.w)/(.62*r))*smoothstep(1.26,${airEnd},s);
 float u=x*(2.34+1./r)/(1.+.58*foot),at=(1.-v)*count;
 float k=floor(at+.5),phase=seed+2.16*k;
 float spacing=jet.w/count,down=smoothstep(.87,1.35,s);
 float top=v*jet.w,tip=(1.-v)*jet.w;
 float aa=clamp(.84/(r*uPixelRatio),.025,.52);
 float variation=sin(phase+1.61*sin(3.7*phase));
 float lobes=6.283185*at+.86*sin(3.7*at+seed);
 float wave=.5+.5*cos(lobes);
 float twist=sin(10.*v+seed+.73*sin(15.*v-3.*s));
 float height=clamp((s-.65)/.7,0.,1.);
 float pull=smoothstep(.05,.159,age);
 float thin=smoothstep(.52,.97,1.-v+.10*down+.077*sin(seed+7.*v));
 float pinch=smoothstep(.094,.185,age)*(.18+.93*thin);
 float core=1.27-.62*pull+.17*twist+.119*sin(lobes*.67+seed)+.17*wave;
 core*=1.-.32*thin;
 core*=1.-pinch*(1.70-.52*wave);
 // A compact leading drop cushions the lip, the rear folds back
 // into the last pearl. Both have a rounded cap at the true ends.
 float stretch=1.06+.16*sin(seed+.71*k)+.35*(1.-pull);
 float size=min(.73+.18*variation,.312*spacing/stretch);
 float z=(at-beadCentre(k,count,seed))*spacing/stretch;
 if(k==0.){size=min(1.11,.23*spacing/stretch);z=tip/stretch-size;}
 if(k==count){size=min(.81,.23*spacing/stretch);z=top/stretch-size;}
 float radius=max(.015,core);
 float bulb=length(vec2(u,z))-size;
 float edge=min(tip,top);
 float tube=length(vec2(u,max(0.,radius-edge)))-core;
 float join=max(0.,.43-abs(bulb-tube));
 float dist=min(tube,bulb)-join*join/.43*.25;
 float roundness=smoothstep(-.43,.43,tube-bulb);
 vec2 face=mix(vec2(u,max(0.,radius-edge)*sign(top-tip))/radius,
               vec2(u,z/stretch)/max(.015,size),roundness);
 // A subsidiary rivulet separates from one shoulder. Its pulse travels
 // with the donor row, narrow at the saddle and full near its returning
 // lip. The thinning tail breaks the smaller strand first.
 float hand=cos(1.07*seed)<0.?-1.:1.;
 float lobe=sin(10.*v-4.8*s+seed+.48*twist);
 float fork=smoothstep(.74,1.11,s)*(1.-smoothstep(1.15,1.346,s));
 float branch=hand*(.54+(.95+.32*lobe)*fork+.15*twist);
 float lip=.23+.065*cos(1.6*lobes)+.064*twist+.084*lobe;
 lip-=.57*smoothstep(.094,.185,age)*(.14+thin)*(1.-.28*wave);
 float vein=length(vec2(u-branch,max(0.,.19-min(top,tip-1.64))))-lip;
 float strand=smoothstep(-.12,.12,dist-vein);
 face=mix(face,vec2((u-branch)/max(.05,lip),.23*twist),strand);
 float bridge=max(0.,.21-abs(dist-vein));
 dist=min(vein,dist)-bridge*bridge/.84;
 // The smooth union above must not flatten either free end of
 // the jet. Cap both by the same rounded profile as the last lobe.
 float cap=mix(1.04,.81,smoothstep(.0,.5,v));
 float endDistance=length(vec2(u,max(0.,cap-edge/1.21)))-cap;
 dist=max(dist,mix(-2.,endDistance,1.-smoothstep(.36,1.07,edge)));
 float blur=aa+min(.17,jet.w*.00045)*abs(face.y)*roundness;
 float alpha=1.-smoothstep(-blur,blur,dist);
 // Draw out fine lines of the original image in a wet film. A long
 // reflection of the safelight and a cool rim turn with the neck.
 vec2 chart=vec2(.30*face.x+.062*twist,.58*v+.086*height)+vec2(.19,.37)*seed;
 vec3 ply=texture(uVeinFolds,chart).rgb-.5;
 float fold=sin(8.*face.x+2.*twist+4.*ply.r+.37*sin(13.*v));
 vec2 slope=face+.093*ply.xy+.061*vec2(fold,twist+.73*(lum-.5))+foot*vec2(0.,.54);
 vec3 n=normalize(vec3(slope,sqrt(max(.015,1.-dot(slope,slope)))));
 vec3 ray=reflect(vec3(0.,0.,-1.),n);
 float fresnel=pow(max(0.,1.-n.z),2.5);
 float shine=exp(-sq((n.x+.39-.16*ray.y)/(.128+.42*aa)));
 float rim=exp(-sq((n.x-.78)/(.073+.36*aa)));
 float longLight=exp(-sq((n.x+.51-.1*twist)/.39));
 float spark=exp(-sq((ray.x+.56)/.24)-sq((ray.y-.68)/.35));
 vec3 body=ink*(.71+.18*n.z-.17*n.x+.069*fold+.16*ply.y);
 body+=vec3(.11,.036,.025)*(.18+.76*fresnel)*(.62+.38*ray.x);
 body+=vec3(.29,.42,.55)*(.28*longLight+.047*fold+.18*ply.r)*(1.-pearl);
 body+=vec3(1.,.965,.90)*(.42*shine*(.77+.38*ply.b)+.78*spark+.093*fresnel);
 body+=vec3(.68,.86,.98)*(.39*rim+.11*roundness*smoothstep(.42,.86,-ray.y));
 return vec4(body,alpha);
}
// A short ejected crown and satellite drops share the jet's contact time.
// The last bead releases a smaller, sharper echo in the same depression.
vec4 splash(vec2 q,float t,float radius,float seed,float scale){
 if(t<=0.||t>=1.)return vec4(0.);
 float life=4.*t*(1.-t);
 float aa=1./(radius*uPixelRatio*scale);
 vec2 p=vec2(q.x,.235*q.y)/scale;
 float arc=.68*jet.w+(.25+.52*jet.w)*t;
 float u=p.x/arc;
 float lift=(.04+.33*jet.w)*life*(.69+.46*cos(9.*u+seed)+.26*sin(15.*u-seed));
 float face=sqrt(max(0.,1.-u*u));
 float y=p.y+lift-.22*arc*face;
 float lip=abs(y)+.78*max(0.,abs(p.x)-arc);
 float shine=exp(-sq(lip/(.008+aa)))*(.56+.27*sin(7.*u+seed))*life;
 float body=(1.-smoothstep(.0,.031+aa,lip))*life;
 body=max(body,(1.-smoothstep(.0,.014+aa,max(-y,p.y-.042*face)))*face*life);
 for(int i=0;i<4;i++){
   float side=i%2==0?-1.:1.;
   float turn=seed+side*2.5+float(i)*1.8;
   vec2 pearlPos=vec2(side*(.68*jet.w+(.39+.148*sin(turn))*t),
                      .054*t-(.151+.064*cos(turn))*life);
   float drop=length((p-pearlPos)*vec2(1.,.74+.26*life));
   float size=.014+.009*cos(1.7*turn);
   shine+=.82*(1.-smoothstep(size*.56,size+aa,drop))*sqrt(life);
 }
 vec3 ink=mix(vec3(.07,.05,.043),vec3(.66,.65,.60),pearl);
 shine=min(1.,shine);
 float a=max(shine,.78*body);
 return vec4(ink*(a-shine)+vec3(.96,.88,.79)*shine,a)*scale;
}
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
   // As this pour breaks into drops, its lighter seam diffuses in the
   // carbon. Recover the filament where it rolls onto the pool.
   alpha*=1.-.93*smoothstep(.197,.29,uProgress)*(1.-smoothstep(1.83,2.16,station));
   // The bright snow breaks into the carbon current just below the lip.
   // Lose the continuous paper edge first, then let a few fibres turn
   // with the plume, taking on the same blue-violet scattered light.
   float soaked=smoothstep(2.75,4.18,station+.36*study.y+.17*edge);
   float filaments=smoothstep(.18,.87,fibres+.46*study.x+.18*edge);
   alpha*=mix(1.,(.07+.27*filaments)*(1.-.65*shed),soaked);
   // Once spread across the bath, snow mixes with carbon. Match the
   // darkening reflection as the camera crosses that same waterline.
   float film=smoothstep(1.75,2.28,station)*(1.-smoothstep(2.86,3.42,station));
   alpha*=1.-film*(.43+.36*sheet.w);
   if(alpha<.004)discard;
   vec3 c=mix(photo,ink,wet);
   c=mix(c,vec3(.045,.086,.148)+vec3(.25,.32,.47)*snow,max(soaked,film));
   o=vec4(c*alpha,alpha);return;
 }
 float take=uOpacity;
 if(uPaper==1){
   vec2 size=uRects[lane].zw;
   vec2 margin=min(local,1.-local)*size;
   float edge=min(margin.x,margin.y);
   float damp=smoothstep(-.027,.013,uProgress-releaseAt[lane]-${wick}*(1.-local.y));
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
   float wrinkle=.012*sin(7.*theta+seed-15.*age)+.009*sin(13.*theta+seed);
   r+=wrinkle*smoothstep(.0,.24,r);
   float glint=.5+.5*sin(5.*theta+2.*sin(3.*theta+seed)+age*19.);
   float reach=.65*jet.w+age*(4.1+.7*sin(seed));
   float aa=1./(sheet.z*uPixelRatio);
   float dip=1.-smoothstep(${CAMERA.start},${CAMERA.end},uProgress);
   float wet=smoothstep(0.,.012,age)*(1.-smoothstep(.0,.092,sheet.w))*dip;
   float supply=1.-smoothstep(-.14,.044,sheet.w);
   // A concave contact line surrounds the incoming column. The far edge
   // reflects the red darkroom and the near side picks up the cooler bath.
   vec2 axis=vec2(dot(q,jet.xy),dot(q,vec2(-jet.y,jet.x)));
   float width=jet.w*(1.17+.74*smoothstep(.0,.057,age)+.43*jet.z)*(.56+.44*supply)
               +.026*sin(4.*theta+seed-23.*age)+.034;
   float meniscus=length(vec2(axis.x-.17*max(axis.x,0.),axis.y))-width+wrinkle;
   float rim=exp(-sq(meniscus/(.014+aa)));
   float film=1.-smoothstep(-.058-aa,aa,meniscus);
   float basin=exp(-sq((r-jet.w*(.71+.46*jet.z))/(.037+.24*jet.w)))*(.59+.41*jet.z);
   float silver=smoothstep(-.28,.48,sin(theta+.54));
   vec3 sky=mix(vec3(.54,.23,.17),vec3(.69,.88,.99),silver);
   vec3 tone=texture(uPhoto,atlasUV(lane,donor)).rgb;
   vec3 pool=mix(vec3(.027,.038,.059),vec3(.89,.88,.82),pearl);
   pool=mix(tone,pool*(.85+.19*luminance(tone)),.94);
   pool*=.88+.12*sin(58.*meniscus+3.*theta+seed)-.44*basin;
   pool=mix(pool,sky,clamp(rim*(.36+.63*glint)+basin*silver*.78,0.,1.));
   float fill=wet*clamp(.82*film+.83*rim+.30*basin,0.,1.);
   // A bright crest and the darker trough immediately behind it travel
   // together. The second wavelet trails the initial impact.
   vec2 rings=r-vec2(reach,reach*.83-.22);
   vec2 spread=vec2(.023+aa+.018*r,.027+aa);
   vec2 light=exp(-rings*rings/(spread*spread));
   vec2 dark=exp(-sq(1./.045)*(rings+.052)*(rings+.052));
   float fade=(1.-smoothstep(.35,.99,r))*smoothstep(.0,.018,age)*dip;
   float crest=dot(light,vec2(1.,.54))*(.13+.59*glint*glint)*fade;
   float shade=dot(dark,vec2(.37,.21))*fade;
   vec4 ripple=vec4(sky*crest,crest+shade);
   vec4 dye=vec4(pool*fill,fill)+ripple*(1.-fill);
   vec4 splashDye=splash(q,age/(.068+.013*sin(seed)),sheet.z,seed,1.);
   if(sheet.w>0.){
     splashDye=splash(q,sheet.w/(.053+.009*cos(seed)),sheet.z,seed+1.8,.68);
   }else if(beadPhase.y>0.){
     float broken=smoothstep(-.155,-.059,sheet.w);
     float turn=seed+2.16*beadPhase.y;
     vec4 echo=splash(q,1.17*beadPhase.x,sheet.z,turn,.41+.31*broken);
     splashDye+=echo*(.29+.71*broken)*(1.-splashDye.a);
   }
   splashDye*=dip;
   o=splashDye+dye*(1.-splashDye.a);return;
 }
 vec3 color=texture(uPhoto,atlasUV(lane,donor)).rgb;
 float lum=luminance(color);
 vec3 chess=mix(vec3(.026,.032,.038),vec3(.89,.88,.82),pearl);
 if(uPaper>=2){
   float s=sheet.y,wet=sheet.z;
   // Let the emulsion develop into its own carbon or ivory before the
   // exposure stretches. A little of the donor colour stays in the neck.
   float tint=wet*(.27+.73*smoothstep(.63,1.31,s));
   float x=2.*local.x-1.;
   vec3 c=mix(color,chess*(.83+.26*lum),tint);
   float pixel=clamp(fwidth(x),1./(uRects[lane].z*uPixelRatio),.36);
   float ends=smoothstep(0.,clamp(fwidth(local.y),.002,.10),min(local.y,1.-local.y));
   float margin=sheet.w+.23*jet.y*max(0.,1.-sq(2.24*x))*smoothstep(1.29,${airEnd},s);
   if(margin<=-.95)discard;
   // Small dark and silver filaments travel ahead of the draining edge.
   // Sample in donor space so even a stopped or reversed print keeps its
   // own branching edge, with the darkest grains taking longer to lift.
   float root=donor.x*uRects[lane].z;
   float vein=.5+.27*sin(.86*root+1.9*sin(.29*root))+.23*sin(2.8*root+3.*lum);
   float age=uProgress-releaseAt[lane]-${wick}*(1.-local.y)+${headStart};
   if(age>0.)age=sheet.x;
   float bleed=smoothstep(-.024,.035,age+.019*(vein-.42)+.017*(lum-.5));
   c=mix(c,chess*(.87+.18*lum),bleed*(1.-wet)*(.42+.46*vein));
   float bead=1.-smoothstep(.0,.013,abs(age+.014*(vein-.47)));
   c+=vec3(1.,.92,.81)*(.23*bead*(.12+.88*vein)+wet*(.11*pow(max(0.,vein),5.)+.12*pow(abs(x),6.)));
   float edge=smoothstep(0.,.032+pixel,1.-abs(x));
   float coverage=mix(1.,edge*ends,wet);
   float drain=smoothstep(.023,.071,age);
   if(drain>0.){
     float drawn=smoothstep(.47,1.30,s);
     vec3 marbled=mix(color,chess*(.85+.19*lum),.49+.45*drawn);
     vec4 dye=liquid(x,local.y,s,age,marbled,lum);
     c=mix(c,dye.rgb,drain);
     coverage=mix(coverage,dye.a,drain);
   }
   float fold=lane==mountain?ridgeCoverage(donor)*(1.-wet):0.;
   // Hand off at contact. The surface film carries the same pigment onward.
   float foot=smoothstep(1.24,${airEnd},s);
   float a=take*(1.-fold)*smoothstep(-.95,.95+.53*jet.y*foot,margin)*coverage;
   if(uPaper==2){
     float d=sheet.w/uScreen.y;
     float calm=1.-smoothstep(-.018,.086,uProgress);
     a*=.31*smoothstep(-.146,-.074,uProgress)*smoothstep(-.002,.014,d)*exp(-(7.-4.*calm)*max(d,0.))
       *(.76+.24*cos(202.*d+6.*uRain+.017*gl_FragCoord.x));
     c=mix(c,vec3(lum)*vec3(.96,.92,.88),.40*calm);
   }
   o=vec4(c*a,a);return;
 }
 float x=local.x,t=local.y;
 float support=smoothstep(0.,.087,sheet.x-t)*(1.-smoothstep(.0,.18,sheet.y-t));
 // The pool feeds a rounded tongue. Soften the upstream edge as
 // the last bead rolls across it, even on nearly horizontal paths.
 support*=smoothstep(-.025,.065,t-.033*x*x);
 float pigment=mix(1.-smoothstep(.16,.65,lum),smoothstep(.20,.72,lum),pearl);
 // A surface film stretches into nested laminae. Bend the fine contours
 // with the broad fold before shading, so silk and its reflections travel
 // together. Their colour shifts only where the skin is thin.
 vec3 study=texture(uVeinFolds,jet.xy+jet.z).rgb-.5;
 float roll=sin(jet.w+.55*sin(8.*x+jet.z));
 float flank=x+.12*sheet.z+.09*roll+.21*study.g;
 vec2 weave=vec2(.81*jet.x+.031*study.r,.27*flank+.04*study.b)+jet.z;
 vec3 detail=texture(uVeinFolds,weave).rgb-.5;
 // Two adjacent shear layers roll up the return. The warped centreline
 // leaves transparent pockets between the leading fold and its wake.
 float drift=jet.w+2.*study.r;
 float crease=flank+.061*sin(10.*flank+drift)+.10*detail.g+.16*study.r;
 // Narrow folds of pigment slip over and under one another. The
 // translucent gaps show the other print's own texture below.
 float curl=sheet.w*sin(11.*flank+drift+2.4*detail.g);
 crease+=.105*curl;
 float px=fwidth(crease);
 float grain=sin(34.*crease+.94*roll+jet.z)*(1.-smoothstep(.026,.118,px));
 float ridge=sin(13.*crease+.62*sheet.z+jet.z);
 float oil=.49+.14*ridge+.068*grain+.63*study.g+.42*detail.r;
 float film=smoothstep(.17,.78,oil+.095*pigment);
 float rim=exp(-sq((abs(crease)-.71)/(.024+.54*px)));
 float glint=clamp(.35+.78*study.b+.18*ridge+.13*grain+.60*detail.b,0.,1.);
 vec3 c=mix(color,chess*(.85+.20*lum),.90+.10*smoothstep(.0,.48,t));
 c*=.51+.33*film+.19*study.g+.064*grain;
 vec3 sheen=.69+.16*cos(vec3(.1,2.18,4.25)+6.*oil+2.*roll);
 c+=sheen*(.066+.21*rim+.33*glint*glint);
 c+=vec3(.89,.94,.99)*.36*pow(glint,5.);
 // The carbon edge catches a turning ribbon of cool reflected light,
 // strongest where the slower skirt is drawn out around an eddy.
 float filament=exp(-sq((crease-.29*roll-.15*detail.g)/(.082+.32*px)));
 c+=vec3(.17,.26,.32)*(1.-pearl)*sheet.w*(.59*filament+.38*rim+.10*glint);
 float feather=(1.-smoothstep(.36,.97,abs(flank)))*(1.-smoothstep(.65,1.,abs(x)));
 float a=feather*support*(.27+.65*film+.12*rim)*(1.-smoothstep(.19,.97,fwidth(x)));
 a*=1.-.63*smoothstep(.08,.87,curl);
 // Give the descending neck its natural colour and let the 3D
 // scatter take over before the last row, even on a held frame.
 float drain=smoothstep(.68,.965,t);
 vec3 dye=mix(vec3(.025,.052,.093),vec3(.80,.83,.79),pearl);
 c=mix(c,dye*(.65+.4*oil)+vec3(.10,.15,.19)*glint,drain);
 a*=1.-smoothstep(${mouthStation}-.046,1.,t+.14*x*x);
 a*=(1.-smoothstep(${CAMERA.start},${CAMERA.end},uProgress));
 o=vec4(c*a,a);
}`;
