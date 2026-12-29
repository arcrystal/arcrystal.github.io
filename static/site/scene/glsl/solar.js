import { STELLAR_FLOW } from './remnants.js';

// The photosphere, penumbrae and reflection in the metal share one
// radius. The planets see the same ignition and shock as the star.
export const SOLAR_SCALE = /* glsl */ `
vec3 solarEnvelope(float P) {
  return vec3(smoothstep(.458,.497,P),smoothstep(.497,.513,P),1.-smoothstep(.527,.530,P));
}

float solarShock(float P) {
  return smoothstep(.494,.501,P)*(1.-smoothstep(.501,.509,P));
}

float solarCore(float P) {
  return smoothstep(.31,.356,P);
}

vec3 solarLight(float P) {
  vec3 stage=solarEnvelope(P);
  vec3 heat=mix(vec3(1.,.70,.39),vec3(1.89,.57,.136),stage.x);
  heat=mix(heat,vec3(.95,1.12,1.42),stage.y);
  heat+=vec3(.52,.46,.32)*smoothstep(.351,.379,P)*(1.-smoothstep(.379,.403,P));
  heat+=vec3(.83,.94,.72)*solarShock(P);
  return heat*smoothstep(.31,.399,P)*(1.-smoothstep(.515,.5295,P));
}

float solarScale(float P) {
  // Accretion, a brief lift as ignition reaches the surface, then
  // hydrostatic equilibrium. The giant leaves a compact exposed core.
  float squeeze=smoothstep(.342,.37,P)*(1.-smoothstep(.37,.396,P));
  float ignition=smoothstep(.366,.393,P)*(1.-smoothstep(.393,.422,P));
  vec3 stage=solarEnvelope(P);
  float radius=1.65*solarCore(P)-.19*squeeze+.11*ignition+1.36*stage.x;
  float collapse=smoothstep(.513,.528,P);
  return mix(radius,.77,stage.y)*(1.-.93*collapse)*stage.z;
}
`;

