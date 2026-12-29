import { TRACK } from '../track-plan.js';
import { WORLDS, STARDUST } from '../dew-config.js';
const orbit = STARDUST.orbit;

// The last blast is still expanding when the inner folds start to
// move. Work in Lagrangian coordinates. The gas traces the map back,
// the grains ride the forward map, including when scrolling backwards.
export const STELLAR_FLOW = /* glsl */ `
const float SN_TILT=${TRACK.tilt.toFixed(7)};
float snPull(float P) {
  return .84*smoothstep(.142,.416,P)+.16*smoothstep(.209,.474,P);
}
vec2 snOrbit(vec2 p, float a) {
  float c=cos(a), s=sin(a);
  return vec2(p.x*c-p.y*s,p.x*s+p.y*c);
}
vec2 snCompression(float pull) {
  // Incline the dust itself while keeping the centre and scale of
  // the sky fixed. The outer shell is still expanding at this point.
  float tip=smoothstep(0.,.48,pull);
  float aspect=mix(1.,uRegion.z<700. ? .61 : .395,tip);
  float wind=1.-.54*smoothstep(.69,1.,pull);
  return vec2(1.,aspect)*wind/(1.+pull*(.17+1.79*pull));
}
float snShear(float r,float turn) {
  // Fast inner material winds through the slower outer tail. Limit
  // angular velocity in the small, optically thick core.
  return turn*(.39+4.79/(.39+r*(.78+.43*r)));
}
// Two local overturning motions, one in the first long arm, the
// other behind the copper fold. Each map preserves distance to its
// own axis. To recover a parcel, undo them in the opposite order.
vec2 snEddy(vec2 p,vec2 c,float k,float spin) {
  vec2 d=p-c;
  return c+snOrbit(d,spin*exp(-k*dot(d,d)));
}
float snDepth(float pull) {
  return .42*smoothstep(.0,.32,pull)*(1.-smoothstep(.5,1.,pull));
}
vec2 snPlane(vec2 u, float pull) {
  vec2 d=snOrbit(u,-SN_TILT)/snCompression(pull);
  // Perspective division on the inclined sheet. The horizon is
  // beyond the emissive envelope even for a tall crop.
  return d/max(.14,1.+d.y*snDepth(pull));
}
vec2 snMaterial(vec2 u,vec2 motion) {
  vec2 p=snPlane(u,motion.x);
  p=snOrbit(p,snShear(length(p),motion.y));
  p=snEddy(p,vec2(-.65,.31),6.6,-4.83*motion.x);
  return snEddy(p,vec2(.39,-.42),9.,5.92*motion.x);
}
// The inner stellar flow takes over once the two phases have joined.
vec2 snMaterial(vec2 u,float pull) { return snMaterial(u,vec2(pull)); }
vec2 snCarried(vec2 original,vec2 motion) {
  // snMaterial works in the disc's frame, snCarried in sky coordinates.
  vec2 p=snOrbit(original,-SN_TILT);
  p=snEddy(p,vec2(.39,-.42),9.,-5.92*motion.x);
  p=snEddy(p,vec2(-.65,.31),6.6,4.83*motion.x);
  vec2 moving=snOrbit(p,-snShear(length(p),motion.y));
  return snOrbit(moving*snCompression(motion.x),SN_TILT)/max(.14,1.-moving.y*snDepth(motion.x));
}
`;

