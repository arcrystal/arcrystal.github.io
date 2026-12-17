import { SWIM_GLSL } from '../ink-swim.js';
import { INK_INTAKE_SCALE } from './ink-entrainment.js';
import { CROWN_FINGERS, IVORY_QUEEN, INK_CROWN_VS, INK_CROWN_FS } from './ink-queen.js';
import { INK_RECEIVER_LENS } from './ink-pigment-resolve.js';
import { INK_SCULPTURE_GLSL, INK_FEED_GLSL, TURNED_DRAW, horseJaw } from '../ink-sculpture.js';
import { bodyOf, fromY, halfWidth, knightHalfThickness, SQ, SR, TALL, TYPES } from '../staunton.js';
import { PLUMES, PLUME_MIN_ASPECT, TANK_GLSL, INK_PLUME_VORTEX_GLSL } from '../ink-tank.js';
import { CLOUD_INTAKE_GLSL, CLOUD_GATHER_END } from '../ink-material-config.js';

// The foremost drops cast a large outer scroll, a returning sheet and
// smaller rolls in their wake. Distant drops lose the finer sheets to
// depth. Each record holds source, signed branch, reach and phase.
const ribbons=PLUMES.flatMap(({id,seed,z})=>{
  const side=id%3===0?-1:1;
  const reach=id===0?1.08:id===1?.99:id<4?.86:.65+.18*Math.sin(1.3*seed);
  const rolls=[[id,side,reach,seed]];
  if(id<10)rolls.push([id,-side,reach*.86,seed+2.47]);
  if(id<4)rolls.push([id,side,.58,seed+4.26]);
  if(id<2)rolls.push([id,-side,.63,seed+5.8]);
  // The second generation peels off either side of each near jet.
  // Both strands remain rooted in the submerged face of the cap.
  if(id<4)rolls.push([id,2*side,reach,seed+1.37],[id,-2*side,reach*.91,seed+3.74]);
  return rolls.map((roll,i)=>({roll,depth:z+.047*i}));
}).sort((a,b)=>a.depth-b.depth).map(s=>s.roll);
// Pair each of the four near pours with its immediate neighbour. In
// each pair the earlier charge turns under, the other folds over it.
// Their lips have already joined by the time the longer exchanges begin.
const fork=1,cap=2;
const partnersAtEntry=[
  [3,0,.176,.519,-1,.42,.82],
  [0,3,.183,.544,-1,.56,.93],
  [1,2,.209,.551, 1,.39,.91],
  [2,1,.241,.568, 1,.51,.79],
];
// Keep the later seeds fixed as the number of early pours changes.
// Source, partner, first and last material time, roll, bow, width,
// branch flags and the original phase index of the passing fold.
const exchanges=[...partnersAtEntry,
  [2,3,.442,.661,-1.38,.40,.41,fork|cap,12],
  [0,1,.451,.681,1.06,1.17,.62,fork|cap,13],
  [3,0,.430,.707,1.41,.67,.78,fork|cap,14],
  [0,2,.506,.736,-1.03,.61,.50,fork,15],
  [3,0,.565,.768,-1.18,-.84,.58,fork|cap,16],
  [7,0,.524,.699,1.12,.44,.42,fork,17],
  [1,2,.506,.686,-1.13,-.42,.54,0,18],
];
const records=rows=>rows.map(v=>'vec4('+v.map(n=>n.toFixed(6)).join(',')+')').join(',');
const paths=exchanges.map(([id,other,a,b])=>[id,other,a,1/(b-a)]);
const turns=exchanges.map(([id,other,,,r,y,w],i)=>[r,y,w,PLUMES[id].seed+1.817*(exchanges[i][8]??i)+.53*PLUMES[other].seed]);
const flagged=flag=>exchanges.flatMap((row,i)=>row[7]&flag?[i]:[]);
// Offshoots share their parent trajectory. A returning head uses a
// single quad, in the same draw as the moving folds.
const branches=flagged(fork),tips=flagged(cap);
// Two close lobes trace each shared vortex. Draw them in the same pass
// as the smaller whorls at the ends of the later tributaries.
const earlyTips=tips.length;
for(const i of partnersAtEntry.keys())tips.push(i,i);
// Follow the same cuts as the live board. The liquid grazes a rounded
// envelope around the turned collars while the finer cuts are filling.
const stations=48;
const meridians=[...TYPES].flatMap(type=>{
  const body=bodyOf(type);
  const radius=h=>halfWidth(body,fromY(TALL[type]*Math.max(.001,h)))*SR/SQ;
  return Array.from({length:stations},(_,i)=>{
    const h=i/(stations-1);
    return (.25*radius(h-.011)+.5*radius(h)+.25*radius(h+.011)).toFixed(5);
  });
});
// The horse's strand bends over the poll and out along the jaw. Each
// station gives the centre, in-plane reach and sculpted half-thickness.
const neck=horseJaw.map(([x,h],i)=>[x,h*TALL.N,
  [.215,.169,.135,.128,.128,.12,.105,.086,.047][i],knightHalfThickness(x,h*TALL.N)]);
// The travelling exchanges cover the greatest screen distance. Use
// two strips end to end so the tightest of their curls stay round.
const sheets=ribbons.length+2*(exchanges.length+branches.length);
const along=52,across=8;
const plies=4,beads=30;
export const FEED_CURLS=32*plies*beads;
export const TENDRIL_COUNT=sheets*across+tips.length, INTAKE_COUNT=32*across;
export const FEED_FILMS=INTAKE_COUNT*plies+(CROWN_FINGERS+1)*across;
export const TENDRIL_VERTICES=(along+1)*2;

