import { PLUMES, PLUME_MIN_ASPECT, TANK_GLSL, INK_PLUME_VORTEX_GLSL } from '../ink-tank.js';
import { CLOUD_GATHER_START, CLOUD_GATHER_END } from '../ink-material-config.js';

// A broad ply rides over one lobe and stretches into a smaller, oblique
// vortex. Leave open water between these rolls: the near banks get a second
// shorter ply, while the distant banks each show a single lifted margin.
const ribbons=PLUMES.flatMap(plume=>{
  const side=(plume.id%3===0?-1:1),a=side<0?Math.PI:0;
  const yaw=a+side*(.15+.37*Math.sin(1.7*plume.seed));
  const reach=plume.id===0?1:plume.id===1?.94:plume.id<4?.79+.15*Math.sin(2.1*plume.seed):.60+.22*Math.sin(1.3*plume.seed);
  const primary=[plume.id,yaw,reach,plume.seed];
  return plume.id<4?[primary,[plume.id,yaw+2.36,.53+.10*Math.sin(plume.seed),plume.seed+2.03]]:[primary];
}).sort((a,b)=>PLUMES[a[0]].z-PLUMES[b[0]].z || Math.sin(a[1])-Math.sin(b[1]));
const along=38,across=6;
export const TENDRIL_COUNT=ribbons.length*across;
export const TENDRIL_VERTICES=(along+1)*2;

