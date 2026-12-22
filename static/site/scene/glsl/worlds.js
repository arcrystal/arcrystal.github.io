// The worlds of Science → Racing. Each remnant gathers into a world at its center and can spin off
// smaller worlds along its arms. All of them circle the same sun in the plane of the
// disc to come (worlds-plan.js has their paths). The same skin covers a planet while it is whole
// (units.js worlds) and every piece of it once it has broken (units.js shards).
import { PALETTE, lineRGB, rgb } from '../palette.js';
import { TRACK } from '../track-plan.js';
import { WORLDS, BAKE, DISC } from '../dew-config.js';
const v3 = c => `vec3(${c.map(x => Number(x).toFixed(5)).join(', ')})`;
const f = x => Number(x).toFixed(6);
const C = lineRGB(PALETTE);

// Where each world is, how large, how it looks: read from what worlds-plan.js baked (dew-plan.js packDew).
// Cell 1: records, the first world's cells, the first path; cell 2.w: how many worlds. Five cells a world:
// [its radius on its orbit, as it is hit, before it moved, seed], [when it starts to gather, when it is
// whole, when it is hit, when it breaks], [0 a planet, 1 chrome, 2 the sun; how banded; ringed; pale],
// [how teal, its axis, which way the blow comes from, whom it meets], [where they touch (px), how large the
// light of it is, whether it is a moon]. Radii and paths in the disc's units (r_s), in its plane.
export const WORLD_PATHS = /* glsl */ `
vec4 worldCell(int i, int k) { return acData(int(acData(1).y) + 5 * i + k); }
int worldCount() { return int(acData(2).w); }
// Turn the last part of the outward motion into a coast. The dust and
// the gas have to leave the spiral at the same radius and velocity.
float worldGrowth(float age) {
  float x=max(0.,age);
  return x-acIntegratedRamp(x,.84,1.16);
}
// Its path: two even runs of cubic knots, to its collision and past it.
vec2 worldPlane(int i, float P) {
  vec4 t = worldCell(i, 1);
  bool late = P > t.z;
  float a = late ? t.z : ${f(WORLDS.from)}, z = late ? t.w + .007 : t.z, n = late ? ${f(WORLDS.samples[1])} : ${f(WORLDS.samples[0])};
  float h = (z - a) / n, x = clamp((P - a) / h, 0.0, n), j = min(floor(x), n - 1.0), u = x - j, v = 1.0 - u;
  int at = int(acData(1).z) + i * ${WORLDS.samples[0] + WORLDS.samples[1] + 2} + (late ? ${WORLDS.samples[0] + 1} : 0) + int(j);
  vec4 A = acData(at), B = acData(at + 1);
  return (1.0 + 2.0 * u) * v * v * A.xy + u * v * v * h * A.zw + u * u * (3.0 - 2.0 * u) * B.xy - u * u * v * h * B.zw;
}
// A place in the plane on the screen (plan px), and how far in front of the middle of the system it is
// (toward the eye, px).
vec2 worldScreen(vec2 p, float P) { return acData(24).xy + trRotate(p * vec2(1.0, acView(P))) * acNear(p, P) * acData(23).z; }
float worldDepth(vec2 p, float P) { float k = acView(P); return p.y * sqrt(1.0 - k * k) * acData(23).z; }
vec2 worldAt(int i, float P) { return worldScreen(worldPlane(i, P), P); }
// Every planet starts at zero radius in its own dust knot. Begin slowly
// enough for the curling arms to wrap the first few pixels of the limb.
float worldRadius(int i, float P) {
  vec4 a = worldCell(i, 0), t = worldCell(i, 1);
  float w = trEase((P - ${f(WORLDS.from)}) / ${f(WORLDS.settled - WORLDS.from)}), kind = worldCell(i, 2).x;
  float r = exp(mix(log(a.z), log(a.x), w));
  if (kind < 1.5) r *= mix(1.0, a.y / a.x, smoothstep(.49, t.z - .002, P));
  float age = (P - t.x)/(t.y-t.x);
  r *= pow(smoothstep(.10,.98,age),.72);
  return r * acData(23).z * acNear(worldPlane(i, P), P);
}
// Its look for worldSkin (its seed, + 2 if pale; how teal; its axis; how banded), and how far it has turned.
vec4 worldLook(int i) { vec4 a = worldCell(i, 0), k = worldCell(i, 2), l = worldCell(i, 3); return vec4(a.w + 2.0 * k.w, l.xy, k.y); }
float worldSpin(int i, float P) { return uTime * .11 + min(P, worldCell(i, 1).w) * 7.0 + worldCell(i, 0).w * 40.0; }
// A disc's tilt as it falls in: it settles into the plane of the system it is joining.
vec2 worldTilt(vec2 tilt, float c, float P) {
  float e = smoothstep(0.0, .9, c), d = mod(${f(TRACK.tilt)} - tilt.x + 3.14159265, 6.28318531) - 3.14159265;
  return vec2(tilt.x + d * e, mix(tilt.y, acView(P), e));
}
// A disc falling in, c of the way: how much of its size is left (down to least), how much further it has
// turned (its rate climbing as it shrinks, its angular momentum kept) and how much tighter it is wound.
void worldFall(float c, float least, out float sc, out float turn, out float wound) {
  float e = smoothstep(0.0, 1.0, pow(c, 1.25));
  sc = mix(1.0, least, e);
  // Carry more of the turn on the tight inner spiral. A broad arm
  // crossing the frame covers less distance while it is still wide.
  turn = ${f(WORLDS.whirl)} * pow(c, 2.4) / (1. + 1.1*c*(1.-c));
  wound = ${f(WORLDS.wound)} * smoothstep(0.0, .85, c);
}
// The warm knot rides out along a curved arm, then follows the
// center of mass of the planet. Shared by the gas and the fast dust.
vec2 branchAt(vec2 root, vec2 end, float spin, float x) {
  vec2 d = end-root;
  float u = smoothstep(.0,1.,x);
  return root+d*u+vec2(-d.y,d.x)*spin*(.95*u*(1.-u));
}
`;

