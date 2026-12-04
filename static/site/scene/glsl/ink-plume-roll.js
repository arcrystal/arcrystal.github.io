import { INK_ROLL_RADIAL_REACH, INK_ROLL_AXIAL_REACH } from '../ink-material-config.js';
import { ROLL_FLOW_GLSL } from '../ink-roll-flow.js';

// Tank y points down. The inside of the vortex carries a new fold towards
// the nose. At the outside the same fold travels up and behind the neck.
export const INK_PLUME_ROLL=/*glsl*/`
${ROLL_FLOW_GLSL}
// The tank retains its horizontal field on narrow viewports. Restore the
// proportions of the free bell locally while its inlet stays at the splash.
vec2 inkLipProjection(float depth,float aspect){
 float portrait=(1.-smoothstep(.42,1.,aspect))*smoothstep(-1.85,-.72,depth)
    *(1.-smoothstep(1.55,2.65,depth));
 return vec2(1.+.60*portrait,1.-.25*portrait);
}
float inkFreeLip(vec4 params,float materialTime){
 return smoothstep(.012,.075,params.z)*(1.-smoothstep(.66,.78,materialTime));
}
// A broad traveling compression feeds each new fold. Trunk parcels keep
// their fixed labels and only advance the baked wave by the held interval.
vec3 inkFeedOffset(vec3 local,float along,float seed,float turn,float scrub){
 float radius=length(local.xz);
 vec2 outward=local.xz*inversesqrt(radius*radius+.032);
 float delay=-5.6*along+.42*sin(3.*along+seed);
 float pulse=sin(turn+delay)-sin(scrub+delay);
 float shoulder=smoothstep(-2.,-.30,local.y);
 float feed=cos(turn+delay-.62)-cos(scrub+delay-.62);
 float spread=min(radius,.8)*(.15+.068*shoulder)*pulse;
 return vec3(outward.x*spread,(.09+.08*shoulder)*feed,outward.y*spread);
}
vec3 inkBoundedSurge(vec3 local,vec3 roll,float aspect){
 if(aspect>=1.)return roll;
 vec2 scale=inkLipProjection(local.y,aspect);
 vec3 p=local+roll;
 vec3 delta=vec3(scale.x*p.x,scale.y*p.y,p.z)-local;
 // Same support used for the worker's per-frame kernel enclosures.
 const vec3 reach=vec3(${INK_ROLL_RADIAL_REACH},${INK_ROLL_AXIAL_REACH},${INK_ROLL_RADIAL_REACH});
 return clamp(delta,-reach,reach);
}
`;
