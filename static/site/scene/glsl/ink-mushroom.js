import { INK_WAKE_GLSL } from '../ink-wake.js';
import {CLOUD_GATHER_GLSL,CLOUD_DRAW_IN} from '../ink-material-config.js';
import { INK_PLUME_VORTEX_GLSL, PLUME_MIN_ASPECT } from '../ink-tank.js';
import { CLOUD_CONTACT_GLSL } from '../ink-cloud-contact.js';
// Tank-space reconstruction of the free dye before the receivers pull the
// individual parcels apart. Positive y points down into the water.
const cloudField=/*glsl*/`
// Smooth union of two fields, carrying their surface gradients through the seam.
vec4 joinBillows(vec4 a,vec4 b,float reach){
 float h=clamp(.5+.5*(a.w-b.w)/reach,0.,1.);
 return vec4(mix(a.xyz,b.xyz,h),mix(a.w,b.w,h)-reach*h*(1.-h));
}
vec4 cloudEllipsoid(vec3 p,vec3 axes){
 vec3 v=p/axes;
 float len=max(.0001,length(v));
 return vec4(v/(axes*len),len-1.);
}
// A compact deposit with a continuously vanishing gradient at its
// cell edges. Stagger three beds in material space to let round crests
// meet at irregular little furrows. The fourth component is height.
vec4 pigmentCell(vec3 position,float salt){
 vec3 f=fract(position)-.5;
 vec3 edge=1.-4.*f*f,wall=edge*edge;
 vec3 sides=vec3(wall.y*wall.z,wall.x*wall.z,wall.x*wall.y);
 float strength=.84+.16*sin(dot(floor(position),vec3(1.7,2.4,-1.37))+salt);
 return strength*vec4(-16.*f*edge*sides,wall.x*sides.x);
}
vec4 lobeFurrows(vec3 local,float cycle,float mark,float lod,vec3 drift){
 // Rotate the cell bases with this particular shoulder. An adjacent
 // shoulder can roll at a different phase and keep its own ridges.
 mat2 roll=mat2(cos(cycle),sin(cycle),-sin(cycle),cos(cycle));
 vec3 rest=vec3(roll*local.xy,local.z);
 float fine=1.-smoothstep(2.05,3.33,lod);
 float scale=mix(.73,1.,fine);
 const mat3 grain=mat3(2.95,.76,-.46,-.62,3.42,.61,.48,-.53,2.55);
 vec3 p=grain*(scale*rest)+vec3(.16,-.31,.67)*mark+.19*drift;
 vec4 a=pigmentCell(p,mark),b=pigmentCell(p+vec3(.47,.60,.39),mark+2.1);
 vec4 c=pigmentCell(1.43*p+vec3(.29,.11,.75),mark+4.7);
 float secondary=.17+.19*fine;
 vec4 crest=a+.82*b+secondary*c;
 vec3 grad=scale*transpose(grain)*(a.xyz+.82*b.xyz+1.43*secondary*c.xyz);
 return vec4(transpose(roll)*grad.xy,grad.z,crest.w);
}
// The large shoulders follow the material around the lip. Each goes
// round the smaller meridian as well: out across the nose, up and back
// in towards the stem. The two neighbours enclosing the meridian are the
// only shoulders whose surfaces can reach it. The atlas carries their
// actual gradients into the lighting pass.
vec4 shoulderBank(vec3 p,float az,float orbit,float turn,vec3 salt,float lod,vec3 drift,vec2 stroke,out float pocket){
 float count=4.+mod(float(vDrop),3.),arc=6.2831853/count;
 float offset=.34*sin(salt.x),sector=(az+orbit)/arc-offset;
 vec4 bank=vec4(0,0,0,9);pocket=0.;
 for(int i=0;i<2;i++){
  float angle=(mod(floor(sector)+float(i),count)+offset)*arc;
  float mark=angle+salt.z;
  // The loaded side opens first. Roll that tongue over the saddle
  // while the tucked side is still collecting dye from the stem.
  float load=.5+.5*sin(mark+.49*turn);
  float fan=stroke.x*(.33+.67*load),lift=stroke.y*(1.-.59*load);
  float cycle=turn*(.765+.114*cos(2.*mark))+cloudHand(salt)*angle+.73*sin(2.*mark)
             +.74*fan+1.13*lift;
  float angleHere=angle-orbit+.118*sin(cycle+mark);
  vec2 radial=vec2(cos(angleHere),sin(angleHere));
  vec2 tangent=vec2(-radial.y,radial.x);
  float rr=.728+.283*sin(cycle)+.092*sin(3.*mark)+.18*fan-.095*lift;
  float yy=-.03+.343*cos(cycle)+.078*cos(2.*mark)-.241*lift;
  vec3 local=vec3(dot(p.xz,radial)-rr,p.y-yy,dot(p.xz,tangent));
  float size=.92+.19*sin(2.*mark)+.094*cos(cycle);
  vec4 lobe=cloudEllipsoid(local,vec3(.364+.085*fan,.395+.065*lift,2.63/count)*size);
  // The swollen face pushes a smaller roll ahead of it. A second, tucked
  // roll trails on the other side. Their centres travel *over* the main
  // shoulder. The recess between them belongs to the same moving bank.
  vec2 roll=vec2(sin(cycle+.82),cos(cycle+.82));
  vec2 lead=(.385+.068*fan)*roll,trail=mat2(.14,.99,-.99,.14)*roll*(.309+.048*lift);
  vec4 a=cloudEllipsoid(local-size*vec3(lead,.12),size*vec3(.238,.26,.39));
  vec4 b=cloudEllipsoid(local-size*vec3(trail,-.20),size*vec3(.214,.226,.334));
  float tuck=1.-smoothstep(.045,.43,abs(lobe.w-a.w));
  lobe=joinBillows(lobe,a,.27);
  tuck=max(tuck,.78*(1.-smoothstep(.035,.38,abs(lobe.w-b.w))));
  lobe=joinBillows(lobe,b,.26);
  // The rising side sheds a slower curl back into the wake. Let the
  // narrow neck stretch behind it, with thinner water between the two
  // faces. Only foreground jets have the resolution for this small fold.
  if(vDrop<4){
   float age=.5+.5*sin(.83*cycle+2.*mark);
   float rollBack=1.45+3.38*age+.48*sin(mark)+.74*lift;
   vec2 hook=vec2(.195+.302*sin(rollBack),-.259+.302*cos(rollBack));
   vec3 localHook=local/size-vec3(hook,.23+.148*sin(cycle));
   vec4 shed=cloudEllipsoid(localHook+.077*drift,vec3(.237,.243,.27));
   // The foam stays attached to the outside of its roll. A smaller
   // pocket catches the light just ahead of each turning crest.
   vec3 curl=vec3(.196*sin(rollBack+.83),.185*cos(rollBack+.83),-.128);
   vec4 bead=cloudEllipsoid(localHook-curl+.058*drift,vec3(.154,.162,.19));
   shed=joinBillows(shed,bead,.235);
   tuck=max(tuck,.82*(1.-smoothstep(.03,.48,abs(lobe.w-shed.w))));
   lobe=joinBillows(lobe,shed,.21);
  }
  if(lobe.w<.76 && lobe.w>-.94){
   vec4 furrows=lobeFurrows(local,cycle,mark,lod,drift);
   float exposed=smoothstep(-.94,-.45,lobe.w);
   // A small ripple rides on a long unbroken shoulder. Keep the
   // silhouette and the light on its surface in phase as it turns.
   lobe.w-=.219*exposed*(furrows.w-.24);
   lobe.xyz-=.219*exposed*furrows.xyz;
   tuck=max(tuck,.23*exposed*(1.-smoothstep(.09,.38,furrows.w)));
  }
  vec2 n=radial*lobe.x+tangent*lobe.z;
  lobe.xyz=vec3(n.x,lobe.y,n.y);
  float influence=clamp(.5+.5*(bank.w-lobe.w)/.16,0.,1.);
  pocket=mix(pocket,tuck,influence);
  pocket=max(pocket,.70*(1.-smoothstep(.04,.47,abs(bank.w-lobe.w))));
  bank=joinBillows(bank,lobe,.16);
 }
 return bank;
}
// The returning lip carries a folded skirt of dye up the outside of
// the descending jet. Unroll a meridional section towards the incoming
// stream. The inner fold turns faster, folding the same film back over
// itself two or three times. Its outer end trails in clear water.
vec2 collarFilm(vec3 q,float radius,float twist,float turn,vec3 grain,vec3 window){
 float surge=.5+.5*cos(2.*twist-.53*turn+.72*grain.g);
 float fold=sin(5.*twist+.94*grain.r+.57*turn);
 vec2 hub=vec2(.73+.18*surge+.084*fold,-.66+.18*fold-.27*surge);
 vec2 v=vec2(radius,q.y)-hub+.16*grain.xy;
 float d2=dot(v,v),gate=1.-smoothstep(.21,.64,d2);
 if(gate<.001)return vec2(0.);
 float a=(7.8+2.*surge+1.1*fold)*gate*gate/(1.+8.6*d2);
 vec2 spin=vec2(cos(a),sin(a));
 vec2 uv=mat2(spin,vec2(-spin.y,spin.x))*v;
 // A darker pocket between the primary sheet and its thinner inner
 // lamella gives the light a second curved edge to pick up.
 float h=uv.x+.08-.14*uv.y+.082*grain.z;
 float film=exp(-46.*h*h)+.44*exp(-143.*(h-.245)*(h-.245));
 float thickness=gate*(.38+.64*surge)*(.61+.39*fold*fold);
 float density=thickness*(.055+.68*film+.18*grain.x);
 float lit=.29+.26*dot(q.xz,window.xz)-.25*spin.y+.39*film+.19*grain.b;
 return vec2(max(0.,density),lit);
}
vec2 cloudSample(vec3 source,float turn,vec3 salt,float inlet,float opened,float lod,vec3 window,out vec2 ply){
 ply=vec2(0.);
 vec2 stroke;
 vec3 q=skirtPosition(source,salt,opened,turn,inlet,stroke);
 float radius=length(q.xz);
 if(radius>1.64 || q.y>1.14 || (q.y<-1.71 && radius>1.13))return vec2(0);
 vec3 label=rolledChart(q,turn,salt);
 vec3 grain=textureLod(uInkEddies,.26*label+salt,.45).rgb-.5;
 ply=vec2(.49*label.x+.32*label.z,.42*label.y-.21*label.z)+.058*grain.rg;
 // The tail is drawn from the issuing jet. Three pleats descend with
 // it and turn into the shaded saddle behind the cap.
 float stemLight=0.,stemDensity=0.;
 if(q.y<-.14){
  float h=clamp(-q.y/max(.28,inlet),0.,1.);
  vec3 jet=textureLod(uInkEddies,.32*q+salt-vec3(0.,.088*turn,0.),.55).rgb-.5;
  vec2 dir=q.xz/max(.013,radius);
  float twist=atan(dir.y,dir.x+.00001)+1.73*q.y-.51*turn+salt.y;
  float curtain=.5+.5*cos(3.*twist+.69*sin(1.8*q.y+salt.z)+.69*jet.r);
  // Draw the outer wall into uneven strands. Keep each filament on the
  // same turning sheet as the wider pleat that carries it down.
  float strand=.5+.5*cos(2.*twist-1.7*q.y+.21*turn+1.6*jet.b);
  float surge=plumePressure(vDrop,turn,2.9*q.y+.37*jet.r);
  float swell=1.65*surge-.39+.32*sin(twist+.64*jet.r);
  // The slug leaves a thick feed behind it. A pressure peak widens the
  // column first, then fans through the outer plies as it reaches the lip.
  // Keep the feed broad at the surface while the emulsion is pouring.
  // The neck draws in behind the descending head as the supply tails off.
  float feed=smoothstep(.32,.94,h)*(1.-smoothstep(.244,.440,uMaterialP));
  // The fresh emulsion keeps a continuous, luminous core. Its wider
  // pleats wrap the same falling column all the way into the shoulder.
  float milk=1.-smoothstep(.39,.654,uMaterialP);
  float root=mix(.321,.131,h)+.078*feed+.061*jet.g+.086*swell;
  root+=milk*(.073+.070*(1.-h)+.038*strand);
  float core=exp(-.94*pow(radius/max(.09,root),2.));
  float width=root+.036+.068*strand+(.291+.132*cos(twist))*(1.-h)*curtain;
  float wall=(radius-width)/(.069+.085*(1.-h)+.023*jet.g+.058*milk);
  float lace=exp(-wall*wall)*(.29+.71*curtain);
  float skirt=radius-width-.19-.084*swell-.21*jet.b;
  float wisps=exp(-82.*skirt*skirt)*curtain*(1.-h)*(.46+.39*strand);
  stemDensity=(core*(1.78+.58*jet.b)+(.19+.75*strand)*lace+wisps)*smoothstep(.14,.61,-q.y);
  stemDensity+=milk*(.30*core+.38*lace+.17*wisps)*smoothstep(.14,.54,-q.y);
  stemLight=.22+.53*dot(dir,window.xz)+.16*curtain+.18*jet.r+.27*strand*lace+.14*wisps+.25*surge*(.31+.69*lace);
  if(q.y> -1.71 && radius>.08 && vDrop<4){
   vec2 collar=collarFilm(q,radius,twist,turn,grain,window);
   float wet=collar.x*opened*smoothstep(.14,.54,-q.y)*smoothstep(-1.71,-1.28,q.y)
             *smoothstep(.08,.24,radius)*(1.-smoothstep(1.29,1.63,radius));
   stemDensity+=wet;
   stemLight=mix(stemLight,collar.y,wet/max(.0001,stemDensity));
  }
  if(q.y<-1.12)return vec2(stemDensity,stemLight);
 }

 vec2 dir=q.xz/max(.015,radius);
 float az=atan(dir.y,dir.x+.00001),orbit=cloudOrbit(turn,salt);
 float materialAz=az+orbit,rr=cloudRim(materialAz,turn,salt);
 // Low-frequency displacement travels in the same rolled chart as the
 // emulsion. Small photographic features modulate thickness and light;
 // they never independently move the silhouette.
 vec3 pos=q+(.075+.116*opened)*grain;
 float r=length(pos.xz);
 vec2 radial=pos.xz/max(r,.015);
 float saddle=.113*sin(2.*materialAz+salt.y)+.064*sin(3.*materialAz-.48*turn);
 vec2 section=vec2(r-rr,pos.y+.045+saddle);
 float span=length(section);
 vec2 crossN=section/max(.018,span);
 // The thick middle bows ahead. Its skirt doubles back around the
 // shoulders, leaving a concave collar of clear water above the margin.
 vec4 dome=cloudEllipsoid(pos-vec3(0,.234,0),vec3(.86,.511,.832));
 vec2 rimAxes=vec2(.267+.058*stroke.x,.309+.054*stroke.y);
 vec2 ring=section/rimAxes;float ringLen=max(.0001,length(ring));
 vec2 ringGrad=ring/(rimAxes*ringLen);
 vec4 torus=vec4(radial.x*ringGrad.x,ringGrad.y,radial.y*ringGrad.x,ringLen-1.);
 float overlap;vec4 lobe=shoulderBank(pos,az,orbit,turn,salt,lod,grain,stroke,overlap);
 vec4 mantle=joinBillows(dome,torus,.27);
 vec4 head=joinBillows(mantle,lobe,.23);
 if(head.w>.72)return vec2(stemDensity,stemLight);
 float junction=1.-smoothstep(.04,.48,abs(mantle.w-lobe.w));
 // Damp the finest displacement before it reaches the outline. In the
 // outer two voxel layers, folded curtains lose pigment at different
 // depths. Bright water can show through those edges into the dark recess.
 vec4 paper=textureLod(uInkEddies,.82*label+.13*grain.brg+salt.yzx,lod*.48)-.5;
 float ruffle=.55*paper.r+.30*paper.g+.15*paper.b;
 float border=head.w+.199*ruffle+.107*grain.g;
 float surface=1.-smoothstep(-.23,.18,border);
 float skin=smoothstep(-.69,-.075,border);
 float lobeShare=smoothstep(-.11,.22,mantle.w-lobe.w);
 float pocket=mix(.68*junction,overlap,lobeShare);
 float meridian=atan(section.y,section.x+.00001);
 // A vein winds around the rim and doubles back through the meridian.
 // Vary the pitch across its thickness, so the outer edge trails the
 // inner curl. Both ends lose contrast before the axis is singular.
 float phase=meridian+.91*turn+cloudHand(salt)*materialAz+.54*sin(2.*materialAz+salt.z)-9.1*span;
 float rollBand=smoothstep(.25,.62,r)*smoothstep(.06,.25,span);
 vec2 spiral=vec2(cos(2.*phase),sin(2.*phase));
 float crest=smoothstep(.32,.99,spiral.x)*rollBand;
 float backFold=(.5-.5*spiral.x)*rollBand;
 vec2 dye=textureLod(uInkFolds,ply+salt.xz,lod+.56).gb-.5;
 float gauze=smoothstep(-.28,.31,paper.a+.23*grain.b);
 float membrane=.47+.94*gauze;
 // The back of a turn stretches into a much thinner film. A compressed
 // second lip catches light just before the curl rolls back over itself.
 float returnLip=smoothstep(.44,.96,spiral.y+.26*dye.x)*rollBand*skin;
 float lamina=exp2(.74*dye.x+.24*dye.y+.31*returnLip);
 float ink=surface*mix(.86,2.34*membrane,skin)*lamina*(1.+.68*crest-.66*backFold);
 float fringe=border-.215-.185*grain.x-.075*spiral.x;
 // The thin outside of a rolling crest separates from the dense
 // part. A narrow layer of clearer water shows through the gap.
 float returnEdge=fringe-.248-.061*rollBand*spiral.y+.045*paper.a;
 float gauzeEdge=exp(-68.*returnEdge*returnEdge)*(.26+.74*returnLip);
 float veil=(exp(-33.*fringe*fringe)+.66*gauzeEdge)*(.074+.49*gauze)*(.39+.61*gauze);
 veil*=1.-smoothstep(.46,.72,head.w);
 // The stretched edge lets more light through. Its dye thickens as
 // the roll gathers against the throat. Feather only the outer skin
 // before the sampling bounds, leaving the through-going stem intact.
 ink=(ink+veil)*(1.+skin*(.31*stroke.y-.25*stroke.x));
 ink*=smoothstep(-1.12,-.91,q.y)*(1.-smoothstep(1.41,1.64,radius))
     *(1.-smoothstep(.94,1.14,q.y));
 float deep=max(0.,-head.w);
 vec3 across=vec3(-radial.x*crossN.y,crossN.x,-radial.y*crossN.y);
 vec3 normal=normalize(head.xyz+1.26*rollBand*spiral.y*across+skin*(.67*paper.gbr+.31*grain)+vec3(.00001));
 // The normal, thickness beneath this surface and the shielding where
 // shoulders meet give one stable key and a cool reflected fill. No
 // second evaluation of the cloud is needed for the optical shadow.
 float lambert=dot(normal,window);
 float wetCatch=smoothstep(.63,.995,dot(normal,normalize(window+vec3(0.,0.,1.))));
 wetCatch*=wetCatch*skin*(1.-pocket);
 float light=.401+.455*lambert+.117*max(0.,normal.z)-.23*pocket*(.48+.52*skin)
            +.205*crest-.18*backFold-.115*min(1.,deep)+skin*(.20*dye.y+.088*dye.x+.13*ruffle);
 // Only the exposed lip picks up the skylight. Where the lip folds
 // back into a neighbouring billow, leave a narrow, darker seam.
 float lip=skin*(1.-abs(normal.z))*smoothstep(-.32,.65,lambert);
 // Light travels out over the nose, catches the outside pleats and
 // breaks into bright hairs on the thinner return current.
 float pulse=plumePressure(vDrop,turn,1.8*r-1.1*q.y+.42*grain.b);
 light+=veil*.39+(.32*lip+.22*returnLip)*(1.-pocket)-.15*pocket*skin;
 light+=.21*wetCatch+.188*stroke.x*lip-.15*stroke.y*pocket;
 light+=pulse*(.35*crest+.19*gauze+.23*lip)*skin-.072*backFold;
 float total=ink+stemDensity;
 return vec2(total,(ink*light+stemDensity*stemLight)/max(.0001,total));
}

`;
// The free cloud atlas packs one tile per depth slice. Share both
// resolutions with the diagnostic readback, including the unused row ends.
const desktopCells=[44,19],phoneCells=[23,12];
export function cloudSourceLookup(capN,width){
 const cells=capN===56?desktopCells:phoneCells;
 const ranks=cells.map(n=>({n,pitch:n+2,cols:Math.floor(width/(n+2))}));
 const split=Math.ceil(4*ranks[0].n/ranks[0].cols)*ranks[0].pitch;
 return (x,y)=>{
  const far=y>=split;
  const {n,pitch,cols}=ranks[far?1:0];
  if(x>=cols*pitch)return -1;
  const tile=Math.floor(x/pitch)+cols*Math.floor((far?y-split:y)/pitch);
  const id=Math.floor(tile/n);
  return far?id+4:id<4?id:-1;
 };
}
const cloudBounds=/*glsl*/`
vec3 cloudMin(float inlet){return vec3(-2.4,-max(.54,inlet),-1.70);}
const vec3 cloudMax=vec3(2.4,1.09,1.70);
// Give the turning head most of the existing voxels. The thinner shaft
// and the margin used for contact can interpolate over longer distances.
const vec2 coreHalf=vec2(1.55,1.12),coreShare=vec2(.804,.79);
vec2 cloudHeightSplit(float top){
 float shoulder=max(-.88,.51*top);
 return vec2(shoulder,min(.31,(shoulder-top)/(cloudMax.y-top)));
}
vec3 cloudPosition(vec3 grid,vec3 lower){
 vec2 s=2.*grid.xz-1.,u=abs(s);
 vec2 xz=sign(s)*(min(u/coreShare,vec2(1))*coreHalf
         +max(vec2(0),u-coreShare)/(1.-coreShare)*(cloudMax.xz-coreHalf));
 vec2 cut=cloudHeightSplit(lower.y);
 float y=lower.y+(cut.x-lower.y)*min(1.,grid.y/cut.y)
                +(cloudMax.y-cut.x)*max(0.,grid.y-cut.y)/(1.-cut.y);
 return vec3(xz.x,y,xz.y);
}
vec3 cloudGrid(vec3 p,vec3 lower){
 vec2 u=abs(p.xz);
 vec2 xz=.5+.5*sign(p.xz)*(min(u/coreHalf,vec2(1))*coreShare
          +max(vec2(0),u-coreHalf)/(cloudMax.xz-coreHalf)*(1.-coreShare));
 vec2 cut=cloudHeightSplit(lower.y);
 float y=cut.y*min(1.,(p.y-lower.y)/(cut.x-lower.y))
        +(1.-cut.y)*max(0.,p.y-cut.x)/(cloudMax.y-cut.x);
 return vec3(xz.x,y,xz.y);
}
// Pack the optical mass, mass-weighted light and two material coordinates
// into one texel. Every slice uses the same contact and inverse roll.
int cloudCells(int id,int close){return close==56?(id<4?${desktopCells[0]}:${desktopCells[1]}):(id<4?${phoneCells[0]}:${phoneCells[1]});}
int cloudRows(int tiles,int columns){return (tiles+columns-1)/columns;}
int cloudRankHeight(int id,int close,int width){
 int n=cloudCells(id,close),pitch=n+2;
 return pitch*cloudRows((id<4?4:12)*n,width/pitch);
}
ivec2 cloudTile(int id,int z,int close,int width){
 int n=cloudCells(id,close),pitch=n+2,cols=width/pitch;
 int t=(id<4?id:id-4)*n+z;
 return ivec2(t%cols*pitch,t/cols*pitch+(id<4?0:cloudRankHeight(0,close,width)));
}
// Inverse roll about a slanted axle. The outlying water rotates more
// slowly, stretching the face into a scroll while the dense centre rolls
// over itself. Preserve both the axial coordinate and the section area.
vec3 billowRoll(vec3 q,vec3 hub,vec2 axis,float rate,float reach){
 vec3 p=q-hub;
 float depth=dot(p.yz,vec2(-axis.y,axis.x));
 vec2 d=vec2(p.x,dot(p.yz,axis));
 float envelope=max(0.,1.-(dot(d,d)+.43*depth*depth)*reach);
 float a=rate*envelope*envelope;
 vec2 shift=mat2(cos(a),sin(a),-sin(a),cos(a))*d-d;
 return q+vec3(shift.x,axis*shift.y);
}
// First the nose meets resistance, fans out and turns up the sides.
// Subsequent charges travel along the same path as the pressure wave
// in the feed. The oblique crossing makes one shoulder lead the other.
vec2 capStroke(vec3 q,vec3 salt,float hand,float turn,float opened){
 vec4 jet=inkJetSource[vDrop];
 float span=.109+.057*(1.-jet.y)+.022*sin(2.85*jet.z+.79*float(vDrop));
 float side=dot(q.xz,vec2(.74*hand,.43));
 float delay=side*inversesqrt(1.+side*side);
 float age=(uMaterialP-jet.w)/span-.34*delay;
 // The first lip fans out while the eye crosses the surface. Stretch
 // its upward roll so the nearest banks turn back into one another.
 age+=.12*smoothstep(.038,.194,uMaterialP-jet.w);
 float brake=smoothstep(.35,1.,age);
 float curl=smoothstep(.99,1.76,age);
 float tuck=smoothstep(1.57,2.49,age);
 float station=.27+.91*delay+.31*sin(salt.z+.29*turn);
 float push=plumePressure(vDrop,turn,station);
 float returning=plumePressure(vDrop,turn,station+1.46);
 return vec2(brake-curl,curl-tuck)+opened*mix(.21,1.,tuck)*vec2(push,returning);
}
vec3 skirtPosition(vec3 q,vec3 salt,float opened,float turn,float inlet,out vec2 stroke){
 // The falling jet snakes in the wake of each billow. Both ends of the
 // undulation are pinned, to the surface and to the advancing collar.
 float height=clamp(-q.y/max(.01,inlet),0.,1.);
 // Follow a crest from the inlet toward its head. Its outside edge
 // coasts a little behind the center, then folds back up underneath it.
 float milk=1.-smoothstep(.43,.66,uMaterialP);
 float flutter=(salt.x-.56*turn)+q.y*(2.34-.98*milk);
 float trail=4.*height*(1.-height)*opened;
 // One long helix winds out of the mouth into the cap. Let the
 // adjacent stream see its other face, then hand over to the wake.
 float spiral=3.45*height+1.81*uMaterialP+1.29*float(vDrop%2)-.24*turn;
 float reach=mix(.19,.32,smoothstep(2.,5.3,inlet));
 q.xz-=trail*milk*reach*vec2(cos(spiral),.76*sin(spiral));
 trail*=1.-.84*milk;
 q.xz-=trail*(vec2(.46,.28)*sin(vec2(flutter,1.41*flutter+salt.z))
           +vec2(.118,.087)*cos(vec2(1.8*flutter,2.11*flutter-salt.y)));
 stroke=vec2(0.);
 if(q.y < -1.72)return q;
 float hand=sin(3.15*salt.x)<0.?-1.:1.;
 float tide=.29*turn+salt.y,lean=sin(tide);
 // The crest widens as the new charge reaches the bottom. Its
 // returning flow pulls the margin back up on a slanted axis. Apply
 // the inverse displacement to the entire bank, down to the fine dye.
 stroke=capStroke(q,salt,hand,turn,opened)*mix(.36,.78,smoothstep(.58,.77,uMaterialP));
 float push=stroke.x,returning=stroke.y;
 float bank=smoothstep(-1.72,-.5,q.y);
 // The skirt spreads mainly across the current. Its turned-up lip
 // lifts around a dense nose which continues to descend in the middle.
 float margin=smoothstep(.12,1.09,length(q.xz));
 float swell=bank*(.337*push-.106*returning+milk*(.079+.10*returning));
 q.xz/=1.+swell*vec2(1.,.53);
 q.y+=bank*(margin*(.15*push+.41*returning)-.122*push)+swell*q.y*(1.-.55*milk);
 // The pressure front spreads faster than the liquid turning up
 // behind it. Wind the trailing edge around that moving shoulder.
 float swirl=hand*bank*opened*(.69*returning-.38*push+.42*sin(.67*turn+salt.z-1.84*q.y));
 q.xz=mat2(cos(swirl),sin(swirl),-sin(swirl),cos(swirl))*q.xz;
 float pitch=bank*hand*(.23*lean*opened+.17*(push-returning));
 q.xy=mat2(cos(pitch),sin(pitch),-sin(pitch),cos(pitch))*q.xy;
 float side=q.x*hand;
 float spread=opened*smoothstep(-.92,1.16,side+.31*q.z);
 float hood=smoothstep(-1.65,-.41,q.y);
 q.x/=1.+(.04+.075*lean+.17*spread)*opened*hood;
 q.y+=opened*hood*(.121*side*lean+.104*sin(2.6*q.x+salt.z)+.17*spread*spread);
 // Two counter-rotating eddies stretch the skirt past the cap, one
 // rolling towards the glass and the other receding behind the feed.
 vec2 axis=vec2(.949,.315);
 q=billowRoll(q,vec3(hand*(.94+.15*lean),-.38,.24),axis,
               hand*(opened*(2.81+.86*sin(.44*turn+salt.x))+1.57*returning),.87);
 q=billowRoll(q,vec3(-hand*.81,-.19+.15*lean,-.11),vec2(axis.x,-axis.y),
               -hand*(opened*(2.39+.92*cos(.36*turn+salt.y))+1.38*push),1.21);
 return q;
}
float cloudHand(vec3 salt){return sin(salt.x+salt.z)<0.?-1.:1.;}
float cloudOrbit(float turn,vec3 salt){return cloudHand(salt)*(.238+.052*sin(salt.y))*turn;}
float cloudRim(float az,float turn,vec3 salt){
 return .70+.115*sin(2.*az+salt.x+.72*sin(.48*turn))+.074*sin(5.*az-salt.z+.52*sin(.72*turn));
}
vec3 rolledChart(vec3 q,float turn,vec3 salt){
 float r=length(q.xz);vec2 dir=q.xz/max(.012,r);
 float orbit=cloudOrbit(turn,salt);
 float az=atan(dir.y,dir.x+.00001)+orbit;
 float rim=cloudRim(az,turn,salt);
 vec2 v=vec2(r-rim,q.y+.055);
 float spin=turn*(.85+.096*sin(salt.x))+.79*sin(4.1*length(v)+.61*sin(2.*az+salt.x)-.42*turn);
 vec2 adv=mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*v;
 vec2 rest=vec2(cos(az),sin(az));
 vec3 cap=vec3(rest.x*(rim+adv.x),adv.y,rest.y*(rim+adv.x));
 // Turbulence reaches the stem as a rising twist. The cap's toroidal
 // coordinates become singular at its axis, so use the injected jet there.
 vec2 stem=mat2(cos(orbit),sin(orbit),-sin(orbit),cos(orbit))*q.xz;
 return mix(vec3(stem.x,q.y+.16*sin(.64*turn-1.4*q.y),stem.y),cap,
            smoothstep(.045,.38,r)*smoothstep(-1.26,-.51,q.y));
}
`;
// Cache extinction, window illumination and dye coordinates together.
// The final photographic plies resolve on the visible surface native
// to the display, using the first optical depth integrated along the ray.
export const INK_CLOUD_VOLUME_FS=/*glsl*/`#version 300 es
precision highp float;
precision highp int;
precision highp sampler3D;
uniform sampler3D uInkEddies;
uniform sampler2D uInkFolds;
uniform int uCapCells;
uniform float uJetDrift,uMaterialP,uAspect;
uniform ivec2 uAtlasSize;
uniform float uBloomP;
uniform vec4 uCloudIntakes[32];
int vDrop;
${CLOUD_CONTACT_GLSL}
${INK_PLUME_VORTEX_GLSL}
${cloudBounds}
${INK_WAKE_GLSL}
${cloudField}
out vec4 optics;
void main(){
 ivec2 pixel=ivec2(gl_FragCoord.xy);
 int W=uAtlasSize.x;
 int nearH=cloudRankHeight(0,uCapCells,W);
 bool distant=pixel.y>=nearH; if(distant)pixel.y-=nearH;
 int n=cloudCells(distant?4:0,uCapCells),pitch=n+2,cols=W/pitch;
 int tile=pixel.x/pitch+cols*(pixel.y/pitch);
 int drop=(distant?4:0)+tile/n,z=tile%n;
 ivec2 xy=pixel%pitch-1;
 optics=vec4(0);
 if(pixel.x>=cols*pitch||drop>=(distant?16:4))return;
 // Both branches have reached their receivers. The viewing ray already
 // skips this source, so its extinction atlas has no further consumers.
 if(uMaterialP>=max(uCloudIntakes[drop*2].w,uCloudIntakes[drop*2+1].w)+${CLOUD_DRAW_IN})return;
 vDrop=drop;
 vec4 params=plumeFlowParams(drop,uMaterialP,uAspect);
 if(drop==0)params.y*=ridgeBloom(uBloomP);
 if(params.y<.003)return;
 float inlet=params.w/params.y,seed=inkJetSource[drop].z;
 vec3 grid=(vec3(xy,z)+.5)/float(n);
 vec3 q=cloudPosition(grid,cloudMin(inlet)),salt=vec3(.73,1.37,2.23)*(seed+.31);
 // Contact can bank pigment close to the edge of the packed box. Clear
 // its last interpolation cell on the sides and bottom. The surface is
 // an actual inlet and retains its optical depth to the waterline.
 vec2 sides=min(grid.xz,1.-grid.xz);
 float clearance=float(n)*min(min(sides.x,sides.y),1.-grid.y);
 // Diffuse the last traces at the outer curl before a single coarse
 // interpolation cell can carry a whole isolated plume of pigment.
 float rim=length(q.xz*vec2(.49,.61));
 float softness=1.-smoothstep(.63,1.,rim);
 // No folded field, shadow or lighting can give this voxel weight.
 if(clearance<=.5||softness<=0.)return;
 float turn=billowTurn(drop,uMaterialP,uJetDrift);
 float opened=smoothstep(.025,.194+.047*sin(3.*seed),params.x);
 opened=mix(opened,smoothstep(.015,.118+.022*sin(3.*seed),params.x),1.-smoothstep(.29,.48,uMaterialP));
 // The water ahead of the falling jet pushes the exposed folds back
 // up into the cap. Round the advancing end in tank space, before a
 // leaning shoulder can carry a broad face into the atlas boundary.
 float resistance=smoothstep(.39,1.05,q.y);
 q.y+=resistance*resistance*(.28+.19*rim+.06*sin(5.7*q.x+.81*turn+salt.z));
 float contactTime=uMaterialP+.034*sin(.56*uJetDrift)*(1.-${CLOUD_GATHER_GLSL});
 float bank;vec3 source=contactSource(q,contactTime,bank);
 // The volume is stored in tank axes. Trace the shaft to its actual inlet
 // and put the cap in the tilted jet frame before tracing its material.
 vec4 lip=plumeBendAt(drop,params.w,true,params,uAspect);
 float metric=mix(max(${PLUME_MIN_ASPECT},uAspect)/max(1.,uAspect),1.,${CLOUD_GATHER_GLSL});
 vec2 axisShift=(plumeBendAt(drop,params.w+source.y*params.y,false,params,uAspect).xy-lip.xy)/params.y;
 vec2 aspectScale=vec2(metric,1.);
 vec2 slope=lip.zw*aspectScale*plumeHeadTilt(params.w,params);
 vec3 shaft=source;shaft.xz-=axisShift*aspectScale;
 float inCap=smoothstep(-1.01,-.41,source.y);
 source=mix(shaft,plumeTurnVector(source,-slope),inCap);
 source=turnInkWake(source,drop,contactTime,-1.);
 float lod=log2(168./float(n));
 vec3 window=normalize(mix(vec3(-.42,-.72,.55),plumeTurnVector(vec3(-.42,-.72,.55),-slope),inCap));
 vec2 ply;
 vec2 field=cloudSample(source,turn,salt,inlet,opened,lod,window,ply);
 if(field.x<.001)return;
 float light=field.y-.050*bank;
 float density=field.x*(1.+.62*min(1.5,bank))*smoothstep(.5,2.05,clearance)*softness;
 optics=vec4(density,density*light,density*ply);
}`;