// The image of the star and the centre of the reservoir have one
// world-space position. Do not stretch the ejecta as the camera dives.
export const SN_GRAVITY = /* glsl */ `
vec3 snGravity(vec2 wh, float P) {
  int sun=worldCount()-1;
  vec2 centre=mix(.5*wh,acData(24).xy,smoothstep(.142,${WORLDS.from.toFixed(6)},P));
  float radius=worldCell(sun,0).x*acData(23).z*acNear(vec2(0.),P);
  return vec3(centre,16.*radius);
}
// The expanding shells already carry angular momentum before their
// radius starts to fall. Integrate orbital speed in elapsed time so
// the turn continues as the last pressure fronts slow and the scroll
// clock changes pace. x compresses the plane, y turns its contents.
const float SN_DRIFT=.026;
vec2 snMotion(float P) {
  float pull=snPull(P);
  if(P<=SN_DRIFT || P>=.318) return vec2(pull);
  float start=acClocks(SN_DRIFT).y;
  float time=(acClocks(P).y-start)/(acClocks(.318).y-start);
  float turn=.34*acIntegratedRamp(time,.03,.32)+.48*acIntegratedRamp(time,.34,.78);
  return vec2(pull,mix(turn,pull,smoothstep(.273,.318,P)));
}
// Back-project once per ray. Unspent giants, flares, knots and the
// illuminated cloud share this sky while the foreground stars drift by.
vec2 snSource(vec2 material,vec3 star) {
  return star.xy+snOrbit(material,SN_TILT)*star.z;
}
`;

// Science → Racing. Material coordinates travel with the fronts, then wind
// into the forming system. The low-resolution gas and the small sharp knots
// share the same parallax and apparent shell radius.
const SN_LINES = /* glsl */ `
// Linear light. Most of the gas is cool slate and pale blue.
// The colours of the track catch the crests of the folds.
const vec3 SN_SLATE = vec3(.040,.065,.107);
const vec3 SN_TURF = vec3(.034,.069,.096);
const vec3 SN_OXYGEN = vec3(.184,.334,.527);
const vec3 SN_EMERALD = vec3(.066,.428,.312);
const vec3 SN_COPPER = vec3(.85,.39,.20);
const vec3 SN_BLUE = vec3(.272,.536,.816);
const vec3 SN_ICE = vec3(.712,.824,.962);
const vec3 SN_GOLD = vec3(1.,.772,.45);
const vec3 SN_WHITE = vec3(1.,.954,.882);
vec2 snTurn(vec2 p,float a) {
  vec2 u=vec2(cos(a),sin(a));
  return vec2(dot(p,u),dot(p,vec2(-u.y,u.x)));
}
float snLayer(float d,float width) {
  float h=d/width;
  return exp(-h*h);
}
`;

export const SN_FRONTS = /* glsl */ `
// Four progenitors in the narrow composition and seven on a large
// field. The last one breaks out towards us in either composition.
bool snLast(int k) { return k==int(acData(25).x)-1; }
float snPower(int k) {
  if (k==0) return 1.;
  if (k==2) return 1.22;
  if (snLast(k)) return 1.03;
  return k==1 ? .71 : k==3 ? .59 : k==4 ? .46 : .48;
}
float snDuration(int k) {
  if (k==0 || k==2) return 1.56;
  if (snLast(k)) return 1.84;
  return k==1 ? 1.15 : 1.06;
}
// Time in the frame of the expanding shell. The nearer front reaches
// the camera on the same beat on both layouts, despite its later ignition.
float snAge(int k, int count, float s) {
  if (k==0) return s/.206;
  if (k==2) return s/(count==4 ? .129 : .183);
  if (k==count-1) return s/(count==4 ? .138 : .121);
  return s/(k==1 ? .173 : k==3 ? .158 : .148);
}
// Negative angles turn counterclockwise on screen. The local rotation
// subsides as the shell joins the larger orbit, with the same sense of
// circulation on both sides of the handoff.
float snPlume(int k,float age) {
  float orientation=k==2 ? .30 : snLast(k) ? .26 : .12;
  return orientation-.14*(age-acIntegratedRamp(age,.74,1.26));
}
// The third explosion is so near that its limb sweeps past the camera.
// The pressure front slows without interrupting the tangential flow.
vec3 snFront(vec2 wh, vec2 origin, int k, float age) {
  float h=min(wh.y,wh.x*1.44);
  if (k==0 || k==2) {
    float u=age-acIntegratedRamp(age,.74,1.26);
    vec2 centre=mix(origin,.5*wh,(k==0 ? .73 : .58)*u);
    float reach=k==0 ? .94*h : .78*length(wh);
    return vec3(centre,reach*u+1.);
  }
  // A remnant in a corner still fills the view as its near wall
  // passes us. Its light pours into the same cavity as the older
  // ejecta. Let the pressure front coast as the inward pull starts.
  float u=age-acIntegratedRamp(age,.54,1.46);
  if (snLast(k)) {
    float reach=mix(.86*h,.69*length(wh),.62);
    vec2 centre=mix(origin,.5*wh,u*(.72+.14*u));
    return vec3(centre,reach*u+1.);
  }
  float size=k==1 ? .45 : k==3 ? .46 : k==4 ? .34 : .368;
  vec2 centre=mix(origin,.5*wh,.23*u);
  return vec3(centre,h*size*u*(1.44-.44*u)+1.);
}
`;

