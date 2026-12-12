// Outdoors → Photography, "Circles of confusion": one exposure, slowed down across the hold. The
// lens's two controls, a photographer's own (focus and the f-number), on lens-plan.js's clock; the
// Outdoors window is its material, the lantern its locus.
//
// This is the floor: the window as the lens sees it. Night falls on the glass while the lantern, handed
// from the pointer to the lens's path, brightens; the lens opens and its focus slips past the glass to
// the room (2 m), so the window, at 1 m, goes soft: its field (lensField, drawn by transit.js at half
// size and mipmapped) gathered through the aperture, a disc of the glass's circle of confusion, cut to a
// cat's eye toward the frame's edges and wider there (Petzval). Where that circle is small the live
// window shows instead, sharp. The exposure opens with the lens and is held as it stops down; the
// film's toe and shoulder; the window over the darkroom's black, which the room takes over from P 0.74.
// Then the gather: as the iris reopens, the summits' red, in the order they were climbed, pools into the
// safelight's glow (lnPools: Gaussians that sum to it exactly once the last climb is done), the lantern
// widens into its lamp, and the discs (below) carry the window's other lights into the room's dust.
//   At P ≤ −0.13 the ground is the Outdoors window exactly (its hooks at rest); from 1.08, the darkroom
// exactly.
import { LENS, MIRROR, CLIMBS } from '../lens-plan.js';
import { photoGLSL } from '../photo-palette.js';
import { DR_CONE, DR_MOTES } from './darkroom.js';

const f = x => Number(x).toFixed(5);
const v2 = a => `vec2(${f(a[0])}, ${f(a[1])})`;
const L = LENS;

// The lens's optics, shared by the ground (below) and the discs (LENS_UNITS): lens-plan.js's clock,
// mirrored (tools/site/tests/lens.test.mjs pins the knots), and its circles. m: the screen's smaller
// side (CSS px), which sets the scale (k_v).
const OPTICS = /* glsl */ `
const float LN_F = ${f(L.f)}, LN_KV = ${f(L.kv)}, LN_PETZ = ${f(L.petzval)}, LN_GLASS = ${f(L.z.glass)};
const float LN_LAMBDA = ${f(L.lambda)};
const vec2 LN_OPEN = ${v2(L.open)}, LN_CLOSE = ${v2(L.close)}, LN_REOPEN = ${v2(L.reopen)};
const vec2 LN_DARK = ${v2(L.dark)}, LN_HAND = ${v2(L.hand)}, LN_RISE = ${v2(L.rise)};
const vec2 LN_ROOM = ${v2(L.room)}, LN_SETTLE = ${v2(L.settle)};
const vec2 LN_IDLE = ${v2(MIRROR.idle)}, LN_WALK = ${v2(L.lamp.walk)}, LN_STROLL = ${v2(L.lamp.span)}, LN_TOP = ${v2(L.lamp.top)};
const float LN_OFF = ${f(L.fieldOff)}, LN_END = ${f(L.surface[0])};
// The lantern's light (glsl/folio.js FG_LANTERN).
const vec3 LN_LANTERN = vec3(1.0, .86, .62);
// The iris's blades: the first's middle 11° off the horizontal (off the came's axes), seven of them.
const float LN_TH0 = ${f(11 * Math.PI / 180)}, LN_PI = 3.14159265;
// The gather (lens-plan.js LENS.climb, LENS.pool): when climb group g pools (its start, the step between
// groups, how long one takes); a pool's first width (px), how fast it widens and how it travels; the
// lamp's bloom (σ, of the screen) and its light.
const vec3 LN_CLIMB = vec3(${f(L.climb.t0)}, ${f(L.climb.span / (CLIMBS.length - 1))}, ${f(L.climb.dur)});
const float LN_S0 = ${f(L.pool.s0)}, LN_GROW = ${f(L.pool.grow)}, LN_SWELL = ${f(L.pool.swell)}, LN_PATH = ${f(L.pool.path)}, LN_LAMP_AMP = ${f(L.pool.lampAmp)};
const vec2 LN_LAMP_S = ${v2(L.pool.lamp)}, LN_GLOW_S = ${v2(L.pool.glow)};
const float LN_RED_AMP = ${f(L.pool.red)};
float lnClimb(float P, float g) { float t = LN_CLIMB.x + LN_CLIMB.y * g; return smoothstep(t, t + LN_CLIMB.z, P); }

float lnStop(float P) { return exp2(3.0 - 2.5 * smoothstep(LN_OPEN.x, LN_OPEN.y, P) + 4.5 * smoothstep(LN_CLOSE.x, LN_CLOSE.y, P) - 4.0 * smoothstep(LN_REOPEN.x, LN_REOPEN.y, P)); }
float lnFocus(float P) { return 1000.0 / (1.0 - 0.5 * smoothstep(LN_OPEN.x, LN_OPEN.y, P)); }
float lnExposure(float P) { return sqrt(8.0 / lnStop(min(P, LN_OPEN.y))); }
vec2 lnLamp(float P) {
  return mix(mix(LN_IDLE, LN_WALK, smoothstep(LN_STROLL.x, LN_STROLL.y, P)), LN_TOP, smoothstep(LN_RISE.x, LN_RISE.y, P));
}
// A source z mm away, the lens focused at s, at f/N: its circle of confusion (CSS px across), wider
// toward the corners (r2: 1 at the corner).
float lnCoCm(float z, float s, float N, float r2, float m) {
  return (LN_F / N) * LN_F * abs(z - s) / (z * (s - LN_F)) * LN_KV * sqrt(m / 900.0) * (1.0 + LN_PETZ * r2);
}
// The Airy disc's diameter (to its first dark ring) at f/N, CSS px.
float lnAiry(float N, float m) { return 2.44 * LN_LAMBDA * N * LN_KV * sqrt(m / 900.0); }
// How far the discs have taken the window's glints over: as the glass's circle (at the frame's middle)
// grows from 1.5 to 4 px while the lens opens; whole from then on, however far it stops down.
float lnDiscsOn(float P, float m) {
  float P0 = min(P, LN_OPEN.y);   // (not Q: the main shader's quality macro)
  return smoothstep(1.5, 4.0, lnCoCm(LN_GLASS, lnFocus(P0), lnStop(P0), 0.0, m));
}
// How far the window's own glints (its seed bubbles, its came's crowns) have given way to the discs
// that stand for them: as the glass's circle grows past the sharp limit, 1.5 px, or past what f/32
// leaves it once focus is on the room; back to the window's own as the iris closes (the floor's β).
float lnGlint(float P, float m) {
  float s = lnFocus(P), c = lnCoCm(LN_GLASS, s, lnStop(P), 0.0, m), cN = lnCoCm(LN_GLASS, s, 32.0, 0.0, m);
  return smoothstep(max(1.5, 1.05 * cN), max(4.0, 1.6 * cN), c);
}
// The film: a toe that keeps the blacks black (under about TOE/4 of light it barely registers: x³/T²),
// a shoulder that rolls the highlights off rather than clipping them (H&D), per channel; w how far it
// has taken over from the screen's straight line. (The window's light can dip a hair below zero, its
// panes' angle term; that is black, as on the screen.)
vec3 lnFilm(vec3 x, float w) {
  const float K = 0.6, TOE = 0.012;
  x = max(x, 0.0);
  vec3 toe = x * x * x / (x * x + TOE * TOE);
  vec3 sh = K + (1.0 - K) * (1.0 - exp(-(toe - K) / (1.0 - K)));
  vec3 film = mix(toe, sh, step(K, toe));
  return mix(x, film, w);
}
`;

