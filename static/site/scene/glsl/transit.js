// Transit grounds (mode 8): what lies under a seam's flying units. Wherever a point is at rest it is
// its live world, drawn exactly as the band beside it, so the strip has no edges. Only what moves
// or has been torn open reads the half-resolution snapshots (uTexA above, uTexB below). q is the
// point in the strip (CSS px, y down), px the same point on screen (for the worlds), F the front.
import { SHOCK } from './vortex-release.js';
import { FORMATION } from './vortex-formation.js';
export const TRANSIT = SHOCK + FORMATION + /* glsl */ `
vec2 tUV(vec2 q) { return vec2(q.x / uRegion.z, 1.0 - q.y / uRegion.w); }
vec3 texA(vec2 q) { return texture(uTexA, tUV(q)).rgb; }
vec3 texB(vec2 q) { return texture(uTexB, tUV(q)).rgb; }

// Each seam is told apart by its process (flight.js, reach.js): a vortex for Science, crystal
// condensation for Racing, the mountains rising for Outdoors, circles of confusion for Photography, ink
// finding order for Chess. P = transitP(p); uH is p itself.

// About Me → Science. The two spirals meet as the wind gathers the page into cubes
// from the foot of the screen. It throws the pieces down and out to build
// Science from the bottom corners, upward and inward (lerp.js vortexPlan, in uReach, a texel a cell:
// when its own cube leaves, when the cube bound for it lands). A cell is paper until its cube leaves,
// then an empty socket in the paper until its new cube lands. The wind curls
// around a star and its expanding light opens the sky from the inside out.
// The paper is scored just ahead of the incoming wind. A lifted tile
// exposes the dark interior of its socket, with a sliver of sky at depth.
// The original ground remains available without the optional depth pass.
vec3 stormGround(vec2 q, vec2 px, float P, vec4 plan) {
  vec2 S = uRegion.zw;
  vec2 xy = fract(q / uGrid.zw);
  vec2 inner = min(xy, 1.0-xy) * uGrid.zw;
  float edge = min(inner.x,inner.y);
  float bevel = 1.0-smoothstep(.15,1.25,edge);
  float lip = (xy.y<.5 && inner.y<inner.x || xy.x<.5 && inner.x<inner.y) ? 1.0 : -1.0;
  float lift = P-plan.y, land = P-plan.z;
  vec2 band = stormBand(P,S);
  vec3 col;
  if (land >= 0.) {
    // Each landed face holds a piece of frosted sky. The collapsing
    // wind draws a reflection inward across the glass. The star then
    // sends focus back across the same tiles, erasing their seams.
    float d = waveDepth(q);
    vec2 centre=q+(.5-xy)*uGrid.zw;
    float cellDepth=waveDepth(centre);
    float sh=skyFocus(mix(d,cellDepth,.61));
    vec3 shell = lightEcho(q,d);
    // Evaluate the live sky in one branch throughout the reveal. Keep
    // neighbouring pixels in the derivative group for chrome edge coverage.
    vec3 live = sh>.37 ? sceneCosmos(px) : vec3(0.);
    if (sh >= 1.) return live+shell;
    vec2 seed=hash2(floor(q/uGrid.zw)+37.6);
    vec2 rel=centre-uStorm.xy;
    vec2 plane=wavePlane(rel);
    float reach=length(plane)/length(S);
    float fold=diskFold(P);
    float drawIn=glassFold(reach,P);
    float inflow=exp(-abs(drawIn)*20.)*smoothstep(.63,.74,P)*(1.-smoothstep(.90,.96,P));
    float pressure=exp(-abs(cellDepth+.038)*13.)*smoothstep(.0,.10,uStorm.z/uStorm.w);
    float seal=smoothstep(.0,.009,land);
    float seat=exp(-32.*land)*seal;
    float charge=seat+.55*inflow+.87*pressure;
    float pull=seal*fold*(1.-smoothstep(-.19,.035,d));
    // Refract within each facet and rotate its sample about the star.
    // Resolve onto the exact live coordinates behind the pressure front.
    vec2 bend=rel*(.046*pull-.096*pressure)+vec2(-rel.y,rel.x)*(.141*pull+.047*pressure);
    vec2 lens=q+(bend+uGrid.zw*((seed-.5)*(.76+charge)+(.5-xy)*.43)*seal)*(1.-sh);
    float blur=(1.-sh)*(1.-.22*pull-.24*pressure);
    vec3 behind=vortexBlur(uTexB,lens,S,blur);
    float gleam=.5+.5*cos(atan(plane.y,plane.x+.001)*2.+reach*23.-P*26.-T*1.4);
    float facet=.5+dot(xy-.5,normalize(rel+.001))*.68;
    float glass=(.21+.36*fold+charge)*seal;
    float spark=pow(seed.x,6.);
    vec3 tint=mix(vec3(.085,.61,.93),vec3(1.,.53,.14),gleam*gleam);
    col=behind*(1.+glass*(.23*(seed.y-.5)+.26*(facet-.5)-.39*bevel));
    col+=tint*glass*(.017+.026*facet+.053*bevel*(1.-lip))*(.54+.78*seed.x);
    col+=tint*charge*seal*(.32+.68*gleam)*(.065+bevel*.28+spark*.19);
    float ring=abs(length(xy-.5)-land*17.);
    col+=vec3(1.,.60,.22)*spark*seat*.46*exp(-82.*ring*ring);
    if (P>.3) col+=cosmosStars(px)*.30*smoothstep(.3,.745,P)*(1.-sh);
    col=mix(col,live,smoothstep(.41,1.,sh))+shell;
  } else {
    vec3 paper = sceneHouse(px);
    // Pressure from the mouth of the vortex travels out along two bowed
    // creases. The grid catches this light before the individual cuts.
    float wing=2.*q.x/S.x-1.;
    float advance=P-vortexWindOn(1.-q.y/S.y);
    float on=smoothstep(-.20,-.134,P);
    float stress=advance-.15*wing*wing+.019*sin(12.*wing-19.*P);
    float dusk=on*smoothstep(-.084,.21,stress);
    float pressed=on*smoothstep(-.055,.025,stress);
    float foreshock=exp(-32.*abs(stress-.022));
    float etched = smoothstep(-.088,-.006,lift)*on;
    float score=max(etched,pressed*(.21+.36*foreshock));
    float crest=.5+.5*cos(stress*126.+.55*wing);
    vec3 trim=mix(vec3(1.,.49,.088),vec3(.044,.76,1.),smoothstep(-.29,.29,wing));
    paper=mix(paper,paper*vec3(.091,.15,.24),max(dusk,etched*.75));
    // One lip faces the wind and the opposite one falls into shadow.
    float face=.5+dot(xy-.5,vec2(-.42*wing,-.55));
    paper*=1.-score*(.045+.23*(1.-face)+bevel*(.34-.23*lip));
    paper+=trim*score*(.09+.34*bevel)*(.45+.55*crest);
    paper+=on*foreshock*(crest-.48)*vec3(.08,.09,.10);
    float away = smoothstep(.0,.023,lift);
    float abyss = smoothstep(.01,.15,lift);
    float phase = clamp((P-plan.y)/(plan.z-plan.y),0.,1.);
    float cutLight = (1.-smoothstep(.012,.055,abs(lift)))*etched;
    // Look down into the cut. The far wall catches the light and casts
    // a narrow shadow into the well as the tile rises out of the page.
    vec2 bottom=xy-.5+(q/S-.5)*(.16+.23*away);
    float side=smoothstep(.45,.55,max(abs(bottom.x),abs(bottom.y)));
    vec3 wall=mix(vec3(.35,.46,.56),vec3(.016,.045,.093),abyss);
    wall *= (.52+.48*smoothstep(0.,5.,edge))*(1.-.26*lip*bevel);
    wall += vec3(.11,.28,.38)*(.57-.33*lip)*(bevel+side*(1.-.72*abyss));
    col = mix(paper,wall,away);
    float cut=exp(-abs(lift)*80.);
    // Run the hot cut around the rim to the opposite corner before lift.
    float rim=inner.x<inner.y?(xy.x<.5 ? xy.y:2.-xy.y):(xy.y<.5 ? xy.x:2.-xy.x);
    float tip=exp(-6.*abs(rim-2.*etched));
    col+=trim*cutLight*bevel*.48 + mix(trim,vec3(1.),.43)*tip*cutLight*(.16+.84*bevel);
    col+=vec3(.76,.31,.045)*cut*away*(.2+bevel);
    if (abyss>0.) col+=cosmosStars(px)*abyss*.63;
    // The shadow falls into the socket just before the opposite face closes.
    col *= 1.-.48*smoothstep(.79,.995,phase);
  }
  // The rotating lip reaches across the last intact tiles, brightest
  // where a seam runs into the mouth. Fade it as the crown leaves.
  if (P < .31 && lift < 0.) {
    vec2 d=(q-vec2(.5*S.x,band.x-.042*S.y))/vec2(1.,.39);
    float rim=length(d)/vortexWide(band,S);
    float phase=atan(d.y,d.x+.001)-P*50.-T*1.4;
    float ring=rim-1.-.063*sin(2.*phase);
    float ripple=sin(ring*42.+noise(q*.018))*exp(-4.*abs(ring));
    float catchLight=exp(-10.*abs(ring))*(.12+.88*bevel);
    float power=uFormation.z*(1.-smoothstep(.17,.31,P))*smoothstep(0.,.04,-lift);
    vec3 glint=mix(vec3(.028,.48,1.),vec3(1.,.39,.024),.5+.5*cos(phase));
    col+=power*(vec3(.071,.059,.043)*ripple+catchLight*(glint-.32));
  }
  // Contract the copper axis with the wind, including its shift onto the star.
  float fold = diskFold(P);
  float axis = mix(.5*S.x,uStorm.x,fold);
  band = mix(band,uStorm.yy,fold);
  float rise = smoothstep(-.2,-.105,P)*(1.-smoothstep(.705,.866,P));
  float amt = smoothstep(band.x-35.,band.x+100.,q.y)*(1.-smoothstep(band.y-130.,band.y+12.,q.y))*rise;
  float dx = abs(q.x-axis)/vortexRc(S);
  float wave = 1.-q.y/S.y-(P-.13)*1.83;
  // A moving shadow under the funnel separates the small facets and hot
  // filaments from the bright paper. It recedes before the disk folds.
  float radius=vortexWide(band,S);
  float width=radius*(.23+.55*vortexFunnel(q.y,band));
  float y=q.y/S.y;
  float forming=1.-uFormation.w;
  float upper=1.-smoothstep(.44,.56,y);
  float light=mix(1.,uFormation.z,upper);
  float distanceToTip=tipDistance(y);
  float glow=mix(light*smoothstep(-.102,.075,distanceToTip),1.,uFormation.w);
  width=mix(radius*(.112+.69*tipRadius(y)),width,uFormation.w);
  float x=(q.x-axis)/max(width,1.);
  float shade=rise*smoothstep(band.x-.15*S.y,band.x+.09*S.y,q.y)*exp(-.58*x*x);
  shade=mix(shade,rise*exp(-.79*x*x),forming)*glow;
  col=mix(col,vec3(.009,.026,.071)+col*.115,shade);
  amt*=glow;
  vec3 heart = vortexCore(q,axis,-1.,vortexRc(S)*1.48,amt);
  col += heart*vec3(.59,.65,.86) + vec3(.65,.27,.07)*exp(-abs(wave)*10.-dx*1.6)*amt;
  if(forming>0.){
    // Warm overhead light and cold updraft converge on the same axis.
    vec2 d=vec2(q.x-axis,distanceToTip*S.y)/min(S.x,S.y);
    vec3 tint=mix(vec3(.04,.65,1.),vec3(1.,.34,.036),upper);
    float spot=exp(-length(d)*25.);
    float tip=exp(-length(d)*139.);
    col+=forming*rise*light*(.64*tint*spot+vec3(1.,.97,.84)*tip);
    // A short white seam bridges the two points, then opens into the spray.
    float flash=exp(-abs(P-contactP)*87.);
    vec2 delta=abs(q-.5*S)/min(S.x,S.y);
    col+=flash*vec3(.92,.95,1.)*(1.35*exp(-delta.x*13.-delta.y*360.)+exp(-length(delta)*47.));
  }
  return col;
}
vec3 groundCubes(vec2 q, vec2 px, float P) {
  ivec2 n = ivec2(uGrid.xy);
  ivec2 c = clamp(ivec2(floor(q / uGrid.zw)), ivec2(0), n - 1);
  vec2 S = uRegion.zw;
  vec4 plan = texelFetch(uReach, c, 0);
  if (uSimOn > .5) {
    // Align the incoming stars with the overlay even during a fast wheel
    // seek. Restore the world's usual velocity distortion at both ends.
    float fixedSky=smoothstep(-.12,.0,P)*(1.-smoothstep(1.135,1.2,P));
    return stormGround(q,mix(px,q,fixedSky),P,plan);
  }
  vec3 col;
  if (P <= plan.y) col = sceneHouse(px);
  else if (P >= plan.z) {
    float sh = vortexSharp(q, vortexLandNear(uReach, q, uGrid), P, S);
    col = sh < 1.0 ? vortexBlur(uTexB, q, S, 1.0 - sh) : vec3(0.0);
    if (sh > 0.8) col = mix(col, sceneCosmos(px), smoothstep(0.8, 1.0, sh));
  } else {
    vec3 paper = sceneHouse(px);
    vec2 e = abs(fract(q / uGrid.zw) - 0.5) * 2.0;
    col = mix(paper, paper * (0.86 - 0.06 * smoothstep(0.8, 1.0, max(e.x, e.y))), smoothstep(plan.y, plan.y + 0.03, P));
  }
  vec2 band = vortexBand(P, S);
  float amt = smoothstep(band.x - 30.0, band.x + 140.0, q.y) * smoothstep(band.y + 30.0, band.y - 140.0, q.y)
            * smoothstep(0.0, 80.0, band.y - band.x);
  return col + vortexCore(q, S.x * 0.5, -1.0, vortexRc(S), amt);
}

// Science → Racing: dew, then frost, on a cold pane over Science (glsl/dew.js, shared with the click).
vec3 groundDew(vec2 q, vec2 px, float P) { return dewMaterial(q, px, uRegion.zw, P, false, false).rgb; }

// Racing → Outdoors. Three layers of sheets peel from the foot of the screen up (flight.js sheetAt):
// the glacier's ice, then a topographic trail map, then tracing vellum, then the Outdoors page. Here
// is whichever layer still lies at each point: the ice cracking along its sheets' edges as the sweep
// nears, each layer's own face with the seams between its sheets, and under a sheet curling away the
// shade of its fold and the light it focuses, a shimmering caustic net. The sheets that peel and fly
// are units.js sheets.
vec3 underFold(vec3 col, SheetAt a, vec2 q) {
  if (a.u <= 0.0 || a.s <= a.f) return col;
  float L = a.g.w, R = L * 0.12, fly = sheetFly(a.u);
  float past = (a.s - a.f) * L;
  col *= 1.0 - 0.5 * exp(-past / (R * 2.2)) * (1.0 - fly);
  float band = exp(-past / (4.0 * R)) * (1.0 - exp(-past / R)) * (1.0 - fly);
  vec4 cv = voronoi(q * 0.06 + vec2(T * 0.25, -T * 0.18));
  float caus = smoothstep(0.12, 0.0, cv.y - cv.x);
  return col + (vec3(0.85, 0.94, 1.0) * (0.06 + 0.45 * caus) + vec3(1.0, 0.85, 0.55) * 0.08) * band;
}
float sheetSeam(SheetAt a) {
  float e = min(min(a.s, 1.0 - a.s) * a.g.w, min(a.w, 1.0 - a.w) * a.g.z);
  return smoothstep(1.6, 0.0, e);
}
vec3 sheetFace(int k, vec2 q, vec2 px, SheetAt a) {
  if (k == 0) {
    vec3 col = sceneGlacier(px);
    float pre = smoothstep(-0.7, 0.0, a.raw) * step(a.raw, 0.0);
    if (pre > 0.0) {
      float e = min(min(a.s, 1.0 - a.s) * a.g.w, min(a.w, 1.0 - a.w) * a.g.z);
      col = mix(col, vec3(0.42, 0.62, 0.86), smoothstep(1.4, 0.0, e) * pre * 0.4);
      col += vec3(0.9, 0.97, 1.0) * smoothstep(5.0, 2.0, e) * smoothstep(1.2, 2.0, e) * pre * 0.18;
      col += vec3(0.95, 0.98, 1.0) * step(0.985, hash(floor(q * 0.5))) * smoothstep(8.0, 0.0, e) * pre * (0.5 + 0.5 * sin(T * 7.0 + q.x));
    }
    return col;
  }
  vec3 col = k == 1 ? topoMap(q) : vellum(sceneFolio(px), q);
  return col * (1.0 - 0.22 * sheetSeam(a));
}
vec3 groundSheets(vec2 q, vec2 px, float P) {
  vec2 S = uRegion.zw;
  SheetAt above;
  for (int k = 0; k < SHEET_LAYERS; k++) {
    SheetAt a = sheetAt(k, q, S, P);
    if (sheetHere(a)) {
      vec3 col = sheetFace(k, q, px, a);
      return k > 0 ? underFold(col, above, q) : col;
    }
    above = a;
  }
  return underFold(sceneFolio(px), above, q);
}

// Outdoors → Photography: circles of confusion (glsl/lens.js groundLens).

// Photography → Chess: ink, unmixed (glsl/unmix.js groundUnmix).

vec3 transitGround(int a, vec2 q, vec2 px) {
  gCardMix = 0.0;
  float P = transitP(uH);
  if (a == 0) return groundCubes(q, px, P);
  if (a == 3) return groundDew(q, px, P);
  if (a == 2) return groundPeaks(q, px, P);
  if (a == 4) return groundLens(q, px, P);
  return groundUnmix(q, px, P);
}
`;
