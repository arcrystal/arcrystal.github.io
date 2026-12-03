// Pigment concentration and material phase are distinct: a dense colloid can
// still be smoky. Phase travels with parcel mass from its own impact through
// attachment. This is an artistic constitutive law, not thermodynamics.
const suspendedScattering=185;
const scatterEnd=.20;
export function inkExtinction(phase){
 const cohesion=Math.max(0,Math.min(1,phase)),cube=cohesion**3;
 const t=Math.min(1,cube/scatterEnd);
 return 55*(1+30*cube)+suspendedScattering*(1-t*t*(3-2*t));
}

// Scattering in the wake falls as the body takes up pigment. The deposited
// material gets its own dense optical integral in the receiver.
const wakeStart=.14,wakeEnd=.88;
export function freeInkExtinction(phase){
 const t=Math.max(0,Math.min(1,(phase-wakeStart)/(wakeEnd-wakeStart)));
 return 240-204*t*t*(3-2*t);
}

export const INK_MATERIAL_OPTICS=/*glsl*/`
uniform float uMaterialP;
float inkCohesion(float phase){return clamp(phase,0.,1.);}
float freeInkExtinction(float phase){
 return 240.-204.*smoothstep(${wakeStart},${wakeEnd},phase);
}
float inkExtinction(float phase){
 float cohesion=inkCohesion(phase),cube=cohesion*cohesion*cohesion;
 // Multiple scattering in the fresh emulsion makes a deep jet milky.
 // Short paths through the outer curls still transmit the water behind them.
 return 55.*(1.+30.*cube)+${suspendedScattering.toFixed(1)}*(1.-smoothstep(0.,${scatterEnd},cube));
}
// Match the sculpture and board exposure. Optical caches store display colour
// only after lighting, and premultiply it after this conversion.
vec3 inkDisplay(vec3 color){
 vec3 c=max(vec3(0),color)*.82;
 return pow(clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.),vec3(1./2.2));
}
`;