export const LENS_GLSL = /* glsl */ `
uniform sampler2D uLensField;   // the window's field (lensField), linear light (tier A) or its root (B)
uniform sampler2D uLensAcc;     // the discs (LENS_UNITS), linear light, when uLensTier is 3
uniform float uLensTier;        // 0: no lens; 1: tier B (RGBA8, √ of linear); 2: tier A (RGBA16F); 3: A, with the discs
uniform vec4 uLensPool;         // the pools on uReach: how many in flight, the glow's share landed, 1 when uploaded
${OPTICS}
// The lantern, once the lens has it: brighter than the pointer's, as daylight leaves the glass.
const float LN_LAMP_GAIN = 1.7;
float lnCoC(float z, float s, float N, float r2) { return lnCoCm(z, s, N, r2, min(R.x, R.y)); }

// The window's hooks (glsl/folio.js) at P: how far night has fallen; the lantern on the lens's path.
void lensSet(float P) {
  gNight = smoothstep(LN_DARK.x, LN_DARK.y, P);
  gLamp = vec4(lnLamp(P) * R, LN_LAMP_GAIN, smoothstep(LN_HAND.x, LN_HAND.y, P));
  // (The window's own bubbles and crowns give way to the discs that stand for them.)
  gGlint = lnGlint(P, min(R.x, R.y));
}

// Mode 9 (transit.js): the window's field, for the gather.
vec4 lensField(vec2 px, float P) {
  lensSet(P);
  vec3 c = sceneFolioLin(px);
  return vec4(uLensTier > 1.5 ? c : sqrt(max(c, 0.0)), 1.0);
}

// The field at a point (CSS px), linear, from mip level lod.
vec3 lnFieldAt(vec2 px, float lod) {
  vec2 uv = vec2((px.x - uRegion.x) / uRegion.z, 1.0 - (px.y - uRegion.y) / uRegion.w);
  vec3 c = textureLod(uLensField, uv, lod).rgb;
  return uLensTier > 1.5 ? c : c * c;
}

// The window through the aperture: a disc c px across, gathered from its field. Front focus (the glass
// is nearer than the focus): centre a little brighter, no rim. Toward the edges the lens's barrel cuts
// it (a wider circle, 1.6 of the disc's, offset outward as r̂²: round over the frame's middle, a cat's
// eye cut 0.6 of the radius at the corners, its inner side a gentler arc). 32 taps on a golden-angle spiral, each from the
// mip level whose texels are about the taps' spacing; fewer taps for a small disc (8 at 3 px).
vec3 lnGather(vec2 px, float c, vec2 rh) {
  float r = 0.5 * c, n = clamp(ceil(0.9 * c * c), 8.0, 32.0);
  float tpc = float(textureSize(uLensField, 0).x) / max(uRegion.z, 1.0);
  float lod = max(0.0, log2(sqrt(3.14159 / n) * r * tpc) + 0.5);
  float rl = length(rh);
  vec2 cut = -(0.6 + 0.6 * rl * rl) * rh / max(rl, 1e-4);
  float rb = 1.6 + 3.0 / max(r, 1.0);
  vec3 sum = vec3(0.0);
  float wsum = 0.0;
  for (int i = 0; i < 32; i++) {
    if (float(i) >= n) break;
    float rho = sqrt((float(i) + 0.5) / n), th = float(i) * 2.39996323;
    vec2 o = rho * vec2(cos(th), sin(th));
    float w = (0.8 + 0.2 * (1.0 - rho * rho)) * clamp((rb - length(o - cut)) * r / 1.2 + 0.5, 0.0, 1.0);
    if (w <= 0.0) continue;
    sum += lnFieldAt(px + o * r, lod) * w;
    wsum += w;
  }
  return wsum > 0.0 ? sum / wsum : lnFieldAt(px, lod);
}

// The summits' pools (lens-plan.js poolsAt, as transit.js uploads them on uReach: two texels a pool in
// flight, its centre and spread, its light): the light they lay on the walls and the glow they give, the
// pools already landed (uLensPool.y, their share of the glow) the glow itself.
void lnPools(vec2 px, out vec3 light, out float glow) {
  int n = int(uLensPool.x + 0.5);
  float g0 = drGlow(px);
  light = uLensPool.y * DR_RED * 0.62 * g0;
  glow = uLensPool.y * g0;
  for (int i = 0; i < 44; i++) {
    if (i >= n) break;
    vec4 t0 = texelFetch(uReach, ivec2(0, i), 0), t1 = texelFetch(uReach, ivec2(1, i), 0);
    vec2 d = px - t0.xy;
    float g = exp(-(d.x * d.x * t0.z + d.y * d.y * t0.w));
    light += t1.rgb * g;
    glow += t1.a * g;
  }
}
// The lantern's pool: it widens from a point into the lamp's bloom as it rises to the top of the frame,
// its light carried whole (its peak falling as it spreads) and turning the lamp's colour.
vec3 lnLampPool(vec2 px, float P) {
  float u = smoothstep(LN_RISE.x, LN_RISE.y, P);
  if (u <= 0.0) return vec3(0.0);
  float v = min(1.0, u / LN_SWELL);
  vec2 l = LN_LAMP_S * R, sg = LN_S0 * pow(l / LN_S0, vec2(pow(u, LN_GROW)));
  vec2 d = (px - lnLamp(P) * R) / sg;
  return LN_LAMP_AMP * (l.x * l.y) / (sg.x * sg.y) * u * v * v * exp(-0.5 * dot(d, d)) * mix(LN_LANTERN, DR_LAMP, u);
}

// ---- The click into Photography (opens.js cover 5, reveal 5) -------------------------------------
// One light, where the click was, through the same lens as the seam's: a point that focus slips off
// into a disc, the iris closing it to a core with the lantern's one sunstar while the page's exposure
// falls away with the stop (1/N²); then, on the new page, the iris reopens, the disc becomes a pool and
// the pool rises into the safelight. Analytic: no plan, no units, nothing allocated.
//   The light at px of a disc of radius r about O (front focus, the curved 7-blade iris of sagitta p),
// peak I, and its sunstar (star: the gate, as the discs' S(8, 16, N)).
vec3 lnClickLight(vec2 px, vec2 O, float r, float p, float I, float star, vec3 col) {
  vec2 v = px - O;
  float d = length(v), phi = atan(v.y, v.x);
  float b = r * (1.0 - p * 0.5 * (1.0 + cos(7.0 * (phi - LN_TH0))));
  float se = sqrt(0.09 + 0.002 * r * r);
  float rho = min(d / max(r, 1e-3), 1.0);
  vec3 L = col * I * (1.0 - smoothstep(-2.5 * se, 2.5 * se, d - b)) * (0.8 + 0.2 * (1.0 - rho * rho));
  if (star > 0.0) {
    float t = d / (0.115 * R.y * (1.0 + 0.04 * sin(T * 0.9)));
    if (t < 1.0) {
      float D = abs(mod(phi - LN_TH0 + LN_PI / 14.0, LN_PI / 7.0) - LN_PI / 14.0);
      float perp = d * sin(D), sw = 0.55 * (1.0 - 0.4 * t) + 0.5;
      float ray = exp(-0.5 * perp * perp / (sw * sw)) * pow(1.0 - t, 1.5) / (1.0 + d / 12.0);
      L += col * star * (0.605 * ray + 0.132 * exp(-d / 7.0) * (1.0 - t));
    }
  }
  return L;
}
// A disc's widest radius (at f/2, focus well off it), and its peak at radius r: its light held as it
// shrinks, (Rm/r)^½, as the seam's discs are, to at most four times.
float lnClickRm() { return 0.09 * min(R.x, R.y); }
float lnClickI(float r) { return 0.5 * min(4.0, sqrt(lnClickRm() / r)); }

// The cover (E: 0 → 1.04). The page is the exposure: it falls with the stop as the iris closes, to the
// darkroom's black (all of it by E 0.95); the light warms to the accent as it closes to its core.
vec4 lensCover(vec2 px, vec2 O, float E) {
  float on = smoothstep(0.0, 0.1, E), dz = smoothstep(0.06, 0.42, E);
  float N = exp2(1.0 + 4.0 * smoothstep(0.42, 0.86, E));
  float r = max(lnClickRm() * dz * 2.0 / N, 1.0);
  vec3 col = mix(LN_LANTERN, LN_ACCENT, smoothstep(0.6, 0.95, E));
  vec3 Lt = lnClickLight(px, O, r, 0.03 * smoothstep(2.8, 16.0, N), lnClickI(r) * on, smoothstep(8.0, 16.0, N), col);
  // The sharp point's own faint bloom, gone as focus leaves it.
  Lt += col * 0.25 * exp(-length(px - O) / (4.0 + 0.02 * min(R.x, R.y))) * on * (1.0 - dz);
  float a = max(1.0 - (1.0 - 0.4 * dz) * 4.0 / (N * N), smoothstep(0.8, 0.95, E));
  vec2 uv = px / R;
  float mv = (0.94 + 0.06 * noise(px * 0.02)) * (1.0 - 0.35 * pow(abs(uv.x - 0.5) * 1.6, 2.0));
  vec3 L = Lt * mv;
  return vec4(drCompose(px, DR_BG, 0.0, 0.0, 0.0) * a + L, max(a, min(1.0, max(L.r, max(L.g, L.b)))));
}

// The reveal (e: 0 → 1), behind the new page: the iris reopens (f/32 → f/2) and the star goes; the
// disc, turning the safelight's colour, becomes two pools (its spread, r/2 a side; its peak) that rise
// to the lamp above the frame and widen geometrically into its glow and its bloom, flux following, until
// they are drGlow and drLamp themselves; the tray and the dust are exposed as they come. From e 0.97 it
// is the room itself.
vec3 lensReveal(vec2 px, vec2 O, float e) {
  if (e >= 0.97) return sceneDarkroom(px);
  float k = smoothstep(0.0, 0.3, e), N = exp2(5.0 - 4.0 * k);
  float Rm = lnClickRm(), r = max(Rm * 2.0 / N, 1.0), I = lnClickI(r);
  vec3 pc = LN_RED_AMP * DR_RED + LN_LAMP_AMP * DR_LAMP;
  float pm = max(pc.r, max(pc.g, pc.b));
  float u = smoothstep(0.22, 0.93, e), sh = smoothstep(0.0, 0.3, u);
  vec2 mu = mix(O, LN_TOP * R, u * u * (3.0 - 2.0 * u));
  vec3 Lt = (1.0 - sh) * lnClickLight(px, mu, r, 0.03 * smoothstep(2.8, 16.0, N), I, smoothstep(8.0, 16.0, N), mix(LN_ACCENT, pc / pm, k));
  vec2 s0 = vec2(0.5 * Rm), sg = s0 * pow(LN_GLOW_S * R / s0, vec2(u)), sl = s0 * pow(LN_LAMP_S * R / s0, vec2(u));
  vec2 dg = (px - mu) / sg, dl = (px - mu) / sl;
  float g = sh * mix(I / pm, 1.0, u), Gg = exp(-0.5 * dot(dg, dg)), Gl = exp(-0.5 * dot(dl, dl));
  vec3 light = DR_BG + Lt + g * (LN_RED_AMP * DR_RED * Gg + LN_LAMP_AMP * DR_LAMP * Gl);
  float eR = smoothstep(0.55, 1.0, u);
  return drCompose(px, light, g * Gg, eR, eR);
}

vec3 groundLens(vec2 q, vec2 px, float P) {
  if (P <= LN_DARK.x || uLensTier < 0.5) return P < 0.5 ? sceneFolio(px) : sceneDarkroom(px);
  if (P >= LN_END) return sceneDarkroom(px);
  vec2 uv = px / R;
  // The room: the darkroom's black as night falls on the glass; from 0.74 the darkroom itself, its
  // walls lit by the pools as they land (summit by summit, in climbing order) and by the lantern's,
  // its tray exposed as the window goes, its dust (gD) taken over from the discs as they settle.
  float vig = 1.0 - 0.35 * pow(abs(uv.x - 0.5) * 1.6, 2.0), nz = 0.94 + 0.06 * noise(px * 0.02);
  vec3 room = smoothstep(LN_DARK.x, LN_DARK.y, P) * DR_BG * nz * vig;
  if (P > LN_RISE.x) {
    float u = smoothstep(LN_ROOM.x, LN_ROOM.y, P), glow;
    vec3 light;
    if (uLensPool.z > 0.5) { lnPools(px, light, glow); light += DR_BG + lnLampPool(px, P); }
    else { glow = drGlow(px) * u; light = DR_BG + DR_RED * glow * 0.62 + DR_LAMP * drLamp(px) * u * 0.3; }
    room = mix(light * nz * vig, drCompose(px, light, glow, u, smoothstep(LN_SETTLE.x, LN_SETTLE.y, P)), smoothstep(LN_RISE.x, 0.80, P));
  }
  // How much of the window is left: none once the field is no longer drawn (the discs then draw over
  // the room themselves, on the canvas).
  float keep = 1.0 - smoothstep(LN_RISE.x, LN_OFF, P);
  if (keep <= 0.0) return room;
  lensSet(P);
  vec2 rh = (px - 0.5 * R) / length(0.5 * R);
  float s = lnFocus(P), r2 = dot(rh, rh), c = lnCoC(LN_GLASS, s, lnStop(P), r2);
  // Sharp where the circle is under 1.5 px, gathered from 4 px; once focus has left the glass, sharp
  // down to the circle f/32 leaves (the night photograph is the live window, its field not drawn).
  float cN = lnCoC(LN_GLASS, s, 32.0, r2);
  // As the iris reopens the field is drawn again (from 0.745): the gather takes the window over within
  // 0.02, so the live window and the gather are not both paid for across the room's arrival.
  float beta = (1.0 - smoothstep(max(1.5, 1.05 * cN), max(4.0, 1.6 * cN), c)) * (1.0 - smoothstep(LN_RISE.x + 0.005, LN_RISE.x + 0.025, P));
  vec3 win = beta < 1.0 ? lnGather(px, c, rh) : vec3(0.0);
  if (beta > 0.0) win = mix(win, sceneFolioLin(px), beta);
  // The discs (LENS_UNITS), drawn into the acc over the whole screen: their own fades are their own
  // (those that carry on into the room do not go with the window).
  vec3 acc = uLensTier > 2.5 ? texture(uLensAcc, vec2(px.x / R.x, 1.0 - px.y / R.y)).rgb : vec3(0.0);
  vec3 film = fgDisp(lnFilm((keep * win + acc) * lnExposure(P), smoothstep(LN_OPEN.x, LN_OPEN.y, P)));
  // Over the room: screened while the window is whole, laid over it (as the discs are once they draw
  // on the canvas, from LN_OFF) as the window goes.
  float mf = max(film.r, max(film.g, film.b));
  return film + room * (1.0 - mix(film, vec3(mf), 1.0 - keep));
}
`;