// Value noise in 3D on Hoskins' hash, so a sphere has no seam and no poles.
export const WORLD_SKIN = /* glsl */ `
const vec3 W_HA = ${v3(C.ha)}, W_S2 = ${v3(C.s2)}, W_GOLD = ${v3(C.gold)}, W_O3 = ${v3(C.o3)}, W_BLUE = ${v3(C.blue)}, W_WHITE = ${v3(C.white)};
float wH(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float wN(vec3 p) {
  vec3 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(wH(i), wH(i + vec3(1, 0, 0)), u.x), mix(wH(i + vec3(0, 1, 0)), wH(i + vec3(1, 1, 0)), u.x), u.y),
             mix(mix(wH(i + vec3(0, 0, 1)), wH(i + vec3(1, 0, 1)), u.x), mix(wH(i + vec3(0, 1, 1)), wH(i + vec3(1)), u.x), u.y), u.z);
}
float wF(vec3 p) { return .54 * wN(p) + .29 * wN(p * 2.03 + 5.1) + .17 * wN(p * 4.11 + 2.3); }
// n: the sphere's normal at this point (x right, y down, z toward the eye). W: its seed (+ 2: pale), how
// teal it is (0 gold .. 1 teal), how its axis leans, how strongly it is banded. turn: how far it has spun. Its
// colour (linear) and, in w, its height in the clouds (0 deep .. 1 high).
vec4 worldSkin(vec3 n, vec4 W, float turn) {
  float pale = step(1.5, W.x), c = cos(W.z), s = sin(W.z);
  W.x -= 2.0 * pale;
  vec3 q = vec3(c * n.x + s * n.y, -s * n.x + c * n.y, n.z);
  q = vec3(q.x, .91 * q.y - .415 * q.z, .415 * q.y + .91 * q.z);
  // The belts slide past one another: each latitude turns at its own rate.
  float a = turn * (1.0 - .16 * q.y * q.y), ca = cos(a), sa = sin(a);
  q = vec3(ca * q.x + sa * q.z, q.y, -sa * q.x + ca * q.z);
  vec3 o = vec3(W.x * 41.0, W.x * 17.0, W.x * 29.0);
  vec3 warp = vec3(wN(q * 2.3 + o), wN(q * 2.3 + o + 7.3), wN(q * 2.3 + o + 13.9)) - .5;
  vec3 curl = q + .30 * warp;
  curl += .11 * (vec3(wN(curl * 6.1 + o), wN(curl * 6.1 + o + 3.7), wN(curl * 6.1 + o + 8.1)) - .5);
  float belt = curl.y * mix(1.6, 4.4, W.w);
  float bands = wF(vec3(belt * 1.45 + o.x, .35 * curl.x + o.y, .35 * curl.z));
  float silk = wF(vec3(curl.x * 2.1, curl.y * mix(6.0, 15.0, W.w), curl.z * 2.1) + o + 4.0);
  float vein = 1.0 - abs(2.0 * wF(curl * 3.3 + warp * 1.4 + o + 21.0) - 1.0);
  float h = clamp(.5 + 1.55 * (bands - .5) + .72 * (silk - .5), 0.0, 1.0);
  vec3 gold = mix(mix(vec3(.050, .016, .006), W_S2 * vec3(.36, .27, .20), smoothstep(.05, .38, h)),
                  mix(W_HA * .74, mix(W_GOLD, W_WHITE, .45) * .94, smoothstep(.58, .93, h)), smoothstep(.30, .66, h));
  vec3 teal = mix(mix(vec3(.003, .017, .030), vec3(.006, .105, .135), smoothstep(.05, .38, h)),
                  mix(W_O3 * vec3(.55, .52, .56), mix(W_O3, W_WHITE, .72) * .90, smoothstep(.58, .95, h)), smoothstep(.30, .68, h));
  vec3 cream = mix(mix(vec3(.13, .060, .028), vec3(.52, .30, .15), smoothstep(.05, .42, h)),
                   mix(vec3(.86, .66, .43), vec3(1.0, .93, .80), smoothstep(.55, .92, h)), smoothstep(.32, .62, h));
  gold = mix(gold, cream, pale);
  // A thread of the other's colour runs through each, so they are one family.
  float thread = smoothstep(.80, .97, vein) * (.35 + .65 * smoothstep(.3, .7, silk));
  float hue = clamp(W.y + (W.y < .5 ? 1.0 : -1.0) * .62 * thread, 0.0, 1.0);
  return vec4(mix(gold, teal, hue), h);
}
// A world lit: L to its sun (z toward the eye), sun that light's colour and strength, M and glow a second
// light's (its partner's, a neighbour's end), heat how hot it still is from forming (1 → 0).
vec3 worldLit(vec3 n, vec4 W, float turn, vec3 L, vec3 sun, vec3 M, vec3 glow, float heat, float night) {
  vec4 k = worldSkin(n, W, turn);
  float d = dot(n, L), edge = 1.0 - n.z;
  // Day fades into night over a deep, warm twilight; the night is not black but the sky's own colour.
  float terminator = d + .092 * (k.w - .5);
  float day = smoothstep(-.105, .91, terminator);
  vec3 air = mix(mix(W_GOLD, W_WHITE, .3), mix(W_O3, W_BLUE, .4), W.y);
  vec3 dusk = mix(vec3(1.0, .42, .16), vec3(1.0), smoothstep(-.10, .42, d));
  vec3 col = k.rgb * (dusk * sun * day * 2.35 + mix(vec3(.030, .051, .108), vec3(.018, .032, .056), night));
  col += k.rgb * glow * 2.0 * smoothstep(-.25, .9, dot(n, M));
  // High cloud catches the light first: a fine relief along the terminator.
  col *= 1.0 + .64 * (k.w - .5) * exp(-9.0 * d * d);
  col += sun * vec3(1., .38, .113) * exp(-85. * terminator * terminator) * (.032 + .108 * k.w);
  col *= mix(1.0, .42, edge * edge);
  // Air: a thin bright arc on the lit limb that dies round the night side.
  col += air * sun * pow(edge, 3.4) * smoothstep(-.42, .62, d) * .85;
  col += air * glow * pow(edge, 2.6) * smoothstep(-.2, .6, dot(n, M)) * .7;
  col += mix(vec3(.024,.067,.125), vec3(.016,.042,.058), night) * pow(edge, 3.0);
  // A glassy sheen, as on the chrome beside it.
  float gloss = max(dot(n, normalize(L + vec3(0.0, 0.0, 1.0))), 0.0);
  col += sun * vec3(1.0, .95, .86) * (pow(gloss, 90.0) * .75 + pow(gloss, 14.0) * .07) * smoothstep(0.0, .35, d);
  // Young, it glows through its clouds.
  // (Its crust closes over the melt from its bands outward, and the melt shows between.)
  float melt = clamp(1.42 * heat - 1.05 * smoothstep(.22, .80, k.w), 0.0, 1.0);
  vec3 ember = mix(vec3(.42, .045, .008), mix(vec3(.95, .27, .045), vec3(1.0, .74, .38), smoothstep(.45, 1.0, melt)), smoothstep(0.0, .5, melt));
  col = mix(col, ember * (.22 + .92 * n.z * n.z), smoothstep(0.0, .35, melt));
  return col;
}
// Its brightest light held within what the screen can show.
vec3 worldEven(vec3 c) {
  float m = max(c.r, max(c.g, c.b));
  return m > .7 ? c * (.7 + .3 * (1.0 - exp(-(m - .7) / .3))) / m : c;
}
`;

