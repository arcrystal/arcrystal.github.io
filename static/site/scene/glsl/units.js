// Transit units: the pieces that fly across a seam, one program per kind, drawn instanced over the
// seam's ground (transit.js). Each unit's place is computed from its seed and the seam's progress
// alone (no state), so scrolling back un-builds it. A unit carries the upper world's colour where it
// leaves and the lower world's where it lands, read from the snapshots (uTexA, uTexB).
//
// Space: the strip in CSS px (x right, y down) with z toward the viewer; project() adds the
// perspective of a camera FOCAL px in front of the screen's centre.
import { NOISE } from './common.js';
import { FLIGHT, SEAM_TEX } from './flight.js';
import { ACCRETION_COMMON, MIRROR_GLINT } from './accretion.js';
import { TRACK_GLSL, RUBBER } from '../track-plan.js';
import { DEW, FIELD, FREEZE, CLICK, SKY, SHARD_TEXELS, WORLDS, STARDUST, ICE_SPRAY } from '../dew-config.js';
import { PALETTE, rgb } from '../palette.js';
import { photoGLSL } from '../photo-palette.js';
import { LENS_UNITS } from './lens.js';
import { WORLD_PATHS, WORLD_SKIN, WORLD_OPTICS, WORLDS_VS, WORLDS_FS, MEETS_VS, MEETS_FS, MOTES_VS, MOTES_FS, STREAM_VS, STREAM_FS, TRAILS_VS, TRAILS_FS } from './worlds.js';
import { RING_VS, RING_FS } from './ring-debris.js';
import { INK_VS, INK_FS } from './science-ink.js';
import { RIVER_VS, RIVER_FS, STARDUST_VS, STARDUST_FS } from './whirlpool.js';
const pv3 = h => `vec3(${rgb(h).map(x => x.toFixed(4)).join(', ')})`;