export const INK_MUSHROOM=/*glsl*/`
${cloudBounds}
uniform highp sampler2D uCloudVolume;
uniform float uIntakeTurn;
vec4 cloudVoxel(vec3 p,vec3 lower,int n,vec2 texSize){
 vec3 grid=cloudGrid(p,lower)*float(n)-.5;
 if(any(lessThan(grid,vec3(-.5)))||any(greaterThan(grid,vec3(float(n)-.5))))return vec4(0);
 int z=int(floor(grid.z));
 vec2 at=(vec2(cloudTile(vDrop,clamp(z,0,n-1),uCapCells,int(texSize.x)))+grid.xy+1.5)/texSize;
 vec2 next=(vec2(cloudTile(vDrop,clamp(z+1,0,n-1),uCapCells,int(texSize.x)))+grid.xy+1.5)/texSize;
 return mix(texture(uCloudVolume,at),texture(uCloudVolume,next),fract(grid.z));
}
vec3 cloudPigment(float opacity,float light,float z){
 // The advancing nose can catch a second lip of the same window.
 // Roll the brightest layers off softly, preserving their marbling.
 float excessLight=max(0.,light-.68);
 light=max(.014,light-excessLight*excessLight/(.61+excessLight));
 // A grazing chord catches the window through the outermost ply. The
 // glint is lost in the thick central column and in the distant jets.
 float edge=4.*(1.-opacity)*opacity;
 float grazing=edge*edge*(.24+.76*smoothstep(.20,.8,light));
 // Dense carbon absorbs even on the window side. Indigo and opal
 // transmission belong to the thin return of each fold.
 float exposed=smoothstep(.64,1.07,light);
 float incident=light*light*(1.-.335*opacity);
 vec3 charcoal=vec3(.007,.014,.029)+vec3(.16,.258,.411)*incident;
 charcoal+=vec3(.103,.124,.141)*exposed*exposed;
 vec3 milk=mix(vec3(.223,.315,.431),vec3(1.,.949,.865),smoothstep(-.043,1.153,light));
 milk+=vec3(.125,.109,.105)*opacity*(1.-light);
 vec3 rgb=mix(charcoal,milk,vHeadWhite);
 rgb+=mix(vec3(.121,.187,.251),vec3(.125,.194,.244),vHeadWhite)*grazing;
 rgb+=mix(vec3(.075,.145,.166),vec3(.133,.124,.102),vHeadWhite)
      *exposed*exposed*edge;
 // Preserve the ivory folds where several paths scatter into white.
 vec3 excess=max(rgb-.86,vec3(0));
 rgb-=excess*excess/(.22+excess);
 // The converging pair have enough contrast to see the material they
 // entrain. Water between successive curtains softens their far banks.
 float water=1.-smoothstep(.14,.76,z);
 float haze=.51*water;
 rgb=mix(min(rgb,vec3(1)),vec3(.11,.239,.291),haze);
 return rgb;
}

// Track the first optical depth in cap space. The two sides of the nose
// turn outwards and curl back up behind the feed. The inner side of each
// turn moves faster. Project the continuous sheet once at its visible
// surface rather than smearing its folds across the full depth of the cap.
vec2 mantleRoll(vec2 p,vec2 hub,float rate,float spread,inout float stretch){
 vec2 r=p-hub;
 float t=max(0.,1.-spread*dot(r,r));
 float a=rate*t*t*(1.6-.6*t);
 float skew=2.*rate*(1.-t)*t*(3.2-1.8*t);
 stretch+=skew*skew;
 return hub+mat2(cos(a),sin(a),-sin(a),cos(a))*r;
}
float facingRelief(vec4 moments,float weight,float lod,float seed,float turn,out vec3 chart){
 chart=vec3(0.);
 if(weight<.00001)return 0.;
 vec3 skin=moments.xyz/weight;
 vec2 face=skin.xy+skin.z*vec2(.155,-.072);
 float spread=sqrt(max(0.,moments.w/weight-dot(skin,skin)));
 float hand=cloudHand(vec3(.73,1.37,2.23)*(seed+.31));
 float pulse=turn*.57+seed;
 float surge=cos(pulse),tide=sin(pulse+.6);
 // The paired scrolls have distinct axes and moments of acceleration.
 // Carry a final, smaller return curl on the edge of the upstream face.
 vec2 p=face*vec2(hand,1.);
 float stretch=1.,fall=.064*turn;
 p=mantleRoll(p,vec2(.717+.16*surge,-.062+.18*tide),-2.97-1.06*tide,1.09,stretch);
 p=mantleRoll(p,vec2(-.56-.11*tide,-.238-.205*surge),2.56+1.22*surge,1.28,stretch);
 p=mantleRoll(p,vec2(.08*sin(.85*pulse),.399+.067*surge),1.05+.71*sin(pulse),3.2,stretch);
 vec2 uv=vec2(.343,.267)*p+fract(vec2(.73,2.23)*(seed+.31));
 uv.y-=fall;
 vec4 grain=textureLod(uInkEddies,vec3(uv,.047*turn+seed),.56+.32*lod)-.5;
 uv+=.086*grain.rg;
 chart=vec3(uv,dot(uv,uv)+.025*spread*spread);
 float mip=max(1.05+.79*lod,log2(1.+6.*spread))+.41*log2(stretch);
 // Each illuminated crest buries the lee of the next fold. Follow the
 // same material chart with broad and fine filters through the turn.
 vec3 film=textureLod(uInkFolds,uv,mip).rgb-.5;
 vec3 broad=textureLod(uInkFolds,uv,mip+2.4).rgb-.5;
 vec2 stepUV=vec2(-1.35*hand,1.67)*exp2(mip)/vec2(textureSize(uInkFolds,0));
 vec3 upper=textureLod(uInkFolds,uv+stepUV,mip+.25).rgb-.5;
 vec3 fold=film-broad;
 float light=dot(fold,vec3(.34,.32,.50))+dot(film-upper,vec3(.18,.28,.39));
 vec3 seam=textureLod(uInkFolds,uv*2.14+.13*film.gb,mip+.78).rgb-.5;
 light+=.19*seam.r+.22*seam.g+.23*seam.b;
 light+=.11*broad.b+.092*grain.a;
 return 1.12*light*inversesqrt(1.+4.85*light*light)/(1.+1.65*spread);
}
// The shaded concavity on a returning lip should move with the veil
// above it. Trace two short chords up to the window through the same
// extinction atlas, weighted at the first visible depth, before toning.
float foldShadow(vec4 moment,float weight,vec3 lower,int cells,vec2 texSize){
 if(weight<.0001||vDrop>=4)return 0.;
 vec3 p=moment.xyz/weight;
 vec3 toWindow=vec3(-.42,-.72,.55);
 float veil=cloudVoxel(p+.206*toWindow,lower,cells,texSize).x;
 float bank=cloudVoxel(p+.49*toWindow,lower,cells,texSize).x;
 float light=exp(-.81*veil-.55*bank);
 return .426*(light-.71);
}
vec4 mushroomCloud(vec2 uv,vec4 frame,float seed,float share,float split,float solid,out vec4 nearInk,out vec4 facing){
 nearInk=vec4(0);facing=vec4(0);
 if(frame.z<.003||share<=.0001||min(vCloudPull.z,vCloudPull.w)>=1.)return vec4(0);
 float radius=frame.z,depth=frame.w,inlet=vCloudSpan.x;
 // The early opposing plies are transparent and share a rolling bank.
 // Keep their optical split inside that bank. Otherwise a nearly clear
 // corner of a passing sheet can sort an entire cap across its neighbour.
 if(split<100.&&uMaterialP<.642){
  float film=(1.-smoothstep(.42,.642,uMaterialP))*(1.-smoothstep(.42,.89,solid));
  split=mix(split,frame.y+.37*radius,film);
 }
 vec2 pull=vCloudPull.zw;
 bool taking=max(pull.x,pull.y)>0.;
 float breadth=1.-.79*min(pull.x,pull.y);
 // The top of a free jet meets the waterline abruptly. As soon as
 // the upper branch detaches it is submerged on all sides. Dissolve
 // that open face over the remaining length of the stretched column.
 float detached=smoothstep(.015,.52,pull.x);
 float strain=length(vCloudPull.xy)/max(.24,inlet*vCloudSpan.y);
 float thinning=detached*smoothstep(.31,1.38,strain);
 float noseSqueeze=1.-.79*pull.y,noseStretch=noseSqueeze/vCloudSpan.y;
 float pixels=radius*uSize.y/tankW(frame.y,uCam);
 float lod=clamp(log2(175./max(1.,pixels)),0.,3.5);
 vec3 center=vec3(frame.x,depth,frame.y);
 vec3 metric=vec3(vCloudMetric,1./vCloudSpan.y,1.)/radius;
 vec3 q=(headRay(uv,frame.y)-center)*metric;
 vec3 ray=(headRay(uv,frame.y+1.)-center)*metric-q;
 vec3 inv=sign(ray+vec3(1e-15))/max(abs(ray),vec3(.000001));
 vec2 limits=intakeReach(pull);
 vec2 low=min(vec2(0),vCloudPull.xy)-limits,high=max(vec2(0),vCloudPull.xy)+limits;
 vec3 A=(vec3(low.x,-inlet,low.y)-q)*inv,B=(vec3(high.x,1.09*noseStretch,high.y)-q)*inv;
 vec3 lo=min(A,B),hi=max(A,B);
 float begin=max(lo.x,max(lo.y,lo.z)),end=min(hi.x,min(hi.y,hi.z));
 if(end<=begin)return vec4(0);
 vec3 delta=ray*(begin-end);
 vec3 lower=cloudMin(inlet);int cells=cloudCells(vDrop,uCapCells);
 vec2 texSize=vec2(textureSize(uCloudVolume,0));
 // Slice distances live in the moving cap frame. Clipping the first
 // and last slice continuously keeps the fold steady as its bounds move.
 float detail=smoothstep(.18,.8,frame.y)*smoothstep(32.,145.,pixels*breadth);
 float rayLength=length(delta);
 float pitch=max(breadth/mix(8.5,13.5,detail),rayLength/49.);
 vec3 towardGlass=normalize(ray),nearPoint=q+ray*end;
 float handed=sin(seed)<0.?-1.:1.;
 mat2 inverseNose=mat2(1.);
 if(taking && max(nearPoint.y,nearPoint.y+delta.y)>=0.){
  // Below the lip h=1. Both the receiver and its inverse turn are
  // constant across this whole section of the viewing chord.
  float winding=2.85*pull.y*handed+.54*sin(3.14159*pull.y)*sin(seed+2.8+uIntakeTurn);
  inverseNose=mat2(cos(winding),-sin(winding),sin(winding),cos(winding))/noseSqueeze;
 }
 // Lock the integration lattice to the cap's depth, not to the near
 // intersection. A slanted ray then crosses identical optical slices
 // across a face, avoiding crawling marks in a lip at grazing incidence.
 float first=fract(nearPoint.z/(pitch*towardGlass.z))*pitch;
 float pathMetric=length(towardGlass*vec3(1.,vCloudSpan.y,1.));
 vec2 transmission=vec2(1),lightSum=vec2(0),surfaceWeight=vec2(0);
 vec4 marks[2];marks[0]=vec4(0);marks[1]=vec4(0);

 // Resolve wisps smaller than the packed field along the viewing chord.
 // The rotating carrier travels with this head. A second, finer current
 // through it keeps the wake evolving even while the downward jet slows.
 float turn=billowTurn(vDrop,uMaterialP,uJetDrift);
 vec3 drift=vec3(.13*sin(turn*.32+seed),-.078*turn,.17*cos(.41*turn-seed));
 float fine=detail*(1.-smoothstep(.31,.86,min(pull.x,pull.y)));
 // As the eye approaches the nose of the plume, let the front
 // shoulder transmit more of the rolling layers beyond it.
 float close=smoothstep(.28,.491,uMaterialP)*(1.-smoothstep(.655,.76,uMaterialP));
 float wash=max(close,smoothstep(.47,.674,uMaterialP))*smoothstep(.32,.84,frame.y);
 float distance=0.;
 for(int i=0;i<51;i++){
  if(distance>=rayLength)break;
  float span=min(rayLength-distance,i==0?first:pitch);
  float mid=distance+.5*span;distance+=span;
  if(span<=.00001)continue;
  float sampleZ=frame.y+mix(end,begin,mid/rayLength);
  vec3 p=nearPoint-towardGlass*mid;
  float visibility=1.;
  if(uSwim[3].z>0.){
   // The chord provides a sampling lattice, but the passing eye bends
   // its ray in the tank. Resolve the actual dye and its near clipping
   // on that ray, just as for the parcels gathering in the head atlas.
   vec4 parcel=tankSlice(sampleZ);
   if(parcel.w<=.075)continue;
   p=(parcel.xyz-center)*metric;
   visibility=smoothstep(.075,.18,parcel.w);
  }
  int layer=sampleZ>split?1:0;
  if(transmission[layer]<.012){if(layer==0)break;continue;}
  // Shorten a real column between its two intakes. The nose and stem
  // bank on different clocks, leaving a twisted saddle between them.
  // Inverse transport keeps each folded ply attached through the bend.
  vec3 source=p;
  float squeeze=1.,travel=0.;
  if(taking && p.y>=0.){
   source=vec3(0.,p.y/noseStretch,0.);
   source.xz=inverseNose*p.xz;
   squeeze=noseSqueeze;travel=pull.y;
  }else if(taking){
   // The banking nose contracts equally along all three axes. Behind
   // it, a monotone projective stretch takes up the slack between the
   // two receivers. Both branches share a tangent at the rim (y=0).
   float alongStem=clamp(-p.y/max(.001,inlet),0.,1.);
   source.y=p.y/mix(noseStretch,1.,alongStem);
   float h=smoothstep(0.,1.,1.+source.y/max(.001,inlet));
   travel=mix(pull.x,pull.y,h);
   squeeze=1.-.79*travel;
   float bridge=4.*h*(1.-h);
   // Follow the receiver's circulation after the free plunge coasts down.
   // The same periodic angle runs through a pause and retraces on reverse.
   float engaged=sin(3.14159*travel),phase=seed+2.8*h+uIntakeTurn;
   vec2 current=vec2(cos(phase),sin(phase));
   vec2 path=(1.-h)*vCloudPull.xy+.22*bridge*engaged*current;
   float winding=(1.65+2.4*(h-.5))*travel*handed+.54*engaged*current.y;
   vec2 axis=(p.xz-path)/squeeze;
   source.xz=mat2(cos(winding),-sin(winding),sin(winding),cos(winding))*axis;
  }
  // The clearing front has no optical depth beyond its last fold. Skip
  // those chord samples before fetching the fine dye and its lighting.
  float front=0.;
  vec2 along=vec2(0);
  if(taking){
   float radial=length(source.xz);
   along=source.xz/max(.06,radial);
   float seam=.858-.169*smoothstep(.14,1.36,radial)+.062*dot(along,vec2(cos(seed+1.9*source.y),sin(seed+1.9*source.y)));
   front=travel-seam;
   if(front>=.15)continue;
  }
  bool visibleSkin=transmission[layer]>.48;
  vec4 eddy=vec4(0.);
  if(fine>.01 && abs(source.x)<2.18 && abs(source.z)<1.70){
   vec3 label=source*vec3(.74,.57,.82)+drift+seed;
   eddy=textureLod(uInkEddies,label,.44+.56*lod)-.5;
   vec3 curl=textureLod(uInkEddies,1.98*label+.275*eddy.xyz-drift.yzx,1.+lod).rgb-.5;
   // Thin folds are pulled into smaller eddies on the way around
   // the cap. Carry this finer fringe with the same pressure pulse.
   source+=fine*(.11*eddy.xyz+.058*curl);
   eddy.a+=.62*curl.g;
  }
  vec4 field=cloudVoxel(source,lower,cells,texSize);
  if(field.x<=.002)continue;
  // The trilinear footprint of one far voxel can be much larger than
  // the strip of clear water between two neighbouring plumes.
  float density=field.x*smoothstep(0.,mix(.39,.131,detail),field.x),light=field.y/field.x;
  float gauze=fine*(1.-smoothstep(.08,1.45,density));
  density*=max(.09,1.+1.51*eddy.a*gauze);
  light+=fine*(.125*eddy.y+.115*eddy.z)+.32*eddy.a*gauze;
  if(taking){
   float crest=exp(-65.*front*front)*(.30+.70*smoothstep(-.7,.69,dot(along,vec2(-.79,.61))));
   light+=.155*crest-.046*exp(-92.*(front+.16)*(front+.16));
   density*=(1.-smoothstep(-.02,.15,front))*(1.-smoothstep(.91,1.,travel))/squeeze;
   float spanUp=clamp(-source.y/max(.01,inlet),0.,1.);
   float release=smoothstep(.12-.15*thinning,.78-.33*thinning,spanUp+.13*eddy.y);
   float drain=smoothstep(.03,.31,spanUp);
   density*=max(0.,1.-detached*release)*(1.-.9*thinning*drain);
  }
  float absorb=3.16-wash*(.64+.52*gauze);
  float alpha=1.-exp(-span*pathMetric*density*absorb*share*visibility);
  float weight=transmission[layer]*alpha;
  if(visibleSkin){
   // Deeply overlapping folds have different meridian labels. Carry a
   // second chart on the surrounding water to keep the smallest pleats
   // moving with that current where those labels converge at a pole.
   vec3 mark=source+vec3(.21*field.zw/field.x,0.);
   float skinWeight=weight*smoothstep(.48,.93,transmission[layer]-.25*weight);
   marks[layer]+=skinWeight*vec4(mark,dot(mark,mark));
   surfaceWeight[layer]+=skinWeight;
  }
  lightSum[layer]+=weight*light;
  transmission[layer]-=weight;
 }
 vec3 backChart,frontChart;
 vec2 relief=vec2(facingRelief(marks[0],surfaceWeight.x,lod,seed,turn,backChart),
                  facingRelief(marks[1],surfaceWeight.y,lod,seed,turn,frontChart));
 vec2 opacity=1.-transmission;
 relief+=vec2(foldShadow(marks[0],surfaceWeight.x,lower,cells,texSize),
              foldShadow(marks[1],surfaceWeight.y,lower,cells,texSize));
 relief*=smoothstep(vec2(.008),vec2(.34),opacity);
 facing=vec4(backChart,1.)*opacity.x*smoothstep(.02,.29,opacity.x);
 // A translucent tendril divides the viewing chord but does not expose
 // two new water-facing surfaces. Recover a single incident light and
 // grazing width through a thin divider. Preserve each side's coverage.
 vec2 light=lightSum/max(opacity,vec2(.0001))+relief;
 vec2 width=opacity;
 if(min(opacity.x,opacity.y)>0. && solid<.68){
  float clear=1.-smoothstep(.02,.68,solid);
  float total=opacity.y+transmission.y*opacity.x;
  float sharedLight=mix(light.x,light.y,opacity.y/total);
  light=mix(light,vec2(sharedLight),clear);
  width=mix(width,vec2(total),clear);
 }
 if(opacity.y>.001)nearInk=vec4(cloudPigment(width.y,light.y,frame.y),1.)*opacity.y;
 if(opacity.x<.001)return vec4(0);
 return vec4(cloudPigment(width.x,light.x,frame.y),1.)*opacity.x;
}
`;
