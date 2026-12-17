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
// The last high print holds its emulsion until the lower ones have
// started to drain. Those low tails clear before the camera dips.
const release=[.022,-.038,-.017,-.009,.003,-.023,.0885,-.015,-.004,-.002,.010,.034];
// More emulsion travels in each falling sheet. Its two ends use the
// same flight law, while the wetting front travels up the print more slowly.
export const POUR_WICK=.217;
const airEnd=1.35,nose=.053,headStart=.006,drag=1.8,wick=POUR_WICK,drawIn=2.2;
// A full grid row is shared by the surface and the submerged neck.
const mouthStation=.875;
export const POUR_TIMES=streams.map(([lane,id])=>{
  const force=(lane===6?36:23)+1.5*Math.sin(2.37*id),fall=airEnd-1-nose;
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
float viscosity(float seed){return .5+.5*sin(1.83*seed+1.);}
float beadCentre(float k,float count,float seed){
 return k==0.||k==count?k:k+.258*sin(1.82*(seed+2.16*k));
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
out vec4 endGap;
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
// A cubic approaches the inlet along its normal. Ease the bend on
// shallow reaches so the two banks never turn back past one another.
float throatSpeed(vec2 delta){
 return sign(delta.y)*min(.51,min(length(delta),1.68*abs(delta.y)));
}
vec2 course(vec2 start,vec2 delta,float t,float seed){
 float bow=(.49+.21*sin(seed))/(1.+abs(delta.x)*max(0.,uScreen.y/uScreen.x-1.));
 vec2 tangent=vec2(-delta.y,delta.x)*bow;
 vec2 arrival=vec2(0.,throatSpeed(delta));
 float mid=t*(1.-t);
 return start+delta*t+mid*(t*(delta-arrival)+(1.-t)*tangent);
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
// The same quadratic used for the impact clocks gives each material
// row's time in air. Distribute gravity over that whole fall. This
// lets the last hem float free of the paper with increasing velocity.
float hangingY(float v,float age,float force,float height,float gap,vec2 pool,vec2 lip,float sag,float cling){
 float b=1.-${drawIn}*(${airEnd}-1.-${nose});
 float slide=(sqrt(b*b+4.*${drawIn}*(${airEnd}-${nose}-v))-b)/(2.*${drawIn});
 float speed=${drag}*slide;
 float flight=(speed+sqrt(speed*speed+4.*force*slide))/(2.*force);
 float t=age/flight;
 // A late row can follow the waterline upward if projected as part
 // of the original gallery. Once released, aim at the point where
 // the falling bead will meet the advancing surface. Preserve the
 // impact position and the order of every pair of adjacent rows.
 float free=(1.-smoothstep(.23,.71,v))*smoothstep(.23,.394,uProgress+flight-age);
 float target=screenPoint(pool,waterCamera(uProgress+max(0.,flight-age))).y-lip.x;
 // The loaded jet puts tension on the receding upper edge almost
 // immediately. It picks up that momentum as it pulls off the paper.
 float draw=t*t+mix(1.08,.30,cling)*free*min(t,1.)*max(0.,1.-t)*smoothstep(0.,.17,t);
 // The wetting front reaches the upper edge before the whole tail
 // comes free. Drag the remaining rows down together as it rounds.
 float last=uProgress-releaseAt[lane]-${wick}+${headStart};
 float tow=mix(.44,.28,cling)*smoothstep(-.101,.072,last-.033*cling);
 // On shallow landscapes the approaching water may already lie just
 // under the rear row. Leave room for the drop to descend into it.
 tow*=mix(1.,smoothstep(-.67,.16,target/height),free);
 float start=(v-1.)*height*(1.-tow)+free*lip.y+sag*smoothstep(.43,1.,v);
 return mix(start,mix(gap,target+lip.y,free),draw);
}
void main(){
 endGap=vec4(0.);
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
   if(lane!=mountain)mouth.x+=(.021*uPose[lane].z+.006*sin(seed))*uScreen.x;
   float z=lane==mountain?.296:.35+.16*uPose[lane].z+.044*sin(.83*seed);
   if(lane==6||lane==11)z+=.135;
   // Leave room to fall on shallow landscape displays. Bring the
   // rear contact line a little closer so the banking lens cannot
   // carry it above the last released paint. Every pass uses this site.
   if(uPose[lane].z<0.)z+=.066*(1.-smoothstep(480.,660.,uScreen.y));
   vec2 pool=vec2(tankRayPoint(vec2(mouth.x/uScreen.x,.5),z,waterCamera(0.),uScreen.x/uScreen.y).x,z);
   vec2 water=screenPoint(pool,cam),delta=inlet.xy-pool;
   float stripe=rect.z*(stream.w-stream.z);
   float radius=max(5.,.126*stripe)*(.985+.064*cos(seed*1.3))*(1.06-.06*pearl);
   float lengthAtRest=screenPoint(pool,waterCamera(0.)).y-lipPos.y;
   float cling=viscosity(seed);
   float beads=cling>.35?2.:3.;
   if(uPaper==6){
     // A shallow ellipse around the physical contact point. The two
     // wavelets run on pour time and retrace their phase on reverse.
     local=(corner(gl_VertexID)*2.-1.)*vec2(1.,2.58);
     float wake=max(5.15*radius,.103*min(uScreen.x,uScreen.y))*(1.+.085*sin(seed));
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
     // Lift each bank of the stream from the water as the flight
     // breaks into beads. The front still arrives on the inlet clock.
     float tail=1.22*smoothstep(pour.w-.156,pour.w+.09,uProgress);
     float a=min(t/atLip,1.);
     float run=a*(1.+.43*a*(1.-a));
     // A current travelling away from the viewer has to stop in the
     // image plane before it can turn down into the submerged shaft.
     if(delta.y<=0.)run+=.57*(1.-a)*smoothstep(.81,1.,a);
     float fan=4.*run*(1.-run);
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
     float eddy=8.*t-24.*(uProgress-pour.y)+seed;
     float sway=sin(eddy+.48*fold)+.31*cos(1.9*eddy+across);
     float gather=smoothstep(.49,.89,a);
     float width=radius/uScreen.x*tankW(z,cam)/tankScale(cam);
     // The first charge drives a wider bow. Each following lobe then
     // sends a smaller compression along the film towards the same lip.
     float pulse=.5+.5*cos(6.283185*(1.-sy)*min(5.,beads)+.42*fold);
     float rush=exp(-18.*(reach-a)*(reach-a));
     float poolWidth=width*(1.82+1.06*smoothstep(.0,.047,uProgress-pour.y));
     float spread=mix(poolWidth,.037+.81*throat,run)+.077*fan*(1.+.25*fold);
     spread*=1.+fan*(.39*rush+.19*(pulse-.5)+.18*sin(eddy));
     spread+=swell*(.010+.005*sin(eddy+3.*across))*(1.-smoothstep(atLip,1.,t));
     vec2 bank=mix(side,vec2(1.,0.),gather);
     bank/=max(.6,length(bank));
     plane+=bank*(across*spread+.026*fan*sway)*smoothstep(.0,.12,plane.y);
     // Adjacent currents entrain one another between the two fixed
     // ends. The first turns under the snow, the next wraps the ivory
     // and carbon folds together, the last swings round the right inlet.
     // Ease the sideways turn out before the water goes down the shaft.
     // On the short returns a full turn right up to the mouth carries
     // the leading edge past its own inlet and doubles the film back.
     float free=fan*smoothstep(0.,.46,length(delta))*(1.-smoothstep(.56,.95,a));
     float rise=smoothstep(.085,.355,uProgress);
     float wake=7.4*uProgress;
     float left=whirl(plane,vec2(.095+.022*sin(wake),.398+.072*rise),
                      vec2(.14,.171),-free*(.13+.25*rise));
     float middle=whirl(plane,vec2(.368+.014*cos(wake),.417+.105*rise),
                        vec2(.152,.193),-free*(.12+.21*rise));
     float right=whirl(plane,vec2(.680+.037*rise,.397+.035*sin(wake-.8)),
                       vec2(.136,.181),free*(.11+.24*rise));
     float shear=free*max(middle,max(left,right));
     float intake=smoothstep(.36,.82,a)*(1.-smoothstep(.27,.43,length(delta)));
     plane.y=mix(plane.y,pool.y+run*delta.y,intake);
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
       float slope=max(0.,throatSpeed(delta))*.57*(1.-atLip)/atLip;
       slope*=cam.y/(cam.z*max(.001,span));
       float depth=span*plunge*mix(min(1.,slope),1.,plunge);
       vec2 bend=plumeFlowFrame(depth,id,params,aspect).xy-inlet.xy;
       vec2 xz=plane+bend;
       vec2 below=tankPoint(vec3(xz.x,depth,xz.y),cam,aspect).xy;
       pos=vec2(below.x,1.-below.y)*uScreen;
     }
     local=vec2(across,t);sheet=vec4(lead,tail,fold,shear);
     jet=vec4(.51*t-1.59*uProgress+.021*fold,.13*across+.035*sway,seed,eddy);
     beadPhase=vec2(uProgress-pour.y,pour.w-pour.y);
   }else{
     vec2 grid=sheetUV(${SNOW_COLUMNS},${SNOW_ROWS});
     // The two free ends bend faster than the stretched middle. Spend
     // more of the existing rows on their rounded heads and shoulders.
     grid.y+=.56*grid.y*(1.-grid.y)*(2.*grid.y-1.);
     float u=grid.x,v=grid.y;
     vec2 src=printUV(stream,u,v);
     donor=(src-.5)*crop(lane)+.5;
     // Capillary adhesion holds the outside corners longest. The front
     // opens in lobes, then draws level across the trailing shoulder.
     float side=2.*u-1.;
     float flute=.5+.5*sin(8.*side+.9*sin(13.*side+seed)+seed);
     float lag=(.017+.004*cos(1.61*seed))*side*side+.003*flute*abs(side);
     vec4 row=releaseRow(v,uProgress-onset,pour.x,lag);
     float slide=row.y,s=row.z,rate=row.w;
     float wet=smoothstep(0.,.056,slide);
     const float lipStart=1.,airEnd=${airEnd};
     float gap=max(1.,water.y-lipPos.y-sink.y);
     vec2 lipView=vec2(lipPos.y,-sink.y);
     // Pigment collects along the lower edge before the weight of the
     // pendant overcomes adhesion. The shoulder starts broad, gathering
     // around one low centre with a smaller fold to the side.
     float load=smoothstep(-.090,.024,uProgress-onset);
     float dome=exp(-4.6*side*side);
     float skirt=side-.61*sign(sin(seed+1.3));
     float lobe=.11+.84*dome+.27*exp(-31.*skirt*skirt)+.037*flute;
     float sag=min(.35*gap,2.65*radius)*load;
     float gather=load*smoothstep(.48,1.,v);
     float shoulder=.101+.011*sin(1.4*seed)+.004*sin(4.*side+seed);
     // Draw the top corners inward as the last pigment leaves the
     // frame. This turns the top edge into a convex, mobile shoulder
     // before the final charge is free of the glass.
     float last=uProgress-onset-${wick}+${headStart};
     float rollUp=smoothstep(-.096,.014,last);
     float neck=mix(.94*rollUp,1.,smoothstep(.0001,shoulder,slide));
     float x=mix(src.x,lip+side*(2.34*radius+1.)/rect.z,mix(.32*gather,1.,neck));
     float fall=hangingY(v,row.x,pour.x,rect.w,gap,pool,lipView,
                          sag*mix(lobe,1.,neck),cling);
     float slope=min(1.6,(airEnd-1.)*rect.w/gap);
     float along=clamp((s-1.)/(airEnd-1.),0.,1.);
     float stretch=s<=1.?rect.w:gap*(slope+2.*along*(1.-slope))/(airEnd-1.);
     vec2 mountedRow=mounted(lane,vec2(x,1.+min(0.,fall/rect.w)));
     pos=mountedRow+sink;
     // Follow the hanging mass while the print narrows. The bend is
     // one long arc, with both ends anchored. Let the leading drop
     // carry the last of the drift as it approaches its reflection.
     float travel=smoothstep(-.28*rect.w,gap,fall);
     float bow=4.*travel*(1.-travel);
     float tide=seed+2.3*v-6.5*(uProgress-onset)+1.92*travel;
     float curve=min(.71*radius,.061*gap)*sin(tide);
     float slack=.33*radius*sin(5.5*v+seed+1.92*travel);
     // The long divided falls draw together as the narrow films lose
     // their adhesion to the print. Leave the two channels distinct.
     float longFall=smoothstep(15.,44.,lengthAtRest/radius);
     float bowing=mix(.24,.72,longFall)*min(1.62*radius,.070*lengthAtRest);
     float arc=stream.w-stream.z<.75?.5-2.*stream.z:sin(seed);
     slack+=bowing*(arc+.67*sin(4.65*travel+seed+2.6*row.x));
     pos.x+=neck*(travel*(water.x-lipPos.x)+bow*(curve+slack));
     pos.y+=max(0.,fall)+neck*travel*(lipPos.y-mounted(lane,vec2(x,1.)).y);
     // Evaluate the actual axial distance from the two ends. A local
     // derivative would flatten the last bead as the stream accelerates.
     float top=hangingY(0.,max(0.,last),pour.x,rect.w,gap,pool,lipView,sag,cling);
     float nose=hangingY(1.,max(0.,last+${wick}),pour.x,rect.w,gap,pool,lipView,sag,cling);
     // A more cohesive exposure forms one elongated lobe and a
     // persistent neck. Runny pigment separates into two charges.
     float q=1.-beadCentre(beads-1.,beads,seed)/beads;
     float p=1.-beadCentre(1.,beads,seed)/beads;
     float first=hangingY(q,max(0.,last+${wick}*q),pour.x,rect.w,gap,pool,lipView,sag,cling);
     float next=hangingY(p,max(0.,last+${wick}*p),pour.x,rect.w,gap,pool,lipView,sag,cling);
     endGap=vec4(fall-top,nose-fall,fall-first,fall-next)/radius;
     jet=vec4(seed,radius,beads,rate*stretch/radius);
     beadPhase=vec2(longFall,load);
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
 // The last drops, the surface ribbons and the submerged folds share
 // the same projection from the instant the lens starts moving.
 gl_Position.xy=2.*umReceiver(.5+.5*gl_Position.xy)-1.;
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
in vec4 endGap;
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
 float foot=exp(-max(0.,sheet.w)/(.89*r))*smoothstep(1.23,${airEnd},s);
 float u=x*(2.34+1./r)/(1.+.64*foot),at=(1.-v)*count;
 float aa=clamp(.84/(r*uPixelRatio),.025,.52);
 float roll=sin(5.8*v+seed+.33*sin(8.*v-1.7*s));
 float twist=roll+.21*sin(8.*v-1.5*s+.57*seed);
 float height=clamp((s-.65)/.7,0.,1.);
 float pull=smoothstep(.028,.14,age);
 float release=uProgress-releaseAt[lane]-${wick}+${headStart};
 float drain=smoothstep(-.026,.118,release);
 float pulse=6.283185*at+.43*sin(3.7*at+seed);
 // The load concentrates in the falling bells. A streak of colour
 // along one shoulder stretches to a thread and pinches off between
 // them. Give the longer drops more space to round out in free fall.
 float slide=smoothstep(.018,.118,age+.023*beadPhase.x);
 float cling=viscosity(seed);
 float tension=cling*(1.-.43*beadPhase.x);
 float split=smoothstep(.028+.084*tension,.142+.153*tension,
                        age+.023*beadPhase.x+.014*cos(seed)+.025*drain);
 float stretch=1.+.32*sin(1.31*seed)+.66*cling+.12*beadPhase.x;
 float radius=mix(1.46,.38+.14*cling,slide)*(.98+.092*twist+.068*cos(pulse))*(1.-.29*drain);
 float tip=max(0.,endGap.y),top=max(0.,endGap.x);
 float lead=(1.29+.079*sin(seed))*(1.-.15*pull);
 float tail=mix(1.23,.84+.24*sin(2.51*seed),drain);
 float bottom=tip/(1.24+.11*pull),upper=top/(1.17+.46*drain+.32*beadPhase.x+.68*cling);
 // Surface tension narrows the trailing end of a drop. A little
 // of the donor's asymmetry survives until the surface takes it.
 float pear=.096*sin(seed+v*4.);
 u*=1.+.19*(1.-smoothstep(.0,1.22,upper))+pear*.37;
 float z=bottom-lead;
 float drop=lead;
 if(upper<bottom){z=tail-upper;drop=tail;}
 float edge=min(upper,bottom);
 vec2 head=vec2(u,z);
 float bulb=length(head)-drop;
 // The central charges hold a long, soft shoulder while attached.
 // In flight they relax towards the rounder shape of the leading drop.
 vec2 lower=vec2(u*(1.+.26*tanh(-endGap.w)),endGap.w/(1.90-.49*split+.36*beadPhase.x)/stretch);
 vec2 higher=vec2(u*(1.+.24*tanh(-endGap.z)),endGap.z/(1.77-.45*split+.33*beadPhase.x)/stretch);
 float weight=.88+.18*cos(1.31*seed);
 vec2 bead=count>2.5&&length(lower)/weight<length(higher)?lower/weight:higher;
 float swell=(1.04+.22*sin(2.04*seed))*smoothstep(.004,.086,age);
 float satellite=length(bead)-swell;
 float exposed=min(bulb,satellite);
 float raised=smoothstep(-.23,.23,bulb-satellite);
 vec2 bell=mix(head/drop,bead/max(.08,swell),raised);
 radius*=1.-.16*exp(-sq((edge-2.3*drop)/.74));
 float tube=length(vec2(u,max(0.,1.22*drop-edge)))-radius;
 // A retreating meniscus forms a cusp, then leaves two convex
 // surfaces. Keep the join smooth on both sides of separation.
 float neck=tube+split*(radius+.46);
 float fillet=.67-.52*split;
 float overlap=max(0.,fillet-abs(neck-exposed));
 float dist=min(neck,exposed)-.25*overlap*overlap/fillet;
 // Bound both ends by the leading hemisphere even when compression
 // pushes a second parcel right up against the first.
 float cap=1.-smoothstep(.04,.89,edge/drop);
 dist=max(dist,mix(-2.,bulb,cap));
 float roundness=mix(smoothstep(-fillet,fillet,neck-exposed),1.,cap);
 bell=mix(bell,head/drop,cap);
 vec2 face=mix(vec2(u/max(.12,radius*(1.-split)),.085*twist),bell,roundness);
 float blur=aa+min(.092,jet.w*.00021)*abs(face.y)*roundness;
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
 float bath=exp(-sq((n.y+.47)/.27));
 shine*=mix(1.,exp(-sq((n.y-.27)/.43)),roundness);
 rim*=1.-.67*roundness*abs(n.y);
 float longLight=exp(-sq((n.x+.51-.1*twist)/.39));
 float spark=exp(-sq((ray.x+.56)/.24)-sq((ray.y-.68)/.35));
 vec3 body=ink*(.60+.24*n.z-.16*n.x+.085*fold+.21*ply.y);
 body+=vec3(.11,.036,.025)*(.18+.76*fresnel)*(.62+.38*ray.x);
 body+=vec3(.29,.42,.55)*(.28*longLight+.047*fold+.18*ply.r)*(1.-pearl);
 body+=vec3(1.,.965,.90)*(.37*shine*(.77+.38*ply.b)+.67*spark+.079*fresnel);
 body+=vec3(.68,.86,.98)*(.33*rim+.14*roundness*bath);
 body*=1.+roundness*(.14*n.y-.032);
 body+=roundness*vec3(.52,.54,.55)*exp(-sq((n.x+.35)/.20)-sq((n.y-.45)/.22));
 return vec4(body,alpha);
}
// The bath rises just around the point of contact. A soft, shallow
// crest falls back into the dimple before the next bead arrives.
vec4 splash(vec2 q,float t,float radius,float seed,float scale){
 if(t<=0.||t>=1.)return vec4(0.);
 float life=4.*t*(1.-t);
 float aa=.92/(radius*uPixelRatio*scale);
 vec2 p=vec2(q.x,.235*q.y)/scale;
 if(p.y>.18+aa || p.y<-.21-aa || abs(p.x)>.76+aa)return vec4(0.);
 float kick=life*(1.14-.63*t);
 float width=.82*jet.w+(.23+.33*jet.w)*t;
 float u=(p.x-.042*kick*jet.x)/width;
 float wave=sin(4.2*u+seed-1.6*t);
 float side=abs(u);
 float dome=sqrt(max(0.,1.-u*u));
 float height=(.052+.22*jet.w)*kick*(.74+.17*wave+.25*side);
 float base=.155*width*dome;
 float crest=p.y+height-base;
 float shoulder=(side-1.)*width;
 float lip=abs(crest)+max(0.,shoulder);
 float wall=max(-crest,max(p.y-base,shoulder));
 float body=(1.-smoothstep(-aa,.011+aa,wall))*life*(.56+.19*dome);
 float shine=exp(-sq(lip/(.009+.78*aa)))*(.43+.21*wave)*life;
 float roll=exp(-sq((side-.82)/(.089+aa/width)));
 shine+=body*(.21*roll+.085*dome);
 vec3 ink=mix(vec3(.031,.055,.083),vec3(.82,.80,.73),pearl);
 ink*=.79+.17*wave;
 float a=max(shine,body);
 vec3 light=mix(vec3(.65,.79,.89),vec3(.99,.93,.81),.31+.63*pearl);
 return vec4(ink*(a-shine)+light*shine,a)*sqrt(scale);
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
   // Dye and snow disperse through the same wet neck. Break the last
   // narrow strip of paper into softer fibres inside the dark column.
   float neck=smoothstep(1.83,2.39,station)*(1.-smoothstep(3.90,4.65,station));
   alpha*=1.-neck*smoothstep(.273,.426,uProgress)*(.93-.14*filaments);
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
   float damp=smoothstep(-.103,-.066,uProgress-releaseAt[lane]-${wick}*(1.-local.y));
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
   float dip=1.-smoothstep(${CAMERA.start},${CAMERA.end},uProgress);
   vec4 splashDye=splash(q,age/(.089+.013*sin(seed)),sheet.z,seed,1.);
   if(sheet.w>0.){
     splashDye=splash(q,sheet.w/(.047+.013*cos(seed)),sheet.z,seed+1.8,.67+.15*sin(seed));
   }else if(beadPhase.y>0.){
     float broken=smoothstep(-.155,-.059,sheet.w);
     float turn=seed+2.16*beadPhase.y;
     float impulse=.74+.24*sin(1.67*turn);
     vec4 echo=splash(q,beadPhase.x/impulse,sheet.z,turn,.46+.27*impulse+.09*broken);
     splashDye+=echo*(.24+.16*broken)*(1.-splashDye.a);
   }
   splashDye*=dip*(1.-.37*smoothstep(.31,.45,uProgress));
   // The crest only rises a little above the pool. Restrict the expensive
   // meniscus and wave evaluation to their footprint on the water.
   if(dot(q,q)>1.05){o=splashDye;return;}
   float r=length(q),theta=atan(q.y,q.x+.000001);
   float wrinkle=.012*sin(7.*theta+seed-15.*age)+.009*sin(13.*theta+seed);
   r+=wrinkle*smoothstep(.0,.24,r);
   float glint=.5+.5*sin(5.*theta+2.*sin(3.*theta+seed)+age*19.);
   float reach=.65*jet.w+age*(4.97+.80*sin(seed));
   float aa=1./(sheet.z*uPixelRatio);
   float wet=smoothstep(0.,.012,age)*(1.-smoothstep(.0,.092,sheet.w))*dip;
   float supply=1.-smoothstep(-.14,.044,sheet.w);
   // A concave contact line surrounds the incoming column. The far edge
   // reflects the red darkroom and the near side picks up the cooler bath.
   vec2 axis=vec2(dot(q,jet.xy),dot(q,vec2(-jet.y,jet.x)));
   float width=jet.w*(1.22+.78*smoothstep(.0,.042,age)+.46*jet.z)*(.56+.44*supply)
               +.026*sin(4.*theta+seed-23.*age)+.034;
   float meniscus=length(vec2(axis.x-.17*max(axis.x,0.),axis.y))-width+wrinkle;
   float rim=exp(-sq(meniscus/(.014+aa)));
   float film=1.-smoothstep(-.058-aa,aa,meniscus);
   float basin=exp(-sq((r-jet.w*(.81+.55*jet.z))/(.042+.26*jet.w)))*(.59+.41*jet.z);
   float silver=smoothstep(-.28,.48,sin(theta+.54));
   vec3 sky=mix(vec3(.54,.23,.17),vec3(.69,.88,.99),silver);
   vec3 tone=textureLod(uPhoto,atlasUV(lane,donor),0.).rgb;
   vec3 pool=mix(vec3(.027,.038,.059),vec3(.89,.88,.82),pearl);
   pool=mix(tone,pool*(.85+.19*luminance(tone)),.79);
   pool*=.88+.12*sin(58.*meniscus+3.*theta+seed)-.44*basin;
   pool=mix(pool,sky,clamp(rim*(.36+.63*glint)+basin*silver*.78,0.,1.));
   float fill=wet*clamp(.46*film+.38*rim+.23*basin,0.,1.)*(.58+.42*jet.z);
   // Fold the expanding stain around the core. Each new impact lights
   // the interior of the preceding one, as the perimeter dissolves.
   vec2 whorl=axis*(1.32-.35*r);
   float pressure=3.3*age;
   float turn=1.63*pressure/(.69+dot(whorl,whorl));
   whorl=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*whorl;
   vec3 cloud=texture(uVeinFolds,.39*whorl+seed-.21*pressure).rgb-.5;
   vec3 smoke=texture(uVeinFolds,.58*whorl+.134*cloud.gb+seed).rgb-.5;
   float flower=r-.37*cloud.g-.19*smoke.b;
   float halo=1.-smoothstep(.22,.71,flower-.31*smoothstep(0.,.192,age));
   float milk=clamp(.61+.84*cloud.r+.69*smoke.g,.0,1.);
   float spreading=wet*halo*milk*(.72+.23*jet.z)*(1.-smoothstep(.75,1.,r));
   vec3 foam=mix(vec3(.032,.048,.070),vec3(.85,.86,.80),pearl);
   foam=mix(foam,tone,.20)*(.66+.57*milk);
   pool=mix(pool,foam,spreading/(spreading+fill+.0001));
   fill+=spreading*(1.-fill);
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
   o=splashDye+dye*(1.-splashDye.a);return;
 }
 vec3 color=texture(uPhoto,atlasUV(lane,donor)).rgb;
 float lum=luminance(color);
 vec3 chess=mix(vec3(.026,.032,.038),vec3(.89,.88,.82),pearl);
 if(uPaper>=2){
   float s=sheet.y,wet=sheet.z;
   // Let the emulsion develop into its own carbon or ivory before the
   // exposure stretches. A little of the donor colour stays in the neck.
   float tint=wet*(.18+.60*smoothstep(.63,1.31,s));
   float x=2.*local.x-1.;
   vec3 c=mix(color,chess*(.83+.26*lum),tint);
   float pixel=clamp(fwidth(x),1./(uRects[lane].z*uPixelRatio),.36);
   float tuck=smoothstep(.0,.041,sheet.x)*x*x*(.057+.023*sin(5.*x+jet.x));
   float ends=smoothstep(0.,clamp(fwidth(local.y),.002,.10),min(local.y-tuck,1.-local.y));
   float margin=sheet.w+.23*jet.y*max(0.,1.-sq(2.24*x))*smoothstep(1.29,${airEnd},s);
   if(margin<=-.95)discard;
   // Small dark and silver filaments travel ahead of the draining edge.
   // Sample in donor space so even a stopped or reversed print keeps its
   // own branching edge, with the darkest grains taking longer to lift.
   float root=donor.x*uRects[lane].z;
   float vein=.5+.26*sin(.37*root+1.2*sin(.16*root))+.19*sin(1.23*root+2.*lum);
   float age=uProgress-releaseAt[lane]-${wick}*(1.-local.y)+${headStart};
   if(age>0.)age=sheet.x;
   float bleed=smoothstep(-.012,.048,age+.012*(vein-.42)+.014*(lum-.5));
   c=mix(c,chess*(.87+.18*lum),bleed*(1.-wet)*(.36+.33*vein));
   float bead=1.-smoothstep(.0,.013,abs(age+.014*(vein-.47)));
   c+=vec3(1.,.92,.81)*(.23*bead*(.12+.88*vein)+wet*(.11*pow(max(0.,vein),5.)+.12*pow(abs(x),6.)));
   float edge=smoothstep(0.,.032+pixel,1.-abs(x));
   float coverage=mix(1.,edge*ends,wet);
   // The rolled hem reflects the skylight while still attached to
   // the photograph. Turn its normal into that of the falling bead.
   float hem=beadPhase.y;
   float y=(1.-local.y)*uRects[lane].w/jet.y;
   float shoulder=hem*exp(-1.9*y);
   float lip=exp(-sq((y-.24)/.117));
   float sheen=exp(-sq((x+.23+.082*sin(jet.x))/.113));
   c*=1.-.32*shoulder;
   c+=vec3(.93,.91,.86)*hem*(.36*lip+.47*sheen*exp(-.81*y));
   float rollUp=smoothstep(-.105,.019,uProgress-releaseAt[lane]-${wick}+${headStart});
   float drain=mix(rollUp,1.,smoothstep(.007,.054,age));
   if(drain>0.){
     float drawn=smoothstep(.51,1.36,s);
     float infused=smoothstep(.076,.19,age);
     float settled=.27+.36*drawn+.19*infused;
     vec3 marbled=mix(color,chess*(.77+.34*lum),settled);
     vec4 dye=liquid(x,local.y,s,age,marbled,lum);
     c=mix(c,dye.rgb,drain);
     // Move the boundary inward. Crossfading alpha would briefly
     // leave both the straight edge of the paper and its wet contour.
     float peel=smoothstep(.012,.86,drain);
     float shrink=smoothstep(.0,.29,.88-abs(x)+.41-.98*peel);
     float corner=smoothstep(-.01,.02,local.y+.21*(1.-rollUp)-.17*x*x*rollUp);
     coverage=mix(coverage*shrink*corner,dye.a,peel);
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
 float oil=.49+.11*ridge+.052*grain+.52*study.g+.34*detail.r;
 float film=smoothstep(.17,.78,oil+.095*pigment);
 float rim=exp(-sq((abs(crease)-.71)/(.024+.54*px)));
 float glint=clamp(.35+.78*study.b+.18*ridge+.13*grain+.60*detail.b,0.,1.);
 vec3 c=mix(color,chess*(.85+.20*lum),.90+.10*smoothstep(.0,.48,t));
 c*=.51+.33*film+.19*study.g+.064*grain;
 vec3 sheen=.69+.16*cos(vec3(.1,2.18,4.25)+6.*oil+2.*roll);
 c+=sheen*(.054+.13*rim+.21*glint*glint);
 c+=vec3(.89,.94,.99)*.15*pow(glint,5.);
 // The carbon edge catches a turning ribbon of cool reflected light,
 // strongest where the slower skirt is drawn out around an eddy.
 float filament=exp(-sq((crease-.29*roll-.15*detail.g)/(.082+.32*px)));
 c+=vec3(.17,.26,.32)*(1.-pearl)*sheet.w*(.59*filament+.38*rim+.10*glint);
 // Counter-rolling skirts disperse before the next charges pass.
 // A soft cloud overtakes its own denser core along the longer runs.
 float clock=beadPhase.x/beadPhase.y;
 float wave=sin(6.1*t-9.*clock+jet.z+2.3*study.r);
 float edge=flank+.15*wave+.39*detail.g;
 float feather=(1.-smoothstep(.14,1.08,abs(edge)))*(1.-smoothstep(.60,1.,abs(x)));
 float plume=clamp(.5+.34*wave+.91*study.g+.53*detail.y,0.,1.);
 float load=1.-smoothstep(.25,.93,clock-.36*t);
 c=mix(c,mix(vec3(.026,.059,.089),vec3(.79,.81,.76),pearl)*(.53+.49*plume),.47);
 // As a sheet turns edge-on, filter both the rolled edge and the short
 // loop of the current behind it. Either axis can become subpixel.
 float footprint=max(fwidth(x),4.*fwidth(t));
 float a=feather*support*(.19+.47*film+.37*plume)*(1.-smoothstep(.062,.28,footprint));
 a*=load*(.56+.39*plume)+.12;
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
