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
export const CLOUD_GATHER_START=.690,CLOUD_GATHER_END=.887;
// All incoming streams are reconstructible by .83. The last upper folds
// continue to turn into their own receivers for part of the following beat.
export const CLOUD_GATHER_GLSL=`smoothstep(${CLOUD_GATHER_START},.83,uMaterialP)`;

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
