// A static pigment concentration profile on each material chart. Its exact
// cell integrals allocate the finite chart mass; the renderer uses the same
// profile to recover a continuous density with translucent outer curls.
export const MEMBRANE_EDGE_U=.34;
export const MEMBRANE_EDGE_V=.19;
export const MIST_GATHER_START=.665,MIST_GATHER_END=.739;
export const MEMBRANE_TOTAL_INTEGRAL=(1-MEMBRANE_EDGE_U)*(1-MEMBRANE_EDGE_V);
const clamp=x=>Math.max(0,Math.min(1,x));
const S=x=>{x=clamp(x);return x*x*x*(10+x*(-15+6*x));};
const G=x=>x**4*(2.5+x*(-3+x));
export function membraneEdge(x,b){return S(x/b)*S((1-x)/b);}
export function membraneProfile(u,v){return membraneEdge(u,MEMBRANE_EDGE_U)*membraneEdge(v,MEMBRANE_EDGE_V);}
export function membranePrimitive(x,b){
 x=clamp(x);
 if(x<=b)return b*G(x/b);
 if(x<1-b)return x-b*.5;
 return 1-b-b*G((1-x)/b);
}
export function membraneCellIntegral(u0,u1,v0,v1){
 const u=Math.abs(membranePrimitive(u1,MEMBRANE_EDGE_U)-membranePrimitive(u0,MEMBRANE_EDGE_U));
 const v=Math.abs(membranePrimitive(v1,MEMBRANE_EDGE_V)-membranePrimitive(v0,MEMBRANE_EDGE_V));
 return u*v;
}
export const MEMBRANE_PROFILE_GLSL=/*glsl*/`
const float INK_MIST_RADIUS=3.25;
float inkMistShare(float clock){return 1.-smoothstep(${MIST_GATHER_START},${MIST_GATHER_END},clock);}
// Subtract the tiny tail at the finite support boundary and normalize
// the remaining 2D Gaussian to unit area.
float inkMistKernel(float radius2){
 const float limit=.5*INK_MIST_RADIUS*INK_MIST_RADIUS,tail=exp(-limit);
 return max(0.,exp(-.5*radius2)-tail)/((2.*3.14159265)*(1.-(1.+limit)*tail));
}
const float INK_MEMBRANE_EDGE_U=${MEMBRANE_EDGE_U};
const float INK_MEMBRANE_EDGE_V=${MEMBRANE_EDGE_V};
float inkMembraneS(float x){x=clamp(x,0.,1.);return x*x*x*(10.+x*(-15.+6.*x));}
float inkMembraneG(float x){float x2=x*x;return x2*x2*(2.5+x*(-3.+x));}
float inkMembraneEdge(float x,float b){return inkMembraneS(x/b)*inkMembraneS((1.-x)/b);}
float inkMembraneProfile(vec2 uv){return inkMembraneEdge(uv.x,INK_MEMBRANE_EDGE_U)*inkMembraneEdge(uv.y,INK_MEMBRANE_EDGE_V);}
float inkMembranePrimitive(float x,float b){
 x=clamp(x,0.,1.);
 if(x<=b)return b*inkMembraneG(x/b);
 if(x<1.-b)return x-b*.5;
 return 1.-b-b*inkMembraneG((1.-x)/b);
}
float inkMembraneCellIntegral(vec2 lo,vec2 hi){
 vec2 integral=vec2(inkMembranePrimitive(hi.x,INK_MEMBRANE_EDGE_U)-inkMembranePrimitive(lo.x,INK_MEMBRANE_EDGE_U),inkMembranePrimitive(hi.y,INK_MEMBRANE_EDGE_V)-inkMembranePrimitive(lo.y,INK_MEMBRANE_EDGE_V));
 return abs(integral.x*integral.y);
}
`;
