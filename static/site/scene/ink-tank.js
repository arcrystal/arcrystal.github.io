import { inkRaw, holdFor, HOLD, INK_CLEAR } from '../lerp.js';
// Tank coordinates are horizontal position, distance below the free surface,
// and distance from the back of the bath towards the camera. Screen Y points up.
export const smooth=(a,b,t)=>{const u=Math.max(0,Math.min(1,(t-a)/(b-a)));return u*u*(3-2*u);};
export const mix=(a,b,t)=>a+(b-a)*t;
export const CAMERA={start:.416,end:.565,above:[.30,.60,.76,0],below:[.947,.112,1.05,1]};
// The visible back edge sets the pace on the way out. The camera retraces
// its entry poses while the waterline travels one continuous path to the foot
// of the page. All distances here are in screens of scroll on the desktop.
export const CLEAR=INK_CLEAR;
const TABLE=128, tiltTakeup=.10, perspective=.66;
const pitchAt=level=>{
  const u=Math.max(0,Math.min(1,level/tiltTakeup));
  return level<tiltTakeup?tiltTakeup*u*u*(2-u):level;
};
const backEdge=level=>mix(CAMERA.above[0],CAMERA.below[0],level)
  +.5*mix(CAMERA.above[1],CAMERA.below[1],pitchAt(level));
const screens=P=>{const h=holdFor('ink',HOLD.pin);return inkRaw(P,HOLD.pin)*(h.pin*HOLD.pin+h.leadIn);};