export const INK_TENDRIL_VS=/*glsl*/`#version 300 es
precision highp float;
precision highp int;
uniform vec4 uCam,uCloudIntakes[32];
uniform bool uFeeding;
uniform float uAspect,uMaterialP,uJetDrift,uBloomP,uFilmHeight;
uniform sampler2D uSites;
uniform highp sampler3D uInkEddies;
uniform vec4 uCollector[32];
uniform vec4 uPlyPose[32]; // spin, roll, elevation, distance
uniform vec3 uPlyView[32]; // off-axis slopes and near-plane fade
uniform vec4 uIntake[32]; // received mass, wet turn, seed, ivory
uniform vec2 uGrowth[32]; // local progress, piece type
${INK_INTAKE_SCALE}
${INK_SCULPTURE_GLSL}
${INK_FEED_GLSL}
${TANK_GLSL}
${INK_RECEIVER_LENS}
${SWIM_GLSL}
${INK_PLUME_VORTEX_GLSL}
${CLOUD_INTAKE_GLSL}
const vec4 ribbons[${ribbons.length}]=vec4[${ribbons.length}](${ribbons.map(row=>'vec4('+row.map(x=>x.toFixed(6)).join(',')+')').join(',')});
const vec4 partners[${paths.length}]=vec4[${paths.length}](${records(paths)});
const vec4 turns[${turns.length}]=vec4[${turns.length}](${records(turns)});
const int branches[${branches.length}]=int[${branches.length}](${branches});
const int tips[${tips.length}]=int[${tips.length}](${tips});
out vec4 vSurface;
out float vDepth;
out vec2 vCloth;
out float vAcross,vAlong,vDensity,vFold,vRay;
flat out float vWhite,vExchange;

// Thin curls can be narrower than a pixel. Carry the sheet's own tangent
// frame and projected half-width across a triangle, so its highlights and
// texture filtering stay attached even when it crosses a pixel boundary.
void shadePly(vec3 normal,float radius,float depth){
 normal*=inversesqrt(max(dot(normal,normal),.000001));
 float projected=uFilmHeight*radius*(.42+.58*abs(normal.z));
 vSurface=vec4(normal,max(0.,log2(160./max(.5,projected))));
 vDepth=depth;
}

// Roll a thin sheet over an oblique toroidal lip. Travel slows towards
// the centre of its eddy, pulling a long outer skirt into a tight second
// turn. Vary depth, pitch and phase across the sheet, leaving gaps where
// a narrow backlit edge lifts from the face of the underlying cloud.
vec3 scrollPly(float s,float v,float seed,float turn,float reach,float side,out vec3 normal,out float width){
 float tide=.35*turn+seed;
 float luff=sin(.68*turn-1.2*seed);
 float wave=9.6*s-.55*turn+seed;
 float sweep=8.26+1.67*sin(1.71*seed)+1.15*luff+.75*v;
 float a=2.94+.27*sin(tide)-sweep*s;
 float pitch=1.43+.28*sin(2.33*seed);
 float radius=exp(-pitch*s);
 vec2 ray=vec2(cos(a),sin(a));
 vec2 axes=vec2(.91+.12*luff,.74+.16*cos(seed));
 float rise=.30+.13*sin(seed+1.1)+.21*sin(tide);
 float depth=.48+.32*sin(seed*.75);
 vec3 hub=vec3(.797+.118*cos(tide),-.137,depth);
 vec3 center=hub+vec3(axes*radius*ray,.22*sin(a+seed));
 center.y-=s*rise;
 center.z+=.28*sin(4.8*s+tide)+.17*ray.x;
 vec2 velocity=axes*radius*(sweep*vec2(ray.y,-ray.x)-pitch*ray);
 vec3 tangent=normalize(vec3(velocity.x,velocity.y-rise,1.344*cos(4.8*s+tide)+sweep*(.17*ray.y-.22*cos(a+seed))));
 vec3 outwards=normalize(vec3(-tangent.y,tangent.x,0.));
 vec3 axle=cross(tangent,outwards);
 // A crimp travels out into the margin and is stretched into tiny hooks.
 float knot=sin(wave+1.25*v+.77*cos(2.15*wave+v));
 float tip=smoothstep(.47,.94,s);
 float flare=sin(1.73*a+.85*turn+seed);
 float cant=.71*sin(1.4*a+.29*turn+seed)+.52*flare;
 width=(.424+.117*sin(wave)+.117*flare)*(1.-.61*tip);
 float fan=v*width;
 float cup=.55*width*(1.-v*v)*cos(1.5*a+seed);
 float lip=.089*sin(14.8*s-.73*turn+seed)+.093*knot;
 center+=outwards*(fan*cos(cant)+cup+lip)+axle*(fan*sin(cant)+.08*knot+.15*v);
 center.x+=.14*sin(tide)*center.y+.06*knot*s;
 center.y+=.085*sin(1.24*wave+.6*v)+.12*luff*ray.x;
 // A second, smaller current shears the lifting margin into rolling
 // tongues. Sample it before projection so the wisps curl in depth.
 vec3 field=vec3(.98*s-.047*turn,.32*v+.087*ray.x,.136*cos(tide))+seed;
 vec3 delta=textureLod(uInkEddies,field,.68).rgb-.5;
 vec3 back=textureLod(uInkEddies,2.61*field+.17*delta,1.25).rgb-.5;
 center+=(.43*delta+.20*back)*(.49+.72*abs(v)+.29*tip);
 vec3 across=outwards*(cos(cant)-1.1*v*cos(1.5*a+seed))+axle*(sin(cant)+.15/width);
 normal=cross(tangent,across)+.39*delta;
 center.x*=side;normal.x*=side;
 // Smaller shed eddies run over the front of the advancing nose.
 float shed=1.-smoothstep(.58,.83,reach);
 center=reach*center+vec3(side*.21,.036+.20*cos(seed),.56)*shed;
 width*=reach;
 return center;
}

// A thin ply leaves the front of a descending billow, turns upwards
// outside its shoulder and rolls back through the water it entrained.
// Shear across the ply delays the two margins by different amounts,
// splitting the shared root into curls at different depths.
vec3 returnPly(float s,float v,float seed,float turn,float reach,float side,out vec3 normal,out float width){
 float tide=.61*turn+seed;
 float sweep=8.22+1.04*sin(tide)+.89*sin(seed);
 float lag=.39*v+.33*sin(3.2*v+tide);
 float a=2.93-s*sweep+s*s*lag;
 float radius=exp(-1.92*s);
 vec2 axis=vec2(cos(a),sin(a)),crossAxis=vec2(-axis.y,axis.x);
 vec2 axes=vec2(.93+.082*sin(tide),.89+.12*cos(seed));
 float rise=.28+.24*cos(tide+.54);
 float phase=.86*turn-14.*s+seed+.48*v;
 vec3 p=vec3(axes*(vec2(1.02,.12)+radius*axis),.55+.18*sin(phase*.59));
 p.y+=.16-rise*s;
 vec2 speed=axes*radius*((2.*s*lag-sweep)*crossAxis-1.92*axis)-vec2(0.,rise);
 vec3 tangent=normalize(vec3(speed,-1.4868*cos(phase*.59)));
 vec3 outwards=normalize(vec3(-tangent.y,tangent.x,0.));
 vec3 axle=cross(tangent,outwards);
 float cant=.59*sin(a+tide)+.46*sin(phase)+.54*v;
 vec3 across=cos(cant)*outwards+sin(cant)*axle;
 width=(.48+.12*sin(phase)+.10*cos(1.41*a))*(1.-.55*s);
 p+=across*width*v+outwards*(.065*cos(phase+1.1*v)+.028*sin(2.16*phase));
 vec3 curl=textureLod(uInkEddies,vec3(1.58*s-.055*turn,.25*v,.27*axis.y)+seed,.52).rgb-.5;
 p+=curl*(.24+.34*abs(v)+.07*sin(tide));
 p.x*=side;
 normal=cross(tangent,across)+.47*curl;
 normal.x*=side;
 width*=reach;
 return p*reach;
}

// An outer sheet sheds from one cap and rolls into the wake of another.
// Each end follows the same moving source as its parent volume, including
// the last turn toward the receivers. Work in an isotropic tank frame.
vec4 lipAt(int id,float metric){
 vec4 params=plumeFlowParams(id,uMaterialP,uAspect);
 vec4 lip=plumeLipPose(id,params,uAspect);
 vec4 receiver=uCloudIntakes[2*id+1];
 float pull=inkPull(receiver.w,uMaterialP);
 float r=params.y*(id==0?ridgeBloom(uBloomP):1.)*(1.-.79*pull);
 vec3 p=intakeArc(vec3(lip.x,params.w,lip.y),receiver.xyz,pull,inkJetSource[id].z,metric);
 return vec4(p*vec3(metric,1,1),r);
}

void plyCloud(vec3 point,vec3 axis,float metric,int id,float seed,float turn,float age,float radius,float density){
 vec3 tank=point/vec3(metric,1.,1.);
 vec3 screen=tankPoint(tank,uCam,uAspect);
 float pitch=radius/tankW(tank.z,uCam);
 int corner=min(gl_VertexID,3);
 vCloth=vec2(float(corner&1),float(corner>>1))*2.-1.;
 vec2 pos=screen.xy+vCloth*pitch*vec2(tankScale(uCam)/metric,uCam.z);
 gl_Position=vec4(umReceiver(swimPoint(pos,screen.z))*2.-1.,1.-2.*screen.z,1.);
 vSurface=vec4(axis.x,-axis.y,axis.z,seed);
 vDensity=density;
 vWhite=float(id%2);vExchange=2.;vFold=turn;vAlong=age;vDepth=tank.z;vAcross=0.;
}

// The two rolls share a sloping axle between the mouths. The broad
// sheet leaving each head turns through the other in depth, then curls
// into the lip. Its reach is limited by the amount of dye in that pair.
void pairedPly(int id,vec4 a,vec4 b,vec4 path,float metric,float age,float turn,float span,float v,bool tip){
 vec3 d=b.xyz-a.xyz;
 float r=max(.001,mix(a.w,b.w,.26));
 float gap=length(d.xy);
 float weight=smoothstep(.03,.23,age)*(1.-smoothstep(.39,.96,age));
 weight*=.57+.43*smoothstep(.306,.49,uMaterialP);
 weight*=smoothstep(.009,.044,min(a.w,b.w))*smoothstep(.08,.65,gap/r);
 if(weight<.002){gl_Position=vec4(3,3,3,1);return;}
 float split=0.;
 if(tip){
  split=float((gl_InstanceID-${sheets*across+earlyTips})%2);
  span=.33+.26*split+.15*age;
  v=0.;
 }
 float s=span*smoothstep(0.,.53,age);
 float phase=4.84*s+2.1*age+path.y;
 vec2 spin=vec2(cos(phase),sin(phase));
 float swell=sin(3.141593*s),slope=3.141593*cos(3.141593*s);
 float reach=min(.76,1.93*r/gap),flow=s*s*(3.-2.*s)*reach;
 vec3 radial=path.x*vec3(-d.y,d.x,0.)/gap;
 vec3 curl=.66*radial*spin.y+vec3(0.,0.,.53*spin.x);
 vec3 p=mix(a.xyz,b.xyz,flow)+r*(vec3(0.,.11,.45)+swell*curl);
 vec3 tangent=6.*s*(1.-s)*reach*d+r*(slope*curl+4.84*swell*(.66*radial*spin.x-vec3(0.,0.,.53*spin.y)));
 vec3 axis=normalize(tangent+vec3(.0001,0.,0.));
 vec3 side=normalize(vec3(-axis.y,axis.x,.01));
 vec3 face=cross(axis,side);
 vec3 label=vec3(.97*s-.34*age,.34*v,.21*spin.y)+path.w;
 vec3 grain=textureLod(uInkEddies,label,.55).rgb-.5;
 float width=r*path.z*(.81+.12*spin.y+.15*grain.r)*(1.-.46*s*s);
 if(tip){
  float bloom=smoothstep(.11,.37,age)*(1.-smoothstep(.57,.89,age));
  plyCloud(p,axis,metric,id,path.w+split,turn,age,width*(1.10+.41*bloom),1.04*weight*bloom);
  return;
 }
 float cant=.81*spin.x+.34*v;
 vec3 edge=cos(cant)*side+sin(cant)*face;
 float pleat=sin(8.1*s+2.71*v-2.3*age+path.w);
 p+=width*(edge*(v+.21*pleat)+face*.42*(1.-v*v)+(.31+.43*abs(v))*grain);
 vec3 tank=p/vec3(metric,1.,1.);
 vec3 screen=tankPoint(tank,uCam,uAspect);
 gl_Position=vec4(umReceiver(swimPoint(screen.xy,screen.z))*2.-1.,1.-2.*screen.z,1.);
 shadePly(cross(axis,edge-.84*v*face)+.29*grain,width,tank.z);
 vAcross=v;vAlong=span;vWhite=float(id%2);vFold=pleat;
 vDensity=.92*weight*smoothstep(0.,.17,span)*(.81+.19*pleat);
 vRay=.58+.36*spin.x;
 vCloth=vec2(s-.26*age-.031*turn,.57*v+.14*spin.x)+path.w;
}

void exchangePly(int index,float span,float v,bool tip){
 bool tributary=index>=${exchanges.length};
 if(tributary)index=branches[index-${exchanges.length}];
 vec4 pair=partners[index],path=turns[index];
 float age=(uMaterialP-pair.z)*pair.w;
 if(age<=0.||age>=1.){gl_Position=vec4(3,3,3,1);return;}
 int id=int(pair.x),other=int(pair.y);
 float seed=path.w,hand=sign(path.x),reach=.66*abs(path.x);
 vExchange=1.;
 float tangled=1.-smoothstep(.58,.746,uMaterialP);
 float turn=billowTurn(id,uMaterialP,uJetDrift);
 float metric=max(${PLUME_MIN_ASPECT},uAspect);
 vec4 a=lipAt(id,metric),b=lipAt(other,metric);
 if(index<${partnersAtEntry.length}){
   pairedPly(id,a,b,path,metric,age,turn,span,v,tip);return;
 }
 if(tip){
   // Carry each bulb on a different part of the rising lip.
   span=(tributary?.783:.724)-.16*smoothstep(.44,.95,age);
   v=0.;
 }
 float slip=tributary?.04:0.;
 float head=smoothstep(slip,.65+slip,age);
 float release=smoothstep(.58,1.,age);
 // The far bank catches first. A slower curl follows the fold and
 // stretches its two margins apart as the roll travels along it.
 float s=span*head*(1.-.25*release);
 float bend=.73*turn+seed;
 float ripplePhase=10.*s-bend+.5*cos(4.*s+seed);
 float advance=sin(ripplePhase);
 float wave=sin(3.141593*s);
 float r=.5*(a.w+b.w);
 float wavefront=sin(3.141593*age);
 // Transport a recirculating lobe along the strand. The outside rim
 // outruns the middle and tips back on itself. The viewing ray sees
 // both sides of the fold at different depths.
 vec3 d=b.xyz-a.xyz;
 float flow=smoothstep(0.,.91,s);
 float width=path.z*r*mix(.39,.67,wavefront);
 float peel=smoothstep(.046,.42,s)*float(tributary);
 float whirl=sin(5.74*s+.54*turn+seed);
 width*=1.-.50*peel;
 // As the outer banks separate, stretch the eddy with the gap.
 // Keep its centre pinned at both mouths, including on the return.
 float thrust=.9*r*reach*(1.-.21*tangled);
 float torque=.79+.12*sin(seed);
 float bendRate=hand*torque;
 float phase=seed+.36*turn+bendRate*(4.1*s+6.2*s*s-3.25*age)
            +peel*(1.39+.70*whirl+.37*hand);
 float swirl=phase+.23*advance;
 vec2 roll=vec2(cos(swirl),sin(swirl));
 float size=thrust*wave*(1.+.26*whirl-.21*peel);
 float depth=.18+.43*sin(phase+.57*turn)+.23*peel;
 vec3 point=mix(a.xyz,b.xyz,flow);
 point.z+=mix(.43*a.w,.52*b.w,flow);
 path.y*=.76;
 point+=size*vec3(roll.x,path.y+.88*roll.y,depth);
 float speed=bendRate*(4.1+12.4*s)+.23*cos(ripplePhase)*(10.-2.*sin(4.*s+seed));
 float dilation=(1.+.26*whirl-.21*peel)*3.141593*cos(3.141593*s)
                +1.4924*wave*cos(5.74*s+.54*turn+seed);
 vec3 tangent=d*(6.*clamp(s/.91,0.,1.)*max(0.,1.-s/.91)/.91)
             +thrust*dilation*vec3(roll.x,path.y+.88*roll.y,depth)
             +size*speed*vec3(-roll.y,.88*roll.x,.43*cos(phase+.57*turn));
 vec3 axis=normalize(tangent+vec3(.0001,0.,0.));
 vec3 side=normalize(vec3(-axis.y,axis.x,.001));
 vec3 normal=cross(axis,side);
 // A narrow reflected edge opens into a pair of unequal lobes. Stretch
 // the dye in the flow direction, keeping its grain fixed to the sheet.
 float wind=17.4*s-.92*turn+seed;
 vec3 label=vec3(1.59*s-.064*turn,.13*v+.085*roll.x,.23*sin(bend))+.43*seed;
 vec3 curl=textureLod(uInkEddies,label,.54).rgb-.5;
 vec3 ripple=textureLod(uInkEddies,label*2.49+.21*curl,1.03).rgb-.5;
 float grain=sin(wind+.72*v+1.52*curl.r);
 float weight=smoothstep(slip,.27+slip,age)*(1.-smoothstep(.54,1.,age));
 float charge=1.-smoothstep(.07,.83,inkPull(uCloudIntakes[2*id+1].w,uMaterialP));
 float pulse=plumePressure(id,turn,1.34+5.72*s);
 float feed=.16*smoothstep(.007,.045,min(a.w,b.w))*charge*weight*smoothstep(.486,.658,uMaterialP);
 point+=r*wave*(.64*curl+.24*ripple);
 if(tip){
   float bloom=smoothstep(.066+slip,.37+slip,age)*(1.-smoothstep(.6,.94,age));
   float radius=width*(1.02+.79*bloom+.46*pulse);
   plyCloud(point,axis,metric,id,seed,turn,age,radius,(2.51+1.22*pulse)*feed*bloom*(1.-.29*tangled));
   return;
 }
 float cant=.59*sin(.67*phase-.51*turn)+.56*advance+.16*v;
 vec3 crossFlow=cos(cant)*side+sin(cant)*normal;
 float flare=1.+.23*grain+.13*sin(2.42*wind+.5*v)+.39*curl.g;
 float taper=(1.-.56*smoothstep(.55,1.,span))*(1.-.62*release);
 width*=taper*mix(.39,1.,smoothstep(.12,1.41,length(tangent)/r));
 float pleat=sin(2.4*v+.75*wind+.41*ripple.g);
 point+=width*(crossFlow*(v*flare+.43*pleat)+(.58+.76*abs(v))*(curl+.51*ripple)
              +normal*(.37*(1.-v*v)+.41*grain)+.19*axis*sin(2.62*v+wind));
 vec3 tank=point/vec3(metric,1.,1.);
 vec3 screen=tankPoint(tank,uCam,uAspect);
 gl_Position=vec4(umReceiver(swimPoint(screen.xy,screen.z))*2.-1.,1.-2.*screen.z,1.);
 shadePly(cross(axis,crossFlow-.81*v*normal)+.51*curl,width,tank.z);
 if(tributary)feed*=.57*smoothstep(.02,.39,s);
 vDensity=feed*smoothstep(.0,.10,span)*(1.-smoothstep(.55,.98,span))*(.74+.32*grain+.51*pulse)*(1.-.50*tangled);
 vAcross=v;vAlong=span*.93;vWhite=float(id%2);vFold=grain;
 vCloth=vec2(1.38*s-.079*turn+.06*advance,.68*v+.09*sin(phase)+.052*curl.g)+seed;
 vRay=.38+1.24*pulse+.3*advance;
}

// A moving receiver draws two streams from a plume. Start with a rolled
// crest and let its tail catch up a little later. Once the crest lands it
// bends round the receiver, and the trailing ink winds onto the same form.
void wakePly(int branch,float span,float v){
 int id=branch/2;
 vec4 site=uCloudIntakes[branch];
 float start=site.w;
 float age=(uMaterialP-start+.037)/.148;
 if(age<=0. || age>=1.){gl_Position=vec4(3,3,3,1);return;}
 float seed=inkJetSource[id].z+float(branch%2)*2.41;
 vec4 params=plumeFlowParams(id,uMaterialP,uAspect),pose=plumeLipPose(id,params,uAspect);
 float top=float(branch%2==0);
 float metric=max(1.,uAspect);
 vec3 source=vec3(pose.x,params.w*(1.-.42*top),pose.y);
 // The released tongue starts at the speed of the rolling bank.
 // Let its smaller folds pick up speed while its wide end drifts.
 float turn=billowTurn(id,uMaterialP,uJetDrift)+3.5*age;
 float head=smoothstep(0.,.64,age),tail=smoothstep(.21,1.,age);
 // As the camera slips between the intakes let the old, dilute end
 // catch up. The volume still follows the full route. Only the compact
 // rolling portion at the leading edge has a translucent surface.
 float drawIn=smoothstep(.72,.823,uMaterialP);
 tail=mix(tail,head,.65*drawIn);
 float t=mix(tail,head,span);
 float wake=sin(3.141593*age);
 float twist=seed+.46*turn-5.25*t+.88*sin(5.*t+seed);
 float flutter=sin(11.3*t-.38*turn+1.93*v);
 float coil=twist+.22*v+.37*flutter;
 vec3 p=intakeArc(source,site.xyz,t,inkJetSource[id].z+1.7*top,metric);
 float r=mix(.52*params.y,.014,t)*(.83+.18*flutter);
 float curl=.15+.66*t;
 vec3 spiral=vec3(cos(coil),sin(coil),sin(1.4*coil+seed));
 // Let the sides of the fold lag the faster core as it doubles back.
 float rim=v*v;
 float eddy=sin(7.2*t-.41*turn+seed+2.15*v);
 float halfWidth=(.031+.37*params.y)*(.81+.16*sin(8.7*t+seed))*(1.-.58*t)*(1.-.46*drawIn);
 float width=halfWidth*v;
 vec3 edge=vec3(-spiral.y,spiral.x,cos(coil));
 vec3 sweep=textureLod(uInkEddies,vec3(.93*t-.038*turn,.27*v,age)+seed,1.).rgb-.5;
 vec3 shift=r*spiral+width*(edge+.83*sweep)+curl*.026*sin(4.*coil)*spiral;
 shift+=halfWidth*((.46*rim+.28*eddy)*spiral+(.72+.68*rim)*sweep);
 p+=shift/vec3(metric,1,1);
 vec3 screen=tankPoint(p,uCam,uAspect);
 gl_Position=vec4(umReceiver(swimPoint(screen.xy,screen.z))*2.-1.,1.-2.*screen.z,1.);
 vec3 tangent=(site.xyz-source)*vec3(metric,1,1)-5.25*r*edge;
 shadePly(cross(tangent,edge),halfWidth,p.z);
 vWhite=float(id%2);vAcross=v;vAlong=span;vFold=flutter;
 float line=.5+.5*sin(9.5*t-.83*turn+seed);
 vRay=.55*wake*line;
 // The return curls toward its receiver and thins into the body. Keep
 // one long shoulder through the turn instead of detached bright tips.
 float fringe=(1.-.87*rim)*(.67+.18*eddy);
 // The sheet thins as its banks pull apart, before a stretched veil
 // can cut a long straight edge through the open water between them.
 float reach=length((site.xyz-source)*vec3(metric,1,1))*(head-tail);
 // Disperse the long, thin portion before the camera crosses the
 // source. The compact roll at its head remains attached to the ink.
 float crossing=smoothstep(.695,.751,uMaterialP);
 fringe*=(1.-.88*drawIn)/(1.+(14.+68.*crossing)*reach*reach);
 fringe*=1.-.8*crossing*(1.-smoothstep(.05,.85,span));
 vDensity=swimVisibility(screen.xy,screen.z)*fringe*wake*wake*smoothstep(.0,.26,span)*(.63+.14*sin(seed+4.4*span)+.26*line);
 vCloth=vec2(.78*t-.076*turn+.098*flutter,.24*v+.08*sin(coil))+seed;
}
const float radii[${meridians.length}]=float[${meridians.length}](${meridians});
const vec4 neck[${neck.length}]=vec4[${neck.length}](${records(neck)});
vec4 neckAt(float h){
 float u=clamp((h-.235)/.765,0.,1.)*${neck.length-1}.;
 int i=min(int(u),${neck.length-2});u-=float(i);
 vec4 a=neck[max(i-1,0)],b=neck[i],c=neck[i+1],d=neck[min(i+2,${neck.length-1})];
 return b+.5*u*(c-a+u*(2.*a-5.*b+4.*c-d+u*(3.*(b-c)+d-a)));
}
float meridian(int type,float h){
 float t=clamp(h,0.,1.)*${stations-1}.;
 int i=min(int(t),${stations-2}),j=type*${stations}+i;
 return mix(radii[j],radii[j+1],t-float(i));
}
vec3 contractingSection(vec3 q,float tall,float mass,bool horse,float seed){
 // Match the forward deformation used by the worker as the liquid
 // contracts. The tighter, turned pieces pull in before the mane.
 float m=clamp(mass*(horse?1.:${TURNED_DRAW}),0.,1.);
 float smoke=1.-m*m*m*(10.+m*(-15.+6.*m));
 float y=q.y/tall;
 float winding=smoke*(1.8*(y-.5)+.37*sin(5.4*y+seed));
 float skirt=1.+smoke*(.18+.11*cos(8.*y+seed));
 vec2 bow=smoke*tall*vec2(.074*sin(5.7*y+.37*seed),.042*sin(5.*y+seed));
 q.y=(q.y-.5*tall)*(1.+.13*smoke)+smoke*.065*(q.x*sin(7.*y)+q.z);
 q.xz=skirt*mat2(cos(winding),sin(winding),-sin(winding),cos(winding))*q.xz+bow;
 return q;
}
${INK_CROWN_VS}
// The arriving strand rides up the piece. A second, lighter strand
// peels off into the wake, turns out of plane and folds back against
// the sheltered side. A third hangs back against the cut, washing
// over the last section before it polishes. The last is a small
// offshoot which rolls back through the outer fold.
void intakeFold(int id,float span,float v,int ply){
 float loose=ply==1?1.:0.,trail=ply==2?1.:0.,bud=ply==3?1.:0.;
 vec4 flow=uIntake[id],site=uCollector[id],pose=uPlyPose[id];
 vec3 view=uPlyView[id];
 float mass=flow.x,age=uGrowth[id].x;
 int type=int(uGrowth[id].y);
 bool horse=type==3;
 float wet=smoothstep(.003,.13,mass)*(1.-smoothstep(.75,.99,mass));
 wet*=view.z*smoothstep(.015,.16,age)*(1.-smoothstep(.89,1.,age));
 if(wet<.001||site.w<=0.){gl_Position=vec4(3,3,3,1);return;}
 float tall=texelFetch(uSites,ivec2(id,1),0).x;
 float seed=flow.z,hand=sculptureHand(seed);
 float phase=flow.y+seed;
 float side=ply==0||ply==2?-1.:1.;
 float lagAngle=intakeLag(side)+4.21*trail-.77*bud;
 float wind=phase+6.4*mass+lagAngle;
 // The curl, its wet grain and the mist outside it travel inwards
 // together. Let the returning edges trail by a fraction of a fold.
 float travel=intakeTravel(span,mass);
 float current=intakeCurrent(travel,phase+lagAngle);
 // Two feeders and their thinner returning edges follow the signed
 // contact front used by the volume march. Span zero lives in the
 // deposit. At span one the tail is still in the parent eddy.
 float crest=type==0?.798:type==1?.844:type==4?.90:.95;
 bool jaw=horse&&ply==1;
 float signY=horse&&!jaw?-1.:1.;
 float path=feedStation(horse,jaw,mass);
 // Split the broad stream into its eight tributaries above the cup.
 if(id==${IVORY_QUEEN}){
   float crown=smoothstep(.49,.76,mass);
   path=mix(path,.626,crown);
   wet*=1.-.83*crown;
 }
 float lag=.052*loose+.106*bud+.16*trail;
 float seat=path-signY*lag;
 if(horse&&ply==3)seat=.05+.13*smoothstep(.35,.80,mass);
 float pulse=sin(current+.73*sin(4.8*span+phase)+1.37*v);
 float sweep=sin(5.2*span+wind+.8*cos(phase));
 float fold=smoothstep(.035,.57,span);
 float slack=(1.-smoothstep(.62,.99,mass))*fold;
 float edge=smoothstep(.34,.94,abs(v));
 float swell=.81+.14*sin(8.3*span+wind)+.21*sweep;
 float tip=1.-smoothstep(.52,1.,span);
 float width=(.166-.029*loose+.022*trail-.061*bud)*tall*swell*(.49+.51*tip);
 float lengthwise=span+fold*(.023*v+.014*pulse);
 float pitch=.18+.058*sin(seed*2.52+phase)+.06*loose;
 float cant=wind+6.6*span+.62*sin(2.*phase-5.4*span)+.73*v;
 float lift=.085*sweep+.045*pulse+.067*loose*sin(8.*span+wind);
 float track=signY*(lengthwise*pitch-.037+lift*fold);
 if(ply==2){
  // The trailing face stays close to the advancing contact line.
  // Unroll more of it as the contact moves away from the foot.
  float reach=horse?.973-seat:seat-.084;
  track=signY*(.045-.74*reach*lengthwise+.69*lift*fold);
 }
 float h=seat+track+width*v*(.64+.16*cos(cant))/tall;
 float contact=mix(smoothstep(-.16,.024,h)*(1.-smoothstep(crest,crest+.153,h)),1.,smoothstep(.21,.46,span));
 h=clamp(h,.008,crest+.027);
 // Let the advancing edge tip over into a smaller reverse curl.
 float swing=span*(7.7+.72*cos(seed)+.74*loose+.55*sin(phase));
 float angle=windingAngle(seed,seat,mass,phase)+hand*(1.69*loose-swing+.31*sweep+bud*(1.34-.61*span));
 if(ply==2)angle=sculptureAngle(seed,h)+hand*(.87+.92*sweep+.78*sin(phase));
 angle+=fold*(.31*v+.23*pulse+.21*sin(2.*cant));
 vec3 uvw=vec3(1.07*travel,.27*v+.14*loose,.14*sin(phase))+seed;
 vec3 dye=textureLod(uInkEddies,uvw,.63).rgb-.5;
 vec3 jets=textureLod(uInkEddies,2.47*uvw+.27*dye,1.07).gbr-.5;
 vec3 ripple=dye+.49*jets;
 float widthLift=.38+.38*sin(cant)+.31*edge;
 float rise=width*(v*widthLift+.21*cos(2.6*v+cant));
 float billow=slack*(.056+.077*loose+.041*pulse+.052*sweep+.065*bud)*(1.-.72*trail);
 float root=smoothstep(.0,.095,span);
 float film=tall*(.014+billow+fold*.022*pulse)+rise;
 float hook=slack*loose*smoothstep(.26,.77,span);
 float curl=9.7*span+wind+.79*v;
 film+=tall*.091*hook*cos(curl);
 float radius=meridian(type,h);
 vec3 center=vec3(0.,tall*h,0.),outward=vec3(1.,0.,0.),up=vec3(0.,1.,0.);
 vec2 radiiAt=vec2(radius);
 if(horse){
   vec4 head=neckAt(h);
   float bend=smoothstep(.199,.274,h);
   vec2 tangent=normalize(neckAt(h+.04).xy-neckAt(h-.04).xy+vec2(0.,.0001));
   center.xy=mix(center.xy,head.xy,bend);
   radiiAt=mix(radiiAt,head.zw,bend);
   up.xy=normalize(mix(up.xy,tangent,bend));
   outward.xy=vec2(up.y,-up.x);
 }
 float c=cos(angle),s=sin(angle);
 vec3 radial=c*outward+vec3(0.,0.,s);
 vec3 q=center+(.68+.32*root)*(c*radiiAt.x*outward+vec3(0.,0.,s*radiiAt.y)+radial*film);
 // Narrow filaments lag their neighbours, pulling out a pair of
 // small curls at each shoulder. Taper them before the sheet ends.
 float loop=14.8*span+wind+2.81*v+2.24*ripple.x;
 float flick=slack*(1.-.76*trail)*tip;
 q+=tall*flick*(.055+.044*bud)*(cos(loop)*up+sin(loop)*radial);
 q+=tall*fold*((.054+.105*slack+.103*edge)*ripple+.084*hook*sin(curl)*up);
 q=contractingSection(q,tall,mass,horse,seed);
 // Use exactly the carving's perspective ray and depth convention. The
 // far side is occluded by the wet body even on a steeply banked pass.
 vec3 cs=cos(pose.xyz),sn=sin(pose.xyz);
 mat2 yaw=mat2(cs.x,-sn.x,sn.x,cs.x),roll=mat2(cs.y,-sn.y,sn.y,cs.y);
 q.xz=yaw*q.xz;q.xy=roll*q.xy;
 float distance=-dot(q.yz,vec2(sn.z,cs.z));

 vec2 local=vec2(q.x,dot(q.yz,vec2(cs.z,-sn.z)));
 // The outer arc opens in the water around the moving body. Twist
 // its cross-section through the flow, carrying rolled lobes inward
 // before the film turns under the skin and thickens the silhouette.
 float reach=smoothstep(.19,.62,span+.034*ripple.g)*(1.-.90*trail-.21*bud);
 vec3 arm=intakeOrbit(seed,side,mass,phase,span);
 vec2 normalArm=normalize(arm.xy);
 vec2 tangent=vec2(-normalArm.y,normalArm.x);
 float wave=current+1.47*v;
 float marg=.12*span+.076;
 float rib=sin(wave)+.52*sin(wave+6.8*span+1.36*sin(wave));
 float plume=.78*v*marg*(1.+.37*pulse)+.047*rib+.13*ripple.r;
 arm.xy+=normalArm*plume+tangent*(.045*cos(wave)+.086*ripple.b+.057*v*sweep);
 arm.z+=marg*v*sin(cant)+.063*cos(wave);
 float extent=intakeScale(site.w*tall);
 arm*=extent;
 distance=mix(distance,arm.z*tall,reach);
 float z=pose.w+distance,mag=pose.w/max(.051,z);
 vec2 offset=mix(local-view.xy*distance,arm.xy*tall,reach);
 mag=mix(mag,1.,reach);
 vec2 uv=site.xy+offset*mag*site.w/vec2(uAspect,1.);
 float depth=clamp(site.z-.021*distance,.01,.98);
 gl_Position=vec4(umReceiver(uv)*2.-1.,1.-2.*depth,1.)*max(.051,z);
 vec3 normal=radial-up*(.26+.48*v+.33*sin(cant))+.51*ripple;
 normal.xz=yaw*normal.xz;normal.xy=roll*normal.xy;
 normal.yz=mat2(cs.z,sn.z,-sn.z,cs.z)*normal.yz;
 normal.y=-normal.y;
 normal=mix(normal,vec3(normalArm*(.46+.33*v),.69+.24*cos(wave)),reach);
 shadePly(normal,width*site.w*mag*mix(1.,extent,reach),depth);
 vWhite=flow.w;vAcross=v;vAlong=span;vFold=pulse;vExchange=-1.;
 float race=.5+.5*cos(current+.73*v+.95*ripple.g);
 if(gl_VertexID>=${TENDRIL_VERTICES}){
   // Cross sections of the same moving film travel from the roll to
   // the contact. The deposited surface occludes the far side of each
   // curl. These translucent edges never occlude the growing contour.
   vec2 corner=vec2(gl_VertexID&1,(gl_VertexID-${TENDRIL_VERTICES})>>1)*2.-1.;
   float pressure=.98+.26*race+.17*pulse+.21*sweep;
   float radius=tall*mix(.11,.275,smoothstep(.04,.79,span))*pressure*extent;
   vec2 spread=radius*site.w*mag*corner/vec2(uAspect,1.);
   float soft=smoothstep(.34,1.67,pose.w);
   gl_Position=vec4(umReceiver(uv+spread)*2.-1.,1.-2.*depth,1.);
   vExchange=-2.;vCloth=corner;
   vSurface=vec4(normalArm,seed+1.23*side+2.3*bud,hand);
   vRay=phase;vFold=current;vAlong=travel;
   vDensity=wet*mix(.73,1.27,flow.w)*(.072+.150*race)*contact*(1.-.51*trail-.41*bud)*soft
            *smoothstep(.01,.17,span)*(1.-smoothstep(.70,1.,span))*extent*extent;
   return;
 }
 vDensity=wet*contact*smoothstep(.04,.21,z)*root*(3.15-.6*loose-.9*trail-.76*bud)
          *(.43+.86*race+.34*dye.r)*(.68+.40*tip)*(1.-.39*reach)
          *mix(1.,extent*extent,smoothstep(.065,.64,span));
 vRay=wet*(.27+.92*race)*(.72+.28*fold);
 vCloth=vec2(1.34*travel+.077*sin(phase)+.047*pulse,
             .52*v+.097*sweep+.059*ripple.g)+seed+loose;
}
void main(){
 vRay=0.;vExchange=0.;
 int instance=gl_InstanceID;
 if(gl_VertexID>=${TENDRIL_VERTICES}){
  int strand=instance/${beads},id=strand/${plies};
  vec4 flow=uIntake[id];
  // A whole period of the held clock must return the exact same
  // sample set. Extinction tapers to zero at both ends of the path.
  float span=fract((float(instance%${beads})+.5)/${beads}.-intakeTravel(0.,flow.x)-flow.y/6.28318531);
  intakeFold(id,span,0.,strand%${plies});return;
 }
 if(uFeeding)instance+=${TENDRIL_COUNT+INTAKE_COUNT};
 if(instance>=${sheets*across} && instance<${TENDRIL_COUNT}){
  exchangePly(tips[instance-${sheets*across}],0.,0.,true);return;
 }
 if(instance>=${sheets*across})instance-=${tips.length};
 int strip=instance/${across};
 float span=float(gl_VertexID/2)/${along}.;
 float v=-1.+2.*float(instance%${across} + gl_VertexID%2)/${across}.;
 if(strip>=${sheets}+32){
  int arm=strip-${sheets}-32;
  if(arm>=${32*plies}){
   crownThread(arm-${32*plies},span,v);return;
  }
  intakeFold(arm/${plies},span,v,arm%${plies});return;
 }
 if(uMaterialP>=.828){gl_Position=vec4(3,3,3,1);return;}
 if(strip>=${sheets}){wakePly(strip-${sheets},span,v);vDensity*=1.-smoothstep(.784,.828,uMaterialP);return;}
 if(uMaterialP>=${CLOUD_GATHER_END}){gl_Position=vec4(3.,3.,0.,1.);return;}
 if(strip>=${ribbons.length}){
   int stripPart=strip-${ribbons.length};
   exchangePly(stripPart/2,.5*(span+float(stripPart%2)),v,false);return;
 }
 vec4 record=ribbons[strip];int id=int(record.x);
 vec4 params=plumeFlowParams(id,uMaterialP,uAspect),pose=plumeLipPose(id,params,uAspect);
 if(id==0)params.y*=ridgeBloom(uBloomP);
 float seed=record.w,reach=record.z,side=sign(record.y);
 bool returning=abs(record.y)>1.;
 vec4 upper=uCloudIntakes[2*id],lower=uCloudIntakes[2*id+1];
 vec2 pull=vec2(inkPull(upper.w,uMaterialP),inkPull(lower.w,uMaterialP));
 float opening=smoothstep(.026+.015*cos(seed),.127+.032*sin(seed)+.088*(1.-reach),params.x);
 float turn=billowTurn(id,uMaterialP,uJetDrift);
 float front=opening*(.94+.06*sin(.48*turn+seed))*(1.-smoothstep(.32,1.,pull.y));
 if(front<.003){gl_Position=vec4(3.,3.,0.,1.);return;}
 // A streak emerging from one face of the cap lags behind its neighbour.
 float s=span*front*(1.-.17*smoothstep(-.1,.72,v)*span);
 vec3 normal;float width;
 vec3 q;
 if(returning)q=returnPly(s,v,seed,turn,reach,side,normal,width);
 else q=scrollPly(s,v,seed,turn,.94*reach,side,normal,width);
 // Momentum carries the rim past the nose. The outer margin opens
 // first, then the flank overtakes it and pulls the lip back up.
 float shedTime=params.x+.021*cos(1.8*seed);
 float throwOut=smoothstep(.036,.169,shedTime)*(1.-smoothstep(.163,.489,shedTime));
 float bankBack=smoothstep(.139,.375,shedTime)*(1.-smoothstep(.392,.581,shedTime));
 float margin=smoothstep(.012,.35,s);
 float smoke=1.-smoothstep(.465,.69,uMaterialP);
 float swing=side*margin*((returning?.62:.87)*throwOut-.54*bankBack
                 +.23*(throwOut+bankBack)*sin(4.9*s+.54*turn+seed));
 // Keep each thin ply close to its own shoulder. The advancing nose
 // turns up into the water it displaced instead of trailing a loop.
 swing=mix(swing,-side*margin*(.24+.31*bankBack),smoke);
 q.y*=1.-.24*smoke;
 q.z-=smoke*.19*margin;
 q.x*=1.-.17*smoke*margin;
 mat2 swivel=mat2(cos(swing),sin(swing),-sin(swing),cos(swing));
 q.xy=swivel*q.xy;normal.xy=swivel*normal.xy;
 q.x*=1.+(.32*throwOut+.12*bankBack)*margin;
 q.z+=.32*margin*(throwOut+bankBack)*sin(9.7*s+seed-turn);
 width*=1.+.34*throwOut;
 vec2 tilt=pose.zw*plumeHeadTilt(params.w,params);
 // In the lighter, slower return current the rising ply trails the
 // lateral turn of the nose and stretches farther into clear water.
 if(returning)tilt*=1.-.33*smoothstep(.03,.59,s);
 q=plumeTurnVector(q,tilt);normal=plumeTurnVector(normal,tilt);
 // Follow the same pressure wave as the bank underneath. The
 // leading edge lifts before the distal roll swings out above it.
 float surge=plumePressure(id,turn,1.52+4.6*s);
 float lift=plumePressure(id,turn,2.2+4.6*s);
 q.xz*=1.+.21*surge;
 q.y-=.30*lift*s+.12*surge;
 float metric=mix(max(${PLUME_MIN_ASPECT},uAspect),max(1.,uAspect),.5*(pull.x+pull.y));
 vec3 origin=vec3(pose.x,params.w,pose.y);
 vec3 cap=intakeArc(origin,lower.xyz,pull.y,inkJetSource[id].z,metric);
 float winding=(sin(inkJetSource[id].z)<0.?-1.:1.)*2.85*pull.y;
 mat2 wind=mat2(cos(winding),sin(winding),-sin(winding),cos(winding));
 q.xz=wind*q.xz;normal.xz=wind*normal.xz;
 float size=(1.-.79*pull.y)*params.y;
 vec3 tank=cap+q*size/vec3(metric,1,1);
 vec3 screen=tankPoint(tank,uCam,uAspect);
 gl_Position=vec4(umReceiver(swimPoint(screen.xy,screen.z))*2.-1.,1.-2.*screen.z,1.);
 shadePly(normal,width*size,tank.z);
 float label=s-.046*turn;
 vWhite=float(id%2);vAcross=v;vAlong=span;vFold=sin(12.6*label+seed);
 // A travelling edge of light rounds the outside, then breaks up
 // inside the scroll. Follow the roll in both directions of travel.
 float line=.56*lift+.22+.22*cos(8.4*s-.56*turn+seed+.67*vFold);
 vRay=line*line*(.64+.47*reach);
 // As the branch turns inward, shed the trailing end first. The free
 // fibre meets the bank in a soft shoulder, never an isolated hook.
 float shed=1.-smoothstep(.49,.97,span+.35*pull.y);
 if(returning)shed*=.51+.18*throwOut;
 shed*=1.+.23*throwOut-.16*bankBack;
 // The outside sheet mixes into the shoulder before the whole
 // column banks into its receivers. Its core continues to roll.
 shed*=1.-.68*smoothstep(.386,.674,uMaterialP);
 shed*=1.-smoke*(returning?.68:.39);
 vDensity=swimVisibility(screen.xy,screen.z)*(.91+.49*line)*shed*smoothstep(.04,.51,opening)*(1.-smoothstep(.15,.70,max(pull.y,.83*pull.x)))
          *smoothstep(0.,.13,span)*(.43+.45*reach);
 vCloth=vec2(1.4*label+.071*v+.079*sin(7.1*s+.28*turn),.38*v+.14*sin(6.*s+seed))+vec2(.19,.31)*seed;
}`;

