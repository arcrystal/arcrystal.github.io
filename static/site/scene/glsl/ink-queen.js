import { inkOwners } from '../ink-assembly.js';
import { DETAIL, TALL } from '../staunton.js';

// The material registers are in drop order, independently of the board.
export const IVORY_QUEEN=inkOwners().findIndex(owner=>owner.slot===27);
export const CROWN_FINGERS=8;
const [reach,height,pearl,rim,rimY]=DETAIL.tines;

// One wet thread for each actual tine. It starts in the turning of the
// cup, coils around the individual finger and rolls over the little
// sphere. The tangent of the last curl then sinks into the pearl.
export const INK_CROWN_VS=/*glsl*/`
void crownThread(int finger,float span,float v){
 const int id=${IVORY_QUEEN};
 const float tall=${TALL.Q.toFixed(8)},bead=${pearl};
 const vec2 socket=vec2(${(.9*rim).toFixed(8)},${(rimY-.012).toFixed(8)});
 const vec2 tip=vec2(${reach.toFixed(8)},${height.toFixed(8)});
 vec4 flow=uIntake[id],site=uCollector[id],pose=uPlyPose[id];
 vec3 view=uPlyView[id];
 float mass=flow.x;
 bool spindle=finger==${CROWN_FINGERS};
 float a=6.28318531*float(finger)/${CROWN_FINGERS}.;
 vec2 direction=vec2(cos(a),sin(a));
 // The same x and z delay as the pressure front climbing the rim.
 float delay=spindle?.024:.73*tip.x*dot(direction,vec2(.37,.18));
 float age=mass-delay;
 float wet=smoothstep(.48,.632,age)*(1.-smoothstep(.801,.942,age));
 wet*=view.z*(1.-smoothstep(.92,.989,mass))*smoothstep(.062,.23,site.w);
 if(wet<.001||site.w<=0.){gl_Position=vec4(3,3,3,1);return;}
 float hand=sculptureHand(flow.z);
 float seed=flow.z+2.397*float(finger);
 float phase=flow.y+seed;
 float climb=smoothstep(.494,.765,age),loose=1.-smoothstep(.595,.831,age);
 float run=span*(.34+.66*climb);
 float spin=phase+6.7*age;
 float wave=sin(11.*run-spin+.62*v);
 float puff=sin(7.7*run+2.*phase+.23*v);
 vec3 eddy=textureLod(uInkEddies,vec3(.59*run-.13*age,.17*v,.12*sin(phase))+seed,.73).rgb-.5;
 // The trace curves along the flared lip and banks sharply upwards
 // on leaving it. Work in the finger's sloping radial plane.
 float cup=smoothstep(.0,.43,run);
 float rise=smoothstep(.33,.85,run);
 float turn=hand*(1.-cup)*(.99+.22*sin(seed)+.17*cos(phase));
 float azimuth=a-turn;
 vec3 radial=vec3(cos(azimuth),0.,sin(azimuth));
 vec3 side=vec3(-radial.z,0.,radial.x);
 vec2 axis=normalize(tip-socket);
 vec3 outer=radial*axis.y-vec3(0.,axis.x,0.);
 vec2 center=mix(socket,tip,rise);
 float h=mix(.667,socket.y/tall,cup);
 center=mix(vec2(meridian(1,h),h*tall),center,cup);
 // Roll around the shank, open into the water, then close about the
 // pearl. Its radius comes from the same cut that receives the ink.
 float roll=hand*(7.82*run-5.24*climb+.41*wave)+phase;
 float arc=smoothstep(.67,1.,run);
 float beadTurn=arc*2.78;
 float reach=mix(.024,.011,rise)+.009+.014*wave*loose;
 reach=mix(reach,bead*cos(beadTurn)+.006,smoothstep(.52,.80,run));
 float pulse=.5+.5*sin(12.2*run-9.*age-phase+.71*v);
 float fringe=(.029+.008*puff+.009*pulse)*(1.-.33*rise);
 float drift=loose*(.58+.42*sin(seed+1.3))*smoothstep(.03,.50,run);
 vec3 q=radial*center.x+vec3(0.,center.y,0.);
 vec3 normal=outer*cos(roll)+side*sin(roll);
 q+=mix(radial*(.018+.043*loose),normal*reach,cup);
 q+=vec3(0.,bead*sin(beadTurn),0.);
 q+=drift*(outer*(.095+.042*puff)+side*(.051*wave+.10*hand));
 q+=fringe*v*(side*cos(roll)-outer*sin(roll));
 // The middle finial remains turned. Wind one last thread out of
 // the hollow between the outer fingers, leaving daylight on each side.
 if(spindle){
   float station=.811+.19*run;
   float radius=meridian(1,station)+.006+.015*loose+.005*puff;
   float angle=phase+hand*(8.47*run-3.7*climb+.25*wave);
   normal=vec3(cos(angle),0.,sin(angle));
   fringe*=1.28;
   q=normal*(radius+.53*fringe*v)+vec3(0.,station*tall+fringe*v,0.);
 }
 q+=(.011+.026*drift)*eddy;
 // The threads move in the receiver's coordinates and respect
 // the depth of the close crest and of any piece crossing the view.
 q=contractingSection(q,tall,mass,false,flow.z);
 vec3 cs=cos(pose.xyz),sn=sin(pose.xyz);
 mat2 yaw=mat2(cs.x,-sn.x,sn.x,cs.x),bank=mat2(cs.y,-sn.y,sn.y,cs.y);
 q.xz=yaw*q.xz;q.xy=bank*q.xy;
 float distance=-dot(q.yz,vec2(sn.z,cs.z));
 float z=pose.w+distance,mag=pose.w/max(.051,z);
 vec2 local=vec2(q.x,dot(q.yz,vec2(cs.z,-sn.z)));
 vec2 uv=site.xy+(local-view.xy*distance)*mag*site.w/vec2(uAspect,1.);
 float depth=clamp(site.z-.021*distance,.01,.98);
 gl_Position=vec4(umReceiver(uv)*2.-1.,1.-2.*depth,1.)*max(.051,z);
 normal.xz=yaw*normal.xz;normal.xy=bank*normal.xy;
 normal.yz=mat2(cs.z,sn.z,-sn.z,cs.z)*normal.yz;
 shadePly(normal,fringe*site.w*mag,depth);
 vExchange=-3.;vWhite=1.;vAcross=v;vAlong=span;vRay=pulse;vFold=wave;
 vCloth=vec2(.54*run-.29*age+.05*sin(phase),.23*v+.048*wave)+seed;
 vDensity=wet*smoothstep(.0,.23,span)*(1.-smoothstep(.78,1.,span))*smoothstep(.08,.21,z);
}
`;

export const INK_CROWN_FS=/*glsl*/`
vec4 crownLight(){
 vec3 dye=textureLod(uInkFolds,vCloth,vSurface.w).rgb-.5;
 float d=vAcross+.32*dye.r+.14*vFold;
 float flank=d-.44-.163*dye.g;
 float cord=exp(-6.1*d*d);
 float fringe=exp(-26.*flank*flank);
 float width=160.*exp2(-vSurface.w);
 float fine=smoothstep(2.,11.,width);
 float pigment=(1.6*cord+.61*fringe+.26)*(1.-smoothstep(.52,.984,abs(vAcross)));
 float tau=vDensity*pigment*(.71+.37*vRay+.31*dye.b)*smoothstep(.8,3.8,width);
 float coverage=1.-exp(-tau);
 if(coverage<.005)discard;
 float light=.51+.29*dot(vSurface.xyz,vec3(-.53,.69,.49))+.45*dye.g+.19*vRay;
 vec3 ivory=mix(vec3(.24,.38,.48),vec3(.99,.949,.84),smoothstep(.13,.88,light));
 ivory+=vec3(.21,.17,.12)*fine*fringe*light;
 return vec4(ivory*coverage,coverage);
}
`;