// As the molten surface cools, trade Science's broad reflection overhead
// for the actual sun as it rises, then hand it back to the broken facets.
const d3 = h => `vec3(${rgb(h).map(x => x.toFixed(4)).join(', ')})`;
export const CHROME_FACE = /* glsl */ `
vec3 chromeFace(vec3 ns, float rr, float seed, vec2 uv, float orbit) {
  vec3 rf = reflect(vec3(0.0, 0.0, -1.0), ns);
  float y = -rf.y, spec = max(dot(ns, normalize(normalize(vec3(-.45, -.6, .66)) + vec3(0.0, 0.0, 1.0))), 0.0);
  vec3 col = mix(${d3(PALETTE.env.low)}, ${d3(PALETTE.env.high)}, smoothstep(-.25, .75, y)) + ${d3(PALETTE.env.top)} * smoothstep(.45, .95, y) * .8 + ${d3(PALETTE.env.rim)} * pow(max(rf.x, 0.0), 5.0) * .7;
  col *= col;
  vec3 film = mix(mix(${d3(PALETTE.film[0])}, ${d3(PALETTE.film[1])}, .5 + .5 * sin(rr * 11.0 + seed * 6.0)), ${d3(PALETTE.film[2])}, .5 + .5 * sin(rr * 7.0 - seed * 4.0));
  col = mix(col, film * film, .5 * pow(rr, 3.0)) + vec3(1.0, .97, .9) * pow(spec, 60.0) * mix(2., .19, orbit);
  uv = clamp(uv + rf.xy * vec2(.085, -.14), .001, .999);
  vec3 sky = textureLod(uTexA, uv, 1.0).rgb, gas = textureLod(uGas, uv, 0.0).rgb;
  return mix(col, sky * sky + gas * gas * 3.0, .46);
}
`;

const LIGHT_OUT = /* glsl */ `
vec3 worldShow(vec3 c) {
  c = worldEven(max(c, 0.0));
  return mix(12.92 * c, 1.055 * pow(c, vec3(1.0 / 2.4)) - .055, step(vec3(.0031308), c));
}
`;

