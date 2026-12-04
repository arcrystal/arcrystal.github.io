// The photographs provide small pleats in each cap. Their coordinates travel
// with the jet round its toroidal head, inside the occupied pigment volume.
import { INK_PLUME_ROLL } from './ink-plume-roll.js';

export const INK_CAP_STUDY=/*glsl*/`
uniform sampler2D uInkCap;
${INK_PLUME_ROLL}
vec2 capOptics(vec2 uv,int drop,float lod){
 float guard=(.5*exp2(lod)+1.)/256.;
 uv=clamp(uv,vec2(guard),vec2(1.-guard));
 uv.x=.5*(uv.x+float((drop/2+drop)%2));
 return textureLod(uInkCap,uv,lod).rg;
}
// The backtraced dye coordinate uses a smooth inner core. At the central
// streamline the azimuth is unresolved, so its radial variation vanishes.
float inkCapGrain(vec3 q,int drop,float turn,float seed,float mip){
 float r=length(q.xz);vec2 dir=q.xz*inversesqrt(r*r+.03);
 vec4 arc=inkRollSection(dir,seed);
 vec2 section=vec2((arc.x-r)/arc.y,(q.y-arc.z)/arc.w);
 float phase=turn+inkRollDelay(dir,seed);
 vec2 mark=mat2(cos(phase),-sin(phase),sin(phase),cos(phase))*section;
 float thickness=length(section);
 vec2 uv=vec2(.49*dir.x+.21*dir.y+.18*mark.y,
              .27*mark.x+.34*dir.y+.13*dir.x+.63*seed);
 float lod=clamp(mip+1.2,1.6,6.);
 vec2 data=textureLod(uInkFolds,uv,lod).gb;
 float ambient=textureLod(uInkFolds,uv,min(7.,lod+2.1)).g;
 vec2 study=capOptics(vec2(.5+.19*dir.x+.065*mark.x,.63+.07*mark.y),drop,max(2.5,lod));
 return clamp(.64*(ambient-data.x)+.54*(data.y-.5)+.24*(study.x-.5),-.32,.32);
}
`;