// The outer folds miss the growing planets. Trace the gas backwards
// and the glints forwards through the same shearing sheet. A small
// perspective term brings the near edge closer as the camera tips.
export const ORBIT_DUST = /* glsl */ `
const float SN_LOOSE=${orbit.start}, SN_SPENT=${orbit.end};
vec4 snSheet(float P,float phase) {
  float drain=smoothstep(${orbit.drain},SN_SPENT,P);
  float scale=systemSpread(P)*acNear(vec2(0.),P)*(1.-.73*drain);
  // Carry the last fraction of a turn into the first free orbit.
  float turn=phase-acClocks(SN_LOOSE).y+.46*smoothstep(.399,.517,P)+2.6*drain;
  return vec4(scale,acView(P),.013*(1.-drain),turn);
}
// One compression and recoil travels out from the forming shadow.
// Sample the stars and gas backwards through it and carry the individual
// glints forwards. The angular clock is linear in playback seconds.
vec3 snRipple(vec2 p,float P,float phase) {
  if(P<=.532 || P>=.552) return vec3(0.);
  float start=acClocks(.532).y;
  float age=(phase-start)/(acClocks(.552).y-start);
  vec2 wh=acData(0).xy;
  float span=min(wh.x,wh.y)/acData(23).z;
  float r=length(p);
  float reach=min(1.22*span,.56*length(wh)/acData(23).z);
  float z=(r-mix(1.65,reach,age))/(.054*span);
  if(abs(z)>3.) return vec3(0.);
  vec2 dir=p/max(.01,r);
  float pulse=exp(-z*z)*smoothstep(.0,.13,age)*(1.-smoothstep(.60,1.,age));
  pulse*=smoothstep(1.8,3.1,r);
  // Unequal stretch along the two axes, with a little focusing where
  // the rays bunch together. Empty patches of sky stay dark.
  vec2 shift=-.020*span*z*pulse*(dir+.31*vec2(dir.y,dir.x));
  return vec3(shift,.59*(1.-2.*z*z)*pulse);
}
float snSweep(float r) { return .092+2.98/(r+2.83); }
// Long shear draws the turbulent knots into broken arcs with wide
// gaps. Sample the same density to place both diffuse and sharp light.
vec2 snBank(vec2 q) {
  float bank=fbm3(q*.46+7.8)-.43;
  float fold=fbm3(q*1.29+2.4+bank*1.4)-.43;
  return vec2(bank+.52*fold,fold);
}
vec3 snScattered(float P,float r,float bank) {
  float column=smoothstep(2.5,6.8,r)*(1.-smoothstep(10.,16.8,r-3.*bank));
  float sun=P-.00164*r;
  float heat=smoothstep(.46,.497,sun);
  float cold=smoothstep(.501,.519,sun);
  vec3 tint=mix(vec3(.40,.65,1.),vec3(1.,.68,.37),smoothstep(.08,.89,1.23-.085*r+bank));
  tint=mix(tint,vec3(1.,.42,.18),.67*heat);
  tint=mix(tint,vec3(.32,.57,1.),cold);
  // The last illumination crosses the sheet from the inside out.
  tint+=vec3(.68,.77,.94)*solarShock(sun);
  float lit=smoothstep(SN_LOOSE,${orbit.lit},P)*(1.-.29*cold);
  return tint*column*lit*(1.-smoothstep(.538,SN_SPENT,P));
}
`;

