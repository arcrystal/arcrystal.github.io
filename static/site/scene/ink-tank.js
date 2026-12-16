import { INK_CLEAR } from '../lerp.js';
// Tank coordinates are horizontal position, distance below the free surface,
// and distance from the back of the bath towards the camera. Screen Y points up.
export const smooth=(a,b,t)=>{const u=Math.max(0,Math.min(1,(t-a)/(b-a)));return u*u*(3-2*u);};
export const mix=(a,b,t)=>a+(b-a)*t;
// Start tracking the pigment while the last threads still link the prints
// to their reflections, before the surface becomes the moving foreground.
export const CAMERA={start:.34,end:.565,above:[.30,.60,.76,0],below:[.947,.112,1.05,1]};
// Keep the free surface in place. Once the last mist has condensed the
// camera and board descend together, carrying the ceiling above the frame.
export const CLEAR=INK_CLEAR;
export const SINK=Object.freeze({start:1.025,rest:1.146,travel:.72});
export const descentAt=P=>smooth(SINK.start,SINK.rest,P);
const tiltTakeup=.10, perspective=.66;
const pitchAt=level=>{
  const u=Math.max(0,Math.min(1,level/tiltTakeup));
  return level<tiltTakeup?tiltTakeup*u*u*(2-u):level;
};
export const tankLevel=P=>smooth(CAMERA.start,CAMERA.end,P);
export function tankCamera(P){
  const level=tankLevel(P),pitch=pitchAt(level);
  const view=CAMERA.above.map((v,i)=>mix(v,CAMERA.below[i],i===0?level:pitch));
  view[0]+=SINK.travel*descentAt(P);
  return view;
}
const submergedPerspective=.46;
function cameraDistance(z,view){return 1+mix(perspective,submergedPerspective,view[3])*(1-z);}
export function projectTank(x,d,z,view,aspect){
  const w=cameraDistance(z,view),shear=(z-.5)*.072*view[3]/Math.max(1,aspect);
  return [.5+((x-.5)*(1+.22*(1-view[3]))+shear)/w,
    view[0]+view[1]*.5-(view[1]*z+d*view[2])/w,.22+.60*z-.13*d];
}
// At fixed screen coordinates every inverse ray is an affine function of z.
// The mask, volume renderer, airborne drops and tile paths share it.
export function tankRayPoint(uv,z,view,aspect){
  const w=cameraDistance(z,view),shear=(z-.5)*.072*view[3]/Math.max(1,aspect);
  return [.5+((uv[0]-.5)*w-shear)/(1+.22*(1-view[3])),
    ((view[0]+.5*view[1]-uv[1])*w-view[1]*z)/view[2],z];
}
export function waterXZ(x,y,view,aspect){
  const f=Math.max(0,Math.min(1,(view[0]+.5*view[1]-y)/view[1]));
  const k=mix(perspective,submergedPerspective,view[3]),z=f*(1+k)/(1+k*f);
  return [tankRayPoint([x,y],z,view,aspect)[0],z];
}
export const CARRIER_CAMERA=CAMERA.below;
export function carrierPoint(x,d,z,aspect){const p=projectTank(x,d,z,CARRIER_CAMERA,aspect);return [p[0],p[1]];}
export function carrierDepth(cy,z){return tankRayPoint([.5,cy],z,CARRIER_CAMERA,1)[1];}
export const TANK_GLSL=`
float tankDescent(float P){return smoothstep(${SINK.start},${SINK.rest},P);}
float tankK(vec4 cam){return mix(${perspective},${submergedPerspective},cam.w);}
float tankW(float z,vec4 cam){return 1.+tankK(cam)*(1.-z);}
vec3 tankPoint(vec3 p,vec4 cam,float aspect){
  float w=tankW(p.z,cam),shear=(p.z-.5)*.072*cam.w/max(1.,aspect);
  return vec3(.5+((p.x-.5)*(1.+.22*(1.-cam.w))+shear)/w,
    cam.x+cam.y*.5-(cam.y*p.z+p.y*cam.z)/w,.22+.60*p.z-.13*p.y);
}
vec3 tankRayPoint(vec2 uv,float z,vec4 cam,float aspect){
  float w=tankW(z,cam),shear=(z-.5)*.072*cam.w/max(1.,aspect);
  return vec3(.5+((uv.x-.5)*w-shear)/(1.+.22*(1.-cam.w)),
    ((cam.x+.5*cam.y-uv.y)*w-cam.y*z)/cam.z,z);
}
vec2 waterXZ(vec2 uv,vec4 cam,float aspect){
  float fraction=clamp((cam.x+.5*cam.y-uv.y)/cam.y,0.,1.);
  float k=tankK(cam),z=fraction*(1.+k)/(1.+k*fraction);
  return tankRayPoint(uv,z,cam,aspect).xz;
}
const vec4 CARRIER_CAM=vec4(${CAMERA.below.map(v=>v.toFixed(4))});
float carrierDepth(float cy,float z){return tankRayPoint(vec2(.5,cy),z,CARRIER_CAM,1.).y;}
vec3 carrierFromScreen(vec2 uv,float z,vec4 cam,float aspect){
  vec3 p=tankRayPoint(uv,z,cam,aspect);
  return vec3(tankPoint(p,CARRIER_CAM,aspect).xy,p.y);
}
vec4 waterCamera(float P){
  const vec4 above=vec4(${CAMERA.above.map(v=>v.toFixed(4))}),below=vec4(${CAMERA.below.map(v=>v.toFixed(4))});
  float level=smoothstep(${CAMERA.start},${CAMERA.end},P);
  float u=clamp(level/${tiltTakeup},0.,1.);
  float pitch=level<${tiltTakeup}?${tiltTakeup}*u*u*(2.-u):level;
  vec4 view=mix(above,below,pitch);
  view.x=mix(above.x,below.x,level)+${SINK.travel}*tankDescent(P);
  return view;
}
`;
export function seeded(seed){
  return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
}
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));

