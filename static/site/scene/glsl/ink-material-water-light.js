// The water chamber and every occupied material surface share this camera /
// medium clock. It changes the surrounding illumination, never pigment mass,
// opacity, or the amount of anatomy present.
import { CAMERA } from '../ink-tank.js';
import { INK_PAPER } from '../../lerp.js';
const ENTER=[CAMERA.start,CAMERA.end-.044],LEAVE=INK_PAPER;
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
export const inkWaterImmersion=P=>smooth(...ENTER,P)*(1-smooth(...LEAVE,P));
export const INK_MATERIAL_WATER_CLOCK=/*glsl*/`
float inkWaterEntry(float P){return smoothstep(${ENTER.join(',')},P);}
float inkWaterImmersion(float P){return inkWaterEntry(P)*(1.-smoothstep(${LEAVE.join(',')},P));}
`;

// Linear light, prior to the shared inkDisplay exposure. N, V and L must be
// in the same physical frame. A body and its intake folds therefore receive
// the same restrained pearl/charcoal light while submerged.
export const INK_MATERIAL_WATER_LIGHT=/*glsl*/`
vec3 inkWaterLight(float white,vec3 N,vec3 V,vec3 L,float cohesion,float tau,float shadow){
 // A face-on fold can round one ulp beyond unit length. Keep the
 // fractional power finite even where the ray and normal coincide.
 float diffuse=max(0.,dot(N,L)),rim=pow(max(0.,1.-abs(dot(N,V))),2.65);
 float thin=exp(-.54*tau);
 vec3 charcoal=vec3(.010,.016,.021)*(.44+.56*diffuse);
 // Dense carbon absorbs broad light. Silver scattering belongs chiefly to
 // the thin fringes; a high optical depth must not turn the core into cloth.
 charcoal+=vec3(.112,.139,.143)*diffuse*(.15+.85*shadow)*(.09+.91*thin);
 charcoal+=vec3(.63,.81,.87)*rim*(.09+.67*diffuse)*(.16+.84*thin)*(.34+.66*shadow);
 vec3 pearl=vec3(.135,.208,.225)+vec3(.83,.76,.62)*diffuse*(.15+.85*shadow);
 pearl+=vec3(.56,.64,.62)*rim*(.19+.65*diffuse);
 // Multiple scattering brightens the milk between the wet rolling lips.
 // Carbon's illuminated folds catch a little of the blue underwater light.
 float bulk=(1.-thin)*(1.-smoothstep(.18,.45,cohesion));
 float wrap=clamp((dot(N,L)+.38)/1.38,0.,1.);
 pearl+=vec3(.22,.23,.22)*bulk*(.41+.59*wrap)*(.32+.68*shadow);
 charcoal+=vec3(.024,.039,.049)*bulk*(.12+.88*diffuse)*(.24+.76*shadow);
 vec3 color=mix(charcoal,pearl,white);
 float wet=pow(max(0.,dot(N,normalize(L+V))),mix(7.,32.,cohesion));
 return color+mix(vec3(.17,.22,.24),vec3(.27,.28,.25),white)*wet*cohesion*rim;
}
`;