export const REMNANTS = STELLAR_FLOW + SN_GRAVITY + SN_LINES + SN_FRONTS + ORBIT_DUST + /* glsl */ `
vec3 snCirrus(vec2 p,float P,float phase) {
  vec4 sheet=snSheet(P,phase);
  vec2 plane=snOrbit(p,-SN_TILT)/vec2(1.,sheet.y);
  plane/=max(.05,sheet.x+sheet.z*plane.y);
  float r=length(plane);
  if(r<2.5 || r>19.) return vec3(0.);
  vec2 q=snOrbit(plane,sheet.w*snSweep(r));
  vec2 bank=snBank(q);
  float clump=smoothstep(-.145,.26,bank.x);
  float lace=fbm3(q*3.37+bank.y*2.6)-.43;
  float grit=noise(q*10.8+lace*2.25);
  float edge=bank.x+.39*lace+.12*(grit-.5);
  float lip=snLayer(edge-.139,.028)+.42*snLayer(edge-.22+.13*bank.y,.012);
  float veil=clump*clump*(.35+1.32*grit*grit+.9*lace);
  float shade=smoothstep(-.24,.18,bank.y+.31*lace);
  return snScattered(P,r,bank.x)*(.026*veil+.035*lip*clump*grit)*(.28+.89*shade);
}

// The shell is translucent. The inner wall carries hot oxygen, then
// copper filaments cool at the forward shock. Cold dust in front can
// eclipse either wall. The same deformed coordinates carry the grain,
// so a change in the shell's size does not boil the fine structure.
vec4 snWall(vec2 p, float age, float sd, float face, float px, float warmth) {
  float r=length(p);
  if (r>=1.57) return vec4(0.);
  vec2 n=p/max(.33,r);
  // A folded front expanding into uneven space. Leave an open gap
  // between the massive lobes and the clouds they tear away from.
  vec2 v=2.51*p+.38*n+vec2(sd,sd*.67)+vec2(.057,-.081)*age;
  vec2 wind=vec2(fbm3(v),fbm3(v+vec2(7.,3.)-.12*age))-.4375;
  float lobe=(n.x*n.x-n.y*n.y)*n.y+.56*n.x*n.y;
  vec2 q=OCT*v+wind*1.36+face*.28;
  float tide=fbm3(q+.22*wind.x)-.4375;
  float fold=r-.73+.13*lobe+.51*wind.x+.25*wind.y+.24*tide;
  float gate=smoothstep(.146,.72,wind.y+.49+.66*tide);
  float mass=smoothstep(-.24,.28,.98*wind.x+tide+.36*wind.y);
  float envelope=snLayer(fold+.092,.282)*smoothstep(.074,.37,r)*(1.-smoothstep(1.20,1.57,r));
  if (envelope<.0006) return vec4(0.);
  // Stretch the eddies along the wall, closing up across the folds.
  vec2 f=q*2.64+2.42*tide+fold*6.2*n;
  float cloud=fbm3(f)-.4375;
  vec2 g=OCT*f+vec2(1.99,-1.2)*cloud+1.9*wind;
  float fibre=fbm3(g)-.4375;
  float grain=fbm3(g*3.11+fibre*2.04)-.4375;
  float lace=noise(g*9.+grain*1.33)-.5;
  float billow=cloud+.48*fibre+.32*grain+.121*lace;
  float knot=smoothstep(.099,.39,billow+.39*tide);
  float crack=snLayer(fibre+.47*cloud+.156*grain,.052);
  float foam=snLayer(grain-.63*fibre+.19*lace,.038);
  // Oxygen glows from the back of a torn cavity. The filaments
  // brighten where the folded gas is seen edge on.
  float vein=fold+.102+.60*tide+.24*wind.y+.18*billow;
  float smoke=snLayer(vein,.122);
  float silk=snLayer(vein,.008+px)+.57*snLayer(vein+.076*cloud+.023,.003+px);
  float web=snLayer(vein-.061+.213*fibre+.068*grain,.011+px);
  float ion=smoothstep(.076,.345,wind.y-.45*tide+.59*cloud);
  vec3 oxygen=mix(SN_OXYGEN,SN_EMERALD,.75*ion);
  vec3 light=SN_SLATE*(.034+mass*.32+smoke*(.39+.87*billow));
  light+=oxygen*(smoke*(.016+.11*crack+.086*foam+.34*knot)+.17*silk+.11*web)*(.35+.85*gate);
  light+=SN_EMERALD*(.44*web+.21*silk)*knot;
  light+=SN_ICE*(.28*silk*crack+.52*web*knot);
  // In the dense front the cooler, slower knots trail off behind
  // the hot line. Rayleigh-Taylor fingers form a ragged double lip.
  float arc=fold+.12*cloud+.058*fibre+.029*grain+.011*lace;
  float curl=arc+.33*wind.x+.059-.31*tide+.12*fibre;
  float amber=snLayer(arc,.062)+.54*snLayer(curl,.039);
  float lip=snLayer(arc,.003+px)+.58*snLayer(arc-.016-.032*billow,.001+px);
  float line=snLayer(curl,.005+px)+.53*snLayer(curl+.18*cloud+.038*grain,.002+px);
  float split=snLayer(arc+.059+.16*tide+.12*wind.y+.067*grain,.005+px);
  float wire=.87*lip+.72*line+.36*split;
  float front=clamp((.86+1.56*billow+.4*mass)*amber+.91*wire,0.,1.);
  // Temperature varies along each shock. The high column density
  // seen along its edge gives the knots a brief honey-coloured rim.
  float field=.14+1.4*gate;
  float hot=smoothstep(.15,.77,warmth+.74*wind.x+.64*tide-.37*wind.y);
  vec3 tint=mix(SN_OXYGEN,SN_COPPER,hot);
  vec3 rim=mix(SN_ICE,SN_GOLD,hot);
  vec3 shock=SN_SLATE*amber*(.33+.56*mass+cloud);
  shock+=tint*(amber*(.018+.11*crack+.08*foam+.7*knot)+wire*.47);
  shock+=rim*(.23*lip+.33*line+.52*wire*crack+.97*wire*knot);
  shock+=SN_WHITE*(.89*lip*line+1.34*foam*knot*amber+.25*wire*foam);
  // The shock outruns the slower knots. Its reflection crosses the
  // inner threads on the way back, at a different time on each lobe.
  float localAge=age-.105*dot(n,vec2(cos(sd),sin(sd)))-.074*wind.y;
  float build=smoothstep(.025,.19,localAge)*(1.-smoothstep(.55,.96,localAge));
  float lead=snLayer(arc-.022-.108*smoothstep(.05,.67,localAge)-.041*tide,.006+px);
  float echo=snLayer(arc-.061+.235*smoothstep(.19,.9,localAge),.043+px);
  shock+=build*(rim*lead*(.16+.26*gate+.32*foam)+oxygen*echo*(.46*web+.31*crack+.38*knot));
  light=light*(1.-front)+shock*field;
  // Isolated radiative filaments cross the cavities in front of the
  // broad sheet. The pressure varies along the strand, so it sometimes
  // dims completely or splits into several luminous hairlines.
  vec2 blown=v*2.58+wind*.91+vec2(.25*tide,-.26*cloud);
  float flow=fbm3(blown)-.4375;
  float rip=fbm3(blown*4.1+flow*1.58)-.4375;
  float fray=fbm3(blown*12.8+1.95*rip+vec2(flow*.71,grain*.56))-.4375;
  float strand=fold+.16+.73*wind.y-.41*wind.x+.55*flow+.215*rip+.088*fray+.05*grain+.019*lace;
  float rib=snLayer(strand,.009+1.8*px)+.43*snLayer(strand-.20*fray+.033,.005+px);
  float hair=snLayer(strand,.072)*(.22+2.*snLayer(fray+.35*grain+.73*rip,.039));
  float flare=smoothstep(-.12,.32,rip+.85*fray+.4*grain);
  float net=(.19+1.52*gate)*(.37+flare+.26*fibre);
  light+=(tint*(.49*rib+.20*hair)+rim*(.68*flare*rib+.29*foam*hair))*net;
  // Foreground dust breaks into backlit pillars. The unlit side
  // stays dark. Clusters of hot knots follow the ragged leading edge.
  vec2 cold=snTurn(p,.85*face)*vec2(3.76,8.4)+1.63*wind+sd+vec2(.65*flow,.66*tide);
  float lane=fbm3(cold)-.4375+.44*(fbm3(cold*3.7+1.8*flow)-.4375)+.21*fray+.139*grain+.054*lace;
  float shadow=smoothstep(.075,.21,lane)*(.81+.25*gate);
  float fringe=snLayer(lane-.115,.037);
  light*=max(.012,1.-shadow);
  light+=SN_COPPER*fringe*(.011+.29*knot+.143*flare*gate);
  float depth=clamp(.25*smoke+.47*front+.95*shadow,0.,.98);
  return vec4(light*(.13+.97*gate)*envelope,depth*envelope);
}
// The newest blast catches a sheet of material already unbound by
// the others. Gas piles up into narrow fingers at its leading edge.
// Follow the bends in the larger plume around the dark core.
vec3 snCurtain(vec2 p,float age,float seed,float px) {
  float r=length(p);
  vec2 n=p/max(.15,r);
  vec2 v=2.92*p+1.86*n+seed;
  float eddy=fbm3(v+.12*age)-.4375;
  vec2 fold=OCT*v+vec2(1.8,-.61)*eddy;
  float front=fbm3(fold)-.4375;
  float wave=r-.54+.25*n.x*n.y+.39*eddy+.22*front;
  vec2 frill=fold*2.6+n*(11.2*wave)+vec2(.81,-1.65)*front;
  float cloud=fbm3(frill)-.4375;
  float thread=fbm3(frill*3.37+2.46*cloud)-.4375;
  float ash=noise(frill*12.4+3.*thread)-.5;
  float ridge=wave+.123*cloud+.068*thread+.028*ash;
  float fingers=snLayer(ridge,.007+px)+.61*snLayer(ridge+.049+.18*cloud,.004+px);
  float lace=snLayer(eddy+.62*front+.22*thread,.021)*snLayer(wave,.157);
  float heat=smoothstep(-.16,.27,front+cloud+.62*thread+.25*ash);
  float glow=snLayer(wave,.084)*(.057+.78*heat*heat);
  vec3 light=SN_GOLD*(.39*fingers+.61*lace+.77*glow)
            +SN_WHITE*fingers*(.13+1.13*heat)*heat;
  float billow=smoothstep(-.22,.13,eddy-.48*front+.46*cloud);
  return light*(.12+1.38*billow)*smoothstep(.11,.34,r);
}
// The last remnant shows both the hollow swept out by the wind
// and a sheet of shocked oxygen curling back inside its lip.
vec4 snEjecta(vec2 u, float age, int k, float sd, float axis, float px) {
  bool last=snLast(k);
  float r=length(u), seed=sd*53.;
  float edge=1.-smoothstep(1.09,1.35,r);
  // Undo the same rotation carriedGrain applies to the ejecta.
  float tilt=last ? SN_TILT+.24*sin(axis)-.19 : axis;
  vec2 p=snTurn(u,tilt+snPlume(k,age));
  vec2 back=vec2(0.);
  if (last) {
    // See along the orbital plane through a torn, oblique shell.
    // Its far side turns more slowly and remains visible in the gap.
    back=snTurn(p,.46-.04*age)*vec2(1.29,2.04)+vec2(.07,.16);
    back.y+=.23*back.x*back.x;
    p*=vec2(.884,1.07);
    p.y+=.29*p.x*p.x-.13*p.x;
    p.x-=.17*p.y*p.y;
  } else if (k==0 || k==2) {
    // The first wall is an oblique plume. The third blast is so
    // close that we see into the far side of the cavity.
    if (k==0) {
      p*=vec2(1.18,.89);
      p.y+=.36*p.x*p.x-.11*p.x;
    } else {
      p*=vec2(.945,1.04);
      p.x-=.17*p.y*p.y;
    }
    back=snTurn(p,1.13-.078*age)*vec2(1.76,1.23)+vec2(.221,-.161);
  } else if (k==1) {
    // The second front escapes along two poles. A dense belt
    // shadows the waist. One plume has already broken through.
    float side=smoothstep(-.4,.45,p.x);
    p.y+=.16*p.x*p.x;
    p.y/=mix(.47,.83,side)*(.34+.76*abs(p.x));
    p.x*=.82;
    edge*=mix(.38,1.,side)+.39*snLayer(p.x+.62,.24);
  } else if (k==3) {
    // A filament draped around the advancing tip of a faster jet.
    p.y+=.19*sin(4.36*p.x+axis-.39*age)*p.x;
    p*=vec2(.73,1.77);
    p.y+=.26;
  } else {
    // Open arcs where the smaller fronts intersect the same clouds.
    if (k==5) p=snTurn(p,.37);
    p*=k==4 ? vec2(.88,1.23) : vec2(1.15,.97);
    p.y-=.41*p.x*p.x;
    edge*=smoothstep(-.83,.08,p.x+.33*p.y);
  }
  // A small front can be fully occluded on the far side of the fold.
  if (edge<=0.) return vec4(0.);
  float warmth=last ? .71 : k==2 ? .50 : .35;
  vec4 a=snWall(p,age,seed,1.,px,warmth);
  if (!last && k!=0 && k!=2) {
    return a*edge;
  }
  vec4 b=snWall(back,age,seed+2.,-1.,px,warmth-.19);
  if (last) {
    float cavity=snLayer(r,.88);
    float warm=smoothstep(.024,.24,age);
    a.rgb*=mix(1.,1.68,warm);
    b.rgb*=vec3(.78,.91,1.08);
    b.rgb+=snCurtain(p,age,seed,px)*warm;
    b.a+=.76*cavity*(1.-b.a);
  } else {
    b.rgb*=vec3(.47,.54,.62);
    b.a*=.68;
  }
  return (a+b*(1.-a.a))*edge;
}

// The diffuse outer folds are entrained first. The densest knots
// persist in the central reservoir until they fall into the star.
float snClear(vec2 q,float P) {
  float drain=smoothstep(.264,.428,P);
  if(drain<=0.) return 0.;
  float r=length(q);
  float bank=.74*(fbm3(q*3.4+7.8)-.43)+.38*(fbm3(q*8.7+2.4)-.43);
  return smoothstep(-.56,.47,r*.72-bank+3.68*drain-2.83);
}

// Stars and flecks finer than the gas atlas. The long sheared creases
// are ridges on moving sheets, never stationary horizontal stripes.
vec4 snDust(vec2 q,float pull,float P,float scale) {
  float r=length(q);
  if(r>3.1) return vec4(0.);
  float left=1.-snClear(q,P);
  if(left<=0.) return vec4(0.);
  vec2 grid=q*scale/vec2(13.,21.);
  vec2 h=hash2(floor(grid));
  float grain=hash(floor(grid)+23.);
  vec2 d=(fract(grid)-.19-.62*h)*14.;
  float point=snLayer(length(d),.41+.83*grain*grain)+.054*snLayer(length(d),2.45);
  vec2 spun=snOrbit(q,-.63);
  vec2 warp=q*3.96+vec2(1.7,r*3.2);
  float bank=fbm3(warp)-.43;
  float fold=fbm3(3.45*warp+2.*bank)-.43;
  float grit=noise(q*scale*.24+3.*fold);
  float y=spun.y+.19*spun.x*spun.x+.51*bank+.19*fold;
  float edge=y+.037*(grit-.5);
  float sheet=snLayer(edge,.14+.27*r)*(.56+.76*fold+bank);
  float line=snLayer(edge+.29*fold,.015)+.67*snLayer(edge-.082+.15*bank,.006);
  float scatter=smoothstep(-.08,.27,bank+.36*fold);
  float fog=smoothstep(.06,.41,fold-.71*bank)*snLayer(y-.11,.23);
  float dots=point*(.04+.34*scatter)*grain*grain+.019*scatter*grit*grit*grit;
  dots*=1.-smoothstep(.05,.29,pull);
  // The same bunched grains glint along the illuminated edge of
  // a fold. Vary the line thickness with the projected footprint.
  float wave=4.*(1.-left)*left;
  float v=fbm3(7.1*warp+2.2*fold)-.43;
  float t=bank+.45*fold+.14*v+.08*(grit-.5);
  float thread=snLayer(t-.127,.026)+.59*snLayer(t-.073-.17*v,.012);
  float lip=thread*(.073+.68*wave)*(.14+scatter)*(.34+grit);
  float hole=smoothstep(.16,.4,t)*(.74+.32*fold);
  vec3 dust=mix(SN_GOLD,SN_WHITE,h.x)*dots;
  dust+=mix(SN_COPPER,SN_GOLD,grit)*(.12*sheet+.46*line)*scatter;
  dust+=mix(SN_COPPER,SN_GOLD,.27+.64*grit)*lip;
  fog+=hole*smoothstep(.14,.56,pull);
  float warm=exp(-.84*r);
  float mass=left*(1.-smoothstep(2.,3.1,r));
  return vec4(dust*warm,clamp(.73*fog,0.,.84))*mass;
}

// Shock heating and self-shadowing in the *existing* shell material.
// Flattening changes column density. Turbulence, cavities and copper
// knots orbit in the source frame until the star clears a path through.
vec4 snInfall(vec2 u,vec2 q,float P,float pull,vec4 shell) {
  float r=length(q);
  float left=1.-snClear(q,P);
  if (left<=0.) return vec4(0.);
  vec2 flow=vec2(fbm3(q*2.82+2.8),fbm3(q*3.9-4.6))-.43;
  vec2 f=OCT*(q*5.43)+flow*2.48;
  float cell=fbm3(f)-.43;
  float grain=fbm3(f*3.6+cell*1.83)-.43;
  float fine=fbm3(f*9.7+2.7*grain)-.43;
  float thick=flow.y+.56*cell+.36*grain+.18*fine;
  float front=thick+.5*flow.x+.12*q.x;
  float lace=snLayer(front-.07,.038)+.73*snLayer(front+.21+.23*grain,.017);
  float soot=smoothstep(.006,.32,cell-.62*flow.y+.54*grain+.17*fine);
  float fold=smoothstep(-.14,.41,thick+.22*flow.x);
  float squeeze=smoothstep(.014,.71,pull);
  float density=(.19+1.97*fold)*exp(-.78*r);
  float heat=clamp(pull*(1.31+.35*fold)/(r+.64),0.,1.);
  float bank=.62*shell.a+.38*fold;
  // Gaps between the fronts hold a thin layer of entrained gas.
  // Pressurised folds go through bronze to gold as they fall in.
  vec3 copper=mix(SN_COPPER,SN_GOLD,smoothstep(.06,.86,heat));
  vec3 veil=mix(SN_TURF*.64,copper*.27,heat);
  vec3 smoke=veil*(.042+fold*.41+.20*lace)*(.52+.92*bank);
  smoke+=copper*(.31*lace+.13*snLayer(thick,.095))*smoothstep(-.1,.32,cell+.62*grain);
  float brt=dot(shell.rgb,vec3(.46,.47,.07));
  vec3 gas=mix(shell.rgb,brt*copper*1.74,.78*heat*heat);
  float tau=squeeze*(.26+.74*bank)*soot;
  float light=smoothstep(.233,.363,P);
  gas=gas*(1.-.88*tau)+smoke*squeeze*density;
  gas*=1.-.66*light;
  // Shear lights up the exposed spines on the receding folds.
  float edge=4.*left*(1.-left);
  gas+=copper*edge*(.009+.25*brt+.042*fold)*(.54+2.3*grain);
  gas*=1.-smoothstep(3.43,4.01,r)*squeeze;
  float k=length(u);
  float seed=smoothstep(.205,.321,P);
  vec3 core=SN_WHITE*snLayer(k,.005+.018*seed)*(1.2+1.8*seed)
    +SN_GOLD*exp(-k*25.)*(.3+1.5*seed)+vec3(.66,.14,.012)*exp(-k*8.)*seed;
  gas+=core*seed*(1.-.77*tau)*(1.-smoothstep(.33,.401,P));
  return vec4(max(gas,0.),max(shell.a,tau))*left;
}
`;