// ---- The discs (LENS_UNITS) ----------------------------------------------------------------------
// One instanced draw, a quad per source in the plan (lens-plan.js select(): the lantern, the summits'
// red glass, the tarns, the seed bubbles and came crowns the lantern lights), each the circle of
// confusion of its light: c across (the glass at 1 m, the lantern's reflection at 1.75 m), wider toward
// the corners (Petzval) and cut there to a cat's eye by the barrel (the floor's gather, the same
// circle), round through a curved 7-blade iris (its corners never more than 3% out while the discs are
// large), and over it all the Airy disc of the aperture, which is what is left of a point at f/32.
// Front focus: centre a little brighter, no rim. A disc's light stays on its source as the iris closes:
// per pixel ∝ (c_B3/c)^½, so the discs brighten as they shrink back onto their sources.
//   The seeds and crowns stand for the window's own glints only while the glass is soft (gGlint): at
// f/32 the window is sharp again and its own bubbles and came crowns are back. The summits, tarns and
// the lantern stay, as round cores, the lantern growing its one sunstar: 14 rays (7 blades, odd), 11°
// off the came's axes, tapering, at most 0.12 of the screen's height, breathing ±4%.
//   The gather: as the iris reopens each summit's core gives itself to its pool (the floor's), the
// lantern to its lamp, and the seeds, crowns and tarns each travel, as the glass goes soft again, to a
// mote of the room's (the plan's third texel: a point of dust in the beam, a near mote, a glint on the
// tray), their depth with them, so that they come into focus where the room has them: far dust sharp,
// near dust soft, the tray's glints just short of focus. There they take the mote's own light and
// shape (λ), and as the room's dust comes up under them (LN_SETTLE) they go: the room's, exactly.
//   Into the acc (tier A: linear light, the ground adds it before the exposure), or onto the canvas
// (tier B: as film, 1 − e^(−kE), screened over the ground); from LN_OFF, when the window is gone, onto
// the canvas over the room (both tiers), developed.
const LANTERN = 0, SUMMIT = 1, TARN = 2, SEED = 3;

