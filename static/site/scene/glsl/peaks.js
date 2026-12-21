// Racing → Outdoors. The painted field is the actual flight surface, so each brushstroke already
// knows where its forest, tarn or exposed ledge will rise. One year passes along Franconia Ridge,
// across the Pemigewasset and toward the Presidentials, before the map becomes the existing glass.
import { FT, TERRAIN, COVER, CANOPY } from '../terrain-plan.js';
import { flightPeaks, pemiLoop } from '../white-mountains.js';
import { PAINT } from '../paint-plan.js';
import { EXAG, FLIGHT_GLSL } from '../peaks-flight.js';
import { WEATHER_GLSL, THAW_REACH } from './peaks-weather.js';
import { PAINT_GLSL } from './paint.js';
import { EASEL_GLSL } from './easel.js';
import { SUMMIT_CELLS } from './folio.js';

const f = x => Number(x).toFixed(4);
const summit = name => flightPeaks.find(p => p.name === name).p.map(f).join(', ');
const pemi = [];
for (const [x, z] of pemiLoop) {
  const prev = pemi.at(-1);
  pemi.push([x, z, prev ? prev[2] + Math.hypot(x - prev[0], z - prev[1]) : 0]);
}
const bounds = fn => [0, 1].map(i => f(fn(...pemi.map(v => v[i])))).join(', ');
export const PEAKS_GLSL = /* glsl */ `
uniform sampler2D uTerrain;
uniform sampler2D uTerrainDetail;
const float PK_SIZE = ${f(TERRAIN.size)}, PK_EX = ${f(EXAG)}, PK_KMFT = ${FT};
const vec4 PK_48[48] = vec4[48](${flightPeaks.map(p => `vec4(${f(p.p[0])}, ${f(p.p[1])}, ${f(p.ft)}, 0.0)`).join(', ')});
const vec3 PK_PEMI[${pemi.length}] = vec3[${pemi.length}](${pemi.map(p => `vec3(${p.map(f).join(', ')})`).join(', ')});
${FLIGHT_GLSL}
${WEATHER_GLSL}

// The height of solid ground and the top of standing water in unexaggerated kilometres, then
// stream coverage and hardwood colour. The surveyed rock remains unchanged under the trees.
float gPkHeave = 1.0, gPkRelief = 1.0;
const float PK_HEAVE0 = ${f(PAINT.heave[0])}, PK_HEAVE1 = ${f(PAINT.heave[1])};
vec4 pkT(vec2 xz) { return textureLod(uTerrain, xz / PK_SIZE, 0.0); }
vec4 pkDT(vec2 xz, float s, float fp) { return textureLod(uTerrainDetail, xz / s, log2(max(fp * 256.0 / s, 1.0))); }
float pkSurf(vec2 xz) {
  vec2 land = pkT(xz).rg;
  return max(land.r, land.g) * PK_EX * gPkHeave;
}
float pkMargin(vec2 xz) {
  vec2 edge = min(xz, PK_SIZE - xz);
  return min(edge.x, edge.y);
}
vec3 pkNormal(vec2 xz, float fp) {
  float e = max(.76 * PK_SIZE / float(textureSize(uTerrain, 0).x), fp);
  vec2 d = vec2(e, .0);
  vec2 slope = vec2(pkT(xz + d).r - pkT(xz - d).r, pkT(xz + d.yx).r - pkT(xz - d.yx).r);
  slope *= .5 * PK_EX * gPkRelief / e;
  return normalize(vec3(-slope.x, 1.0, -slope.y));
}
// The land's cover (terrain-plan.js coverAt, the same numbers): 0 water, 1 white, 2 green, 3 autumn.
const float PK_WHITE = ${f(COVER.white)}, PK_GREEN = ${f(COVER.green)}, PK_WET = ${f(COVER.wet)};
int pkCover(vec4 t) { float ft = t.r / PK_KMFT; return t.g - t.r > PK_WET ? 0 : ft > PK_WHITE ? 1 : ft > PK_GREEN ? 2 : 3; }
// Only march the crowns in a narrow shell above the measured slope. Their
// needles and leaves move in parallax against the next shoulder. Use the
// same canopy tile, at the same coordinates, for height, normals and shade.
const float PK_STAND = ${f(CANOPY.width)}, PK_SHELL = ${f(CANOPY.shell)};
vec2 pkGrove(vec2 xz) {
  return xz + .016*textureLod(uTerrainDetail,xz/2.74,1.).rg;
}
float pkTreeTop(float red) { return ${f(CANOPY.floor)} + ${f(CANOPY.rise / CANOPY.range)}*(red+${f(CANOPY.offset)}); }
float pkClearance(vec3 p, float t, float footprint, float leaves) {
  vec2 ground = pkT(p.xz).rg;
  float gap = p.y - max(ground.r, ground.g)*PK_EX*gPkHeave;
  if (leaves <= .0 || t >= 6. || gap > PK_SHELL || gap < .0) return gap;
  float canopy = (1.-smoothstep(2.8,6.,t)) * (1.-smoothstep(3820.,4680.,ground.r/PK_KMFT));
  canopy *= 1.-smoothstep(.0,PK_WET,ground.g-ground.r);
  if (canopy > .0) gap -= pkTreeTop(pkDT(pkGrove(p.xz), PK_STAND, t*footprint).r)*leaves*canopy;
  return gap;
}
// A cell of trees or stones sp km apart about xz: xy the offset from its middle (in cells), z its id
// (0..1), w a second random.
vec4 pkCell(vec2 p) {
  vec2 n = floor(p), f = fract(p), o = vec2(0.0), c = vec2(0.0);
  float d1 = 8.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j)), r = g + .15 + .7 * hash2(n + g) - f;
    float d = dot(r, r);
    if (d < d1) { d1 = d; o = -r; c = n + g; }
  }
  return vec4(o, hash(c + 17.31), hash(c - 4.7));
}
// The hardwoods in October: red maple, sugar maple's orange, the gold of birch and aspen, beech's
// bronze, oak's russet, a few still green; hue 0 yellow to 1 red (the field), r a random.
vec3 pkLeaf(float hue, float r) {
  float red = .1 + .5 * hue, orange = .26, gold = .44 - .32 * hue;
  r *= red + orange + gold + .2;
  if (r < red) return mix(vec3(.36, .035, .025), vec3(.55, .07, .035), fract(r * 37.0));
  r -= red;
  if (r < orange) return mix(vec3(.6, .16, .025), vec3(.7, .26, .04), fract(r * 41.0));
  r -= orange;
  if (r < gold) return mix(vec3(.55, .36, .045), vec3(.68, .5, .08), fract(r * 43.0));
  r -= gold;
  return r < .1 ? vec3(.36, .2, .06) : r < .16 ? vec3(.24, .1, .04) : vec3(.12, .16, .045);
}
vec3 pkLeafAvg(float hue) { return mix(vec3(.72, .36, .036), vec3(.58, .028, .009), hue); }
const vec3 PK_SPRUCE = vec3(.017, .055, .035), PK_FIR = vec3(.045, .107, .055);
const vec3 PK_SNOW = vec3(.81, .87, .96);

// The same stand goes from maple and birch to bare branches, then pale new
// growth and finally the deeper green of a closed summer canopy.
vec3 pkDeciduous(vec3 october, float hue, float bareBranch, float open, float mature, float v) {
  vec3 bare = mix(vec3(.09, .058, .041), vec3(.21, .16, .132), v);
  vec3 young = mix(vec3(.29, .55, .094), vec3(.72, .72, .17), hue);
  vec3 green = mix(vec3(.025, .076, .044), vec3(.125, .169, .046), hue);
  return mix(mix(october, bare, bareBranch), mix(young, green, mature) * (.78 + .37 * v), open);
}

// Cover is spatially stable. Crowns fade into a grove of matching colour as they recede.
vec3 pkLand(vec2 xz, vec3 n, vec4 t, float fp, bool closeView, out vec3 nl) {
  nl = n;
  float ft = t.r / PK_KMFT, slope = 1.0 - n.y;
  vec2 b = pkDT(xz, 8.7, fp).rg, g = pkDT(xz + .21 * b, 1.53, fp).rg;
  vec2 groveUV = pkGrove(xz);
  vec4 crowns = pkDT(groveUV, PK_STAND, fp);
  vec2 d = crowns.rg;
  vec2 flecks = pkDT(mat2(.6, -.8, .8, .6) * xz + .006 * d, .109, fp).rg;
  float grain = flecks.y + .43 * flecks.x;
  float treeline = 4540. + 455. * b.y + 220. * g.x;
  float alpine = smoothstep(treeline - 275., treeline + 150., ft + 185. * d.y);
  float hard = 1. - smoothstep(1940., 3240., ft + 690. * b.y + 380. * g.x);
  float rock = max(smoothstep(.20, .46, slope + .04 * g.y + .055 * d.x),
                   alpine * smoothstep(.025, .22, slope + .27 * g.x + .2 * d.y + .05));
  // Snow fills the folds of a slope. Sunlit ledges dry first, leaving broken
  // ribbons of white in the lee of the ridge as the green climbs past them.
  float drift = g.y + .52 * d.x + .46 * b.y + .32 * grain;
  float lee = dot(n.xz, vec2(.82, .32));
  float cold = ft + lee * (540. + 610. * pkThaw) + drift * (720. + 260. * pkThaw);
  // Melt channels open below the shoulders first. A shaded spruce stand
  // on the ridge can still be carrying snow above a bare valley floor.
  float high = smoothstep(2330., 3960., ft + 320.*lee + 220.*b.y);
  cold += pkMelt * mix(-1650., 940., high);
  float snow = smoothstep(-525., 710., cold - pkSnowline) * smoothstep(.34, .93, n.y + .13 * drift);
  // Exposed upper groves lose their leaves first. Sheltered valleys keep
  // their colour later in autumn and bud first on the return to spring.
  float grove = clamp(.00021 * (ft + 780. * lee) + .21 * b.y + .23 * g.y, 0., 1.);
  float bareBranch = smoothstep(.5, 1., pkFreeze + .5 * grove);
  float open = smoothstep(.02, .46, pkLeafOut + .43*pkMelt*(1.-high) - .52 * grove) * (1. - snow);
  // The valley floor closes over while the last stands higher up are still in flower.
  float mature = pkSummer + (1. - 2. * grove) * pkSummer * (1. - pkSummer);
  float conifer = .08 + .47 * smoothstep(.06, .47, b.y + .54 * g.y) + .18 * t.b;
  float hue = clamp(t.a + .75 * g.y + .38 * b.x + .21 * d.y + .14 * (1. - pkFreeze), .0, 1.);
  float spruce = mix(1. - .14 * (1. - alpine), conifer, hard);
  vec3 decid = pkDeciduous(pkLeafAvg(hue), hue, bareBranch, open, mature, .5);
  vec3 evergreen = mix(PK_SPRUCE, PK_FIR, clamp(.38 + b.y + .4 * g.x, .0, 1.));
  evergreen *= vec3(1.0 + .1 * mature, 1.0 - .2 * mature, 1.);
  evergreen += vec3(.057, .087, .012) * open * (1. - mature);
  // Spring colour reads at three distances: ribbons of flowering hardwoods,
  // copses on the near shoulder, then individual crowns among the new leaves.
  // Keep those stands as lighter hardwoods once their petals have fallen.
  float bloom = .0;
  vec3 flowers = vec3(.0);
  vec2 relief = crowns.ba;
  if (pkLeafOut > .0) {
    vec4 copse = pkDT(xz + .037 * g, .62, fp);
    float buds = -.54 * b.y - .62 * g.y + .76 * copse.g + .68 * d.y + .81 * grain;
    float stand = smoothstep(.075, .52, buds);
    spruce *= 1. - .64 * mature * stand;
    decid += vec3(.037, .024, .004) * mature * stand;
    relief += .39 * mature * copse.ba;
    float timing = pkLeafOut - .47 * grove;
    bloom = smoothstep(.06, .39, timing) * (1. - smoothstep(.08, .67, mature))
          * (1. - snow) * stand;
    flowers = mix(vec3(.95, .163, .212), vec3(1.26, .74, .68),
                  smoothstep(-.73, .67, .67 * g.x + .53 * b.x + .9 * d.x + .34 * grain));
  }
  vec3 forest = mix(mix(decid, evergreen, spruce), flowers, bloom);
  forest *= max(.27, .96 + .19 * b.x + .24 * g.y + .14 * d.x + .39 * d.y + .63 * grain);
  forest*=mix(vec3(1.),vec3(.62,.80,.95),pkInversion*pkSpring*(1.-high));
  float trees = (1. - alpine) * (1. - rock);
  // The paired slopes average back to zero on distant hills. Keep a little
  // relief in winter where the snow has settled over groups of trees.
  float canopy = (.45 + .14 * mature - .19 * snow) * trees;
  nl = normalize(n + vec3(relief.x, .0, relief.y) * canopy);
  // The snow slips off the boughs before it melts on the forest floor.
  float drip = pkThaw + pkMelt * mix(.17, -.32, high);
  float boughs = snow * (1. - .61 * smoothstep(.04, .55, drip + .12 * d.y));
  float canopySnow = boughs * (.9 - .36 * spruce + .18 * g.y + .13 * d.y + .21 * grain);
  forest = mix(forest, PK_SNOW * (.65 + .08 * d.x), clamp(canopySnow, 0., 1.));
  // Distinct ground-anchored grids keep trees still as camera height and season change.
  float sp = .008;
  float vis = closeView ? smoothstep(1.12, 4.9, sp / fp) * trees * (.86 - .31 * pkWinter) : .0;
  if (vis > .001) {
    // A tilted, domain-warped canopy. The fine texture softens the outline of each
    // crown and breaks up the regular spacing of the pines in the foreground.
    vec2 twig = pkDT(xz, .097, fp).rg;
    mat2 grid = mat2(.8, .6, -.6, .8);
    vec4 c = pkCell(grid * xz / sp + .31 * d);
    float pine = step(c.w, spruce);
    float rc = (.54 + .32 * c.z + .22 * twig.x) * (1. - .17 * pine) * (1. - .35 * alpine);
    vec2 o = transpose(grid) * c.xy / rc;
    float r = length(o);
    float crown = 1. - smoothstep(.59, 1.21, r + .23 * twig.y);
    float h = sqrt(max(.0, 1. - dot(o, o)));
    vec3 nc = normalize(vec3(o.x, mix(h + .41, .53, pine), o.y));
    vec3 leaf = pkDeciduous(mix(pkLeaf(hue, c.z), pkLeafAvg(hue), .44), hue, bareBranch, open, mature, c.z);
    vec3 tree = mix(leaf, evergreen * (.68 + .63 * c.z), pine);
    tree = mix(tree, flowers, bloom);
    tree = mix(tree, forest, .27) * (1. + .41 * twig.x + .31 * twig.y);
    tree = mix(tree, PK_SNOW, boughs * smoothstep(.12, .98, nc.y + .28 * o.x + .15 * g.y));
    vec3 under = mix(forest * .53, PK_SNOW * .62, snow);
    forest = mix(forest, mix(under, tree, crown), vis * .87);
    nl = normalize(nl + vec3(nc.x + .47 * twig.x, .0, nc.z + .47 * twig.y) * (.47 * crown * vis));
    // The tops catch light over a cool understory. Two short samples
    // towards the sun find deep shade below a neighbouring crown.
    float top = pkTreeTop(crowns.r);
    float high = pkTreeTop(pkDT(groveUV + .005*PK_SUN.xz, PK_STAND, fp).r) - .005*PK_SUN.y;
    float next = pkTreeTop(pkDT(groveUV + .011*PK_SUN.xz, PK_STAND, fp).r) - .011*PK_SUN.y;
    float occlusion = smoothstep(-.001, .007, max(high,next)-top);
    vec3 sky = mix(vec3(.44,.54,.67),vec3(1.29,1.22,1.06),smoothstep(.003,.021,top));
    forest *= mix(vec3(1.),sky*(1.-.52*occlusion),vis);
  }
  // Close the gaps of warm light as the canopy thickens. The sunlit
  // shoulders keep their lighter tips above the deeper summer greens.
  forest*=1.-vec3(.215,.062,.018)*mature*(1.-uNight)*(.95-.25*max(.0,dot(nl,PK_SUN)));
  // The summits remain bare in June and July. Light catches silver faces among the lichen,
  // wind-clipped shrubs and mats of sedge, with darker joints in the wet spring granite.
  vec3 sedge = mix(vec3(.32, .19, .07), vec3(.21, .26, .083), open);
  sedge = mix(sedge, evergreen, .62 * smoothstep(-.05, .29, g.y + .35 * d.y));
  vec3 granite = mix(vec3(.18, .17, .17), vec3(.49, .45, .42), clamp(.51 + .42 * g.y + d.x, .0, 1.));
  granite *= 1.0 - .36 * pkSpring * smoothstep(-.22, .49, g.x);
  vec3 land = mix(mix(forest, sedge * (.92 + .5 * d.y), alpine), granite, rock);
  return mix(land, PK_SNOW * (.92 + .11 * d.y), snow * (1. - trees));
}

// Rivers along the water's paths (white where they fall steeply).
float pkRiver(vec4 t, float slope, out float foam) {
  float r = smoothstep(.82 - .19 * pkSpring, .99, t.b) * (1. - .8 * pkWinter);
  r *= .33 + .32 * pkSpring;
  foam = r * smoothstep(.06, .2, slope);
  return r;
}
// Wind on the water: small ripples, calm slicks between gusts. Returns the water's normal.
vec3 pkRipple(vec2 xz, float fp) {
  float amp = .036 * (1. - smoothstep(.0005, .003, fp)) * (.25 + .75 * smoothstep(.35, .7, noise(xz / .35 + pkWind())));
  if (amp <= 0.0) return vec3(0.0, 1.0, 0.0);
  vec2 p = xz / .009 + pkWind() * .26, e = vec2(.15, 0.0);
  float h0 = noise(p) + .5 * noise(p * 2.3 + 4.0);
  float hx = noise(p + e) + .5 * noise((p + e) * 2.3 + 4.0), hz = noise(p + e.yx) + .5 * noise((p + e.yx) * 2.3 + 4.0);
  return normalize(vec3((h0 - hx) * amp / .15, 1.0, (h0 - hz) * amp / .15));
}
// What the water reflects: a short march back up from it; the land it meets lit simply (no shadow).
vec3 pkReflect(vec3 p, vec3 rr) {
  float t = .03;
  for (int i = 0; i < 44; i++) {
    vec3 q = p + rr * t;
    if (pkMargin(q.xz) < .0) break;
    float dy = q.y - pkSurf(q.xz);
    if (dy < .0015 * t) {
      float e = .06 + t * .002;
      vec3 n = normalize(vec3(pkSurf(q.xz - vec2(e, 0.0)) - pkSurf(q.xz + vec2(e, 0.0)), 2.0 * e, pkSurf(q.xz - vec2(0.0, e)) - pkSurf(q.xz + vec2(0.0, e))));
      vec3 nl;
      vec3 alb = pkLand(q.xz, n, pkT(q.xz), 1.0, false, nl);
      vec3 lit = alb * (pkDay * max(dot(n, PK_SUN), 0.0) + pkAmbient * (.55 + .45 * n.y));
      return mix(lit, pkHorizon(rr), 1.0 - exp(-t * .03));
    }
    t += max(dy * .55, .012 + t * .03);
    if (t > 40.0 || q.y > 6.0) break;
  }
  return pkSky(rr, p);
}
${PAINT_GLSL}
// The trail of the Pemi Loop as far as upto (0..1 of its length): the distance to it, and how far
// along it the nearest point is (km).
const float PK_LOOP_KM = ${f(pemi.at(-1)[2])};
float pkTrail(vec2 xz, float upto, out float along) {
  float d = 1e9;
  along = 0.0;
  // Only pixels near the loop need to visit the trail segments. Distances along the
  // route are precomputed, including the two out-and-back summit spurs.
  if (any(lessThan(xz, vec2(${bounds(Math.min)}) - 1.)) ||
      any(greaterThan(xz, vec2(${bounds(Math.max)}) + 1.))) return d;
  for (int i = 0; i + 1 < ${pemi.length}; i++) {
    vec3 a = PK_PEMI[i], ab = PK_PEMI[i + 1] - a;
    float remain = upto - a.z;
    if (remain <= 0.) break;
    vec2 pa = xz - a.xy;
    float u = clamp(dot(pa, ab.xy) / dot(ab.xy, ab.xy), 0., min(1., remain / ab.z));
    vec2 delta = pa - ab.xy * u;
    float dd = dot(delta, delta);
    if (dd < d) { d = dd; along = a.z + ab.z * u; }
  }
  return sqrt(d);
}
// Narkowicz's fit of the ACES filmic curve.
vec3 pkTone(vec3 x) { x = max(x * .9, vec3(0.)); return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0.0, 1.0); }
// The map's marks as it is seen from straight above: contour lines drawing themselves in, low to high
// (every 200 ft, stronger every 1,000), the Pemi Loop's trail, the 48; fading as the window is leaded.
// kpx: pixels a km; plan: how straight down the camera looks.
vec3 pkMarks(vec3 col, vec2 xz, float ft, float P, float kpx, float plan) {
  if (plan <= 0.0 || P < .6) return col;
  float lead = smoothstep(1.0, 1.088, P);
  float rise = mix(600.0, 6600.0, smoothstep(.8, .97, P));
  float w = max(.5, fwidth(ft));
  float c200 = abs(fract(ft / 200.0 + .5) - .5) * 200.0, c1000 = abs(fract(ft / 1000.0 + .5) - .5) * 1000.0;
  float minor = (1. - smoothstep(w * .11, w * .94, c200)) * (1. - smoothstep(32., 115., w));
  float line = max(.29 * minor, 1. - smoothstep(w * .13, w * .94, c1000)) * (1.0 - lead);
  float drawn = (1. - smoothstep(rise - 60., rise + 60., ft)) * plan;
  vec3 ink = mix(vec3(.33, .19, .041), vec3(.95, .72, .345), smoothstep(.9, 1.02, P));
  ink *= mix(vec3(1.), vec3(1.24,.95,.69),uNight);
  col *= 1. - mix(.44,.31,uNight) * plan;
  col = mix(col, ink, line * drawn * .54);
  col += vec3(1.0, .85, .55) * exp(-pow(abs(ft - rise) / 72.0, 2.0)) * line * plan * 2.0;
  float upto = PK_LOOP_KM * smoothstep(.853, .99, P);
  float along, dT = pkTrail(xz, upto, along) * kpx;
  float dash = .5 + .5 * smoothstep(-.64, -.18, cos(along * 11.));
  float trace = plan * (1. - lead);
  col = mix(col, vec3(.048, .009, .003), (1. - smoothstep(1.8, 3., dT)) * trace);
  col = mix(col, vec3(1.46, .18, .024) * dash, (1. - smoothstep(.9, 1.95, dT)) * trace);
  col += vec3(2.2, 1.12, .28) * exp(-dT * .34 - abs(upto - along) * .89) * trace;
  float tri = 100.;
  for (int k = 0; k < 48; k++) {
    vec2 d = (xz - PK_48[k].xy) * kpx;
    if (dot(d, d) > 100.0) continue;
    float s = 4.2 + 2.75 * (PK_48[k].z - 4000.0) / 2300.0;
    tri = min(tri, max(abs(d.x) * .866 + d.y * .5, -d.y) - s * .5);
  }
  float marks = trace * smoothstep(.872, .933, P);
  col = mix(col, vec3(.026, .009, .003), (1. - smoothstep(.7, 1.8, tri)) * marks);
  return mix(col, vec3(1.77, 1.12, .39), (1. - smoothstep(-.53, .66, tri)) * marks);
}
// The last sun catches the water. The same light picks up the contour lines when the
// landscape is flat. Use the identical shading on both sides of the 3D → map boundary.
vec3 pkPaper(vec3 alb, vec3 n, vec4 tt) {
  float direct = max(dot(n, PK_SUN), 0.);
  vec3 lit = alb * (pkDay * direct + pkAmbient * (.55 + .45 * n.y));
  float streams = smoothstep(.42, 1., tt.b);
  lit = mix(lit, mix(vec3(.96,.62,.2),vec3(.44,.27,.08),uNight), streams * .74);
  return mix(lit, vec3(.03, .166, .236), step(PK_WET, tt.g - tt.r));
}

// One narrow spine of warm light. Follow the high saddle from Lincoln
// to Lafayette through the painted relief, sunlit granite and gilt came.
float pkFranconia(vec2 xz,float ft){
  const vec2 a=vec2(${summit('Lincoln')}), b=vec2(${summit('Lafayette')});
  vec2 ab=b-a, d=xz-a-ab*clamp(dot(xz-a,ab)/dot(ab,ab),0.,1.);
  return (1.-smoothstep(.04,2.45,dot(d,d)))*smoothstep(3900.,5000.,ft);
}

vec3 pkFinale(vec2 px, float P) {
  vec2 xz = fgMap(px);
  float kpx = R.y / fgSpan(), fp = 1.0 / kpx;
  vec4 tt = pkT(xz);
  vec3 n = pkNormal(xz, fp), nl;
  vec3 alb = pkLand(xz, n, tt, fp, true, nl);
  float crest=pkFranconia(xz,tt.r/PK_KMFT);
  alb*=1.+vec3(.37,.19,.055)*crest;
  vec3 M = pkTone(pkMarks(pkPaper(alb, n, tt), xz, tt.r / PK_KMFT, P, kpx, 1.0));
  // Leave the contour map legible while the high panes fill.
  M *= mix(1.0, mix(.57,.36,uNight), smoothstep(1.0, 1.12, P));
  // The leading: the band edges (the map's own contours at the bands' heights) straighten onto the
  // module.
  vec2 uv = px / R;
  // Cross the sheet obliquely. From right to left, the etched contours
  // first turn into metal under the glass, then each pane takes light.
  float sweep = .72*(1.-uv.x) + .28*uv.y;
  float local = P - .048*sweep;
  float lead = smoothstep(.992, 1.085, local)*smoothstep(.996, 1.02, P);
  float sdM[FG_NB], solder = 1e3, sd[FG_NB];
  for (int k = 0; k < FG_NB; k++) sdM[k] = 1.0;
  if (uPlateOn > .5) fgLeading(xz, sdM, solder);
  float ft = tt.r / PK_KMFT, e = .2;
  float gft = length(vec2(pkT(xz + vec2(e, 0.0)).r - pkT(xz - vec2(e, 0.0)).r, pkT(xz + vec2(0.0, e)).r - pkT(xz - vec2(0.0, e)).r)) / (2.0 * e) / PK_KMFT;
  for (int k = 0; k < FG_NB; k++) sd[k] = mix((FG_T[k] - ft) / max(gft, 30.0) / FG_M, sdM[k], lead);
  float fill = 8.0 * smoothstep(1.021, 1.146, local), reds = 48.0 * smoothstep(1.086, 1.19, P);
  // The sun crosses the incoming window once, with the ruby summits. Settle completely
  // before handing the glass to its own lantern and the next transition.
  float glint = local;
  float previousSun = gSun;
  gSun = .54 * smoothstep(1.024, 1.081, glint) * (1. - smoothstep(1.087, 1.15, glint))
       * (1. - smoothstep(1.153, 1.196, P));
  vec3 col = fgShade(px, xz, sd, solder, lead, fill, reds, M);
  float forge = 4.*lead*(1.-lead);
  float seam=exp(-gFgNear*.48);
  col += mix(vec3(.224,.11,.027),vec3(.312,.151,.046),uNight)*forge*(1.+2.8*crest)*seam;
  // The last red pane lights where the hike list ends. Carry a small
  // highlight over its upper edge, returning to the live glass exactly.
  vec2 jack=xz-vec2(${SUMMIT_CELLS.get('Jackson').map(f).join(', ')});
  float last=smoothstep(46.9,47.86,reds)*(1.-smoothstep(1.187,1.2,P));
  vec2 gleam=(jack-vec2(.17,-.12)*smoothstep(47.,48.,reds))*kpx;
  gSun = previousSun;
  col *= 1.0 - .5 * smoothstep(1.03, 1.17, P) * pow(length((uv - vec2(.5, .48)) * vec2(1.0, 1.15)), 2.4);
  // The backlight reaches each pane at its own fill time, holding on
  // the bronze and ruby glass until the final skyline takes them over.
  float settle=smoothstep(1.166,1.2,P);
  float pane=smoothstep(.02,.98,gFgLit)*smoothstep(1.042,1.138,local);
  float backlight=mix(pane*(1.-.52*seam)*(1.-.92*gFgRuby),1.,settle);
  vec3 rest=fgReadingLight(col,uv);
  if(uNight>.5)col+=vec3(.039,.108,.114)*pane*(1.-gFgRuby)*(1.-settle)*(1.-seam);
  col=mix(col,rest,backlight);
  col+=last*(vec3(.75,.079,.015)*exp(-length(jack)*2.62)
          +vec3(1.,.69,.33)*exp(-.087*dot(gleam,gleam)));
  float shade = .37 * (1. - smoothstep(.0, 95., px.y)) * (1. - smoothstep(1.08, 1.17, P));
  return mix(dewDisplay(M), fgDisp(col), smoothstep(1., 1.047, P)) * (1. - shade);
}
${EASEL_GLSL}
vec3 groundPeaks(vec2 q, vec2 px, float P) {
  vec2 Sz = uRegion.zw;
  if (P >= 1.2) return sceneFolio(px);
  gPkHeave = smoothstep(PK_HEAVE0, PK_HEAVE1, P) * (1.0 - smoothstep(.94, 1., P));
  gPkRelief = max(gPkHeave, smoothstep(.86, .94, P));
  pkWeather(P);
  pkValleyClock(P);
  // The shape of the track and the unpainted linen are already available
  // during a cold seek. Only pigment and relief need the terrain worker.
  float pitch = 3.2 * fgSpan() / Sz.y;
  if (P < ES_CLOSE) return esStudio(q,px,P,fgSpan(),pitch);
  if (uIceReady < .5) {
    // If the worker is unavailable, let the window spread over the linen.
    float edge = length((q/Sz-.5)*1.38)+.19*fbm3(q*.009);
    float wet = smoothstep(edge-.04,edge+.04,(P-ES_CLOSE)*1.55);
    float hw;
    vec3 cloth=ptCanvas(fgMap(q),pitch,1.,hw);
    return mix(dewDisplay(pkTone(cloth)),sceneFolio(px),wet);
  }
  // The shared scene offsets px with scroll velocity. Keep the map in the same fixed
  // coordinates as the camera, easing that offset back in only as the glass settles.
  if (P >= 1.) return pkFinale(mix(q + uRegion.xy, px, smoothstep(1.12, 1.2, P)), P);
  vec3 ro, fw, rt, up;
  float focal;
  pkCamera(P, ro, fw, rt, up, focal);
  vec2 uv = vec2(q.x - Sz.x * .5, Sz.y * .5 - q.y) / Sz.y;
  vec3 rd = normalize(fw * focal + rt * uv.x + up * uv.y);
  // Before it rises, the painting is flat under the camera straight above it: drawn in two dimensions.
  if (gPkHeave <= 0.0) {
    vec2 xz = ro.xz + uv * ro.y / focal;
    float fp = ro.y / (focal * Sz.y);
    vec4 tt = pkT(xz);
    vec3 c = pkTone(ptStudio(xz, P, fp, pitch, tt));
    return dewDisplay(c);
  }
  // Clip to the measured rectangle and the height of Washington. Never march a clamped texel
  // into the distance. Near-horizontal rays must advance fast enough to reach the second range.
  float t = .012, hitT = -1.;
  float ceiling = 2.45 * gPkHeave;
  if (ro.y > ceiling && rd.y < -.0001) t = max(t, (ro.y - ceiling) / -rd.y);
  float prevT = t;
  vec2 edge = mix(ro.xz, PK_SIZE - ro.xz, step(vec2(.0), rd.xz)) / max(abs(rd.xz), vec2(.00001));
  float tmax = min(edge.x, edge.y);
  float footprint = 1./(Sz.y*focal);
  float leaves = pkAir*(1.-.37*pkWinter);
  for (int i = 0; i < 192; i++) {
    vec3 p = ro + rd * t;
    if (t > tmax || (rd.y >= .0 && p.y > ceiling)) break;
    float dy = pkClearance(p,t,footprint,leaves);
    if (dy < 0.00012 * t) { hitT = t; break; }
    prevT = t;
    // At grazing angles a ray can skim several shoulders. Keep a full sight line to the
    // next ridge even in the worst case, rather than interpreting a step limit as sky.
    float dt = max(dy * .63, .013 + t * .0075);
    if (leaves>0. && t<6. && dy<.066) {
      float stepNear = max((dy-PK_SHELL)*.57,.0028+.00068*t);
      dt = mix(stepNear,dt,max(smoothstep(4.,6.,t),smoothstep(PK_SHELL,.066,dy)));
    }
    if (i >= 144) dt = max(dt, (tmax - t) / float(192 - i));
    t += dt;
  }
  vec3 col;
  float plan = smoothstep(.81, .926, P);
  if (hitT > 0.) {
    float a = prevT, b = hitT;
    for (int i = 0; i < 6; i++) {
      float m = .5 * (a + b);
      vec3 mid = ro + rd * m;
      if (pkClearance(mid,m,footprint,leaves) > .0) a = m; else b = m;
    }
    t = .5 * (a + b);
    vec3 p = ro + rd * t;
    // At the overhead view all map pixels span the same distance, including at the edges.
    float overhead = max(1. - smoothstep(PK_HEAVE0, .2, P), plan);
    float fp = mix(t, ro.y - p.y, overhead) / (Sz.y * focal);
    vec3 n = pkNormal(p.xz, fp);
    vec4 tt = pkT(p.xz);
    float water = tt.g - tt.r;
    float paper = smoothstep(.89, .997, P);
    // Soft self-shadow. The same measured surface casts and receives the shadow.
    float sh = 1.0, st = .046;
    for (int i = 0; i < 16; i++) {
      if (paper >= 1.) break;
      vec3 sp = p + PK_SUN * st;
      if (sp.y > ceiling || pkMargin(sp.xz) < .0) break;
      float d = sp.y - pkSurf(sp.xz);
      sh = min(sh, 7.0 * d / st);
      st += max(d * .62, .052 + st * .12);
      if (sh < 0.0) break;
    }
    sh = clamp(sh, .0, 1.);
    if (pkAir > .0) sh *= 1. - (.67+.26*pkInversion) * pkCloud(p) * pkAir;
    vec3 sunC = pkDay, skyC = pkAmbient;
    if(pkInversion>0.){
      // In the lee of the snow ridge the canopy is lit by the blue sky.
      // The first break in the deck brings grazing gold across the trees.
      float summit=smoothstep(1.4,1.92,p.y);
      float valley=smoothstep(.564,.62,P)*(1.-summit);
      skyC*=mix(vec3(1.),vec3(.48,.64,.81),pkInversion);
      sunC*=mix(vec3(1.),mix(vec3(.61,.79,.98),vec3(.99,.95,.65),valley),pkInversion);
      sunC+=vec3(.48,.234,.068)*summit*pkInversion*(1.-uNight);
    }
    if (water > PK_WET && P > PT_REAL0 + .04) {
      // A lake: level, rippled by the wind; its colour by depth, the bed showing in the shallows; the
      // sky and the mountains in it, and the sun's glints.
      float dep = water;
      vec3 nw = pkRipple(p.xz, fp);
      vec3 rr = reflect(rd, nw);
      rr.y = abs(rr.y);
      float F = .02 + .98 * pow(1.0 - max(dot(-rd, nw), 0.0), 5.0);
      vec3 bed = mix(vec3(.3, .26, .18), vec3(.16, .15, .12), smoothstep(.002, .006, dep));
      vec3 body = mix(vec3(.006, .022, .03), vec3(.03, .1, .085), exp(-dep / .005));
      vec3 under = mix(body, bed * .6, exp(-dep / .0018)) * (sunC * max(PK_SUN.y, 0.0) * sh * .5 + skyC * 1.4);
      vec3 refl = pkReflect(vec3(p.x, p.y + .001, p.z), rr);
      col = mix(under, refl, F) + sunC * 2.5 * pow(max(dot(rr, PK_SUN), 0.0), 350.0) * sh;
      if (P < PT_REAL1) {
        vec3 blue = ptLand(p.xz, tt, -n.xz / max(n.y, .2), fp);
        col = mix(blue, col, smoothstep(PT_REAL0 + .04, PT_REAL1, P));
      }
      float ice = smoothstep(-950., 460., tt.g / PK_KMFT - pkSnowline + 730. * pkVapour(p.xz / .91));
      col = mix(col, mix(vec3(.21, .36, .45), PK_SNOW, .38 + .22 * sh)*(sunC*.29+skyC*1.86), ice);
      col = mix(col, vec3(.03, .166, .236), paper);
    } else {
      vec3 nl = n, alb = vec3(.0);
      float groundPixel = fp / sqrt(max(.065, -dot(rd, n)));
      // The painting, while it is still paint: its colours, its relief, its gloss.
      // Resolve the painted elevation bands on the summits by the end of
      // the rise. The autumn valleys keep their brushwork a little longer.
      float ridge = smoothstep(0., PK_WHITE, tt.r / PK_KMFT);
      float real = smoothstep(PT_REAL0, mix(PT_REAL1, PK_HEAVE1, ridge), P);
      if (real > .0) alb = pkLand(p.xz, n, tt, mix(groundPixel, fp, plan), true, nl);
      float pGloss = 0.0;
      if (real < 1.0) {
        vec2 g = vec2(-n.x, -n.z) / max(n.y, .2);
        float hw;
        vec3 pc = ptCanvas(p.xz, pitch, smoothstep(1.9, 3.2, pitch / fp) * (1.0 - gPkHeave), hw);
        float ph = 0.0, sh_ = 0.0;
        ptPaint(p.xz, P, fp, tt.r / PK_KMFT, tt.g - tt.r, ptLand(p.xz, tt, g, fp), pc, ph, pGloss, sh_);
        vec2 dh = ptSlope(ph, hw, P);
        nl = normalize(mix(nl, normalize(n - (rt * dh.x + up * dh.y)), 1.0 - real));
        alb = mix(pc * (1.0 - sh_), alb, real);
        pGloss *= 1.0 - real;
      }
      float crest=pkFranconia(p.xz,tt.r/PK_KMFT)*smoothstep(.18,.31,P);
      alb*=1.+vec3(.37,.19,.055)*crest;
      // Keep the studio key until the sun reaches the paint. Skip the outdoor shading
      // entirely in the first part of the descent, when the forest is still hidden.
      vec3 studio = vec3(.0);
      if (real < 1.0) {
        float difS = max(dot(nl, PK_SUN), 0.0) / max(PK_SUN.y, .35) * mix(1.0, sh, gPkHeave);
        float sheen = max(.0, dot(reflect(rd, nl), PK_SUN));
        studio = ptLight(alb, p.xz, difS, sheen, pGloss);
      }
      if (real <= .0) return dewDisplay(pkTone(studio));
      float ha = .25 * (pkT(p.xz + vec2(.6, 0.)).r + pkT(p.xz - vec2(.6, 0.)).r + pkT(p.xz + vec2(0., .6)).r + pkT(p.xz - vec2(0., .6)).r);
      float ao = clamp(.76 + (tt.r - ha) * 3.4, .38, 1.);
      // The shore: wet and dark just above the water (where there is water near).
      alb *= 1.0 - .35 * smoothstep(-.004, -.0005, water) * real;
      float foam, river = pkRiver(tt, 1.0 - n.y, foam) * real;
      // Across the saddle the sightline grazes one mapped tributary.
      // Sample only its channel, at the first terrain hit. The snow crest
      // cuts the reflection off as we cross it, including in portrait.
      vec2 reach = p.xz - vec2(${THAW_REACH.map(f).join(', ')});
      float lead = 0.;
      if (pkMelt > .0 && tt.b > .56 && dot(reach,reach) < 1.44) {
        float bank = smoothstep(.56,.93,tt.b);
        lead = smoothstep(.05,.19,pkThaw) * pkMelt * bank *
               exp(-dot(reach,reach)*1.82);
        river = max(river, 1.17*lead);
      }
      float dif = max(dot(nl, PK_SUN), 0.0) * sh;
      vec3 bounce=mix(vec3(.07,.045,.03),vec3(.018,.025,.047),uNight);
      vec3 lit = alb * (sunC * dif + skyC * (.55 + .45 * nl.y) * ao + bounce * clamp(-dot(n, PK_SUN) + .3, 0.0, 1.0) * ao);
      // After the meniscus has flattened, a grazing sheen survives on
      // the sunward granite along the same painted saddle.
      lit += mix(vec3(.54,.27,.083),vec3(1.,.48,.119),uNight)
          * crest * dif * dif * smoothstep(.68,.98,ao)*(1.-pkFreeze);
      lit = mix(studio, lit, real);
      if (river > 0.0) {
        float F = .02 + .98 * pow(1.0 - max(-rd.y, 0.0), 5.0);
        vec3 reflected = reflect(rd, vec3(0.0, 1.0, 0.0));
        vec3 sky = pkSky(reflected, p);
        vec3 rv = mix(vec3(.01, .03, .04) * (sunC * .3 + skyC), sky * .8, F);
        rv = mix(rv, vec3(.75, .8, .82) * (sunC * dif + skyC), foam * (.5 + .5 * noise(p.xz / .025 + pkWind())));
        rv += vec3(.57, .66, .77) * pkSpring * sh * (.48 + .52 * pkVapour(p.xz / .97));
        if (lead > .0) {
          // Wind leaves long slicks in the current. The far bank reads
          // as reflected spruce with a broken line of open sky beyond it.
          vec2 surface = vec2(reach.x-reach.y,reach.x+reach.y);
          float ripple = pkVapour(surface / vec2(.34,.046) - pkWind()*.71);
          // A break in the cloud deck slides down the stream and under
          // the near shoulder as the angle of reflection grows steeper.
          float slope = dot(reflected.xz,vec2(.28,2.28))/max(.12,reflected.y);
          float slit = smoothstep(.92,.99,tt.b + .050*ripple);
          float gleam = (.31 + .69*smoothstep(-.21,.21,ripple)) *
                        exp(-3.1*(slope-3.03)*(slope-3.03));
          vec3 pool = mix(vec3(.021,.065,.118),vec3(.004,.019,.061),uNight);
          pool += mix(sky*vec3(2.7,3.48,4.1), sky*.62+vec3(1.3,1.62,2.1), uNight)*slit*gleam;
          rv = mix(rv,pool,smoothstep(.04,.34,lead));
        }
        lit = mix(lit, rv, river * .82);
      }
      col = mix(lit, pkPaper(alb, n, tt), paper);
    }
    col = pkAtmosphere(col, ro, rd, p, t);
    col = pkSea(col,ro,rd,t);
    float fade = 1. - smoothstep(.1, 8., pkMargin(p.xz));
    col = mix(col, pkHorizon(rd), fade * pkAir);
    col = pkMarks(col, p.xz, tt.r / PK_KMFT, P, 1. / fp, plan);
  } else col = pkSoar(pkSky(rd, ro), rd, focal);

  col = pkSpindrift(col,ro,rd,hitT > .0 ? t : 100.);
  col = pkGust(col, uv, focal, hitT > .0 ? t : 100.);
  // Preserve the open blue hour sky as the forest replaces it.
  float top = 1. - smoothstep(.0, 95., q.y);
  float dusk = smoothstep(.758, .794, P);
  col *= 1. - .19 * pkAir * smoothstep(.23, .82, length(q / Sz - .5));
  return dewDisplay(pkTone(col)) * (1. - .37 * top * dusk);
}
`;