export const INK_TENDRIL_VS=/*glsl*/`#version 300 es
precision highp float;
precision highp int;
uniform vec4 uCam,uCloudIntakes[32];
uniform float uAspect,uMaterialP,uJetDrift,uBloomP;
${TANK_GLSL}
${INK_PLUME_VORTEX_GLSL}
const vec4 ribbons[${ribbons.length}]=vec4[${ribbons.length}](${ribbons.map(row=>'vec4('+row.map(x=>x.toFixed(6)).join(',')+')').join(',')});
out vec3 vTank;
out vec2 vCloth;
out float vAcross,vAlong,vDensity,vFold;
flat out float vWhite;

// In the local meridian, feed a cubic from the underside into a contracting
// elliptical spiral. Match its derivative at the join, including during a
// parked turn. The spiral walks along its axle as it rolls into the bath.
vec3 meridian(float s,float across,float turn,float seed,float scale,out vec3 derivative){
 const float join=.53;
 float drift=sin(.52*turn+seed),roll=sin(.75*turn-.56*seed);
 float outside=smoothstep(-.05,.81,across);
 float sweep=3.87+.93*sin(1.7*seed)+.80*roll+1.16*outside;
 float a=.58+.28*drift;
 // The outer lamella detaches sooner and climbs past the inner one. The
 // little roll has pitch along its axle; it cannot close into a flat ring.
 vec3 hub=vec3(1.39+.08*drift,-.45-.14*sin(seed),.23*cos(seed));
 vec2 radius=vec2(.33+.07*cos(seed),.24+.068*sin(seed));
 float t=max(0.,(s-join)/(1.-join));
 float theta=a-sweep*t,shrink=exp(-.78*t);
 vec2 direction=vec2(cos(theta),sin(theta));
 vec2 orbit=radius*shrink*direction;
 vec2 travel=radius*shrink*(sweep*vec2(direction.y,-direction.x)-.78*direction);
 vec3 climb=vec3(-.17+.071*roll,-.42-.13*outside,.66+.15*sin(seed));
 vec3 spiral=hub+vec3(orbit,.13*sin(theta))+t*climb;
 vec3 velocity=(vec3(travel,-.13*sweep*direction.x)+climb)/(1.-join);
 vec3 root=vec3(.57,-.045+.07*drift,-.04);
 vec3 p=spiral;derivative=velocity;
 if(s<join){
  float u=s/join,v=1.-u;
  vec3 b=root+vec3(.05,-.42-.10*roll,.27),c=spiral-velocity*join/3.;
  p=v*v*v*root+3.*v*v*u*b+3.*v*u*u*c+u*u*u*spiral;
  derivative=(3./join)*(v*v*(b-root)+2.*v*u*(c-b)+u*u*(spiral-c));
 }
 derivative*=scale;
 return root+scale*(p-root);
}
void main(){
 vec4 record=ribbons[gl_InstanceID/${across}];int id=int(record.x);
 float span=float(gl_VertexID/2)/${along}.;
 float v=-1.+2.*float(gl_InstanceID%${across} + gl_VertexID%2)/${across}.;
 vec4 params=plumeFlowParams(id,uMaterialP,uAspect),pose=plumeLipPose(id,params,uAspect);
 if(id==0)params.y*=ridgeBloom(uBloomP);
 float seed=record.w,scale=record.z;
 vec4 upper=uCloudIntakes[2*id],lower=uCloudIntakes[2*id+1];
 vec2 pull=smoothstep(max(vec2(${CLOUD_GATHER_START}),vec2(upper.w,lower.w)-.058),vec2(upper.w,lower.w)+.061,vec2(uMaterialP));
 float opening=smoothstep(.070+.019*cos(seed),.26+.045*sin(seed)+.06*(1.-scale),params.x);
 // The nose grows into previously clear water. On collection the outer ply
 // unwinds along the same path and stays rooted in its contracting shoulder.
 float turn=plumeRollClock(id,uMaterialP,uJetDrift);
 float frontBank=smoothstep(.82,.95,scale);
 float breath=sin(.64*turn+2.71*seed);
 float pulseReach=mix(.80+.20*breath,.93+.07*breath,frontBank);
 float front=opening*pulseReach*(1.-smoothstep(.12,.92,pull.y));
 if(front<.003||uMaterialP>=${CLOUD_GATHER_END}){gl_Position=vec4(3.,3.,0.,1.);return;}
 float s=span*front;
 vec3 deriv;
 // Across one ribbon some fibres lag in the free water as the leading
 // finger catches a vortex. The two sides visibly separate near the tip.
 float fork=smoothstep(-.10,.76,v);
 s*=1.-.20*fork*smoothstep(.13,.83,span);
 vec3 local=meridian(s,v,turn,seed,scale,deriv);
 vec3 axial=normalize(deriv),wide=normalize(vec3(-axial.y,axial.x,0)),deep=cross(axial,wide);
 float label=1.15*s-.079*turn;
 float pulse=sin(8.1*label+.68*sin(5.*label+seed)+seed);
 float twist=.34*sin(seed+.38*turn)+1.05*sin(5.25*s-.52*turn+seed);
 float bank=sin(11.*label-.9*sin(4.6*s+seed)+seed);
 float belly=.30*(1.-.66*s)*scale*(1.+.40*pulse+.13*bank);
 belly*=mix(1.,.18,smoothstep(.76,1.,span));
 // Cup the membrane across its width. One margin runs ahead; the fold
 // underneath turns into shadow while the upper ply catches the window.
 float bend=v*belly*(.66+.34*cos(twist));
 float cup=belly*(.92*v*sin(twist)+.91*(1.-v*v)*cos(2.4*s+twist));
 // The loose edge puckers in split tongues as the dense middle is drawn out.
 float flutter=smoothstep(.24,.94,abs(v))*(.058*sin(13.*label+2.2*v+seed)+.039*bank);
 bend+=flutter*scale;
 local+=wide*bend+deep*cup;
 // The inner ply is still bound to the lobe. It fans across the hollow
 // under the detached margin and carries a wash of softer pigment there.
 float skirt=(1.-smoothstep(-.94,-.10,v))*smoothstep(.05,.37,span)*(1.-smoothstep(.65,.97,span));
 local+=skirt*scale*vec3(-.35+.06*bank,.12+.06*pulse,.22);
 local.y+=scale*(.074*s*pulse+.065*fork*bank*s);
 local.z+=scale*(.14*sin(5.4*s-.42*turn+seed)*s+.18*fork*s);
 float yaw=record.y+.21*sin(.41*turn+seed)+s*(.49*sin(seed-.32*turn)+.39*s*fork);
 vec2 radial=vec2(cos(yaw),sin(yaw)),azimuth=vec2(-radial.y,radial.x);
 vec2 rz=radial*local.x+azimuth*local.z;
 vec3 q=plumeTurnVector(vec3(rz.x,local.y,rz.y),pose.zw*plumeHeadTilt(params.w,params));
 float metric=mix(max(${PLUME_MIN_ASPECT},uAspect),max(1.,uAspect),.5*(pull.x+pull.y));
 vec3 origin=vec3(pose.x,params.w,pose.y);
 vec3 cap=mix(origin,lower.xyz,pull.y);
 float winding=(sin(inkJetSource[id].z)<0.?-1.:1.)*2.85*pull.y;
 q.xz=mat2(cos(winding),sin(winding),-sin(winding),cos(winding))*q.xz;
 vTank=cap+q*(1.-.79*pull.y)*params.y/vec3(metric,1,1);
 vec3 screen=tankPoint(vTank,uCam,uAspect);
 gl_Position=vec4(screen.xy*2.-1.,1.-2.*screen.z,1.);
 vWhite=float(id%2);vAcross=v;vAlong=span;vFold=pulse;
 vDensity=smoothstep(.01,.34,opening)*(1.-smoothstep(.48,.89,pull.y))*(1.+.29*frontBank);
 vCloth=vec2(label+.11*v+.056*sin(6.*s+twist),.31*v+.12*sin(5.*s+seed))+vec2(.19,.31)*seed;
}`;