const HEAD = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
#define PI 3.14159265
#define TAU 6.28318531
uniform vec4 uRegion;
uniform vec2 uView;
uniform float uTime;
uniform float uH;         // the seam's progress p
uniform float uVel;
uniform vec4 uGrid;
uniform vec4 uGrid2;
uniform int uFirst;
uniform float uClick;     // 1: a click's cover (only Science's cubes read it)
uniform vec2 uO;          // the click's origin
uniform int uPass;        // Science's cubes: 0 those behind the axis, 1 those in front, 2 all
uniform sampler2D uTexA;
uniform highp sampler2D uTexB;
`;

export const VHEAD = HEAD + NOISE + FLIGHT + SEAM_TEX + /* glsl */ `
const float FOCAL = 1100.0;
vec4 project(vec3 p) {
  vec2 v = uRegion.xy + p.xy;
  vec2 c = uView * 0.5;
  float w = (FOCAL - min(p.z, 700.0)) / FOCAL;
  vec2 s = c + (v - c) / w;
  return vec4(vec2(s.x / uView.x * 2.0 - 1.0, 1.0 - s.y / uView.y * 2.0) * w, 0.0, w);
}
const vec4 GONE = vec4(2.0, 2.0, 2.0, 1.0);
vec2 tUV(vec2 q) { return vec2(q.x / uRegion.z, 1.0 - q.y / uRegion.w); }
vec3 rotAxis(vec3 v, vec3 k, float a) { float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c); }
float smoother(float x) { x = clamp(x, 0.0, 1.0); return x * x * x * (x * (x * 6.0 - 15.0) + 10.0); }
ivec2 cellOf(int id, int cols) { return ivec2(id % cols, id / cols); }
// The two triangles of a quad, corners 0..1.
const vec2 QUAD[6] = vec2[6](vec2(0, 0), vec2(1, 0), vec2(1, 1), vec2(0, 0), vec2(1, 1), vec2(0, 1));
`;

export const FHEAD = HEAD + /* glsl */ `
out vec4 o;
vec2 tUV(vec2 q) { return vec2(q.x / uRegion.z, 1.0 - q.y / uRegion.w); }
vec3 spectrum(float x) { return 0.5 + 0.5 * cos(TAU * (x + vec3(0.0, 0.33, 0.67))); }
const vec3 EMBER = vec3(0.910, 0.706, 0.396);
const vec3 BRASS = vec3(0.804, 0.647, 0.384);
${photoGLSL()}
const vec3 INK_BLACK = vec3(0.110, 0.102, 0.090);
const vec3 INK_INDIGO = vec3(0.184, 0.290, 0.420);
`;

// ---- About Me → Science, and a click into Science: cubes in a vortex --------------------------------
// Which cube an instance is, where it leaves and where it lands, and its flight u; false when it is
// not in flight. A seam's: one a cell, as planned (lerp.js vortexPlan, in uReach: the cell it lands
// on, when it leaves, and, at that cell, when it lands). A click's: out of the axis between the click
// and the cell it builds, on away from the click (vortexAt).
export const VORTEX_UNIT = /* glsl */ `
bool vortexUnit(inout ivec2 c, out vec2 home, out vec2 dest, out float drop, out float ax, out float u) {
  vec2 cell = uGrid.zw, S = uRegion.zw;
  if (uClick > 0.5) {
    if (c.y >= int(uGrid.y)) return false;
    ax = uO.x;
    dest = (vec2(c) + 0.5) * cell;
    drop = (dest.y - uO.y) * VX_CLICK_DROP;
    home = vec2(2.0 * ax - dest.x, dest.y - drop);
    float far = dest.y > uO.y ? S.y - uO.y : uO.y;
    float along = abs(dest.y - uO.y) / max(far, 1.0), across = abs(dest.x - ax) / max(max(ax, S.x - ax), 1.0);
    float v = vortexClickV(vortexClickA(along, across, vortexJit(dest, vec2(c))), uH);
    u = mix(VX_CLICK_U0, 1.0, v);
    return v > 0.0 && v < 1.0;
  }
  if (c.y >= int(uGrid.y)) return false;
  vec4 plan = texelFetch(uReach, c, 0);
  int di = int(plan.x + 0.5), cols = int(uGrid.x);
  ivec2 d = ivec2(di % cols, di / cols);
  float land = texelFetch(uReach, d, 0).z;
  ax = S.x * 0.5;
  home = (vec2(c) + 0.5) * cell;
  dest = (vec2(d) + 0.5) * cell;
  drop = 0.0;
  u = clamp((transitP(uH) - plan.y) / max(land - plan.y, 1e-3), 0.0, 1.0);
  return u > 0.0 && u < 1.0;
}
`;

// Each cube rides the flow: it turns with it about the leaning axis, so after its odd number of half
// turns its paper face is underneath and its other face, carrying the sky of the cell it lands in,
// is up, and it rocks about its own radius on the way; its sides are liquid chrome. A click's take
// the colour of their speed (vortexHue) and have no paper face. A seam's ride the ring (vortexOrbit),
// shrinking in the wind to leave the spiral open, their edges catching a warm light, drawn in two
// passes round it (uPass): those behind the axis first, as a see-through shell of pale glass, and
// those in front after it, solid.
export const CUBE_FRAME = /* glsl */ `const vec3 NRM[6] = vec3[6](vec3(0, 0, 1), vec3(0, 0, -1), vec3(1, 0, 0), vec3(-1, 0, 0), vec3(0, 1, 0), vec3(0, -1, 0));
const vec3 TU[6] = vec3[6](vec3(1, 0, 0), vec3(1, 0, 0), vec3(0, 1, 0), vec3(0, 1, 0), vec3(1, 0, 0), vec3(1, 0, 0));
const vec3 TV[6] = vec3[6](vec3(0, 1, 0), vec3(0, 1, 0), vec3(0, 0, 1), vec3(0, 0, 1), vec3(0, 0, 1), vec3(0, 0, 1));
float gTh, gTilt, gWob, gTum;
vec3 gTax;
// The cube's frame: tumbled about its own axis (whole turns, so it lands square), rocked about its
// radius, turned with the flow about the axis, leant with it.
vec3 orient(vec3 v) {
  v = rotAxis(v, gTax, gTum);
  v = rotAxis(v, vec3(1.0, 0.0, 0.0), gWob);
  v = rotAxis(v, vec3(0.0, -1.0, 0.0), gTh);
  float ct = cos(gTilt), st = sin(gTilt);
  return vec3(v.x, v.y * ct + v.z * st, v.z * ct - v.y * st);
}
`;
const CUBES_VS = VHEAD + VORTEX_UNIT + /* glsl */ `
out vec2 vQ;
flat out int vFace;
out vec3 vN;
out vec2 vL;
out float vMid;
out vec3 vHue;
out float vBack;
out float vAl;
flat out vec3 vTangent, vBitangent;
flat out float vCast;
${CUBE_FRAME}void main() {
  ivec2 c = cellOf(gl_InstanceID + uFirst, int(uGrid.x));
  vec2 home, dest; float drop, ax, u;
  if (!vortexUnit(c, home, dest, drop, ax, u)) { gl_Position = GONE; return; }
  vec2 cell = uGrid.zw;
  float r1 = hash(vec2(c) + 1.7), r3 = hash(vec2(c) + 9.1);
  // Its own pace and place round the axis, so the cubes swirl through the vortex, not as rows.
  vec3 ch = vortexCharacter(vec2(c));
  // The casting starts on the cell's clock, before the individual pace warp.
  vCast = smoothstep(VX_CLICK_U0, VX_CLICK_U0 + 0.21, u);
  u = vortexPace(u, ch.x);
  vec3 pos;
  float k, spin;
  vAl = 1.0;
  vBack = 0.0;
  if (uClick > 0.5) {
    float rc = vortexRc(uRegion.zw);
    pos = vortexAt(home, drop, ax, rc * (0.35 + 0.65 * r1), ch.z, ch.y, u, gTh, gTilt);
    // Brake the last arc into the socket with zero velocity at contact.
    float dock = smoothstep(0.86, 1.0, u);
    pos = mix(pos, vec3(dest, 0.0), dock);
    gTh = mix(gTh, ch.z * PI, dock);
    gTilt *= 1.0 - dock;
    k = vortexDepth(u);
    spin = vortexSpin(u);
    float core = 1.0 - smoothstep(0.35, 1.3, abs(pos.x - ax) / rc);
    vBack = k * (1.0 - smoothstep(-0.38 * rc, 0.06 * rc, pos.z));
    vAl = (1.0 - 0.52 * core * (1.0 - smoothstep(0.82, 0.98, u))) * (1.0 - 0.59 * vBack);
  } else {
    float rad;
    pos = vortexOrbit(home, dest, vec2(c), u, transitP(uH), uTime, uRegion.zw, gTh, k, rad);
    gTilt = VX_TILT * k;
    spin = 0.3 + 0.2 * r1;
    // Restless in the wind, even while the page is still.
    float ph = r3 * TAU;
    pos += k * vec3(sin(uTime * 1.7 + ph) * 6.0, sin(uTime * 2.3 + ph * 1.3) * 8.0, sin(uTime * 1.3 + ph * 0.7) * 6.0);
    if ((uPass == 0 && pos.z >= 0.0) || (uPass == 1 && pos.z < 0.0)) { gl_Position = GONE; return; }
    // Solid in front of the axis; round the back, a see-through shell.
    vBack = k * (1.0 - smoothstep(-0.35 * rad, 0.05 * rad, pos.z));
    vAl = 1.0 - 0.62 * vBack;
  }
  pos.y += k * clamp(uVel, -3.0, 3.0) * 20.0;
  gWob = sin(PI * u) * (r3 - 0.5) * 2.2;
  gTax = normalize(vec3(hash(vec2(c) + 3.1) - 0.5, hash(vec2(c) + 4.2) - 0.5, hash(vec2(c) + 6.4) - 0.5) + 1e-3);
  gTum = TAU * smoother(u) * (r3 < 0.5 ? 1.0 : 2.0);
  // Hot flecks grow into facets, then expand to the full grid only at touchdown.
  float airborne = 0.32 + 0.20 * r3;
  float size = uClick > 0.5 ? mix(airborne * sqrt(vCast), 1.0, smoothstep(0.88, 1.0, u))
                            : mix(1.0, airborne, k);
  int f = gl_VertexID / 6;
  vec2 kq = QUAD[gl_VertexID % 6] * 2.0 - 1.0;
  vec3 n = NRM[f];
  vec3 half_ = vec3(cell * 0.5, min(cell.x, cell.y) * 0.5) * size;
  if (uClick > 0.5) pos.z -= half_.z * (1.0 - smoothstep(0.0, 0.12, k));
  vec3 rn = orient(n);
  vec3 faceC = pos + rn * dot(abs(n), half_);
  vec3 eye = vec3(uView * 0.5 - uRegion.xy, FOCAL);
  if (dot(rn, eye - faceC) <= 0.0) { gl_Position = GONE; return; }
  vTangent = orient(TU[f]);
  vBitangent = orient(TV[f]);
  vec3 P = faceC + vTangent * kq.x * dot(TU[f], half_) + vBitangent * kq.y * dot(TV[f], half_);
  vec2 off = kq * cell * 0.5;
  vFace = f == 0 ? (uClick > 0.5 ? 2 : 0) : f == 1 ? 1 : 2;
  // Half a turn about the upright axis mirrors the back face left to right.
  vQ = f == 0 ? home + off : dest + vec2(-off.x, off.y);
  vN = rn;
  vL = kq;
  vMid = k;
  vHue = vortexHue(spin);
  gl_Position = project(P);
}`;

const CUBES_FS = FHEAD + NOISE + FLIGHT + /* glsl */ `
in vec2 vQ;
flat in int vFace;
in vec3 vN;
in vec2 vL;
in float vMid;
in vec3 vHue;
in float vBack;
in float vAl;
flat in vec3 vTangent, vBitangent;
flat in float vCast;
// Science's chrome (palette.js): what it reflects, a rim light each side, its thin film's sheen.
vec3 chrome(vec3 n) {
  float up = -n.y;
  vec3 c = mix(${pv3(PALETTE.env.low)}, ${pv3(PALETTE.env.high)} * 0.85, smoothstep(-0.3, 0.9, up));
  c += ${pv3(PALETTE.env.rim)} * pow(max(n.x, 0.0), 3.0) * 0.85;
  c += ${pv3(PALETTE.env.top)} * pow(max(-n.x, 0.0), 4.0) * 0.45;
  float fz = fract(n.z * 1.3 + up * 0.4) * 2.0;
  c += mix(mix(${pv3(PALETTE.film[0])}, ${pv3(PALETTE.film[2])}, smoothstep(0.0, 1.0, fz)), ${pv3(PALETTE.film[0])}, smoothstep(1.0, 2.0, fz)) * 0.16;
  return c;
}
void main() {
  vec3 n = normalize(vN);
  if (uClick > 0.5) {
    // Pull a highlight across the bevel as the face turns. At the start of
    // the cast, the hot edges close over the still-transparent face.
    vec2 bevel = smoothstep(vec2(0.67), vec2(1.04), abs(vL));
    float edge = max(bevel.x, bevel.y);
    vec2 slope = vL * (0.08 + bevel);
    n = normalize(n + slope.x * vTangent + slope.y * vBitangent);
    vec3 ray = reflect(vec3(0.0, 0.0, -1.0), n);
    float key = max(dot(n, normalize(vec3(-0.45, -0.65, 0.6))), 0.0);
    float glint = exp(-abs(ray.y + 0.25 * ray.x + 0.36) * 14.0);
    vec3 metal = chrome(ray) * (0.36 + 0.38 * key) + vHue * (0.13 + 0.41 * key);
    vec3 rim = mix(vec3(1.0, 0.66, 0.22), vec3(0.68, 0.94, 1.0), vCast);
    metal += rim * (edge * (0.24 + 0.55 * key) + glint * 0.83 + (1.0 - vCast) * 0.68);
    vec3 face = vFace == 1 ? texture(uTexB, tUV(vQ)).rgb : chrome(n) * 0.23;
    vec3 col = mix(face, metal, smoothstep(0.0, 0.14, vMid));
    col += rim * (0.12 + 0.32 * edge) * smoothstep(0.0, 0.045, vMid) * (1.0 - smoothstep(0.045, 0.18, vMid));
    float alpha = vAl * mix(edge, 1.0, vCast);
    o = vec4(col * alpha, alpha);
    return;
  }
  // The chrome sides glow only in the flow; settling, they darken, so a cube seen edge-on near the
  // screen's edge is a shadow, not a bright bar.
  // A paper cube's sides are paper until it is deep in the flow, so cubes lifting off the page read
  // as paper, not dark bars.
  vec3 side = mix(texture(uTexA, tUV(vQ)).rgb * (0.82 + 0.18 * n.z), chrome(n), smoothstep(0.2, 0.7, vMid));
  // A seam's cube carries Science blurred, as its cell will be until the vortex sharpens it.
  vec3 base = vFace == 0 ? texture(uTexA, tUV(vQ)).rgb : vFace == 1 ? vortexBlur(uTexB, vQ, uRegion.zw, 1.0) : side;
  vec3 L = normalize(vec3(-0.35, -0.6, 0.72));
  float dif = max(dot(n, L), 0.0);
  float spec = pow(max(dot(reflect(-L, n), vec3(0.0, 0.0, 1.0)), 0.0), 28.0);
  vec3 lit = base * (0.6 + 0.52 * dif) + spec * 0.4;
  // Its speed, in the flow's colours: strongest on the chrome sides, a wash over the faces. A seam's
  // keep more of their chrome, and their edges catch a warm light.
  vec3 hued = vHue * (0.45 + 0.75 * dif) + spec * 0.55;
  lit = mix(lit, hued, (vFace == 2 ? 0.4 : 0.18) * vMid);
  float edge = smoothstep(0.7, 1.0, max(abs(vL.x), abs(vL.y)));
  lit += (vec3(1.0, 0.6, 0.22) * 0.65 * edge + spec * 0.35) * vMid;
  vec3 col = mix(base, lit, smoothstep(0.0, 0.25, vMid));
  // Round the back: pale glass in the wind's colours.
  col = mix(col, vHue * 0.55 + 0.42, 0.6 * vBack);
  o = vec4(col * vAl, vAl);
}`;

// A click's two helical currents share a draw with the sparks they shed.
// Each instance has four quads. Spend the first ones on connected spans,
// keeping the rest for individual hot flecks even on a small display.
const CLICK_QUADS = 4;
const STREAKS_VS = VHEAD + /* glsl */ `
out vec2 vLocal;
out vec4 vLight;
flat out int vSpark;
// Project around the click's axis. The two wide turns tighten to a waist
// where the new metal forms, before opening toward the edges of the page.
vec3 coil(float s, float turn, float radius) {
  float flare = smoothstep(0.0, 0.45, abs(s));
  float r = vortexRc(uView) * (0.34 + 0.87 * flare) * radius;
  float angle = turn + TAU * (2.35 * s + 1.75 * uH);
  float z = 0.72 * r * sin(angle);
  vec2 p = uO + vec2(r * cos(angle), s * uView.y + z * sin(VX_TILT));
  float w = 1.0 - min(700.0, z * cos(VX_TILT)) / FOCAL;
  return vec3(0.5 * uView + (p - 0.5 * uView) / w, sin(angle));
}
void main() {
  const int QUADS = ${CLICK_QUADS};
  int id = gl_InstanceID * QUADS + gl_VertexID / 6;
  int steps = clamp(int(uGrid.x * uGrid.y) * QUADS / 12, 1, 144);
  vec2 k = QUAD[gl_VertexID % 6];
  vLocal = 2.0 * k - 1.0;
  bool spark = id >= 4 * steps;
  vSpark = spark ? 1 : 0;
  int arm = spark ? id % 2 : (id / steps) % 2;
  bool fine = !spark && id >= 2 * steps;
  float turn = PI * float(arm);
  float radius = 1.0;
  float s, brightness = 1.0;
  vec2 seed = vec2(id % 163, id / 163);
  vec2 scatter = hash2(seed + 3.4);
  if (spark) {
    vec2 birth = hash2(seed + 9.7);
    // A small share escape the braid into broad eccentric orbits.
    float spray = scatter.x * scatter.x * scatter.x;
    radius += (scatter.y - 0.28) * (0.21 + 2.9 * spray);
    turn += (birth.y - 0.5) * (0.26 + 4.4 * spray);
    s = 1.2 * fract(birth.x + uH * (0.12 + 0.17 * spray)) - 0.1 - uO.y / uView.y;
    float pulse = 0.5 + 0.5 * sin(uH * 31.0 + TAU * scatter.y + birth.y * 8.0);
    brightness = 0.25 + 0.82 * pulse * pulse;
  } else {
    s = 1.2 * (float(id % steps) + k.x) / float(steps) - 0.1 - uO.y / uView.y;
    if (fine) {
      turn += 0.18 + 0.09 * sin(s * 27.0 + 11.0 * uH);
      radius = 0.89;
    }
  }
  float along = abs(s * uView.y) / max(s > 0.0 ? uView.y - uO.y : uO.y, 1.0);
  float start = 0.34 * min(along, 1.0);
  float life = smoothstep(start, start + 0.16, uH) * (1.0 - smoothstep(start + 0.46, start + 0.66, uH));
  if (spark && life <= 0.0) { gl_Position = GONE; return; }
  vec3 p = coil(s, turn, radius);
  // For the continuous ribbons, sample along the axis. For each spark
  // sample forward in azimuth, so its tail follows its orbital velocity.
  vec2 chord = spark ? coil(s, turn + 0.024, radius).xy - p.xy
                     : coil(s + 0.001, turn, radius).xy - coil(s - 0.001, turn, radius).xy;
  vec2 dir = chord * inversesqrt(max(dot(chord, chord), 1e-6));
  float front = smoothstep(-0.8, 0.68, p.z);
  float width = fine ? 2.3 : 9.0;
  if (spark) {
    width = 1.35 + 2.1 * brightness;
    p.xy += dir * vLocal.x * (1.7 + 8.5 * scatter.y * scatter.y) * (0.64 + 0.62 * front);
  }
  p.xy += vec2(-dir.y, dir.x) * vLocal.y * width * (0.66 + 0.34 * front);
  vec3 hue = arm == 0 ? vec3(1.0, 0.47, 0.09) : vec3(0.06, 0.73, 1.0);
  if (spark && scatter.x > 0.7) hue = mix(hue, vec3(1.0, 0.76, 0.31), 0.65);
  vLight = vec4(hue, life * brightness * (0.23 + 0.77 * front));
  gl_Position = vec4((p.xy / uView * 2.0 - 1.0) * vec2(1.0, -1.0), 0.0, 1.0);
}`;

const STREAKS_FS = FHEAD + /* glsl */ `
in vec2 vLocal;
in vec4 vLight;
flat in int vSpark;
void main() {
  float d = vLocal.y * vLocal.y;
  if (vSpark == 1) d += 0.48 * vLocal.x * vLocal.x;
  float core = exp(-d * (vSpark == 1 ? 16.0 : 62.0));
  float halo = exp(-d * 4.6);
  float a = (0.86 * core + 0.23 * halo) * vLight.a;
  vec3 colour = vLight.rgb + vec3(0.74, 0.72, 0.57) * core;
  o = vec4(colour * a, a * 0.52);
}`;

const FLOW_FS = FHEAD + /* glsl */ `
in vec3 vCol;
in float vAl;
in float vSide;
void main() {
  float al = vAl * exp(-vSide * vSide * 2.2);
  o = vec4(vCol * al, al);
}`;

// ---- Racing → Outdoors: sheets, layer under layer ---------------------------------------------------
// One draw per layer (uLayer, the lowest first, so the sheets above pass over them), one instance per
// sheet (flight.js sheetAt). Each peels from one corner of its free edge (a page curl: half a turn
// round a cylinder, then laid back over itself), its underside bright gilt; once it lets go it flies
// up and away like paper: unrolling, cupping across, twisting along its length and fluttering as it
// tumbles. Its normal comes from the surface itself, so every bend catches the light. Its face: the
// ice (uTexA), the trail map, the vellum over the Outdoors page (uTexB).
const SHEETS_VS = VHEAD + /* glsl */ `
uniform int uLayer;
const int NS = 30, NW = 12;
out vec2 vQ;
out vec3 vN;
out vec3 vP;
out vec2 vSW;
out float vMid;
out float vCrease;
out float vLift;
vec3 gR;
vec2 gCtr, gCell;
float gRoll, gFly, gSide, gK, gCurl;
vec3 sheetPoint(float s, float w) {
  float rr = gRoll * (1.0 - 0.6 * gFly);
  float f = sheetFront(rr, w, gSide, gK);
  float L = gCell.y, R = L * gCurl;
  float x = gCtr.x - gCell.x * 0.5 + w * gCell.x, hinge = gCtr.y + gCell.y * 0.5;
  float yf = hinge - f * L, a = (s - f) * L;
  vec3 P;
  if (s <= f) P = vec3(x, hinge - s * L, 0.0);
  else if (a < PI * R) { float th = a / R; P = vec3(x, yf - R * sin(th), R * (1.0 - cos(th))); }
  else P = vec3(x, yf + (a - PI * R), 2.0 * R);
  if (gFly > 0.0) {
    vec3 c0 = vec3(gCtr.x, hinge - L * 0.5, R);
    vec3 d = P - c0;
    d.z += (w - 0.5) * (w - 0.5) * gCell.x * 1.4 * gFly * (gR.x - 0.35);
    d = rotAxis(d, vec3(0.0, 1.0, 0.0), gFly * (gR.y - 0.5) * 2.6 * (s - 0.5));
    d.z += gFly * (12.0 + 26.0 * gR.z) * sin(TAU * (s * 1.3 + w * 0.35) - uTime * 5.0 + gR.x * 6.3);
    vec3 ax = normalize(vec3(1.0, (gR.y - 0.5) * 1.2, (gR.z - 0.5) * 0.6));
    d = rotAxis(d, ax, gFly * PI * (1.0 + 1.4 * gR.y));
    P = c0 + d + vec3((gR.x - 0.5) * 240.0 * gFly + sin(uTime * 1.7 + gR.z * 9.0) * 10.0 * gFly,
                      -gFly * gFly * (hinge + L * 2.0), gFly * 300.0);
  }
  return P;
}
void main() {
  vec2 S = uRegion.zw;
  vec4 g = layerGrid(uLayer, S);
  int cols = int(g.x) + 1, rows = int(g.y);
  int id = gl_InstanceID;
  ivec2 c = ivec2(cols - 1 - id % cols, id / cols);
  if (c.y >= rows || (c.y % 2 == 0 && c.x == cols - 1)) { gl_Position = GONE; return; }
  gCtr = paneCentre(c, g);
  gCell = g.zw;
  float u = flightAt(layerA(uLayer, gCtr, S, sheetSeed(uLayer, c)), 0.5, transitP(uH));
  if (u <= 0.0 || u >= 1.0) { gl_Position = GONE; return; }
  gR = vec3(hash(vec2(c) + 2.9 + float(uLayer)), hash(vec2(c) + 7.7 + float(uLayer)), hash(vec2(c) + 4.4 + float(uLayer)));
  gSide = step(0.5, hash(vec2(c) + 2.9 + float(uLayer)));
  gK = sheetLead(uLayer, c);
  gCurl = sheetCurl(uLayer, c);
  gRoll = paneRoll(u);
  gFly = sheetFly(u);
  int qd = gl_VertexID / 6;
  vec2 k = QUAD[gl_VertexID % 6];
  float w = (float(qd % NW) + k.x) / float(NW);
  float s = (float(qd / NW) + k.y) / float(NS);
  vec3 P = sheetPoint(s, w);
  float e = 0.004;
  vec3 Ps = sheetPoint(min(s + e, 1.0), w) - sheetPoint(max(s - e, 0.0), w);
  vec3 Pw = sheetPoint(s, min(w + e, 1.0)) - sheetPoint(s, max(w - e, 0.0));
  vec3 N = normalize(cross(Ps, Pw) + vec3(0.0, 0.0, 1e-6));
  float f = sheetFront(gRoll * (1.0 - 0.6 * gFly), w, gSide, gK);
  vCrease = exp(-abs(s - f) * gCell.y / 5.0) * smoothstep(0.0, 0.06, gRoll) * (1.0 - gFly);
  vQ = vec2(gCtr.x - gCell.x * 0.5 + w * gCell.x, gCtr.y + gCell.y * 0.5 - s * gCell.y);
  vN = N;
  vP = P;
  vSW = vec2(s, w);
  vMid = sin(PI * u);
  vLift = max(smoothstep(f, f + 0.03, s), gFly);
  gl_Position = project(P);
}`;

const SHEETS_FS = FHEAD + NOISE + FLIGHT + /* glsl */ `
uniform int uLayer;
in vec2 vQ;
in vec3 vN;
in vec3 vP;
in vec2 vSW;
in float vMid;
in float vCrease;
in float vLift;
float h21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
void main() {
  // Still lying under a sheet of the layer above: hidden.
  float P = transitP(uH);
  for (int j = 0; j < SHEET_LAYERS; j++) {
    if (j >= uLayer) break;
    if (vLift < 0.5 && sheetHere(sheetAt(j, vQ, uRegion.zw, P))) discard;
  }
  vec3 n = normalize(vN);
  vec3 V = normalize(vec3(uView * 0.5 - uRegion.xy, 1100.0) - vP);
  bool front = dot(n, V) > 0.0;
  if (!front) n = -n;
  float nv = abs(dot(n, V));
  float fres = pow(1.0 - nv, 3.0);
  vec3 lamp = normalize(vec3(0.35, -0.55, 0.75));
  vec3 H = normalize(lamp + V);
  float dif = max(dot(n, lamp), 0.0);
  float spec = pow(max(dot(n, H), 0.0), 70.0);
  vec2 gc = floor(vQ * 0.42);
  vec3 gn = normalize(n + vec3(vec2(h21(gc), h21(gc + 7.3)) - 0.5, 0.0) * 0.9);
  float glit = pow(max(dot(gn, H), 0.0), 380.0) * step(0.8, h21(gc + 3.1)) * 7.0;
  float e = min(min(vSW.x, 1.0 - vSW.x), min(vSW.y, 1.0 - vSW.y));
  vec3 col;
  if (front) {
    vec3 face = uLayer == 0 ? texture(uTexA, tUV(vQ)).rgb : uLayer == 1 ? topoMap(vQ) : vellum(texture(uTexB, tUV(vQ)).rgb, vQ);
    vec3 tint = uLayer == 0 ? vec3(0.62, 0.8, 0.96) : vec3(1.0);
    vec3 lit = face * tint * (0.55 + 0.5 * dif);
    if (uLayer == 0) lit = mix(lit, vec3(0.16, 0.42, 0.74), smoothstep(0.22, 0.0, e) * 0.5);
    lit += vec3(0.9, 0.97, 1.0) * (fres * 0.4 + smoothstep(0.025, 0.0, e) * 0.6) + vec3(1.0, 0.95, 0.85) * spec * (uLayer == 0 ? 1.3 : 0.5);
    if (uLayer == 0) lit += spectrum(nv * 2.2 + vSW.y * 0.7) * fres * 0.4 + vec3(0.9, 0.97, 1.0) * glit;
    col = mix(face + (uLayer == 0 ? vec3(0.9, 0.97, 1.0) * glit * 0.4 : vec3(0.0)), lit, max(vLift, smoothstep(0.0, 1.0, vCrease)));
  } else if (uLayer == 0) {
    // The ice's underside: gilt, brushed along the roll, with the engraving pressed in.
    vec3 plate = texture(uTexB, tUV(vQ)).rgb;
    float l = dot(plate, vec3(0.299, 0.587, 0.114));
    vec3 gold = mix(vec3(0.42, 0.29, 0.11), vec3(0.95, 0.76, 0.4), 0.25 + 0.75 * dif);
    float brushed = pow(max(dot(n, H), 0.0), 18.0) * (0.6 + 0.4 * sin(vQ.x * 0.9 + vQ.y * 0.15));
    col = gold * (0.25 + 1.6 * l) + vec3(1.0, 0.93, 0.76) * (brushed * 0.2 + spec * 0.5 + glit * 0.9) + spectrum(fres * 1.5 + vSW.x) * fres * 0.3;
    col = mix(col, BRASS * 1.3, smoothstep(0.03, 0.0, e) * 0.6);
  } else {
    // Paper's back: the map's cream, its printing showing faintly through, mirrored; the vellum's pale
    // and translucent. Shaded by how it faces the lamp, so a curl reads by its light.
    vec3 back = uLayer == 1 ? mix(vec3(0.9, 0.87, 0.79), topoMap(vec2(2.0 * floor(vQ.x / 400.0) * 400.0 + 400.0 - vQ.x, vQ.y)), 0.18)
                            : vellum(texture(uTexB, tUV(vQ)).rgb * 0.6, vQ) * 1.05;
    col = back * (0.5 + 0.55 * dif) + vec3(1.0, 0.97, 0.9) * (spec * 0.35 + fres * 0.18);
  }
  col += vec3(1.0, 0.96, 0.86) * vCrease * 0.7;
  o = vec4(col, 1.0);
}`;

// Ice dust: where a sheet of ice rolls, a few of its facets break loose and drift down, twinkling,
// then fade. uGrid is the dust's own grid.
const GLITTER_VS = VHEAD + /* glsl */ `
out vec2 vK;
out vec3 vCol;
void main() {
  int cols = int(uGrid.x);
  ivec2 c = cellOf(gl_InstanceID + uFirst, cols);
  if (c.y >= int(uGrid.y) || hash(vec2(c) + 6.6) > 0.22) { gl_Position = GONE; return; }
  vec2 home = (vec2(c) + hash2(vec2(c) + 2.2)) * uGrid.zw;
  SheetAt a = sheetAt(0, home, uRegion.zw, transitP(uH));
  if (a.u <= 0.0 || a.u >= 1.0) { gl_Position = GONE; return; }
  // It breaks loose when the roll's front passes it.
  float roll = paneRoll(a.u);
  float loose = (1.0 - a.s + a.K * mix(a.w, 1.0 - a.w, a.side)) / (1.0 + a.K);
  float t = (roll - loose) / 0.35;
  if (t <= 0.0 || t >= 1.0) { gl_Position = GONE; return; }
  float r = hash(vec2(c) + 4.4);
  vec2 p = home + swirl(home * 1.3 + r * 20.0, uTime * 0.6) * t * 40.0 + vec2((r - 0.5) * 30.0, 70.0 * t * t);
  float tw = pow(0.5 + 0.5 * sin(uTime * (9.0 + 14.0 * r) + r * 40.0), 6.0);
  vec3 col = mix(vec3(0.85, 0.95, 1.0), gspec(r + uTime * 0.2), 0.35);
  vCol = col * (0.25 + 1.6 * tw) * (1.0 - t) * smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.85, 1.0, a.u));
  vK = QUAD[gl_VertexID % 6] * 2.0 - 1.0;
  gl_Position = project(vec3(p + vK * (1.2 + 2.2 * r) * (1.0 + tw), t * 120.0 * r));
}`.replace('void main() {', 'vec3 gspec(float x) { return 0.5 + 0.5 * cos(TAU * (x + vec3(0.0, 0.33, 0.67))); }\nvoid main() {');

const GLITTER_FS = FHEAD + /* glsl */ `
in vec2 vK;
in vec3 vCol;
void main() {
  float d = dot(vK, vK);
  // A small star: a soft core and a cross of rays.
  float g = exp(-d * 7.0) + (exp(-abs(vK.x) * 14.0) + exp(-abs(vK.y) * 14.0)) * exp(-d * 1.5) * 0.35;
  o = vec4(vCol * g, 0.0);
}`;

// The vortex's body (About Me → Science): flow lines on a perpetual loop, from wide at its base at
// the foot of the screen, in and up the core, quickening and stretching, to its top (flight.js
// vortexBand), where they spray out. They run on the clock, so the vortex keeps turning while the page
// is still, and reach as high as the seam has grown it: one vortex from base to top, never in pieces.
// uGrid.x * uGrid.y lines.
export const WIND_PATH = /* glsl */ `float gSpin, gBuf;
// A line of wind at s along its loop: in from wide at the base, closing in fast like a trumpet (the
// shape the cubes ride: flight.js vortexFunnel), up the core, quickening, and out at the top into the
// whirling rim the vortex climbs by. All of it turns with the vortex's spin (gSpin: the clock and the
// scroll), and gusts shake it.
vec3 flowAt(float s, float R0, float th0, float turns, float yb, float yt, float ax) {
  float k = min(s / 0.85, 1.0);
  float y = mix(yb, yt, pow(k, 1.15));
  // Open the throat inside the cubes' 0.35-radius orbit. The fine wind
  // and the dust it carries share this profile, including the flared rim.
  float r = mix(R0, R0 * 0.235 + 5.0, 1.0 - pow(1.0 - min(k / 0.55, 1.0), 2.6));
  float rim = smoothstep(0.78, 1.0, s);
  r = mix(r, R0 * (0.85 + 0.3 * gBuf), rim);
  // The rim lifts a little as it flares.
  y -= rim * 0.07 * uRegion.w;
  float th = th0 + gSpin + turns * TAU * (0.3 * s + 0.7 * smoothstep(0.05, 0.92, s)) + rim * 2.5;
  // Gusts.
  r += sin(s * 31.0 + uTime * 9.0 + th0 * 7.0) * (4.0 + 0.04 * R0);
  y += sin(s * 23.0 - uTime * 7.0 + th0 * 5.0) * 5.0;
  float Z = r * sin(th) * 0.8;
  return vec3(ax + r * cos(th), y + Z * sin(VX_TILT), Z * cos(VX_TILT));
}
vec3 onScreen(vec3 p) {
  vec2 v = uRegion.xy + p.xy, ctr = uView * 0.5;
  float w = (FOCAL - min(p.z, 700.0)) / FOCAL;
  return vec3(ctr + (v - ctr) / w, w);
}
`;
const FLOW_VS = VHEAD + /* glsl */ `
const int NSEG = 22;
const float TRAIL = 0.2;
out vec3 vCol;
out float vAl;
out float vSide;
${WIND_PATH}void main() {
  float id = float(gl_InstanceID);
  float r1 = hash(vec2(id, 1.3)), r2 = hash(vec2(id, 2.9)), r3 = hash(vec2(id, 4.1)), r4 = hash(vec2(id, 6.7));
  vec2 S = uRegion.zw;
  float P = transitP(uH);
  // Its spin: on the clock and with the scroll, so scrolling winds it up.
  gSpin = uTime * 1.4 + P * 50.0;
  // The wind's band: its base on the foot and its top climbing, until its base subsides up behind the
  // built page.
  vec2 band = vortexBand(P, S);
  float yb = band.y, yt = band.x, span = yb - yt;
  float life = smoothstep(0.0, 24.0, span) * step(-0.2 * S.y, yb);
  if (life <= 0.0) { gl_Position = GONE; return; }
  // It is born a ring of wind spinning flat at the foot, and the funnel rises from that ring's edge.
  float R0 = (0.25 + 0.75 * r1) * vortexWide(band, S);
  float turns = 1.5 + 2.5 * r2, th0 = r4 * TAU;
  gBuf = r3;
  float s = fract(uTime * (0.11 + 0.09 * r2) + P * 1.5 + r3);
  int seg = gl_VertexID / 6;
  vec2 k = QUAD[gl_VertexID % 6];
  float i = float(seg) + k.x, du = TRAIL / float(NSEG);
  float si = s - TRAIL + i * du;
  float sc = clamp(si, 0.0, 1.0);
  vec3 p3 = flowAt(sc, R0, th0, turns, yb, yt, S.x * 0.5);
  vec3 a = onScreen(p3);
  vec3 b = onScreen(flowAt(clamp(sc - du, 0.0, 1.0), R0, th0, turns, yb, yt, S.x * 0.5));
  vec3 b2 = onScreen(flowAt(clamp(sc + du, 0.0, 1.0), R0, th0, turns, yb, yt, S.x * 0.5));
  vec2 dir = b2.xy - b.xy;
  dir = dot(dir, dir) > 1e-4 ? normalize(dir) : vec2(1.0, 0.0);
  float spin = smoothstep(0.08, 0.6, sc) * (1.0 - smoothstep(0.85, 1.0, sc) * 0.5);
  float side = k.y * 2.0 - 1.0;
  float hw = mix(2.2, 1.55, spin) / a.z;
  vec2 px = a.xy + vec2(-dir.y, dir.x) * side * hw;
  float t = i / float(NSEG);
  // Behind the axis it dims, so you see the wind go round the back.
  float front = smoothstep(-R0 * 0.6, R0 * 0.4, p3.z);
  vCol = vortexHue(spin) * (0.85 + 0.45 * t) * (0.45 + 0.55 * front);
  vAl = pow(t, 1.2) * life * 0.85 * (0.5 + 0.5 * front) * step(0.0, si) * smoothstep(0.0, 0.04, sc) * (1.0 - smoothstep(0.95, 1.0, sc));
  // A little fainter round the core's foot, where most cubes ride, so they stand out.
  vAl *= 1.0 - 0.3 * exp(-pow((sc - 0.22) / 0.12, 2.0));
  vSide = side;
  gl_Position = vec4(px.x / uView.x * 2.0 - 1.0, 1.0 - px.y / uView.y * 2.0, 0.0, 1.0);
}`;

// ---- Science → Racing: the drops, cold from the card, the vacuum ------------------------------------
// The clumps' drops and the stars' beads (the plan's records); each freezing as the front from Racing's
// card reaches it and splitting into shards; the shards pulled along the field into the card, the
// lines they ride lit behind them. Positions in plan px, drawn in the strip's px.
const SNOW_FS = /* glsl */ `
uniform sampler2D uGas;
vec3 snowLin(vec3 c) { return c * c; }
vec3 snowDisp(vec3 c) { return sqrt(max(c, 0.0)); }
`;
const SNOW_HEAD = TRACK_GLSL + ACCRETION_COMMON + WORLD_PATHS + /* glsl */ `
vec4 raceProject(vec3 p) {
  if (uClick < .5 && acData(23).w > .5) {
    vec4 cam = gravityCamera(transitP(uH));
    vec2 aim = cam.xy * uRegion.zw / acData(0).xy;
    p.xy = .5*uRegion.zw + cam.z*(rot(cam.w)*(p.xy-aim));
  }
  return project(p);
}
vec4 dd(int i) { return texelFetch(uReach, ivec2(i % 1024, i / 1024), 0); }
// (The scroll's shards are the worlds', a click's the drops'.)
int shardBase() { return int(uClick > .5 ? dd(18).y : dd(2).y); }
// A click's clocks (dew-plan.js CLICK): how far out from the click (0 .. 1 at the farthest corner).
float clickUp(vec2 p) { return clamp(length(p - uO) / max(length(max(uO, uView - uO)), 1.0), 0.0, 1.0); }
float clickSpots(float up) { return ${CLICK.echo[0].toFixed(4)} + ${CLICK.echo[1].toFixed(4)} * up + ${CLICK.spots.toFixed(4)}; }
float clickFreeze(float up) { return ${CLICK.freeze[0].toFixed(4)} + ${CLICK.freeze[1].toFixed(4)} * up; }
float clickFlight(float up) { return ${CLICK.fly[0].toFixed(4)} + ${CLICK.fly[1].toFixed(4)} * up * up; }
int shardCount() { return int(uClick > .5 ? dd(18).z : dd(2).z); }
// Cubic capture, then exact arc-length circulation in the moving track frame.
bool acSecondary=false;
// The initial blast rides around the hole with its fragment. Bend
// each plume in the direction of the orbit while the pieces gather.
vec2 debrisAt(int k,float P,float start,vec2 kick) {
 vec2 orbit=acPosition(k,P,acSecondary);
 float age=max(P-start,0.);
 float spread=(1.-exp(-age/.0065))*(1.-smoothstep(.008,.060,age));
 float curl=-.65*smoothstep(.0,.049,age)-min(1.25,3.2*acTurns);
 vec2 ejecta=rot(curl)*kick*spread;
 // On a narrow screen direct the outer spray along the orbit before
 // it leaves the frame. The launch point and baked orbit stay fixed.
 float width=dd(0).x;
 float edge=ejecta.x>0. ? orbit.x : width-orbit.x;
 float bend=smoothstep(.76,.96,edge/width)*ejecta.x;
 return orbit+ejecta-vec2(.88,.58)*bend;
}
vec2 shardAt(int base,float P,out vec2 tang,out float speed) {
 if(dd(23).w>.5){
  int k=(base-shardBase())/${SHARD_TEXELS};
  float burst=dd(base+3).z,way=dd(base).w;
  vec4 S1=dd(base+1);
  float parentRadius=dd(base+5).x;
  // Smaller fragments escape the neighbourhood of the blow first. Keep
  // the projected kick on the same path for the head and the ribbon.
  if(parentRadius>0.){
    float fine=1.-smoothstep(.035,.16,dd(base).z/parentRadius);
    burst=parentRadius*(.24+(.57+.68*fine)*fract(float(k)*.7548777));
  } else { way=.5*(way+S1.x); burst*=.80; }
  vec2 out_=vec2(cos(way),sin(way))*burst;
  // Sample the head last so its radiance and shift agree with its displayed position.
  vec2 next=debrisAt(k,P+.00004,S1.y,out_),p=debrisAt(k,P,S1.y,out_),d=next-p;
  float dist=length(d);speed=dist/.00004;tang=dist>.000001?d/dist:vec2(1,0);return p;
 }
 vec4 S1=dd(base+1),A=dd(base+3),B=dd(base+4),C=dd(base+5);
 vec2 pos,d;
 if(P<C.w){
   float u=clamp((P-S1.y)/(C.w-S1.y),0.0,1.0),v=1.0-u;
   pos=v*v*v*A.xy+3.0*v*v*u*A.zw+3.0*v*u*u*B.xy+u*u*u*B.zw;
   d=3.0*(v*v*(A.zw-A.xy)+2.0*v*u*(B.xy-A.zw)+u*u*(B.zw-B.xy))/(C.w-S1.y);
 }else{
   float u=clamp((P-C.w)/(S1.z-C.w),0.0,1.0);
   vec4 sample0=trSample(C.y+C.z*u,C.x);
   vec3 frame=trFrame(dd(0).xy,dd(19),P);
   pos=trWorld(sample0.xy,frame);
   float L=4.0*TR_A+TAU*(TR_IN+(C.x+.5)*TR_LANE);
   d=trRotate(sample0.zw*vec2(1.0,.86))*frame.z*L*C.z/(S1.z-C.w);
   float x=clamp((P-.96)/.18,0.0,1.0),rate=30.0*x*x*(x-1.0)*(x-1.0)/.18;
   vec3 df=(trFrame(dd(0).xy,dd(19),1.2)-trFrame(dd(0).xy,dd(19),0.0))*rate;
   d+=df.xy+trRotate(sample0.xy*vec2(1.0,.86))*df.z;
 }
 speed=length(d);tang=speed>.00001?d/speed:vec2(1.0,0.0);
 return pos;
}
`;
// The drops: water lenses (each a spherical cap: what is behind it, inverted and minified, its colour
// deepest at its middle, a crescent of gathered light, a glint, the bright thread of its contact line);
// a star's bead with the star's light at its heart. A nucleus gives way to its ice; every other drop
// shrinks as its water goes.
const DROPS_VS = VHEAD + SNOW_HEAD + /* glsl */ `
out vec2 vL;
out vec2 vC;
out float vR;
out vec4 vCol;
out vec4 vStar;
out float vAge;
out vec3 vChrome;
out float vGasK;
out float vGlow;
out vec4 vF;
void main() {
  int id = gl_InstanceID;
  if (id >= int(dd(1).x)) { gl_Position = GONE; return; }
  int rb = int(dd(2).x);
  vec4 A = dd(rb + id * 5), B = dd(rb + id * 5 + 1), E = dd(rb + id * 5 + 4);
  float code = floor(A.w / 1000.0), P = transitP(uH);
  if (mod(floor(code / 8.0), 2.0) > .5 || P >= A.z) { gl_Position = GONE; return; }
  bool star = code >= 32.0, core = mod(floor(code / 16.0), 2.0) > .5;
  vec2 WH = dd(0).xy, toS = uRegion.zw / WH, c = A.xy * toS;
  vec4 C3 = dd(rb + id * 5 + 2);
  // Its freezing (dew-plan.js makeShards): when the front reaches it, when it splits (its shards take
  // over), its first crack's angle, how many pieces. Pg: P on its own clock (the scroll's), for its
  // growth: on a click a clump falls kappa as long, from when the click's light has passed, a star's
  // bead condenses bead as long.
  vec4 Fz = dd(int(dd(18).x) + id);
  float Pg = P, tf = Fz.x, tc = Fz.y;
  if (uClick > .5) {
    float up = clickUp(c);
    if (core) Pg = C3.y + (P - clickSpots(up)) / ${CLICK.kappa.toFixed(4)};
    else if (star) Pg = B.w + (P - clickSpots(up) - .03 - (B.w - ${SKY.c0.toFixed(4)}) * ${CLICK.bead.toFixed(4)}) / ${CLICK.bead.toFixed(4)};
    tf = clickFreeze(up); tc = tf + ${CLICK.split.toFixed(4)};
  }
  if (Pg < B.w || P >= tc) { gl_Position = GONE; return; }
  vF = vec4(P - tf, tc - tf, Fz.z, Fz.w);
  float r = pow(max(B.x + B.y * max(0.0, min(Pg, B.z) - B.w), 0.0), 1.0 / 3.0), a = 1.0;
  float rs = r * toS.y;
  if (rs < .35 || a <= 0.0) { gl_Position = GONE; return; }
  if(uClick<.5 && dd(23).w>.5){
    // Focus the condensate into the same inclined band as the gas.
    // Bring the rim back before the corresponding shard takes over.
    vec2 v=(A.xy-dd(24).xy)/WH;
    float lat=v.y+.36*v.x;
    float weight=exp(-12.*lat*lat-2.8*v.x*v.x);
    float key=.18+.51*weight+.31*smoothstep(1.4,6.,r);
    a=mix(key,1.,smoothstep(tf-.019,tc,P));
  }
  // A clump's drop is its gas's light condensed: it glows, brightest as it snaps in.
  vGlow = core ? .6 + .7 * exp(-max(Pg - C3.z, 0.0) / .035) : .25;
  float half_ = rs * (star ? 2.2 : core ? 2.1 : 1.25) + 1.5;
  vec2 k = QUAD[gl_VertexID] * 2.0 - 1.0;
  vL = k * half_ / rs;
  vC = c; vR = rs;
  vCol = vec4(E.rgb, a);
  vStar = star ? C3 : vec4(-1.0);
  vAge = (Pg - B.w) * (uClick > .5 ? ${CLICK.bead.toFixed(4)} : 1.0);
  vGasK = 1.0 - .85 * smoothstep(.4, .6, uClick > .5 ? Pg : P);
  // Science's chrome drop behind it, if any (falling with everything, shrinking as it freezes), so the
  // lens shows its mirror.
  vChrome = vec3(0.0);
  if (!star) for (int i = 0; i < 6; i++) {
    vec4 sd = dd(4 + i);
    vec2 cc = sd.xy * toS;
    float cr = sd.z * toS.y;
    if (cr > 1.0 && length(c - cc) < cr + rs) vChrome = vec3(cc, cr);
  }
  gl_Position = project(vec3(c + k * half_, 0.0));
}`;
const DROPS_FS = FHEAD + NOISE + SNOW_FS + /* glsl */ `
in vec2 vL;
in vec2 vC;
in float vR;
in vec4 vCol;
in vec4 vStar;
in float vAge;
in vec3 vChrome;
in float vGasK;
in float vGlow;
in vec4 vF;
void main() {
  float rr = length(vL), aa = max(fwidth(rr) * 1.2, .02);
  float cov = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, rr);
  vec3 col = vec3(0.0);
  float alpha = 0.0;
  vec3 tint = vCol.rgb / max(max(vCol.r, max(vCol.g, vCol.b)), 1e-3);
  bool star = vStar.x >= 0.0;
  if (cov > 0.0 && !star) {
    vec2 look = vC - vL * vR * .85;
    vec3 bg = snowLin(texture(uTexA, tUV(look)).rgb);
    vec4 g = texture(uGas, tUV(look));
    bg = bg * (1.0 - g.a * .75 * vGasK) + g.rgb * g.rgb * 4.0 * .8 * vGasK;
    if (vChrome.z > 0.0) {
      vec2 cn = (look - vChrome.xy) / vChrome.z;
      if (dot(cn, cn) < 1.0) {
        // Dew on the chrome: what the bead shows is the bright mirror under it (its sky-blue, gold
        // overhead, the film's fringe toward its rim), not the sky the snapshot holds there.
        float rc = length(cn);
        vec3 m = mix(${pv3(PALETTE.env.high)}, ${pv3(PALETTE.frost)}, .45 - .35 * cn.y);
        m = mix(m, ${pv3(PALETTE.env.top)}, .3 * smoothstep(.2, .9, -cn.y));
        m = mix(m, ${pv3(PALETTE.film[2])}, .35 * smoothstep(.6, 1.0, rc));
        bg = snowLin(m) * .85;
      }
    }
    float h = sqrt(max(1.0 - rr * rr, 0.0));
    vec3 w = bg * mix(vec3(1.0), tint, .35 + .45 * h) * (1.0 - .55 * smoothstep(.62, 1.0, rr));
    vec2 Ld = normalize(vec2(-.45, -.62));
    w += snowLin(tint) * exp(-dot(vL + Ld * .5, vL + Ld * .5) / .06) * (.25 + .9 * vGlow) * (1.0 - smoothstep(.8, 1.0, rr));
    w += vec3(1.0, .98, .95) * exp(-dot(vL - Ld * .5, vL - Ld * .5) / max(.01, .3 / max(vR * vR, 1.0))) * 1.1;
    float rim = (rr - .95) / .045;
    w += mix(vec3(.55, .7, .9), tint, .4) * exp(-rim * rim) * .35;
    // Lit from within by the gas it condensed from: deepest at its middle, a jewel.
    w += snowLin(tint) * (.12 + .5 * h * h) * vGlow;
    col = w * cov; alpha = cov;
  }
  if (!star && vGlow > .5) {
    // The glow round a clump's drop (the light of its gas, scattered), fading to nothing at its square.
    float halo = exp(-max(rr - 1.0, 0.0) * 2.2) * (1.0 - smoothstep(1.3, 2.0, rr)) * (1.0 - cov) * (vGlow - .5) * .35;
    col += snowLin(tint) * halo;
  }
  if (star) {
    // A star's bead: a drop full of the star's light. The star burns at its heart; the water around
    // it glows its colour, brightest where its surface gathers the light (a ring inside the rim, a
    // glint up and to the left); a soft round glow around it that ends well inside its square. It
    // flashes as it condenses and twinkles as the star did.
    vec3 sc = snowLin(mix(${pv3(PALETTE.stars[0])}, ${pv3(PALETTE.stars[1])}, vStar.z));
    float tw = .8 + .2 * sin(uTime * (1.3 + vStar.x * 3.0) + vStar.x * 40.0);
    float L = (.55 + .45 * vStar.y) * (1.0 + 2.0 * exp(-max(vAge, 0.0) / .012)) * tw;
    float h = sqrt(max(1.0 - rr * rr, 0.0));
    float d2 = rr * rr * vR * vR;
    float core = exp(-d2 / (.35 + .04 * vR * vR));
    float body = cov * (.32 + .25 * h);
    float arc = (rr - .82) / .12;
    float ring = cov * exp(-arc * arc) * .45;
    vec2 Ld = normalize(vec2(-.45, -.62));
    float glint = cov * exp(-dot(vL - Ld * .5, vL - Ld * .5) / .04) * .9;
    float halo = exp(-pow(max(rr - .9, 0.0) / .45, 2.0)) * (1.0 - smoothstep(1.4, 2.0, rr)) * (1.0 - cov) * .22;
    if (uClick < .5) {
      // A pinprick remains visible through the bead. Concentrate the
      // reflected light opposite the glint instead of a uniform bright ring.
      float crescent = smoothstep(-.45, .95, -dot(vL, Ld));
      core *= 1.35;
      body *= .35 + .30 * h;
      ring *= .23 + 1.72 * crescent;
      halo *= .52 + .42 * vStar.y;
    }
    vec3 lit = sc * L * (core * 2.2 + body + ring + halo) + vec3(1.0, .99, .96) * glint * L;
    col = lit;
    alpha = clamp(cov * .6 + halo * L * 1.5, 0.0, 1.0);
  }
  if (vF.x >= 0.0 && cov > 0.0) {
    // Freezing: ice shoots through it (recalescence: milky white at once), then it freezes through
    // from its contact line inward, clear and glassy behind the front; the last water, expanding,
    // pushes up into a point (a glint at its apex); then cracks along its prism planes, 60° apart, run
    // out from the point. (A star's bead flashes and keeps its light.)
    float x = vF.x, through = max(vF.y - ${FREEZE.cleave.toFixed(4)}, .002);
    float z = clamp(x / through, 0.0, 1.0);
    float flash = exp(-x / .004) * smoothstep(0.0, .0015, x);
    float hh = sqrt(max(1.0 - rr * rr, 0.0));
    if (star) {
      // Narrow the recalescence to a moving wave, retaining the star's tint.
      float pulse = uClick > .5 ? 2.0 : (.22 + .56 * vStar.y) * (.29 + .71 * hh);
      col += vec3(.8, .9, 1.0) * flash * pulse;
      o = vec4(snowDisp(col), max(alpha, cov * .95)) * vCol.a;
      return;
    }
    float milky = (1.0 - smoothstep(1.0 - z - .08, 1.0 - z + .02, rr)) * (1.0 - .4 * z);
    vec3 tintL = snowLin(tint);
    // Clear ice: its gas's light locked in, deepest at its middle, dark toward its rim, a cool rim light.
    float rim = uClick > .5 ? rr : min(rr,1.);
    vec3 ice = tintL * (.12 + .95 * hh * hh) * (.8 + .5 * vGlow) + vec3(.55, .78, 1.0) * pow(rim, 6.0) * .3;
    vec3 frozen = mix(ice, vec3(.9, .94, .98) * (.45 + .4 * hh), milky * .8);
    float front = (rr - (1.0 - z)) / .05;
    frozen += vec3(1.0, .98, .95) * exp(-front * front) * .3 * (1.0 - z);
    float tip = smoothstep(.75, 1.0, z) * exp(-rr * rr * vR * vR / 1.6);
    frozen += vec3(1.0) * tip * 1.6;
    float crack = 0.0;
    if (x > through && vF.w > 1.5) {
      float grow = clamp((x - through) / ${FREEZE.cleave.toFixed(4)}, 0.0, 1.0);
      // Rotate the sample by one lattice step per face. This stays defined at the apex.
      float n = vF.w, c = cos(vF.z), s = sin(vF.z);
      vec2 dir = mat2(c, -s, s, c) * vL;
      for (int k = 0; k < 6; k++) {
        // (Which of the six, by how many pieces: dew-plan.js CLEAVE.)
        bool on = n > 5.5 ? true : n > 4.5 ? k < 5 : n > 3.5 ? (k != 2 && k != 5) : n > 2.5 ? (k == 0 || k == 2 || k == 4) : (k == 0 || k == 3);
        float along = dir.x, dist = abs(dir.y) * vR;
        if (on) crack += exp(-dist * dist / .35) * step(0.0, along) * step(along, grow);
        dir = mat2(.5, -.8660254, .8660254, .5) * dir;
      }
    }
    frozen += mix(vec3(.7, .9, 1.0), tintL + .4, .4) * crack * 1.2;
    if (uClick > .5) {
      frozen += vec3(1.0, .99, .97) * flash * 1.4;
    } else {
      // The flash catches a travelling point on the cap, with the gas
      // colour still visible around it. Preserve fractional coverage
      // through snowDisp's square root, especially on the smallest ice.
      vec2 cap = vL + vec2(.36,.54) * (1.-z);
      float spark = exp(-6.*dot(cap,cap));
      frozen += vec3(1.,.99,.97) * flash * (.28+.34*hh+2.5*spark);
      frozen *= cov*cov;
    }
    col = mix(col, frozen, smoothstep(0.0, .0015, x));
    alpha = max(alpha, cov * .95);
  }
  float a = vCol.a;
  o = vec4(snowDisp(col) * a, alpha * a);
}`;
// The shards: each a sector of its frozen drop (between two of its cracks), sitting a moment where it
// split, then pulled along its line into the card: turning to lie along the field (the torque on an
// induced dipole), spinning about it so its face flashes as it sweeps the light, stretched by its speed,
// lifted toward the camera mid-flight, flaring as it fuses. A water drop's shard is its ice, tinted, its
// cleavage faces catching the light in spectral colours; a star's keeps its star's white-hot light; a
// chrome drop's is mirror, with the film's colours.
// Both the frozen body and its wake use the projected shadow, even on the
// secondary arc. Only the foreground stream can overlap the lower lip.
const SHADOW_VS = /* glsl */ `
out vec3 vShadow;
void projectShadow(vec2 p, vec3 frame, float P) {
  vec2 d = (p - frame.xy) * (24.0 / frame.z);
  vShadow = vec3(dot(d, trRotate(vec2(1,0))), dot(d, trRotate(vec2(0,1))), acPupil(P));
}`;
const SHADOW_FS = /* glsl */ `
in vec3 vShadow;
float shadowVisibility() {
  float pupil = vShadow.z;
  if (pupil <= 0.0) return 1.0;
  float nearSide = smoothstep(0.0, pupil * .70, vShadow.y);
  return smoothstep(pupil * (1.0 - .18 * nearSide), pupil * 1.04, length(vShadow.xy));
}`;
const SHARDS_VS = VHEAD + SNOW_HEAD + SHADOW_VS + /* glsl */ `
out vec2 vL;
out vec4 vSec;
out vec2 vCuts;
out vec2 vReflection;
out vec3 vN;
out vec4 vCol;
out vec3 vU;
out float vImage;
out vec2 vEmission;
flat out vec4 vGrain;
flat out vec4 vPrism; // first plane, count, parent radius, freeze progress
flat out vec4 vWorld;   // a planet's piece: its world's look (glsl/worlds.js worldLook)
flat out vec4 vSunward; // the way to the sun, how far the world had spun
flat out vec4 vBlow;    // the way to the world it met, and how long since this piece let go
flat out vec4 vPeer, vSkin;  // the companion at separation, in parent radii
flat out float vNear;   // how strongly that one lights it (glsl/worlds.js vGlow)
// Reuse the actual surviving shard instance and its trail. Shorten the
// glowing tail into a small piece of matte rubber as the orbit brakes.
void rubberGrain(int k,float P,vec2 WH,vec2 toS,float seed){
  vec4 m=dd(int(dd(23).x)+2*k);
  float stop=acStop(m.y,seed);
  if(m.z<0. || P>=stop+.072){gl_Position=GONE;return;}
  vec2 pos=acPosition(k,P,false);
  vec3 frame=trFrame(WH,dd(19),P);
  float velocity=1.-smoothstep(${RUBBER.brake},stop,P);
  float heat=1.-smoothstep(stop-.038,stop+.012,P);
  float contrast=smoothstep(.86,.897,P)*(1.-smoothstep(stop+.006,stop+.072,P));
  float size=clamp(frame.z*.00145,.78,2.1)*(.44+.77*seed);
  float radius=size*mix(.76,1.18,heat);
  float tail=velocity*(3.+5.*seed);
  vec2 uv=QUAD[gl_VertexID]*2.-1.;
  vL=vec2(uv.x*2.6-tail*(.5-.5*uv.x),uv.y*2.6);
  vec2 normal=vec2(-acHeading.y,acHeading.x);
  vec2 p=pos+radius*(acHeading*vL.x+normal*vL.y);
  projectShadow(p,frame,P);
  vGrain=vec4(contrast,heat,seed,tail);
  gl_Position=project(vec3(p*toS,0.));
}
void main() {
  int k = gl_InstanceID<shardCount()?gl_InstanceID:(gl_InstanceID-shardCount())*8;
  acSecondary=gl_InstanceID>=shardCount();
  if (k >= shardCount()) { gl_Position = GONE; return; }
  int base = shardBase() + k * ${SHARD_TEXELS};
  vec4 S0 = dd(base), S1 = dd(base + 1), S2 = dd(base + 2);
  float P = transitP(uH), lag = ${FIELD.lag.toFixed(4)};
  vec2 WH = dd(0).xy, toS = uRegion.zw / WH;
  // When it is pulled and when it fuses: the plan's, or on a click, the click's (its drop split as the
  // click's cold reached it, its flight as long as a point sink's from there).
  float t0 = S1.y, t1 = S1.z;
  bool click = uClick > .5;
  if (click) {
    float up = clickUp(S0.xy * toS);
    lag = ${CLICK.lag.toFixed(4)};
    t0 = clickFreeze(up) + ${CLICK.split.toFixed(4)} + lag + fract(float(k) * .618034) * ${CLICK.stagger.toFixed(4)};
    t1 = t0 + clickFlight(up);
  }
  bool orbit = !click && dd(23).w > .5;
  // The orbital bake splits a bead .002 before departure. Drawing its ice
  // for FIELD.lag too would show both the lens and its broken pieces.
  if (orbit) lag = .002;
  float seed = fract(float(k) * .618034);
  vGrain=vec4(-1.);
  vPrism=vec4(0.);
  vWorld=vSunward=vPeer=vSkin=vec4(0.);
  vBlow=vec4(0.,0.,1.,9.);
  vNear=0.;
  if(orbit && P>.86){
    if(acSecondary || t1<=.86){gl_Position=GONE;return;}
    rubberGrain(k,P,WH,toS,seed);
    return;
  }
  vImage = acSecondary ? .23 * smoothstep(.62, .76, P) : 1.0;
  if (acSecondary && (P <= .62 || dd(int(dd(23).x)+k*2).z < 0.0)) { gl_Position = GONE; return; }
  float u = (P - t0) / max(t1 - t0, 1e-4);
  // The lips on the intact chrome are the very edges of the moving ice.
  // Render them early at their rest positions, then release every facet
  // of a mirror together even if some start their orbits a beat later.
  // (A planet breaks as the chrome does, along one connected web, in its own marbled glass.)
  bool planet = orbit && S2.w >= 3. && S2.w < 4.;
  bool chrome = planet || (orbit && S2.w >= 1. && S2.w < 2.);
  bool mirror = chrome && !planet && dd(base+5).w == dd(10).z;
  bool belt = orbit && S2.w >= 4.;
  vec4 clock = mirror ? dd(10) : vec4(0.);
  vec4 ice = chrome ? dd(base+5) : vec4(0.);
  if (belt) {
    float unlit = smoothstep(.507,.527,P)*(1.-smoothstep(.538,.568,P));
    vImage *= (1.-.84*unlit)*smoothstep(.385+.028*seed,.423+.037*seed,P);
  }
  // First the closing seam. No plate starts cracking before the
  // two limbs have pressed together for the initial impulse.
  float compression = chrome && (mirror || worldCell(int(ice.w),2).z>.5) ? .0049 : 0.;
  // A moon behind its host must not etch lines into the foreground face.
  if (chrome && worldCell(int(ice.w),4).w>.5) vImage*=smoothstep(ice.y,ice.y+.009,P);
  if (P < (chrome ? ice.y-ice.z+compression : belt ? .385 : t0-lag) || u >= 1.0 || vImage <= 0.0) { gl_Position = GONE; return; }
  float r = S0.z, a0 = S0.w, a1 = S1.x, D = a1 - a0, mid = .5 * (a0 + a1), kind = floor(S2.w + .0001), r1 = (S2.w - kind) * 1000.0;
  bool whole = D > 6.0 && r1 < .5;
  float dc = whole ? 0.0 : 4.0 * sin(D * .5) * (r * r * r - r1 * r1 * r1) / (3.0 * D * (r * r - r1 * r1));
  vec2 bd = vec2(cos(mid), sin(mid)), nd = vec2(-bd.y, bd.x);
  // Its box in its own frame (along its bisector from its apex to its arc; across it).
  vec2 kq = QUAD[gl_VertexID] * 2.0 - 1.0;
  float hw = whole ? r + 1.5 : r * sin(min(D * .5, 1.5708)) + 1.5;
  float b0 = whole ? -r - 1.5 : r1 * cos(min(D * .5, 1.5708)) - dc - 1.5, b1 = whole ? r + 1.5 : r - dc + 1.5;
  float bb = mix(b0, b1, kq.x * .5 + .5), nn = kq.y * hw;
  vec2 l = bd * bb + nd * nn;
  vL = l + bd * dc;
  // Half-planes through the two cuts. All split sectors are at most 180°.
  // Interpolate their distances instead of evaluating polar angles per pixel.
  vCuts = vec2((bb + dc) * sin(.5 * D), nn * cos(.5 * D));
  // Before its pull: where it split, the crack opening a little.
  float open = smoothstep(-lag, 0.0, P - t0) * (uClick>.5?1.2:0.0);
  vec2 tang = bd, home = S0.xy + bd * (dc + open), anchor = bd * dc;
  if (chrome) {
    vec4 site = dd(base+3), box = dd(base+4);
    vPrism = vec4(site.zw, ice.x, 1. + (P-ice.y)/(ice.z-compression));
    vL = mix(box.xy, box.zw, QUAD[gl_VertexID]);
    home = site.xy;
    l = vL - (home-S0.xy);
    anchor = home - S0.xy;
    // Until it breaks its cracks ride on the world, still falling through the last of its orbit.
    int w = int(ice.w);
    vec2 rest = S0.xy;
    if (P < t0) home += worldAt(w, P) - rest;
    vWorld = worldLook(w);
    vec2 pl = worldPlane(w, min(P, ice.y));
    vec3 away = vec3(worldScreen(pl, P) - dd(24).xy, worldDepth(pl, P));
    vSunward = vec4(-away / max(length(away), 1.0), worldSpin(w, P));
    int mate = int(worldCell(w, 3).w);
    vec2 pm = worldPlane(mate, min(P, ice.y));
    vec3 to = vec3(worldScreen(pm, P) - worldScreen(pl, P), worldDepth(pm, P) - worldDepth(pl, P));
    vBlow = vec4(to / max(length(to), 1.0), max(P - t0, 0.0));
    float own = worldRadius(w, min(P, ice.y)), gap = max(length(to) - own - worldRadius(mate, min(P, ice.y)), 0.0) / own;
    if (mirror) {
      vPeer=vec4(to,worldRadius(mate,ice.y))/own;
      vSkin=worldLook(mate);
    }
    vNear = .43 * exp(-vBlow.w / .006) / (1.0 + 5.0 * gap * gap);
  }
  float speed = 0.0;
  vec2 pos = home;
  if (u > 0.0 || belt) {
    if (click) {
      // r = r₀√(1 − u): the point sink's overdamped fall.
      vec2 hs = home * toS, to = uO - hs;
      float kk = sqrt(max(1.0 - min(u, 1.0), 0.0));
      pos = (uO - to * kk) / toS;
      tang = normalize(to + 1e-4);
      speed = length(to) / (2.0 * max(kk, .15)) / 15.0 / toS.y;
    } else { pos = shardAt(base, P, tang, speed); speed *= (t1-t0)/15.0; }
  }
  // shardAt samples the head last. Its accumulated angle, depth and
  // dissipation belong to this exact image of the shard.
  float melt = orbit ? acMelt(P,acTurns,seed,chrome) : 0.;
  // Transfer the hot head to its curved trail as the material stretches.
  // The trail is already present beneath it and continues into the track.
  if (orbit) vImage *= 1. - melt*(.78+.22*smoothstep(.79,.86,P));
  float uu = clamp(u, 0.0, 1.0);
  // Turning toward lying along the field (an axis: either way), spinning about it.
  // A shortest-axis alignment flips every quarter-turn on a curved path.
  // Let the ice spin freely there, applying all shear in its tangent frame.
  float th = S1.w * uu;
  if (!orbit) {
    float target = atan(tang.y, tang.x) - mid;
    target = mod(target + PI * .5, PI) - PI * .5;
    th = target * (1.0 - exp(-uu / .14));
  }
  l = mat2(cos(th), sin(th), -sin(th), cos(th)) * l;
  float roll = S1.w * TAU * uu * .55 + S2.w * 1.3;
  // Let a slab hinge out of its parent before it starts tumbling. Avoid
  // pre-rotating the separated faces while they still share a silhouette.
  if (orbit) roll = S1.w * TAU * uu * .55 + (seed - .5) * 2.9 * smoothstep(0.0, .024, P - t0);
  // Keep sunlit grains visible as the forming planets sweep up the
  // last wisps. Carry the same glints through the eclipse and capture.
  if (belt) roll = S1.w * (.36*acClocks(P).y + TAU*seed);
  vec2 T = tang, Nn = vec2(-T.y, T.x);
  float a = dot(l, T), b = dot(l, Nn);
  float stretch = 1.0 + 1.6 * smoothstep(.45, 1.0, uu) * min(speed / max(15.0 * r, 1.0), 1.5);
  float shrink = orbit ? 1. : 1.0 - .7 * smoothstep(.9, 1.02, u);
  float enlarge=1.0+.12*smoothstep(0.0,.12,uu);
  a *= stretch * shrink * enlarge; b *= shrink * enlarge;
  // Lifted toward the camera mid-flight, larger as it comes.
  float captured = click ? 0.0 : smoothstep(t0,t0+.07,P);
  float lift = sin(PI * uu) * (1.0-captured) * (click?1.0:0.0);
  vec3 frame = trFrame(WH, dd(19), P);
  float lanePx = mix(.018, TR_LANE, acMorph(P)) * frame.z;
  float fit=min(1.0,lanePx*.84/max(b1-b0,hw*2.0));
  float settleScale=mix(1.0,fit,captured);
  if (chrome && !acSecondary) {
    // As the brittle margins crumble only the dense core of each
    // fragment survives. Give heavy pieces a slower first tumble.
    float free = smoothstep(.01,.056,P-t0)*(1.-melt);
    float depth=clamp(acDepth/11.,-1.,1.);
    float size = (1.+.10*seed)/(1.-.28*depth);
    settleScale=mix(settleScale,size,free);
    float strength=fract(seed*37.14);
    float decay=smoothstep(.004,.042+.023*strength,P-t0);
    float core=.66+.32*strength;
    settleScale*=mix(1.,core,decay);
    if(!mirror || k+1!=int(clock.w)) roll*=1.+.79*(1.-strength);
    vec3 towards=vec3(frame.xy-pos,-.93969262*acDepth*dd(23).z);
    vSunward.xyz=mix(vSunward.xyz,towards/max(1.,length(towards)),free);
  }
  if (mirror && !acSecondary && k+1 == int(clock.w)) {
    float turn = clamp((P-t0) / (dd(22).w-t0),0.,1.1);
    // Hold the broad reflecting face through the first turn. Its centre,
    // roll, lens deflection and destination still come from the same bake.
    float light = 1.-smoothstep(.58,1.1,turn);
    float pass=smoothstep(.0,.016,P-t0)*(1.-smoothstep(.016,.065,P-t0));
    settleScale = mix(settleScale,1.,.82*light)*(1.+1.34*pass);
    roll=mix(roll,1.52,smoothstep(.014,.031,P-t0)*(1.-smoothstep(.031,.056,P-t0)));
    vGrain = vec4(-1.,anchor,turn);
  }
  a *= (1.0 + .9 * lift)*settleScale; b *= (1.0 + .9 * lift)*settleScale;
  // Tidal shear trades width for length. Keep the softened head near the
  // sampled orbit, letting the curved ribbon take over as the ice melts.
  float edgeOn = cos(roll), along = 0.0;
  if (orbit) {
    float shear = smoothstep(.0, .88, melt);
    float width = max(b1 - b0, hw * 2.0) * settleScale;
    along = a * 2.0 / width;
    a *= 1.0 + 1.9 * melt;
    // Budget two pixels across the softened footprint at 1x density.
    b *= mix(1.0, min(1.0, 2.3 / (width * toS.y)), shear);
    // A rock has a finite thickness when the broken face turns away.
    if((chrome || belt) && !acSecondary)edgeOn=sqrt(.16+.84*edgeOn*edgeOn);
    edgeOn = mix(edgeOn, 1.0, shear);
  }
  // Behind a world that is still whole it is out of sight.
  if (orbit && P < ${WORLDS.until.toFixed(4)}) {
    float view = acView(P);
    vec2 rel = pos - dd(24).xy;
    float deep = dot(rel, vec2(-trRotate(vec2(1, 0)).y, trRotate(vec2(1, 0)).x)) / view * sqrt(1.0 - view * view);
    // (A piece starts as deep as its world was. What broke with that world, or before it, hides none of it.)
    int own = belt ? -1 : int(dd(base+5).w);
    float mine = own < 0 ? 0.0 : worldCell(own, 1).w;
    if (own >= 0) deep = mix(worldDepth(worldPlane(own, min(P, mine)), P), deep, smoothstep(0.0, .02, P - t0));
    for (int i = 0; i < worldCount(); i++) {
      vec4 t = worldCell(i, 1);
      if (i == own || t.w <= mine || P >= t.w + .012 || worldCell(i, 2).x > 1.5) continue;
      vec2 q = worldPlane(i, P);
      float R = worldRadius(i, P), before = smoothstep(-.3 * R, .3 * R, worldDepth(q, P) - deep);
      // (Broken, it gives them back as its own pieces part.)
      if (before > 0.0) vImage *= mix(1.0, smoothstep(R - r, R + r, length(pos - worldScreen(q, P))), before * (1.0 - smoothstep(t.w, t.w + .012, P)));
    }
    if (vImage <= 0.0) { gl_Position = GONE; return; }
  }
  vec3 p3 = vec3((pos + T * a + Nn * b * edgeOn) * toS, (b * sin(roll)) * toS.y + 30.0 * lift);
  if (orbit && !chrome && !belt) {
    // A packet of hot splinters expands about its centre of mass, then
    // draws out along the same orbit as the parent speck. No extra bake.
    float age=max(P-t0,0.);
    float dust=smoothstep(.0,.022,age)*(1.-smoothstep(.031,.081,age));
    float radius=max(r,1.18);
    float spread=radius*(1.31+(2.7+4.3*seed)*dust);
    vec2 xy=kq*spread;
    vL=xy/radius;
    vPrism=vec4(age,-1.,dust,spread/radius);
    vec2 ejecta=T*xy.x*(1.+.61*dust+2.*melt)+Nn*xy.y*(.62+.36*seed);
    p3=vec3((pos+ejecta)*toS,0.);
  }
  if (chrome && P < t0) {
    int w=int(ice.w);
    vec2 center=worldAt(w,P);
    p3.xy=(center+pressLimb(p3.xy/toS-center,w,P)*worldRadius(w,P)/ice.x)*toS;
  }
  vReflection = tUV(p3.xy);
  vShadow = vec3(0.0);
  if (orbit) projectShadow(p3.xy / toS, frame, P);
  // The hole hides nothing of a world that was in front of it, nor of its pieces until they have moved off.
  if (orbit && !belt && !acSecondary) {
    int from = int(dd(base+5).w);
    if (worldDepth(worldPlane(from, min(P, worldCell(from, 1).w)), P) > 0.0) vShadow.z = max(vShadow.z * smoothstep(.004, .034, P - t0), 1e-3);
  }
  vEmission=vec2(min(.4,acHeat*50.0),mix(1.0,clamp(acShift,.55,1.6),captured));
  vN = vec3(-Nn * sin(roll), cos(roll));
  vSec = vec4(r, r1, D, seed);
  vCol = vec4(S2.rgb, kind);
  vU = vec3(u, melt, along);
  gl_Position = raceProject(p3);
}`;
const SHARDS_FS = FHEAD + NOISE + SNOW_FS + SHADOW_FS + MIRROR_GLINT + WORLD_SKIN + WORLD_OPTICS + /* glsl */ `
uniform float uNight;
uniform sampler2D uReach;
in vec2 vL;
in vec4 vSec;
in vec2 vCuts;
in vec2 vReflection;
in vec3 vN;
in vec4 vCol;
in vec3 vU;
in float vImage;
in vec2 vEmission;
flat in vec4 vGrain;
flat in vec4 vPrism;
flat in vec4 vWorld;
flat in vec4 vSunward;
flat in vec4 vBlow;
flat in vec4 vPeer, vSkin;
flat in float vNear;
vec4 prismData(int i) { return texelFetch(uReach, ivec2(i%1024,i/1024), 0); }
// Resolve a packet into a hot centre, ash and a loose scattering of
// cinders. Positions in the expanding cloud stay fixed under a seek.
vec4 splinterCloud() {
  float seed=vSec.w,age=vPrism.x,dust=vPrism.z;
  float heat=exp(-age*(19.+seed*21.));
  vec2 q=vL/vPrism.w;
  float radius=length(vL);
  float aa=clamp(fwidth(radius),.06,1.25);
  float core=1.-smoothstep(.60-aa,.60+aa,radius+.15*noise(vL*5.+seed));
  vec3 ember=mix(vec3(1.,.235,.041),vec3(1.,.86,.57),seed*seed);
  vec3 tint=mix(vCol.rgb,ember,max(heat,.71*vU.y));
  float flare=.66+.34*abs(vN.z);
  float beam=core*(.79+.51*heat+.7*vU.y)*flare;
  float ash=0.;
  if(dust>0.) {
    vec2 uv=q*2.65+seed*83.;
    vec2 fleck=hash2(floor(uv));
    vec2 local=fract(uv)-.17-.66*fleck;
    float mask=1.-smoothstep(.38,.91,length(q));
    float size=.04+.078*fleck.y*fleck.y;
    float pixel=min(.35,.57*aa*2.65/vPrism.w);
    float amount=1.-smoothstep(size-pixel,size+pixel,length(local));
    float clump=dust*mask;
    beam+=amount*clump*(.13+.87*fleck.x*fleck.x)*(.35+1.2*heat);
    ash=clump*(.014+.028*heat)*(.12+noise(q*5.3+seed));
  }
  float gain=smoothstep(.0,.003,age)*(.52+.54*seed)*vImage*shadowVisibility();
  vec3 light=tint*beam+ember*(ash+.21*heat*exp(-.87*radius*radius));
  return vec4(light*gain,(.61*core+ash)*gain*(1.-vU.y));
}
void main() {
  if(vGrain.x>=0.){
    float seed=vGrain.z,hot=vGrain.y;
    float r2=dot(vL,vL);
    float edge=sqrt(r2)+.12*sin(vL.x*4.+seed*19.)*cos(vL.y*3.5);
    float aa=clamp(fwidth(edge)*.59,.18,.9);
    float bead=1.-smoothstep(.87-aa,.87+aa,edge);
    float glint=exp(-6.*dot(vL+.32,vL+.32));
    float wake=exp(-2.6*vL.y*vL.y+min(0.,vL.x)*3./max(vGrain.w,.01))*step(vL.x,0.);
    float glow=exp(-.72*r2)+.65*wake*smoothstep(.1,1.5,vGrain.w);
    vec3 clay=mix(vec3(.235,.071,.043),vec3(.73,.286,.174),seed);
    vec3 ember=mix(vec3(.99,.285,.049),vec3(1.,.88,.54),seed*seed);
    vec3 light=ember*hot*(.17+.67*seed*seed);
    float contact=vGrain.x*shadowVisibility();
    float cover=bead*contact*(1.-.86*hot);
    o=vec4((clay+vec3(.23,.162,.12)*glint)*cover+light*(glow+.68*bead)*contact,cover);
    return;
  }
  if(vPrism.y<0.) { o=splinterCloud(); return; }
  float r = vSec.x, radius = length(vL), rr = radius / r, kind = vCol.a;
  bool whole = vSec.z > 6.0;
  float dArc = r - radius;
  if (kind > 1.5 && kind < 2.5) {
    vec2 h = abs(vL);
    dArc = r * .8660254 - max(h.x, .5 * h.x + .8660254 * h.y);
  }
  float side = vCuts.x - abs(vCuts.y);
  float dCut = whole ? 1e3 : side;
  if (vSec.y > .5) dCut = min(dCut, radius - vSec.y);
  vec4 lip = vec4(0.);
  vec2 chip = vL;
  int edge = 0;
  bool chrome = vPrism.z > 0.;
  float grit=.5,cleave=.5;
  if (chrome) {
    r = vPrism.z;
    rr = radius / r;
    dArc = r - radius;
    // All cells sample the same small irregularities in parent space.
    // Each chipped edge stays matched to its neighbour until release.
    float scale = clamp(r/94.,.29,1.08);
    vec2 q = vL / scale;
    vec2 bend=vec2(noise(q*.121),noise(q*.143+3.))-.5;
    chip += scale * (vec2(noise(q*.054),noise(q*.046+9.))-.5)*4.25;
    chip += scale * (bend*3.15+(noise(q*.52)-.5)*vec2(1.13,-1.61));
    grit=noise(q*.87+bend);
    cleave=noise(q*.33+1.45*bend);
    dCut = 1e4;
    for (int j=0; j<int(vPrism.y); j++) {
      int i = int(vPrism.x) + 2*j;
      vec4 cut = prismData(i);
      float d = dot(cut.xy, chip) + cut.z;
      if (d < dCut) { dCut = d; lip = cut; edge = i; }
    }
    // A matching circuit of faults while attached, then flaking edges
    // and pits in the newly exposed mantle. Spare the reflecting face.
    float erode=smoothstep(.0005,.019,vBlow.w)*(vGrain.w<0. ? 1. : .25);
    float loss=erode*vSec.x*(.014+.21*cleave*cleave+.084*grit);
    dCut-=loss;
    dArc-=loss*(.75+grit);
  }
  float dIn = min(dArc, dCut);
  float aa = max(fwidth(dIn), .3);
  float cov = smoothstep(-aa, aa, dIn) * shadowVisibility();
  if (uClick > .5 && !whole) cov *= step(0.0, side);
  if (cov <= 0.0) discard;
  // A deep fork opens first. The moving tip illuminates finer cracks
  // that stay attached to both lips as the pieces come apart.
  vec4 web = vec4(0.);
  if (chrome && vBlow.w < .011) {
    vec4 times = prismData(edge+1);
    float s = dot(chip,vec2(lip.y,-lip.x));
    float age = vPrism.w - mix(times.z, times.w, clamp((s-times.x)*times.y,0.,1.));
    float depth = lip.w*lip.w;
    float reach = smoothstep(-.018,.032,age);
    float tip = exp(-135.*age*age);
    float light = smoothstep(-.68,.68,dot(lip.xy,vec2(.64,.77)));
    float width = (.083 + .51*depth)*clamp(r/105.,.38,1.15);
    width *= .35+1.88*cleave;
    float distanceIn = max(0.,dCut) / max(width,.57*aa);
    float seam = exp(-distanceIn);
    float scatter = exp(-.26*distanceIn);
    float temper=smoothstep(.25,.91,.69*cleave+.31*grit);
    float strength=cov*reach*(.17+.83*depth)*(.16+1.55*temper);
    float opacity=cov*reach*min(1.,seam*(.19+depth)+.095*scatter);
    float veins=abs(noise(chip*.24+7.3)+.19*grit-.55);
    float branch=exp(-veins*64.-distanceIn*.072)*depth;
    vec3 copper=vec3(1.,.285,.037)*(scatter*(.42+.17*tip)+branch);
    vec3 gold=vec3(1.,.66,.28)*seam*(.55+light+tip);
    gold+=vec3(1.,.86,.61)*tip*(.56*seam+.38*branch);
    web=vec4((copper+gold)*strength,opacity);
  }
  web *= vImage;
  if (chrome && vPrism.w < 1.) { o = web; return; }
  vec3 n = normalize(vN + vec3(vL / r * .45, 0.0));
  if (n.z < 0.0) n = -n;
  vec3 L = normalize(vec3(-.45, -.6, .66)), H = normalize(L + vec3(0.0, 0.0, 1.0));
  float dif = max(dot(n, L), 0.0), spec = pow(max(dot(n, H), 0.0), 48.0), fres = pow(1.0 - abs(n.z), 3.0);
  float dome = sqrt(max(1.0 - rr * rr, 0.0)), u = vU.x;
  // A world's pieces start as the world they were, in the same light and with the same cracks, and take on
  // their own as they come loose.
  float loose = chrome ? smoothstep(0.0, .011, vBlow.w) : 1.0;
  vec3 tint = snowLin(vCol.rgb / max(max(vCol.r, max(vCol.g, vCol.b)), 1e-3));
  vec3 col;

  if (kind > 3.5) {
    // A grain of the belt: dust, catching the light as it turns.
    col = tint * (.16 + .95 * dif * dif + 1.1 * spec) + vec3(1.0, .95, .88) * spec * .6;
  } else if (kind > 2.5) {
    // A planet's: the piece of its marbled face it always was, turning in the light of what is left of
    // the sun, molten along the break and cooling from there.
    vec3 face = normalize(vec3(vL / r, dome + .02));
    vec3 skin = worldSkin(face, vWorld, vSunward.w).rgb;
    vec3 seen = normalize(face + vec3(vN.xy * 1.1, 0.0));
    float day = smoothstep(-.25, .9, max(dot(seen, vSunward.xyz), dot(seen, L) * .8));
    col = skin * (.11 + 1.08 * day) + vec3(1.0, .96, .88) * pow(max(dot(seen, H), 0.0), 60.0) * 1.3;
    // Until it lets go it is lit as the whole world was, by the sun's last light and by the blow; the heat
    // of the break wells up once it is loose.
    if (loose < 1.0) col = mix(worldEven(worldLit(face, vWorld, vSunward.w, vSunward.xyz, vec3(.12, .195, .35), vBlow.xyz, vec3(1.0, .51, .20) * vNear, 0.0, uNight)), col, loose);
  } else if (kind > 1.5) {
    // A star's: a point of its light, white-hot at its heart, soft round it (no edge of its own).
    col = mix(tint,vec3(.88,.94,1.0),.6)*(.42+.4*dif)+vec3(1.0)*spec*1.15;
  } else if (kind > .5 && chrome) {
    // A spherical patch tilts about the shard's own tangent. Keep the
    // reflected field on that curved patch all the way to edge-on.
    vec3 face=vec3(vL/r,dome);
    vec3 bend=vec3(wF(face*4.+vWorld.x),wF(face*3.5+3.25),wF(face*4.4+8.1))-.5;
    float strike=exp(-4.*max(.0,1.-dot(face,vBlow.xyz)));
    vec3 ns=normalize(face+(.055+.79*strike*(1.-loose))*bend+vec3(vN.xy*.91,.022));
    vec3 ray=reflect(vec3(0.,0.,-1.),ns);
    float rim=pow(1.-dome,5.);
    col=platinum(ray,vWorld.x,vSunward.w)*(.75+.32*abs(ray.x));
    col+=vec3(.51,.74,1.)*rim;
    float m=max(dot(ray,vBlow.xyz),0.);
    col+=vec3(1.,.54,.21)*vNear*(pow(m,28.)*.27+pow(m,4.)*.035);
    // Continue the same rays through the fracture. At first every
    // plate sees its own patch of the same companion. One broad piece
    // swings its normal through the reflection before going dark.
    if (vPeer.w>0. && vBlow.w<.027) {
      float age=vBlow.w;
      float turn=vGrain.w<0. ? 0. : smoothstep(.001,.012,age)*(1.-smoothstep(.015,.026,age));
      vec3 dir=normalize(vPeer.xyz+vec3(0.,0.,1.86*vPeer.w));
      vec3 halfRay=normalize(dir+vec3(0.,0.,1.));
      vec2 patchUV=(vL-vGrain.yz)/r;
      vec3 curved=normalize(halfRay+vec3(2.37*patchUV+.065*vN.xy,.0));
      vec3 surface=normalize(mix(ns,curved,turn));
      float spin=vSunward.w+40.*(fract(vSkin.x)-fract(vWorld.x));
      float visible=mix(1.-smoothstep(.001,.011,age),1.,turn);
      col=reflectedWorld(col,surface,reflect(vec3(0.,0.,-1.),surface),1./r,
                         vPeer,vSkin,vec4(1.,1.-turn,spin,visible),1.,
                         vSunward.xyz,vec3(.12,.195,.35),vec3(1.,.51,.2)*vNear);
    }
    col*=.14+.86*smoothstep(.025,.48,abs(vN.z));
  } else if (kind > .5) {
    // A chrome drop's: mirror. Each piece keeps the curve of the sphere it was (its normal there),
    // tilted as it turns, so it reflects Science's sky as that part of the sphere did: dark below, teal
    // above, the gold of the bright cloud overhead, the film's fringe toward its rim.
    vec3 ns = normalize(vec3(vL / r * .95, dome + .05));
    ns = normalize(ns + vec3(vN.xy * .8, 0.0));
    vec3 rf = reflect(vec3(0.0, 0.0, -1.0), ns);
    float y = -rf.y;
    col = snowLin(mix(${pv3(PALETTE.env.low)}, ${pv3(PALETTE.env.high)}, smoothstep(-.25, .75, y)) + ${pv3(PALETTE.env.top)} * smoothstep(.45, .95, y) * .8 + ${pv3(PALETTE.env.rim)} * pow(max(rf.x, 0.0), 5.0) * .7);
    float own = chrome ? mix(vWorld.x, vSec.w, loose) : vSec.w;
    vec3 film = snowLin(mix(mix(${pv3(PALETTE.film[0])}, ${pv3(PALETTE.film[1])}, .5 + .5 * sin(rr * 11.0 + own * 6.0)), ${pv3(PALETTE.film[2])}, .5 + .5 * sin(rr * 7.0 - own * 4.0)));
    col = mix(col, film, .5 * pow(rr, 3.0)) + vec3(1.0, .97, .9) * pow(max(dot(ns, H), 0.0), 60.0) * 2.0;
    if (uClick < .5) {
      // Each broken mirror sees a displaced patch of the same luminous
      // gas as the original lens. Keep the principal fracture edge crisp.
      float plane = chrome ? (dCut-2.) / r :
        vCuts.y / max(vCuts.x, .001) * .45 + (radius - vSec.y) / max(r - vSec.y, .01) - .5;
      float ridge = exp(-abs(plane) * min(r, 64.0));
      float slope = smoothstep(-.04, .04, plane) * loose;
      vec2 uv = vReflection + (rf.xy + n.xy * (slope - .5) * loose) * vec2(.085, -.14);
      vec3 sky = textureLod(uTexA, clamp(uv, .001, .999), 1.0).rgb;
      vec3 gas = textureLod(uGas, clamp(uv, .001, .999), 0.0).rgb;
      col = mix(col, snowLin(sky) + snowLin(gas) * 3.0, .46 - .22 * slope);
      col += vec3(.53, .82, 1.0) * ridge * (.16 + .6 * spec) * loose;
    }
  } else {
    // A water drop's: clear ice holding its gas's light, deepest at its middle (the cap's depth), lit
    // as it turns, glassy at its rim.
    col = tint * (.1 + .55 * dome * dome) * (.75 + .6 * dif) + vec3(.55, .78, 1.0) * pow(rr, 5.0) * .25 + vec3(1.0, .98, .94) * (spec * 1.8 + fres * .2);
  }
  if (uClick < .5) {
    if (chrome) {
      // A rough, dark broken wall below the original skin. Only the
      // flank facing the impact is incandescent. As it cools, it picks
      // up the copper of the disc and the blue of the opposite sky.
      float seed=vSec.w;
      float fresh=exp(-vBlow.w*(23.+21.*seed));
      float slag=.64*cleave+.36*grit;
      float cut=max(0.,dIn)/max(.49*aa,vSec.x*(.038+.21*slag));
      float wall=exp(-cut);
      float glare=smoothstep(-.2,.97,-dot(lip.xy,vBlow.xy)+.55*n.z);
      float sunward=smoothstep(-.22,.93,-dot(lip.xy,vSunward.xy)+n.z*vSunward.z);
      float flame=smoothstep(.24,.75,slag);
      float lit=mix(sunward,glare,fresh)*(.15+1.85*flame);
      float fire=(.24+.76*lit)*fresh*(.12+1.8*flame);
      vec3 basalt=vec3(.057,.042,.037)*slag*(.12+.92*lit);
      vec3 copper=vec3(1.,.197,.013);
      vec3 ember=mix(copper,vec3(1.,.68,.24),smoothstep(.72,1.95,fire));
      float glint=pow(max(.0,dot(n,H)),28.);
      vec3 cool=mix(vec3(.082,.168,.33),vec3(.71,.28,.066),sunward);
      vec3 reflected=cool*wall*(.38*lit+2.3*glint);
      float shielding=vGrain.w>=0. ? .12 : 1.;
      float albedo=clamp((.051+.66*slag*slag)*(.55+1.21*seed),.025,.8);
      col*=mix(1.,albedo,loose*shielding);
      col=mix(col,basalt,wall*loose*.95);
      float fissure=exp(-abs(cleave-.47)*61.)*flame;
      // Continue the moving crack front through release. The bright
      // broken floor emerges as the lips pull apart.
      float exposed=smoothstep(.0,.006,vBlow.w);
      col+=reflected*loose+ember*fire*(wall+.64*fissure)*exposed;
      // Keep the tumbling rock legible in the wide view. Its hot
      // broken edge survives the flash and ignites the following arc.
      float coal=(.051+.32*wall+.17*fissure)*(.68+.7*seed);
      vec3 core=mix(vec3(.99,.21,.036),vec3(1.,.66,.28),sunward);
      col+=core*coal*loose*shielding;
    }
    // Keep some large, cold facets while the smaller flecks are annealed.
    float heat = min(1.0, 1.12 * vU.y + vEmission.x * loose * smoothstep(.003,.025,vBlow.w));
    vec3 hot = mix(vec3(1.0,.30,.08),vec3(1.0,.86,.54),smoothstep(.62,1.35,vEmission.y));
    float taper = exp(-vU.z * vU.z * 2.4);
    col = mix(col, hot * (.16 + taper * 2.5), heat) * vEmission.y;
    if (vGrain.w >= 0. && vGrain.w < 1.1) {
      col += mirrorGlint(vL,vGrain.yz,1.,1.,vGrain.w,uNight) * (1.-smoothstep(.74,1.1,vGrain.w)) * loose * smoothstep(.018,.04,vBlow.w)*.52;
    }
  } else {
    // A click retains its spectral cleavage and flare as it fuses into the card.
    float t = rr * 5.0 + vSec.w * 9.0 + u * 3.0;
    vec3 prism = .5 + .5 * cos(TAU * (vec3(0.0, .33, .67) + t));
    col += (prism * .8 + .4) * exp(-max(dCut, 0.0) / 1.1) * (.35 + .9 * spec + .5 * fres) * (kind > 1.5 ? .3 : 1.0);
    col += vec3(.85, .93, 1.0) * exp(-max(dArc, 0.0) / 1.4) * .25;
    col += mix(tint, vec3(1.0), .6) * smoothstep(.86, 1.0, u) * .22;
  }
  float a = cov * (uClick>.5 ? 1.0 - smoothstep(.9, 1.0, u) : 1.) * (chrome ? mix(1.0, .86, smoothstep(0.0, .02, vBlow.w)) : .86) * vImage;
  // Plasma emits into the hot material beneath instead of occluding it.
  o = vec4(snowDisp(min(col, vec3(3.0))) * a, a * (1.0 - vU.y));
  web *= 1.0 - loose;
  o = vec4(o.rgb * (1.0 - web.a) + web.rgb, max(o.a, web.a));
}`;
// Four curved spans share five vertex pairs. Sample the same baked orbit as
// the ice at each pair, so tails bend round the lens and settle into real lanes.
const FIELDLINES_VS = VHEAD + SNOW_HEAD + SHADOW_VS + /* glsl */ `
out float vAcross;
out vec3 vLight;
void main() {
  int k = gl_InstanceID;
  int base = shardBase() + k * ${SHARD_TEXELS};
  vec4 S1 = dd(base + 1);
  vec2 WH = dd(0).xy, toS = uRegion.zw / WH;
  float P = transitP(uH), t0 = S1.y, t1 = S1.z;
  bool click = uClick > .5;
  float seed = fract(float(k) * .618034);
  vec2 hs;
  if (click) {
    hs = dd(base).xy * toS;
    float up = clickUp(hs);
    t0 = clickFreeze(up) + ${(CLICK.split + CLICK.lag).toFixed(4)} + seed * ${CLICK.stagger.toFixed(4)};
    t1 = t0 + clickFlight(up);
  }
  float u = (P - t0) / max(t1 - t0, 1e-4);
  if (u <= 0.0 || u >= 1.0 || (!click && P >= 1.035)) { gl_Position = GONE; return; }
  float along = click ? min(1.0, float(gl_VertexID / 2) / 3.0) : float(gl_VertexID / 2) * .25;
  vAcross = float(gl_VertexID % 2) * 2.0 - 1.0;
  vec2 tang, pos;
  vShadow = vec3(0.0);
  float halfWidth = 1.1;
  float light = sin(along * PI) * (click ? 1.0 - smoothstep(.94, 1.0, u) : 1.);
  if (click) {
    vec2 to = uO - hs;
    float tail = max(0.0, u - (1.0 - along) * .10);
    pos = uO - to * sqrt(max(1.0 - tail, 0.0));
    tang = normalize(to + 1e-4);
    vLight = vec3(.7,.82,.9) * .065 * light;
  } else {
    bool orbit = dd(23).w > .5;
    float heat = smoothstep(.58, .765, P);
    float span = .006;
    if (orbit) {
      // Limit the angular sweep in tight orbits. Otherwise a tail cuts
      // long, straight chords across the shadow instead of wrapping it.
      vec4 meta = dd(23);
      vec4 m=dd(int(meta.x)+2*k),end=dd(int(meta.x)+2*k+1);
      // (Its rate at the end, or now: a piece that has fallen in ends at rest.)
      vec2 head=acOrbit(m,end,meta.y,P);
      float rNow = max(head.x, 1.5);
      heat=acMelt(P,acWinding(m,head.y),seed,dd(base+5).x>0.);
      // Estimate the solver speed over the whole trail, including
      // the change of rate as the final fragments leave their worlds.
      float gather=smoothstep(.002,.038,P-t0);
      float reach = mix(.00155+.0041*gather,.0072,heat)*(.68+.66*seed);
      float rate = (acTimeOf(P)-acTimeOf(P-reach))/reach;
      float spin = max(abs(end.w), 1.0/(sqrt(rNow)*(rNow-1.0))) * rate;
      span = min(reach, .53 / max(spin, 1.0));
    }
    float speed;
    pos = shardAt(base, max(t0, P - (1.0 - along) * span), tang, speed) * toS;
    float bright = seed * seed * seed;
    float shift = smoothstep(.60, 1.32, acShift);
    vec3 gold = mix(vec3(1.0,.36,.09), vec3(1.0,.80,.43), shift);
    vec3 hue = mix(vec3(.57,.84,1.0),gold,clamp(heat + acHeat * 24.0,0.0,1.0));
    // The hotter head and finer tail have the same travel direction on
    // reverse seeks. Hand off to the incandescent surface, then lane paint.
    halfWidth = (.72 + .78 * along) * (1.1 + .74 * bright);
    float flux = (.074 + .21 * bright) * (.6 + .56 * shift);
    if (orbit) {
      // The hottest fragments draw the first interrupted amber arcs.
      // As the disc fills, its material takes over their emission.
      float hot=smoothstep(.002,.032,P-t0)*(1.-smoothstep(.68,.753,P));
      float sparks=hot*smoothstep(.38,.99,seed);
      hue=mix(hue,gold,.87*sparks);
      float rock=dd(base+5).x>0. ? 1. : 0.;
      hue=mix(hue,gold,.35*hot);
      // The final icy pair leaves a cool wake. Keep the colour on
      // each sample of the curve until that point has rounded the bend.
      if(t0>=${ICE_SPRAY.contact}) {
        float cold=1.-smoothstep(.16+.09*seed,.48+.13*seed,acTurns);
        hue=mix(hue,mix(vec3(.23,.53,1.),vec3(.68,.91,1.),bright),cold);
      }
      halfWidth*=1.+.35*rock*hot;
      flux*=mix(.5+.29*bright,1.,heat)+1.21*sparks+(.31+.72*rock)*hot;
    }
    flux *= 1.0 - .65 * smoothstep(.80,.92,P);
    vLight = hue * light * flux * (1.0 - smoothstep(.86,1.035,P));
    if (orbit) projectShadow(pos / toS, trFrame(WH,dd(19),P), P);
  }
  pos += vec2(-tang.y,tang.x) * vAcross * halfWidth;
  gl_Position = raceProject(vec3(pos, 0.0));
}`;
const FIELDLINES_FS = FHEAD + SHADOW_FS + /* glsl */ `
in float vAcross;
in vec3 vLight;
void main() {
  float g = exp(-vAcross * vAcross * 6.0);
  o = vec4(vLight * g * shadowVisibility(), 0.0);
}`;

// blend: 'opaque', 'over' (premultiplied) or 'add'. grid: which uniform holds the instance grid.
export const UNIT_PROGRAMS = {
  cubes: { vs: CUBES_VS, fs: CUBES_FS, verts: 36, blend: 'over' },
  streaks: { vs: STREAKS_VS, fs: STREAKS_FS, verts: CLICK_QUADS * 6, blend: 'over' },
  flow: { vs: FLOW_VS, fs: FLOW_FS, verts: 22 * 6, blend: 'over' },
  sheets: { vs: SHEETS_VS, fs: SHEETS_FS, verts: 30 * 12 * 6, blend: 'opaque' },   // per layer, instances: rows × (cols + 1)
  glitter: { vs: GLITTER_VS, fs: GLITTER_FS, verts: 6, blend: 'add' },
  fieldlines: { vs: FIELDLINES_VS, fs: FIELDLINES_FS, strip: true, verts: 10, blend: 'add' },   // instances: the lines the shards ride
  drops: { vs: DROPS_VS, fs: DROPS_FS, verts: 6, blend: 'over' },                         // instances: the clumps' drops, the stars' beads
  shards: { vs: SHARDS_VS, fs: SHARDS_FS, verts: 6, blend: 'over' },                      // instances: the frozen drops' shards
  // The scroll's solar system (glsl/worlds.js): the dust in the galaxies' arms, each world's thread of
  // light, the planets and their sun, and, over the pieces, the light where two of them meet.
  embers: { vs: VHEAD + SNOW_HEAD + INK_VS, fs: FHEAD + INK_FS, strip: true, verts: 4, blend: 'over' },
  currents: { vs: VHEAD + SNOW_HEAD + RIVER_VS, fs: FHEAD + NOISE + RIVER_FS, strip: true, verts: 2 * (STARDUST.folds.segments + 1), blend: 'over' },
  stardust: { vs: VHEAD + SNOW_HEAD + STARDUST_VS, fs: FHEAD + STARDUST_FS, verts: 6, blend: 'over' },
  streams: { vs: VHEAD + SNOW_HEAD + STREAM_VS, fs: FHEAD + NOISE + STREAM_FS, strip: true, verts: 4, blend: 'over' },
  motes: { vs: VHEAD + SNOW_HEAD + MOTES_VS, fs: FHEAD + MOTES_FS, verts: 6, blend: 'add' },
  trails: { vs: VHEAD + SNOW_HEAD + TRAILS_VS, fs: FHEAD + TRAILS_FS, strip: true, verts: 96, blend: 'add' },
  worlds: { vs: VHEAD + SNOW_HEAD + WORLDS_VS, fs: FHEAD + WORLDS_FS, verts: 6, blend: 'over' },
  ringDust: { vs: VHEAD + SNOW_HEAD + SHADOW_VS + RING_VS, fs: FHEAD + SHADOW_FS + RING_FS, verts: 6, blend: 'add' },
  meets: { vs: VHEAD + SNOW_HEAD + MEETS_VS, fs: FHEAD + MEETS_FS, verts: 6, blend: 'over' },
  // Outdoors → Photography, circles of confusion (glsl/lens.js): the discs.
  ...Object.fromEntries(Object.entries(LENS_UNITS).map(([name, u]) => [name, { vs: VHEAD + u.vs, fs: FHEAD + u.fs, verts: u.verts, blend: u.blend }])),
};

// ---- The fluid: stable fluids on a coarse grid over the Science → Racing seam --------------------
// Velocity in CSS px per second (y down) on an RG16F grid; one pass advects and adds the forces
// (the swirl, the scroll and the pointer, all near the front), then a pressure projection keeps it
// divergence-free. The ground only borrows its velocity to stir the flow, so it never decides
// where anything ends up.
const SIM_HEAD = /* glsl */ `#version 300 es
precision highp float;
#define PI 3.14159265
#define TAU 6.28318531
uniform vec2 uCells;
out vec4 o;
`;
export const SIM = {
  step: SIM_HEAD + NOISE + /* glsl */ `