const DISCS_VS = /* glsl */ `
uniform vec2 uPointer;    // the window's pointer (CSS px), as the scene's
uniform float uPtrOn;
uniform vec4 uKeep;       // the text the room keeps clear (glsl/darkroom.js drKeep)
${photoGLSL()}
vec2 R;
float T;
vec2 PTR;
${DR_CONE}${DR_MOTES}
${OPTICS}
// The discs' light at B3 (linear, before the exposure): the lantern; a summit's red glass; a tarn; a
// seed bubble and a came crown, as the lantern lights them (LN_LIT px its reach in a 1425 × 900 frame,
// as √area elsewhere: folio.js's night).
const float LN_K_LAMP = ${f(1.1)}, LN_K_SUMMIT = ${f(0.35)}, LN_K_TARN = ${f(0.2)}, LN_K_SEED = ${f(0.88)}, LN_K_CROWN = ${f(0.46)};
// What the dusk still gives a seed or a crown far from the lantern: ghosts, just above the black.
const float LN_DUSK = 0.0006;
const float LN_LIT = 215.0, LN_AREA = 1425.0 * 900.0, LN_CAP = 8.0, LN_B3_N = 1.41421;
// A bubble's glint: how squarely it faces the lantern, its own (log-uniform over e^±1.3, mean 1).
const float LN_GLINT_SPREAD = 2.6, LN_GLINT_MEAN = ${f((Math.exp(1.3) - Math.exp(-1.3)) / 2.6)};
// The seedy glass's tints (glsl/folio.js FG_TINT, bands 0–2: the only ones with seed bubbles).
// The came's brass, as its crown gives back the lantern (glsl/folio.js BRASS, its red 1).
const vec3 LN_BRASS = vec3(1.0, .805, .478);
const vec3 LN_SEED_TINT[3] = vec3[3](vec3(.78, .86, .84), vec3(.84, .9, .9), vec3(.95, .86, .66));
// The journey to a mote: when it sets out (between these, by the source's hash), how long it takes; how
// far it bows off the straight line (of its length).
const vec3 LN_TRIP = vec3(0.79, 0.02, 0.18);
const float LN_BOW = 0.08;
// The landing: the motes' shape and light over these (λ); the discs' own light giving way to the motes'.
const vec2 LN_LAND = vec2(1.0, 1.04);
out vec2 vO;              // the fragment, from the disc's centre (CSS px)
flat out vec2 vP;         // the disc's centre (CSS px)
flat out vec4 vD;         // the disc's radius (px), its edge's softness σ, iris sagitta, the barrel's radius (px)
flat out vec2 vC;         // the barrel's circle: its centre, from the disc's (px)
flat out vec3 vCol;       // the peak's light
flat out vec4 vS;         // the sunstar: its rays' light, their length (px); the halo's; unused
flat out vec3 vB;         // the exposure, what is left of the discs (LN_SETTLE), the film's weight
flat out vec4 vL;         // the mote it lands as (0 none, 1 point, 2 near, 3 glint), its radius, λ, the mote's light's weight
flat out vec4 vM;         // the mote's light (as the room shows it, before the vignette), its flux's share
void main() {
  R = uView; T = uTime; PTR = uPointer;
  int i = gl_InstanceID;
  vec4 a = texelFetch(uReach, ivec2(0, i), 0), b = texelFetch(uReach, ivec2(1, i), 0), tg = texelFetch(uReach, ivec2(2, i), 0);
  float P = transitP(uH);
  int kind = int(a.w + 0.5), lands = int(tg.z + 0.5);
  bool late = b.w > 0.5;
  // (The source's own hash, from its row: PCG.)
  uint hx = uint(i) * 747796405u + 2891336453u;
  hx = ((hx >> ((hx >> 28u) + 4u)) ^ hx) * 277803737u;
  float hs = float((hx >> 22u) ^ hx) / 4294967295.0;
  float glint = exp(LN_GLINT_SPREAD * (hs - 0.5)) / LN_GLINT_MEAN;
  // The window's sources while there is a window, and on into the room until it has their light; those
  // that join late (a mote with no source of its own left) only as the window goes.
  if (P <= LN_DARK.x || P >= LN_SETTLE.y || (late && P <= LN_RISE.x)) { gl_Position = GONE; return; }
  float m = min(uView.x, uView.y), kv = sqrt(m / 900.0);
  // The lantern where the window has it (folio.js's fgShade): the pointer's, or idling, handed to the
  // lens's own path over LN_HAND, so its reflection and the light it casts are one place throughout.
  vec2 idle = uView * vec2(.8, .9) + vec2(sin(uTime * .21), cos(uTime * .17)) * 34.0;
  vec2 lamp = mix(mix(idle, uPointer, uPtrOn), lnLamp(P) * uView, smoothstep(LN_HAND.x, LN_HAND.y, P));
  vec2 src = kind == ${LANTERN} ? lamp : uRegion.xy + a.xy, v = src;
  float z = a.z;
  // Where it lands, as the room has it now (glsl/darkroom.js drCompose, mote for mote: the cell the plan
  // chose, its own wander): the mote's centre, its radius, its depth, its light.
  float tau = 0.0, lam = 0.0, rr = 0.0, kf = 1.0;
  vec3 rest = vec3(0.0);
  if (lands >= 1 && lands <= 3) {
    vec2 T0 = uRegion.xy + tg.xy, dst;
    float zt;
    if (lands == 1) {
      vec2 id = floor(T0 / 34.0);
      dst = (id + 0.5 + (hash2(id) - 0.5) * 0.5) * 34.0 + drBob(id);
      rr = 1.0; zt = 2000.0;
      rest = DR_DUST * 0.3 * drKeep(dst, 3.0) * (hash(id) > 0.9 ? 1.0 : 0.0);
    } else if (lands == 2) {
      float cn = 90.0 * kv;
      vec2 idn = floor(T0 / cn), hn = hash2(idn + 71.3);
      rr = mix(5.3, 10.2, hash(idn + 5.3)) * kv;
      dst = (idn + 0.5 + (hash2(idn + 17.9) - 0.5) * 0.6) * cn + 4.0 * kv * vec2(sin(T * 0.13 + hn.y * 30.0), sin(T * 0.11 + hn.y * 70.0));
      float gc = drGlow(dst);
      // (Its depth: where a circle that wide is in front of a 2 m focus at f/2.)
      zt = 2000.0 / (1.0 + 2.0 * rr / (42.4375 * kv));
      rest = DR_NEAR * min(1.3, 0.25 * gc * gc * gc * (7.0 / rr) * (7.0 / rr)) * drKeep(dst, rr) * (hn.x > 0.9 ? 1.0 : 0.0);
    } else {
      vec2 ig = floor(T0 / 24.0);
      dst = (ig + 0.5 + (hash2(ig + 5.7) - 0.5) * 0.55) * 24.0;
      rr = min(2.35 * kv, 5.1); zt = 1800.0;
      float lit = smoothstep(0.12, 0.5, drCrest(dst)) * (0.55 + 0.45 * hash(ig + 3.3));
      float tr = smoothstep(0.66, 0.86, dst.y / uView.y) * smoothstep(LN_ROOM.x, LN_ROOM.y, P);
      rest = DR_CREST * lit * tr * (0.4 + drGlow(dst)) * 0.5 * drKeep(dst, rr) * (hash(ig + 9.1) > 0.35 ? 1.0 : 0.0);
    }
    tau = smoothstep(LN_TRIP.x + LN_TRIP.y * hs, LN_TRIP.x + LN_TRIP.y * hs + LN_TRIP.z, P);
    vec2 dv = dst - src;
    v = mix(src, dst, tau) + LN_BOW * sin(3.14159 * tau) * (hs < 0.5 ? 1.0 : -1.0) * vec2(-dv.y, dv.x);
    z = 1.0 / mix(1.0 / a.z, 1.0 / zt, tau);
    lam = smoothstep(LN_LAND.x, LN_LAND.y, P);
  }
  // A summit's core gives itself to its pool as its climb comes round (the floor's), and goes up with it.
  float climb = kind == ${SUMMIT} ? lnClimb(P, b.z) : 0.0;
  if (climb > 0.0) v = mix(v, LN_TOP * uView, pow(climb, LN_PATH));
  vec2 rh = (v - 0.5 * uView) / length(0.5 * uView);
  float r2 = dot(rh, rh);
  float s = lnFocus(P), N = lnStop(P);
  float cg = lnCoCm(z, s, N, r2, m), dA = lnAiry(N, m);
  float cB3 = lnCoCm(a.z, lnFocus(LN_OPEN.y), LN_B3_N, r2, m);
  float ce = sqrt(cg * cg + 0.25 * dA * dA);
  vec2 dl = src - lamp;
  float lr = LN_LIT * sqrt(uView.x * uView.y / LN_AREA), lit = exp(-dot(dl, dl) / (lr * lr));
  vec3 col;
  float on;
  if (kind == ${LANTERN}) {
    // (Its light rises into the lamp's: the floor's pool.)
    float u = smoothstep(LN_RISE.x, LN_RISE.y, P);
    col = mix(LN_LANTERN, DR_LAMP, u) * LN_K_LAMP;
    on = smoothstep(LN_DARK.x, LN_DARK.x + 0.13, P) * (1.0 - u);
  }
  else if (kind == ${SUMMIT}) { col = vec3(1.0, .17, .085) * LN_K_SUMMIT * clamp(sqrt(b.x * 44.0), .6, 1.6) * (.35 + .65 * lit); on = lnDiscsOn(P, m) * (1.0 - smoothstep(0.0, 0.3, climb)); }
  else if (kind == ${TARN}) { col = vec3(.5, .78, .82) * LN_K_TARN * clamp(sqrt(b.x) / 6.0, .5, 1.5) * (.3 + .7 * lit); on = lnDiscsOn(P, m); }
  else if (kind == ${SEED}) { col = LN_LANTERN * mix(LN_LANTERN, LN_SEED_TINT[clamp(int(b.y + 0.5), 0, 2)], .3) * LN_K_SEED * clamp(sqrt(b.x / 2.0), .5, 2.5) * glint * (LN_DUSK + lit); on = lnGlint(P, m); }
  else { col = LN_LANTERN * LN_BRASS * LN_K_CROWN * clamp(sqrt(b.x) / 7.0, .5, 2.0) * glint * (LN_DUSK + lit); on = lnGlint(P, m); }
  // Those that land nowhere go with the window; those that join late bring only the mote's light.
  if (lands == 0) on *= 1.0 - smoothstep(LN_RISE.x, LN_OFF, P);
  if (late) on = 0.0;
  col *= on * min(LN_CAP, sqrt(cB3 / ce));
  // The sunstar: the iris's edges diffract once it is small (from f/8, whole by f/16).
  float star = kind == ${LANTERN} ? on * smoothstep(8.0, 16.0, N) : 0.0;
  // The mote's light comes in as the window goes (its weight), at the disc's size its flux spread over
  // it, the mote's own once landed.
  float w = lands >= 1 && lands <= 3 ? smoothstep(LN_OFF, 1.0, P) : 0.0;
  if (max(col.r, max(col.g, col.b)) < 1e-4 && star <= 0.0 && w * max(rest.r, max(rest.g, rest.b)) < 1e-4) { gl_Position = GONE; return; }
  // The edge: the Airy disc's width, and the spherical aberration of a fast lens, which leaves a disc
  // in front of the focus soft-edged (a twentieth of its radius).
  float r = 0.5 * cg, sA = 0.172 * dA;
  if (lands == 1) kf = 2.22 / (r * r + 2.22);
  else if (lands >= 2) kf = (rr / max(r, rr)) * (rr / max(r, rr));
  // Landing: the mote's size, round (the iris and the barrel let go of it).
  r = mix(r, rr, lam);
  float se = sqrt(sA * sA + 0.09 + 0.002 * r * r);
  float Lr = 0.115 * uView.y * (1.0 + 0.04 * sin(uTime * 0.9));
  // The barrel: a circle 1.6 of the disc's, offset outward so that it clears the disc over the
  // frame's middle and cuts 0.6 of its radius at the corners (as the gather's), as r̂².
  float rl = sqrt(r2), rb = 1.6 * r + 3.0 * se;
  vC = (1.0 - lam) * (0.6 + 0.6 * r2) * r * rh / max(rl, 1e-4);
  vD = vec4(r, se, (1.0 - lam) * 0.028 * smoothstep(1.4, 16.0, N), rb);
  vCol = col;
  vS = vec4(star * LN_K_LAMP * 0.55, Lr, star * LN_K_LAMP * 0.12, 0.0);
  vB = vec3(lnExposure(P), 1.0 - smoothstep(LN_SETTLE.x, LN_SETTLE.y, P), smoothstep(LN_OPEN.x, LN_OPEN.y, P));
  vL = vec4(float(w > 0.0 ? lands : 0), rr, lam, w);
  vM = vec4(rest, kf);
  // The quad: round the cat's eye (its middle, half the cut outward), or the star, or the mote. (Grown
  // by that shift, 0.3 r̂² r, since across r̂ the eye still reaches r from the source; the mote's own
  // round, and at least its glow's 6 px.)
  float h = r + 3.0 * se + 1.5 + 0.3 * r2 * r * (1.0 - lam);
  if (w > 0.0) h = max(h, (lands == 1 ? 6.0 : rr + 1.5) + 0.3 * r2 * r);
  if (star > 0.0) h = max(h, Lr + 2.0);
  vec2 cen = v + (star > 0.0 ? vec2(0.0) : 0.3 * rh * rl * r * (1.0 - lam));
  vec2 xy = cen + (QUAD[gl_VertexID] * 2.0 - 1.0) * h;
  vO = xy - v;
  vP = v;
  gl_Position = vec4(xy.x / uView.x * 2.0 - 1.0, 1.0 - xy.y / uView.y * 2.0, 0.0, 1.0);
}
`;

