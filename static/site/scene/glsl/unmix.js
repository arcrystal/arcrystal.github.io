import { INK_FINE_LIGHT } from './ink-pigment-resolve.js';
import { UNMIX, SLOTS } from '../unmix-plan.js';
import { CAMERA, TANK_GLSL, DRAIN, PLUMES } from '../ink-tank.js';
import { MARGIN, BOARD } from '../staunton.js';
import { FRONT } from '../ink-drain.js';
import { TILE_SCHEDULES, TILE_FIRST_OUTLINE, TILE_LAST_DOCK } from '../ink-tiles-plan.js';
import { PIECE_ENV } from './board3d.js';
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
// inside the wall, then let the rising daylight replace it before the drain.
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
// Transmission samples the world under the tank at the displaced ray. On
// the return journey this includes the actual wood, moving pieces and paper.
// Under water (wet) the board and the pieces keep the bath's grey, as the print does in the tray; out of
// it they have their colour.
vec4 umAssembledBoard(vec2 px,float P);
vec3 umSubstrate(vec2 px,vec2 uv,float P,float reveal,bool wet){
  if(reveal<=0.)return sceneDarkroom(px);
  vec3 col=sceneInk(px);
  float grey=wet?.85:0.;
  if(uB3On>.5){
    vec2 boardPx=uRegion.xy+vec2(uv.x,1.-uv.y)*uRegion.zw;
    vec4 board=umAssembledBoard(boardPx,P);
    col=mix(board.rgb,vec3(dot(board.rgb,vec3(.2126,.7152,.0722))),grey)+col*(1.-board.a);
  }
  vec4 piece=texture(uTexA,uv);
  col=mix(piece.rgb,vec3(dot(piece.rgb,vec3(.2126,.7152,.0722))),grey)+col*(1.-piece.a);
  if(reveal<1.)col=mix(sceneDarkroom(px),col,reveal);
  return col;
}
// ---- The return (ink-drain.js) ------------------------------------------------------------------------
// The room brightens as the surface recedes across the board. Below the far contact line the
// pieces reflect the water. Above it they carry the last sheen of the darkroom's safelight.
${PIECE_ENV}
uniform sampler2D uB3Geo; // what each pixel of the board's picture sees: world y (R) and z (G) (board3d.js, unit 13)
uniform vec3 uB3Eye;      // the board camera's eye (staunton.js frameCamera at the box's proportion)
uniform vec4 uDrain;      // the falling plane's height over the board's world and its tilt; the lights (fill, highlights)
const vec3 UM_FWD = vec3(0.0, ${f(-Math.sin(0.9))}, ${f(-Math.cos(0.9))}), UM_UP = vec3(0.0, ${f(Math.cos(0.9))}, ${f(-Math.sin(0.9))});
const float UM_TAN = ${f(Math.tan(0.21))}, UM_SLAB = ${f(BOARD.slab)}, UM_FRONT = ${f(FRONT)};
const vec2 UM_LAST = ${v2(DRAIN.last)};
// The dry page under the safelight, and the Chess world seen through the water: dim and warm as the
// darkroom's floor was under the same lamp; neutral once the lights are on.
const vec3 UM_SAFE = vec3(.93, .79, .73);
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
// The underside reflects grazing daylight. Ripples spread from the same
// sixteen tank positions that feed the columns, in surface coordinates.
const vec3 umInlets[16]=vec3[16](${PLUMES.map(s=>'vec3('+[s.x,s.z,s.hit].map(f).join(',')+')').join(',')});
vec3 umSilverSurface(vec2 plane,float phase,float P,float aspect,float rows){
 vec2 p=plane*vec2(aspect,1.);
 // Crossed travelling waves wrinkle the underside in two directions. The
 // gradient of their height field tilts each reflected patch of daylight.
 float t=.38*phase;
 vec2 drift=vec2(.035,-.021)*t;
 float roll=6.28318*noise(p*4.1+drift);
 float a=dot(p,vec2(36.,17.))+1.78*sin(roll)+t;
 float b=dot(p,vec2(-21.,32.))+2.3*cos(roll+.43)-.81*t;
 vec2 slope=umSwell(p,phase,rows)*1.23+vec2(.069,.033)*cos(a)+vec2(-.041,.063)*cos(b);
 float resolved=smoothstep(48.,160.,rows);
 for(int i=0;i<16;i++){
  vec2 delta=(plane-umInlets[i].xy)*vec2(aspect,1.);
  float radius2=dot(delta,delta);
  if(radius2<.18*.18 && P>umInlets[i].z){
   float d=sqrt(radius2);
   float envelope=(1.-smoothstep(.018,.18,d))*smoothstep(0.,.018,P-umInlets[i].z);
   slope+=delta/max(.004,d)*(.056*resolved*envelope*cos(155.*d-phase*1.3+float(i)));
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
// A wet seam briefly lights its neighbours. The last crest catches
// the key and sends a grazing reflection down the grain of the board.
vec4 umWetCell(vec4 color,vec2 pos,float P,float dock){
  vec2 local=fract(pos+4.)-.5;
  float edge=.5-max(abs(local.x),abs(local.y));
  float wave=exp(-abs(length(local)-(P-dock)*32.)*15.);
  float lip=exp(-edge*30.)*(1.-smoothstep(0.,.036,P-dock));
  float ray=pos.y+.34*pos.x+3.8-155.*(P-1.095);
  float sweep=exp(-abs(ray)*3.6)*smoothstep(1.088,1.113,P);
  color.rgb+=color.a*vec3(.78,.946,1.)*(.085*wave+.165*lip+.14*sweep);
  return color;
}
float umRimArrival(ivec2 square,float rim,float P){
  ivec2 cell=clamp(square,ivec2(0),ivec2(7));
  float along=smoothstep(0.,1.25,rim);
  // The adjoining frame and cast shadow spread out of the seated edge.
  return smoothstep(.011*along,.011*along+.012,P-UM_OUTLINE[8*cell.y+cell.x]);
}
vec4 umAssembledBoard(vec2 px,float P){
  if(P<${TILE_FIRST_OUTLINE.toFixed(8)})return vec4(0);
  vec4 color=umBoard(px);
  if(P>=1.168||color.a<.001)return color;
  vec3 ray=umRay(px);
  vec2 seen=umSeen(px,ray);
  // A landed figure can project across a neighbouring square still in flight.
  if(seen.x>.004)return color;
  float distance=(seen.y-uB3Eye.z)/min(-.00001,ray.z);
  vec2 b=(uB3Eye+distance*ray).xz;
  ivec2 square=clamp(ivec2(floor(b+4.)),ivec2(0),ivec2(7));
  float dock=UM_DOCK[8*square.y+square.x];
  float rim=max(abs(b.x),abs(b.y))-4.;
  if(rim<=0.)return P<dock?vec4(0):umWetCell(color,b,P,dock);
  // Blend neighboring edge cells over the frame: their fronts meet as
  // curved wet seams, including where two sides round the same corner.
  vec2 coord=clamp(b+3.5,vec2(0.),vec2(7.));
  ivec2 base=ivec2(floor(coord));vec2 w=smoothstep(vec2(0.),vec2(1.),fract(coord));
  float farRow=mix(umRimArrival(base,rim,P),umRimArrival(base+ivec2(1,0),rim,P),w.x);
  float nearRow=mix(umRimArrival(base+ivec2(0,1),rim,P),umRimArrival(base+ivec2(1,1),rim,P),w.x);
  return color*mix(farRow,nearRow,w.y);
}
// Two views of one free surface. The near meniscus separates the bath from
// the reflecting plane; the far wall separates that plane from the dry world.
vec3 umFill(vec2 uv,vec2 px,float P,bool returning,out vec3 surface,out float underwater,
            out float pigmentThrough,out float lip){
  vec4 cam=waterCamera(P);
  // Allow the assembling board to enter transmitted rays while the camera
  // is still underwater. The meniscus then crosses a continuous substrate.
  float reveal=smoothstep(UM_CLEAR.x-.055,UM_CLEAR.x,P);
  // Accumulated camera travel keeps each crest continuous through immersion and drainage.
  float travel=returning?2.*${CAMERA.below[0]}-cam.x:cam.x;
  float phase=16.*min(P,${CAMERA.start})+3.1*(travel-${CAMERA.above[0]})+.23*T;
  float near=umNear(uv,cam,phase),farEdge=umBack(uv,cam,phase),distanceUnder=near-uv.y;
  // The lights: the fill, and the highlights a beat ahead of it (ink-drain.js LIGHTS).
  float fill=returning?uDrain.z:0.,highlights=returning?uDrain.w:0.;
  // The water comes in as an exposure at the start, and goes out as one at the end.
  float exposure=smoothstep(0.,.078,P)*(1.-smoothstep(UM_LAST.x,UM_LAST.y,P));
  float shortSide=min(uRegion.z,uRegion.w),aa=max(1./uRegion.w,.0005);
  vec2 plane=waterXZ(uv,cam,uRegion.z/uRegion.w);
  // Differentiate the tank's projection in depth. A wave at the back
  // occupies far fewer rows during the dive than it does on the open tray.
  float w=tankW(plane.y,cam);
  float projectedRows=uRegion.w*cam.y*(1.+tankK(cam))/(w*w);
  // Where the water stands: below the far contact line, and (returning) where the falling plane is still
  // over what this pixel sees (ink-drain.js): crowns, then bodies, then the board come out of it ahead of
  // the line. One signed distance (uv, > 0 in the water) for the edge and its lines; on the page the far
  // line alone, so the two never double. (Taken here, in uniform control flow, for its derivatives.)
  float edge=farEdge-uv.y,depth=1e3,shallow=1.,lineAt=1.;
  bool object=false;
  if(returning){
    vec3 ray=umRay(px);
    vec2 seen=umSeen(px,ray);
    // Water over an open cell still reaches the page beneath the board.
    if(P<${TILE_LAST_DOCK.toFixed(8)} && abs(seen.x)<.004){
      vec2 top=(uB3Eye-ray*(uB3Eye.y/ray.y)).xz+4.;
      if(all(greaterThanEqual(top,vec2(0.))) && all(lessThan(top,vec2(8.)))){
        ivec2 cell=ivec2(top);
        if(P<UM_OUTLINE[8*cell.y+cell.x])
          seen=(uB3Eye+ray*((-UM_SLAB-uB3Eye.y)/ray.y)).yz;
      }
    }
    depth=uDrain.x+uDrain.y*(seen.y-UM_FRONT)-seen.x;
    float slope=length(vec2(dFdx(depth),dFdy(depth))),rows=length(vec2(dFdx(uv.y),dFdy(uv.y)));
    object=seen.x>-UM_SLAB+.004;
    // (Close above the near meniscus the camera is at the glass: the water stands there, whatever is under it.)
    float glass=1.-smoothstep(.0,.03,uv.y-near);
    float planeEdge=depth/max(slope,1e-5)*rows;
    // Preserve the negative distance on uncovered crowns. Clamping to zero
    // would leave them half submerged and covered by the contact highlight.
    if(object)edge=min(edge,mix(planeEdge,max(planeEdge,.01),glass));
    // Only where the depth is smooth across the pixel does its zero line get the contact line; across a
    // silhouette it is a plain step.
    lineAt=object?1.-smoothstep(.025,.07,fwidth(depth)):1.;
    // Under a thin film the world shows almost as it is, and bends little.
    shallow=object?1.-exp(-max(depth,0.)/.3):1.;
  }
  float water=smoothstep(-aa,aa,edge);
  underwater=smoothstep(-.012,.018,distanceUnder)*smoothstep(.015,.37,cam.w);
  float throughUnder=exp(-max(0.,distanceUnder)*16.)*.22*(1.-smoothstep(.94,1.,cam.w));
  float chamber=inkWaterImmersion(P);
  // The tank projection clamps outside the free surface. Bound its reflected
  // underside at both lips so no last row is stretched up the dry wall.
  float ceiling=chamber*water*(1.-smoothstep(-.003,.022,distanceUnder));
  surface=vec3(0);
  // In full immersion the silver underside below supplies the entire
  // ceiling. Those pixels can skip both darkroom samples and the upper
  // surface lighting that would otherwise be completely overwritten.
  bool silverCeiling=ceiling==1.;
  if(!silverCeiling && (underwater<.999 || throughUnder>.001)){
    // Above the far contact line, the dry world: the darkroom; on the way back, Chess's, its page under
    // the safelight until the lights come on, a dark wet line along the water's edge.
    float distanceToWall=edge;
    vec3 dry=umSubstrate(px,uv,P,reveal,false);
    if(returning){
      // Just uncovered, it is still wet: darker, a fading sheen of the white room, the drying front ragged
      // (fixed to what it lies on); and a dark wet line along the water's edge.
      float above=object?-depth:-distanceToWall*6.;
      float wet=exp(-max(above,0.)/.35)*(.75+.25*noise(px*.045+vec2(0.,depth*7.)))*exposure;
      dry*=mix(UM_SAFE,vec3(1.),fill)*(1.-.117*wet)*(1.-.14*lineAt*exp(-abs(distanceToWall+.0012)/max(aa,.0006))*exposure);
      dry+=vec3(.032,.030,.025)*wet*noise(px*vec2(.014,.092))*fill;
    }else{
      // Haze over the far end cools the last of the red safelight.
      dry=mix(dry,vec3(.052,.109,.161),.86*smoothstep(.13,.88,cam.w));
    }
    if(water<=.001){
      surface=dry;
    }else{
      vec4 waves=texture(uReach,uv);
      vec2 impact=vec2(waves.r-waves.g,waves.b-waves.a);
      vec2 p=plane*vec2(clamp(uRegion.z/uRegion.w,.65,2.2),1.);
      vec2 swell=umSwell(p,phase,projectedRows);
      // A replayed impact perturbs the local normal and the transmitted ray.
      // Breaking its crest into small highlights prevents dark concentric rims.
      vec2 slope=swell+vec2(.27,.31)*impact;
      vec3 N=normalize(vec3(-slope.x,1.,-slope.y));
      vec3 V=normalize(vec3((.5-uv.x)*.47,.27+.42*plane.y,1.-.23*plane.y));
      vec3 refl=reflect(-V,N);
      float cosine=clamp(dot(V,N),0.,1.);
      float fresnel=.0204+.9796*pow(1.-cosine,5.);
      vec2 bend=swell*vec2(28.,-34.)+impact*vec2(62.,-52.);
      // Soften the most violent refraction around emerging crowns. A
      // trough cannot pull a distant square across a piece's silhouette.
      bend*=mix(1.,inversesqrt(3.8+.235*dot(bend,bend)),reveal);
      vec2 offset=bend*shortSide/800.*water*exposure*shallow;
      vec3 refracted=umSubstrate(px+offset,uv+offset*vec2(1.,-1.)/uRegion.zw,P,reveal,true);
      float farDistance=1.-plane.y;
      vec3 body=vec3(.042,.071,.113)+refracted*vec3(.46,.35,.39);
      body=mix(body,vec3(.126,.165,.209),.38*farDistance*farDistance);
      // The submerged squares and pieces receive the tank's overhead light.
      // Keep their transmitted contrast as the camera catches the reflection.
      vec3 transmission=mix(vec3(.53,.62,.68),vec3(.84,.871,.895),fill);
      // At the near lip the backlit paper warms both sides of the line.
      float nearLight=smoothstep(.48,1.,plane.y)*smoothstep(.03,.42,cam.w);
      transmission=mix(transmission,vec3(.801,.782,.763),.76*nearLight);
      vec3 wetBoard=refracted*transmission+vec3(.019,.032,.042);
      body=mix(body,wetBoard,reveal);
      vec3 environment=umReflection(refl,plane,p,max(smoothstep(0.,1.,cam.w),reveal));
      vec3 top=mix(body,environment,fresnel)+environment*mix(.088,.026,reveal);
      // At zero thickness the film inherits the colour of the dry object.
      // The contact line catches a slender, interrupted thread of ivory.
      if(returning && object)top=mix(dry,top,shallow);
      float thread=.31+.69*noise(vec2(plane.x*35.,phase*.42));
      top*=1.-.116*lineAt*exp(-abs(distanceToWall-.0025)/.0024);
      top+=mix(vec3(.174,.139,.113),vec3(.186,.179,.158),highlights)*lineAt*exp(-abs(distanceToWall-.0009)/max(.00065,aa))*thread;
      surface=mix(dry,top,water*exposure);
    }
  }
  // Keep most of the plunging pigment behind the reflecting water. When the
  // near lip moves overhead the same folded and dispersed ink becomes visible.
  float glance=mix(.22,.38,plane.y);
  pigmentThrough=mix(glance*water,1.,underwater);
  vec2 light=(uv-vec2(.68,.72))*vec2(.95,.86);
  float transmission=exp(-1.45*dot(light,light));
  vec3 bath=mix(vec3(.235,.258,.267),vec3(.82,.79,.752),transmission);
  // The immersed chamber has depth: a broad rear softbox silhouettes carbon,
  // while the cooler unlit water gives the ivory folds room to remain visible.
  // Its exposure follows the camera immersion, not a second pigment fade.
  float depthUnder=max(0.,distanceUnder);
  // The two soft pools follow the knight files inward. The cool key
  // silhouettes carbon and falls off before it reaches the ivory rank.
  float gather=smoothstep(.685,.986,P);
  float track=uv.x-.5;
  float overhead=exp(-3.6*depthUnder);
  float rays=uv.x*6.1+depthUnder*.71+sin(uv.x*12.3+phase*.085)*.26;
  float shafts=pow(.5+.5*cos(5.5*rays+1.24*sin(9.2*rays)),4.);
  float beam=track+.18*(uv.y-.49);
  float path=abs(beam)-.29*(1.-gather);
  float caustic=sin(beam*47.+.64*sin(52.*beam+phase*.54)-1.3*depthUnder);
  float fan=exp(-path*path*31.)*(.86+.090*caustic+.11*shafts);
  float rake=exp(-2.1*depthUnder);
  vec3 deepWater=mix(vec3(.029,.097,.160),vec3(.18,.377,.438),overhead);
  deepWater+=vec3(.067,.135,.138)*shafts*rake;
  deepWater+=vec3(.14,.285,.28)*fan*rake;
  float room=exp(-4.8*track*track-6.*(uv.y-.55)*(uv.y-.55));
  deepWater+=vec3(.015,.105,.093)*room;
  // Tiny airborne bubbles left by the falling ink. Advect the sampling
  // plane so each point keeps its size and trajectory on reverse scroll.
  if(chamber>.002){
    float drift=.023*phase+1.45*P;
    vec2 field=uv*uRegion.zw/shortSide;
    field.x+=.033*sin(4.1*field.y+drift)+.052*gather*track;
    field.y-=drift;
    field*=17.;
    vec2 cell=floor(field);
    float seed=hash(cell);
    vec2 center=.19+.62*vec2(seed,hash(cell+16.3));
    float r=length(fract(field)-center);
    float size=.019+.012*seed;
    float bead=exp(-r*r/(size*size))+.11*exp(-r*r*122.);
    float sparkle=smoothstep(.64,1.,seed)*(.38+.62*fan)*(.73+.27*caustic);
    deepWater+=vec3(.59,.84,.86)*sparkle*bead*chamber;
  }
  // Dusk lifts as the centre files interlock. Leave enough blue behind
  // the last ivory pieces for their edges to read until the set is down.
  float exposureUnder=mix(.80,1.,chamber)*(1.-smoothstep(.974,1.121,P));
  bath=mix(bath,deepWater,exposureUnder);
  float ceilingGlow=exp(-4.7*max(.03,distanceUnder));
  bath+=(1.-chamber)*mix(vec3(.19,.049,.025),vec3(.19,.186,.18),highlights)*ceilingGlow;
  if(ceiling>.001){
    vec3 mirror=umSilverSurface(plane,phase,uPrecipitationP,uRegion.z/uRegion.w,projectedRows);
    surface=mix(surface,mirror,ceiling);
    bath=mix(bath,mirror,ceiling);
  }
  bath=mix(bath,surface,throughUnder);
  lip=exp(-abs(distanceUnder)/max(.0019,aa))*smoothstep(.04,.51,cam.w);
  lip*=.13+.45*noise(vec2(uv.x*23.+.21*phase,phase*.27));
  return bath;
}
vec3 umOverPigment(vec3 col,vec2 uv,float pigmentThrough,float pigmentGrey){
  vec4 rear,front;umPigment(uv,pigmentThrough,rear,front);
  rear*=pigmentThrough;front*=pigmentThrough;
  vec4 piece=uInkPigmentOnly?vec4(0):texture(uTexA,uv);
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
  bool returning=P>=UM_CLEAR.x;
  vec3 surface;
  float underwater,pigmentThrough,lip;
  vec3 bath=umFill(uv,px,P,returning,surface,underwater,pigmentThrough,lip);
  vec3 lipColour=mix(vec3(.47,.40,.319),vec3(.342,.328,.283),returning?uDrain.w:0.);
  if(returning && underwater<=.001)return surface+lipColour*lip;
  // Keep the wet board and the last flying figures on the underwater side
  // of the meniscus. On the free surface the same figures are seen in
  // refracted light. In dry air their full colour comes straight through.
  vec3 col=returning?bath:mix(surface,bath,underwater);
  if(returning)pigmentThrough=1.;
  // The overhead softbox is to the left, matching the key on the ink.
  // Dense columns interrupt its scattered light. Transparent curls cast a
  // correspondingly lighter shadow on the water immediately below them.
  if(P>.52 && P<.95){
    float on=smoothstep(.52,.585,P)*(1.-smoothstep(.86,.95,P))*underwater;
    // The softly filtered window shadow was integrated over the actual
    // pigment. Fresh tips only interrupt a short path through clear water.
    float lit=1.-.86*texture(uTexB,uv).r;
    float beams=.62+.38*noise(vec2(uv.x*7.+uv.y*1.5,.04*T+P*3.));
    col*=1.-.15*on*(1.-lit);
    col+=vec3(.047,.081,.088)*on*lit*beams*smoothstep(-.1,.85,uv.y);
  }
  // The same underwater grading travels with a surface through docking.
  float pigmentGrey=mix(.85,.13,inkWaterImmersion(P));
  if (P>=${TILE_FIRST_OUTLINE.toFixed(8)} && uB3On>.5) {
    vec4 board=umAssembledBoard(uRegion.xy+q,P);
    float grey=dot(board.rgb,vec3(.2126,.7152,.0722));
    col=mix(board.rgb,vec3(grey),pigmentGrey)+col*(1.-board.a);
  }
  col=umOverPigment(col,uv,pigmentThrough,pigmentGrey);
  if(uInkWaterCache==1)return col+lipColour*lip;
  if(uInkDetail)col+=umVisibleDye*umFineLight(uv,uRegion.zw*max(1.,uDpr)*uInkLens.z);

  if(!uPrintAir && uPrecipitationP>0. && uPrecipitationP<.68){
    vec4 air=texture(uInkAir,uv);
    col=air.rgb+col*(1.-air.a);
  }
  if(returning)col=mix(surface,col,underwater);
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
