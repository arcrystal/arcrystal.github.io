import { ACCRETION_GEOMETRY } from '../track-plan.js';
import { OPTICS_GLSL } from '../accretion-optics.js';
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
uniform float uOrbitSeconds;
vec4 acData(int i){return texelFetch(uReach,ivec2(i%1024,i/1024),0);}
`+OPTICS_GLSL+/* glsl */`
float acLensStrength(float P){return smoothstep(.55,.62,P)*(1.0-trEase((P-.94)/.08));}
float acPupil(float P){return 2.5980762*smoothstep(.535,.585,P)*(1.0-trEase((P-.94)/.06));}
float acPostTime(float P,float duration){
 float x=max(0.0,P-.86),d=.10,u=min(x/d,1.0);
 // Integral of a smooth velocity change: no phase or tangent reset at the burp.
 float integral=d*(u-u*u*u+.5*u*u*u*u);
 return duration/.30*integral+900.0*(x-integral);
}
float acHeat=0.0,acShift=1.0;
vec2 acHeading=vec2(1.,0.);
vec2 acOrbit(vec4 m,vec4 end,float duration,float P){
 if(P>=.86){
  float t=acPostTime(P,duration),cool=exp(-t/12.0);
  acHeat=m.z*cool;
  return end.xy+end.zw*vec2(t*cool,t);
 }
 float age=clamp((P-.56)/.30,0.0,1.0),t=age*duration;
 int bin=min(63,int(age*64.0));vec4 b=acData(int(m.x)+bin);int lo=0,hi=int(b.y)-1;
 for(int j=0;j<8;j++){if(lo>=hi)break;int mid=(lo+hi)/2;if(t>acData(int(b.x)+mid*3).y)lo=mid+1;else hi=mid;}
 int at=int(b.x)+lo*3;vec4 a=acData(at),c=acData(at+1),d=acData(at+2);
 float dt=max(a.y-a.x,.00001),u=clamp((t-a.x)/dt,0.0,1.0),v=1.0-u;
 vec2 p=(1.0+2.0*u)*v*v*a.zw+u*v*v*dt*c.xy+u*u*(3.0-2.0*u)*c.zw-u*u*v*dt*d.xy;
 acHeat=mix(d.z,d.w,u);return p;
}
vec2 acPosition(int k,float P,bool secondary){
 vec4 h=acData(23),m=acData(int(h.x)+k*2);vec3 frame=acFrame(acData(0).xy,acData(19),P);
 if(m.z<0.0){
  float u=clamp((P-.502)/.08,0.0,.999999),at=u*(m.y-1.0);int i=int(at);
  vec2 p=mix(acData(int(m.x)+i).yz,acData(int(m.x)+i+1).yz,fract(at));
  p*=1.0-trEase((P-.55)/.032);return acWorld(p/24.0,frame,P);
 }
 vec4 end=acData(int(h.x)+k*2+1);
 float stop=acStop(m.y,fract(float(k)*.618034));
 vec2 orbit=acOrbit(m,end,h.y,acBrake(P,stop));float r=orbit.x,phi=orbit.y;
 // A display clock carries the collected material around even while scroll rests.
 // It changes phase only: capture, mass, heating and the two events still use the bake.
 float drift=trEase((min(P,.86)-max(.72,m.w+.04))/.14);
 float spin=clamp(abs(end.w)*12.0,.32,.72);
 float idle=uOrbitSeconds*spin*drift;
 phi-=idle;
 float beta=min(.65,sqrt(max(r,1.85))/(max(r-1.0,.85)*1.41421356));
 acShift=sqrt(max(0.0,1.0-1.0/max(r,1.01)))*sqrt(1.0-beta*beta)/(1.0+beta*.93969262*cos(phi));
 vec2 local=(r/24.0)*vec2(cos(phi),sin(phi));
 if(P>.86){
  float phase=(-phi-1.57079632679)/6.28318530718,q=(m.y+.5)/8.0;
  // Evaluate the resting orbit once analytically. Pin each survivor to
  // the very speck rendered by trRubber, even after the card moves.
  float t=acPostTime(acBrake(stop,stop),h.y);
  float target=fract((idle-end.y-end.w*t-1.57079632679)/6.28318530718);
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
 vec2 projected=local*vec2(1.0,acSquash(P));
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
vec3 acEmission(vec2 dir,float r,float clock,float footprint,float secondary){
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
 return 1.0-exp(-light*(tint+hot*.17*light)*mix(1.0,.45,secondary));
}

// The disc and all nine lane boundaries use the *same* primary image, even
// during lens release. A single pressure wave travels out from the hot lip.
vec3 acForge(vec3 col,vec2 dir,float r,float aa,float P,float clock,float scale){
 if(r<2.45||r>14.5)return col;
 float radial=(r-3.6)/1.05,j=clamp(floor(radial+.5),0.0,8.0);
 float d=abs(radial-j)*1.05;
 float gate=smoothstep(.856,.866,P)*(1.0-smoothstep(.924,.94,P));
 float front=3.35+10.25*clamp((P-.86)/.07,0.0,1.0);
 vec2 arc=rot(clock*1.6-.7*r)*dir;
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
 return trPaintLap(col,phase,radial,1.05/24.,aa/24.,P,written,0.,dir*r/24.);
}
vec3 acSurface(vec3 col,vec2 screen,float P){
 if(P<=.50)return col;
 vec2 size=acData(0).xy;
 vec3 frame=acFrame(size,acData(19),P);
 if(P>=1.14)return trSurface(col,screen,frame,1.0,1.0,0.0);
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
 float lens=acLensStrength(P),fire=smoothstep(.57,.76,P)*(1.0-smoothstep(.934,1.008,P));
 vec2 axis=image/max(b,.0001);
 float psi=atan(.34202014,.93969262*axis.y);
 vec2 flatP=image*vec2(1.0,2.9238044);
 float flatR=length(flatP);
 vec2 dir=flatP/max(flatR,.0001);
 float clock=19.0*P+.51*uOrbitSeconds*trEase((P-.72)/.14);
 float r=acSourceR(b,psi,flatR,lens);
 float aa=clamp(.66*fwidth(r),pixel*.52,pixel*2.6);

 // A blue-white gravitational knot closes into a circular shadow. The near
 // crossing belongs in front of that shadow, the sky and far images behind it.
 float edge=b-pupil;
 float silhouette=1.0-smoothstep(-pixel,pixel,edge);
 float shadow=silhouette*formed;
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
 col+=vec3(.55,.86,1.0)*acBell(b)*sin(3.14159265*clamp((P-.50)/.08,0.0,1.0))*.55;
 if(fire>0.0){
  // The first winding of the opposite side is visible only close to the rim.
  if(b>2.58&&b<4.6){
   float u=acRay(b,psi+3.14159265359);
   if(u>.072)col+=fire*lens*acEmission(-dir,1.0/u,clock,pixel*6.0,1.0);
  }
  vec3 plasma=acEmission(dir,r,clock,aa,0.0);
  float nearSide=smoothstep(.0,.78,dir.y);
  float inFront=smoothstep(3.2,3.85,r)*(1.0-smoothstep(11.6,13.0,r))*nearSide;
  col*=1.0-fire*inFront*.89;
  col+=fire*plasma;
  col+=vec3(1.0,.46,.159)*.107*fire*acBell((r-5.2)/4.8)*(1.0-shadow*(1.0-inFront))*(.81-.38*axis.x);
 }
 if(P>.856){
  if(P>.935 && r<3.6+aa){
   // Inside the shadow there is no inverse ray. Continue the image of
   // the inner curb to its centre so turf can cross the shadow intact.
   float rimB=mix(3.6*b/max(flatR,.0001),acImageB(3.6,psi).x,lens);
   vec2 g=dir*(b/max(rimB,.001));
   // The top straight is moving left, the lower one right. Two staggered
   // sweeps curl around the ends and shear past each other in the middle.
   float t=(P-.935)/.083;
   float blade=noise(g*vec2(8.,47.))-.5;
   float cut=.13*(noise(g*vec2(3.,8.))-.5)+.077*blade;
   float farBank=1.04+g.y-.72*g.x+.44*g.x*g.x-2.35*t+cut;
   float nearBank=1.43-g.y+.39*g.x-.18*g.x*g.x-2.22*t-cut;
   nearBank+=.13*sin(4.*g.x-3.8*t+.9);
   float front=min(farBank,nearBank);
   float cover=(1.-smoothstep(3.6-aa,3.6+aa,r))*smoothstep(0.,.1,t);
   float lit=1.-smoothstep(.73,.99,t);
   float wake=acBell((front+.13)/.24);
   vec3 turf=trGrass(g*.15,(r-3.6)/1.05);
   turf*=1.-.54*exp(-2.8*dot(g,g))*(1.-smoothstep(.44,.79,t));
   col=mix(col,turf,cover*(1.-smoothstep(-.11,.09,front)));
   vec3 dew=mix(vec3(.64,.94,.51),vec3(.30,.93,.89),uNight);
   col+=cover*lit*(dew*(.29*wake+.46*acBell(front/.046))*(.83+.68*blade)
        +vec3(.95,.54,.18)*acBell((front-.064)/.075)*(.31+.44*blade));
  }
  col=acForge(col,dir,r,aa,P,clock,frame.z);
 }
 return col;
}
`;