// Distance travelled as speed eases from zero to one, then holds steady.
function easedTravel(distance,ramp){
  const u=Math.min(1,Math.max(0,distance/ramp));
  return ramp*u*u*u*(1-.5*u)+Math.max(0,distance-ramp);
}
function drainPlan(){
  const start=screens(CLEAR[0]),span=screens(CLEAR[1])-start;
  const ramp=.50*span,coast=span-.085;
  // The last wave crest is below the viewport before the water slows.
  const speed=(backEdge(1)+.003)/easedTravel(coast,ramp);
  const edgeAt=d=>backEdge(1)-speed*(easedTravel(d,ramp)-easedTravel(d-coast,span-coast));
  const table=new Float64Array(TABLE+1);
  for(let k=0;k<=TABLE;k++){
    const P=mix(CLEAR[0],CLEAR[1],k/TABLE),edge=edgeAt(screens(P)-start);
    // Pitch and height both affect the projected waterline. Solve their
    // shared camera level here, once, so the change in pitch cannot interrupt it.
    let low=-1.2,high=1;
    for(let j=0;j<32;j++){
      const mid=(low+high)/2;
      if(backEdge(mid)<edge)low=mid;else high=mid;
    }
    table[k]=(low+high)/2;
  }
  const progressAt=test=>{
    let lo=CLEAR[0],hi=CLEAR[1];
    for(let j=0;j<40;j++){
      const mid=(lo+hi)/2;
      if(test(screens(mid)-start))hi=mid;else lo=mid;
    }
    return (lo+hi)/2;
  };
  return {table,opening:progressAt(d=>edgeAt(d)<=backEdge(0)),
    last:[progressAt(d=>d>=coast),CLEAR[1]]};
}
export const DRAIN=drainPlan();
export function tankLevel(P){
  if(P<CLEAR[0])return smooth(CAMERA.start,CAMERA.end,P);
  const x=Math.min(1,(P-CLEAR[0])/(CLEAR[1]-CLEAR[0]))*TABLE,i=Math.min(TABLE-1,Math.floor(x));
  return mix(DRAIN.table[i],DRAIN.table[i+1],x-i);
}
export function tankCamera(P){
  const level=tankLevel(P),pitch=pitchAt(level);
  return CAMERA.above.map((v,i)=>mix(v,CAMERA.below[i],i===0?level:pitch));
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
const glslTable=()=>Array.from(DRAIN.table,v=>v.toFixed(5)).join(',');
export const TANK_GLSL=`
const float TANK_CLEAR0=${CLEAR[0].toFixed(4)},TANK_CLEAR1=${CLEAR[1].toFixed(4)};
const float TANK_DRAIN[${TABLE+1}]=float[${TABLE+1}](${glslTable()});
float tankDrain(float P){
  float x=clamp((P-TANK_CLEAR0)/(TANK_CLEAR1-TANK_CLEAR0),0.,1.)*${TABLE}.;
  int i=min(${TABLE-1},int(x));
  return mix(TANK_DRAIN[i],TANK_DRAIN[i+1],x-float(i));
}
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
  float level=P>=TANK_CLEAR0?tankDrain(P):smoothstep(${CAMERA.start},${CAMERA.end},P);
  float u=clamp(level/${tiltTakeup},0.,1.);
  float pitch=level<${tiltTakeup}?${tiltTakeup}*u*u*(2.-u):level;
  vec4 view=mix(above,below,pitch);
  view.x=mix(above.x,below.x,level);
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
      const span=.049*Math.sqrt(ceiling/.94),ordinary=.0205+.0016*Math.sin(i*2.5);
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

// Front velocity falls as surrounding water enters the column. A residual
// settling velocity continues carrying the denser head through the tank.
export function plumeLength(plume,P){
  const age=Math.max(0,P-plume.hit),u=clamp(age/.084,0,1);
  const release=u*u*u*(10+u*(-15+6*u));
  return plume.plunge*(.73*(-Math.expm1(-age/.185))+.47*age)*release;
}
export function plumeWidth(plume){
  // The narrow distant feeds leave clear water between successive veils.
  // The foreground has room for a complete turn of the lip in projection.
  const width=plume.depthBand==='front'?.059:plume.depthBand==='middle'?.041:.028;
  return width*(1+.046*Math.cos(plume.seed));
}
// The nose carves a path through stationary water. Every later parcel at
// that depth follows the same bend, however far the head has since fallen.
// Lateral velocity starts at zero directly beneath each splash.
// Three-dimensional courses through the tank. The near charcoal makes
// a wide switchback, the near milk leans into depth, and a quieter column
// beside each gives the eye a stationary reference for that movement.
// Rows contain early and late angular speed, lateral reach and depth reach.
const courses=[
  [9.6,11.4,1.24,.43], [5.3,10.7,.81,1.04], [3.7,7.9,.46,.88], [8.1,6.0,.88,.42],
  [5.9,8.0,.64,.57], [8.6,6.4,.68,.42], [3.1,7.7,.47,.84], [6.9,9.0,.91,.46],
  [8.4,5.1,.72,.64], [4.0,7.2,.43,.82], [5.5,7.8,.72,.45], [6.9,4.9,.55,.83],
  [3.8,6.9,.46,.68], [8.1,6.4,.78,.52], [6.6,9.4,.60,.72], [4.8,7.4,.48,.70],
];
const steering=PLUMES.map(p=>[p.seed+.31*p.id,.41*Math.sin(1.4*p.seed)]);
export function plumeBend(plume,depth,withHeading=false){
  const [phase,lean]=steering[plume.id],s=Math.max(0,depth)/plume.plunge;
  const [early,late,swing,depthSwing]=courses[plume.id];
  const d=s*s+.024,ease=s*s/d,angle=phase+s*(early+.5*(late-early)*s);
  const sn=Math.sin(angle),cs=Math.cos(angle),width=plumeWidth(plume);
  const x=swing*sn*(1+.20*cs)+lean*s,z=depthSwing*(cs+.32*sn*(1-cs))+.32*lean*s;
  const bend=[width*ease*x,width*ease*z];
  if(withHeading){
    // The broad cap aligns to the incoming jet. A little water drag keeps
    // the heavy mushroom from pointing all the way across a sharp bend.
    const slope=.78*width/plume.plunge,turn=early+(late-early)*s,open=.048*s/(d*d);
    bend.push(slope*(open*x+ease*(swing*turn*(cs+.20*(cs*cs-sn*sn))+lean)),
      slope*(open*z+ease*(turn*depthSwing*(-sn+.32*(cs-cs*cs+sn*sn))+.32*lean)));
  }
  return bend;
}
// The descending jet overruns its ambient water. Its lip rolls from the
// fast descending interior, across the nose, then back up the outside.
// These are the physical dimensions and material clock used by the worker
// trajectories and the smaller optically resolved folds in the same flow.
export const PLUME_CAP_GAIN=1.12;
const RING_SETBACK=.73,TURN_RATE=8.2,HELD_TURN_RATE=1.56;
export function plumeRingDepth(length,capWidth){
  const setback=RING_SETBACK*capWidth;
  return length-setback*length/Math.max(1e-8,Math.hypot(length,5*setback));
}
export function plumeRollClock(plume,P,held=0){return TURN_RATE*Math.max(0,P-plume.hit)+HELD_TURN_RATE*(.97+.075*Math.sin(plume.seed))*held;}
const glslVec=(p)=>`vec4(${p.map(n=>n.toFixed(8)).join(',')})`;
export const INK_PLUME_VORTEX_GLSL=`
const vec4 inkJetSource[${PLUME_COUNT}]=vec4[${PLUME_COUNT}](${PLUMES.map(s=>glslVec([s.x,s.z,s.seed,s.hit])).join(',')});
const vec2 inkJetSize[${PLUME_COUNT}]=vec2[${PLUME_COUNT}](${PLUMES.map(s=>`vec2(${s.plunge.toFixed(8)},${plumeWidth(s).toFixed(8)})`).join(',')});
const vec4 inkCourse[${PLUME_COUNT}]=vec4[${PLUME_COUNT}](${courses.map(glslVec).join(',')});
const vec2 inkSteering[${PLUME_COUNT}]=vec2[${PLUME_COUNT}](${steering.map(row=>'vec2('+row.map(x=>x.toFixed(8)).join(',')+')').join(',')});
float jetRelease(float u){u=clamp(u,0.,1.);return u*u*u*(10.+u*(-15.+6.*u));}
// Calculate once for the source. Age, cap radius, length and the ring depth.
vec4 plumeFlowParams(int drop,float P){
 float age=max(0.,P-inkJetSource[drop].w);
 float width=inkJetSize[drop].y*${PLUME_CAP_GAIN}*jetRelease(age/.075);
 float len=inkJetSize[drop].x*(.73*(1.-exp(-age/.185))+.47*age)*jetRelease(age/.084);
 float setback=${RING_SETBACK}*width;
 return vec4(age,max(.0001,width),len,len-setback*len/max(1e-8,length(vec2(len,5.*setback))));
}
vec4 plumeBendAt(int drop,float y,bool heading){
 float s=max(0.,y)/inkJetSize[drop].x,d=s*s+.024,ease=s*s/d;
 vec4 course=inkCourse[drop];vec2 path=inkSteering[drop];
 float angle=path.x+s*(course.x+.5*(course.y-course.x)*s),sn=sin(angle),cs=cos(angle);
 vec2 shape=vec2(course.z*sn*(1.+.20*cs)+path.y*s,
     course.w*(cs+.32*sn*(1.-cs))+.32*path.y*s);
 vec2 slope=vec2(0.);
 if(heading){
  float turn=mix(course.x,course.y,s),open=.048*s/(d*d);
  slope=.78*inkJetSize[drop].y/inkJetSize[drop].x*(open*shape+ease*(
    turn*vec2(course.z*(cs+.20*(cs*cs-sn*sn)),course.w*(-sn+.32*(cs-cs*cs+sn*sn)))+path.y*vec2(1.,.32)));
 }
 return vec4(inkJetSize[drop].y*ease*shape,slope);
}
// x,z of the bent jet axis, its cap width, and signed depth in cap widths.
vec4 plumeFlowFrame(float depth,int drop,vec4 params,float aspect){
 float y=depth-.006*jetRelease(params.x/.075);
 return vec4(inkJetSource[drop].xy+plumeBendAt(drop,y,false).xy/vec2(max(1.,aspect),1.),params.y,(y-params.w)/params.y);
}
vec4 plumeLipPose(int drop,vec4 params,float aspect){
 vec4 pose=plumeBendAt(drop,params.w,true);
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
vec4 plumeFlowFrame(float depth,int drop,float P,float aspect){return plumeFlowFrame(depth,drop,plumeFlowParams(drop,P),aspect);}
float plumeRollClock(int drop,float P,float held){return ${TURN_RATE}*max(0.,P-inkJetSource[drop].w)+${HELD_TURN_RATE}*(.97+.075*sin(inkJetSource[drop].z))*held;}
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