// The worlds, farthest first. The different materials all cool from
// the same incandescent dust before their surface detail takes over.
export const WORLDS_VS = /* glsl */ `
const float RING_GOES = .016;   // a ring outlives its world by this much
out vec2 vD;
flat out vec4 vW;
flat out vec4 vS;      // its radius (px), what it is (0 planet, 1 chrome, 2 sun), how hot, how far through
flat out vec3 vL;      // the way to the sun
flat out vec3 vSun;    // the sun's light on it
flat out vec3 vM;      // the way to the second light, and its colour
flat out vec3 vGlow;
flat out vec4 vRing;   // ringed (1), its axis, how far it has turned, how settled (then, broken, 1 .. 2 as its ring goes)
flat out vec4 vAt;     // centre (strip px) or impact direction on a ring, companion's ring flag, tilt cosine
flat out vec4 vStar, vOcc, vPeer; // centre and radius in local radii. Negative radius: the collapsed sun
flat out vec4 vSkin;   // companion's cloud bands and axis, as seen in chrome
flat out vec4 vTide;   // pressure wave phase, crush, companion spin and visibility
flat out vec4 vFlash;  // source and strength of the nearest collision in the mirror
void main() {
  int n = worldCount(), id = gl_InstanceID;
  float P = transitP(uH);
  vec2 toS = uRegion.zw / dd(0).xy, k = QUAD[gl_VertexID] * 2.0 - 1.0;
  vW = vRing = vec4(0.0);
  vL = vM = vec3(0.0, 0.0, 1.0);
  vSun = vGlow = vec3(0.0);
  vAt = vec4(0.0);
  vStar = vOcc = vPeer = vSkin = vTide = vFlash = vec4(0.);
  // The one with this many behind it.
  // By depth, but never so that two change places while one covers the other: the sun, whose glow reaches
  // everywhere, is always first; the small knots stay in front as they form; a ringed world is a little
  // behind its partner; and two that meet keep the order they came in.
  float z[16], order[16];
  int i = 0;
  for (int j = 0; j < n; j++) {
    vec4 is = worldCell(j, 2);
    bool moon = worldCell(j, 4).w > .5;
    float then = min(P, worldCell(j, 1).z - .01);
    z[j] = worldDepth(worldPlane(j, P), P);
    order[j] = is.x > 1.5 ? -1e6 : worldDepth(worldPlane(j, then), P) - (is.z > .5 ? .5 * worldRadius(j, then) : 0.0)
      + (moon ? (P < .48 ? 1e5 * float(j + 1) : 0.0) : is.x > .5 && P < .38 ? 5e4 : 0.0);
  }
  for (int j = 0; j < n; j++) {
    int behind = 0;
    for (int m = 0; m < n; m++) if (order[m] < order[j] || (order[m] == order[j] && m < j)) behind++;
    if (behind == id) i = j;
  }
  vec4 t = worldCell(i, 1), kind = worldCell(i, 2);
  bool sun = kind.x > 1.5, chrome = kind.x > .5 && !sun;
  vec2 q = worldAt(i, P);
  // (Its path was baked to a little after the break. What is left of a ring goes on the way it was going.)
  if (P > t.w + .007) q += (worldAt(i, t.w + .007) - worldAt(i, t.w + .005)) * (P - t.w - .007) / .002;
  float r = worldRadius(i, P), dying = smoothstep(${f(WORLDS.dies[0])}, ${f(WORLDS.dies[1])}, P);
  if (P < t.x || P >= t.w + (kind.z > .5 ? RING_GOES : 0.0) || r * toS.y < .4 || (sun && dying >= 1.0)) { gl_Position = GONE; return; }
  float formed = smoothstep(t.y - .035, t.y + .045, P);
  // It swells for a moment as its fuel goes, then falls in on itself.
  if (sun) r *= (1.0 + .10 * smoothstep(${f(WORLDS.dies[0] - 0.03)}, ${f(WORLDS.dies[0])}, P)) * (1.0 - .93 * dying * dying);
  vec3 here = vec3(q, z[i]), star = vec3(worldAt(n - 1, min(P, ${f(WORLDS.dies[1])})), z[n - 1]);
  vec4 st = worldCell(n - 1, 1);
  float lit = smoothstep(st.x, st.y - .018, P);
  vL = normalize(star - here + 1e-3);
  vStar = vec4(star - here, worldRadius(n - 1, P) * (1. - dying * dying) - acPupil(P) * acData(23).z) / r;
  // The sun's light, then, as it fails, the cold light of what is left of it.
  vec3 warm = mix(vec3(1., .59, .24), vec3(1., .93, .82), lit);
  warm = mix(warm, vec3(1., .48, .17), smoothstep(0., .24, dying));
  vSun = mix(warm * lit, vec3(.50, .78, 1.0) * .34, smoothstep(.24, .81, dying));
  vTide.xy = vec2(smoothstep(t.z - .062, t.z + .006, P), smoothstep(t.w - .012, t.w, P));
  // Its partner lights it, warmer as they near; else the last to be destroyed does.
  int mate = int(worldCell(i, 3).w);
  if (mate >= 0 && mate < n - 1) {
    vec3 to = vec3(worldAt(mate, P), z[mate]) - here;
    vec4 mt = worldCell(mate, 1);
    vPeer = vec4(to, worldRadius(mate, P)) / r;
    vSkin = worldLook(mate);
    vAt.z = worldCell(mate, 2).z;
    vTide.zw = vec2(worldSpin(mate, P), worldCell(mate, 2).x < .5 ? smoothstep(mt.x, mt.y, P) : 0.);
    float gap = max(length(vPeer.xyz) - 1. - vPeer.w, 0.);
    vM = normalize(to + 1e-3);
    vGlow = vec3(1.0, .62, .30) * .95 * smoothstep(.485, .53, P) / (1.0 + 5.0 * gap * gap) * exp(-max(P - t.w, 0.0) / .006);
  }
  // The occluder whose shadow reaches furthest across this face. Its core and
  // penumbra are evaluated on the curved surface, including passing moons.
  float best = 0.;
  if (!sun && vStar.w > 0. && dot(vStar.xyz, vStar.xyz) > 1.) {
    for (int j = 0; j < n - 1; j++) {
      if (j == i) continue;
      vec3 at = (vec3(worldAt(j, P), z[j]) - here) / r;
      float u = dot(at, vStar.xyz) / dot(vStar.xyz, vStar.xyz);
      if (u <= 0. || u >= 1.) continue;
      float radius = worldRadius(j, P) / r;
      float overlap = radius + (1. - u) + u * vStar.w - length(at - u * vStar.xyz);
      if (radius > .001 && overlap > best) {
        best = overlap;
        vOcc = vec4(at, radius);
      }
    }
  }
  // (They add up, so none takes over from another in a step.)
  vec3 toward = vM * vGlow.x * vGlow.x;
  for (int j = 0; j < n; j++) {
    vec4 hit = worldCell(j, 4), tj = worldCell(j, 1);
    if (hit.z <= 0.0 || tj.z == t.z || P <= tj.z) continue;
    float age = P - tj.w, on = (age < 0.0 ? smoothstep(tj.z, tj.w, P) : exp(-age / .016));
    float then = min(P, tj.w);
    vec3 to = vec3(hit.xy + worldAt(j, then) - worldAt(j, tj.z), worldDepth(worldPlane(j, then), then)) - here;
    float far = length(to) / (hit.z * 5.0);
    vec3 g = vec3(1.0, .72, .42) * 1.5 * on / (1.0 + far * far);
    toward += normalize(to + 1e-3) * g.x * g.x;
    vGlow = sqrt(vGlow * vGlow + g * g);
    if (g.x > vFlash.w) vFlash = vec4(normalize(to + 1e-3), g.x);
  }
  if (dot(toward, toward) > 1e-12) vM = normalize(toward);
  float age = (P-t.x)/(t.y-t.x);
  float reach = sun ? 9.0 : kind.z > .5 ? 3.25 : chrome ? mix(1.42,1.03,smoothstep(.78,1.,age)) : 1.42;
  vD = k * (reach + 1.5 / (r * toS.y));
  vS = vec4(r * toS.y, kind.x, sun ? dying : chrome ? 1.-smoothstep(.36,1.,age) : 1.0 - formed,
            smoothstep(.105, sun ? .56 : .39, age));
  vW = worldLook(i);
  vRing = vec4(kind.z, worldCell(i, 3).y, worldSpin(i, P), P < t.w ? formed : 1.0 + max((P - t.w) / RING_GOES, 1e-4));
  float blow = worldCell(i, 3).z;
  vAt.xy = kind.z > .5 ? vec2(cos(blow), sin(blow)) : q * toS;
  vAt.w = acView(P);
  gl_Position = raceProject(vec3((q + vD * r) * toS, 0.0));
}`;
export const WORLDS_FS = WORLD_SKIN + LIGHT_OUT + /* glsl */ `
uniform float uNight;
uniform sampler2D uGas;
` + CHROME_FACE + /* glsl */ `
in vec2 vD;
flat in vec4 vW;
flat in vec4 vS;
flat in vec3 vL;
flat in vec3 vSun;
flat in vec3 vM;
flat in vec3 vGlow;
flat in vec4 vRing;
flat in vec4 vAt;
flat in vec4 vStar, vOcc, vPeer, vSkin, vTide, vFlash;

// One ring profile in three places: the dust itself, its shadow on
// the clouds, and the image swept across the approaching mirror.
const float CI = .34, SI = .940425;
vec3 ringNormal(float a) { return vec3(sin(a) * SI, -cos(a) * SI, CI); }
float ridge(float d, float w) { d /= w; return exp(-d*d); }
float ringMass(float r, float blur) {
  float gap = 1. - .95 * ridge(r - 1.98, .048 + blur) * (.048 / (.048 + blur));
  float skirt = smoothstep(1.32 - blur, 1.52 + blur, r) * (1. - smoothstep(2.30 - blur, 2.60 + blur, r));
  return skirt * gap * (.41 + .56 * ridge(r - 1.79, .175 + blur) + .39 * ridge(r - 2.18, .115 + blur));
}

// Finite angular size of the sun softens each transit at the limb.
float shadowAt(vec3 n) {
  if (vOcc.w <= 0.) return 1.;
  vec3 ray = vStar.xyz - n, block = vOcc.xyz - n;
  float f = clamp(dot(block, ray) / max(dot(ray,ray), .01), 0., 1.);
  float penumbra = max(.024, vStar.w * f);
  float dark = 1. - smoothstep(-penumbra, penumbra, length(block - ray*f) - vOcc.w);
  return 1. - .91 * dark * min(1., vOcc.w / penumbra) * smoothstep(0., .07, vStar.w);
}

// A reflected ray starts on the chrome. Test the globe and the inclined
// sheet separately so the far side of the rings disappears behind it.
vec3 reflectedWorld(vec3 base, vec3 n, vec3 ray, float px) {
  if (vPeer.w < .001 || vTide.w <= .001) return base;
  vec3 d = (vPeer.xyz - n) / vPeer.w;
  float z = dot(d, ray);
  if (z <= -2.9) return base;
  float miss = length(ray*z - d);
  float cone = clamp(px * z * 1.65, .025, .6);
  float sphere = step(0., z) * (1. - smoothstep(1. - cone, 1. + cone, miss));
  float hit = z - sqrt(max(0., 1. - miss*miss));
  vec3 L = normalize(vStar.xyz - vPeer.xyz + 1e-4);
  vec3 reflection = base;
  if (sphere > 0.) {
    vec3 face = normalize(ray * hit - d + 1e-5);
    vec3 skin = worldSkin(face, vSkin, vTide.z).rgb;
    float side = smoothstep(-.28, .87, dot(face,L));
    vec3 lit = skin * (.22 + 1.6 * side * vSun + vGlow);
    lit += vec3(1., .71, .33) * ridge(miss - .95, .083 + .19 * cone) * (.23 + side);
    reflection = mix(base, lit, sphere);
  }
  if (vAt.z > .5 && miss < 2.9) {
    vec3 normal = ringNormal(vSkin.z);
    float w = dot(ray, normal);
    float t = dot(d, normal) * sign(w) / max(.001, abs(w));
    float r = length(ray*t - d);
    // The near lip can pass through the mirror before the planet reaches
    // it. Roll the reflected light off as that strip goes grazing.
    float mass = ringMass(r, min(cone, .25)) * smoothstep(.0, .54, t) * smoothstep(.015, .13, abs(w));
    mass *= 1. - sphere * smoothstep(hit - .14, hit + .14, t);
    vec3 amber = mix(vec3(.95,.38,.064), vec3(1.,.84,.46), ridge(r - 1.79, .12 + cone));
    reflection = mix(reflection, amber * (1.18 + .76 * vGlow.x), mass);
  }
  return mix(base, reflection, vTide.w * (1. - vTide.y));
}
void main() {
  float vCrush = vTide.y;
  float q = length(vD), px = 1.0 / vS.x, aa = .75 * px;
  float disc = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, q);
  vec3 n = vec3(vD, sqrt(max(1.0 - q * q, 0.0)));
  if (vS.y > 1.5) {
    // The sun: a boiling surface, white at its middle and gold at its limb, its corona drawn out in
    // streamers. As it dies it goes blue-white and very small.
    float die = vS.z, born = vS.w;
    vec3 flow = n * 3.4 + vec3(0.0, uTime * .05, uTime * .03);
    float cells = wF(flow * 1.7 + 1.6 * wN(flow * .8)), fine = wN(flow * 6.0);
    float limb = n.z;
    disc = 1.0 - smoothstep(1.0 - 3.0 * px, 1.0 + px, q);
    float t = .12 + 1.05 * limb + .55 * (cells - .5) + .20 * (fine - .5) + .5 * smoothstep(.25, .7, die);
    vec3 hot = mix(mix(vec3(.93, .24, .035), vec3(1.0, .60, .17), smoothstep(-.05, .42, t)), vec3(1.0, .95, .80), smoothstep(.40, .95, t));
    // Spent, it reddens; then what is left of it is blue-white.
    hot = mix(hot, hot * vec3(1.0, .52, .30), smoothstep(0.0, .25, die));
    hot = mix(hot, vec3(.72, .88, 1.0), smoothstep(.30, .65, die));
    float radiance = mix(.78, 2.65, smoothstep(.26,.84, t)) * (.76 + .41*cells + .13*fine);
    vec3 col = hot * disc * mix(radiance, 4.6, smoothstep(.3, .8, die));
    float out_ = max(q - 1.0, 0.0);
    vec2 dir = vD / max(q, 1e-3);
    float stream = wF(vec3(dir * 2.3, uTime * .035 + 3.0)) * .8 + .5 * wN(vec3(dir * 7.0, uTime * .05));
    float corona = exp(-out_ * 2.1) * .30 + exp(-out_ * .62) * .20 * (.35 + 1.3 * stream) + .10 / (1.0 + out_ * out_);
    vec3 halo = mix(mix(vec3(1.0, .60, .24), vec3(1.0, .84, .58), exp(-out_ * 1.6)), vec3(.52, .80, 1.0), smoothstep(.3, .7, die));
    halo *= mix(vec3(1.0), vec3(.92, .50, .27), smoothstep(0.0, .16, die) * (1.0 - smoothstep(.3, .6, die)));
    float spike = exp(-min(abs(vD.x), abs(vD.y)) * vS.x / 1.0 - q / 2.6) * .42;
    col += halo * (corona * (1.0 - disc) + spike) * (1.0 - smoothstep(5.0, 9.0, q)) * mix(.62, 1.0, uNight);
    // (Its light covers the sky a little: the disc stays the brightest thing in it.)
    born *= 1.0 - smoothstep(.93, .998, die);   // (gone into the hole, not switched off in front of it)
    o = vec4(worldShow(col) * born, max(disc, .60 * exp(-out_ * 1.6)) * born);
    return;
  }
  // The rising tide pulls high cloud and bends the mirror before the
  // real fractures take over. Keep its limb locked to the baked facets.
  vec3 pull = normalize(vPeer.xyz + 1e-4);
  float facing = dot(n, pull);
  float tide = vTide.x * (1. - vCrush);
  n = normalize(n + tide * .23 * facing * n.z * (pull - facing*n));
  vec3 hotRim = vec3(1., .47, .115) * tide * smoothstep(.41, .98, facing) * (.12 + .44 * (1. - n.z));
  if (vS.y > .5) {
    float hot = vS.z;
    if (disc <= 0.0 && hot <= 0.) discard;
    // Chrome: a mirrored sphere, as its pieces will be.
    vec3 ns = normalize(vec3(n.xy * .95, n.z + .05));
    float mirror = (1.-hot) * (1. - vCrush);
    vec3 col = chromeFace(ns, q, vW.x, tUV(vAt.xy + vD * vS.x), mirror);
    // The sun in it, and its partner, and the dark side it still has.
    vec3 r = reflect(vec3(0.0, 0.0, -1.0), ns);
    float clear = shadowAt(n);
    vec3 sun = vSun * clear;
    float s = max(dot(r, vL), 0.0), m = max(dot(r, vM), 0.0);
    col *= .42 + .75 * smoothstep(-.5, .8, dot(n, vL)) * max(vSun.r, .45);
    // A cool blue shadow follows a transiting moon. The luminous image of
    // the sun narrows as the star contracts. Its cold remnant lights the facets.
    col *= mix(vec3(.32, .47, .61), vec3(1.), clear);
    vec3 d = vStar.xyz - ns;
    float t = dot(d, r), w = max(.016, t * px * 1.6);
    float rayDist = length(t*r - d);
    float sunHit = step(0., t) * (1. - smoothstep(-w, w, rayDist - vStar.w)) * clamp(vStar.w/w, 0., 1.);
    float core = mix(pow(s, 90.) * 3., sunHit * 5.2 + .65 * pow(s, 37.), smoothstep(0., .18, vStar.w));
    col += sun * (core + pow(s, 9.0) * .34 + pow(1.0 - n.z, 3.0) * smoothstep(-.3, .7, dot(n, vL)) * .5);
    // The dusty midplane bows around the chrome as the camera dives.
    // Where the dying sun was, its dark pupil takes a bite out of that arc.
    vec3 axis = vec3(vec2(${f(Math.sin(TRACK.tilt))},${f(-Math.cos(TRACK.tilt))}) * sqrt(max(0., 1.-vAt.w*vAt.w)), vAt.w);
    float altitude = dot(r, axis);
    float dust = wF(6.5*r + vec3(3.,4.,vRing.z*.4));
    float belt = ridge(altitude, .028 + .10*dust) * (.08 + 1.36*dust*dust);
    vec3 tint = mix(vec3(.34,.67,.91), vec3(1.,.62,.185), smoothstep(.2,.8,dust+.11*uNight));
    col *= 1. - .53 * mirror * (1. - smoothstep(.02,.43,abs(altitude)));
    col += mirror * tint * belt * (.39 + .54*s);
    if (vStar.w < 0. && t > 0.) {
      float rim = rayDist + vStar.w;
      float eclipse = mirror * smoothstep(.0,.19,-vStar.w);
      col *= 1. - eclipse * .98 * (1. - smoothstep(-w, w, rim));
      col += eclipse * vec3(.35,.80,1.) * ridge(rim, w);
    }
    col += vGlow * (pow(m, 16.0) * 1.5 + pow(m, 3.0) * .35);
    col = reflectedWorld(col, ns, r, px);
    col += vec3(1.,.61,.25) * vFlash.w * (1. - vCrush) * 4.5 * pow(max(dot(r, vFlash.xyz), 0.), 55.);
    // Loose gas winds into the near side of the molten surface. The
    // last hot seams migrate to the rim as the center cools to metal.
    float fire = 0.;
    if (hot>0.) {
      vec3 flow = vec3(vD*2.9, vW.x*7.+hot*1.6);
      float folds = wF(flow + vec3(n.y,-n.x,0.)*(1.8*hot+1.6*q));
      float edge = (.57-folds)*.52*hot;
      disc = 1.-smoothstep(1.-aa-.09*hot,1.+aa+.09*hot,q+edge);
      float crust = smoothstep(.0,.48,hot+.62*folds+.15*q-.54)*smoothstep(.0,.22,hot);
      vec3 lava = mix(vec3(.61,.19,.053),vec3(1.65,1.17,.72),smoothstep(.18,.83,folds));
      col = mix(col, lava*(.75+.88*folds),crust);
      fire = hot*ridge(q+edge-1.,.17)*(.44+folds);
    }
    float a = disc * vS.w;
    o = vec4(worldShow(col + hotRim)*a + vec3(1.,.63,.25)*fire*vS.w, a);
    return;
  }
  vec3 col = vec3(0.0);
  // (Broken, only its ring is left, for a moment: the pieces are units.js's.)
  float alpha = 0.0, whole = vS.w, broke = max(vRing.w - 1.0, 0.0), here = broke > 0.0 ? 0.0 : 1.0;
  disc *= 1.0 - smoothstep(.1, .5, broke);
  if (disc > 0.0 && broke <= 0.0) {
    vec3 sun = vSun * shadowAt(n);
    // The same silhouette that crosses the sky casts an arc on the planet.
    if (vRing.x > .5) {
      vec3 axis = ringNormal(vRing.y);
      float along = dot(vL,axis);
      float t = -dot(n,axis) * sign(along) / max(.001, abs(along));
      float opacity = ringMass(length(n + t*vL), max(px, .05)) * smoothstep(.0, .45, t);
      sun *= 1. - .78 * opacity * vRing.w * (1. - vCrush);
    }
    col = (worldLit(n, vW, vRing.z, vL, sun, vM, vGlow, vS.z, uNight) + hotRim) * disc;
    alpha = disc;
  }
  // The air beyond its limb, on the sunlit side.
  vec3 air = mix(mix(W_GOLD, W_WHITE, .3), mix(W_O3, W_BLUE, .4), vW.y);
  float side = smoothstep(-.45, .75, dot(vD / max(q, 1e-3), normalize(vL.xy + 1e-4)) * length(vL.xy) + .35 * vL.z);
  col += air * vSun * exp(-(q - 1.0) * 13.0) * (1.0 - disc) * side * .34 * here * (1.0 - vCrush) * (1.0 - smoothstep(1.2, 1.42, q));
  col += mix(vec3(1.0, .5, .2), W_WHITE, .3) * exp(-max(q - .8, 0.0) * 3.6) * vS.z * vS.z * .5 * here * (1.0 - smoothstep(1.0, 1.42, q));
  if (vRing.x > .5) {
    // What is left of its galaxy: a ring, its far side behind the world, its near side across it, the
    // world's shadow on it.
    float c = cos(vRing.y), s = sin(vRing.y);
    vec2 e = vec2(c * vD.x + s * vD.y, -s * vD.x + c * vD.y);
    vec2 orbit = vec2(e.x, e.y / CI);
    vec2 radial = orbit / max(length(orbit), .001);
    // A broad compression moves around the near arc as the companion
    // swings in from below. The crest arrives at the contact meridian.
    float angle = PI * vTide.x;
    float wake = dot(radial, vec2(cos(angle), sin(angle)));
    float crest = smoothstep(.65, 1., wake) * smoothstep(.0, .25, vTide.x);
    float rr = length(orbit) / (1.0 + .065 * crest * tide + .22 * broke);
    if (rr > 1.20 && rr < 2.72) {
      float seed = fract(vW.x);
      float band = wN(vec3(rr * 11.0, seed * 31.0, 1.0)) * .6 + wN(vec3(rr * 31.0, seed * 17.0, 5.0)) * .4;
      float footprint = min(.105, px * (1.0 + 1.9 * abs(radial.y)));
      float dens = ringMass(rr, footprint) * (.40 + .6 * smoothstep(.17, .66, band));
      vec3 at = vec3(vD, e.y * SI / CI);
      float along = dot(at, vL), dark = smoothstep(.92, 1.06, length(at - vL * along) + step(0.0, along) * 9.0);
      float cover = dens * (e.y > 0.0 ? 1.0 - disc * vCrush : 1.0 - disc) * min(vRing.w, 1.0);
      if (broke > 0.0) {
        // Torn away from the blow outward, grain by grain.
        float grit = wN(vec3(vD * 13.0, 3.0)) * .6 + wN(vec3(vD * 31.0, 9.0)) * .4;
        cover *= 1.0 - smoothstep(-.12, .12, 2.9 * broke - .8 * (1.0 - dot(vD / max(q, 1e-3), vAt.xy)) - 1.3 * grit);
      }
      vec3 light = vSun * dark + vGlow * .8 + .14;
      vec3 amber = mix(vec3(.94,.355,.068), vec3(1.,.83,.52), smoothstep(.32,.76,band));
      vec3 dust = amber * (.58 + .91 * band) * light;
      float braid = ridge(rr - 1.79, .045 + footprint) + .62 * ridge(rr - 2.18, .022 + footprint);
      dust += vec3(1.,.64,.22) * (.16 + .58*braid) * (.31 + dark);
      dust += vec3(1.,.71,.34) * crest * (1.25 + 2.8 * braid);
      col = mix(col, dust, cover);
      alpha = max(alpha, cover * .89);
    }
  }
  o = vec4(worldShow(col), alpha) * whole;
}`;

