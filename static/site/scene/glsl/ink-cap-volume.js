import { INK_CAP_END,INK_CAP_PACK } from '../ink-cap-grid.js';
// Physical tangent coordinates, in units of the current cap radius. The
// extra room around the throat and return lets an entire normalized kernel
// move between the local and whole-column grids without crossing an edge.
export const INK_CAP_FRAME=/*glsl*/`
${INK_CAP_PACK}
const vec3 capHalf=vec3(2.05,2.53,2.05),capCenter=vec3(0.,-.42,0.);
vec4 capPose(int id,vec4 params,float aspect){
 vec4 pose=plumeLipPose(id,params,aspect);
 pose.zw*=plumeHeadTilt(params.w,params);
 return pose;
}
float capReach(vec4 params,float t){
 return smoothstep(.044,.14,params.z)*(1.-smoothstep(.66,${INK_CAP_END},t));
}
vec3 capPosition(vec3 p,vec4 pose,vec4 params,float aspect){
 float base=params.w+.006*jetRelease(params.x/.075);
 return plumeLipSection(p,pose,base,max(.012,params.y),aspect);
}
vec3 capGrid(vec3 q){return (q-capCenter)/capHalf*.5+.5;}
vec2 capSlice(sampler2D atlas,int fine,int drop,vec3 grid,int z){
 int cells=capCellsFor(drop,fine);
 if(z<0||z>=cells)return vec2(0);
 return texture(atlas,(vec2(capOrigin(drop,z,fine))+grid.xy+1.5)/vec2(textureSize(atlas,0))).rg;
}
vec2 capSample(sampler2D atlas,int fine,int drop,vec3 q){
 int cells=capCellsFor(drop,fine);
 vec3 grid=capGrid(q)*float(cells)-.5;
 if(any(lessThan(grid,vec3(-.5)))||any(greaterThan(grid,vec3(float(cells)-.5))))return vec2(0);
 int z=int(floor(grid.z));
 return mix(capSlice(atlas,fine,drop,grid,z),capSlice(atlas,fine,drop,grid,z+1),fract(grid.z));
}
`;

import { INK_PLUME_VORTEX_GLSL } from '../ink-tank.js';
import { ROLL_FLOW_GLSL, ROLL_SECOND_FOLD } from '../ink-roll-flow.js';
import { INK_MATERIAL_OPTICS } from './ink-material-optics.js';