export const INK_TENDRIL_FS=/*glsl*/`#version 300 es
precision highp float;
in vec4 vSurface;
in float vDepth;
in vec2 vCloth;
in float vAcross,vAlong,vDensity,vFold,vRay;
flat in float vWhite,vExchange;
uniform highp sampler3D uInkEddies;
uniform sampler2D uInkFolds;
uniform float uMaterialP;
uniform bool uDepthPass;
out vec4 ink;
${INK_CROWN_FS}
// At the turning tip, denser dye overtakes the outside of the filament
// and rolls back over it. Integrate a small vortex ring in the tangent
// frame of this fold. It opens onto the parent rather than closing into
// a separate bubble.
vec4 tipCloud(){
 vec2 at=vCloth;
 float rr=dot(at,at);
 if(rr>1.||vDensity<.005)discard;
 float halfRay=sqrt(1.-rr),stepSize=2.*halfRay/12.;
 float seed=vSurface.w,turn=vFold;
 vec3 direction=vSurface.xyz;
 float transmission=1.,sun=0.;
 vec3 bias=seed*vec3(.75,1.52,.86)+vec3(.05*cos(turn),-.036*turn,.09*sin(turn));
 float roll=1.2+1.43*smoothstep(.24,.71,vAlong)+.49*sin(seed+.77*turn);
 for(int j=0;j<12;j++){
   vec3 p=vec3(at,halfRay-(float(j)+.5)*stepSize);
   float axial=dot(direction,p);
   vec3 radial=p-direction*axial;
   float r=length(radial);
   float petal=sin(dot(radial,vec3(6.,3.,-5.))+seed+.68*turn);
   float crown=sin(dot(radial,vec3(-3.,7.,4.))-.42*turn+1.3*seed);
   // The heavy front flares into petals. A thinner sheet backrolls
   // between them and dark water shows through at their roots.
   vec2 d=vec2(r-.49-.07*petal,axial+.05-.093*crown);
   float spin=(roll+.56*petal)*exp(-5.4*dot(d,d));
   vec2 arc=mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*d;
   vec3 trace=p+radial*((arc.x-d.x)/max(.025,r))+direction*(arc.y-d.y);
   vec4 eddy=textureLod(uInkEddies,.68*trace+bias,.22)-.5;
   vec4 fine=textureLod(uInkEddies,1.57*trace+.21*eddy.xyz+bias,1.02)-.5;
   vec3 q=p+.38*eddy.xyz+.21*fine.xyz;
   float h=dot(q,direction),w=length(q-h*direction);
   float bonnet=1.43*w*w+3.9*(h+.49*w*w-.15)*(h+.49*w*w-.15);
   float stem=9.*w*w+1.38*(h+.39)*(h+.39);
   float body=1.-smoothstep(.09,.95,min(bonnet+.18*petal,stem));
   float pocket=length(arc+.116*eddy.xz);
   float lip=exp(-26.*pocket*pocket);
   float silk=1.-abs(1.64*eddy.a+.45*fine.a);
   float vein=arc.x+.31*arc.y-.064+.085*fine.g;
   float foam=exp(-97.*vein*vein-.79*arc.y*arc.y)*lip;
   float returnVeil=sin(16.*arc.y+27.*arc.x+2.8*eddy.a+7.*fine.g);
   float dye=(.78*body+.43*lip+.73*foam)*(.39+.30*silk+.67*eddy.g+.53*fine.r)
             *(1.-smoothstep(.48,.97,dot(p,p)))*(.92+.37*returnVeil);
   float weight=transmission*(1.-exp(-max(.0,dye)*vDensity*stepSize));
   sun+=weight*(.53+.33*p.y-.18*p.x+.53*eddy.b+.45*fine.b+.24*silk*lip-.21*body+.41*foam+.13*returnVeil);
   transmission-=weight;
 }
 float alpha=1.-transmission;
 if(alpha<.007)discard;
 float light=clamp(sun/alpha,0.,1.);
 vec3 carbon=vec3(.012,.025,.045)+light*light*vec3(.17,.25,.38);
 vec3 pearl=mix(vec3(.21,.35,.47),vec3(1.,.968,.89),smoothstep(.16,.90,light));
 return vec4(mix(carbon,pearl,vWhite)*alpha,alpha);
}
// Shade a lobed cross-section rather than a uniformly filled disc.
// The inner filament rolls back inside its diffusing envelope. Both
// scales of texture move in the same material coordinates as the film.
vec4 feedingCurl(){
 vec2 p=vCloth;
 float r=dot(p,p);
 if(r>1.||vDensity<.002)discard;
 float hand=vSurface.w,seed=vSurface.z;
 vec2 n=vSurface.xy;
 vec2 q=vec2(dot(p,n),dot(p,vec2(-n.y,n.x)));
 float wind=vFold;
 float a=hand*(2.9+.87*sin(wind))/(1.+4.3*r);
 vec2 curl=mat2(cos(a),sin(a),-sin(a),cos(a))*q;
 vec3 chart=vec3(.54*curl+.07*vec2(sin(wind),cos(wind)),1.42*vAlong+.084*sin(vRay)+.37*sin(wind))+seed;
 vec4 eddy=textureLod(uInkEddies,chart,.43)-.5;
 vec4 fine=textureLod(uInkEddies,chart*2.58+.34*eddy.xyz,.85)-.5;
 vec3 wall=textureLod(uInkFolds,.31*curl+.23*eddy.rb+vec2(.26*vAlong,.058*cos(wind))+seed,.74).rgb-.5;
 vec2 lobe=q+.38*eddy.xz+.21*fine.yz+.11*wall.xy;
 float body=dot(lobe,lobe);
 float rim=1.-smoothstep(.0,.29,abs(.34-body+.23*eddy.a));
 float veil=(1.-smoothstep(.09,.87,body))*(1.-smoothstep(.60,.99,r));
 float tau=vDensity*veil*max(.13,.75+.78*eddy.g+.73*fine.x+.69*wall.g+.25*rim);
 float alpha=1.-exp(-tau);
 if(alpha<.003)discard;
 float glow=clamp(.35+.31*p.y-.13*p.x+.54*eddy.z+.46*fine.g+.69*wall.b+.23*rim,0.,1.);
 vec3 blue=vec3(.004,.010,.027)+glow*glow*vec3(.19,.31,.42);
 vec3 pearl=mix(vec3(.23,.39,.53),vec3(1.,.973,.89),smoothstep(.02,.74,glow));
 return vec4(mix(blue,pearl,vWhite)*alpha,alpha);
}
void main(){
 if(vExchange< -2.5){ink=crownLight();return;}
 if(vExchange< -1.5){ink=feedingCurl();return;}
 if(vExchange>1.5){ink=tipCloud();return;}
 // Both studies travel with the same piece of dye. Footprint-filter the
 // smaller striations before they reach a pixel in the distant plumes.
 vec3 normal=vSurface.xyz;
 normal*=inversesqrt(max(dot(normal,normal),1.e-24));
 normal.xy*=2.*smoothstep(-.12,.12,normal.z)-1.;
 normal.z=abs(normal.z);
 float grazing=1.-smoothstep(.16,.79,normal.z);
 vec3 study=textureLod(uInkFolds,vCloth,vSurface.w).rgb-.5;
 vec2 grain=textureLod(uInkFolds,1.75*vCloth+.13*study.bg,vSurface.w+1.).gb-.5;
 float edge=abs(vAcross+.33*study.g+.17*grain.x);
 float margin=(1.-smoothstep(.14,.98,edge))*(1.-smoothstep(.50,.973,abs(vAcross)));
 float tip=1.-smoothstep(vExchange<-.5?.70:.53,1.,vAlong);
 // Fade fine veins with the projected width used for the fold texture.
 // Neighbouring fragment derivatives vary on the subpixel triangles at
 // a folded lip, even on an exact rewind to the same pose.
 float footprint=exp2(vSurface.w)*(1.67+.98*grazing)/160.;
 float fine=1.-smoothstep(.11,.50,footprint);
 // The sheet is longer than it is wide. Estimate both spans in
 // its own frame to keep end-on folds soft and repeatable too.
 vec2 projected=vec2(.68,.42)*footprint;
 margin*=1./(1.+3.7*footprint*footprint+13.*dot(projected,projected));
 float offset=.22*vFold+.57*study.b+.19*grain.x;
 float primary=vAcross+.20-offset,secondary=vAcross-.56-.43*study.g-.14*vFold;
 float warp=sin(12.*vCloth.y+2.83*vFold+.68*grain.x);
 float threads=.5+.5*fine*cos(18.*(vAcross-offset)+2.8*warp+3.91*grain.x);
 float layers=exp(-5.6*primary*primary)+.55*exp(-14.*secondary*secondary);
 float pocket=smoothstep(-.22,.18,study.g+.48*grain.x+.085*vFold);
 float lace=(.54+.82*pocket)*(.85+.22*threads);
 float wash=(.34+.25*smoothstep(-.23,.21,study.b+.36*grain.x))*exp(-1.7*vAcross*vAcross);
 // A pleat that turns back under itself can present a sharp strip
 // silhouette even while its material edge is soft. Let the projected
 // change in area attenuate that tangent on a subpixel crossing.
 float turn=.2*projected.x*projected.y;
 float opening=1./(1.+184.*turn+32.*dot(projected,projected));
 // Even close to the eye, the film thins at a grazing angle.
 float slope2=(1.-normal.z*normal.z)/max(.08,normal.z*normal.z);
 float grazingLoss=1./(1.+.52*slope2);
 opening*=mix(grazingLoss,1.,smoothstep(.67,.79,uMaterialP));
 float tau=vDensity*margin*tip*(.71+.16*vFold)*(layers*lace+wash)
          *(1.-.68*grazing)*opening;
 // At a rapid turn a stretched sheet can fold across its own face.
 // Thin these compressed crossings before the lace is composited.
 float area=1.;
 if(vExchange>.5||(vExchange==0. && uMaterialP<.65)){
  float press=abs(dFdx(vAcross)*dFdy(vAlong)-dFdy(vAcross)*dFdx(vAlong));
  area=1./(1.+1420.*press+16.*fwidth(vAcross));
 }
 if(vExchange==0. && uMaterialP<.65){
  // The outside scroll shears out as the jet accelerates. Break its
  // lifting edge into narrow strands before the saddle folds over.
  vec3 dye=textureLod(uInkEddies,vec3(1.82*vCloth,.21*vFold+.67*vAlong),vSurface.w+.32).rgb-.5;
  float bank=smoothstep(-.30,.24,dye.x+.44*study.g+.23*dye.b);
  float veil=.29+.76*bank+.39*threads*bank;
  tau*=mix(1.22*area*veil/(1.+.61*tau),1.,smoothstep(.57,.65,uMaterialP));
 }
 if(vExchange>.5){
  // A wet inner cord, a translucent lifting veil, then scattered fine
  // returns. Break the boundary before a fold grazes the camera.
  vec3 at=vec3(vCloth*vec2(2.72,1.11),.08*vFold+.35*vAlong);
  vec3 drift=textureLod(uInkEddies,at,.74+vSurface.w).rgb-.5;
  vec3 flow=textureLod(uInkEddies,2.53*at+.34*drift,1.1+vSurface.w).rgb-.5;
  float slip=vAcross+.37*drift.y+.19*flow.x+.10*vFold;
  float filament=sin(24.*slip+6.*drift.x+9.*flow.z);
  float cord=.47*exp(-5.*slip*slip)+.61*exp(-31.*pow(abs(slip+.13*filament),2.));
  float wet=.52+.23*filament+.78*drift.x+.74*flow.z;
  float fade=smoothstep(.0,.88,wet+.21*cord);
  tau*=(.23+cord+.58*fade)*(.19+.86*fade)*area;
  study+=.46*drift+.38*flow;
 }
 // A captive fold stretches into ropes just before the liquid sets.
 // Marbling carries across the broad face, then breaks up into narrower
 // eddies as it rolls under. Use the projected width to soften small curls.
 float lip=0.;
 if(vExchange<-.5){
   vec3 at=vec3(vCloth*vec2(1.52,1.87),.26*vFold+.37*vAlong);
   vec3 eddy=textureLod(uInkEddies,at,.31+vSurface.w).rgb-.5;
   vec3 swirl=textureLod(uInkEddies,2.47*at+.56*eddy,.8+vSurface.w).rgb-.5;
   float slip=vAcross+.16*vFold+.55*eddy.y+.34*swirl.x+.14*warp;
   float thread=sin(17.*slip+5.4*eddy.r+4.1*grain.y)*fine;
   float split=.28+.12*warp+.21*study.r;
   float filament=abs(slip)-split;
   float vein=exp(-41.*filament*filament);
   float crest=1.-abs(thread);
   float stain=smoothstep(-.33,.33,eddy.r+.69*swirl.b+.91*study.g+.23*thread);
   float glow=clamp(.43+.32*stain+.25*threads+.37*grain.x,.0,1.);
   float raised=.46+.54*stain;
   float veil=(.42+.94*vein+.32*stain)*(.17+1.32*stain);
   // A return fold doubles up at a tangent. Keep its wispy end
   // luminous but transmissive, even when several faces overlap.
   tau*=veil*(.65+.35*raised)*mix(1.,1.20,vWhite);
   tau/=1.+(.21+.45*vWhite)*tau;
   study+=.51*eddy+.37*swirl;
   lip=fine*glow*(.11+.56*crest*crest+.53*vein)*(.58+.65*vRay);
 }
 float coverage=1.-exp(-tau);
 // The loose membrane still transmits the much darker wet curls
 // underneath. Only optically dense folds can close off their depth.
 if(coverage<(uDepthPass?.007+smoothstep(.655,.705,uMaterialP):.007))discard;
 float sideLight=.5+.5*dot(normal,normalize(vec3(-.42,-.72,.55)));
 float silver=clamp(.17+.56*sideLight+.71*study.b+.19*grain.y+.11*(1.-pocket),0.,1.);
 vec3 carbon=mix(vec3(.008,.018,.036),vec3(.171,.245,.382),silver*silver*(1.-.63*coverage));
 vec3 pearl=mix(vec3(.33,.426,.535),vec3(1.,.963,.89),silver);
 // Only thin, lit folds transmit colour from the overhead window.
 // The illuminated turn modulates the relief, never the pigment mass.
 float sheen=sideLight*(1.-coverage)*(.24+.76*grazing)*(.53+.30*threads+.32*vRay);
 carbon+=vec3(.126,.113,.225)*sheen;
 pearl+=vec3(.153,.184,.216)*sheen;
 if(vExchange<-.5){
   vec3 glint=lip*(.31+.69*sideLight)*mix(vec3(.38,.72,.89),vec3(.79,.8,.84),pocket);
   carbon+=1.12*glint*vec3(.75,1.02,1.13);
   pearl=min(pearl+.28*glint,vec3(1.,.984,.953));
 }
 vec3 dye=mix(carbon,pearl,vWhite);
 dye=mix(dye,vec3(.14,.33,.39),.33*(1.-smoothstep(.06,.80,vDepth)));
 ink=vec4(dye*coverage,coverage);
}`;
