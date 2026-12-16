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
export function coreInkExtinction(phase){
 return 240+(freeInkExtinction(phase)-240)*.39;
}
export function sheetInkExtinction(phase,column){
 const t=Math.max(0,Math.min(1,(160*column-.07)/.32));
 const wake=freeInkExtinction(phase);
 return wake+(coreInkExtinction(phase)-wake)*t*t*(3-2*t);
}

export const INK_MATERIAL_OPTICS=/*glsl*/`
uniform float uMaterialP;
float inkCohesion(float phase){return clamp(phase,0.,1.);}
float freeInkExtinction(float phase){
 return 240.-204.*smoothstep(${wakeStart},${wakeEnd},phase);
}
// Only the entrained water at a plume's margin becomes a dilute wake.
// Its dense moving heart loses pigment through deposition, already debited
// from the parcel's mass. Keep that same heart in the shadow integral.
float coreInkExtinction(float phase){
 return mix(240.,freeInkExtinction(phase),.39);
}
float sheetInkExtinction(float phase,float column){
 return mix(freeInkExtinction(phase),coreInkExtinction(phase),smoothstep(.07,.39,column*160.));
}
// As the carving draws in its white pigment, thin veils clear first.
// A folded heart keeps enough optical depth to read against the water.
float ivoryDraw(float tau,float white){
 float bank=smoothstep(.750,.800,uMaterialP)*(1.-smoothstep(.862,.903,uMaterialP));
 return mix(1.,.85+.19*smoothstep(.32,2.35,tau),white*bank);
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