// The light where two worlds meet, one instance each. Over the worlds and over the pieces they become, so it is
// the same light before the break and after.
export const MEETS_VS = /* glsl */ `
out vec2 vD;
flat out vec3 vHit;    // how far they have crushed (0 .. 1), how long since they broke, the way between them
flat out int vImpact;
flat out vec4 vHole;   // the hole's middle and radius (from here, as vD), and whether this is behind it
void main() {
  int i = gl_InstanceID;
  if (i >= worldCount()) { gl_Position = GONE; return; }
  float P = transitP(uH);
  vec4 t = worldCell(i, 1), hit = worldCell(i, 4);
  if (hit.z <= 0.0 || P < t.z - .006 || P > t.w + .05) { gl_Position = GONE; return; }
  // (The two go on round as they crush: so does the light between them.)
  float then = min(P, t.w);
  vec2 toS = uRegion.zw / dd(0).xy, at = hit.xy + worldAt(i, then) - worldAt(i, t.z);
  vD = (QUAD[gl_VertexID] * 2.0 - 1.0) * 7.0;
  vHit = vec3((P - t.z) / (t.w - t.z), P - t.w, worldCell(i, 3).z);
  vImpact = i==int(dd(10).z) ? 1 : t.z<dd(10).x ? 0 : worldCell(int(worldCell(i,3).w),2).x>.5 ? 3 : 2;
  vHole = vec4((acData(24).xy - at) / hit.z, acPupil(P) * acData(23).z / hit.z, worldDepth(worldPlane(i, then), then) < 0.0 ? 1.0 : 0.0);
  gl_Position = raceProject(vec3((at + vD * hit.z) * toS, 0.0));
}`;
export const MEETS_FS = WORLD_SKIN + LIGHT_OUT + /* glsl */ `
uniform float uNight;
in vec2 vD;
flat in vec3 vHit;
flat in int vImpact;
flat in vec4 vHole;
void main() {
  // A dark seam, then light at the contact, flattened between them; as they break it goes out through the
  // pieces, cream to amber.
  float q = length(vD), crush = clamp(vHit.x, 0.0, 1.0), after = max(vHit.y, 0.0);
  vec2 e = vec2(cos(vHit.z), sin(vHit.z)), l = vec2(dot(vD, e), dot(vD, vec2(-e.y, e.x)));
  float lit = smoothstep(-.10, .22, vHit.x) * (vHit.y > 0.0 ? exp(-after / .0075) : .35 + .65 * crush * crush);
  float seam = exp(-pow(abs(l.x) / (.035 + .05 * crush), 1.3) - pow(abs(l.y) / (.22 + .50 * crush), 2.0));
  float core = exp(-q / (.09 + .20 * crush)), halo = exp(-q * q / (.35 + 1.0 * crush));
  vec3 cream = mix(W_GOLD, W_WHITE, .62), amber = vec3(1.0, .47, .13);
  // A cool first break, the incandescent crush that cuts the rings,
  // and the shorter, raking blows on the far side of the orbit.
  if(vImpact==0) {
    amber = vec3(.19,.49,.94);
    cream = vec3(.61,.85,1.);
    lit *= .75;
  } else if (vImpact>1) {
    amber = vImpact==2 ? vec3(.15,.78,.91) : vec3(1.,.34,.16);
    lit *= .68;
  }
  vec3 col = cream * (1.7 * seam + 1.3 * core) * lit, broad = amber * halo * .34 * lit;
  if(vImpact==1){
    // Seen edge on, the thin sheet squeezed out perpendicular to
    // the collision glances across the rings and the lower mirror.
    float edge = abs(l.x+.076*l.y*l.y)/(.037+.071*abs(l.y));
    float cut = exp(-edge*edge-.94*abs(l.y)) * smoothstep(.17,.85,crush);
    col = col*.76 + cut*lit*vec3(1.24,.59,.14);
    broad *= .64;
  }
  if (vHit.y > 0.0) {
    col *= exp(-after / .006);
    broad += amber * exp(-q * q / (1.2 + 260.0 * after)) * .34 * exp(-after / .010) * smoothstep(0.0, .004, after);
  }
  // The hole gives none of it back: nothing where it is behind, and hardly any glow where it is before.
  float hole = 1.0 - smoothstep(vHole.z * .97, vHole.z * 1.01 + 1e-4, length(vD - vHole.xy));
  col *= 1.0 - .95 * hole * smoothstep(0.0, .004, after);
  col = (col + broad * (1.0 - .9 * hole)) * (1.0 - hole * vHole.w) * (1.0 - smoothstep(.025, .05, after));
  col *= (1.0 - smoothstep(5.0, 7.0, q)) * mix(vec3(1.0, .86, .72), vec3(1.0), uNight);
  o = vec4(worldShow(col), 0.0);
}`;