function dropVolume(radius){
  const metres=.085,wetting=.81,density=1140,tension=.045,gravity=9.81;
  const volume=4*Math.PI*radius**3/3;
  const outletRadius=density*gravity*volume*metres**3/(2*Math.PI*tension*wetting);
  return {volume,outletRadius};
}
// Screen compositions in the submerged reference camera. Near leads sit in
// the gaps between midwater columns and the smaller distant silhouettes.
const columns=[
  [.225,.800,1], [.755,.786,6], [.520,.760,3], [.410,.737,2],
  [.087,.560,0], [.615,.507,4], [.882,.550,7], [.302,.485,1],
  [.686,.460,5], [.946,.443,7], [.144,.160,2], [.814,.205,5],
  [.350,.095,4], [.556,.225,3], [.455,.182,6], [.054,.128,0],
];
export const PLUME_COUNT=columns.length;
function precipitation(){
  const rng=seeded(17715),drops=[];
  for(let round=0;round<8;round++){
    for(let i=0;i<PLUME_COUNT;i++){
      const [screenX,anchorZ,file]=columns[i],depthBand=i<4?'front':i<10?'middle':'back';
      const at=tankRayPoint([screenX,.95],anchorZ,CAMERA.below,1.5),source=drops[i];
      // Each later splash lands at its own point around the inlet before
      // its pigment is drawn into the narrower submerged feed.
      const spread=depthBand==='front'?1:depthBand==='middle'?.86:.36;
      const phase=2.4*round+i*1.94+.36*rng(),r=round?spread*(.025+.056*rng()):0;
      const z=clamp(anchorZ+1.45*r*Math.sin(phase),.035,.83);
      const range=cameraDistance(z,CAMERA.above)/1.22;
      const x=clamp(at[0]+r*Math.cos(phase),.5-.46*range,.5+.46*range);
      // Two neighbouring filter pores service each column, recoiling between
      // releases. Their slightly different impact locations remain in 3-D.
      const id=drops.length,parent=id%32,pore=drops[parent],white=i%2,pool=i%8;
      const nozzleZ=pore?.nozzleZ??clamp(z+.032*(rng()-.5),.015,.89);
      const nozzleX=pore?.nozzleX??(x+.028*(rng()-.5));
      const lip=.998+.005*rng(),ceiling=(lip-projectTank(nozzleX,0,nozzleZ,CAMERA.above,1)[1])*cameraDistance(nozzleZ,CAMERA.above)/CAMERA.above[2];
      // A wider stream from each print supplies ~48% more liquid. Scale
      // every feed equally so each owner's share of the jet is unchanged.
      const span=.049*Math.sqrt(ceiling/.94),ordinary=1.14*(.0205+.0016*Math.sin(i*2.5));
      const radius=ordinary*(round?1+.035*Math.sin(round*2.2+i):1.15);
      const detach=round?source.detach+(.045+.002*Math.sin(i))*round+.060*(round/7)**3+.005*(rng()-.5):.076+((i*7)%16)*.0076+.003*rng();
      const plunge=source?.plunge??(depthBand==='front'?.86+.08*rng():depthBand==='middle'?.67+.12*rng():.47+.10*rng());
      drops.push({id,parent,plume:i,round,lead:round===0,file,white,pool,depthBand,ordinaryRadius:ordinary,
        x,z,nozzleX,nozzleZ,rootX:nozzleX,rootZ:nozzleZ,ceiling,gather:Math.max(0,detach-(round?.030:.068)),detach,span,hit:detach+span,
        radius,...dropVolume(radius),seed:rng()*Math.PI*2,plunge,bulk:(.072+.048*plunge)*(round?.82:1)});
    }
  }
  return drops;
}
export const PRECIPITATION=precipitation();
export const PLUMES=PRECIPITATION.slice(0,PLUME_COUNT);
export const DROPS=PRECIPITATION.slice(0,32);

