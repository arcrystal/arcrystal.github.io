import { BED_GAP, LANDING } from '../ink-seabed.js';
import { BOARD } from '../staunton.js';
import { SINK } from '../ink-tank.js';

// The sand is lit and sampled in the same world as the Staunton set.
// Distances are in squares. Positive board height moves it up towards
// the camera, positive floor depth puts the sand further below it.
export const INK_SEABED = /* glsl */ `
const float UM_DROP=${LANDING.start}, UM_HIT=${LANDING.contact}, UM_STILL=${LANDING.steady};
const float UM_RIM=${(BOARD.half+BOARD.frame).toFixed(4)};

// Mirror landingAt. The final downward velocity goes into the camera.
vec2 umLanding(float P){
  float t=clamp((P-UM_DROP)/(UM_HIT-UM_DROP),0.,1.);
  float gap=${BED_GAP}*(1.-tankDescent(P+(${SINK.rest}-UM_HIT)*smoothstep(0.,1.,t)));
  float lift=6.75*${LANDING.lift}*t*t*(1.-t);
  float u=clamp((P-UM_HIT)/(UM_STILL-UM_HIT),0.,1.);
  float tail=(1.-u)*(1.-u);
  float kick=6.75*${LANDING.lift}*(UM_STILL-UM_HIT)/(UM_HIT-UM_DROP)*u*tail*tail*(1.-2.5*u);
  return vec2(lift-kick,gap+kick);
}

// Reproject the whole assembled set as a rigid object. Intersect the
// raised top, then look up that same point in the live board's image.
vec2 umLandingPx(vec3 ray,float height){
  vec3 point=ray*((uB3Eye.y-height)/max(.12,-ray.y));
  point.y=-uB3Eye.y;
  vec2 film=vec2(point.x,-dot(point,UM_UP))/max(.1,dot(point,UM_FWD));
  return uB3Box.xy+.5*uB3Box.zw+film*(.5*uB3Box.w/UM_TAN);
}

vec2 umBedPoint(vec3 ray,float gap){
  return uB3Eye.xz+ray.xz*((uB3Eye.y+UM_SLAB+gap)/max(.12,-ray.y));
}

// Crossed swells bend bands of sunlight into broken, drifting caustics.
// The narrow cores merge into the diffuse light at long viewing distances.
float umSunPool(vec2 p,float time,float footprint){
  vec2 q=p*vec2(1.73,1.98);
  q+=vec2(sin(.86*q.y+.62*time),cos(.74*q.x-.47*time));
  q+=.53*sin(q.yx*1.87+vec2(1.15,-1.09)*time+.6*sin(q-.4*time));
  float a=sin(q.x+.42*time)+.63*cos(q.y+.38*q.x-.56*time);
  float b=sin(q.y-.59*time)+.72*sin(q.x-.45*q.y+.73*time);
  float r=min(abs(a),abs(b));
  float focus=.11+min(.35,1.7*footprint);
  float glint=.11/focus*exp(-r*r/(focus*focus));
  return (.68*glint+.32*exp(-5.6*r*r))*(.52+.48*noise(.68*p+.15*time));
}

// Differentiate in square coordinates. Screen-space derivatives of
// steep crests otherwise light groups of pixels in lockstep as the
// floor moves, particularly in the compressed distance on a phone.
// Each triple carries the height followed by its two partials.
vec3 umSandNoise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  float a=hash(i), b=hash(i+vec2(1,0)), c=hash(i+vec2(0,1)), e=hash(i+1.);
  vec2 t=f*f*(3.-2.*f);
  float k=a-b-c+e;
  vec2 slope=vec2(b-a,c-a)+k*t.yx;
  return vec3(a+(b-a)*t.x+(c-a)*t.y+k*t.x*t.y,6.*f*(1.-f)*slope);
}
vec3 umBedSin(vec3 phase){return vec3(sin(phase.x),cos(phase.x)*phase.yz);}

// Offsetting the phase of two neighbouring ripple trains lets a crest
// divide or die out around a dune. Steepen the lee faces before lighting.
vec3 umBedRelief(vec2 p,float coarse,float detail){
  vec2 scale=vec2(.21,.38);
  vec2 q=p*scale+4.3;
  vec3 swell=.5*umSandNoise(q);
  vec3 n=.25*umSandNoise(OCT*q),m=.125*umSandNoise(OCT*OCT*q);
  swell.x+=n.x+m.x;
  swell.yz=scale*(swell.yz+(n.yz+m.yz*OCT)*OCT);
  vec3 x=vec3(p.x,1.,0.),z=vec3(p.y,0.,1.);
  vec3 line=z+.14*x+.34*umBedSin(.61*x+.48*z)+1.28*swell;
  vec3 shift=6.1*umSandNoise(.48*p+5.7);
  shift.yz*=.48;
  vec3 a=line*6.7+.34*umBedSin(3.4*x+line);
  vec3 b=line*8.6+shift+.57*umBedSin(1.84*x+vec3(1.5707963,0.,0.));
  vec3 left=umBedSin(a),right=umBedSin(b),blend=umSandNoise(.31*p);
  float t=clamp((blend.x-.22)/.61,0.,1.);
  vec3 ridge=mix(left,right,t*t*(3.-2.*t));
  ridge.yz+=(right.x-left.x)*blend.yz*(.31/.61)*6.*t*(1.-t);
  vec3 crest=ridge*(1.+vec3(.21,.42,.42)*ridge.x);
  return .34*swell+.064*coarse*crest+.012*detail*umBedSin(2.13*a+1.5*shift);
}

float umRimDistance(vec2 p){
  vec2 q=abs(p)-UM_RIM;
  return length(max(q,0.))+min(0.,max(q.x,q.y));
}

// Sample the displaced sand at three elevations. Heavy grains race
// along the bed. Fine silt rolls up over the near lip in slower folds.
vec3 umSediment(vec3 col,vec3 ray,vec2 boardPx,float gap,float P){
  float t=(P-UM_HIT)/(${LANDING.clear}-UM_HIT);
  if(t<=0.||t>=1.)return col;
  vec2 foot=umBedPoint(ray,gap);
  float side=umRimDistance(foot);
  float travel=t*(2.-t);
  if(side< -1.8||side>2.3+3.*travel)return col;
  float rise=1.-(1.-travel)*(1.-travel);
  float force=smoothstep(0.,.10,t)*(1.-smoothstep(.26,1.,t));
  force*=1.-smoothstep(1.74,2.3,side-3.*travel);
  float top=umSeen(boardPx,umRay(boardPx)).x+UM_SLAB;
  vec2 radial=sign(foot)*smoothstep(UM_RIM-1.5,UM_RIM+.6,abs(foot));
  radial/=max(.1,length(radial));
  // Follow the ridges around the foot. Deep pockets eject much more
  // material than bare stretches, with jets carrying grains past the silt.
  vec2 rim=clamp(foot,-UM_RIM,UM_RIM);
  float jet=noise(.89*rim+vec2(1.79,3.34));
  float speed=.55+1.86*jet;
  float grain=2.*UM_TAN*uB3Eye.y/(uB3Box.w*max(.12,-ray.y));
  float shade=exp(-2.3*abs(side-.22-speed*travel));
  col*=1.-.36*force*shade*jet*(1.-smoothstep(.0,.15,top));
  for(int i=0;i<3;i++){
    float layer=.5*float(i);
    float h=(.15+1.03*layer)*rise*(1.-.32*t);
    vec2 p=umBedPoint(ray,gap-h);
    float d=umRimDistance(p);
    float visible=smoothstep(-.07,.12,d)*smoothstep(-.06,.12,h-top);
    if(visible<=0.)continue;
    // Advect the grain with the escaping current, turning it around
    // larger eddies as the plume spreads and starts to settle.
    vec2 q=p-radial*(speed-.65*layer)*travel+vec2(.38,-.14)*rise;
    float gust=noise(q*1.26+3.2);
    vec2 roll=vec2(noise(2.8*q+.7*layer),noise(2.4*q-3.1-.69*rise))-.5;
    q+=.23*roll+.29*vec2(-radial.y,radial.x)*(gust-.5);
    float curl=fbm3(2.35*q+.87*layer-.56*rise);
    float cloud=.58*gust+.87*curl+.19*noise(q*16.)-.26;
    float radius=(speed+1.50*(gust-.5)-.74*layer)*travel;
    float width=.09+.57*rise+.33*cloud;
    float edge=(d-.08-radius-.64*(curl-.42))/width;
    float veil=exp(-edge*edge)*smoothstep(.17,.68,cloud-.09*layer);
    float lit=smoothstep(.30,.98,.45*gust+.98*curl+.19*layer+.09*edge);
    vec3 sand=mix(vec3(.374,.295,.211),vec3(1.,.925,.72),lit);
    sand+=vec3(.01,.051,.085)*layer;
    sand+=.29*(noise(28.*q)-.5)*(1.-smoothstep(.016,.049,grain));
    float volume=.36+.60*smoothstep(.14,.74,jet);
    col=mix(col,sand,force*visible*veil*volume);
  }
  // Expand the flecks from the centre so that two outgoing currents
  // cannot stretch one shell into a streak where they meet at a corner.
  vec2 cells=7.2*foot*(UM_RIM/(UM_RIM+2.64*travel));
  vec2 seed=hash2(floor(cells));
  vec2 delta=fract(cells)-.23-.54*seed;
  float shell=exp(-43.*dot(delta,delta))*smoothstep(.62,.94,seed.x);
  float spray=exp(-1.08*abs(side-.2-(speed+1.)*travel))*smoothstep(.0,.46,side);
  col+=vec3(.56,.51,.41)*sign(seed.y-.32)*shell*force*spray;
  return col;
}

float umBedClock(float d){return .48*T+1.98*d;}

// A second patch of the same refracted light strikes the wood above
// the sand. Lift the sample over the height of each piece, so the
// moving line breaks at the silhouettes and rejoins on the squares.
float umBoardSun(vec2 px,float P){
  vec3 ray=umRay(px);
  vec2 seen=umSeen(px,ray);
  vec2 point=uB3Eye.xz+ray.xz*((uB3Eye.y-seen.x)/max(.12,-ray.y));
  float beam=umSunPool(point-vec2(.27,.34)*(seen.x+UM_SLAB),umBedClock(tankDescent(P)),.018);
  return beam*smoothstep(1.058,1.119,P);
}

// The water column scatters the distant sand into teal haze. Nearer
// ripples become visible first. When the board rests, sand grains
// become paper fibres and the ink washes replace the dune shadows.
vec3 umSeabed(vec3 water,vec2 uv,vec2 px,vec3 ray,vec2 landing,float P,float paper){
  float d=tankDescent(P);
  vec2 p=umBedPoint(ray,landing.y);
  vec2 dx=dFdx(p),dy=dFdy(p);
  float pixel=max(length(dx),length(dy));
  float resolved=1.-smoothstep(.044,.212,pixel);
  float close=1.-smoothstep(.032,.12,pixel);
  vec3 relief=umBedRelief(p,resolved,close);
  float h=relief.x;
  vec3 normal=normalize(vec3(-relief.y,1.,-relief.z));
  float sun=dot(normal,vec3(-.36,.73,-.58));
  float dune=fbm3(p*.17-2.9);
  float mottling=noise(vec2(.75,1.8)*p+.91*dune);
  float shallows=smoothstep(UM_CLEAR.x,UM_CLEAR.x+.02,P)*smoothstep(.05,.84,d+.45*(.44-uv.y)+.22*(dune-.45)+.34*(h-.15));
  // At the far limit the grain integrates to sand's average colour.
  float dust=(noise(18.7*p)-.5)*.107*close+(noise(42.1*p)-.5)*.17*(1.-smoothstep(.009,.04,pixel));
  // Broken shell flecks nest inside the ripples. Filter their small
  // silhouettes in world units before they fall below one pixel.
  vec2 cell=p*12.6+vec2(.41,.39)*mottling;
  vec2 shell=hash2(floor(cell));
  vec2 delta=(fract(cell)-.2-.6*shell)*vec2(.8,1.21);
  float fleck=exp(-dot(delta,delta)*51.)*(1.-smoothstep(.009,.036,pixel));
  dust+=fleck*(.43*smoothstep(.78,1.,shell.x)-.35*smoothstep(.74,1.,1.-shell.x));
  vec3 mineral=mix(vec3(.59,.449,.293),vec3(1.,.915,.733),.38+.40*dune+.19*mottling);
  float near=1.-smoothstep(-.89,-.34,ray.y);
  float amber=smoothstep(.19,1.,d)*(.15+.85*near);
  float clarity=smoothstep(.38,1.,d)*(.22+.78*near);
  vec3 sand=mineral*mix(vec3(.41,.79,.866),vec3(.991,.975,.941),amber);
  sand*=.59+.46*sun+.32*(h-.13)+dust;
  sand+=vec3(.01,.11,.144)*(1.-.87*clarity);
  float clock=umBedClock(d);
  float fire=umSunPool(p+.135*normal.xz,clock,pixel);
  float shafts=.42+.58*noise(.42*p+vec2(.11,-.17)*clock);
  // Soft bands from the same overhead window rake across the dunes.
  float lane=.59*p.x-.15*p.y+1.1*dune+.22*clock;
  float sunlit=.5+.5*sin(lane+.62*sin(2.1*lane-.48*clock));
  sand*=.906+.128*sunlit;
  float rays=fire*shafts*(.33+.67*resolved);
  sand+=vec3(.33,.38,.37)*rays*(.79+.33*sunlit);
  vec3 haze=mix(vec3(.06,.269,.342),vec3(.167,.513,.587),dune);
  sand=mix(haze,sand,.30+.70*clarity);

  // The board's cast shadow sharpens as the last water is forced out.
  float clearance=landing.x+landing.y;
  vec2 shade=abs(p-vec2(.30,.42)*clearance)-UM_RIM;
  float spread=.23+.54*clearance;
  float occlusion=1.-smoothstep(-spread,spread,max(shade.x,shade.y));
  sand*=1.-occlusion*.32*smoothstep(.39,.91,d)*smoothstep(0.,.42,clearance);
  // Let the hot cores approach white gradually, keeping detail even
  // where several refracted rays cross the same sunlit crest.
  vec3 hot=max(vec3(0),sand-.809);
  sand+=hot/(1.+4.88*hot)-hot;

  vec3 bed=mix(water,sand,shallows);
  if(paper>0.){
    vec3 printColor=sceneInk(px);
    float lift=paper*(1.-paper);
    float soak=paper+lift*(.95*(dune-.46)+.44*(mottling-.5)+.56*(sun-.75));
    // Retain a little of each ripple as the last silver light thins.
    bed=mix(bed,printColor,clamp(soak,0.,1.));
    bed+=lift*(.12*(sun-.71)+.094*rays);
  }
  return bed;
}
`;
