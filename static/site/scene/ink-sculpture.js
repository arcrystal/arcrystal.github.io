// A turned profile draws in before the horse's mane. The worker and
// inverse surface lookup use this same scale on collected mass.
export const TURNED_DRAW=1.2;
// Azimuth of the strand that first wets each cross-section. The long turn
// winds around the plinth and stem, slackens, then winds up again over
// the shoulder. The depositing parcels, loose ply and wet surface share it.
export const sculptureHand=seed=>Math.sin(2.3*seed+.6)<0?-1:1;
// Position across the carving in board units, height as a fraction of
// the whole piece. The depositing parcels and the last exposed fold
// travel the same route from the throat to the tip of the muzzle.
export const horseNeck=[[-.055,.245],[-.12,.42],[-.148,.58],[-.11,.71],[-.045,.785],[.033,.806]];
export const horseJaw=[...horseNeck,[.136,.765],[.245,.675],[.359,.606]];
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

// The strand touches the growing ridge at this angle. It turns faster
// while it is still feeding, then slips into the final carved section.
float windingAngle(float seed,float h,float mass,float phase){
 return sculptureAngle(seed,h)+sculptureHand(seed)*(phase+5.7*mass);
}
// A winding path starts at (station, collected fraction) and advances
// by z stations per unit of mass. The incoming film and volume march
// solve opposite directions of this same map at their point of contact.
const vec3 stemPath=vec3(0.,.10,1./.73);
const vec3 jawPath=vec3(.692,.14,.57);
const vec3 manePath=vec3(.698,.16,-1.055);
float feedArrival(vec3 path,float station){
 return path.y+(station-path.x)/path.z;
}
float feedStation(bool horse,bool jaw,float mass){
 vec3 path=horse?(jaw?jawPath:manePath):stemPath;
 float station=path.x+path.z*(mass-path.y);
 if(!horse)return clamp(station,.034,.99);
 return jaw?clamp(station,.665,1.):clamp(station,.042,.72);
}
`;

// The outer lip of a feeding plume and the trailing end of the pulled
// filament move together, in units of the collector's physical height.
// The second current follows the opposite bank and lags the first one.
export const INK_FEED_GLSL=/*glsl*/`
vec3 intakeOrbit(float seed,float side,float mass,float phase,float span){
 float hand=sign(cos(seed*3.));
 float draw=smoothstep(.06,.92,mass);
 float theta=seed*4.9+side*1.56+phase+hand*(3.74*draw+.45*sin(phase+side));
 float curl=theta-hand*(1.-span)*(5.19+.68*cos(seed+side));
 float reach=(.97-.49*draw)*(.84+.155*side+.10*sin(seed+phase));
 vec2 radial=vec2(cos(curl),sin(curl));
 float axis=.34*sin(phase+seed)+.28*side;
 vec2 lip=reach*radial*vec2(1.,.81)*(.28+.72*smoothstep(.18,.97,span));
 vec2 pivot=vec2(cos(axis),sin(axis));
 return vec3(mat2(pivot.x,pivot.y,-pivot.y,pivot.x)*lip,.28*reach*sin(curl+.5*side)+side*.10);
}
`;