export const INK_TENDRIL_FS=/*glsl*/`#version 300 es
precision highp float;
in vec3 vTank;
in vec2 vCloth;
in float vAcross,vAlong,vDensity,vFold;
flat in float vWhite;
uniform sampler2D uInkFolds;
out vec4 ink;
void main(){
 // Both studies travel with the same piece of dye. Footprint-filter the
 // smaller striations before they reach a pixel in the distant plumes.
 vec3 normal=cross(dFdx(vTank),dFdy(vTank));
 normal*=inversesqrt(max(dot(normal,normal),1.e-24));
 if(normal.z<0.)normal=-normal;
 float grazing=1.-smoothstep(.16,.79,normal.z);
 vec3 study=texture(uInkFolds,vCloth).rgb-.5;
 vec2 grain=textureGrad(uInkFolds,1.75*vCloth+.13*study.bg,
                        2.*dFdx(vCloth),2.*dFdy(vCloth)).gb-.5;
 float edge=abs(vAcross+.28*study.g+.13*grain.x);
 float margin=1.-smoothstep(.39,1.,edge);
 float tip=1.-smoothstep(.75,1.,vAlong);
 float offset=.22*vFold+.57*study.b+.19*grain.x;
 float primary=vAcross+.20-offset,secondary=vAcross-.56-.43*study.g-.14*vFold;
 float layers=exp(-4.8*primary*primary)+.72*exp(-22.*secondary*secondary);
 float pocket=smoothstep(-.22,.18,study.g+.48*grain.x+.085*vFold);
 float lace=.24+1.51*pocket*pocket;
 float wash=(.22+.24*smoothstep(-.23,.21,study.b+.36*grain.x))*exp(-1.9*vAcross*vAcross);
 float tau=vDensity*margin*tip*(.77+.22*vFold)*(layers*lace+wash)*(1.+.56*grazing);
 float coverage=1.-exp(-tau);
 if(coverage<.007)discard;
 float sideLight=.5+.5*dot(normal,vec3(-.73,-.38,.56));
 float silver=clamp(.14+.51*sideLight+.91*study.b+.24*grain.y+.12*(1.-pocket)+.19*grazing,0.,1.);
 vec3 carbon=mix(vec3(.017,.031,.040),vec3(.47,.515,.53),silver*silver);
 vec3 pearl=mix(vec3(.40,.50,.51),vec3(.97,.96,.91),silver);
 vec3 dye=mix(carbon,pearl,vWhite);
 dye=mix(dye,vec3(.14,.33,.39),.33*(1.-smoothstep(.06,.80,vTank.z)));
 ink=vec4(dye*coverage,coverage);
}`;
