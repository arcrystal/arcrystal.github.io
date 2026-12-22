import { ACCRETION_GEOMETRY } from '../track-plan.js';
import { OPTICS_GLSL } from '../accretion-optics.js';
import { BAKE, WORLDS } from '../dew-config.js';
import { DISC_TURN } from '../../lerp.js';
const g = x => { const s = String(x); return /[.e]/.test(s) ? s : s + '.0'; };
const RAMP = BAKE.ramp[1] - BAKE.ramp[0];
const [rise, full, end] = DISC_TURN;
const turnRate = 4*Math.PI / (end-rise);
// A single reflection in the parent mirror's coordinates. The long image
// bows around the dome. The frost pinches it down to one curved facet.
// The intact surface and the turning glass share its exact last footprint.
export const MIRROR_GLINT = /* glsl */`
vec3 mirrorGlint(vec2 d, vec2 anchor, float sweep, float frost, float turn, float night) {
  vec2 uv = vec2(dot(d,anchor), dot(d,vec2(-anchor.y,anchor.x))) / dot(anchor,anchor);
  float angle = .78 * (1. - sweep);
  uv = mat2(cos(angle), -sin(angle), sin(angle), cos(angle)) * uv;
  float y = uv.y;
  float x = uv.x - 1. + .48*y*y + .32*(1. - sweep);
  float arc = mix(.18 + .29*sweep, .151, frost);
  float beam = y / arc, width = mix(.088,.042,night) + .033*(1.-sweep) + .11*turn;
  float core = exp(-pow(abs(x/width),2.) - beam*beam);
  float lip = exp(-pow(abs((x+.027)/.014),2.) - 1.9*beam*beam);
  float glow = exp(-27.*x*x - .49*beam*beam);
  // The horizon is broad in daylight. At night only a thin bronze rim
  // reflects the shell. Both pick up heat from the first turn in orbit.
  vec3 horizon = mix(vec3(.39,.90,1.56),vec3(1.45,.48,.073),night);
  horizon=mix(horizon,vec3(1.5,.36,.07),smoothstep(.12,.87,turn));
  return horizon*(.31*glow+1.26*core)+vec3(.76,1.,1.2)*(lip+.47*core);
}
`;
export const ACCRETION_COMMON=ACCRETION_GEOMETRY+/* glsl */`
uniform float uOrbitPhase;
vec4 acData(int i){return texelFetch(uReach,ivec2(i%1024,i/1024),0);}
`+OPTICS_GLSL+/* glsl */`
float acLensStrength(float P){return smoothstep(.55,.62,P)*(1.0-trEase((P-.94)/.08));}
float acPupil(float P){return 2.5980762*smoothstep(${g(WORLDS.dies[1]-.012)},.585,P)*(1.0-trEase((P-.94)/.06));}
// Share the rise, crest and release of the scroll speed curve. The
// last part of the turn overlaps the first pressure wave.
float acIntegratedRamp(float P,float a,float b){
 float x=clamp((P-a)/(b-a),0.,1.);
 return (b-a)*x*x*x*(1.-.5*x)+max(0.,P-b);
}
float acTurn(float P){
 if(P<=${g(rise)} || P>=${g(end)})return 0.;
 return ${g(turnRate)}*(acIntegratedRamp(P,${g(rise)},${g(full)})-acIntegratedRamp(P,${g(full)},${g(end)}));
}
float acTurnSpeed(float P){
 return ${g(turnRate)}*(smoothstep(${g(rise)},${g(full)},P)-smoothstep(${g(full)},${g(end)},P));
}
// The disc's own time at P, 0 when the debris is let go (accretion-plan.js bakeClock, times its rate).
float acTimeOf(float P){
 float u=clamp((P-${g(BAKE.ramp[0])})/${g(RAMP)},0.0,1.0);
 return ${g(BAKE.rate)}*(${g(BAKE.slow)}*(P-${g(BAKE.from)})+${g(1-BAKE.slow)}*(${g(RAMP)}*(u*u*u-.5*u*u*u*u)+max(0.0,P-${g(BAKE.ramp[1])})));
}
// A short move down among the orbits. The sun stays at the origin while
// the near moons overtake us. Ease out before the baked contacts begin.
float acNear(vec2 p, float P) {
  float dive = smoothstep(.30,.431,P) * (1.-smoothstep(.431,.536,P));
  // Ease into the limits of perspective as a moon passes the camera.
  float y = p.y/11.;
  float front = sign(y)*(abs(y)-acIntegratedRamp(abs(y),.82,1.18));
  float portrait = 1.-smoothstep(.7,1.35,acData(0).x/acData(0).y);
  return (1.+mix(.092,.026,portrait)*dive)/(1.-mix(.285,.171,portrait)*dive*front);
}
// Frame the collision on the right with its outbound spray on a phone.
// Apply the same move to the sky lens, the geometry and the falling fragments.
vec2 acPan(float P, vec2 size) {
  float tall = 1.-smoothstep(.48,.96,size.x/size.y);
  float k = smoothstep(.48,.578,P)*(1.-smoothstep(.578,.69,P));
  return vec2(-.159,.029) * (tall*k);
}
// How the plane of the disc is seen: while there are worlds in it, from higher up (worlds-plan.js viewAt).
float acView(float P){
 return P<${g(WORLDS.tip[1])}?mix(acData(25).z,.34202014,smoothstep(${g(WORLDS.tip[0])},${g(WORLDS.tip[1])},P)):acSquash(P);
}
float acPostTime(float P){
 // The scroll quickens as the lanes open. Ease the unbound grains to
 // half speed over the same interval so they coast out of the plasma.
 return ${g(BAKE.rate)}*(max(0.,P-.86)-.5*acIntegratedRamp(P,.86,${g(end)}));
}
float acHeat=0.0,acShift=1.0;
vec2 acHeading=vec2(1.,0.);
// The winding of each shard comes from its unwrapped trajectory. In
// packAccretion the first segment immediately follows the time bins,
// and the stationary extension preserves the launch azimuth there.
float acWinding(vec4 m, float phi) {
 return max(0.,(acData(int(m.x)+int(acData(24).z)).w-phi)/6.28318530718);
}
// Fast inner orbits ablate first. A broad cut can keep its silhouette
// for a complete revolution, while the small splinters burn ahead of it.
// The last cool pieces join the plasma before the lane-forming pulse.
float acMelt(float P, float turns, float seed, bool facet) {
 float first = (facet ? .68 : .31) + seed*.19;
 float rubbing = smoothstep(first, first+.53, turns)
               * smoothstep(facet ? .695 : .657, facet ? .756 : .728, P);
 float finish = (facet ? .805 : .782) + seed*.035;
 return mix(rubbing,1.,smoothstep(finish-.057,finish,P));
}
float acTurns=0.,acDepth=0.;
vec2 acOrbit(vec4 m,vec4 end,float duration,float P){
 if(P>=.86){
  float t=acPostTime(P),cool=exp(-t/12.0);
  acHeat=m.z*cool;
  return end.xy+end.zw*vec2(t*cool,t);
 }
 float t=clamp(acTimeOf(P),0.0,duration),age=t/duration;
 int bin=min(63,int(age*64.0));vec4 b=acData(int(m.x)+bin);int lo=0,hi=int(b.y)-1;
 for(int j=0;j<8;j++){if(lo>=hi)break;int mid=(lo+hi)/2;if(t>acData(int(b.x)+mid*3).y)lo=mid+1;else hi=mid;}
 int at=int(b.x)+lo*3;vec4 a=acData(at),c=acData(at+1),d=acData(at+2);
 float dt=max(a.y-a.x,.00001),u=clamp((t-a.x)/dt,0.0,1.0),v=1.0-u;
 vec2 p=(1.0+2.0*u)*v*v*a.zw+u*v*v*dt*c.xy+u*u*(3.0-2.0*u)*c.zw-u*u*v*dt*d.xy;
 acHeat=mix(d.z,d.w,u);return p;
}
vec2 acPosition(int k,float P,bool secondary){
 vec4 h=acData(23),m=acData(int(h.x)+k*2);vec3 frame=acFrame(acData(0).xy,acData(19),P);
 vec4 end=acData(int(h.x)+k*2+1);
 float stop=acStop(m.y,fract(float(k)*.618034));
 vec2 orbit=acOrbit(m,end,h.y,acBrake(P,stop));float r=orbit.x,phi=orbit.y;
 // The belt was going round before any of it was let go.
 if(P<${g(BAKE.from)})phi-=acTimeOf(P)/(sqrt(r)*(r-1.0));
 // The display clock changes the viewing angle only. Resting on a
 // frame cannot age its fragments or hasten the disc.
 acTurns=acWinding(m,phi);
 phi-=uOrbitPhase+acTurn(P);
 acDepth=r*sin(phi);
 float beta=min(.65,sqrt(max(r,1.85))/(max(r-1.0,.85)*1.41421356));
 acShift=sqrt(max(0.0,1.0-1.0/max(r,1.01)))*sqrt(1.0-beta*beta)/(1.0+beta*.93969262*cos(phi));
 vec2 local=(r/24.0)*vec2(cos(phi),sin(phi));
 if(P>.86){
  float phase=(-phi-1.57079632679)/6.28318530718,q=(m.y+.5)/8.0;
  // Evaluate the resting orbit once analytically. Pin each survivor to
  // the very speck rendered by trRubber, even after the card moves.
  float t=acPostTime(acBrake(stop,stop));
  float target=fract((uOrbitPhase-end.y-end.w*t-1.57079632679)/6.28318530718);
  float row=floor(m.y+.5)+.5+1.78*(fract(m.y+.5)-.5);
  vec2 cell=floor(vec2(target,row)*TR_CELLS);
  vec2 seat=(cell+trGrainCenter(cell))/TR_CELLS;
  float grip=trEase((P-.86)/(stop-.86));
  phase+=grip*(seat.x-target);
  q=mix(q,seat.y/8.,grip);
  local=mix(local,acCapsule(phase,q,P),trEase((P-.86)/.08));
  vec2 normal=vec2(local.x-clamp(local.x,-TR_A*acMorph(P),TR_A*acMorph(P)),local.y);
  acHeading=normalize(trRotate(vec2(normal.y,-normal.x*acSquash(P))));
 }
 float lens=acLensStrength(P)*smoothstep(m.w,m.w+.025,P);
 vec2 projected=local*vec2(1.0,acView(P));
 if(P<.536)projected*=acNear(local*24.,P);
 // The table describes the initial 70° view. Carry only its optical displacement
 // into the lifting camera so a vanishing lens leaves the exact painted lane.
 if(lens>.00001)projected+=acLens(local*24.0,lens,secondary)/24.0-local*vec2(1.0,.34202014);
 return frame.xy+trRotate(projected)*frame.z;
}
`;
export const ACCRETION_SURFACE=ACCRETION_COMMON+/* glsl */`
float acBell(float x){return exp(-x*x);}

// Invert the same impact-parameter blend as acLens. The projection is radial
// along each spoke. Only the short lens release needs the secant correction.
float acSourceR(float b,float psi,float flatR,float lens){
 if(lens<=.00001)return flatR;
 if(lens>=.99999){
  float u=acRay(b,psi);
  return u>.0?1.0/u:0.0;
 }
 float k=b/max(flatR,.0001);
 float lo=mix(3.6*k,acImageB(3.6,psi).x,lens);
 float hi=mix(12.0*k,acImageB(12.0,psi).x,lens);
 float r=3.6+8.4*(b-lo)/max(hi-lo,.001);
 if(r<3.0||r>13.0)return max(0.0,r);
 float slope=8.4/(hi-lo);
 for(int i=0;i<2;i++){
  float at=mix(r*k,acImageB(r,psi).x,lens);
  r+=(b-at)*slope;
 }
 return r;
}

// Orbiting dust and hot filaments. Shear the polar sampling frame, never
// linear time times radius (which would wind up indefinitely on a long hold).
vec3 acEmission(vec2 dir,float r,float clock,float footprint,float secondary,float peak){
 if(r<3.12||r>13.5)return vec3(0.0);
 float hot=exp(-.18*max(0.0,r-4.3));
 float beta=sqrt(.5*r)/(r-1.0);
 float shift=sqrt((1.0-1.0/r)*(1.0-beta*beta))/(1.0+beta*.93969262*dir.x);
 // Inverse sample the rotating disc. Positive lookup rotation moves its
 // visible filaments in the same direction as decreasing orbital phi.
 vec2 flow=rot(clock-r*.54)*dir;
 float eddy=noise(flow*3.0+vec2(r*.58,r*.91));
 float x=r+.26*(eddy-.5)+.045*flow.x;
 float vein=noise(vec2(3.45*x,1.75*flow.x)+flow.y*1.65);
 float dust=noise(vec2(8.2*x+flow.x*3.1,flow.y*4.8)+vein*1.3);
 float ridge=.5+.5*sin(33.0*x+6.0*vein+4.0*flow.x);
 float lace=mix(.35,ridge*ridge,1.0-smoothstep(.045,.19,footprint));
 float detailNoise=noise(vec2(x*16.0,flow.y*9.0)+flow.x*5.0+vec2(vein,dust));
 float details=.12+.72*vein*vein+.61*dust*dust+lace*.40;
 details*=1.0+(detailNoise-.5)*.85*(1.0-smoothstep(.058,.16,footprint));
 float inner=acBell((x-3.88)/.32)+.64*acBell((x-4.7)/.75);
 float edge=smoothstep(3.14,3.75,x)*(1.0-smoothstep(9.3,13.25,x));
 float light=edge*details*(.72*hot+inner)*(.39+.82*shift*shift);
 // A blue-white approaching limb and copper cooler side. Roll the brightest
 // streaks through cream so small bright ice grains remain legible against them.
 vec3 tint=mix(vec3(1.62,.38,.081),vec3(1.45,.90,.44),smoothstep(.54,1.23,shift));
 tint=mix(tint,vec3(.74,1.14,1.62),smoothstep(1.045,1.45,shift)*hot);
 // Long, travelling compressions survive the speed of the turn. Let a
 // bright crest run into a shadowed trough, even on the approaching limb.
 float crest=smoothstep(.18,.95,flow.x+.39*flow.y+.6*(eddy-.5));
 float river=noise(1.8*flow+vec2(.68*x,1.06*x)+.34*vein);
 float braid=smoothstep(.36,.75,river+.18*(vein-.5));
 float pressure=.48+1.54*braid+.94*crest+.40*hot;
 // Gas already boosted along the approaching limb needs less gain.
 // Keep the narrower troughs visible through the bright passage.
 light*=mix(1.,.90+(pressure-.90)/(1.+.37*light*light),peak);
 vec3 ember=mix(vec3(1.73,.26,.054),vec3(1.69,.64,.14),smoothstep(.60,1.05,shift));
 ember=mix(ember,vec3(.90,1.18,1.65),smoothstep(.99,1.40,shift)*hot);
 tint=mix(tint,ember,peak*.81);
 return 1.0-exp(-light*(tint+hot*.17*light)*mix(1.0,.45,secondary));
}

// Trace two more crossings of this same light ray, at constant opening
// angles above and below the equatorial plane. In the plane of the ray
// the vertical component of its direction is h*sin(psi-angle). This
// keeps the far bank bowed over the shadow and the near bank across it.
vec3 acLayer(float b,vec2 axis,float angle,float clock,float side,float pixel){
 float u=acRay(b,angle);
 if(u<=.073 || u>=.322)return vec3(0.);
 float r=1./u,sa=sin(angle);
 vec2 dir=normalize(vec2(axis.x*sa,.93969262*cos(angle)+.34202014*axis.y*sa));
 vec2 flow=rot(clock-.54*r+side*.24)*dir;
 float swell=noise(flow*2.4+vec2(.83*r,.43*r));
 float x=r+.44*(swell-.5);
 float fold=noise(vec2(2.7*x+flow.y,flow.x*2.7+flow.y*1.6));
 float stream=smoothstep(.23,.84,swell*.65+fold*.42);
 float fringe=.5+.5*sin(17.*x+5.*fold+3.*flow.x);
 float band=mix(.36,fringe*fringe,1.-smoothstep(.045,.16,pixel));
 float edge=smoothstep(3.25,4.22,x)*(1.-smoothstep(9.,13.45,x));
 float bright=1.-smoothstep(-.92,.85,dir.x);
 float heat=exp(-.16*max(x-4.,0.));
 float facing=smoothstep(-.18,.38,side*dir.y);
 float flux=edge*facing*heat*(.24+.76*stream)*(.45+.55*bright);
 vec3 low=mix(vec3(.89,.105,.023),vec3(1.,.31,.069),bright);
 vec3 high=mix(vec3(1.,.43,.13),vec3(1.,.84,.56),bright);
 // The underside is thicker and absorbs more blue. A sparse, hot
 // filament above the plane catches light where the flow compresses.
 return side>0. ? low*flux*(.52+band) : high*flux*(.18+1.52*band*stream);
}

// The last hot image rides the inside curb before joining the sweep of
// lane one. Its lead and relative speed both vanish as it reaches the
// paint.
const float AC_RAIL_START=.32;
float acRailPhase(float age) {
 float t=clamp(age/.46,0.,1.);
 return 1.+trTravel(age)-(1.-AC_RAIL_START)*(1.+t)*(1.-t)*(1.-t);
}
// The last point of the shadow traces a shallow hook into the racing
// light. The offset dies with the same ease as the change of phase.
vec2 acCatch(float age) {
 float f=smoothstep(.395,.526,age),theta=6.28318530718*acRailPhase(age);
 return mix(vec2(-.23,-.17),-vec2(sin(theta),cos(theta)),f)+vec2(-1.09,.35)*f*(1.-f);
}
// g is the field in the moving image of the rail (length 1).
vec3 acInfield(vec3 col,vec2 g,float P,float pixel,float cover){
 float age=trLapAge(P,0.);
 vec3 turf=trGrass(g*.15,(length(g)-1.)*3.6/1.05);
 if(age>=.546)return mix(col,turf,cover);
 float t=clamp(age/.46,0.,1.);
 float head=acRailPhase(age),sweep=head-AC_RAIL_START;
 float depth=1.-dot(g,g);
 // A rolling crescent, attached to the hot point on the rim. Each
 // successive row of grass is swept a little later. A chord in the
 // sheared disc gives a continuous front even across phase zero and
 // at the centre of the shadow, where there is no polar angle.
 float a=6.28318530718*(.5*(head+AC_RAIL_START)-depth*(.12+.15*t));
 vec2 local=vec2(-cos(a),sin(a));
 float across=dot(g,local),along=dot(g,local.yx*vec2(-1.,1.));
 float span=sweep-.58*depth;
 float blade=noise(g*vec2(17.,53.))-.5;
 float gust=noise(vec2(across*5.,along*9.)+.46*blade)-.5;
 float front=cos(3.14159265*clamp(span,0.,1.))-along-.18*smoothstep(.90,1.08,span);
 front+=depth*(.078*gust+.052*blade);
 float rake=smoothstep(.0,.076,t)*cover;
 float soft=.029+pixel*.28;
 float planted=1.-smoothstep(-soft,soft,front);
 // Backlit blades on the crest catch the disc's gold, then the
 // cooler reflection from the far bend as the hot image sweeps by.
 vec3 dew=mix(vec3(.84,.94,.42),vec3(.27,.87,.99),uNight);
 float breakLight=(1.-smoothstep(.84,.964,t))*(.75+.53*blade+.36*gust);
 float lip=acBell(front/(.036+.18*pixel));
 float wash=acBell((front+.10)/.21);
 float curl=smoothstep(-.82,.54,across);
 col=mix(col,turf,rake*planted);
 col+=rake*breakLight*(dew*(.24*wash+.32*lip)*(.53+.68*curl)
      +vec3(1.,.61,.24)*(.28+.33*curl)*acBell((front-.026)/(.047+.16*pixel)));
 if(age>.353) {
   // Integrate over a short arc to keep the glint intact in the low
   // view across the grass. Leave only the real turf under the runner.
   vec2 tip=acCatch(age);
   vec2 delta=acCatch(age-.013)-tip;
   vec2 d=g-tip;
   float u=clamp(dot(d,delta)/max(.0036,dot(delta,delta)),0.,1.);
   float dist=length(d-u*delta);
   float glint=smoothstep(.353,.408,age)*(1.-smoothstep(.503,.546,age));
   vec3 glintTint=mix(vec3(1.,.62,.21),vec3(.55,.81,1.),uNight);
   col+=cover*glint*(1.-.58*u)*(glintTint*.51*acBell(dist/.18)
                      +vec3(1.,.92,.68)*acBell(dist/(.037+.50*pixel)));
 }
 return col;
}
// The disc and all nine lane boundaries use the *same* primary image, even
// during lens release. A single pressure wave travels out from the hot lip.
vec3 acForge(vec3 col,vec2 dir,float r,float aa,float P,float clock,float scale){
 if(r<2.45||r>14.5)return col;
 float radial=(r-3.6)/1.05,j=clamp(floor(radial+.5),0.0,8.0);
 float d=abs(radial-j)*1.05;
 float gate=smoothstep(.856,.866,P)*(1.0-smoothstep(.924,.94,P));
 float front=3.35+10.25*clamp((P-.86)/.07,0.0,1.0);
 vec2 arc=rot(clock+11.4*P-.7*r)*dir;
 float wind=arc.y*.34+arc.x*arc.y*.45;
 float lead=front+wind-r;
 float impulse=acBell(lead/.29)+.32*acBell(lead/.91);
 float written=smoothstep(-.65,.25,front-3.6-j*1.05+wind)*smoothstep(.856,.864,P);
 float cool=trEase((P-.921-.026*clamp(radial/8.0,0.0,1.0)+wind*.009)/.062);
 float band=smoothstep(3.6-aa,3.6+aa,r)*(1.0-smoothstep(12.0-aa,12.0+aa,r));
 // Heat pools behind the wave before it sinters into the running surface.
 float molten=written*(1.0-cool);
 float phase=trShapePhase(dir*r,0.,r);
 vec3 clay=trRubber(dir*r/24.0,radial,phase,scale);
 col=mix(col,clay,band*(cool+.44*molten));
 vec3 temper=mix(vec3(1.,.72,.42),vec3(1.,.42,.098),uNight);
 col+=temper*gate*impulse*.67;
 // A last broad reflection breaks up into the texture of the rubber.
 col+=clay*mix(vec3(.20,.43,.55),vec3(.28,.109,.031),uNight)*molten*band*
      smoothstep(.23,.92,-dir.y)*(.72+.28*arc.x);
 col+=vec3(.61,.20,.042)*molten*((.23+.12*arc.y)*band+.57*exp(-d*6.4));
 if(P>TR_LAUNCH && P<1.015 && r<5.6) {
  float age=trLapAge(P,0.);
  float lag=fract(acRailPhase(age)-phase+.5)-.5;
  float live=smoothstep(0.,.045,age)*(1.-smoothstep(.333,.41,age))
         +smoothstep(.49,.526,age)*(1.-smoothstep(.526,.582,age));
  // The hot point has a tail of embers curving into lane one. Keep it
  // broad enough to read even on the foreshortened side of a phone.
  float tip=acBell(lag/.018)*acBell((r-3.6)/(.14+aa));
  float plume=acBell((lag-.036)/.053)*acBell((r-3.6-.9*lag)/(.42+aa));
  col+=live*(vec3(1.,.93,.65)*tip+mix(vec3(1.,.64,.19),vec3(.52,.83,1.),uNight)*plume*.70);
 }
 return trPaintLap(col,phase,radial,1.05/24.,aa/24.,P,written,0.,dir*r/24.);
}
// Where the disc has been fed by P: from each collision its debris goes round with the disc, spreading ahead
// and behind until it has closed the ring (dew-plan.js packDew: the angle and radius it broke at, when, and
// the disc's time then).
float acFed(vec2 dir,float r,float P){
 float now=acTimeOf(P),rate=1.0/(sqrt(max(r,1.5))*max(r-1.0,.5)),fed=0.0;
 int base=int(acData(17).w);
 for(int j=0;j<4;j++){
  vec4 hit=acData(base+j);
  float age=P-hit.z;
  if(age<=0.0)continue;
  float at=hit.x-(now-hit.w)*rate,along=acos(clamp(dot(dir,vec2(cos(at),sin(at))),-1.0,1.0));
  // A narrow wake can wrap round the hole without illuminating the
  // unvisited portion of a lane. Shear stretches it before it spreads.
  float reach=.21+5.6*age,band=(r-hit.y)/(.78+7.5*age);
  fed=max(fed,smoothstep(0.0,.02,age)*exp(-along*along/(reach*reach)-band*band));
 }
 return fed;
}
vec3 acSurface(vec3 col,vec2 screen,float P){
 if(P<=.50)return col;
 vec2 size=acData(0).xy;
 vec3 frame=acFrame(size,acData(19),P);
 if(P>=1.14){gLap=smoothstep(1.14,1.18,P);return trSurface(col,screen,frame,1.0,1.0,0.0);}
 if(P>=1.02){
  float inner=acRadius(0.0,P);
  return trStadium(col,acLocal(screen,frame,P),TR_A*acMorph(P),inner,
   (acRadius(1.0,P)-inner)/8.0,frame.z,acSquash(P),1.0,1.0,0.,trEase((P-1.065)/.059),P);
 }
 vec2 d=screen-frame.xy;
 float pixel=24.0/frame.z;
 vec2 image=vec2(dot(d,trRotate(vec2(1,0))),dot(d,trRotate(vec2(0,1))))*pixel;
 if(abs(image.x)>16.0||abs(image.y)>10.0)return col;
 float b=length(image),pupil=acPupil(P),formed=smoothstep(.535,.585,P);
 float lens=acLensStrength(P),fire=1.0-smoothstep(.934,1.008,P);
 vec2 axis=image/max(b,.0001);
 float psi=atan(.34202014,.93969262*axis.y);
 vec2 flatP=image*vec2(1.0,2.9238044);
 float flatR=length(flatP);
 vec2 dir=flatP/max(flatR,.0001);
 float advance=acTurn(P)+uOrbitPhase,spinClock=19.0*P+advance;
 float peak=smoothstep(.762,.827,P)*(1.-smoothstep(.855,.928,P));
 float r=acSourceR(b,psi,flatR,lens);
 float aa=clamp(.66*fwidth(r),pixel*.52,pixel*2.6);
 // Keep dark gaps between successive streams for the first orbit.
 // The wave of incandescence follows the shear from the inside out.
 if(P<.84){
  vec2 flow=rot(spinClock-r*.54)*dir;
  float delay=clamp(smoothstep(3.8,11.7,r)+.083*flow.y+.049*flow.x*flow.y,0.,1.);
  float filled=smoothstep(.707+.050*delay,.794+.046*delay,P);
  float fed=(b<14. && P>.555 && filled<1.)?acFed(rot(advance)*dir,r,P):0.;
  float wake=fed*(.115+.22*smoothstep(.67,.768,P))*smoothstep(.56,.604,P);
  fire=mix(wake,1.,filled);
 }

 // A blue-white gravitational knot closes into a circular shadow. The near
 // crossing belongs in front of that shadow, the sky and far images behind it.
 float edge=b-pupil;
 float silhouette=1.0-smoothstep(-pixel,pixel,edge);
 float shadow=silhouette*smoothstep(${g(WORLDS.dies[1]-.012)},${g(WORLDS.dies[1]-.002)},P);
 float rim=acBell((edge-.055)/max(.045,.78*pixel));
 float scatter=exp(-abs(edge)*4.7);
 if(fire>0.0&&b>2.59&&b<13.5){
  vec2 uv=(screen+trRotate(axis)*sin(acDeflection(b))*.08*size)/size;
  vec3 sky=textureLod(uTexA,clamp(vec2(uv.x,1.0-uv.y),.001,.999),0.0).rgb;
  // Preserve the copper disk. Only its far, lensed reflection sees
  // the blue of the departing sky along the raised rim.
  float rimLight=smoothstep(.09,.88,-axis.y)*acBell((r-7.4)/3.4);
  col+=(max(sky-.37,0.0)*.105+mix(vec3(.046,.139,.226),vec3(.102,.031,.005),uNight)*rimLight)
       *fire*(1.0-smoothstep(6.0,13.5,b));
 }
 col=mix(col,vec3(.001,.002,.004),shadow);
 vec3 edgeLight=mix(vec3(.62,.92,1.0),vec3(1.0,.58,.23),smoothstep(.553,.688,P));
 col+=edgeLight*(rim*.82+scatter*.29)*formed*lens*(.82-.29*axis.x);
 // Newly made, before its disc: what is left of the star's light, caught round the edge.
 float birth=smoothstep(.526,.541,P)*(1.0-smoothstep(.565,.60,P));
 if(birth>0.0)col+=vec3(.62,.90,1.0)*(rim*.85+(1.0-shadow)*scatter*.30)*birth*(.82-.29*axis.x);
 col+=vec3(.55,.86,1.0)*acBell(b)*sin(3.14159265*clamp((P-.50)/.08,0.0,1.0))*.55*(1.0-shadow);
 if(fire>0.0){
  // The first winding of the opposite side is visible only close to the rim.
  if(b>2.58&&b<4.6){
   float u=acRay(b,psi+3.14159265359);
   if(u>.072)col+=fire*lens*acEmission(-dir,1.0/u,spinClock,pixel*6.0,1.0,peak);
  }
  // As the lens relaxes, its dark centre would expose the dawn sky
  // directly behind the grass. Wind the disc's last fine filaments
  // onto the contracting edge instead. This is inside the innermost
  // emitting radius, so it reuses the same sample as the main orbit.
  bool inner=P>TR_LAUNCH && r<3.12 && edge>0.;
  float spin=spinClock,emitR=r,emitAA=aa,gain=1.;
  if(inner){
   float turn=acRailPhase(trLapAge(P,0.));
   float wake=smoothstep(.93,.955,P)*(1.-smoothstep(.979,.991,P))
             *smoothstep(.0,.11,edge)*(1.-smoothstep(2.29,3.12,r));
   col*=1.-wake*mix(.72,.51,uNight);
   spin+=6.28318530718*(turn-AC_RAIL_START);
   emitR=3.61+2.45*edge;
   emitAA=2.45*pixel;
   gain=.72*wake;
  }
  vec3 plasma=acEmission(inner?axis:dir,emitR,spin,emitAA,0.0,peak)*gain;
  float nearSide=smoothstep(.0,.78,dir.y);
  float inFront=smoothstep(3.2,3.85,r)*(1.0-smoothstep(11.6,13.0,r))*nearSide;
  if(peak>0. && b<14. && b>2.3){
   float h=length(vec2(.34202014,.93969262*axis.y));
   vec3 under=acLayer(b,axis,psi+.098/h,spinClock,1.,pixel);
   vec3 over=acLayer(b,axis,psi-.068/h,spinClock,-1.,pixel);
   float limb=smoothstep(2.3,2.72,b)*(1.-smoothstep(13.1,14.,b));
   float deep=peak*limb*fire;
   col+=deep*(under+over);
   // A soft extended glow above the far lip leaves the pupil black.
   float halo=acBell((b-4.55)/2.08)*(1.-shadow)*smoothstep(-.4,.93,-axis.y);
   col+=vec3(1.,.35,.075)*deep*halo*(.17-.08*axis.x);
  }
  col*=1.0-fire*inFront*.89;
  col+=fire*plasma;
  col+=vec3(1.0,.46,.159)*.107*fire*acBell((r-5.2)/4.8)*(1.0-shadow*(1.0-inFront))*(.81-.38*axis.x);
  // Compress only the very brightest intersections of the luminous
  // layers. Leave the incoming lane wave its own exposure.
  vec3 excess=max(col-.79,0.);
  col-=peak*(excess-.245*(1.-exp(-excess/.245)));
 }
 if(P>.856){
  if(P>TR_LAUNCH && r<3.6+aa){
   // Inside the shadow there is no inverse ray. Continue the image of
   // the inner curb to its centre so turf can cross the shadow intact.
   float rimB=mix(3.6*b/max(flatR,.0001),acImageB(3.6,psi).x,lens);
   vec2 g=dir*min(1.,b/max(rimB,.001));
   col=acInfield(col,g,P,pixel,1.-smoothstep(3.6-aa,3.6+aa,r));
  }
  col=acForge(col,dir,r,aa,P,spinClock,frame.z);
 }
 return col;
}
`;
