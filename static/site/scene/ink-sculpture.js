// Azimuth of the strand that first wets each cross-section. The long turn
// winds around the plinth and stem, slackens, then winds up again over
// the shoulder. The depositing parcels, loose ply and wet surface share it.
export const sculptureHand=seed=>Math.sin(2.3*seed+.6)<0?-1:1;
export function sculptureAngle(seed,h){
  const pitch=11.7+2.1*Math.cos(2.9*seed);
  return seed+sculptureHand(seed)*(pitch*h+.58*Math.sin(7.4*h+seed));
}

export const INK_SCULPTURE_GLSL=/*glsl*/`
float sculptureHand(float seed){return sin(2.3*seed+.6)<0.?-1.:1.;}
float sculptureAngle(float seed,float h){
 float pitch=11.7+2.1*cos(2.9*seed);
 return seed+sculptureHand(seed)*(pitch*h+.58*sin(7.4*h+seed));
}
`;
