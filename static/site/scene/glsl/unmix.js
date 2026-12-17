import { INK_FINE_LIGHT } from './ink-pigment-resolve.js';
import { UNMIX, SLOTS } from '../unmix-plan.js';
import { CAMERA, TANK_GLSL, PLUMES } from '../ink-tank.js';
import { MARGIN, BOARD } from '../staunton.js';
import { INK_SEABED } from './ink-seabed.js';
import { TILE_SCHEDULES, TILE_FIRST_OUTLINE, TILE_LAST_DOCK } from '../ink-tiles-plan.js';
import { INK_WET_SEAM } from './ink-tiles.js';
import { INK_MATERIAL_WATER_CLOCK } from './ink-material-water-light.js';

const f = x => (Number.isInteger(x) ? `${x}.0` : String(+x.toFixed(5)));
const v2 = a => `vec2(${f(a[0])}, ${f(a[1])})`;

export const UNMIX_GLSL = /* glsl */ `
${INK_MATERIAL_WATER_CLOCK}
uniform sampler2D uBathRoom; // Darkroom wall used by reflected rays
uniform float uPrecipitationP;
uniform bool uPrintAir;
uniform bool uInkPigmentOnly;
uniform sampler2D uInkAir;   // Separate free-falling paint above the reflective surface
uniform sampler2D uB3;       // Chess's board in three dimensions (board3d.js): its box, a margin round it (unit 11)
uniform sampler2D uB3Mask;   // its ink over the screen: pigment (R, G), which piece (B: slot + 1 over 64, the board 1), how high (A) (unit 12)
uniform vec4 uB3Box;         // the board's box on the screen (CSS px)
uniform float uB3On;
const vec2 UM_HARDEN = ${v2(UNMIX.harden)}, UM_SQUARES = ${v2(UNMIX.squares)}, UM_CLEAR = ${v2(UNMIX.clear)};
const float UM_SPAN = ${f(UNMIX.span)}, UM_MARGIN = ${f(MARGIN)};
const float UM_ORDER[32] = float[32](${SLOTS.map(s => f(s.order)).join(', ')});
const float UM_TALL[32] = float[32](${SLOTS.map(s => f(s.tall)).join(', ')});
float umS(vec2 r, float x) { return smoothstep(r.x, r.y, x); }
uniform bool uInkDetail;
uniform int uInkWaterCache;
float umVisibleDye=0.;
void umPigment(vec2 uv,float through,out vec4 rear,out vec4 front){
 rear=texture(uFlow,uv);
 front=uInkPigmentOnly?vec4(0):texture(uGas,uv);
 if(front.a>.001 && front.a<.999 && rear.a>.001){
  // A translucent ribbon divides the same cloud between the front and
  // rear images. Filter "front over rear" in optical texels. Filtering
  // their alphas independently leaks water along the ribbon's depth edge.
  ivec2 size=textureSize(uFlow,0);
  vec2 p=uv*vec2(size)-.5,f=fract(p);
  ivec2 base=ivec2(floor(p));
  vec4 behind=vec4(0);
  for(int y=0;y<2;y++)for(int x=0;x<2;x++){
   ivec2 at=clamp(base+ivec2(x,y),ivec2(0),size-1);
   float weight=(x==0?1.-f.x:f.x)*(y==0?1.-f.y:f.y);
   behind+=weight*(1.-through*texelFetch(uGas,at,0).a)*texelFetch(uFlow,at,0);
  }
  rear=behind/max(.0001,1.-through*front.a);
 }
}
${INK_FINE_LIGHT}
// The board's picture at screen point px (premultiplied).
vec4 umBoard(vec2 px) {
  vec2 t = ((px - uB3Box.xy) / uB3Box.zw + UM_MARGIN) / (1.0 + 2.0 * UM_MARGIN);
  return texture(uB3, vec2(t.x, 1.0 - t.y));
}
// The board where its ink has landed, cured into the board itself at P: the squares outward from the
// middle (a ring of light at the front), then each piece from its foot to its crown (its slot and height
// from the board's mask at screen uv), a glint at its front. Outside the board, as the world comes (clear),
// the board's shadow on it.
vec3 umCure(vec3 col, vec2 q, vec2 px, vec2 uv, float P, float clear) {
  vec4 bd = umBoard(px);
  vec4 mk = texelFetch(uB3Mask, ivec2(uv * vec2(textureSize(uB3Mask, 0))), 0);
  vec2 bc = uB3Box.xy + .5 * uB3Box.zw;
  float cured = 0.0, glint = 0.0;
  if (mk.b > .99) {
    float r = length((q - bc) / uB3Box.zw) * 1.6, t = umS(UM_SQUARES, P) * 1.15;
    cured = smoothstep(-.05, .05, t - r);
    glint = exp(-pow((r - t) / .02, 2.0)) * step(.001, t) * step(t, 1.14);
  } else if (mk.b > .5 / 64.0) {
    int s = clamp(int(mk.b * 64.0 + .5) - 1, 0, 31);
    float t = clamp((P - (UM_HARDEN.x + UM_ORDER[s] * (UM_HARDEN.y - UM_HARDEN.x - UM_SPAN))) / UM_SPAN, 0.0, 1.0);
    float y = mk.a * 1.5, fy = t * (UM_TALL[s] + .08);
    cured = smoothstep(-.015, .015, fy - y);
    glint = exp(-pow((y - fy) / .014, 2.0)) * step(.001, t) * step(t, .999);
  } else col *= 1.0 - .6 * bd.a * clear;
  col = mix(col, bd.rgb + col * (1.0 - bd.a), cured);
  return col + vec3(1.0, .96, .88) * glint * (.8 + .6 * hash(floor(q * .5) + floor(P * 200.0)));
}
${TANK_GLSL}
// A shallow presentation tank, viewed across its actual free surface. The
// opposite wall and near meniscus use the camera that projects the impacts.
float umSurfaceChop(float x,float t){
  return .60*sin(x*7.7+t)+.24*sin(x*16.8-1.6*t+.7)+.13*cos(x*31.+2.*t);
}
float umNear(vec2 uv,vec4 cam,float phase){
  return cam.x-.5*cam.y+(.002+.005*cam.w)*umSurfaceChop(uv.x,phase);
}
float umBack(vec2 uv,vec4 cam,float phase){
  return cam.x+.5*cam.y+.0018*umSurfaceChop(uv.x,phase+.8);
}
// An analytically differentiated small wave spectrum on the plane. Its high
// frequencies run across the long swell and are filtered at grazing angles.
vec2 umSwell(vec2 p,float phase,float rows){
  // More wind shear along the short dimension of each crest, with two
  // nonparallel capillary trains crossing the primary swell.
  float tide=4.2*p.x+11.4*p.y+.37*phase;
  float crosswave=-9.6*p.x+25.8*p.y-.57*phase+.8*sin(tide);
  float fine=11.4*p.x+73.3*p.y+.82*phase+1.34*sin(crosswave)+.77*cos(tide);
  float glimmer=-29.2*p.x+157.4*p.y-1.06*phase+1.7*sin(fine);
  // A projected pixel covers more of the back surface. Taper its capillary
  // spectrum there, and on small drawing buffers.
  float filterFine=smoothstep(110.,410.,rows);
  return vec2(.015,.028)*cos(tide)+vec2(-.010,.017)*cos(crosswave)
    +smoothstep(33.,135.,rows)*vec2(.0041,.016)*cos(fine)+filterFine*vec2(-.0022,.0082)*cos(glimmer);
}
// The darkroom plate has no mip chain. Keep only its subdued ambient colour
// inside the wall until daylight takes over below the surface.
// The window itself has a soft halo and a slender, broken core in ray space.
vec3 umReflection(vec3 r,vec2 plane,vec2 p,float daylight){
  vec3 ambient=mix(vec3(.068,.083,.125),vec3(.36,.434,.48),daylight);
  if(daylight<1.){
    vec2 wall=vec2(plane.x-.5,0.)+r.xy*(1.02+.46*(1.-plane.y))/max(.22,-r.z);
    vec2 look=vec2(.50+.57*wall.x,.92-.85*wall.y);
    vec2 margin=min(look,1.-look);
    float plate=smoothstep(.0,.16,min(margin.x,margin.y));
    ambient+=textureLod(uBathRoom,look,0.).rgb*(.17*plate*(1.-daylight));
  }
  float breaks=noise(p*vec2(12.,23.)+3.*r.xy);
  vec2 key=r.xy-vec2(-.105,.414);
  float halo=exp(-dot(key*vec2(35.,22.),key));
  float silver=exp(-dot(key*vec2(136.,830.),key))*(.25+.75*breaks);
  // A cooler side light just grazes the foreground, tracing the impacts
  // on the shadow side of the tray before the camera goes under.
  vec2 side=r.xy-vec2(.151,.61+.044*(breaks-.5));
  float skim=exp(-dot(side*vec2(93.,493.),side))*(.34+.66*breaks);
  vec3 lamp=mix(vec3(.63,.296,.185),vec3(.276,.25,.194),daylight);
  return ambient+lamp*halo+vec3(1.,.937,.814)*silver*mix(.95,.39,daylight)
    +vec3(.409,.601,.762)*skim*(1.-.72*daylight);
}
// The board, floor and wet squares share the live game's camera.
uniform sampler2D uB3Geo; // what each pixel of the board's picture sees: world y (R) and z (G) (board3d.js, unit 13)
uniform vec3 uB3Eye;      // the board camera's eye (staunton.js frameCamera at the box's proportion)
const vec3 UM_FWD = vec3(0.0, ${f(-Math.sin(0.9))}, ${f(-Math.cos(0.9))}), UM_UP = vec3(0.0, ${f(Math.cos(0.9))}, ${f(-Math.sin(0.9))});
const float UM_TAN = ${f(Math.tan(0.21))}, UM_SLAB = ${f(BOARD.slab)};
// The board camera's ray through a screen point (CSS px from the top left), the box framing the board.
vec3 umRay(vec2 px) {
  vec2 t = (px - uB3Box.xy) / uB3Box.zw;
  vec2 s = vec2(2.0 * t.x - 1.0, 1.0 - 2.0 * t.y) * UM_TAN * vec2(uB3Box.z / uB3Box.w, 1.0);
  return normalize(UM_FWD + vec3(s.x, 0.0, 0.0) + UM_UP * s.y);
}
// The point of the board's world a screen point sees (y, z): within the picture's margin its own
// geometry, piece, board or page; beyond it the page under the board.
vec2 umSeen(vec2 px, vec3 rd) {
  vec3 page = uB3Eye + rd * ((-UM_SLAB - uB3Eye.y) / min(rd.y, -1e-4));
  vec2 t = ((px - uB3Box.xy) / uB3Box.zw + UM_MARGIN) / (1.0 + 2.0 * UM_MARGIN);
  if (uB3On < .5 || any(lessThan(t, vec2(.002))) || any(greaterThan(t, vec2(.998)))) return page.yz;
  vec4 g = textureLod(uB3Geo, vec2(t.x, 1.0 - t.y), 0.0);
  return g.a > .5 ? g.rg / g.a : page.yz;
}
${INK_SEABED}
// The underside reflects grazing daylight. Ripples spread from the same
// sixteen tank positions that feed the columns, in surface coordinates.
const vec3 umInlets[16]=vec3[16](${PLUMES.map(s=>'vec3('+[s.x,s.z,s.hit].map(f).join(',')+')').join(',')});
vec2 umImpactSlope(vec2 uv){
 vec4 waves=texture(uReach,uv);
 return vec2(.21,.24)*vec2(waves.r-waves.g,waves.b-waves.a);
}
vec3 umSilverSurface(vec2 plane,float phase,float P,float aspect,float rows,vec2 impact,float below){
 // See the same wave crests through the air and through the lip.
 // The finer underside facets emerge as the surface clears the eye.
 vec2 p=plane*vec2(mix(clamp(aspect,.65,2.2),aspect,below),1.);
 // Crossed travelling waves wrinkle the underside in two directions. The
 // gradient of their height field tilts each reflected patch of daylight.
 float t=.38*phase;
 vec2 drift=vec2(.035,-.021)*t;
 float roll=6.28318*noise(p*4.1+drift);
 float a=dot(p,vec2(36.,17.))+1.78*sin(roll)+t;
 float b=dot(p,vec2(-21.,32.))+2.3*cos(roll+.43)-.81*t;
 float resolved=smoothstep(48.,160.,rows);
 vec2 slope=umSwell(p,phase,rows)*(1.+.23*below)+impact;
 slope+=below*resolved*(vec2(.069,.033)*cos(a)+vec2(-.041,.063)*cos(b));
 for(int i=0;i<16;i++){
  vec2 delta=(plane-umInlets[i].xy)*vec2(aspect,1.);
  float radius2=dot(delta,delta);
  if(radius2<.18*.18 && P>umInlets[i].z){
   float d=sqrt(radius2);
   float envelope=(1.-smoothstep(.018,.18,d))*smoothstep(0.,.018,P-umInlets[i].z);
   slope+=delta/max(.004,d)*(.056*below*resolved*envelope*cos(155.*d-phase*1.3+float(i)));
  }
 }
 vec3 N=normalize(vec3(-slope.x,1.,-slope.y));
 vec3 V=normalize(vec3((.47-plane.x)*.43,.11+.34*plane.y,.92));
 vec3 R=reflect(-V,N);
 // Follow the same left-hand window from below. The narrowest crests
 // dissolve into the broad shaft as the ceiling recedes into the distance.
 float sky=smoothstep(-.18,.56,R.y+.24*slope.x);
 vec2 reflected=p*vec2(5.2,6.4)+R.xy*1.23+drift;
 float veil=noise(reflected);
 float facets=noise(2.35*reflected+vec2(b*.018,a*.015));
 float windowX=plane.x-.29+.22*R.x;
 float windowLight=.21+.79*exp(-6.1*windowX*windowX);
 float crest=R.y-.414+.24*(veil-.5);
 float halo=exp(-19.*crest*crest)*(.29+.71*veil);
 float glint=exp(-mix(149.,413.,resolved)*crest*crest)*smoothstep(.29,.85,facets);
 vec3 sea=mix(vec3(.035,.112,.17),vec3(.192,.392,.456),sky);
 return sea+windowLight*(vec3(.27,.345,.344)*halo+vec3(.545,.53,.462)*glint);
}
// The wet mesh owns the cell all the way through absorption. The frame
// and the water can already meet its edges as soon as its outline is full.
const float UM_OUTLINE[64]=float[64](${TILE_SCHEDULES.map(t=>t.outline.toFixed(8)).join(',')});
const float UM_DOCK[64]=float[64](${TILE_SCHEDULES.map(t=>t.dock.toFixed(8)).join(',')});
${INK_WET_SEAM}
// A wet seam briefly lights its neighbours. The last crest catches
// the key and sends a grazing reflection down the grain of the board.
vec4 umWetCell(vec4 color,vec2 pos,float P,float dock){
  float elapsed=P-${TILE_LAST_DOCK.toFixed(8)};
  float ray=pos.y+.34*pos.x+3.8-155.*elapsed;
  float sweep=exp(-abs(ray)*3.6)*smoothstep(0.,.021,elapsed);
  color.rgb+=color.a*(inkWetSeam(fract(pos+4.)-.5,P-dock)+vec3(.78,.946,1.)*.14*sweep);
  return color;
}
float umRimArrival(ivec2 square){
  ivec2 cell=clamp(square,ivec2(0),ivec2(7));
  return UM_OUTLINE[8*cell.y+cell.x];
}
vec4 umAssembledBoard(vec2 px,float P,float clearance){
  if(P<${TILE_FIRST_OUTLINE.toFixed(8)})return vec4(0);
  vec4 color=umBoard(px);
  if(P>=1.168||color.a<.001)return color;
  vec3 ray=umRay(px);
  vec2 seen=umSeen(px,ray);
  // A landed figure can project across a neighbouring square still in flight.
  if(seen.x>.004)return color;
  float distance=(seen.y-uB3Eye.z)/min(-.00001,ray.z);
  // The complete board texture has a cast shadow on the page. With
  // isolated, wet squares there is no whole slab to cast that shadow.
  // Soften it until the feet approach the sand.
  float shadow=1.-smoothstep(-UM_SLAB,-UM_SLAB+.007,seen.x);
  color*=1.-shadow*smoothstep(0.,.79,clearance);
  vec2 b=(uB3Eye+distance*ray).xz;
  ivec2 square=clamp(ivec2(floor(b+4.)),ivec2(0),ivec2(7));
  float dock=UM_DOCK[8*square.y+square.x];
  float rim=max(abs(b.x),abs(b.y))-4.;
  if(rim<=0.)return P<dock?vec4(0):umWetCell(color,b,P,dock);
  // Interpolate arrival times along the perimeter so a single wet edge
  // runs between neighbouring cells and turns the corner with them.
  vec2 coord=clamp(b+3.5,vec2(0.),vec2(7.));
  ivec2 base=ivec2(floor(coord));vec2 w=smoothstep(vec2(0.),vec2(1.),fract(coord));
  float farRow=mix(umRimArrival(base),umRimArrival(base+ivec2(1,0)),w.x);
  float nearRow=mix(umRimArrival(base+ivec2(0,1)),umRimArrival(base+ivec2(1,1)),w.x);
  const float frame=${f(BOARD.frame)};
  float age=P-mix(farRow,nearRow,w.y)-.010*min(1.,rim/frame)-.007*smoothstep(frame,1.25,rim);
  float spread=smoothstep(0.,.011,age);
  // The wet lacquer catches a narrow reflection. Its cast shadow follows
  // the same front beyond the frame, without the specular light.
  float lip=spread*(1.-spread)*(1.-smoothstep(.84*frame,frame,rim));
  color.rgb+=color.a*vec3(.31,.49,.56)*lip;
  return color*spread;
}
// Undo the view rotation once. A unit world ray stays continuous past
// the side of the tank, through the turn and all the way back around.
uniform mat4 uSwim;
vec3 umWaterRay(vec2 uv){
 vec3 dir=vec3((uv-.5)*vec2(uRegion.z/uRegion.w,1.),1.);
 return normalize(uSwim[3].z==0.?dir:mat3(uSwim)*dir);
}
vec2 umAtDepth(vec2 slope,float z){
 vec2 point=vec2(uSwim[0].w,uSwim[1].w)+slope*(z-uSwim[2].w);
 return .5+point*vec2(uRegion.w/uRegion.z,1.)/z;
}

// Grazing reflections from the near wall and a second, displaced
// highlight inside a bubble. Keep the dim transmitted centre clear.
vec3 umPearls(vec2 slope,float P,float d,float frequency,float tide){
 float ahead=d-uSwim[2].w;
 if(ahead<=.13)return vec3(0.);
 vec2 grid=umAtDepth(slope,d)*uRegion.zw/min(uRegion.z,uRegion.w);
 grid.x+=.015*sin(13.*grid.y+4.*tide)+.017*sin(11.*grid.x+7.*tide);
 grid.y-=tide*(1.52-d);
 grid=grid*frequency+d*101.;
 vec2 cell=floor(grid);
 float seed=hash(cell);
 vec2 r=fract(grid)-vec2(.16+.68*seed,.16+.68*hash(cell+.831));
 float size=.016+.038*pow(hash(cell+31.),3.);
 float dist=length(r);
 float aa=max(.003,frequency*(ahead/d)/(uInkLens.z*min(uRegion.z,uRegion.w)));
 if(dist>.104+aa||seed<.48)return vec3(0.);
 vec2 p=r/max(.0005,dist);
 float peak=dot(p,vec2(-.57,.82));
 float edge=abs(dist-size);
 float rim=1.-smoothstep(.0,.22*size+aa,edge);
 float spark=exp(-.78*dot(r+.45*size*vec2(1.,-1.),r+.45*size*vec2(1.,-1.))/(aa*aa+.09*size*size));
 float spread=exp(-dist*dist/(1.92*size*size+aa*aa));
 float mask=smoothstep(.48,.9,seed)*smoothstep(.53,.71,P)*(1.-smoothstep(.889,.99,P));
 float power=mask*smoothstep(.13,.42,ahead)*(.62+.44*sin(seed*48.+16.*tide))*min(1.,size/aa);
 return power*(vec3(.66,.94,1.)*(.08*spread+spark+rim*(.093+.61*pow(max(0.,peak),6.)))
       +vec3(.17,.16,.12)*rim*max(0.,-peak)-vec3(.046,.081,.097)*spread);
}

vec3 umTrayLight(vec2 slope,float depthUnder,float phase,float chamber,float P){
  // The immersed chamber has depth: a broad rear softbox silhouettes carbon,
  // while the cooler unlit water gives the ivory folds room to remain visible.
  // Its exposure follows the camera immersion, not a second pigment fade.
  vec2 wall=umAtDepth(slope,4.25);
  // A single broad window stays anchored to the room through the bank.
  // The camera sees more sky as it rises, then sinks into petrol blue.
  float track=wall.x+.18*wall.y-.506;
  float window=exp(-5.4*track*track);
  float cloud=noise(vec2(track*8.8+wall.y*.46,.18*phase));
  float shaft=.5+.5*cos(track*27.+2.1*cloud+.58*sin(11.3*track+.061*phase));
  // A second, more oblique shaft belongs to the same broken light
  // near the ceiling. Its edges slide across the far wall as we turn.
  float overhead=exp(-3.7*depthUnder);
  float fan=window*exp(-1.66*depthUnder)*(.82+.18*cloud);
  vec3 deepWater=mix(vec3(.018,.067,.109),vec3(.112,.253,.306),overhead);
  deepWater+=fan*(vec3(.127,.253,.274)+vec3(.057,.079,.081)*shaft*shaft);
  deepWater+=vec3(.029,.095,.106)*exp(-4.1*track*track-5.3*(wall.y-.51)*(wall.y-.51));
  if(chamber>.002 && P<.99){
    vec2 beam=umAtDepth(slope,1.91);
    float x=beam.x+.27*beam.y-.678;
    float ray=smoothstep(.29,.84,noise(vec2(x*22.+.36*sin(beam.y*4.+phase*.14),.11*phase)));
    // Lose the high window gradually on the way down to the board.
    float transmissionToBed=1.-smoothstep(.912,.99,P);
    deepWater+=vec3(.076,.161,.165)*ray*exp(-14.*x*x-2.4*depthUnder)*chamber*transmissionToBed;
  }
  return deepWater;
}

// Crossed columns of suspended dye. Trace each in the direction of
// travel along its axis, fading the edge-on view before foreshortening
// squeezes the motes together. A return pass sees the same seeds.
void umSuspension(vec3 eye,vec3 ray,float side,float light,float tide,float flight,
                  inout vec3 bath,inout vec3 foreground){
 float incidence=abs(ray.z);
 float weight=flight*smoothstep(.22,.86,incidence);
 if(weight<=0.)return;
 float pitch=.54+.09*side;
 float heading=sign(ray.z);
 float sheet=floor(heading*eye.z/pitch);
 float shortSide=min(uRegion.z,uRegion.w);
 float pixel=1./(shortSide*uInkLens.z*incidence);
 for(int i=1;i<=4;i++){
  float index=heading*(sheet+float(i));
  float ahead=(index*pitch-eye.z)/ray.z;
  if(ahead>=4.*pitch)break;
  float fade=weight*smoothstep(.086,.38,ahead)*(1.-smoothstep(.93,4.*pitch,ahead));
  vec2 point=eye.xy+ray.xy*ahead;
  vec2 variation=hash2(vec2(7.81+side,index));
  // Project shafts from the same slanting skylight as the distant
  // scattering. Different ripples admit a broad pool and a finer core.
  float shaft=point.x+point.y*mix(.32,-.21,side)+variation.x*5.;
  float across=fract(shaft*(.38+.34*variation.y)+.065*tide)-.5;
  float beam=1./(1.+108.*across*across);
  float fillet=across+.038-.027*variation.x;
  float sliver=1./(1.+1940.*fillet*fillet);
  float glow=fade*light*(.37+.63*smoothstep(-1.6,1.54,point.y));
  bath+=vec3(.089,.145,.151)*glow*(beam*(.44+.56*beam)+.85*sliver);
  float freq=12.+8.*variation.x;
  vec2 grid=(point+tide*vec2(-.16+.29*variation.y,-.36))*freq+37.2*index+81.4*side;
  vec2 grain=hash2(floor(grid));
  vec2 r=fract(grid)-(.18+.64*grain);
  float rr=dot(r,r);
  if(rr>.032)continue;
  // A passing fleck loses contrast as its image spreads. The tiniest
  // air pockets retain one off-centre reflection from the window.
  float seed=fract(dot(grain,vec2(21.7,37.3)));
  float air=smoothstep(.88,.98,seed);
  float radius=.017+.023*grain.y+.027*air;
  float width=freq*ahead*pixel+.080*(1.-smoothstep(.09,.46,ahead));
  float variance=radius*radius+.60*width*width;
  float power=fade*(.38+.37*light+.37*beam)*smoothstep(.22,.91,seed)*radius*radius/variance;
  power*=1.-smoothstep(.017,.032,rr);
  vec2 glint=r+vec2(.38,-.49)*radius;
  float core=exp(-rr/variance);
  float pearl=exp(-dot(glint,glint)/(.28*variance));
  // The glint sits above a dimmer pocket of refracted water.
  float underside=clamp(.48+dot(r,vec2(.46,-.62))/radius,0.,1.);
  bath*=1.-.84*power*air*core*underside;
  vec3 scattered=power*vec3(.21,.35,.39)*((1.-.88*air)*core+1.43*air*pearl);
  float front=1.-smoothstep(.30,.89,ahead);
  foreground+=front*scattered;
  bath+=(1.-front)*scattered;
 }
}

// Scatter daylight through a distant layer of moving surface folds.
// Project onto the horizontal footprint of the incoming light so the
// pattern stretches up the water column and turns with the bank.
vec3 umOpenWater(vec3 eye,vec3 ray,float P,float phase,inout vec3 foreground){
 float descent=tankDescent(P);
 eye.y-=1.64*descent;
 float sky=smoothstep(-.71,.74,ray.y+.146*eye.y);
 vec3 farPoint=eye+ray*(4.85+ray.y);
 vec2 roof=farPoint.xz+farPoint.y*vec2(.32,-.21);
 float pool=noise(.52*roof+phase*vec2(-.057,.043));
 float caustic=noise(roof*2.8+.62*pool+phase*vec2(.11,-.074));
 float light=.24+.94*pool+.50*caustic;
 float scatter=sky*(.52+.48*sky)*light;
 vec3 water=mix(vec3(.021,.097,.149),vec3(.075,.290,.346),sky);
 water+=vec3(.149,.244,.251)*scatter;
 // Broad shafts lose their last dust as the assembly nears the sand.
 float flight=1.-smoothstep(.933,1.079,P);
 if(flight>0.){
  float tide=.017*phase+.81*P;
  umSuspension(eye,ray,0.,light,tide,flight,water,foreground);
  umSuspension(eye.zyx,ray.zyx,1.,light,tide,flight,water,foreground);
 }
 return water;
}

// A few pockets of air peel off the crest. Follow their buoyant
// paths at two depths so the near, softer bubbles pass the eye first.
vec3 umWakeAir(vec2 uv,float t,float depth,float layer,float aspect){
  vec2 scale=vec2(aspect,1.);
  float pitch=mix(5.6,13.2,layer);
  vec2 drift=vec2(.025*sin(8.*uv.y-3.*t)+.041*t,t*(.34-.19*layer));
  vec2 q=((uv-.5)*scale-drift)*pitch+31.27*layer;
  vec2 cell=floor(q);
  vec2 scatter=hash2(cell+7.5);
  float weight=hash(cell-6.7);
  if(weight<.52)return vec3(0.);
  vec2 r=fract(q)-mix(vec2(.23),vec2(.77),scatter);
  float size=.022+.079*pow(hash(cell+18.41),2.);
  r.x*=.88+.13*sin(13.*t+28.*scatter.y);
  float d=length(r);
  if(d>2.1*size+.02)return vec3(0.);
  float blur=mix(.021,.013,layer)+pitch/uRegion.w;
  vec2 n=r/max(.001,d);
  float rim=1.-smoothstep(.0,blur+.19*size,abs(d-size));
  float spark=pow(max(0.,dot(n,vec2(-.54,.84))),6.);
  float core=1.-smoothstep(.22*size,size+blur,d);
  float born=smoothstep(.015,.17,depth);
  float a=smoothstep(.52,.91,weight)*born*(1.-smoothstep(.41,.96,depth));
  return a*(vec3(.52,.82,.88)*rim*(.10+.88*spark+.21*max(0.,-n.y))
            -vec3(.044,.093,.12)*core);
}

vec3 umFill(vec2 uv,vec3 ray,vec2 px,float P,float entry,out vec3 surface,out float underwater,
            out float pigmentThrough,out float lip,out vec3 foreground,out vec2 refractUV){
  refractUV=uv;
  vec4 cam=waterCamera(P);
  vec3 eye=vec3(uSwim[0].w,uSwim[1].w,uSwim[2].w);
  float voyage=smoothstep(.50,.745,P);
  vec2 slope=ray.xy/max(.20,ray.z);
  // Transfer the motion of the tray to the camera without freezing its
  // reflections at the first instant of the descent.
  float lift=clamp((P-${CAMERA.start})/.152,0.,1.);
  float tide=min(P,${f(CAMERA.start+.152)})-.152*lift*lift*lift*(1.-.5*lift);
  float phase=16.*tide+3.1*(cam.x-${CAMERA.above[0]})+.23*T;
  float chamber=inkWaterEntry(P);
  vec3 pearls=chamber>.002?chamber*umPearls(slope,P,.97,18.,.017*phase+.81*P):vec3(0.);
  // Beyond the entry plume the surface is high overhead. Stop
  // projecting the finite tray before the first banking climb.
  foreground=vec3(0.);
  vec3 openWater=vec3(0.);
  if(voyage>0.){
    openWater=umOpenWater(eye,ray,P,phase,foreground);
    foreground*=voyage;
    if(voyage>=1.){
      surface=vec3(0.);lip=0.;underwater=1.;pigmentThrough=1.;
      return openWater+pearls;
    }
  }
  // Lift the rim out of the wide corners while we clear the inlet.
  vec2 ceilingRay=.5+mix(slope,ray.xy*.37,voyage)*vec2(uRegion.w/uRegion.z,1.);
  float near=umNear(ceilingRay,cam,phase),farEdge=umBack(ceilingRay,cam,phase);
  float level=cam.x+.5*cam.y,surfaceY=ceilingRay.y;
  float crossing=smoothstep(.008,.23,cam.w)*(1.-smoothstep(.57,1.,cam.w));
  float glint=0.,swell=0.,steep=0.;
  if(crossing>0.){
    // The camera skims a long swell. Short waves running up its face
    // refract the window in little streaks before it passes overhead.
    float x=(ceilingRay.x-.5)*clamp(uRegion.z/uRegion.w,.83,2.2);
    swell=sin(6.42*x+.73*phase+1.04*sin(3.9*x-.57*phase));
    float chop=sin(19.1*x-1.04*phase+1.65*swell);
    float skim=sin(59.*x+2.48*phase+1.26*chop);
    // The lens parts the meniscus in the centre. Its two shoulders
    // ride up at different times and slip past the edge of the glass.
    steep=.54*chop+.24*skim+.22*swell;
    float bow=.052*exp(-6.8*x*x);
    near+=crossing*(.012*swell+.006*chop+.002*skim+.018-bow);
    glint=.5+.5*cos(18.*x-1.58*phase+1.44*chop+.65*skim);
    surfaceY=mix(ceilingRay.y,level-cam.y*(farEdge-ceilingRay.y)/(farEdge-near),crossing);
  }
  float distanceUnder=near-ceilingRay.y;
  float exposure=smoothstep(0.,.078,P);
  float shortSide=min(uRegion.z,uRegion.w),aa=max(1./uRegion.w,.0005);
  vec2 plane=waterXZ(vec2(ceilingRay.x,surfaceY),cam,uRegion.z/uRegion.w);
  // Differentiate the tank's projection in depth. A wave at the back
  // occupies far fewer rows during the dive than it does on the open tray.
  float w=tankW(plane.y,cam);
  float projectedRows=uRegion.w*cam.y*(1.+tankK(cam))/(w*w);
  float edge=farEdge-ceilingRay.y;
  float farRim=aa+.012*crossing;
  float water=smoothstep(-farRim,farRim,edge);
  // From below the surface an upward look beyond the lip still sees
  // the underside, even above the top edge of the original projection.
  water=mix(water,1.,smoothstep(.78,.81,P));
  underwater=smoothstep(-.012-.015*crossing,.018+.023*crossing,distanceUnder)*smoothstep(.015,.37,cam.w);
  float throughUnder=exp(-max(0.,distanceUnder)*16.)*.22*(1.-smoothstep(.94,1.,cam.w));
  // The tank projection clamps outside the free surface. Bound its reflected
  // underside at both lips so no last row is stretched up the dry wall.
  float grazing=crossing*exp(7.*min(0.,distanceUnder));
  float ceiling=mix(chamber,1.,.54*grazing)*water*(1.-smoothstep(-.003-.028*crossing,.022+.057*crossing,distanceUnder));
  float below=smoothstep(.35,.655,P);
  vec2 impact=vec2(0.);
  if(water>.001 && below<1.)impact=(1.-below)*umImpactSlope(uv);
  surface=vec3(0);
  // In full immersion the silver underside below supplies the entire
  // ceiling. Those pixels can skip both darkroom samples and the upper
  // surface lighting that would otherwise be completely overwritten.
  bool silverCeiling=ceiling==1.;
  float reflected=0.;
  if(!silverCeiling && (underwater<.999 || throughUnder>.001)){
    // Beyond the tray the last of the red safelight cools to blue.
    vec3 dry=mix(sceneDarkroom(px),vec3(.052,.109,.161),.86*smoothstep(.13,.88,cam.w));
    if(water<=.001){
      surface=dry;
    }else{
      vec2 p=plane*vec2(clamp(uRegion.z/uRegion.w,.65,2.2),1.);
      vec2 swell=umSwell(p,phase,projectedRows);
      // A replayed impact perturbs the local normal and the transmitted ray.
      // Breaking its crest into small highlights prevents dark concentric rims.
      vec2 surfaceTilt=swell+impact;
      vec3 N=normalize(vec3(-surfaceTilt.x,1.,-surfaceTilt.y));
      vec3 V=normalize(vec3((.5-uv.x)*.47,.27+.42*plane.y,1.-.23*plane.y));
      vec3 refl=reflect(-V,N);
      float cosine=clamp(dot(V,N),0.,1.);
      float fresnel=.0204+.9796*pow(1.-cosine,5.);
      reflected=fresnel*(1.-ceiling);
      vec2 bend=swell*vec2(28.,-34.)+impact*vec2(164.,-144.);
      vec2 offset=bend*shortSide/800.*water*exposure;
      vec3 refracted=sceneDarkroom(px+offset);
      float farDistance=1.-plane.y;
      vec3 body=vec3(.042,.071,.113)+refracted*vec3(.46,.35,.39);
      body=mix(body,vec3(.126,.165,.209),.38*farDistance*farDistance);
      vec3 environment=umReflection(refl,plane,p,smoothstep(0.,1.,cam.w));
      vec3 top=mix(body,environment,fresnel)+environment*.088;
      float thread=.31+.69*noise(vec2(plane.x*35.,phase*.42));
      top*=1.-.116*exp(-abs(edge-.0039)/.0024);
      top+=vec3(.174,.139,.113)*exp(-abs(edge-.0014)/max(.00065,aa))*thread*(1.-crossing);
      surface=mix(dry,top,water*exposure);
    }
  }
  // See the plunging cores through the gaps in the reflection, then
  // through the underside of the crest before it clears the eye.
  float glance=mix(.22,.38,plane.y);
  glance+=entry*(.17+.23*chamber+.095*crossing)*(1.-.73*reflected);
  pigmentThrough=mix(glance*water,1.,underwater);
  vec2 light=(uv-vec2(.68,.72))*vec2(.95,.86);
  float transmission=exp(-1.45*dot(light,light));
  vec3 bath=mix(vec3(.235,.258,.267),vec3(.82,.79,.752),transmission);
  vec2 levelSlope=mix(slope,(uv-.5)*vec2(uRegion.z/uRegion.w,1.),1.-voyage);
  vec3 tray=umTrayLight(levelSlope,max(0.,distanceUnder),phase,chamber,P);
  vec3 deepWater=mix(tray,openWater,voyage)+pearls;
  bath=mix(bath,deepWater,mix(.80+.14*crossing,1.,chamber));
  float ceilingGlow=exp(-4.7*max(.03,distanceUnder));
  bath+=(1.-chamber)*vec3(.19,.049,.025)*ceilingGlow;
  if(ceiling>.001){
    // Look back through a curved film as the eye crosses it. Rays just
    // under the crest briefly catch the same highlights in reverse.
    vec2 lens=plane;
    lens.y-=crossing*max(0.,distanceUnder)*(1.38+.84*glint);
    lens+=vec2(uSwim[0].w*uRegion.w/uRegion.z,-.49*max(0.,uSwim[2].w));
    lens.y-=max(0.,-edge)/cam.y;
    vec3 mirror=umSilverSurface(lens,phase,uPrecipitationP,uRegion.z/uRegion.w,projectedRows,impact,below);
    surface=mix(surface,mirror,ceiling);
    bath=mix(bath,mirror,ceiling);
  }
  bath=mix(bath,surface,throughUnder);
  lip=exp(-abs(distanceUnder)/max(.0019+.004*crossing,aa))*smoothstep(.04,.51,cam.w)*(1.-.64*crossing);
  lip*=.13+.45*noise(vec2(uv.x*23.+.21*phase,phase*.27));
  if(crossing>0.){
    // Refraction is confined to the curved skin around the lens.
    // Sample the underlying ink along that ray. The silver window and
    // its much thinner secondary reflection ride the same moving crest.
    float aspect=uRegion.z/uRegion.w;
    float height=.028+.008*swell+.005*steep;
    float band=distanceUnder/height;
    float skin=crossing*exp(-.56*band*band);
    float shoulder=band-.26*steep;
    float bright=exp(-13.*shoulder*shoulder);
    float glimmer=exp(-57.*(shoulder+.72)*(shoulder+.72));
    float dark=exp(-3.9*(shoulder-.77)*(shoulder-.77));
    vec2 offset=vec2(.011*steep/aspect,.022*(.7*band-.36+.31*steep));
    refractUV+=skin*offset;
    float key=(.12+.88*glint*glint)*(.44+.56*noise(vec2(43.*uv.x,.52*phase)));
    vec3 flash=vec3(.40,.49,.50)*(bright+.35*glimmer);
    foreground+=skin*(key*flash+vec3(.023,.049,.057)-vec3(.12,.175,.178)*dark);
    foreground+=vec3(.066,.124,.125)*crossing*key*exp(-12.*abs(distanceUnder));
    float bubbles=smoothstep(.1,.55,cam.w)*(1.-smoothstep(.53,${CAMERA.end},P));
    foreground+=bubbles*(umWakeAir(uv,cam.w,distanceUnder,0.,aspect)
                        +umWakeAir(uv,cam.w,distanceUnder,1.,aspect));
  }
  return bath;
}
vec3 umOverPigment(vec3 col,vec2 uv,float pigmentThrough,float pigmentGrey,float focus,float entry){
  vec4 rear,front;umPigment(uv,pigmentThrough,rear,front);
 vec2 receiver=umReceiver(uv);
 // Keep each curl on its own side of the carving. Blur only the far
 // field in premultiplied colour, leaving the near film in focus.
 if(focus>0.){
  vec2 stepUv=1.32/vec2(textureSize(uFlow,0));
  vec2 a=vec2(.92,.38)*stepUv,b=vec2(-.38,.92)*stepUv;
  vec4 rim=texture(uFlow,uv+a)+texture(uFlow,uv-a)+texture(uFlow,uv+b)+texture(uFlow,uv-b);
  rear=mix(rear,.25*rim,.56*focus*(1.-front.a));
  // The carving screens the distant porcelain from the overhead window.
  // Feather the pool beyond the neck so the muzzle opens onto clear water.
  vec2 d=receiver-vec2(.425,.50);
  float milk=smoothstep(.35,.69,rear.g/max(.001,rear.a));
  rear*=1.-.15*milk*focus*exp(-dot(d*d,vec2(15.,5.)));
 }
 rear*=pigmentThrough;front*=pigmentThrough;
  vec4 piece=uInkPigmentOnly?vec4(0):texture(uTexA,receiver);
  // A returning filament seen through the upper surface shares the
  // attenuation of its cloud. The wet, opaque ridge stays on the surface.
  piece*=1.-entry*(1.-pigmentThrough)*(1.-smoothstep(.23,.73,piece.a));
  // Preserve the dark crowns through crossing white wakes. A thin wake
  // stays visible on the casting instead of washing out its first details.
  if(front.a>.001 && piece.a>.001){
   float milk=smoothstep(.35,.69,front.g/front.a);
   float carbon=(1.-smoothstep(.28,.59,piece.g/piece.a))*smoothstep(.04,.59,piece.a);
   front*=1.-.36*milk*carbon;
  }
  // The incident current and its first wet film pass through the same bath
  // color transform; separate grading cannot shift pixels at condensation.
  rear.rgb=mix(rear.rgb,vec3(dot(rear.rgb,vec3(.2126,.7152,.0722))),pigmentGrey);
  front.rgb=mix(front.rgb,vec3(dot(front.rgb,vec3(.2126,.7152,.0722))),pigmentGrey);
  // Fine relief catches the side window on exposed carbon as well as
  // ivory. Factor opacity back out for the light response, then restore
  // it so a translucent edge cannot brighten the water behind it.
  float luminance=dot(rear.rgb,vec3(.2126,.7152,.0722));
  umVisibleDye=(1.-piece.a)*(1.-front.a)*sqrt(max(0.,luminance*rear.a));
  col=rear.rgb+col*(1.-rear.a);
  col=mix(piece.rgb,vec3(dot(piece.rgb,vec3(.2126,.7152,.0722))),pigmentGrey)+col*(1.-piece.a);
  col=front.rgb+col*(1.-front.a);

  return col;
}
vec3 groundUnmix(vec2 q, vec2 px, float P) {
  vec2 S = uRegion.zw;
  if (P <= 0.0 || uIceReady < .5) return P < .5 ? sceneDarkroom(px) : sceneInk(px);
  vec2 uv = umLens(vec2(q.x / S.x, 1.0 - q.y / S.y));
  // Use the same ray on either side of a wet square's handoff.
  vec2 boardPx=uRegion.xy+(uInkLens.z>1.?vec2(uv.x,1.-uv.y)*S:q);
  if(P>=UM_CLEAR.y){
    vec4 board=uB3On>.5?umBoard(boardPx):vec4(0);
    return board.rgb+sceneInk(px)*(1.-board.a);
  }
  vec3 surface,foreground;
  float underwater,pigmentThrough,lip;
  vec2 refractUV;
  vec3 ray=umWaterRay(uv);
  float entry=1.-smoothstep(.57,${CAMERA.end},P);
  vec3 bath=umFill(uv,ray,px,P,entry,surface,underwater,pigmentThrough,lip,foreground,refractUV);
  vec3 col=mix(surface,bath,underwater);
  float immersion=inkWaterImmersion(P);
  vec3 bedRay;
  vec2 landing=vec2(0.,1.);
  if(P>UM_CLEAR.x){
    bedRay=umRay(boardPx);
    landing=umLanding(P);
    if(P>UM_DROP&&P<UM_STILL&&uB3On>.5)boardPx=umLandingPx(bedRay,landing.x);
    col=umSeabed(col,uv,px,bedRay,landing,P,1.-immersion);
  }
  // The overhead softbox is to the left, matching the key on the ink.
  // Dense columns interrupt its scattered light. Transparent curls cast a
  // correspondingly lighter shadow on the water immediately below them.
  if(P>.52 && P<.95){
    float on=smoothstep(.52,.585,P)*(1.-smoothstep(.86,.95,P))*underwater;
    // The softly filtered window shadow was integrated over the actual
    // pigment. Fresh tips only interrupt a short path through clear water.
    float lit=1.-.86*texture(uTexB,uv).r;
    float beams=.62+.38*noise(vec2(uv.x*7.+uv.y*1.5,.04*T+P*3.));
    col*=1.-.22*on*(1.-lit);
    col+=vec3(.032,.055,.058)*on*lit*beams*smoothstep(-.1,.85,uv.y);
  }
  // The first carbon fold crosses a shaft from the left-hand skylight.
  // A soft pool behind the neck silhouettes the carving. Let the other
  // swirls recede into blue water while the camera follows this one.
  float closeUp=smoothstep(1.32,2.41,uInkLens.z)*(1.-smoothstep(.812,.841,P));
  float veil=0.;
  if(closeUp>0.){
    vec2 ray=uv-umLens(vec2(.505,.56));
    ray.x+=.17*ray.y;
    vec2 d=ray*vec2(1.,min(2.,S.y/S.x));
    float key=exp(-dot(d*d,vec2(61.,22.)));
    col+=closeUp*key*vec3(.128,.198,.212);
    veil=closeUp*smoothstep(.056,.32,length(d));
  }
  // The same underwater grading travels with a surface through docking.
  float pigmentGrey=P>UM_CLEAR.x?.13*immersion:mix(.85,.13,immersion);
  if (P>=${TILE_FIRST_OUTLINE.toFixed(8)} && uB3On>.5) {
    vec4 board=umAssembledBoard(boardPx,P,landing.x+landing.y);
    if(P>UM_CLEAR.x && board.a>.001){
      float light=umBoardSun(boardPx,P)*immersion;
      board.rgb+=light*(board.a*vec3(.034,.059,.065)+board.rgb*vec3(.085,.128,.142));
    }
    float grey=dot(board.rgb,vec3(.2126,.7152,.0722));
    col=mix(board.rgb,vec3(grey),pigmentGrey)+col*(1.-board.a);
    if(P>UM_HIT)col=umSediment(col,bedRay,boardPx,landing.y,P);
  }
  if(entry>0. && P>.22){
    // While looking through the surface, the incoming column cuts a
    // short shadow across the bath. Follow its silhouette until the
    // deeper, integrated water shadow takes over below the crest.
    vec2 offset=vec2(-.010*S.y/S.x,.022);
    float shade=.62*texture(uFlow,uv+.52*offset).a+.38*texture(uFlow,uv+offset).a;
    col*=1.-.21*shade*entry*smoothstep(.22,.39,P)*pigmentThrough;
  }
  col=umOverPigment(col,refractUV,pigmentThrough,pigmentGrey,closeUp*smoothstep(.706,.778,P),entry);
  col=mix(col,col*vec3(.66,.71,.76)+vec3(.009,.024,.035),veil);
  umVisibleDye*=1.-.34*veil;
  if(P>.55 && P<.99){
    float tide=.81*P+.0039*T;
    col+=umPearls(ray.xy/max(.20,ray.z),P,.666,11.8,tide)*(.33+1.30*max(0.,uSwim[2].w));
  }
  col+=foreground;
  vec3 lipColour=vec3(.47,.40,.319);
  if(uInkWaterCache==1)return col+lipColour*lip;
  if(uInkDetail)col+=umVisibleDye*umFineLight(uv,uRegion.zw*max(1.,uDpr)*uInkLens.z);

  if(!uPrintAir && uPrecipitationP>0. && uPrecipitationP<.68){
    vec4 air=texture(uInkAir,uv);
    col=air.rgb+col*(1.-air.a);
  }
  // A short blue path in front of the whole set. As the bed comes
  // into focus, light from the sand warms the undersides of the pieces.
  float submerged=smoothstep(.98,1.065,P)*underwater*immersion;
  float depth=tankDescent(P);
  vec3 tint=mix(vec3(.704,.854,.895),vec3(.924,.963,.982),depth);
  col=mix(col,col*tint+vec3(.012,.047,.063)*(1.-.72*depth),submerged);
  return col+lipColour*lip;
}

// ---- A click into Chess (opens.js) -------------------------------------------------------------------
// The same story at the click, in two and a half seconds: black and white ink bloom out from it over the
// old page as one front rolling up into mushroom pairs (glsl/plume.js pmcBack), over lit water; as the
// bloom covers the screen, the same board the scroll builds cures in where it stands (its squares from the
// middle, then each piece from its foot); the water clears to Chess's world. On the new page (umClickReveal)
// the board soaks into it, from its middle out. E: the cover's clock (0 … 1.04); a: how much it covers.
vec4 umClickLook(vec2 px, vec2 O, float far, float E, float relax) {
  float front = far * (.04 + 1.02 * smoothstep(0.0, .5, E));
  vec2 X = pmcBack(px, O, front, E);
  float rX = length(X - O), dye = smoothstep(front + 5.0, front - 5.0, rX);
  float a = max(dye, smoothstep(.55, .8, E));
  vec2 wq = (X - O) * .0045;
  wq += (vec2(fbm3(wq * 1.6 + 2.0), fbm3(wq * 1.6 + 7.3)) - .5) * 1.6;
  float white = smoothstep(.42, .58, fbm3(wq + 11.0)), billow = smoothstep(.3, .75, fbm3(wq * 1.8 + 4.0));
  float dens = dye * ((.25 + .9 * billow) * (.45 + .55 * smoothstep(.1, 1.0, rX / max(front, 1.0))) + 1.3 * exp(-pow((rX - front * .94) / (front * .05 + 3.0), 2.0)));
  // The ink diffuses, then lets go of the board's place.
  dens *= 1.0 - .75 * smoothstep(.5, .85, E);
  float m = min(R.x, R.y), clear = smoothstep(.82, 1.04, E);
  vec3 col = pmWater((px - R * .5) / m, R * .5 / m, 1.0);
  float B = dens * (1.0 - white) * 2.0, W = dens * white * 1.8;
  col *= exp(-B * vec3(1.08, 1.0, .82));
  col = mix(col, PM_INK * .5, (1.0 - exp(-1.4 * B)) * .55);
  col = mix(col, PM_PEARL, 1.0 - exp(-W));
  col = mix(col, sceneOf(1, px), clear);
  if (uB3On > .5) {
    vec2 uv = vec2(px.x / R.x, 1.0 - px.y / R.y);
    // (the cure on the scroll's own clock, from its start to its end)
    float P = mix(UM_SQUARES.x - .01, UM_HARDEN.y, smoothstep(.45, 1.0, E));
    col = umCure(col, px, px, uv, P, clear);
    // On the new page: the board soaks in, from its middle out, and is gone.
    vec2 bc = uB3Box.xy + .5 * uB3Box.zw;
    float r = length((px - bc) / uB3Box.zw), go = smoothstep(r * .6, r * .6 + .4, relax);
    col = mix(col, sceneOf(1, px), go);
  }
  return vec4(col, a);
}
vec4 umClickCover(vec2 px, vec2 O, float far, float E) { vec4 l = umClickLook(px, O, far, E, 0.0); return vec4(l.rgb * l.a, l.a); }
vec3 umClickReveal(vec2 px, vec2 O, float far, float e) { return umClickLook(px, O, far, 1.04, e).rgb; }
`;