uniform sampler2D uVelT;
uniform vec2 uSize;     // the strip, CSS px
uniform float uDt;
uniform float uTime;
uniform float uFront;   // the seam's P (flight.js transitP)
uniform float uScroll;  // viewport heights per second
uniform vec4 uPtr;      // the pointer in the strip (CSS px) and its motion (CSS px per second)
` + FLIGHT + /* glsl */ `
void main() {
  vec2 uv = gl_FragCoord.xy / uCells;
  vec2 v = texture(uVelT, uv).xy;
  vec2 back = uv - vec2(v.x, -v.y) * uDt / uSize;
  v = texture(uVelT, back).xy * 0.982;
  vec2 q = vec2(uv.x, 1.0 - uv.y) * uSize;
  float zone = exp(-pow((uFront - (0.15 + 0.5 * (1.0 - q.y / uSize.y) + 0.08)) / 0.25, 2.0));
  vec2 f = swirl(q, uTime * 0.8) * 320.0 * zone;
  f += vec2(sin(q.y * 0.018 + uTime) * 900.0, 260.0) * uScroll * zone;
  vec2 d = q - uPtr.xy;
  f += uPtr.zw * 6.0 * exp(-dot(d, d) / (110.0 * 110.0));
  v += f * uDt;
  o = vec4(clamp(v, -900.0, 900.0), 0.0, 1.0);
}`,
  divergence: SIM_HEAD + /* glsl */ `