// The angular label is transported through the roll. The primary and
// following cohorts have different widths, so their lips emerge from
// the central feed in sequence and cast a contact shadow between them.
export const INK_CAP_PIGMENT_FS=/*glsl*/`#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uRawCap,uInkFolds;
uniform int uCapCells;
uniform float uAspect,uJetDrift;
${INK_MATERIAL_OPTICS}
${INK_PLUME_VORTEX_GLSL}
${ROLL_FLOW_GLSL}
${INK_CAP_FRAME}
out vec4 pigment;
float foldedPly(vec2 q,vec4 orbit,vec2 dir,float seed,float travel,float mark,float size){
 float phi=travel+mark;
 float layer=.95+.13*sin(3.*atan(dir.y,dir.x+.00001)+mark+seed);
 vec2 pos=orbit.xz+layer*vec2(-orbit.y*cos(phi),orbit.w*sin(phi));
 vec2 tangent=normalize(vec2(orbit.y*sin(phi),orbit.w*cos(phi)));
 vec2 normal=vec2(tangent.y,-tangent.x);
 vec2 d=q-pos;
 float s=dot(d,tangent),h=dot(d,normal);
 // A shelf turns outward to the nose and bends back. The slightly cupped
 // cross-section leaves a concavity under the returning ply.
 h-=.16*s*s-.07*sin(2.*s+.75*dir.y);
 vec2 rim=vec2(s/size,(h+.035)/(.32+.035*dir.y));
 float roll=length(rim);
 float wall=1.-smoothstep(.71,1.10,roll);
 // The outer boundary of the newly fed roll is abrupt. The returning face
 // cuts a shallow groove into that roll; its thin tail diffuses behind it.
 float pocket=exp(-11.*s*s-52.*(h+.17)*(h+.17));
 float skirt=exp(-2.2*s*s/(size*size)-25.*(h+.23)*(h+.23));
 return wall*(1.-.76*pocket)+.20*skirt;
}
void main(){
 ivec2 pixel=ivec2(gl_FragCoord.xy);
 int drop,layer,cells;ivec2 xy;capVoxel(pixel,uCapCells,drop,layer,cells,xy);
 vec2 parcel=texelFetch(uRawCap,pixel,0).rg;float raw=parcel.r;
 if(drop>=16||raw<=.00001||any(lessThan(xy,ivec2(0)))||any(greaterThanEqual(xy,ivec2(cells)))){pigment=vec4(0);return;}
 vec3 q=capCenter+capHalf*(2.*(vec3(xy,layer)+.5)/float(cells)-1.);
 vec4 params=plumeFlowParams(drop,uMaterialP,uAspect);
 float seed=inkJetSource[drop].z,turn=plumeRollClock(drop,uMaterialP,uJetDrift);
 float r=length(q.xz);
 vec2 dir=q.xz/max(r,.025);
 vec4 orbit=inkRollSection(dir,seed);
 vec2 sect=vec2((orbit.x-r)/orbit.y,(q.y-orbit.z)/orbit.w);
 float travel=turn+inkRollDelay(dir,seed);
 float foremost=foldedPly(vec2(r,q.y),orbit,dir,seed,travel,0.,.69);
 float previous=foldedPly(vec2(r,q.y),orbit,dir,seed,travel,${ROLL_SECOND_FOLD.toFixed(5)},.60);
 // The lip's dense rolled interior grades continuously into its dilute outer skin.
 // Its incoming throat narrows where the older lip draws water back over it.
 float ell=length(sect);
 float radius=.94+.035*sin(3.2*dir.x+2.3*dir.y+.8*sect.y+seed);
 float membrane=1.-smoothstep(.19,.43,abs(ell-radius));
 float throatRadius=.34+.065*sin(2.3*q.y-turn);
 float throat=exp(-r*r/(throatRadius*throatRadius))*(1.-smoothstep(.25,.73,q.y));
 // The inner ply follows the same meridian between the throat and the
 // outer orbit. Let its real pigment form a cupped web under the rim.
 // The water-facing side tapers; its back stays optically connected.
 vec2 inlet=vec2(0.,-.28);
 vec2 inner=(inlet+(vec2(r,q.y)-inlet)/.66-orbit.xz)/orbit.yw;
 float web=(1.-smoothstep(.31,.78,abs(length(inner)-.98)))*(.47+.53*smoothstep(-.54,.66,-dir.y));
 float fill=.055+2.05*web+2.25*throat+.60*membrane+4.9*foremost+4.0*previous;
 // A narrow, irregular interstice between nearby plies lets the shadow
 // extend around the outer face instead of uniformly dimming the nose.
 float contact=min(foremost,previous);
 float valley=1.-.49*smoothstep(.11,.42,contact)*(1.-smoothstep(.24,.65,abs(foremost-previous)));
 float selective=smoothstep(-2.20,-1.22,q.y);
 pigment=vec4(parcel*mix(1.,fill*valley,selective),0,0);
}
`;

