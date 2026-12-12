// Transit grounds (mode 8): what lies under a seam's flying units. Wherever a point is at rest it is
// its live world, drawn exactly as the band beside it, so the strip has no edges. Only what moves
// or has been torn open reads the half-resolution snapshots (uTexA above, uTexB below). q is the
// point in the strip (CSS px, y down), px the same point on screen (for the worlds), F the front.
import { SHOCK } from './vortex-release.js';
export const TRANSIT = SHOCK + /* glsl */ `
vec2 tUV(vec2 q) { return vec2(q.x / uRegion.z, 1.0 - q.y / uRegion.w); }
vec3 texA(vec2 q) { return texture(uTexA, tUV(q)).rgb; }
vec3 texB(vec2 q) { return texture(uTexB, tUV(q)).rgb; }

// Each seam is told apart by its process (flight.js, reach.js): a vortex for Science, crystal
// condensation for Racing, the mountains rising for Outdoors, fire becoming memory for Photography, ink
// finding order for Chess. P = transitP(p); uH is p itself.

// About Me → Science. A vortex stands on the foot of the screen and grows up it (flight.js
// vortexBand), gathering the page into cubes behind its top and throwing them down and out to build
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
  vec2 band = vortexBand(P,S);
  vec3 col;
  if (land >= 0.) {
    float d = waveDepth(q);
    float sh = smoothstep(.0,.07,d);
    vec3 shell = lightEcho(q,d);
    // Evaluate the live sky in one branch throughout the reveal. Keep
    // neighbouring pixels in the derivative group for chrome edge coverage.
    vec3 live = sh>.54 ? sceneCosmos(px) : vec3(0.);
    if (sh >= 1.) return live+shell;
    // A very short piston-like shadow closes into the paper, then the
    // reflected flash spreads across the individual cube face.
    float seat = 1.-smoothstep(.0,.032,land);
    float spark = pow(hash(floor(q/uGrid.zw)+37.6),5.);
    float ring = abs(length(xy-.5)-land*23.);
    // Displace only the unfinished sky. Its motion falls away within the
    // bright front so the stars left in the wake are perfectly stationary.
    vec2 lens=q;
    if(P>.73){
      vec2 rel=q-uStorm.xy;
      float pull=smoothstep(.73,.91,P)*(1.-smoothstep(-.16,.045,d));
      float push=exp(-48.*abs(d))*smoothstep(.0,.07,uStorm.z/uStorm.w);
      lens+=rel*(.047*pull-.094*push)+vec2(-rel.y,rel.x)*(.145*pull+.039*push);
    }
    vec3 behind = vortexBlur(uTexB,lens,S,1.-sh);
    float light = exp(-36.*land);
    col = behind * (1.-.28*bevel*seat);
    col += vec3(.11,.27,.31)*light*(.15+.4*bevel);
    col += vec3(1.,.60,.22) * spark*light*(.3+.66*exp(-22.*ring*ring));
    // A few points of light stay in focus through the blurred glass.
    if (P>.3) col+=cosmosStars(px)*.30*smoothstep(.3,.745,P)*(1.-sh);
    col=mix(col,live,smoothstep(.60,1.,sh))+shell;
  } else {
    vec3 paper = sceneHouse(px);
    float etched = smoothstep(-.041,-.004,lift);
    float away = smoothstep(.0,.034,lift);
    float abyss = smoothstep(.026,.21,lift);
    float phase = clamp((P-plan.y)/(plan.z-plan.y),0.,1.);
    float gold = (1.-smoothstep(.012,.055,abs(lift)))*etched;
    vec3 wall=mix(vec3(.69,.75,.80),vec3(.027,.083,.14),abyss);
    wall *= (.68+.32*smoothstep(0.,4.,edge))*(1.-.38*lip*bevel);
    wall += vec3(.09,.25,.31)*abyss*bevel*(.55-.4*lip);
    col = mix(paper*(1.-.23*bevel*etched),wall,away);
    col += vec3(.22,.04,-.24)*gold*bevel + vec3(.5,.26,.05)*gold*away;
    if (abyss>0.) col+=cosmosStars(px)*abyss*.63;
    // The shadow falls into the socket just before the opposite face closes.
    col *= 1.-.48*smoothstep(.79,.995,phase);
  }
  // A shallow ring of pressure travels across the paper under the crown.
  if (P < .31 && lift < 0.) {
    vec2 d=(q-vec2(.5*S.x,band.x-.042*S.y))/vec2(1.,.36);
    float rim=length(d)/vortexWide(band,S);
    float ripple=sin(rim*59.-P*48.+noise(q*.018)*2.)*exp(-5.*abs(rim-.94));
    col+=vec3(.037,.025,.016)*ripple*smoothstep(-.20,-.06,P)*(1.-smoothstep(.17,.31,P));
  }
  // Contract the copper axis with the wind, including its shift onto the star.
  float fold = diskFold(P);
  float axis = mix(.5*S.x,uStorm.x,fold);
  band = mix(band,uStorm.yy,fold);
  float rise = smoothstep(-.2,-.105,P)*(1.-smoothstep(.705,.866,P));
  float amt = smoothstep(band.x-35.,band.x+100.,q.y)*(1.-smoothstep(band.y-130.,band.y+12.,q.y))*rise;
  float dx = abs(q.x-axis)/vortexRc(S);
  float wave = 1.-q.y/S.y-(P-.13)*1.83;
  vec3 heart = vortexCore(q,axis,-1.,vortexRc(S),amt);
  col += heart*vec3(.81,.74,.62) + vec3(.95,.39,.07)*exp(-abs(wave)*10.-dx*1.6)*amt;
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

// Outdoors → Photography: fire becoming memory (glsl/fire.js groundFire).

// Photography → Chess: ink, unmixed (glsl/unmix.js groundUnmix).

vec3 transitGround(int a, vec2 q, vec2 px) {
  gCardMix = 0.0;
  float P = transitP(uH);
  if (a == 0) return groundCubes(q, px, P);
  if (a == 3) return groundDew(q, px, P);
  if (a == 2) return groundPeaks(q, px, P);
  if (a == 4) return groundFire(q, px, P);
  return groundUnmix(q, px, P);
}
`;