// Stagger penetration independently of the distance from the camera. The
// two deep jets turn towards each other below a much slower central eddy.
// In between, a narrow fast feed threads the gap behind the nearer pair.
const reaches=[1.29,1.17,.82,1.09, 1.34,.78,1.41,1.22,1.75,1.04, 1.88,2.04,1.32,.81,1.90,1.47];
const plungeDistance=p=>reaches[p.id]*p.plunge;
const entrainment=p=>.149+.024*Math.sin(3.7*p.seed+1.4*p.id);
const opening=p=>.208+.052*Math.sin(2.1*p.seed-p.id);
// A starting jet loses downward momentum as it entrains water. The head
// keeps settling slowly while its rolled skirt expands in the cross-plane.
export function plumeLength(plume,P){
  // Ease the age of the penetrating jet. Fading in the distance itself
  // stores up a second burst of speed a few frames after each impact.
  const age=Math.max(0,P-plume.hit),run=age*(-Math.expm1(-age/.034));
  return plungeDistance(plume)*(.51*(-Math.expm1(-run/entrainment(plume)))+.16*run);
}
const portraitWidth=.57, portraitAspect=.46, fullAspect=.96;
export function plumeWidth(plume,aspect=1){
  // Let the deeper jets spread farther into the gaps beside the pair.
  const width=plume.depthBand==='front'?.056:plume.depthBand==='middle'?.034:.027;
  const framing=mix(portraitWidth,1,smooth(portraitAspect,fullAspect,aspect));
  return framing*width*(plume.id===2?.70:plume.id===3?.62:1)*(1+.095*Math.cos(plume.seed));
}
export const PLUME_MIN_ASPECT=.70;
export const PLUME_CAP_GAIN=4.05;
export function plumeCapRadius(plume,P,aspect=1){
  const age=Math.max(0,P-plume.hit),u=clamp(age/.075,0,1);
  const release=u*u*u*(10+u*(-15+6*u));
  return plumeWidth(plume,aspect)*release*(.82+(PLUME_CAP_GAIN-.82)*(-Math.expm1(-age/opening(plume))));
}
// Opposing layers of water bend each shaft in an S. A zero-speed inlet
// keeps it on the print. The exact derivative steers the advancing lip.
const current=PLUMES.map(p=>{
  const near=p.id<2,side=p.id===0?1:-1;
  return [near?.145*side:.135*Math.cos(p.seed),.085*Math.sin(p.seed),
    near?-.036*side:.113*Math.sin(2.73*p.id+p.seed),near?.062:.076*Math.cos(2.45*p.id)];
});
// Each disturbance comes through twice. The first current pulls two
// lips into one eddy. The return catches their flanks in a different
// layer of water. Keep the unspent upper shaft attached to its inlet.
// Stroke records hold travel in X and Z, onset and reciprocal duration.
const stroke=([x,z,start,end])=>[x,z,start,1/(end-start)];
const strokes=PLUMES.map(p=>stroke([
  [.262,.047,.147,.780],[-.270,-.068,.172,.781],
  [.168,-.096,.249,.666],[-.109,.061,.185,.601],
  [.110,.023,.246,.657],[-.112,.054,.189,.659],
  [-.134,-.048,.239,.678],[.117,.066,.171,.610],
  [-.113,-.054,.217,.672],[.069,.050,.280,.685],
][p.id]??[.112*Math.cos(2*p.seed),.085*Math.sin(p.seed),.235+.046*Math.cos(p.seed),.70]));
const returns=PLUMES.map(p=>stroke([
  [-.079,-.082,.427,.762],[.044,.094,.438,.756],
  [-.173,.041,.400,.733],[.145,.155,.355,.753],
  [-.080,-.061,.391,.713],[.092,-.067,.352,.743],
  [.082,.057,.410,.726],[-.120,.091,.348,.733],
  [.125,.094,.398,.728],[-.093,-.049,.409,.731],
][p.id]??[-.076*Math.cos(2*p.seed),.072*Math.sin(2.14*p.seed),.34+.048*Math.sin(p.seed),.714]));
function surgeAt(t){
  const pulse=4*t*(1-t);
  return pulse*pulse*pulse;
}
export function plumeBend(plume,depth,withHeading=false,P=0,aspect=1){
  const y=Math.max(0,depth),scale=.13;
  const travel=y+scale*Math.expm1(-y/scale),slope=-Math.expm1(-y/scale);
  const [x,z,cx,cz]=current[plume.id],angle=9.7*y;
  const wave=Math.sin(angle),bow=travel*wave;
  const first=strokes[plume.id],last=returns[plume.id];
  const t=clamp((P-first[2])*first[3],0,1);
  const inward=surgeAt(t),outward=surgeAt(clamp((P-last[2])*last[3],0,1));
  const flex=mix(.57,1,smooth(.46,1,aspect));
  const vx=flex*(first[0]*inward+last[0]*outward);
  const vz=(first[1]+1.26*first[0]*(t-.5))*inward+last[1]*outward;
  // Twist the two banks in opposite directions halfway down the jet.
  // Shear and its derivative vanish at the waterline. Only the outer
  // section of the stem carries this lag into the rotating shoulder.
  const spread=plume.id<2?9.2:7.8,shear=Math.exp(-spread*y*y);
  const lag=.68*(inward-1.4*outward);
  const curl=lag*shear*(1-shear);
  const dx=x*travel+cx*bow+vx*(1-shear)-vz*curl;
  const dz=z*travel+cz*bow+vz*(1-shear)+vx*curl;
  if(!withHeading)return [dx,dz];
  const tangent=slope*wave+9.7*travel*Math.cos(angle);
  const rate=2*spread*y*shear,twist=lag*(2*shear-1);
  return [dx,dz,x*slope+cx*tangent+rate*(vx-vz*twist),z*slope+cz*tangent+rate*(vz+vx*twist)];
}
const RING_SETBACK=.40,TURN_RATE=9.4,HELD_TURN_RATE=1.46;
export function plumeRingDepth(length,capWidth,plume,P){
  const setback=RING_SETBACK*capWidth;
  const rim=length-setback*length/Math.max(1e-8,Math.hypot(length,2*setback));
  // As the pair meet the front of the black roll rises in the lee
  // of its partner. The trailing splash still turns underneath it.
  if(plume?.id!==0||P<=.441||P>=.873)return rim;
  const u=(P-.441)/.432;
  return rim-.85*capWidth*(4*u*(1-u))**3;
}
const rollRate=p=>HELD_TURN_RATE*(.97+.075*Math.sin(p.seed)+(p.id<4?0:.134*Math.cos(p.id*2.17)));
export function plumeRollClock(plume,P,held=0){return TURN_RATE*Math.max(0,P-plume.hit)+rollRate(plume)*held;}
const glslVec=(p)=>`vec4(${p.map(n=>n.toFixed(8)).join(',')})`;
export const INK_PLUME_VORTEX_GLSL=`
const vec4 inkJetSource[${PLUME_COUNT}]=vec4[${PLUME_COUNT}](${PLUMES.map(s=>glslVec([s.x,s.z,s.seed,s.hit])).join(',')});
const vec4 inkJetSize[${PLUME_COUNT}]=vec4[${PLUME_COUNT}](${PLUMES.map(s=>glslVec([plungeDistance(s),plumeWidth(s),entrainment(s),opening(s)])).join(',')});
const vec4 inkCurrent[${PLUME_COUNT}]=vec4[${PLUME_COUNT}](${current.map(glslVec).join(',')});
const vec4 inkStroke[${PLUME_COUNT}]=vec4[${PLUME_COUNT}](${strokes.map(glslVec).join(',')});
const vec4 inkReturn[${PLUME_COUNT}]=vec4[${PLUME_COUNT}](${returns.map(glslVec).join(',')});
const float inkRollRate[${PLUME_COUNT}]=float[${PLUME_COUNT}](${PLUMES.map(s=>rollRate(s).toFixed(8)).join(',')});
// The snow-bearing sheet enters inside a broad carbon jet. Its opening
// is shared by the tracked ridge, the volume and the returning filaments.
float ridgeBloom(float cameraP){return mix(.56,1.,smoothstep(.355,.606,cameraP));}
float jetRelease(float u){u=clamp(u,0.,1.);return u*u*u*(10.+u*(-15.+6.*u));}
// Calculate once for the source. Age, cap radius, length and the ring depth.
vec4 plumeFlowParams(int drop,float P,float aspect){
 float age=max(0.,P-inkJetSource[drop].w);
 float framing=mix(${portraitWidth},1.,smoothstep(${portraitAspect},${fullAspect},aspect));
 vec4 jet=inkJetSize[drop];
 float width=framing*jet.y*jetRelease(age/.075)*(.82+(${PLUME_CAP_GAIN}-.82)*(1.-exp(-age/jet.w)));
 float run=age*(1.-exp(-age/.034));
 float len=jet.x*(.51*(1.-exp(-run/jet.z))+.16*run);
 float setback=${RING_SETBACK}*width;
 float rim=len-setback*len/max(1e-8,length(vec2(len,2.*setback)));
 float u=clamp((P-.441)/.432,0.,1.);
 float surge=4.*u*(1.-u);
 if(drop==0)rim-=.85*width*surge*surge*surge;
 return vec4(age,max(.0001,width),len,rim);
}
vec4 plumeBendAt(int drop,float depth,bool heading,vec4 params,float aspect){
 float y=max(0.,depth),slope=1.-exp(-y/.13);
 vec4 water=inkCurrent[drop];
 vec2 velocity=water.xy+water.zw*sin(9.7*y);
 float run=y-.13*slope;
 vec4 stroke=inkStroke[drop],back=inkReturn[drop];
 vec2 u=clamp((inkJetSource[drop].w+params.x-vec2(stroke.z,back.z))*vec2(stroke.w,back.w),0.,1.);
 vec2 swing=4.*u*(1.-u);
 vec2 pulse=swing*swing*swing;
 vec2 drift=stroke.xy*pulse.x+back.xy*pulse.y;
 drift.x*=mix(.57,1.,smoothstep(.46,1.,aspect));
 drift.y+=1.26*stroke.x*(u.x-.5)*pulse.x;
 float spread=drop<2?9.2:7.8,shear=exp(-spread*y*y);
 vec2 twist=.68*(pulse.x-1.4*pulse.y)*vec2(-drift.y,drift.x);
 vec2 offset=velocity*run+(drift+shear*twist)*(1.-shear);
 vec2 tangent=heading?velocity*slope+water.zw*9.7*run*cos(9.7*y)
                       +2.*spread*y*shear*(drift+(2.*shear-1.)*twist):vec2(0);
 return vec4(offset,tangent);
}
// x,z of the bent jet axis, its cap width, and signed depth in cap widths.
vec4 plumeFlowFrame(float depth,int drop,vec4 params,float aspect){
 float y=depth-.006*jetRelease(params.x/.075);
 return vec4(inkJetSource[drop].xy+plumeBendAt(drop,y,false,params,aspect).xy/vec2(max(1.,aspect),1.),params.y,(y-params.w)/params.y);
}
vec4 plumeLipPose(int drop,vec4 params,float aspect){
 vec4 pose=plumeBendAt(drop,params.w,true,params,aspect);
 pose.xy=inkJetSource[drop].xy+pose.xy/vec2(max(1.,aspect),1.);
 return pose;
}
float plumeHeadTilt(float depth,vec4 params){
 float along=depth/max(.001,params.z);
 return jetRelease((along-.55)/.32)*jetRelease(params.x/.23)*jetRelease(params.x/.075);
}
// Rotate from the cross section with a vertical axis to the tangent of
// the falling head. Passing -slope gives the inverse rotation.
vec3 plumeTurnVector(vec3 v,vec2 slope){
 float secant=sqrt(1.+dot(slope,slope)),lateral=dot(v.xz,slope);
 vec2 radial=v.xz+slope*((v.y-lateral/(1.+secant))/secant);
 return vec3(radial.x,(v.y-lateral)/secant,radial.y);
}
vec3 plumeLipSection(vec3 p,vec4 pose,float lipY,float radius,float aspect){
 vec3 delta=vec3((p.x-pose.x)*max(1.,aspect),p.y-lipY,p.z-pose.y);
 return plumeTurnVector(delta,-pose.zw)/radius;
}
vec4 plumeFlowFrame(float depth,int drop,float P,float aspect){return plumeFlowFrame(depth,drop,plumeFlowParams(drop,P,aspect),aspect);}
// Follow a pulse of dye from the throat (negative station) over
// the lip (zero) and into the unwinding eddy. The thick wave arrives
// slowly and releases a finer, faster-moving edge into the wake.
float plumePressure(int drop,float turn,float station){
 float wave=.5+.5*cos(.85*turn+1.71*inkJetSource[drop].z-station);
 return wave*wave*wave;
}
float plumeRollClock(int drop,float P,float held){return ${TURN_RATE}*max(0.,P-inkJetSource[drop].w)+inkRollRate[drop]*held;}
// A broad crest has much more inertia than a parcel looping inside it.
// What the eye can track is the crest. Preserve the faster circulation
// for the entrained pigment within the cloud and the final intake.
float billowTurn(int drop,float P,float held){
 return (.32+.047*sin(inkJetSource[drop].z))*plumeRollClock(drop,P,held);
}
`;
// The archived abbreviated study mapper still uses six selected outlets.
export const LATE=Object.freeze([{id:8,study:0,flip:0},{id:25,study:1,flip:0},{id:30,study:2,flip:0},{id:19,study:3,flip:1},{id:26,study:1,flip:1},{id:13,study:0,flip:1}]);
export const PIGMENT_TOTALS=DROPS.map(s=>PRECIPITATION.reduce((v,d)=>v+(d.parent===s.id?d.volume:0),0));
export const poolsOfPaint=Array.from({length:8},(_,i)=>PRECIPITATION.reduce((v,s)=>v+(s.pool===i?s.volume:0),0));
export function dropLedger(s,P){
  const fed=s.volume*smooth(mix(s.gather,s.detach,.27),s.detach,P);
  return {film:s.volume-fed,pendant:P<s.detach?fed:0,air:P>=s.detach&&P<s.hit?fed:0,
    water:P>=s.hit?s.volume:0};
}
export function dropDepth(s,P){
  const u=clamp((P-s.detach)/s.span,0,1);
  return -s.ceiling*(1-u*u);
}
