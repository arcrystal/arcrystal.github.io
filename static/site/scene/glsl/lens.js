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
//   At P ≤ −0.13 the ground is the Outdoors window exactly (its hooks at rest); from 1.08, the darkroom
// exactly. The discs over this floor are Stage 4's; the pools that land on the glow, Stage 5's.
import { LENS, MIRROR } from '../lens-plan.js';

const f = x => Number(x).toFixed(5);
const v2 = a => `vec2(${f(a[0])}, ${f(a[1])})`;
const L = LENS;

export const LENS_GLSL = /* glsl */ `
uniform sampler2D uLensField;   // the window's field (lensField), linear light (tier A) or its root (B)
uniform sampler2D uLensAcc;     // the discs (Stage 4)
uniform float uLensTier;        // 0: no lens; 1: tier B (RGBA8, √ of linear); 2: tier A (RGBA16F)

const float LN_F = ${f(L.f)}, LN_KV = ${f(L.kv)}, LN_PETZ = ${f(L.petzval)}, LN_GLASS = ${f(L.z.glass)};
const vec2 LN_OPEN = ${v2(L.open)}, LN_CLOSE = ${v2(L.close)}, LN_REOPEN = ${v2(L.reopen)};
const vec2 LN_DARK = ${v2(L.dark)}, LN_HAND = ${v2(L.hand)}, LN_RISE = ${v2(L.rise)};
const vec2 LN_ROOM = ${v2(L.room)}, LN_SETTLE = ${v2(L.settle)};
const vec2 LN_IDLE = ${v2(MIRROR.idle)}, LN_WALK = ${v2(L.lamp.walk)}, LN_TOP = ${v2(L.lamp.top)};
const float LN_OFF = ${f(L.fieldOff)}, LN_END = ${f(L.surface[0])};
// The lantern, once the lens has it: brighter than the pointer's, as daylight leaves the glass.
const float LN_LAMP_GAIN = 1.6;

// lens-plan.js's clock, mirrored (tools/site/tests/lens.test.mjs pins the knots).
float lnStop(float P) { return exp2(3.0 - 2.5 * smoothstep(LN_OPEN.x, LN_OPEN.y, P) + 4.5 * smoothstep(LN_CLOSE.x, LN_CLOSE.y, P) - 4.0 * smoothstep(LN_REOPEN.x, LN_REOPEN.y, P)); }
float lnFocus(float P) { return 1000.0 / (1.0 - 0.5 * smoothstep(LN_OPEN.x, LN_OPEN.y, P)); }
float lnExposure(float P) { return sqrt(8.0 / lnStop(min(P, LN_OPEN.y))); }
vec2 lnLamp(float P) {
  return mix(mix(LN_IDLE, LN_WALK, smoothstep(LN_OPEN.x, LN_OPEN.y, P)), LN_TOP, smoothstep(LN_RISE.x, LN_RISE.y, P));
}
// A source z mm away, the lens focused at s, at f/N: its circle of confusion (CSS px across), wider
// toward the corners (r2: 1 at the corner).
float lnCoC(float z, float s, float N, float r2) {
  return (LN_F / N) * LN_F * abs(z - s) / (z * (s - LN_F)) * LN_KV * sqrt(min(R.x, R.y) / 900.0) * (1.0 + LN_PETZ * r2);
}

// The window's hooks (glsl/folio.js) at P: how far night has fallen; the lantern on the lens's path.
void lensSet(float P) {
  gNight = smoothstep(LN_DARK.x, LN_DARK.y, P);
  gLamp = vec4(lnLamp(P) * R, LN_LAMP_GAIN, smoothstep(LN_HAND.x, LN_HAND.y, P));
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
// it (a second circle, offset outward: a cat's eye). 32 taps on a golden-angle spiral, each from the
// mip level whose texels are about the taps' spacing; fewer taps for a small disc (8 at 3 px).
vec3 lnGather(vec2 px, float c, vec2 rh) {
  float r = 0.5 * c, n = clamp(ceil(0.9 * c * c), 8.0, 32.0);
  float tpc = float(textureSize(uLensField, 0).x) / max(uRegion.z, 1.0);
  float lod = max(0.0, log2(sqrt(3.14159 / n) * r * tpc) + 0.5);
  vec2 cut = -0.6 * rh;
  vec3 sum = vec3(0.0);
  float wsum = 0.0;
  for (int i = 0; i < 32; i++) {
    if (float(i) >= n) break;
    float rho = sqrt((float(i) + 0.5) / n), th = float(i) * 2.39996323;
    vec2 o = rho * vec2(cos(th), sin(th));
    float w = (0.8 + 0.2 * (1.0 - rho * rho)) * clamp((1.0 - length(o - cut)) * r / 1.2 + 0.5, 0.0, 1.0);
    if (w <= 0.0) continue;
    sum += lnFieldAt(px + o * r, lod) * w;
    wsum += w;
  }
  return wsum > 0.0 ? sum / wsum : lnFieldAt(px, lod);
}

// The film: a toe that keeps the blacks black, a shoulder that rolls the highlights off rather than
// clipping them (H&D), per channel; w how far it has taken over from the screen's straight line.
// (The window's light can dip a hair below zero, its panes' angle term; that is black, as on the screen,
// not a point on the toe's other branch, which has a pole at −TOE.)
vec3 lnFilm(vec3 x, float w) {
  const float K = 0.6, TOE = 0.002;
  x = max(x, 0.0);
  vec3 toe = x * x / (x + TOE);
  vec3 sh = K + (1.0 - K) * (1.0 - exp(-(toe - K) / (1.0 - K)));
  vec3 film = mix(toe, sh, step(K, toe));
  return mix(x, film, w);
}

vec3 groundLens(vec2 q, vec2 px, float P) {
  if (P <= LN_DARK.x || uLensTier < 0.5) return P < 0.5 ? sceneFolio(px) : sceneDarkroom(px);
  if (P >= LN_END) return sceneDarkroom(px);
  vec2 uv = px / R;
  // The room: the darkroom's black as night falls on the glass; from 0.74 the darkroom itself, its
  // safelight and tray exposed as the window goes (the pools that land on its glow are Stage 5's).
  float vig = 1.0 - 0.35 * pow(abs(uv.x - 0.5) * 1.6, 2.0);
  vec3 room = smoothstep(LN_DARK.x, LN_DARK.y, P) * DR_BG * (0.94 + 0.06 * noise(px * 0.02)) * vig;
  if (P > LN_RISE.x) {
    float u = smoothstep(LN_ROOM.x, LN_ROOM.y, P);
    float glow = drGlow(px) * u, lamp = drLamp(px) * u;
    vec3 light = DR_BG + DR_RED * glow * 0.62 + DR_LAMP * lamp * 0.3;
    room = mix(room, drCompose(px, light, glow, u, smoothstep(LN_SETTLE.x, LN_SETTLE.y, P)), smoothstep(LN_RISE.x, 0.80, P));
  }
  // How much of the window is left: none once the field is no longer drawn.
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
  vec3 film = fgDisp(lnFilm(win * lnExposure(P), smoothstep(LN_OPEN.x, LN_OPEN.y, P)));
  return 1.0 - (1.0 - keep * film) * (1.0 - room);
}
`;