const DISCS_FS = /* glsl */ `
uniform float uLnOut;     // 0: into the acc; 1: onto the canvas, screened (tier B); 2: onto the canvas, laid over the room
vec2 R;
${DR_CONE}
in vec2 vO;
flat in vec2 vP;
flat in vec4 vD;
flat in vec2 vC;
flat in vec3 vCol;
flat in vec4 vS;
flat in vec3 vB;
flat in vec4 vL;
flat in vec4 vM;
void main() {
  R = uView;
  float r = vD.x, p = vD.z;
  float d = length(vO), fw = max(fwidth(vO.x), fwidth(vO.y));
  float se = sqrt(vD.y * vD.y + 0.25 * fw * fw);
  float phi = atan(vO.y, vO.x);
  // The aperture: a curved 7-blade iris (its blades' middles a sagitta p in from the circle), cut by
  // the barrel; its edge the Airy disc's width, or the pixel's.
  float b = r * (1.0 - p * 0.5 * (1.0 + cos(7.0 * (phi - LN_TH0))));
  float sd = max(d - b, length(vO - vC) - vD.w);
  float sd0 = max(-r * (1.0 - p), length(vC) - vD.w);
  float cov = (1.0 - smoothstep(-2.5 * se, 2.5 * se, sd)) / max(1.0 - smoothstep(-2.5 * se, 2.5 * se, sd0), 1e-3);
  // Front focus: brighter in the middle, falling a fifth to the edge; no rim.
  float rho = min(d / max(r, 1e-3), 1.0);
  float dS = cov * (0.8 + 0.2 * (1.0 - rho * rho));
  vec3 I = vCol * dS;
  if (vS.x > 0.0) {
    float t = d / vS.y;
    if (t < 1.0) {
      // The ray nearest the fragment: 14 of them, every π/7 from 11°.
      float D = abs(mod(phi - LN_TH0 + LN_PI / 14.0, LN_PI / 7.0) - LN_PI / 14.0);
      float perp = d * sin(D), sw = 0.55 * (1.0 - 0.4 * t) + 0.5 * fw;
      float ray = exp(-0.5 * perp * perp / (sw * sw)) * pow(1.0 - t, 1.5) / (1.0 + d / 12.0);
      I += LN_LANTERN * (vS.x * ray + vS.z * exp(-d / 7.0) * (1.0 - t));
    }
  }
  if (uLnOut < 0.5) { o = vec4(I, 0.0); return; }
  // Tier B: screened over the ground as the ground's own film would take it (its toe keeps the far,
  // dim discs as dark as tier A's), on the screen's curve.
  vec3 F = pow(clamp(lnFilm(I * vB.x, vB.z), 0.0, 1.0), vec3(1.0 / 2.2));
  if (uLnOut < 1.5) { o = vec4(vB.y * F, 0.0); return; }
  // Over the room: the disc as the film has it, giving way to the mote it lands as (glsl/darkroom.js
  // drCompose's: a point of dust lit by the glow where it is; a near mote, centre-bright; a glint), its
  // light first spread over the disc (kf), the mote's own once landed; under the room's vignette.
  vec3 mc = F;
  int lk = int(vL.x + 0.5);
  if (lk > 0) {
    vec2 px = vP + vO;
    float rS;
    if (lk == 1) rS = exp(-d * d * 0.5) * drGlow(px);
    else if (lk == 2) { float q = min(d / vL.y, 1.0); rS = (0.8 + 0.2 * (1.0 - q * q)) * clamp((vL.y - d) / 0.6 + 0.5, 0.0, 1.0); }
    else rS = clamp((vL.y - d) / 0.6 + 0.5, 0.0, 1.0);
    float vig = 1.0 - 0.35 * pow(abs(px.x / R.x - 0.5) * 1.6, 2.0);
    mc = mix(F, vM.rgb * mix(vM.a * dS * (lk == 1 ? drGlow(px) : 1.0), rS, vL.z) * vig, vL.w);
  }
  o = vB.y * vec4(mc, max(mc.r, max(mc.g, mc.b)) * (1.0 - vL.z));
}
`;

export const LENS_UNITS = {
  lensDiscs: { vs: DISCS_VS, fs: `${OPTICS}${DISCS_FS}`, verts: 6, blend: 'add' },
};
