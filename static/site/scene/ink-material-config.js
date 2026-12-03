// Source geometry and its connected ribbon support begin gathering together.
export const INK_MATERIAL_APPROACH=.16;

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
