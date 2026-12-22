// Liquid Cosmos (Science): deep space and liquid metal, watched by instruments. An emission nebula
// in violet and teal over a dark field; stars at three depths that shift a little with the pointer;
// a dozen supergiants (giants.js), black bodies seen through a telescope's spider vanes;
// drops of liquid chrome drifting like cells or small worlds, reflecting the nebula with thin-film
// colour (one follows the pointer and merges with the rest); and the instruments: brackets that
// track the larger drops, a faint coordinate grid and a slow scan.
import { GIANTS_GLSL } from '../giants.js';
import { paletteGLSL } from '../palette.js';
import { SKY } from '../dew-config.js';
export const COSMOS = /* glsl */ `
${GIANTS_GLSL}
${paletteGLSL()}

vec3 cosmosSky(vec2 px) {
  vec2 uv = px / R;
  vec2 q = vec2(px.x / R.y, uv.y);
  float n1 = fbm(q * 1.6 + vec2(T * 0.006, 0.0));
  float n2 = fbm(q * 3.1 - vec2(0.0, T * 0.004) + n1);
  float cloud = smoothstep(0.42, 0.9, n2) * smoothstep(1.15, 0.1, length((uv - vec2(0.72, 0.3)) * vec2(1.0, 1.4)));
  // Thin haze where the cloud is thin, its dense filaments in the palette's other colour, a bright heart.
  vec3 col = COS_BG + mix(SKY_BODY, SKY_DENSE, smoothstep(0.45, 0.95, cloud)) * cloud + SKY_CORE * pow(cloud, 3.0);
  float far = smoothstep(0.5, 0.95, fbm3(q * 2.2 + 7.0)) * smoothstep(0.9, 0.0, length(uv - vec2(0.15, 0.85)));
  col += SKY_FAR * far;
  // Dust lanes across the cloud, dimming and tinting what is behind them.
  col *= mix(vec3(1.0), SKY_DUST, smoothstep(0.55, 0.8, fbm3(q * 5.0 + 3.0)) * cloud);
  return col;
}

// Science → Racing: its progress (+ 10) while it photographs Science, 0 otherwise; and the same while
// glsl/dew.js draws Science live (gSkyP, -9 otherwise). Each star condenses into a drop at its own time
// (dew-plan.js skyStars, the same hash): its light gathers, brightening, and it is gone from the sky.
// The pointer's parallax eases off first, so the stars are where the plan has them. (Each hash is read
// through a triangle wave, uniform still but continuous where it wraps, so the GPU's last bits never
// move a star far from the plan's; any the plan has not are gone by the end.)
float tri(float h) { return 1.0 - abs(2.0 * h - 1.0); }
vec2 tri(vec2 h) { return 1.0 - abs(2.0 * h - 1.0); }
uniform float uSkyP;
float gSkyP = -9.0;
vec3 cosmosStars(vec2 px) {
  vec3 c = vec3(0.0);
  float sp = uSkyP > 0.0 ? uSkyP - 10.0 : gSkyP;
  float par = uPtrOn * (1.0 - smoothstep(-0.2, 0.2, sp));
  for (int l = 0; l < 3; l++) {
    float fl = float(l);
    float sc = 46.0 - fl * 12.0;
    vec2 p = (px + (PTR - R * 0.5) * (0.004 + fl * 0.006) * par) / sc;
    vec2 id = floor(p), f = fract(p) - 0.5;
    float b = tri(hash(id + fl * 3.1));
    if (b < 0.86 - fl * 0.05) continue;
    float pc = ${SKY.c0.toFixed(4)} + ${SKY.span.toFixed(4)} * tri(hash(id + vec2(fl * 7.7, 23.0)));
    float gone = max(smoothstep(pc - 0.002, pc + 0.008, sp), smoothstep(${(SKY.c0 + SKY.span + 0.004).toFixed(4)}, ${(SKY.c0 + SKY.span + 0.02).toFixed(4)}, sp));
    if (gone >= 1.0) continue;
    float d = length(f - (tri(hash2(id + fl * 17.0)) - 0.5) * 0.8) * sc;
    float tw = 0.65 + 0.35 * sin(T * (1.2 + b * 3.0) + b * 40.0);
    vec3 tint = mix(STAR_COOL, STAR_WARM, tri(hash(id + 9.0)));
    c += tint * exp(-d * d / (0.9 + fl * 0.6)) * (0.5 + fl * 0.35) * tw * (1.0 + 1.6 * smoothstep(pc - 0.02, pc, sp)) * (1.0 - gone);
  }
  return c;
}

// The supergiants: a black body's colour, a bright core, a halo of scattered light and four diffraction
// spikes from the telescope's spider vanes, breathing slowly. Science → Racing marks each spent once it
// has exploded (gGiantGone, glsl/dew.js).
float gGiantGone[GIANT_N] = float[GIANT_N](${'0.0, '.repeat(13)}0.0);
vec3 cosmosGiants(vec2 px) {
  vec3 c = vec3(0.0);
  int n = R.x < 700.0 ? 8 : GIANT_N;
  for (int k = 0; k < GIANT_N; k++) {
    if (k >= n) break;
    float keep = 1.0 - gGiantGone[k];
    if (keep <= 0.0) continue;
    vec4 g = GIANT_POS[k];
    vec2 d = px - R * g.xy;
    if (abs(d.x) > 90.0 || abs(d.y) > 90.0) continue;
    float s = g.w, r2 = dot(d, d);
    float breathe = 1.0 + .06 * sin(T * (.35 + .07 * float(k)) + float(k) * 2.1);
    float core = exp(-r2 / (2.0 * s * s)) * 1.6 + exp(-sqrt(r2) / (s * 5.0)) * .25;
    float spikes = exp(-abs(d.y) / .7) * exp(-abs(d.x) / (s * 22.0)) + exp(-abs(d.x) / .7) * exp(-abs(d.y) / (s * 22.0));
    c += GIANT_COL[k] * (core + spikes * .45) * g.z * breathe * keep;
  }
  return c;
}

// What the chrome reflects: the nebula overhead, a black horizon, a cyan rim light from the right.
vec3 spaceEnv(vec3 r) {
  float y = -r.y;
  vec3 c = mix(ENV_LOW, ENV_HIGH, smoothstep(-0.2, 0.9, y));
  c += ENV_TOP * smoothstep(0.55, 0.95, y) * 0.5;
  c += ENV_RIM * pow(max(r.x, 0.0), 6.0) * 0.8;
  return mix(c, vec3(0.01), exp(-pow((y + 0.05) / 0.08, 2.0)) * 0.7);
}

// Science → Racing (glsl/dew.js) moves these drops as the cold turns them to water: per drop, an
// offset from its place (xy), how much of its wobble and pointer-following it keeps (z), how far it
// has turned to water (w), and its radius' scale. At rest (and everywhere but that seam) none of this
// changes anything.
vec4 gDrop[6] = vec4[6](vec4(0.0, 0.0, 1.0, 0.0), vec4(0.0, 0.0, 1.0, 0.0), vec4(0.0, 0.0, 1.0, 0.0),
                        vec4(0.0, 0.0, 1.0, 0.0), vec4(0.0, 0.0, 1.0, 0.0), vec4(0.0, 0.0, 1.0, 0.0));
float gDropScale[6] = float[6](1.0, 1.0, 1.0, 1.0, 1.0, 1.0);
float gWet = 0.0;   // cosmosField: how far the drop field at this point has turned to water
// Science → Racing's scroll: how far each drop has frozen toward bursting (0 → 1), the field's share of
// it at this point and the drop that leads there (glsl/dew.js dewChromeIce draws the frost and cracks).
float gDropIce[6] = float[6](0.0, 0.0, 0.0, 0.0, 0.0, 0.0);
float gIce = 0.0;
int gIceDrop = 0;
uniform float uNoDrops;   // 1 while Science → Racing snapshots Science without its drops (dew.js adds them live)
vec3 dewDropWater(vec2 G, float F, vec2 px);   // glsl/dew.js
vec3 dewChromeIce(vec3 face, vec2 px);         // glsl/dew.js

vec3 cosmosDrop(int i) {
  float t = T * 0.16;
  vec4 m = gDrop[i];
  vec3 b;
  if (i == 0) b = vec3(R * vec2(0.78, 0.32) + vec2(sin(t), cos(t * 0.8)) * 26.0 * m.z, R.y * 0.15);
  else if (i == 1) b = vec3(R * vec2(0.62, 0.62) + vec2(cos(t * 0.9), sin(t * 1.1)) * 40.0 * m.z, R.y * 0.07);
  else if (i == 2) b = vec3(R * vec2(0.92, 0.74) + vec2(sin(t * 1.3) * 30.0, cos(t) * 20.0) * m.z, R.y * 0.055);
  else if (i == 3) b = vec3(R * vec2(0.88, 0.1) + vec2(sin(t * 1.7), cos(t * 1.4)) * 18.0 * m.z, R.y * 0.04);
  else if (i == 4) b = vec3(R * vec2(0.1, 0.86) + vec2(cos(t * 1.2), sin(t)) * 22.0 * m.z, R.y * 0.05);
  else b = vec3(mix(R * vec2(0.7, 0.46) + vec2(sin(t * 2.0), cos(t * 1.6)) * 50.0 * m.z, PTR, uPtrOn * 0.85 * m.z), R.y * 0.035);
  return vec3(b.xy + m.xy, b.z * gDropScale[i]);
}

float cosmosField(vec2 px, out vec2 grad) {
  float F = 0.0, wet = 0.0, ice = 0.0, kMax = 0.0;
  grad = vec2(0.0);
  for (int i = 0; i < 6; i++) {
    vec3 b = cosmosDrop(i);
    vec2 d = px - b.xy;
    float d2 = dot(d, d) + 1.0;
    float k = b.z * b.z / d2;
    F += k;
    wet += k * gDrop[i].w;
    ice += k * gDropIce[i];
    if (k > kMax) { kMax = k; gIceDrop = i; }
    grad += -2.0 * k / d2 * d;
  }
  gWet = wet / max(F, 1e-6);
  gIce = ice / max(F, 1e-6);
  return F;
}

// Only the expanding remnants in the scroll illuminate this horizon.
// Its default is zero in the live diagram, snapshots and click sequence.
float gHorizon = 0.;
vec3 cosmosMetal(vec3 n) {
  vec3 r = reflect(vec3(0.0, 0.0, -1.0), n);
  float fres = pow(1.0 - n.z, 1.6);
  vec3 surface = spaceEnv(r) * 1.1 + cosFilm(fres * 1.2 + n.x * 0.4 + T * 0.02) * fres * 0.95
    + pow(max(dot(r, normalize(vec3(-0.4, -0.7, 0.6))), 0.0), 40.0) * 0.9;
  if(gHorizon>0.){
    float altitude=r.y+.15*r.x+.36;
    float strip=exp(-mix(11.,42.,uNight)*altitude*altitude);
    vec3 reflected=mix(vec3(.53,.74,.93),vec3(.86,.34,.064),uNight);
    surface+=gHorizon*(reflected*strip*(.51+.36*r.z)-surface*vec3(.09,.11,.14));
  }
  return surface;
}

// Science's drops over a background: chrome, or water once the cold has turned them (gDrop).
vec3 cosmosDrops(vec3 col, vec2 px) {
  vec2 G;
  float F = cosmosField(px, G);
  float w = fwidth(F) + 1e-4;
  float inside = smoothstep(1.0 - w, 1.0 + w, F);
  col += COS_GLOW * smoothstep(0.35, 1.0, F) * 0.12 * (1.0 - inside);
  if (inside > 0.0) {
    float flat_ = 1.0 - 0.7 * smoothstep(1.3, 3.2, F);
    vec3 n = normalize(vec3(-G * 70.0 * flat_, 1.0));
    vec3 face = gWet >= 1.0 ? dewDropWater(G, F, px) : cosmosMetal(n);
    if (gWet > 0.0 && gWet < 1.0) face = mix(face, dewDropWater(G, F, px), gWet);
    if (gIce > 0.0) face = dewChromeIce(face, px);
    col = mix(col, face, inside);
  }
  return col;
}

// Leave the planet-sized silhouettes quiet behind the working diagram.
// Gravity restores their reflections as the ice takes shape.
float gChrome = .1;
uniform vec4 uSkyCopy, uSkyMeter;
float skyClearance(vec2 px, vec4 box) {
  vec2 d = abs(px - box.xy - .5*box.zw) - .5*box.zw;
  return smoothstep(0.,clamp(.064*R.x,31.,82.),length(max(d,0.)));
}
vec3 sceneCosmos(vec2 px) {
  // Extinguish only the sharp reflections in the reader's line of sight.
  // The sky keeps all its depth, and the lights return at their original
  // positions as the lettering moves out of the way of the next shot.
  float clear=1.;
  if (uSkyCopy.z>0.) clear=min(mix(.035,1.,skyClearance(px,uSkyCopy)),
                              mix(.07,1.,skyClearance(px,uSkyMeter)));
  float chrome = gChrome*clear;
  vec3 col = cosmosSky(px) + (cosmosStars(px) + cosmosGiants(px))*clear;
  vec3 quiet = col;
  vec2 G;
  float F = uNoDrops > 0.5 ? 0.0 : cosmosField(px, G);
  float w = fwidth(F) + 1e-4;
  float inside = smoothstep(1.0 - w, 1.0 + w, F);
  col += COS_GLOW * smoothstep(0.35, 1.0, F) * 0.12 * (1.0 - inside);
  if (inside > 0.0) {
    float flat_ = 1.0 - 0.7 * smoothstep(1.3, 3.2, F);
    vec3 n = normalize(vec3(-G * 70.0 * flat_, 1.0));
    vec3 face = cosmosMetal(n);
    if (gWet > 0.0) face = mix(face, dewDropWater(G, F, px), gWet);
    if (gIce > 0.0) face = dewChromeIce(face, px);
    col = mix(col, face, inside);
  }
  // Brackets track the three larger drops.
  for (int i = 0; i < 3; i++) {
    vec3 b = cosmosDrop(i);
    vec2 ad = abs(px - b.xy);
    float half_ = b.z * 1.45;
    float onEdge = smoothstep(1.2, 0.0, abs(max(ad.x, ad.y) - half_));
    col += COS_ACCENT * onEdge * step(half_ - 14.0, min(ad.x, ad.y)) * 0.6;
  }
  vec2 g = abs(fract(px / 96.0) - 0.5) * 96.0;
  col += COS_ACCENT * smoothstep(0.9, 0.0, min(g.x, g.y)) * 0.035 * smoothstep(0.0, 0.5, px.x / R.x);
  // Now and then a meteor: a thin streak with a cyan head, every 11 s, somewhere new each time.
  float mk = floor(T / 11.0), mt = fract(T / 11.0) * 11.0;
  if (mt < 0.9) {
    vec2 m0 = R * vec2(0.2 + 0.7 * hash(vec2(mk, 1.0)), 0.05 + 0.35 * hash(vec2(mk, 2.0)));
    vec2 md = normalize(vec2(-0.85, 0.5));
    vec2 head = m0 + md * mt * 900.0;
    vec2 rel = px - head;
    float along = dot(rel, -md), across = abs(dot(rel, vec2(-md.y, md.x)));
    float trail = smoothstep(260.0, 0.0, along) * step(0.0, along) * exp(-across * across / 1.6);
    col += (COS_ACCENT * 0.6 + vec3(0.8)) * (trail * 0.7 + exp(-dot(rel, rel) / 10.0)) * sin(PI * mt / 0.9);
  }
  float sy = mod(T * 60.0, R.y * 1.6) - R.y * 0.3;
  col += COS_ACCENT * exp(-pow((px.y - sy) / 30.0, 2.0)) * 0.03;
  vec2 uv = px / R;
  vec3 sky = mix(quiet,col,chrome);
  float vignette = 1.0 - 0.3 * pow(length(uv - 0.5) * 1.2, 2.0);
  // Sunlight scatters most strongly near the left horizon. Keep the
  // nebula saturated and the metal drops reflective in the blue distance.
  vec2 distanceToCloud = (uv-vec2(.79,.44))*vec2(1.38,1.26);
  float deep = 1.-smoothstep(.04,.93,dot(distanceToCloud,distanceToCloud));
  vec3 blue = mix(vec3(.75,.884,.995),vec3(.224,.553,.88),deep);
  vec3 day = blue + (1.-blue) * (sky-.025) * vec3(1.36,1.4,1.1);
  day = mix(day,sky,inside*chrome);
  return mix(day,sky*vignette,uNight);
}
`;
