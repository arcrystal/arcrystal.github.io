import { INK_ASSEMBLY } from './ink-assembly.js';
// Source geometry and its connected ribbon support begin gathering together.
export const INK_MATERIAL_APPROACH=.16;
// Younger feeds enter an existing crest. They need a full free plunge,
// then at least nine history intervals to curve into the first receivers.
export const INK_FREE_PLUNGE=.125,INK_MIN_APPROACH=.124;
// The free head is still rolling on the parked plunge at .675. Release
// the first tails gently there, before the visible receiving crest banks.
const PORTRAIT_APPROACH=.650;
// Allow a turning parcel to bend into the earlier receivers over several
// history samples, including the tighter projected turn in portrait.
const PORTRAIT_SWEEP=.104;
export function materialApproachStart(hit,capture,turning,aspect){
  const start=Math.max(hit+INK_FREE_PLUNGE,capture-INK_MATERIAL_APPROACH);
  if(!turning||aspect>=1)return start;
  const t=Math.max(0,Math.min(1,2*(1-aspect)));
  const later=Math.max(start,Math.min(PORTRAIT_APPROACH,capture-PORTRAIT_SWEEP));
  return start+(later-start)*t*t*(3-2*t);
}
export const MATERIAL_APPROACH_GLSL=`float materialRollApproach(vec4 event){
 float start=max(event.x+${INK_FREE_PLUNGE},event.y-${INK_MATERIAL_APPROACH});
 if(uAspect>=1.)return start;
 float later=max(start,min(${PORTRAIT_APPROACH},event.y-${PORTRAIT_SWEEP}));
 return mix(start,later,smoothstep(0.,.5,1.-uAspect));
}`;
// The reconstruction follows the free cloud until its receivers start
// withdrawing individual parcels. Both optical paths share this interval.
// The parked plunge matures at .675. Its contacting fronts keep moving
// freely there until actual travel into collection begins.
export const CLOUD_GATHER_START=.690;
// Once the two branches have separated, each has its own volume in the bath.
export const CLOUD_SPLIT_END=.809;
export const CLOUD_DRAW_IN=.069;
export const CLOUD_GATHER_END=Math.max(...INK_ASSEMBLY.pieces.map(p=>p.start))+CLOUD_DRAW_IN;
// The fine plies become visible as the first folds separate. Keep the
// cap atlas until the last branch, even as earlier pieces are flying.
export const CLOUD_GATHER_GLSL=`smoothstep(${CLOUD_GATHER_START},.83,uMaterialP)`;
// Release each branch on its own clock. The upper end and the plunging
// nose share an inlet but peel away on different arcs, banking around the
// line to their respective moving receivers. The volume, loose folds and
// the last strip of the photograph must all follow the same path.
export const CLOUD_INTAKE_GLSL=/*glsl*/`
float inkPull(float start,float P){
 float first=mix(${CLOUD_GATHER_START},start,.74);
 return smoothstep(first,start+${CLOUD_DRAW_IN},P);
}
vec3 intakeArc(vec3 source,vec3 target,float pull,float seed,float metric){
 vec3 chord=(target-source)*vec3(metric,1.,1.);
 float twist=seed+3.3*pull;
 float bank=4.*pull*(1.-pull)*min(.114,.34*length(chord));
 vec3 drift=vec3(sin(twist),-.24*cos(twist-.73),.76*cos(twist));
 return mix(source,target,pull)+bank*drift/vec3(metric,1.,1.);
}`;

// Partial sums keep the strongest plumes within half-float blending precision.
export const INK_HEAD_MOMENT_BINS=128;
export const INK_PLUME_COUNT=16;
// Maximum parcel excursions in cap radii, shared by the live crest and the
// worker's finite-volume support calculation.
export const INK_ROLL_RADIAL_REACH=.52, INK_ROLL_AXIAL_REACH=.47;

// One horizontal strip per depth slice. Keep both atlas dimensions within
// MAX_TEXTURE_SIZE, including the filtering gutter around each slice.
export function inkHeadCells(mobile,textureLimit){
  const slices=Math.floor(Math.sqrt(textureLimit+1)-1);
  return Math.min(mobile?28:40,slices,Math.floor(textureLimit/INK_PLUME_COUNT)-2);
}

// Shared by the worker, display and the volume shaders.
export const BODY_KERNEL_EXTENT_SCALE=1.18;
export const HEAD_KERNEL_SAMPLING=Object.freeze({desktop:.5,mobile:.5});
export const HEAD_FRAME_EDGE=.94,HEAD_SHARE_EDGE=.95;
export const HEAD_KERNEL_AXES=Object.freeze([.78,1.8,1.32]);
export const HEAD_KERNEL_SHEARS=Object.freeze([.48,.26,.36]);
export const HEAD_KERNEL_SUPPORT=3.68;
export const headKernelSampling=(mobile,cells)=>HEAD_KERNEL_SAMPLING[mobile?'mobile':'desktop']*Math.min(1,cells/16);