// The dust in the galaxies' arms: grains that turn with the gas (glsl/dew.js dewDisc's own frame), and
// stream inward along it as each disc falls in, into its world.
export const MOTES_VS = /* glsl */ `
out vec2 vL;
flat out vec4 vC;
vec2 moteAt(float P, vec4 E0, vec4 E1, vec4 E2, vec4 E3, float dir, vec2 h, vec2 h2, float lift, out float near) {
  float x = worldGrowth((P - E0.z) / E0.w), c = clamp((P - E3.x) / (E3.y - E3.x), 0.0, 1.0), sc, turn, wound;
  worldFall(c, E3.w / E1.x, sc, turn, wound);
  // Its own fall through the disc: the inner grains go first.
  float rho0 = .10 + .92 * pow(h.x, .72), late = clamp((c - .30 * rho0) / (.96 - .30 * rho0), 0.0, 1.0);
  float rho = rho0 * (1.0 - late * late * (.35 + .65 * late));
  float R0 = E1.x * x * pow((1.0 + ${f(Math.pow(0.15, 1.8))}) / (${f(Math.pow(0.15, 1.8))} + pow(x, 1.8)), 1.0 / 3.0) * sc;
  // On an arm, a little off its crest (dewDisc's wave).
  float crest = -E1.w * 8.5 + (h.y < .5 ? 0.0 : PI) + (h2.x + h2.y - 1.0) * 1.05;
  float psi = dir * ((${f(DISC.wind)} + wound) * log(rho + .14) + ${f(DISC.turn)} * x - ${f(WORLDS.spin)} * (x - 1.0) - uTime * ${f(WORLDS.drift)} - turn);
  vec2 p = rho * vec2(cos(crest - psi), sin(crest - psi)), tilt = worldTilt(E2.xy, c, P);
  float ci = tilt.y, si = sqrt(1.0 - ci * ci), w = lift * .05;
  near = ${f(DISC.eye)} / max(${f(DISC.eye)} - p.y * si - w * ci, .4);
  vec2 e = vec2(p.x, p.y * ci - w * si) * near;
  vec2 centre = E0.xy;
  if (P > ${f(WORLDS.from)}) {
    vec2 pl = worldPlane(int(E3.z), P);
    centre = worldScreen(pl, P);
    R0 *= acNear(pl, P);
  }
  return centre + (vec2(cos(tilt.x), sin(tilt.x)) * e.x + vec2(-sin(tilt.x), cos(tilt.x)) * e.y) * R0;
}
void main() {
  int k = gl_InstanceID, ev = int(dd(25).x);
  int cloud = k % max(ev+int(dd(25).w), 1), b = int(dd(25).y) + 5 * cloud;
  vec4 E0 = dd(b), E1 = dd(b + 1), E2 = dd(b + 2), E3 = dd(b + 3), E4 = dd(b + 4);
  float P = transitP(uH), x = (P - E0.z) / E0.w, c = clamp((P - E3.x) / (E3.y - E3.x), 0.0, 1.0);
  vec2 h = hash2(vec2(float(k) * 1.37, 7.1)), h2 = hash2(vec2(float(k) * .73, 31.7)), h3 = hash2(vec2(float(k) * 2.11, 3.9));
  if (x < .12 || P >= E3.y) { gl_Position = GONE; return; }
  float near, was;
  vec2 toS = uRegion.zw / dd(0).xy;
  vec4 previous = E0;
  if (cloud>=ev) {
    previous.xy = branchAt(E4.xy,E0.xy,E4.z,x-.0022/E0.w);
    E0.xy = branchAt(E4.xy,E0.xy,E4.z,x);
  }
  vec2 s = moteAt(P, E0, E1, E2, E3, E4.z, h, h2, h3.x - .5, near) * toS;
  // Drawn out along the way it is going, more the faster it falls.
  vec2 d = s - moteAt(P - .0022, previous, E1, E2, E3, E4.z, h, h2, h3.x - .5, was) * toS;
  float l = length(d);
  d = l > .01 ? d / l : vec2(1.0, 0.0);
  l = min(l, 26.0) * smoothstep(0.0, .3, c);
  float size = (.55 + 1.1 * h3.y * h3.y * h3.y) * mix(.8, 1.25, clamp(near - .6, 0.0, 1.0));
  if (cloud>=ev) size*=mix(.48,.96,E1.z);
  vec2 q = QUAD[gl_VertexID] * 2.0 - 1.0;
  vL = vec2(q.x < 0.0 ? -2.6 - l / size : 2.6, q.y * 2.6);
  float show = smoothstep(.12, .45, x) * (.35 + .65 * smoothstep(0.0, .4, c)) * (1.0 - smoothstep(.90, 1.0, c)) * (.35 + .65 * h2.x);
  vec3 tint = fract(h.y * 7.0) < .35 ? vec3(.55, 1.0, .96) : vec3(1.0, .82, .52);
  vC = vec4(mix(tint, vec3(1.0, .97, .92), .15 + .45 * h3.y) * show * .8, l / size);
  gl_Position = raceProject(vec3(s + (d * vL.x + vec2(-d.y, d.x) * vL.y) * size, 0.0));
}`;
export const MOTES_FS = /* glsl */ `
in vec2 vL;
flat in vec4 vC;
void main() {
  float x = vL.x > 0.0 ? vL.x : vL.x * 2.6 / (2.6 + vC.w);
  o = vec4(vC.rgb * exp(-1.15 * (x * x + vL.y * vL.y)), 0.0);
}`;

