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
vec4 shoulderBank(vec3 p,float az,float orbit,float turn,vec3 salt,float lod,vec3 drift,out float pocket){
 float count=4.+mod(float(vDrop),3.),arc=6.2831853/count;
 float offset=.34*sin(salt.x),sector=(az+orbit)/arc-offset;
 vec4 bank=vec4(0,0,0,9);pocket=0.;
 for(int i=0;i<2;i++){
  float angle=(mod(floor(sector)+float(i),count)+offset)*arc;
  float mark=angle+salt.z;
  float cycle=turn*(.80+.12*cos(2.*mark))+cloudHand(salt)*angle+.73*sin(2.*mark);
  float angleHere=angle-orbit+.118*sin(cycle+mark);
  vec2 radial=vec2(cos(angleHere),sin(angleHere));
  vec2 tangent=vec2(-radial.y,radial.x);
  float rr=.70+.245*sin(cycle)+.09*sin(3.*mark);
  float yy=-.03+.32*cos(cycle)+.078*cos(2.*mark);
  vec3 local=vec3(dot(p.xz,radial)-rr,p.y-yy,dot(p.xz,tangent));
  float size=.92+.19*sin(2.*mark)+.094*cos(cycle);
  vec4 lobe=cloudEllipsoid(local,vec3(.32,.35,2.52/count)*size);
  // The swollen face pushes a smaller roll ahead of it. A second, tucked
  // roll trails on the other side. Their centres travel *over* the main
  // shoulder. The recess between them belongs to the same moving bank.
  vec2 roll=vec2(sin(cycle+.82),cos(cycle+.82));
  vec2 lead=.322*roll,trail=mat2(.14,.99,-.99,.14)*roll*.284;
  vec4 a=cloudEllipsoid(local-size*vec3(lead,.12),size*vec3(.205,.23,.39));
  vec4 b=cloudEllipsoid(local-size*vec3(trail,-.20),size*vec3(.18,.20,.32));
  float tuck=1.-smoothstep(.045,.43,abs(lobe.w-a.w));
  lobe=joinBillows(lobe,a,.27);
  tuck=max(tuck,.78*(1.-smoothstep(.035,.38,abs(lobe.w-b.w))));
  lobe=joinBillows(lobe,b,.26);
  // The rising side sheds a slower curl back into the wake. Let the
  // narrow neck stretch behind it, with thinner water between the two
  // faces. Only foreground jets have the resolution for this small fold.
  if(vDrop<4){
   float age=.5+.5*sin(.73*cycle+2.*mark);
   float rollBack=1.76+3.94*age+.48*sin(mark);
   vec2 hook=vec2(.178+.258*sin(rollBack),-.20+.23*cos(rollBack));
   vec3 localHook=local/size-vec3(hook,.24+.128*sin(cycle));
   vec4 shed=cloudEllipsoid(localHook+.077*drift,vec3(.17,.20,.254));
   tuck=max(tuck,.82*(1.-smoothstep(.03,.48,abs(lobe.w-shed.w))));
   lobe=joinBillows(lobe,shed,.21);
  }
  if(lobe.w<.76 && lobe.w>-.94){
   vec4 furrows=lobeFurrows(local,cycle,mark,lod,drift);
   float exposed=smoothstep(-.94,-.45,lobe.w);
   // A small ripple rides on a long unbroken shoulder. Keep the
   // silhouette and the light on its surface in phase as it turns.
   lobe.w-=.235*exposed*(furrows.w-.24);
   lobe.xyz-=.235*exposed*furrows.xyz;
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
vec2 cloudSample(vec3 source,float turn,vec3 salt,float inlet,float opened,float lod,vec3 window,out vec2 ply){
 ply=vec2(0.);
 vec3 q=skirtPosition(source,salt,opened,turn,inlet);
 float radius=length(q.xz);
 if(radius>1.64 || q.y>1.14 || (q.y<-1.4 && radius>1.13))return vec2(0);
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
  float twist=atan(dir.y,dir.x+.00001)+1.34*q.y-.31*turn+salt.y;
  float curtain=.5+.5*cos(3.*twist+.69*sin(1.8*q.y+salt.z)+.69*jet.r);
  // Draw the outer wall into uneven strands. Keep each filament on the
  // same turning sheet as the wider pleat that carries it down.
  float strand=.5+.5*cos(2.*twist-1.7*q.y+.21*turn+1.6*jet.b);
  float surge=plumePressure(vDrop,turn,2.9*q.y+.37*jet.r);
  float swell=1.65*surge-.39+.32*sin(twist+.64*jet.r);
  float root=mix(.226,.081,h)+.061*jet.g+.061*swell;
  float core=exp(-1.45*pow(radius/max(.07,root),2.));
  float width=root+.041+.072*strand+(.246+.107*cos(twist))*(1.-h)*curtain;
  float wall=(radius-width)/(.047+.067*(1.-h)+.026*jet.g);
  float lace=exp(-wall*wall)*(.29+.71*curtain);
  float skirt=radius-width-.19-.084*swell-.21*jet.b;
  float wisps=exp(-82.*skirt*skirt)*curtain*(1.-h)*(.46+.39*strand);
  stemDensity=(core*(.91+.42*jet.b)+(.21+.64*strand)*lace+wisps)*smoothstep(.14,.61,-q.y);
  stemLight=.37+.31*dot(dir,window.xz)+.14*curtain+.14*jet.r+.24*strand*lace+.17*wisps+.21*surge*(.31+.69*lace);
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
 vec4 dome=cloudEllipsoid(pos-vec3(0,.246,0),vec3(.72,.451,.718));
 vec2 rimAxes=vec2(.235,.265);
 vec2 ring=section/rimAxes;float ringLen=max(.0001,length(ring));
 vec2 ringGrad=ring/(rimAxes*ringLen);
 vec4 torus=vec4(radial.x*ringGrad.x,ringGrad.y,radial.y*ringGrad.x,ringLen-1.);
 float overlap;vec4 lobe=shoulderBank(pos,az,orbit,turn,salt,lod,grain,overlap);
 vec4 mantle=joinBillows(dome,torus,.27);
 vec4 head=joinBillows(mantle,lobe,.23);
 if(head.w>.72)return vec2(stemDensity,stemLight);
 float junction=1.-smoothstep(.04,.48,abs(mantle.w-lobe.w));
 // Damp the finest displacement before it reaches the outline. In the
 // outer two voxel layers, folded curtains lose pigment at different
 // depths. Bright water can show through those edges into the dark recess.
 vec4 paper=textureLod(uInkEddies,.82*label+.13*grain.brg+salt.yzx,lod*.48)-.5;
 float ruffle=.55*paper.r+.30*paper.g+.15*paper.b;
 float border=head.w+.235*ruffle+.123*grain.g;
 float surface=1.-smoothstep(-.22,.19,border);
 float skin=smoothstep(-.69,-.075,border);
 float lobeShare=smoothstep(-.11,.22,mantle.w-lobe.w);
 float pocket=mix(.68*junction,overlap,lobeShare);
 float meridian=atan(section.y,section.x+.00001);
 // A vein winds around the rim and doubles back through the meridian.
 // Vary the pitch across its thickness, so the outer edge trails the
 // inner curl. Both ends lose contrast before the axis is singular.
 float phase=meridian+.91*turn+cloudHand(salt)*materialAz+.54*sin(2.*materialAz+salt.z)-7.1*span;
 float rollBand=smoothstep(.25,.62,r)*smoothstep(.06,.25,span);
 vec2 spiral=vec2(cos(2.*phase),sin(2.*phase));
 float crest=smoothstep(.32,.99,spiral.x)*rollBand;
 float backFold=(.5-.5*spiral.x)*rollBand;
 vec2 dye=textureLod(uInkFolds,ply+salt.xz,lod+.56).gb-.5;
 float gauze=smoothstep(-.28,.31,paper.a+.23*grain.b);
 float membrane=.32+1.17*gauze;
 float lamina=exp2(.32*dye.x+.09*dye.y);
 float ink=surface*mix(.48,2.16*membrane,skin)*lamina*(1.+.78*crest-.86*backFold);
 float fringe=border-.215-.185*grain.x-.075*spiral.x;
 float veil=exp(-16.*fringe*fringe)*(.10+.61*gauze)*(.42+.58*gauze);
 veil*=1.-smoothstep(.46,.72,head.w);
 ink+=veil;
 float deep=max(0.,-head.w);
 vec3 across=vec3(-radial.x*crossN.y,crossN.x,-radial.y*crossN.y);
 vec3 normal=normalize(head.xyz+1.26*rollBand*spiral.y*across+skin*(.67*paper.gbr+.31*grain)+vec3(.00001));
 // The normal, thickness beneath this surface and the shielding where
 // shoulders meet give one stable key and a cool reflected fill. No
 // second evaluation of the cloud is needed for the optical shadow.
 float lambert=dot(normal,window);
 float light=.42+.48*lambert+.12*max(0.,normal.z)-.18*pocket*(.48+.52*skin)
            +.24*crest-.135*backFold-.14*min(1.,deep)+skin*(.085*dye.y+.03*dye.x+.09*ruffle);
 // Only the exposed lip picks up the skylight. Where the lip folds
 // back into a neighbouring billow, leave a narrow, darker seam.
 float lip=skin*(1.-abs(normal.z))*smoothstep(-.32,.65,lambert);
 // Light travels out over the nose, catches the outside pleats and
 // breaks into bright hairs on the thinner return current.
 float pulse=plumePressure(vDrop,turn,1.8*r-1.1*q.y+.42*grain.b);
 light+=veil*.39+.24*lip*(1.-pocket)-.12*pocket*skin;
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
vec3 skirtPosition(vec3 q,vec3 salt,float opened,float turn,float inlet){
 // The falling jet snakes in the wake of each billow. Both ends of the
 // undulation are pinned, to the surface and to the advancing collar.
 float height=clamp(-q.y/max(.01,inlet),0.,1.);
 float flutter=(.30*turn+salt.x)+q.y*2.34;
 float trail=4.*height*(1.-height)*opened;
 q.xz-=trail*(vec2(.31,.18)*sin(vec2(flutter,1.41*flutter+salt.z))
           +vec2(.096,.075)*cos(vec2(1.8*flutter,2.11*flutter-salt.y)));
 if(q.y < -1.72)return q;
 float hand=sin(3.15*salt.x)<0.?-1.:1.;
 float tide=.29*turn+salt.y,lean=sin(tide);
 // The crest widens as the new charge reaches the bottom. Its
 // returning flow pulls the margin back up on a slanted axis. Apply
 // the inverse displacement to the entire bank, down to the fine dye.
 float push=plumePressure(vDrop,turn,0.);
 float returning=plumePressure(vDrop,turn,1.42);
 float bank=opened*smoothstep(-1.72,-.5,q.y);
 float swell=bank*(.17*push-.091*returning);
 q.xz/=1.+swell;
 q.y+=bank*(.11*push-.066*returning)+swell*q.y;
 float pitch=bank*hand*(.24*lean+.17*(push-returning));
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
               hand*opened*(2.81+1.23*returning+.86*sin(.44*turn+salt.x)),.87);
 q=billowRoll(q,vec3(-hand*.81,-.19+.15*lean,-.11),vec2(axis.x,-axis.y),
               -hand*opened*(2.39+1.30*push+.92*cos(.36*turn+salt.y)),1.21);
 return q;
}
float cloudHand(vec3 salt){return sin(salt.x+salt.z)<0.?-1.:1.;}
float cloudOrbit(float turn,vec3 salt){return cloudHand(salt)*(.115+.030*sin(salt.y))*turn;}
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
 float turn=plumeRollClock(drop,uMaterialP,uJetDrift);
 float opened=smoothstep(.05,.32+.092*sin(3.*seed),params.x);
 float contactTime=uMaterialP+.087*sin(.56*uJetDrift)*(1.-${CLOUD_GATHER_GLSL,CLOUD_DRAW_IN});
 float bank;vec3 source=contactSource(q,contactTime,bank);
 // The volume is stored in tank axes. Trace the shaft to its actual inlet
 // and put the cap in the tilted jet frame before tracing its material.
 vec4 lip=plumeBendAt(drop,params.w,true);
 float metric=mix(max(${PLUME_MIN_ASPECT},uAspect)/max(1.,uAspect),1.,${CLOUD_GATHER_GLSL,CLOUD_DRAW_IN});
 vec2 axisShift=(plumeBendAt(drop,params.w+source.y*params.y,false).xy-lip.xy)/params.y;
 vec2 aspectScale=vec2(metric,1.);
 vec2 slope=lip.zw*aspectScale*plumeHeadTilt(params.w,params);
 vec3 shaft=source;shaft.xz-=axisShift*aspectScale;
 float inCap=smoothstep(-1.01,-.41,source.y);
 source=mix(shaft,plumeTurnVector(source,-slope),inCap);
 source=turnInkWake(source,drop,contactTime,-1.);
 float lod=log2(168./float(n));
 vec3 window=normalize(mix(vec3(-.74,-.39,.55),plumeTurnVector(vec3(-.74,-.39,.55),-slope),inCap));
 vec2 ply;
 vec2 field=cloudSample(source,turn,salt,inlet,opened,lod,window,ply);
 if(field.x<.001)return;
 float light=field.y-.050*bank;
 // Contact can bank pigment close to the edge of the packed box. Clear
 // its last interpolation cell on the sides and bottom. The surface is
 // an actual inlet and retains its optical depth to the waterline.
 vec2 sides=min(grid.xz,1.-grid.xz);
 float clearance=float(n)*min(min(sides.x,sides.y),1.-grid.y);
 // Diffuse the last traces at the outer curl before a single coarse
 // interpolation cell can carry a whole isolated plume of pigment.
 float rim=length(q.xz*vec2(.49,.61));
 float softness=1.-smoothstep(.63,1.,rim);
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
 light=clamp(light,.025,1.14);
 // A grazing chord catches the window through the outermost ply. The
 // glint is lost in the thick central column and in the distant jets.
 float edge=4.*(1.-opacity)*opacity;
 float grazing=edge*edge*(.24+.76*smoothstep(.20,.8,light));
 // Short paths through the folds leak blue-green light. The thicker
 // edges show a trace of violet in carbon and honey in the ivory.
 vec3 charcoal=vec3(.008,.013,.042)+vec3(.182,.316,.405)*pow(light,2.15);
 vec3 milk=mix(vec3(.119,.197,.32),vec3(1.,.945,.797),smoothstep(.05,.951,light));
 vec3 rgb=mix(charcoal,milk,vHeadWhite);
 rgb+=mix(vec3(.18,.455,.505),vec3(.34,.36,.36),vHeadWhite)*grazing;
 rgb+=mix(vec3(.168,.112,.215),vec3(.09,.117,.19),vHeadWhite)
            *smoothstep(.41,.98,light)*smoothstep(.51,.97,opacity);
 float haze=.56*(1.-smoothstep(.10,.82,z));
 rgb=mix(min(rgb,vec3(1)),vec3(.11,.22,.32),haze);
 return rgb;
}

// The first optical depth carries the visible dye. Integrate its chart
// moments continuously as the ray moves across boundaries or overlaps.
// The variance widens the photographic filter in a deep or crossed fold.
float facingRelief(vec3 moments,float weight,float lod,out vec3 chart){
 chart=moments/max(.00001,weight);
 if(weight<.00001)return 0.;
 float spread=sqrt(max(0.,chart.z-dot(chart.xy,chart.xy)));
 // Resolve the plies between the voxel-sized billow and the finer
 // display grain. Subtract the broad exposure so a rolled chart cannot
 // paint a bright stripe over an entire shaded lobe.
 float mip=max(1.05+lod,log2(1.+45.*spread));
 vec2 fold=textureLod(uInkFolds,chart.xy,mip).gb;
 vec2 broad=textureLod(uInkFolds,chart.xy,mip+2.1).gb;
 float relief=dot(fold-broad,vec2(.57,.86))+.079*(broad.y-.5);
 return clamp(relief,-.18,.22)/(1.+5.*spread);
}
vec4 mushroomCloud(vec2 uv,vec4 frame,float seed,float share,float split,float solid,out vec4 nearInk,out vec4 facing){
 nearInk=vec4(0);facing=vec4(0);
 if(frame.z<.003||share<=.0001||min(vCloudPull.z,vCloudPull.w)>=1.)return vec4(0);
 float radius=frame.z,depth=frame.w,inlet=vCloudSpan.x;
 vec2 pull=vCloudPull.zw;
 bool taking=max(pull.x,pull.y)>0.;
 float breadth=1.-.79*min(pull.x,pull.y);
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
 float first=fract(dot(nearPoint,towardGlass)/pitch)*pitch;
 float pathMetric=length(towardGlass*vec3(1.,vCloudSpan.y,1.));
 vec2 transmission=vec2(1),lightSum=vec2(0),surfaceWeight=vec2(0);
 vec3 marks[2];marks[0]=vec3(0);marks[1]=vec3(0);
 vec2 textureOrigin=fract(vec2(.73,2.23)*(seed+.31));
 // Resolve wisps smaller than the packed field along the viewing chord.
 // The rotating carrier travels with this head. A second, finer current
 // through it keeps the wake evolving even while the downward jet slows.
 float turn=plumeRollClock(vDrop,uMaterialP,uJetDrift);
 vec3 drift=vec3(.13*sin(turn*.32+seed),-.078*turn,.17*cos(.41*turn-seed));
 float fine=detail*(1.-smoothstep(.31,.86,min(pull.x,pull.y)));
 float distance=0.;
 for(int i=0;i<51;i++){
  if(distance>=rayLength)break;
  float span=min(rayLength-distance,i==0?first:pitch);
  float mid=distance+.5*span;distance+=span;
  if(span<=.00001)continue;
  vec3 p=nearPoint-towardGlass*mid;
  int layer=frame.y+mix(end,begin,mid/rayLength)>split?1:0;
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
   float seam=.80-.182*smoothstep(.14,1.36,radial)+.093*dot(along,vec2(cos(seed+1.9*source.y),sin(seed+1.9*source.y)));
   front=travel-seam;
   if(front>=.15)continue;
  }
  bool visibleSkin=transmission[layer]>.48;
  vec4 eddy=vec4(0.);
  if(fine>.01 && abs(source.x)<2.18 && abs(source.z)<1.70){
   vec3 label=source*vec3(.74,.57,.82)+drift+seed;
   eddy=textureLod(uInkEddies,label,.44+.56*lod)-.5;
   vec3 curl=textureLod(uInkEddies,1.98*label+.275*eddy.xyz-drift.yzx,1.+lod).rgb-.5;
   source+=fine*(.136*eddy.xyz+.061*curl);
   eddy.a+=.54*curl.g;
  }
  vec4 field=cloudVoxel(source,lower,cells,texSize);
  if(field.x<=.002)continue;
  // The trilinear footprint of one far voxel can be much larger than
  // the strip of clear water between two neighbouring plumes.
  float density=field.x*smoothstep(0.,mix(.39,.131,detail),field.x),light=field.y/field.x;
  float gauze=fine*(1.-smoothstep(.08,1.45,density));
  density*=1.+1.12*eddy.a*gauze;
  light+=fine*(.103*eddy.y+.066*eddy.z)+.29*eddy.a*gauze;
  if(taking){
   float crest=exp(-65.*front*front)*(.30+.70*smoothstep(-.7,.69,dot(along,vec2(-.79,.61))));
   light+=.155*crest-.046*exp(-92.*(front+.16)*(front+.16));
   density*=(1.-smoothstep(-.02,.15,front))/squeeze;
  }
  float alpha=1.-exp(-span*pathMetric*density*2.13*share);
  float weight=transmission[layer]*alpha;
  if(visibleSkin){
   vec2 mark=field.zw/field.x+textureOrigin;
   float skinWeight=weight*smoothstep(.48,.93,transmission[layer]-.5*weight);
   marks[layer]+=skinWeight*vec3(mark,dot(mark,mark));
   surfaceWeight[layer]+=skinWeight;
  }
  lightSum[layer]+=weight*light;
  transmission[layer]-=weight;
 }
 vec3 backChart,frontChart;
 vec2 relief=vec2(facingRelief(marks[0],surfaceWeight.x,lod,backChart),
                  facingRelief(marks[1],surfaceWeight.y,lod,frontChart));
 vec2 opacity=1.-transmission;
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