// Lighting is prepared from the optically occupied volume itself. A deep
// pocket can therefore occlude the old fold under an illuminated front lip.
export const INK_CAP_LIGHT_FS=/*glsl*/`#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uRawCap;
uniform int uCapCells;
uniform float uAspect,uJetDrift;
${INK_MATERIAL_OPTICS}
${INK_PLUME_VORTEX_GLSL}
${INK_CAP_FRAME}
${ROLL_FLOW_GLSL}
vec2 lipExposure(vec3 q,vec4 arc,vec2 dir,float seed,float turn,float mark){
 float t=turn+mark+inkRollDelay(dir,seed);
 float layer=.95+.13*sin(3.*atan(dir.y,dir.x+.00001)+mark+seed);
 vec2 centre=arc.xz+layer*vec2(-arc.y*cos(t),arc.w*sin(t));
 vec2 tangent=normalize(vec2(arc.y*sin(t),arc.w*cos(t)));
 vec2 diff=vec2(length(q.xz),q.y)-centre;
 float along=dot(diff,tangent),normal=dot(diff,vec2(tangent.y,-tangent.x));
 // A curved ribbon has an exposed flank alongside a sheltered re-entrant
 // fold. The ridge and its own adjoining shadow are material features,
 // turning up the near lip together as a new cohort displaces this one.
 float wall=normal-.24*along*along+.095*dir.x*dir.y+.05*sin(3.5*along+seed);
 float extent=exp(-2.9*along*along);
 return extent*vec2(exp(-38.*(wall-.155)*(wall-.155)),exp(-27.*(wall+.155)*(wall+.155)));
}
out vec4 luminous;
void main(){
 ivec2 pixel=ivec2(gl_FragCoord.xy);
 int drop,layer,cells;ivec2 xy;capVoxel(pixel,uCapCells,drop,layer,cells,xy);
 vec2 parcel=texelFetch(uRawCap,pixel,0).rg;float raw=parcel.r;
 if(drop>=16||raw<=.00001||any(lessThan(xy,ivec2(0)))||any(greaterThanEqual(xy,ivec2(cells)))){luminous=vec4(0);return;}
 vec3 q=capCenter+capHalf*(2.*(vec3(xy,layer)+.5)/float(cells)-1.);
 vec4 params=plumeFlowParams(drop,uMaterialP,uAspect),pose=capPose(drop,params,uAspect);
 vec3 pitchSize=2.*capHalf/float(cells);
 float rhoXp=capSample(uRawCap,uCapCells,drop,q+vec3(pitchSize.x,0,0)).r;
 float rhoXm=capSample(uRawCap,uCapCells,drop,q-vec3(pitchSize.x,0,0)).r;
 float rhoYp=capSample(uRawCap,uCapCells,drop,q+vec3(0,pitchSize.y,0)).r;
 float rhoYm=capSample(uRawCap,uCapCells,drop,q-vec3(0,pitchSize.y,0)).r;
 float rhoZp=capSample(uRawCap,uCapCells,drop,q+vec3(0,0,pitchSize.z)).r;
 float rhoZm=capSample(uRawCap,uCapCells,drop,q-vec3(0,0,pitchSize.z)).r;
 vec3 grad=vec3(rhoXm-rhoXp,rhoYm-rhoYp,rhoZm-rhoZp)/pitchSize;
 vec3 N=grad*inversesqrt(dot(grad,grad)+.06*raw*raw+.00001);
 vec3 L=plumeTurnVector(normalize(vec3(-.71,-.34,.61)),-pose.zw);
 float support=0.;
 for(int i=1;i<=5;i++){support+=capSample(uRawCap,uCapCells,drop,q+L*(.155*float(i))).r;}
 float transmission=exp(-min(9.,240.*max(.012,params.y)*.155*.72*support));
 float direct=clamp(.18+.82*dot(N,L),0.,1.);
 vec2 dir=q.xz*inversesqrt(dot(q.xz,q.xz)+.004);
 float seed=inkJetSource[drop].z,turn=plumeRollClock(drop,uMaterialP,uJetDrift);
 vec4 arc=inkRollSection(dir,seed);
 vec2 primary=lipExposure(q,arc,dir,seed,turn,0.);
 vec2 secondary=lipExposure(q,arc,dir,seed,turn,${ROLL_SECOND_FOLD.toFixed(5)});
 // A finite packet of paler dye is folded into the front shoulder. Its
 // azimuth and cohort mark remain attached as the same crease travels
 // down the inlet and emerges around the near lip.
 vec2 firstDir=normalize(vec2(.42+.34*sin(seed*1.27),1.));
 vec2 nextDir=normalize(vec2(-.57+.24*cos(seed*1.9),1.));
 float sector=smoothstep(.31,.92,dot(dir,firstDir));
 float nextPatch=smoothstep(.36,.93,dot(dir,nextDir));
 vec2 lips=max(primary*(.23+.77*sector),secondary*(.17+.83*nextPatch));
 float oblique=.61+.39*dot(dir,L.xz);
 float side=smoothstep(-1.74,-.79,q.y);
 float softbox=(.022+.31*transmission+direct*(.24+.91*transmission))
               *(1.-.86*side*lips.y)+.87*oblique*side*lips.x*(.54+.46*transmission);
 float crease=clamp(parcel.g/raw,-1.,1.);
 float dye=crease/(.16+abs(crease));
 softbox=(softbox+.30*max(dye,0.)*(.48+.52*transmission))*exp2(1.54*dye);
 luminous=vec4(raw,raw*softbox,0,0);
}
`;