uniform sampler2D uVelT;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy), m = ivec2(uCells) - 1;
  float l = texelFetch(uVelT, clamp(c - ivec2(1, 0), ivec2(0), m), 0).x;
  float r = texelFetch(uVelT, clamp(c + ivec2(1, 0), ivec2(0), m), 0).x;
  float b = texelFetch(uVelT, clamp(c - ivec2(0, 1), ivec2(0), m), 0).y;
  float t = texelFetch(uVelT, clamp(c + ivec2(0, 1), ivec2(0), m), 0).y;
  // y is down in velocity, up in the grid.
  o = vec4(0.5 * ((r - l) - (t - b)), 0.0, 0.0, 1.0);
}`,
  jacobi: SIM_HEAD + /* glsl */ `
uniform sampler2D uPres;
uniform sampler2D uDiv;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy), m = ivec2(uCells) - 1;
  float l = texelFetch(uPres, clamp(c - ivec2(1, 0), ivec2(0), m), 0).x;
  float r = texelFetch(uPres, clamp(c + ivec2(1, 0), ivec2(0), m), 0).x;
  float b = texelFetch(uPres, clamp(c - ivec2(0, 1), ivec2(0), m), 0).x;
  float t = texelFetch(uPres, clamp(c + ivec2(0, 1), ivec2(0), m), 0).x;
  o = vec4((l + r + b + t - texelFetch(uDiv, c, 0).x) * 0.25, 0.0, 0.0, 1.0);
}`,
  gradient: SIM_HEAD + /* glsl */ `
uniform sampler2D uPres;
uniform sampler2D uVelT;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy), m = ivec2(uCells) - 1;
  float l = texelFetch(uPres, clamp(c - ivec2(1, 0), ivec2(0), m), 0).x;
  float r = texelFetch(uPres, clamp(c + ivec2(1, 0), ivec2(0), m), 0).x;
  float b = texelFetch(uPres, clamp(c - ivec2(0, 1), ivec2(0), m), 0).x;
  float t = texelFetch(uPres, clamp(c + ivec2(0, 1), ivec2(0), m), 0).x;
  vec2 v = texelFetch(uVelT, c, 0).xy - 0.5 * vec2(r - l, -(t - b));
  o = vec4(v, 0.0, 1.0);
}`,
};
