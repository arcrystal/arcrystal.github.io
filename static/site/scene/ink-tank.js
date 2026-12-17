import { INK_CLEAR } from '../lerp.js';
// Tank coordinates are horizontal position, distance below the free surface,
// and distance from the back of the bath towards the camera. Screen Y points up.
export const smooth=(a,b,t)=>{const u=Math.max(0,Math.min(1,(t-a)/(b-a)));return u*u*(3-2*u);};
export const mix=(a,b,t)=>a+(b-a)*t;
// Start tracking the pigment while the last threads still link the prints
// to their reflections, before the surface becomes the moving foreground.
export const CAMERA={follow:.036,start:.082,end:.645,above:[.30,.60,.76,0],below:[.947,.112,1.05,1]};
// Keep the free surface in place. Once the last mist has condensed the
// camera and board descend together, carrying the ceiling above the frame.
export const CLEAR=INK_CLEAR;
export const SINK=Object.freeze({start:1.025,rest:1.146,travel:.72});
export const descentAt=P=>smooth(SINK.start,SINK.rest,P);
// A wider field at impact gives the near water more apparent travel
// than the back row. The hanging paint, caustics and wet contacts all
// use this projection, including when the camera reverses.
const pitchTakeup=.10,perspective=.39,entryScale=.885;
const tankScale=view=>mix(entryScale,1,view[3]);
const pitchAt=level=>{
  const u=Math.max(0,Math.min(1,level/pitchTakeup));
  return level<pitchTakeup?pitchTakeup*u*u*(2-u):level;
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
// Keep the horizon level. Near and far inlets slide relative to each
// other only as the view passes from the overhead to the front plane.
function cameraShear(z,view,aspect){
  return (z-.5)*.072*view[3]/Math.max(1,aspect);
}
export function projectTank(x,d,z,view,aspect){
  const w=cameraDistance(z,view);
  const u=.5+((x-.5)*tankScale(view)+cameraShear(z,view,aspect))/w;
  const v=view[0]+view[1]*.5-(view[1]*z+d*view[2])/w;
  return [u,v,.22+.60*z-.13*d];
}
// Inverse rays are affine in z.
function rayAt(u,v,z,view,aspect){
  const w=cameraDistance(z,view);
  return [.5+((u-.5)*w-cameraShear(z,view,aspect))/tankScale(view),
    ((view[0]+.5*view[1]-v)*w-view[1]*z)/view[2],z];
}
export function tankRayPoint(uv,z,view,aspect){
  return rayAt(uv[0],uv[1],z,view,aspect);
}
export function waterXZ(u,v,view,aspect){
  const f=Math.max(0,Math.min(1,(view[0]+.5*view[1]-v)/view[1]));
  const k=mix(perspective,submergedPerspective,view[3]),z=f*(1+k)/(1+k*f);
  return [rayAt(u,v,z,view,aspect)[0],z];
}
export const CARRIER_CAMERA=CAMERA.below;
export function carrierPoint(x,d,z,aspect){const p=projectTank(x,d,z,CARRIER_CAMERA,aspect);return [p[0],p[1]];}
export function carrierDepth(cy,z){return tankRayPoint([.5,cy],z,CARRIER_CAMERA,1)[1];}
export const TANK_GLSL=`
float tankDescent(float P){return smoothstep(${SINK.start},${SINK.rest},P);}
float tankScale(vec4 cam){return mix(${entryScale},1.,cam.w);}
float tankK(vec4 cam){return mix(${perspective},${submergedPerspective},cam.w);}
float tankW(float z,vec4 cam){return 1.+tankK(cam)*(1.-z);}
float tankShear(float z,vec4 cam,float aspect){
  return (z-.5)*.072*cam.w/max(1.,aspect);
}
vec3 tankPoint(vec3 p,vec4 cam,float aspect){
  float w=tankW(p.z,cam);
  vec2 q=vec2(.5+((p.x-.5)*tankScale(cam)+tankShear(p.z,cam,aspect))/w,
    cam.x+cam.y*.5-(cam.y*p.z+p.y*cam.z)/w);
  return vec3(q,.22+.60*p.z-.13*p.y);
}
vec3 tankRayPoint(vec2 uv,float z,vec4 cam,float aspect){
  float w=tankW(z,cam);
  return vec3(.5+((uv.x-.5)*w-tankShear(z,cam,aspect))/tankScale(cam),
    ((cam.x+.5*cam.y-uv.y)*w-cam.y*z)/cam.z,z);
}
vec2 waterXZ(vec2 levelUV,vec4 cam,float aspect){
  float fraction=clamp((cam.x+.5*cam.y-levelUV.y)/cam.y,0.,1.);
  float k=tankK(cam),z=fraction*(1.+k)/(1.+k*fraction);
  return tankRayPoint(levelUV,z,cam,aspect).xz;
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
  float u=clamp(level/${pitchTakeup},0.,1.);
  float pitch=level<${pitchTakeup}?${pitchTakeup}*u*u*(2.-u):level;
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
      const z=clamp(anchorZ+1.45*r*Math.sin(phase),.035,.805);
      const range=Math.min(1.25,cameraDistance(z,CAMERA.above)/tankScale(CAMERA.above));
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
// deepest jets feed the two flanks of the opening passage.
// In between, a narrow fast feed threads the gap behind the nearer pair.
const reaches=[1.29,1.17,.82,1.09, 1.34,.78,1.41,1.22,1.75,1.04, 1.88,2.04,1.32,.81,1.90,1.47];
const plungeDistance=p=>reaches[p.id]*p.plunge;
const entrainment=p=>.142+.023*Math.sin(3.7*p.seed+1.4*p.id);
const opening=p=>.169+.044*Math.sin(2.1*p.seed-p.id);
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
const CAP_OPEN=.13;
export function plumeCapRadius(plume,P,aspect=1){
  const age=Math.max(0,P-plume.hit),u=clamp(age/CAP_OPEN,0,1);
  const release=u*u*u*(10+u*(-15+6*u));
  return plumeWidth(plume,aspect)*release*(.82+(PLUME_CAP_GAIN-.82)*(-Math.expm1(-age/opening(plume))));
}
// The falling core follows one gentle current. Its tangent vanishes
// at the inlet and grows with depth. Only the skirt rolls back. An
// advancing head never sweeps the whole column sideways or back up.
const current=PLUMES.map(p=>{
  const x=p.id===0?.114:p.id===1?-.108:.094*Math.cos(p.seed);
  return [x,.056*Math.sin(p.seed)];
});
const dragLength=.18;
export function plumeBend(plume,depth,withHeading=false,P=0,aspect=1){
  const y=Math.max(0,depth),slope=-Math.expm1(-y/dragLength);
  const run=y-dragLength*slope;
  const [x,z]=current[plume.id],dx=x*mix(.57,1,smooth(.46,1,aspect));
  return withHeading?[dx*run,z*run,dx*slope,z*slope]:[dx*run,z*run];
}
const RING_SETBACK=.40,TURN_RATE=4.2,HELD_TURN_RATE=1.46;
export function plumeRingDepth(length,capWidth){
  const setback=RING_SETBACK*capWidth;
  return length-setback*length/Math.max(1e-8,Math.hypot(length,2*setback));
}
const rollRate=p=>HELD_TURN_RATE*(.97+.075*Math.sin(p.seed)+(p.id<4?0:.134*Math.cos(p.id*2.17)));
export function plumeRollClock(plume,P,held=0){return TURN_RATE*Math.max(0,P-plume.hit)+rollRate(plume)*held;}
const glslVec=(p)=>`vec${p.length}(${p.map(n=>n.toFixed(8)).join(',')})`;
export const INK_PLUME_VORTEX_GLSL=`
const vec4 inkJetSource[${PLUME_COUNT}]=vec4[${PLUME_COUNT}](${PLUMES.map(s=>glslVec([s.x,s.z,s.seed,s.hit])).join(',')});
const vec4 inkJetSize[${PLUME_COUNT}]=vec4[${PLUME_COUNT}](${PLUMES.map(s=>glslVec([plungeDistance(s),plumeWidth(s),entrainment(s),opening(s)])).join(',')});
const vec2 inkCurrent[${PLUME_COUNT}]=vec2[${PLUME_COUNT}](${current.map(glslVec).join(',')});
const float inkRollRate[${PLUME_COUNT}]=float[${PLUME_COUNT}](${PLUMES.map(s=>rollRate(s).toFixed(8)).join(',')});
// The snow-bearing sheet enters inside a broad carbon jet. Its opening
// is shared by the tracked ridge, the volume and the returning filaments.
float ridgeBloom(float cameraP){return mix(.73,1.,smoothstep(.193,.61,cameraP));}
float jetRelease(float u){u=clamp(u,0.,1.);return u*u*u*(10.+u*(-15.+6.*u));}
// Calculate once for the source. Age, cap radius, length and the ring depth.
vec4 plumeFlowParams(int drop,float P,float aspect){
 float age=max(0.,P-inkJetSource[drop].w);
 float framing=mix(${portraitWidth},1.,smoothstep(${portraitAspect},${fullAspect},aspect));
 vec4 jet=inkJetSize[drop];
 float width=framing*jet.y*jetRelease(age/${CAP_OPEN})*(.82+(${PLUME_CAP_GAIN}-.82)*(1.-exp(-age/jet.w)));
 float run=age*(1.-exp(-age/.034));
 float len=jet.x*(.51*(1.-exp(-run/jet.z))+.16*run);
 float setback=${RING_SETBACK}*width;
 float rim=len-setback*len/max(1e-8,length(vec2(len,2.*setback)));
 return vec4(age,max(.0001,width),len,rim);
}
vec4 plumeBendAt(int drop,float depth,bool heading,vec4 params,float aspect){
 float y=max(0.,depth),slope=1.-exp(-y/${dragLength});
 vec2 velocity=inkCurrent[drop]*vec2(mix(.57,1.,smoothstep(.46,1.,aspect)),1.);
 return vec4(velocity*(y-${dragLength}*slope),heading?velocity*slope:vec2(0.));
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