// Where each world has just been: a fine thread of dust along its orbit, bright at the world and gone
// within a fraction of a turn. It lies in the plane, so it tips with the camera.
export const TRAILS_VS = /* glsl */ `
out vec2 vT;
flat out vec3 vC;
void main() {
  int i = gl_InstanceID;
  if (i >= worldCount()) { gl_Position = GONE; return; }
  float P = transitP(uH), along = float(gl_VertexID / 2) / 47.0;
  vec4 a = worldCell(i, 0), t = worldCell(i, 1), kind = worldCell(i, 2), look = worldCell(i, 3);
  if (kind.x > 1.5 || worldCell(i, 4).w > .5 || P < .31 || P >= t.w + .03) { gl_Position = GONE; return; }
  // Follow the moving contact through the crush. Coast over the last
  // .006 of the recorded path while the first splinters take over.
  float head = P-acIntegratedRamp(P,t.w,t.w+.012);
  float r = length(worldPlane(i, head)), span = min(.075, 1.15 * sqrt(r) * (r - 1.0) / ${f(BAKE.rate * BAKE.slow)});
  float at = max(head - (1.0 - along) * span, ${f(WORLDS.from)});
  vec2 toS = uRegion.zw / dd(0).xy, q = worldScreen(worldPlane(i, at), P) * toS;
  vec2 d = worldScreen(worldPlane(i, at + .0006), P) * toS - q;
  float l = length(d);
  d = l > 1e-4 ? d / l : vec2(1.0, 0.0);
  float side = float(gl_VertexID % 2) * 2.0 - 1.0;
  vT = vec2(side, along);
  float show = smoothstep(.31, .41, P) * (1.0 - smoothstep(t.w - .01, t.w + .03, P));
  vC = mix(vec3(1.0, .80, .50), vec3(.50, .95, .95), kind.x > .5 ? .75 : look.x) * show;
  gl_Position = raceProject(vec3(q + vec2(-d.y, d.x) * side * 1.6, 0.0));
}`;
export const TRAILS_FS = /* glsl */ `
uniform float uNight;
in vec2 vT;
flat in vec3 vC;
void main() {
  float a = exp(-vT.x * vT.x * 4.0) * vT.y * vT.y * (.72 + .28 * sin(vT.y * 210.0) * sin(vT.y * 87.0));
  o = vec4(vC * a * mix(.50, .40, uNight), 0.0);
}`;