// Local coordinates in photospheric radii. Each stream's landfall and
// the arch it lifts share a longitude and a scroll clock.
// Only the small-scale circulation keeps moving when the scroll stops.
export const SOLAR_FACE = SOLAR_SCALE + STELLAR_FLOW + /* glsl */ `
float solBell(float d) { return exp(-d*d); }

// The same cells rotate from condensation to collapse. Coarse convection
// becomes dominant in the giant. Small fibrils ride on the stretched cells.
vec3 solPhotosphere(vec3 n, float t, float pulse, vec3 stage, float px, float P) {
  float giant=stage.x*(1.-stage.y);
  vec3 p=n;
  p.xy=snOrbit(p.xy,.38);
  p.xz=snOrbit(p.xz,.21*t*(1.-.18*p.y*p.y));
  vec3 slow=vec3(t*.18,-t*.12,2.9);
  vec3 drift=vec3(wF(p*3.1+slow),wF(p*3.1-slow+6.),wN(p*3.1+slow+8.))-.5;
  vec3 q=p+drift*(.206+.18*giant);
  float field=wF(q*5.+slow);
  vec3 curl=vec3(wN(q*10.+slow),wN(q*10.-slow),wN(q*10.+3.))-.5;
  q+=.069*curl;
  float flux=wF(q*13.+curl+slow);
  float cells=wF(q*31.+1.4*drift-slow);
  float grain=wN((p+.048*drift)*98.-slow*1.8);
  float detail=1.-smoothstep(.011,.046,px);
  float lace=solBell((flux-.51+.15*(cells-.5)+.07*(grain-.5))/(.044+.9*px));
  float fibrils=solBell((cells-.5+.19*(grain-.5))/.057);
  float pressure=smoothstep(.313,.366,P+.012*(field-.5));
  float energy=.412+(.96+.52*giant)*(field-.5)+.66*(flux-.5)
               +(1.-.47*giant)*(mix(.28,.57,detail)*(cells-.5)+detail*.29*(grain-.5))
               +(.137*lace+.152*fibrils)*detail+.44*pulse;
  energy+=.11*(1.-n.z)-.074*giant;

  // Ignition crosses the rising photosphere. Dense columns delay the
  // front, leaving irregular islands of cooler gas in its wake.
  float delay=.031*length(n.xy)+.006*n.x+.004*n.y+.018*(field-.5)+.005*(cells-.5);
  float age=P-.354-delay;
  float burning=smoothstep(-.006,.007,age);
  // Concentrate the ignition light along the moving edge of the flame.
  float spark=.64*solBell(age/.0064)+.55*solBell(age/.0032);
  float core=1.-smoothstep(.0,.72,length(n.xy));
  float young=1.-burning;
  energy+=young*(.095*core-.128+.31*drift.x)+spark*(.31+.31*field);
  energy*=.59+.41*pressure;
  vec3 dark=mix(vec3(.127,.017,.001),vec3(.066,.0015,.0006),giant);
  vec3 amber=mix(vec3(1.,.27,.019),vec3(.98,.069,.007),giant);
  vec3 flame=mix(vec3(1.45,.90,.28),vec3(1.75,.47,.076),giant);
  vec3 fire=mix(dark,amber,smoothstep(.14,.60,energy));
  fire=mix(fire,flame,smoothstep(.52,.83,energy));
  fire=mix(fire,mix(vec3(2.,1.82,1.53),vec3(2.,1.24,.48),giant),smoothstep(.76,.92,energy));
  float lip=pow(1.-n.z,4.)*(.052+.948*burning);
  fire+=vec3(.92,.39,.075)*((.21+lace+fibrils)*lip+.66*pulse);
  fire+=(.25+.38*energy)*amber*grain*grain*(lace+fibrils);
  // Hot gas still rains onto the protostar. The last columns leave a
  // broad red shadow as they cross the near hemisphere.
  float column=smoothstep(-.1,.23,drift.y+.5*drift.z+.27*(cells-.5));
  fire*=1.-.63*young*column;
  fire+=young*vec3(.89,.41,.09)*(.035+core*.76)*pressure;
  fire+=vec3(2.11,1.91,1.48)*spark*(.24+flux*flux);
  float flameFront=smoothstep(-.006,.0,age)*(1.-smoothstep(.0,.017,age));
  fire+=vec3(1.14,.89,.48)*flameFront*(.47+.69*field);
  // Compression brightens the iron core, which shows through the
  // retreating red envelope first at the centre, last at the limb.
  float breach=P-.4965-.010*(1.-n.z)+.012*(field-.5)+.004*(flux-.5);
  float shock=solBell(breach/.00157);
  float hot=smoothstep(-.0007,.006,breach);
  vec3 exposed=mix(vec3(.013,.041,.143),vec3(1.61,1.94,2.41),smoothstep(.17,.87,energy));
  exposed+=vec3(.36,.59,1.)*(.055+lace*.36+lip);
  vec3 rim=mix(vec3(2.1,1.65,.86),vec3(1.32,1.74,2.23),smoothstep(-.0004,.0021,breach));
  return mix(fire,exposed,hot)+rim*shock*(.18+1.34*flux*flux);
}

// Height and width evolve independently. In the eruption the flux
// tubes stretch outward, then snap shut ahead of the collapsing limb.
float solArch(vec2 x, float t, float lift, float tilt, float px, float churn) {
  float h = .058 + .46*lift;
  float w = .076 + .23*lift;
  x.y -= .96 + .044*lift;
  x.x += tilt*x.y + (.013+.043*lift)*(churn-.5);
  vec2 a = x / vec2(w,h);
  float arc = length(a)-1.;
  if (abs(arc) > .54 || a.y < -.4) return 0.;
  float u = atan(a.x,max(a.y,.001)) - t*.93;
  float knots = wF(vec3(u*2.6,arc*5.,t*.42));
  float tube = arc + .135*(knots-.5);
  float aa = min(.28,px/w);
  float core = solBell(tube / (.018+aa));
  float strands = solBell((tube-.123+.064*knots)/(.014+aa))
                + .54*solBell((tube+.18-.10*churn)/(.016+aa));
  float ripples = wN(vec3(u*1.6,tube*24.,t));
  float light = (.022*solBell(tube/.28)+(.47*core+.25*strands) / (1.+11.*aa));
  light += .44*smoothstep(.61,.96,ripples)*solBell(tube/.35);
  return light * (knots*knots*3.6+.032) * (.11+.87*lift) * (1.-smoothstep(.37,.54,abs(arc)));
}

// Trace the gas backwards through differential rotation in the inner
// disc. Grains in one filament share the same initial longitude, while
// the ends at different radii keep falling across the point of impact.
// The final grains cross the limb before the outer gas clears.
vec4 solInfall(vec2 x, float P) {
  float r=length(x);
  float arrived=smoothstep(.318,.428,P);
  float edge=mix(3.71,.39,arrived*arrived*arrived);
  if (r>edge || r<.09) return vec4(0.);
  float pull=snPull(P);
  vec2 q=snMaterial(x*(1.65/16.),pull);
  float s=length(q);
  vec2 n=q/max(.004,s);
  float along=s+1.57*arrived;
  float eddy=wF(vec3(n*2.2,along*.84))-.5;
  float shear=wF(vec3(q*3.6,along*2.1))-.5;
  vec2 bank=snOrbit(n,.25*eddy+.24*shear);
  float across=bank.y+.32*shear+.15*eddy;
  vec3 w=vec3(across*12.,along*3.7,bank.x*2.);
  float clump=wF(w);
  float warp=across+.17*(clump-.5)+.069*shear;
  float grain=wN(vec3(warp*89.,along*12.3,bank.x*3.));
  float dust=wN(vec3(warp*211.,along*31.5,bank.x*7.));
  float width=.10+.17*clump;
  float mass=solBell(warp/width);
  float braid=solBell((warp+.042*shear)/.034)+.6*solBell((warp-.094-.11*eddy)/.02);
  float side=solBell((bank.x+.23*eddy)/.15);
  float density=(.66*mass+.38*braid+.28*side)*(.31+1.68*clump*clump);
  float hot=(.22+.92*grain*grain+.58*dust*dust)*density;
  float glints=mass*smoothstep(.69,.98,grain)*dust;
  vec3 amber=mix(vec3(.61,.19,.042),vec3(1.,.83,.46),clump);
  float supply=(1.-smoothstep(.45*edge,edge,r))*smoothstep(.09,.45,r);
  float alpha=clamp(.57*density,0.,.87);
  return vec4(amber*(.52*hot+.15*braid*grain)+vec3(1.,.87,.55)*glints,alpha)*supply;
}

// A loose, tilted cloud nearly twice as wide as the final surface.
// Follow its own parcel coordinates as the two axes compress by
// different amounts. The short axis rounds out just before ignition.
vec2 solCloud(vec2 x, float P) {
  float fold=smoothstep(.309,.375,P);
  float spread=1.+1.08*(1.-fold);
  float tilt=-SN_TILT+.79*fold;
  vec2 p=snOrbit(x,tilt)/spread;
  p.y/=.76+.24*fold;
  float r=length(p);
  return snOrbit(p,-tilt+(1.-fold)*(-.33-.62*r));
}

// Optical depth of each clump grows as it loses volume. Gaps expose
// the starlit material behind it until the cloud closes on the core.
// xy are the displacement of the limb and the density of the column.
// zw hold backlit ridges and cooler foreground material.
vec4 solColumn(vec2 p, float P) {
  float fold=smoothstep(.312,.383,P);
  float r=length(p);
  vec2 n=p/max(.23,r);
  float swirl=.51*fold+.34/(.51+r);
  vec2 u=snOrbit(p,swirl);
  vec3 v=vec3(u*1.68,1.14+.23*fold);
  float bulk=wF(v)-.5;
  float curl=wF(v*2.39+bulk*1.73)-.5;
  float smoke=wF(v*5.32+vec3(1.5*curl,bulk,.39))-.5;
  float ash=wN(v*16.23+3.11*smoke)-.5;
  float ridge=bulk+.53*curl+.29*smoke+.091*ash;
  float angle=wF(vec3(n*2.,2.37+.54*fold))-.5;
  float relief=.84*angle+.64*ridge;
  float heat=solBell((ridge+.027)/.049)+.46*solBell((ridge+.108+.064*bulk)/.024);
  float filaments=heat*(.29+curl+.53*smoke+.51*ash);
  float slope=1.2-r+relief;
  float depth=max(0.,.18+slope+.82*ridge);
  float mass=(.92+5.1*fold)*depth*depth;
  float column=1.-exp(-mass);
  float cool=smoothstep(.043,.32,smoke+.54*bulk-.39*curl);
  float lip=solBell((slope-.43+.16*ridge)/.087);
  return vec4(relief,column,max(0.,filaments)+lip*(.21+.64*cool),cool);
}

// Once the outgoing wave has crossed the limb the displaced atmosphere
// has its own radius. The dense envelope stalls, broken streams turn
// around at different times and the hottest knots fall in last.
// Distances here are in units of the giant's maximum radius.
vec3 solMantle(vec2 dir, float r, float P, float px) {
  float lift=smoothstep(.494,.507,P);
  float drain=smoothstep(.507,.525,P);
  float shell=mix(1.+.39*lift,.009,drain);
  float x=r/max(shell,.01);
  if (x>1.94 || x<.08) return vec3(0.);
  float turn=lift-.78*drain;
  float shear=.26*(x-1.)+.16*drain;
  vec2 u=snOrbit(dir,shear);
  float bank=wF(vec3(u*3.,4.3))-.5;
  float jet=wF(vec3(u*9.,1.87*x-.49*turn));
  float clump=wF(vec3(u*24.+1.63*jet,3.25*x-.78*turn));
  float curl=wN(vec3(u*49.+1.78*clump,6.1*x-turn));
  float lace=wN(vec3(u*134.+curl*3.,12.1*x-turn*2.1));
  float strength=clamp(.47+bank+1.14*(jet-.5)+.67*(clump-.5),.015,1.);
  float eddy=wF(vec3(u*16.7,x*12.-2.3*turn));
  float lag=.17*bank+.12*(jet-.5)+.051*(clump-.5)+.02*(curl-.5);
  float edge=x-1.-lag*(.61+.63*lift+1.8*drain)+.111*(eddy-.5);
  float aa=min(.088,px/max(shell,.012));
  float front=solBell(edge/(.013+aa));
  float wrinkle=solBell((edge+.117-.23*bank-.085*(curl-.5))/(.009+aa));
  float broad=solBell((edge+.047)/.121);
  float path=solBell((edge+.19)/.39);
  float shreds=solBell((clump-.62+.11*(curl-.5))/(.057+aa));
  float spikes=solBell((jet-.63+.041*(lace-.5))/(.029+aa));
  float lit=(1.59*front+.57*wrinkle+.22*broad)*(.093+1.14*lace*lace)*(.23+1.67*eddy);
  float wisps=(.042+spikes*.47+.59*shreds)*path*clump*clump*(.27+1.98*lace*lace);
  float charge=(1.26-.96*drain)*strength*strength;
  vec3 rust=vec3(1.,.136,.018);
  vec3 flash=mix(vec3(1.,.49,.084),vec3(1.,.872,.54),strength);
  vec3 color=flash*lit+rust*wisps*(.26+.92*eddy);
  color+=vec3(.73,.13,.026)*broad*(.074+.4*jet*jet);
  float visibility=smoothstep(.494,.503,P)*(1.-smoothstep(.513,.525,P));
  float trim=smoothstep(.08,.21,x)*(1.-smoothstep(1.47,1.94,x));
  return color*charge*visibility*trim;
}

vec4 solarFace(vec2 d, float px, float P, float clockPhase) {
  // x is measured in mature solar radii. During accretion the draw
  // bounds and the size of the reflecting core can grow independently
  // of the infalling material. Keep its positions in physical units.
  float size=solarScale(P)/1.65;
  vec2 x=d*size;
  float bounds=1.-smoothstep(5.5,8.96,length(d));
  if (P<.375) {
    // The unlit atmosphere is already extended when the opaque
    // core first becomes visible. Subtract only its projected growth.
    float norm=1.+size-solarCore(P);
    d=solCloud(x/norm,P);
    px*=size/norm;
  }
  float r=length(d);
  vec2 dir=d/max(r,.0001);
  vec3 stage=solarEnvelope(P);
  float retreat=stage.y;
  float giant=stage.x*(1.-retreat);
  float shock=solarShock(P);
  float collapse=smoothstep(.513,.528,P);
  float burn=smoothstep(.357,.391,P);
  float ignite=4.*burn*(1.-burn);
  // The same angular clock as the planets and disc. Expansion and
  // collapse change the radius without slowing the surface currents.
  float phase=8.90+.34*clockPhase;
  float t=phase+uTime*.16;
  float energy=smoothstep(.31,.336,P)*stage.z;
  float opaque=smoothstep(.35,.39,P);
  float tail=min(bounds,1.-smoothstep(5.5,8.96,r));
  float h=max(0.,r-1.);
  vec3 amber=mix(vec3(1.,.49,.148),vec3(1.,.202,.051),giant);
  vec3 gold=mix(vec3(1.,.80,.43),vec3(1.,.52,.15),giant);
  vec3 point=vec3(1.,.95,.84);
  vec3 blue=vec3(.47,.74,1.);
  // Hold the last diffraction spike in screen space as the core
  // contracts through a pixel. Its own light dies at the lens centre.
  vec2 film=d/px;
  float gleam=1.58*smoothstep(.36,.96,collapse)*exp(-abs(film.y)*.92-abs(film.x)/34.)
              *(1.-smoothstep(46.,81.,abs(film.x)));
  float veil=(.063+.024*giant+.057*ignite+.054*shock+.071*retreat)*exp(-h*.73)*tail;
  vec3 glow=mix(amber,blue,retreat)*veil+point*gleam;
  glow*=.42+.58*opaque;
  float alpha=veil*.48;
  glow+=collapse*vec3(.97,.83,.74)*.54*exp(-length(film)/18.)*(1.-smoothstep(46.,81.,length(film)));
  float streaming=smoothstep(.315,.35,P)*(1.-smoothstep(.396,.428,P));
  vec3 mantle=vec3(0.);
  if (P>.494 && P<.525 && r>.79 && r<8.96) {
    float scale=solarScale(P)/3.01;
    mantle=solMantle(dir,r*scale,P,px*scale)*tail;
  }
  if (tail<=0. || (r>=3.6 && (streaming==0. || dot(x,x)>14.)))
    return vec4(glow+worldShow(mantle),alpha)*energy;

  float arches=0., pulse=0.;
  vec4 rain=vec4(0.);
  if (streaming>0.) rain=solInfall(x,P)*streaming;
  vec4 gas=vec4(0.,1.,0.,0.);
  if (P<.39 && r<2.57) gas=solColumn(d,P);
  float churn=.5, jet=.5, wisps=.5;
  float activity=(1.+giant+.7*ignite)*(1.-.54*retreat)*(1.-collapse);
  activity*=.09+.91*smoothstep(.349,.383,P);
  if (r>.72 && r<3.6) {
    vec2 foot=snOrbit(dir,.13*h+.057*sin(t-dir.y*5.));
    float depth=h*1.17-.42*t+retreat*2.;
    jet=wF(vec3(foot*6.,depth));
    churn=wF(vec3(foot*18.+jet*3.,depth*4.));
    wisps=wN(vec3(foot*93.+churn*4.,depth*6.));
  }
  // Local impacts and the reaction of the field above each hot spot.
  for (int i=0;i<3;i++) {
    float age=P-(i==0 ? .381 : i==1 ? .361 : .401);
    float impact=i==0 ? -2.95 : i==1 ? -.16 : 1.50;
    float a=i==0 ? -2.55 : i==1 ? -.36 : 1.89;
    a+=.13*sin(phase+a*4.);
    a+=giant*(i==0 ? .32 : i==1 ? .64 : -.13);
    if (i==0) a+=.42*(1.-smoothstep(.408,.446,P));
    a=mix(impact,a,smoothstep(.0,.029,age));
    vec2 local=snOrbit(d,.5*PI-a);
    if (r<=1.18 && age>-.009 && age<.062) {
      vec3 foot=vec3(vec2(cos(a),sin(a))*.972,.235);
      float wave=length(vec3(d,sqrt(max(0.,1.-r*r)))-foot)-age*26.;
      pulse+=solBell(wave/.128)*(1.-smoothstep(.008,.062,age));
    }
    if (r>.77 && r<2.7 && local.y>.64 && P<.508) {
      float lift=.25+.17*sin(3.*phase+5.*a)+.42*solBell((age-.020)/.017);
      lift*=smoothstep(-.002,.017,age);
      if (i==1) lift*=.54+.46*smoothstep(.405,.442,P);
      lift=(lift+giant*(i==0 ? 1.12 : i==1 ? .24 : .74))*(1.-smoothstep(.497,.507,P));
      arches+=solArch(local,t+a,lift,i==1 ? .77 : -.32,px,churn);
    }
  }
  // The dusty surface settles as the ignition front breaks through.
  // The giant later loses its outer layers unevenly.
  float wall=smoothstep(.66,.92,r)*(1.-smoothstep(1.12,1.47,r));
  float settled=smoothstep(.353,.395,P);
  float agitation=.018+.19*giant+.15*(1.-settled);
  float falling=4.*retreat*(1.-retreat)+1.64*collapse*(1.-collapse);
  float lag=0.;
  if (falling>0. && wall>0.) lag=falling*wall*.39*(.5-wN(vec3(dir*2.,4.3)));
  float rim=r-1.+wall*(agitation*(.5-jet)+.038*(.5-churn))*(1.-retreat)+lag;
  rim-=gas.x*(1.-opaque)*smoothstep(.06,.78,r);
  float edge=.007+px+.28*(1.-settled)+.021*giant;
  float column=mix(gas.y,1.,opaque);
  float disc=column*(1.-smoothstep(-edge,edge,rim));
  vec3 face=vec3(0.);
  if (disc>0.) {
    float rho=clamp(rim+1.,0.,1.);
    vec3 normal=vec3(dir*rho,sqrt(1.-rho*rho));
    face=solPhotosphere(normal,t,pulse,stage,px,P);
    float arriving=1.-opaque;
    face*=1.-.84*gas.w*arriving;
    face+=vec3(1.,.51,.13)*gas.z*arriving*(.33+.38*gas.y);
  }
  // Hot spicules shoot out of the luminous lip. During the last
  // expansion a ragged copper corona pours through the arches.
  float up=max(0.,rim);
  float root=jet*jet*(.26+churn*2.6)*(.53+.97*wisps);
  float corona=(.06+root)*exp(-up*(5.7-2.92*giant))*activity*(1.-smoothstep(2.7,3.6,r));
  float tongues=(.024+2.1*churn*wisps)*exp(-up*(41.-16.*giant))*activity;
  tongues+=smoothstep(.71,.92,wisps)*solBell((up-.04)/.09)*activity;
  tongues+=giant*jet*solBell((churn-.54)/.051)*exp(-up*4.)*activity;
  float line=settled*settled*(.21+.79*burn)*solBell(rim/(.51*edge+.014))*(1.+root);
  if (up>0. && up<.24 && px<.04) {
    float az=atan(d.y,d.x)*132./TAU;
    float azimuth=fract(az+.12*t)-.5;
    float rise=.027+.12*jet*jet;
    float thread=length(vec2(azimuth/.38,up/rise));
    tongues+=.38*jet*solBell((thread-1.)/(.11+8.*px))*activity*(1.-smoothstep(.02,.04,px));
  }
  float plasma=(arches*1.52+.19*corona+.48*tongues)*(1.-disc)*column;
  vec3 tint=mix(vec3(1.,.235-.168*giant,.032),gold,smoothstep(.12,.97,plasma));
  // Translucent gas emits in proportion to its optical depth.
  float radiance=disc*mix(disc*disc,1.,opaque);
  vec3 col=face*radiance+plasma*mix(tint,blue,retreat)+line*mix(gold,point,retreat);
  col+=mantle*(1.-disc);
  col=mix(col,vec3(1.88,1.83,1.72),collapse*collapse*disc);
  glow+=mix(amber,blue,retreat)*tail*(.14*corona+.13*arches)*(1.-disc);
  glow+=mix(gold,blue,retreat)*tail*.112*exp(-up*3.8)*(1.-disc);
  alpha=max(alpha,max(disc,min(.75,plasma*.47))*tail);
  if (P<.39) {
    // The cooling columns in front break up as ignition penetrates.
    float path=solBell(r*(1.38+.16*gas.x));
    float knotRadius=.125+.19*smoothstep(.325,.362,P);
    float kernel=solBell(length(x)*(1.+.29*gas.x+.19*gas.w)/knotRadius);
    float preheat=1.-smoothstep(.36,.389,P);
    col+=vec3(1.,.51,.14)*path*(.019+.32*gas.z)*preheat;
    col+=vec3(1.83,1.57,1.24)*kernel*preheat*(.82+gas.z);
    col+=vec3(.42,.25,.089)*solBell(length(x)/.74)*preheat*disc*(.21+gas.z);
  }
  vec4 star=vec4(worldShow(col)*tail+glow,alpha);
  // Foreground gas curls over the forming limb. Once the field is
  // established the remaining dust hits the star on its far side.
  rain*=1.-disc*(.29+.71*opaque);
  star=rain+star*(1.-rain.a);
  if (P<.375) star*=mix(bounds,1.,smoothstep(.347,.375,P));
  return star*energy;
}
`;
