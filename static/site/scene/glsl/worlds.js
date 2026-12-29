// The worlds of Science → Racing. Each remnant gathers into a world at its center and can spin off
// smaller worlds along its arms. All of them circle the same sun in the plane of the
// disc to come (worlds-plan.js has their paths). The same skin covers a planet while it is whole
// (units.js worlds) and every piece of it once it has broken (units.js shards).
import { PALETTE, lineRGB } from '../palette.js';
import { SOLAR_SCALE, SOLAR_FACE } from './solar.js';
import { TRACK } from '../track-plan.js';
import { STELLAR_FLOW, SN_GRAVITY, SN_FRONTS, ORBIT_DUST } from './remnants.js';
import { WORLDS, BAKE, STARDUST } from '../dew-config.js';
const v3 = c => `vec3(${c.map(x => Number(x).toFixed(5)).join(', ')})`;
const f = x => Number(x).toFixed(6);
const C = lineRGB(PALETTE);

// A fixed envelope contracts around growing rock. Both the vertex
// bounds and fragment coordinates use units of the finished radius.
const PROTOPLANET = /* glsl */ `
// Delay solidification until the leading particles have reached the
// nucleus. The last arrivals finish the outer layers.
vec2 planetWindow(vec2 t) {
  return vec2(t.x+${f(STARDUST.delay)},${f(STARDUST.finish)}+${f(STARDUST.stagger)}*(t.y-${f(STARDUST.reference)}));
}
float planetAge(vec2 t,float P) {
  vec2 w=planetWindow(t);
  return (P-w.x)/(w.y-w.x);
}
float worldEnvelope(float age) {return mix(4.7,1.97,smoothstep(.1,1.2,age));}
float worldBuilt(float age) {return pow(smoothstep(${f(STARDUST.solid)},1.03,age),.74);}
`;

// Where each world is, how large, how it looks: read from what worlds-plan.js baked (dew-plan.js packDew).
// Cell 1: records, the first world's cells, the first path; cell 2.w: how many worlds. Five cells a world:
// [its radius on its orbit, as it is hit, before it moved, seed], [when it starts to gather, when it is
// whole, when it is hit, when it breaks], [0 a planet, 1 chrome, 2 the sun; how banded; ringed; pale],
// [how teal, its axis, which way the blow comes from, whom it meets], [where they touch (px), how large the
// light of it is, whether it is a moon]. Radii and paths in the disc's units (r_s), in its plane.
export const WORLD_PATHS = SOLAR_SCALE + PROTOPLANET + /* glsl */ `
vec4 worldCell(int i, int k) { return acData(int(acData(1).y) + 5 * i + k); }
int worldCount() { return int(acData(2).w); }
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
// During formation the guiding centres follow the outward transfer
// of material from the denser inner disc into the planetary orbits.
float systemSpread(float P) { return .64+.36*trEase((P-.246)/.217); }
vec2 worldScreen(vec2 p, float P) { return acData(24).xy + trRotate(p * vec2(1.0, acView(P))) * acNear(p, P) * acData(23).z * systemSpread(P); }
float worldDepth(vec2 p, float P) { float k = acView(P); return p.y * sqrt(1.0 - k * k) * acData(23).z * systemSpread(P); }
vec2 worldAt(int i, float P) { return worldScreen(worldPlane(i, P), P); }
// Every planet starts at zero radius in its own dust knot. Begin slowly
// enough for the curling arms to wrap the first few pixels of the limb.
float worldRadius(int i, float P) {
  vec4 a = worldCell(i, 0), t = worldCell(i, 1);
  float w = trEase((P - ${f(WORLDS.from)}) / ${f(WORLDS.settled - WORLDS.from)}), kind = worldCell(i, 2).x;
  float r = exp(mix(log(a.z), log(a.x), w));
  if (kind < 1.5) r *= mix(1.0, a.y / a.x, smoothstep(.49, t.z - .002, P));
  float age = planetAge(t.xy,P);
  r *= kind > 1.5 ? solarScale(P) : worldBuilt(age);
  return r * acData(23).z * acNear(worldPlane(i, P), P);
}
// Compress the pair along the contact normal, bulging perpendicular to
// the blow. Warp the ring, the fracture network and the face together.
// The residual stress is gone when the free plates inherit their paths.
vec2 pressLimb(vec2 delta, int i, float P) {
  vec4 hit=acData(10);
  if (P <= hit.x || P >= hit.y) return delta;
  int a=int(hit.z), b=int(worldCell(a,3).w);
  if (i!=a && i!=b) return delta;
  vec2 n=normalize(worldAt(b,P)-worldAt(a,P));
  float t=(P-hit.x)/(hit.y-hit.x);
  float s=.073*(1.-exp(-t*8.))*(1.-smoothstep(.42,1.,t));
  return delta*(1.+.52*s)-1.52*s*n*dot(delta,n);
}
// Hold one wide composition through all four collisions. The lens and
// the source of every fragment must stay in view. Only after the last
// fragments have joined the flow do we move closer to the disc.
vec4 gravityCamera(float P) {
  vec2 wh=acData(0).xy;
  float tall=1.-smoothstep(.51,1.18,wh.x/wh.y);
  float disc=smoothstep(.667,.807,P)*(1.-smoothstep(.857,1.02,P));
  return vec4(wh*.5,1.+disc*mix(.115,.53,tall),0.);
}
vec2 gravityRay(vec2 q, vec4 cam) {
  return cam.xy + rot(-cam.w)*(q-.5*acData(0).xy)/cam.z;
}
// Its look for worldSkin (its seed, + 2 if pale; how teal; its axis; how banded), and how far it has turned.
vec4 worldLook(int i) { vec4 a = worldCell(i, 0), k = worldCell(i, 2), l = worldCell(i, 3); return vec4(a.w + 2.0 * k.w, l.xy, i < 2 ? -k.y : k.y); }
float worldSpin(int i, float P) {
  float rotation=acClocks(min(P,worldCell(i,1).w)).y;
  return uTime*.11+rotation*.065+5.56+worldCell(i,0).w*40.;
}
`;

// Value noise in 3D on Hoskins' hash, so a sphere has no seam and no poles.
export const WORLD_SKIN = /* glsl */ `
const vec3 W_GOLD = ${v3(C.gold)}, W_O3 = ${v3(C.o3)}, W_BLUE = ${v3(C.blue)}, W_WHITE = ${v3(C.white)};
float wH(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float wN(vec3 p) {
  vec3 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(wH(i), wH(i + vec3(1, 0, 0)), u.x), mix(wH(i + vec3(0, 1, 0)), wH(i + vec3(1, 1, 0)), u.x), u.y),
             mix(mix(wH(i + vec3(0, 0, 1)), wH(i + vec3(1, 0, 1)), u.x), mix(wH(i + vec3(0, 1, 1)), wH(i + vec3(1)), u.x), u.y), u.z);
}
float wF(vec3 p) { return .54 * wN(p) + .29 * wN(p * 2.03 + 5.1) + .17 * wN(p * 4.11 + 2.3); }
// The reflection field is in direction space, continuous across the
// limb and shared with the turning plates. A thin folded band rides
// between a dark dust lane and a broad bank of reflected starlight.
vec3 platinum(vec3 ray, float seed, float turn) {
  vec3 p=ray + vec3(seed*6.,turn*.053,2.);
  float bank=wF(2.7*p);
  float wave=wF(7.*p+bank*3.);
  float sand=wF(46.*p+wave*5.);
  float h=dot(ray,vec3(-.24,.89,.31))+.45*(bank-.53)+.12*(wave-.5);
  float crest=h+.039*(sand-.5);
  float arch=abs(crest+.31);
  float edge=exp(-arch*56.);
  float high=exp(-arch*4.6)*(.20+1.36*smoothstep(.27,.68,wave+.22*(sand-.5)));
  float low=exp(-abs(crest-.34)*14.);
  float veil=.18+1.78*pow(max(.0,abs(ray.x*.9-ray.z*.43)),3.);
  vec3 steel=mix(vec3(.002,.004,.008),vec3(.08,.115,.14),bank*bank);
  // Fine specular ripples follow the reflected gas.
  float trace=wF(p*vec3(24.,47.,19.)+vec3(sand,wave,bank)*1.3);
  float filigree=exp(-abs(crest+.21+.047*trace)*103.);
  float rift=smoothstep(.23,.77,trace+.44*(sand-.5));
  float polished=pow(max(0.,dot(ray,vec3(-.57,.56,.597))),8.);
  steel+=vec3(.65,.79,.81)*polished*(.012+.32*rift*rift);
  steel+=vec3(.65,.84,.95)*filigree*rift*rift;
  steel *= .33+1.27*smoothstep(.07,.64,abs(h+.024));
  steel += vec3(.62,.765,.99)*veil*(.56*high+edge*.58+low*.23)*(.54+.92*rift);
  float ripples=exp(-abs(crest+.255+.025*wave)*185.)+.63*exp(-abs(crest-.45)*79.);
  steel+=vec3(.88,.945,1.)*ripples*(.26+wave*wave);
  float gold=exp(-abs(crest-.12-.125*wave)*37.);
  steel+=vec3(1.,.59,.24)*gold*(.105+.73*wave)*(.23+1.23*sand);
  // The gas and star pinpricks resolve at different spatial scales.
  float speck=wN(ray*168.+seed);
  return steel + vec3(.88,.94,1.)*smoothstep(.89,.99,speck)*.32;
}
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
  // Different angular velocities stretch the atmospheric eddies into
  // fine lines. Wind around the eye of a storm in co-rotating space.
  vec2 eye = q.xy-vec2(.32,-.22);
  eye.y*=1.8;
  float cyclone = exp(-17.*dot(eye,eye))*smoothstep(.1,.72,q.z);
  float twist=4.1*cyclone;
  vec2 spun = mat2(cos(twist),sin(twist),-sin(twist),cos(twist))*eye;
  q.xy += (spun-eye)*vec2(1.,.55556);
  vec3 warp=vec3(wN(3.5*q+o),wN(3.5*q+o+7.3),wN(3.5*q+o+13.9))-.5;
  vec3 curl=q+.138*warp;
  float eddies=wF(9.8*curl+o+warp*2.2);
  float detail=wF(39.*curl+o+3.4*eddies);
  float grain=wN(151.*curl+detail*6.);
  float vein=curl.y+.077*(eddies-.5)+.025*(detail-.5)+.004*(grain-.5);
  float belts=vein*mix(8.,15.,W.w);
  float storm=wF(vec3(belts+o.x,curl.x,curl.z));
  float silk=wN(vec3(vein*85.,curl.x*5.,curl.z*5.)+o);
  // Stretch the smallest eddies along the shearing cloud layers.
  float whorl=wF(vec3(curl.xz*13.+grain*.31,vein*59.)+silk*1.6+o);
  float lace=wN(vec3(curl.xz*51.,vein*319.+whorl*6.)+o);
  float h=clamp(.49+1.78*(storm-.51)+.405*(silk-.55)+.34*(detail-.48)+.49*(whorl-.5)+.2*(lace-.45),0.,1.);
  vec3 ivory=vec3(.97,.844,.669), copper=vec3(.41,.138,.037);
  vec3 bronze=mix(vec3(.040,.014,.008),copper,smoothstep(.02,.46,h));
  vec3 blue=mix(vec3(.002,.008,.028),vec3(.036,.107,.21),smoothstep(.10,.46,h));
  vec3 deep=mix(bronze,blue,smoothstep(.35,.7,W.y));
  vec3 gas=mix(deep,mix(ivory,vec3(.70,.80,.96),W.y),smoothstep(.38,.82,h+.08*pale));
  gas*=.28+.59*detail+.33*grain+.19*sin(vein*391.+3.*silk)+.48*lace;
  gas+=vec3(.55,.235,.097)*(1.-cyclone)*exp(-abs(cyclone-.48)*12.);
  // Only the first, rocky pair have a negative band flag. Split a
  // cooled basalt crust along ridges of a warped three-dimensional field.
  if (W.w<0.) {
    float fissure=abs(wF(curl*3.3+warp*.8+o)-.50+.051*(detail-.5));
    float lava=exp(-fissure*108.)+.21*exp(-fissure*31.);
    vec3 rock=vec3(.008,.015,.028)*(.42+2.3*detail*grain);
    return vec4(rock+vec3(.81,.125,.007)*lava,-lava);
  }
  return vec4(gas,h);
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
  float bask=smoothstep(-.19,.92,dot(n,M));
  col += k.rgb * glow * 1.56*bask;
  col *= .36+.64*smoothstep(.0,.33,length(sun-vec3(.12,.195,.35))+.45*bask);
  // High cloud catches the light first: a fine relief along the terminator.
  col *= 1.0 + .64 * (k.w - .5) * exp(-9.0 * d * d);
  col += sun * vec3(1., .38, .113) * exp(-85. * terminator * terminator) * (.032 + .108 * k.w);
  col *= mix(1.0, .42, edge * edge);
  // Air: a thin bright arc on the lit limb that dies round the night side.
  col += air * sun * pow(edge, 3.4) * smoothstep(-.42, .62, d) * .85;
  col += air * glow * pow(edge, 2.6) * smoothstep(-.2, .6, dot(n, M)) * .7;
  col += mix(vec3(.024,.067,.125), vec3(.016,.042,.058), night) * pow(edge, 3.0);
  if (W.w < 0.) col += vec3(1.,.205,.016)*max(0.,-k.w)*(.54+glow.x);
  // A glassy sheen, as on the chrome beside it.
  float gloss = max(dot(n, normalize(L + vec3(0.0, 0.0, 1.0))), 0.0);
  col += sun * vec3(1.0, .95, .86) * (pow(gloss, 90.0) * .75 + pow(gloss, 14.0) * .07) * smoothstep(0.0, .35, d);
  // Young, it glows through its clouds.
  // (Its crust closes over the melt from its bands outward, and the melt shows between.)
  float crust = W.w<0. ? .72-.58*smoothstep(.0,.79,-k.w) : smoothstep(.22,.8,k.w);
  float melt = clamp(1.26*heat - .95*crust, 0., 1.);
  vec3 ember = mix(vec3(.42, .045, .008), mix(vec3(.95, .27, .045), vec3(1.0, .74, .38), smoothstep(.45, 1.0, melt)), smoothstep(0.0, .5, melt));
  col = mix(col, ember * (.045 + .49*day) * (.31+.69*k.r), smoothstep(0.0, .35, melt));
  col += vec3(1.,.37,.072)*pow(edge,3.)*smoothstep(.15,.7,d)*heat;
  return col;
}
// Its brightest light held within what the screen can show.
vec3 worldEven(vec3 c) {
  float m = max(c.r, max(c.g, c.b));
  return m > .7 ? c * (.7 + .3 * (1.0 - exp(-(m - .7) / .3))) / m : c;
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
flat out vec4 vS;      // radius (px), kind (0 planet, 1 chrome, 2 sun), heat, growth age or solar phase
flat out vec3 vL;      // the way to the sun
flat out vec3 vSun;    // the sun's light on it
flat out vec3 vM;      // the way to the second light, and its colour
flat out vec3 vGlow;
flat out vec4 vRing;   // ringed (1), its axis, how far it has turned, how settled (then, broken, 1 .. 2 as its ring goes)
flat out vec3 vAt;     // impact direction on a ring, companion's ring flag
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
  vAt = vec3(0.0);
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
  if ((!sun && P < t.x) || P >= t.w + (kind.z > .5 ? RING_GOES : 0.0) || r * toS.y < .4 || (sun && dying >= 1.0)) { gl_Position = GONE; return; }
  float age=planetAge(t.xy,P);
  float formed=smoothstep(.60,1.08,age);
  vec3 here = vec3(q, z[i]), star = vec3(worldAt(n - 1, min(P, ${f(WORLDS.dies[1])})), z[n - 1]);
  vL = normalize(star - here + 1e-3);
  vStar = vec4(star - here, worldRadius(n - 1, P) - acPupil(P) * acData(23).z) / r;
  vSun=solarLight(P)+vec3(.12,.195,.35)*smoothstep(.532,.548,P);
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
    vGlow = vec3(1.0, .51, .20) * .43 * smoothstep(.535, .562, P) / (1.0 + 5.0 * gap * gap) * exp(-max(P - t.w, 0.0) / .006);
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
    float age = P - tj.w;
    // One fast flash reflected in the neighbouring worlds, followed
    // by the glow of the mantle as the plates let go.
    float dt=P-tj.z;
    float on=1.42*smoothstep(0.,.0028,dt)*exp(-dt/.006)
            +.75*smoothstep(tj.z,tj.w,P)*exp(-max(age,0.)/.012);
    float then = min(P, tj.w);
    vec3 to = vec3(hit.xy + worldAt(j, then) - worldAt(j, tj.z), worldDepth(worldPlane(j, then), then)) - here;
    float far = length(to) / (hit.z * 5.0);
    vec3 g = vec3(1.0, .72, .42) * 1.5 * on / (1.0 + far * far);
    toward += normalize(to + 1e-3) * g.x * g.x;
    vGlow = sqrt(vGlow * vGlow + g * g);
    if (g.x > vFlash.w) vFlash = vec4(normalize(to + 1e-3), g.x);
  }
  if (dot(toward, toward) > 1e-12) vM = normalize(toward);
  float reach = sun ? 9.0 + 82.*smoothstep(.512,.528,P) / (r*toS.y) : kind.z > .5 ? 3.25 : chrome ? mix(1.42,1.03,smoothstep(.78,1.,age)) : 1.42;
  if(!sun && age<1.19) reach=max(reach,worldEnvelope(age)/max(.018,worldBuilt(age)));
  vD = k * (reach + 1.5 / (r * toS.y));
  vS = vec4(r*toS.y*gravityCamera(P).z,kind.x,sun ? dying : 1.-formed,sun ? acClocks(P).y : age);
  // Distant planets recede into the shadow. Keep their silhouettes
  // opaque so neither the background nor the belt shines through.
  if (!sun && t.z>.59) {
    float back=1.-.18*smoothstep(.519,.55,P)*(1.-smoothstep(.58,.607,P));
    vSun*=back;
    vGlow*=back;
  }
  vW = worldLook(i);
  vRing = vec4(kind.z, worldCell(i, 3).y, worldSpin(i, P), P < t.w ? formed : 1.0 + max((P - t.w) / RING_GOES, 1e-4));
  float blow = worldCell(i, 3).z;
  vAt.xy = vec2(cos(blow), sin(blow));
  gl_Position = raceProject(vec3((q + pressLimb(vD * r, i, P)) * toS, 0.0));
}`;
export const WORLD_OPTICS = /* glsl */ `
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

// A reflected ray starts on the chrome. Test the globe and the inclined
// sheet separately so the far side of the rings disappears behind it.
vec3 reflectedWorld(vec3 base, vec3 n, vec3 ray, float px,
                    vec4 peer, vec4 skinData, vec4 tide, float ringed,
                    vec3 lightDir, vec3 sun, vec3 glow) {
  if (peer.w < .001 || tide.w <= .001) return base;
  // At grazing angles the reflected limb curls around the direction
  // of travel. A finite eye distance keeps its image on the visible face.
  vec3 d = (peer.xyz - n*(1.-.48*ringed*tide.x)) / peer.w;
  d.z += ringed*(.95+tide.x*.91);
  float z = dot(d, ray);
  if (z <= -2.9) return base;
  float miss = length(ray*z - d);
  float cone = clamp(px * z * 1.65, .025, .6);
  float sphere = step(0., z) * (1. - smoothstep(1. - cone, 1. + cone, miss));
  float hit = z - sqrt(max(0., 1. - miss*miss));
  vec3 reflection = base;
  if (sphere > 0.) {
    vec3 face = normalize(ray * hit - d + 1e-5);
    vec3 skin = worldSkin(face, skinData, tide.z).rgb;
    float side = smoothstep(-.28, .87, dot(face,lightDir));
    vec3 lit = skin * (.038 + side * (.22+sun) + .19*glow);
    lit += vec3(1., .71, .33) * ridge(miss - .95, .083 + .19 * cone) * (.12 + .53*side);
    reflection = mix(base, lit, sphere);
  }
  if (ringed > .5 && miss < 2.9) {
    vec3 normal = normalize(ringNormal(skinData.z)+vec3(0.,0.,.29*tide.x));
    float w = dot(ray, normal);
    float t = dot(d, normal) * sign(w) / max(.001, abs(w));
    float r = length(ray*t - d);
    // The near lip can pass through the mirror before the planet reaches
    // it. Roll the reflected light off as that strip goes grazing.
    float mass = ringMass(r, min(cone, .25)) * smoothstep(.0, .54, t) * smoothstep(.015, .13, abs(w));
    mass *= 1. - sphere * smoothstep(hit - .14, hit + .14, t);
    vec3 amber = mix(vec3(.95,.38,.064), vec3(1.,.84,.46), ridge(r - 1.79, .12 + cone));
    float streaks=.48+.51*wN(vec3(r*67.,3.,5.))+.23*ridge(r-2.18,.063);
    vec3 ice=mix(amber,vec3(.75,.87,1.),.24+.51*wN(vec3(76.*(ray*t-d))));
    reflection = mix(reflection, ice * streaks * (.71 + .54 * glow.x), mass);
  }
  return mix(base, reflection, tide.w * (1. - .36*tide.y));
}
`;

export const WORLDS_FS = WORLD_SKIN + WORLD_OPTICS + LIGHT_OUT + SOLAR_FACE + PROTOPLANET + /* glsl */ `
uniform float uNight;
in vec2 vD;
flat in vec4 vW;
flat in vec4 vS;
flat in vec3 vL;
flat in vec3 vSun;
flat in vec3 vM;
flat in vec3 vGlow;
flat in vec4 vRing;
flat in vec3 vAt;
flat in vec4 vStar, vOcc, vPeer, vSkin, vTide, vFlash;

// Finite angular size of the sun softens each transit at the limb.
float shadowAt(vec3 n) {
  if (vOcc.w <= 0.) return 1.;
  vec3 ray = vStar.xyz - n, block = vOcc.xyz - n;
  float f = clamp(dot(block, ray) / max(dot(ray,ray), .01), 0., 1.);
  float penumbra = max(.024, vStar.w * f);
  float dark = 1. - smoothstep(-penumbra, penumbra, length(block - ray*f) - vOcc.w);
  return 1. - .91 * dark * min(1., vOcc.w / penumbra) * smoothstep(0., .07, vStar.w);
}

// Bound material starts in the plane of the parent cloud. Its outer
// envelope shrinks as the solid surface grows. The near stream crosses
// the face of the embryo while the other disappears behind the limb.
vec4 accreteWorld(vec2 p,float age,float disc,float px) {
  float seed=fract(vW.x);
  float settled=smoothstep(.18,1.12,age);
  float fire=smoothstep(.124,.32,age)*(1.-smoothstep(.74,1.19,age));
  vec2 lane=snOrbit(p,-SN_TILT+.36*(seed-.5));
  vec2 u=lane/vec2(1.,.48+.23*seed+.16*(1.-settled));
  float r=length(u);
  float span=worldEnvelope(age);
  if(fire<=0. || r>span) return vec4(0.);
  // The colours in the core separate along the torn inner edge
  // of a fold. Stretch a section of the parent's dust into a wake.
  float height=lane.y;
  float spin=(.61+2.93*settled)/(.51+r);
  vec2 g=snOrbit(u,spin+seed*5.3);
  vec3 x=vec3(g,9.4*seed);
  float eddy=wF(x*1.87)-.49;
  float fold=wF(5.3*x+1.81*eddy)-.5;
  float grit=wN(14.7*x+2.38*fold)-.5;
  float frost=wN(33.*x+3.6*grit);
  float sweep=g.y+.19*g.x-.23*seed+eddy*.77+fold*.35+grit*.13;
  float rope=ridge(sweep,.18+.26*r)*(.6+fold+eddy);
  float vein=ridge(sweep+.19*eddy,.043+px)+.52*ridge(sweep-.17-.26*grit,.018+px);
  float lip=r-1.21+.37*eddy+.21*fold+.062*grit;
  float catchLight=ridge(lip,.16)*smoothstep(-.32,.41,eddy+.62*fold);
  float molten=smoothstep(-.14,.41,eddy+fold+.35*grit);
  float thicket=.63*rope+.37*vein+.43*catchLight;
  float alpha=clamp(thicket+.29*molten,0.,.86);
  float side=smoothstep(-.16,.42,height);
  float cover=1.-disc*(1.-.72*side);
  float edge=1.-smoothstep(.54*span,span,r);
  float mass=fire*cover*edge*(.41+.44*molten);
  vec3 ash=mix(vec3(.079,.156,.234),vec3(.89,.47,.16),molten);
  vec3 hot=vec3(1.,.81,.48);
  vec3 color=ash*(.67*thicket+.078*molten)*(1.+.63*grit);
  color+=hot*(.63*catchLight+.79*vein+.16*rope)*(.08+1.46*frost*frost)*molten;
  return vec4(color*mass,clamp(alpha*mass,0.,1.));
}

void main() {
  float gathering=1.-smoothstep(.68,1.19,vS.w);
  float vCrush = vTide.y;
  float q = length(vD), px = 1.0 / vS.x, aa = .75 * px;
  float disc = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, q);
  vec3 n = vec3(vD, sqrt(max(1.0 - q * q, 0.0)));
  if (vS.y > 1.5) {
    o = solarFace(vD, px, -.2 + 1.4*uH, vS.w);
    return;
  }
  // The grains arrive on a hot porous crust. Close the gaps outwards
  // from the centre of mass. A cooling wave moves over the rotating
  // surface, leaving a few incandescent seams on the night side.
  vec3 embryo=vec3(0.);
  float crust=0.;
  if (gathering>0. && q<1.38) {
    float angle=2.3*vS.w+vW.x*8.;
    vec3 face=vec3(n.x*cos(angle)-n.z*sin(angle),n.y,n.z*cos(angle)+n.x*sin(angle));
    vec3 x=2.36*face+vec3(0.,3.2*vW.x,.18*vS.w);
    float rock=wF(x)-.5;
    float grit=wF(2.81*x+1.45*rock)-.5;
    float pits=wN(7.4*x+grit*1.46)-.5;
    float seam=rock+.47*grit+.14*pits;
    float fractured=gathering*(1.-smoothstep(.27,.87,vS.w));
    float radius=q+(.76*seam+.072*pits)*fractured;
    disc=1.-smoothstep(1.-aa,1.+aa,radius);
    // The hot side faces the brightest point in the nebula. Lava
    // hardens into cooled shelves separated by incandescent cracks.
    float heat=1.-smoothstep(.44,1.09,vS.w-.91*seam-.12*q);
    float fold=seam+.065*grit;
    float vein=ridge(fold-.068,.041+aa*.18)+.37*ridge(fold+.116,.024+aa*.23);
    float light=smoothstep(-.32,.98,dot(n,vL));
    float edge=pow(max(0.,1.-n.z),2.6);
    float melt=heat*(.24+1.44*max(seam,0.)+.55*vein);
    vec3 lava=mix(vec3(.52,.036,.006),vec3(1.,.48,.138),smoothstep(.07,1.1,melt));
    float day=.017+.85*light;
    embryo=lava*(.018+.96*melt*melt)*(.24+.89*day);
    embryo+=vec3(1.,.38,.08)*(.12+.83*light)*edge*(.3+.7*heat);
    embryo+=vSun*.10*light*(.63+grit);
    // Incoming dust is still luminous where it hits the surface.
    float stream=smoothstep(.19,.53,vS.w)*(1.-smoothstep(.55,.96,vS.w));
    float shore=smoothstep(.41,1.,q)*smoothstep(.04,.34,seam+.24*light);
    embryo+=vec3(1.,.54,.16)*shore*stream*(.25+1.24*vein+.47*grit);
    crust=gathering*smoothstep(-.12,.21,heat+.68*seam);
  }
  float built=worldBuilt(vS.w);
  vec4 veil=gathering>0. ? accreteWorld(vD*built,vS.w,disc,px*built) : vec4(0.);
  if(disc<=0. && q>1.42 && vRing.x<=.5) {o=veil;return;}
  // The rising tide pulls high cloud and bends the mirror before the
  // real fractures take over. Keep its limb locked to the baked facets.
  vec3 pull = normalize(vPeer.xyz + 1e-4);
  float facing = dot(n, pull);
  float tide = vTide.x * (1. - vCrush)*smoothstep(.533,.556,-.2+1.4*uH);
  n = normalize(n + tide * .23 * facing * n.z * (pull - facing*n));
  vec3 hotRim = vec3(1., .47, .115) * tide * smoothstep(.41, .98, facing) * (.12 + .44 * (1. - n.z));
  if (vS.y > .5) {
    float hot = vS.z;
    if (disc<=0.) {o=veil;return;}
    // In the last instants of compression the face dimples around the
    // blow. Bend the reflected ray while keeping the fracture mesh fixed.
    float crush=smoothstep(.559,.582,-.2+1.4*uH)*vAt.z;
    float stress=exp(-3.6*max(0.,1.-facing))*crush;
    vec3 bend = vec3(wF(n*4.+vW.x),wF(n*3.5+3.25),wF(n*4.4+8.1))-.5;
    vec3 ns=normalize(n+(.055+.79*stress)*bend+vec3(0.,0.,.022));
    vec3 r=reflect(vec3(0.,0.,-1.),ns);
    float mirror=1.-hot;
    float clear=shadowAt(n);
    float P=-.2+1.4*uH;
    float shadow=smoothstep(.506,.53,P)*(1.-smoothstep(.533,.551,P));
    vec3 col=platinum(r,vW.x,vRing.z)*(.75+.32*abs(r.x));
    col+=vec3(.38,.62,.72)*pow(1.-n.z,6.);
    col*=mix(vec3(.35,.5,.75),vec3(1.),clear);
    // Finite solar disc and a narrow bloom around its vanishing image.
    // Centre the final unresolved glint on the same reflected ray.
    vec3 d=vStar.xyz-ns;
    // Lift the reflected view above the limb to keep the last point
    // on the face of the mirror until the star goes dark.
    float eye=smoothstep(.42,.502,P)*(1.-smoothstep(.53,.541,P));
    d.z=mix(d.z,max(d.z,.14*length(vStar.xy)),.93*eye);
    float t=dot(d,r), w=max(.012,t*px*1.85);
    float rayDist=length(t*r-d);
    float s=max(dot(r,vL),0.), m=max(dot(r,vM),0.);
    vec3 solarImage=vec3(0.);
    if(vStar.w>0. && t>0.) {
      float a=max(4.1*w,vStar.w);
      float rim=rayDist-a;
      float hotCore=1.-smoothstep(-w,w,rim);
      float halo=exp(-max(rim,0.)/(a*.49+.031));
      float point=1.-smoothstep(.03,.28,vStar.w);
      vec3 normal=normalize(cross(d,vec3(1.,.08,.74)));
      float spike=exp(-abs(dot(t*r-d,normal))/(1.55*w)-rayDist/(w*16.));
      vec3 sun=mix(vec3(1.,.45,.08),vec3(1.,.96,.85),hotCore);
      solarImage=(.74+.26*clear)*(sun*(3.7*hotCore+1.14*halo+2.1*point*spike)+vSun*(.14*pow(s,7.)+.13*pow(1.-n.z,3.)))
          * (1.-smoothstep(.528,.53,P));
    }
    if (vStar.w < 0. && t > 0.) {
      // Stress spreads and then erases the reflected rim before
      // this patch of the mirror becomes a collection of facets.
      float rim=rayDist+vStar.w;
      float eclipse=mirror*smoothstep(.0,.19,-vStar.w)*(1.-smoothstep(.552,.582,P));
      float blur=1.6*w+.038+.22*crush;
      col*=1.-eclipse*.88*(1.-smoothstep(-blur,blur,rim));
      col+=eclipse*vec3(.16,.39,.63)*ridge(rim,blur);
    }
    col+=vGlow*(pow(m,28.)*.43+pow(m,4.)*.065);
    col=reflectedWorld(col,ns,r,px,vPeer,vSkin,vTide,vAt.z,
                       normalize(vStar.xyz-vPeer.xyz+1e-4),vSun,vGlow);
    col=col*(1.-.68*shadow)+solarImage;
    col*=1.-.53*tide*(1.-smoothstep(-.56,.55,facing));
    col += vec3(1.,.61,.25) * vFlash.w * (1. - vCrush) * 4.5 * pow(max(dot(r, vFlash.xyz), 0.), 55.);
    col=mix(col+hotRim,embryo,crust);
    o=veil+vec4(worldShow(col)*disc,disc)*(1.-veil.a);
    return;
  }
  vec3 col = vec3(0.0);
  // (Broken, only its ring is left, for a moment: the pieces are units.js's.)
  float alpha = 0.0, broke = max(vRing.w - 1.0, 0.0), here = broke > 0.0 ? 0.0 : 1.0;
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
    col=mix(col,embryo*disc,crust);
    alpha = disc;
  }
  // The air beyond its limb, on the sunlit side.
  vec3 air = mix(mix(W_GOLD, W_WHITE, .3), mix(W_O3, W_BLUE, .4), vW.y);
  float side = smoothstep(-.45, .75, dot(vD / max(q, 1e-3), normalize(vL.xy + 1e-4)) * length(vL.xy) + .35 * vL.z);
  col += air * vSun * exp(-(q - 1.0) * 13.0) * (1.0 - disc) * side * .34 * here * (1.0 - vCrush) * (1.0 - smoothstep(1.2, 1.42, q));
  col += mix(vec3(1.0, .5, .2), W_WHITE, .3) * exp(-max(q - .8, 0.0) * 3.6) * vS.z * vS.z * .061 * here * (1.0 - smoothstep(1.0, 1.42, q));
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
    float ripple=.026*tide*sin(15.*wake+vRing.z+6.*vTide.x)*(.21+crest);
    float engage=1.-min(vRing.w,1.);
    float arc=atan(radial.y,radial.x+.00001)+vS.w*5.7;
    float infall=engage*(.27*sin(arc)+.13*cos(2.*arc+.73));
    float rr = length(orbit) / (1.0 + infall + ripple + .069 * crest * tide + .22 * broke);
    if (rr > 1.20 && rr < 2.72) {
      float seed = fract(vW.x);
      float band = wN(vec3(rr * 11.0, seed * 31.0, 1.0)) * .6 + wN(vec3(rr * 31.0, seed * 17.0, 5.0)) * .4;
      float footprint = min(.105, px * (1.0 + 1.9 * abs(radial.y)));
      float dens = ringMass(rr, footprint) * (.40 + .6 * smoothstep(.17, .66, band));
      // Narrow gaps and individually orbiting grains resolve as we
      // approach. Filter these separately from the main ridges.
      float fine = 1.-smoothstep(.008,.034,footprint);
      float narrow = .44*ridge(rr-1.641,.018)+.66*ridge(rr-2.046,.022)+.65*ridge(rr-2.289,.016);
      float flow = mod(vRing.z,6.2831853)+.17/pow(rr,1.5)+.73*broke;
      vec2 ice = mat2(cos(flow),sin(flow),-sin(flow),cos(flow))*orbit;
      float fleck = wN(vec3(ice*72.,2.));
      float track = wN(vec3(rr*121.,7.,11.));
      dens *= 1.-fine*(narrow + .29*(1.-track));
      vec3 at = vec3(vD, e.y * SI / CI);
      float along = dot(at, vL), dark = smoothstep(.92, 1.06, length(at - vL * along) + step(0.0, along) * 9.0);
      float cover = dens * (e.y > 0.0 ? 1.0 - disc * vCrush : 1.0 - disc);
      // The early inclined streams spread along the ring at different
      // rates, filling the final two gaps from opposite sides.
      float sweep=.48+.29*sin(arc+1.63*rr)+.18*cos(2.*arc+rr)+.12*(band-.5);
      float arrival=1.37*(1.-engage)-.18-sweep;
      cover*=smoothstep(-.17,.17,arrival);
      float shock=0.;
      if (broke > 0.0) {
        // Torn away from the blow outward, grain by grain.
        float grit = wN(vec3(vD * 13.0, 3.0)) * .6 + wN(vec3(vD * 31.0, 9.0)) * .4;
        float front=2.9*broke-1.1*(1.-dot(vD/max(q,1e-3),vAt.xy))-.7*grit;
        cover *= 1.-smoothstep(-.12,.12,front);
        shock=.67*ridge(front+.13,.21)+.56*ridge(front+.065,.067+footprint);
      }
      vec3 light = vSun * dark + vGlow * .8 + .14;
      vec3 amber = mix(vec3(.94,.355,.068), vec3(1.,.83,.52), smoothstep(.32,.76,band));
      vec3 dust = amber * (.58 + .91 * band) * light;
      float braid = ridge(rr - 1.79, .045 + footprint) + .62 * ridge(rr - 2.18, .022 + footprint);
      dust += vec3(1.,.64,.22) * (.16 + .58*braid) * (.31 + dark);
      // Sunlight on the newly exposed ice traces the two closing gaps.
      float glint=ridge(arrival-.066,.082+footprint)*smoothstep(.0,.15,engage);
      dust+=vec3(1.,.83,.56)*glint*dark*(.29+.71*braid);
      dust += vec3(1.,.71,.34) * crest * (1.25 + 2.8 * braid);
      dust=mix(dust,vec3(.67,.83,1.)*(.09+dark*.42+vGlow*.58),fine*(.19+.61*track));
      dust*=.20+smoothstep(.0,.24,vSun.x+.32*vGlow.x)*.80;
      dust*=1.+fine*(1.7*(fleck-.54)+4.*smoothstep(.75,.98,fleck));
      dust+=vec3(2.1,.81,.24)*shock*(.3+1.3*braid)*(.17+fleck);
      col=mix(col,max(dust,0.),cover);
      alpha = max(alpha, cover * .89);
    }
  }
  float eclipse = smoothstep(.509,.529,-.2+1.4*uH)*(1.-smoothstep(.533,.547,-.2+1.4*uH));
  o=veil+vec4(worldShow(col*(1.-.57*eclipse)),alpha)*(1.-veil.a);
}`;

// The light where two worlds meet, one instance each. Over the worlds and over the pieces they become, so it is
// the same light before the break and after.
export const MEETS_VS = /* glsl */ `
out vec2 vD;
flat out vec3 vHit;    // how far they have crushed (0 .. 1), how long since they broke, the way between them
flat out int vImpact;
flat out vec4 vHole;   // the hole's middle and radius (from here, as vD), and whether this is behind it
// Transient grains and hot spalls leave the moving contact patch.
// Ejecta expand across the contact normal, then fall back onto the
// guiding orbit shared by the mirror and the companion's icy ring.
flat out vec4 vRock;
void splash(int k,float P) {
  int i=int(dd(10).z), mate=int(worldCell(i,3).w);
  vec4 t=worldCell(i,1);
  float f=float(k);
  vec2 h=hash2(vec2(f,8.2)), a=hash2(vec2(f,28.)), b=hash2(vec2(f,35.));
  // One early jet and a second, broader spray from the failing crust.
  bool split=h.x>.66;
  float birth=mix(t.z,t.w,split ? .68+.47*h.y : .029+.78*h.y*h.y);
  float flight=(.009+.018*a.x)*(split ? 1.12 : 1.);
  float dt=P-birth, u=dt/flight;
  float fall=smoothstep(.0,.028+.014*b.x,dt-.26*flight);
  float joined=smoothstep(.667+.036*a.x,.746,P);
  if (u<=0. || joined>=1. || dd(10).w<1.) {gl_Position=GONE;return;}
  vec2 wh=dd(0).xy;
  vec4 cam=gravityCamera(P);
  vec2 x=worldAt(i,birth), y=worldAt(mate,birth);
  vec2 normal=normalize(y-x), across=vec2(-normal.y,normal.x);
  float R=worldRadius(mate,birth);
  vec2 origin=x+pressLimb(normal*worldRadius(i,birth),i,birth);
  vec2 center=dd(24).xy;
  float side=h.x<.33 || h.x>.83 ? -1. : 1.;
  float heavy=pow(b.y,48.);
  float jet=sin(37.*h.y+side*4.)*.12+.13*sin(10.*h.y+side*2.);
  float spread=(a.y-.5)*(split ? 2.58 : 1.14)+jet;
  float speed=(1.02+1.76*b.x)*(1.-.49*heavy);
  // Exhaust the initial impulse smoothly. The return stretches
  // the jet in longitude as it wraps around the back of the disc.
  float travel=flight*(1.-exp(-u))*(split ? 69. : 108.)*speed;
  float flank=travel*spread-.094*travel*travel;
  float z=(hash2(vec2(f,12.)).y-.33)*travel*.185;
  vec2 drift=origin-center;
  vec2 plane=vec2(dot(drift,trRotate(vec2(1,0))),dot(drift,trRotate(vec2(0,1))));
  vec2 orbit=trRotate((rot(-dt*12.8)*(plane/vec2(1.,.342)))*vec2(1.,.342));
  vec2 pos=center+orbit+(normal*flank+across*side*travel)*R;
  vec2 toS=uRegion.zw/wh;
  float scale=1./max(1.-z,.42);
  pos+=.29*(pos-origin)*(scale-1.);
  vec2 dir=normalize(normal*(spread-.188*travel)+across*side);
  if(fall>0.) {
    vec4 meta=dd(23);
    int ref=int(meta.x)+(int(dd(10).w)-1)*2;
    vec2 guide=acOrbit(dd(ref),dd(ref+1),meta.y,P);
    float phase=guide.y-uOrbitPhase+.21*side*speed+.27*spread;
    float r=max(2.8,guide.x+.56*spread+.72*(a.x-.5));
    vec2 circ=vec2(cos(phase),sin(phase));
    vec2 target=trRotate(acLens(circ*r,acLensStrength(P),false))*meta.z;
    pos=mix(pos,center+target,fall);
    vec2 tangent=trRotate(vec2(circ.y,-circ.x*.34202014));
    dir=normalize(mix(dir,tangent,fall)+1e-5);
  }
  float ember=1.-smoothstep(.0,.33,heavy);
  // A short exposure along the velocity vector of a fast grain.
  float size=max(.67/cam.z,R*(.0025+.037*heavy)*mix(scale,1.,fall));
  float stretch=1.+ember*speed*(.26+2.25*a.x)*mix(1.,.37,fall);
  vec2 corner=QUAD[gl_VertexID]*2.-1.;
  vec2 px=vec2(corner.x*stretch,corner.y);
  pos+=size*(px.x*dir+px.y*vec2(-dir.y,dir.x));
  vD=corner;
  vHit=vec3(heavy,6.28*b.x+u*(b.x-.5)*9.,u);
  float visible=smoothstep(0.,.074,u)*(1.-joined);
  visible*=smoothstep(.965,1.,length(pos-center)/(dd(23).z*acPupil(P)));
  vRock=vec4(visible,b.x,a.y,ember);
  vImpact=4;
  vHole=vec4(0.);
  gl_Position=raceProject(vec3(pos*toS,0.));
}
void main() {
  int i = gl_InstanceID;
  float P = transitP(uH);
  if (i >= worldCount()) { splash(i-worldCount(),P); return; }
  vRock=vec4(0.);
  vec4 t = worldCell(i, 1), hit = worldCell(i, 4);
  if (hit.z <= 0.0 || P < t.z - .006 || P > t.w + .05) { gl_Position = GONE; return; }
  // (The two go on round as they crush: so does the light between them.)
  float then = min(P, t.w);
  vec2 toS = uRegion.zw / dd(0).xy;
  int mate=int(worldCell(i,3).w);
  vec2 a=worldAt(i,then), b=worldAt(mate,then), axis=normalize(b-a);
  vec2 at=a+pressLimb(axis*worldRadius(i,then),i,then);
  // A hot seam shares the debris velocity for its few remaining frames.
  if(P>then) at+=(P-then)*(worldAt(i,then)-worldAt(i,then-.001))/.001;
  vD = (QUAD[gl_VertexID] * 2.0 - 1.0) * 7.0;
  vHit = vec3((P - t.z) / (t.w - t.z), P - t.w, atan(axis.y,axis.x));
  vImpact = i==int(dd(10).z) ? 1 : t.z<dd(10).x ? 0 : t.z>.615 ? 3 : 2;
  vHole = vec4((acData(24).xy - at) / hit.z, acPupil(P) * acData(23).z / hit.z, worldDepth(worldPlane(i, then), then) < 0.0 ? 1.0 : 0.0);
  gl_Position = raceProject(vec3((at + vD * hit.z) * toS, 0.0));
}`;
export const MEETS_FS = WORLD_SKIN + LIGHT_OUT + /* glsl */ `
uniform float uNight;
in vec2 vD;
flat in vec3 vHit;
flat in int vImpact;
flat in vec4 vHole;
flat in vec4 vRock;
vec4 cinder() {
  float u=vHit.z, size=vHit.x;
  float lum=(.56+.44*vRock.y)*(.875*exp(-2.25*u)+.125*exp(-.16*u));
  if(size<.07) {
    float glow=exp(-dot(vD*vec2(3.4,5.7),vD));
    vec3 fire=mix(vec3(1.,.22,.019),vec3(1.,.88,.58),lum*lum);
    return vec4(fire*glow*vRock.x*(.056+3.6*lum)*(.5+.92*vRock.z),0.);
  }
  vec2 d=mat2(cos(vHit.y),sin(vHit.y),-sin(vHit.y),cos(vHit.y))*vD;
  float r=max(max(abs(d.x*.91+.42*d.y),abs(d.y-.29*d.x)),
              max(abs(d.x-.49*d.y),abs(.44*d.x+d.y)));
  vec3 seed=vec3(d*(2.43+vRock.z),vRock.y*51.);
  float crag=wF(seed), dust=wN(seed*7.);
  float ragged=r+.36*(crag-.48)+.097*(dust-.5);
  float cover=1.-smoothstep(.675,.875,ragged);
  float front=clamp(.46-.66*vD.x+.21*vD.y+.73*(crag-.52),0.,1.);
  float rim=exp(-max(.0,.78-ragged)*7.)*front;
  vec3 rock=vec3(.018,.012,.009)+vec3(.32,.135,.051)*front*crag*dust;
  rock+=vec3(.95,.59,.33)*front*front*rim*(.26+.74*dust);
  vec3 hot=vec3(1.,.28,.035)*lum*(.25+2.7*rim+1.5*crag*crag);
  float opacity=vRock.x*cover;
  return vec4((rock+hot*(.72+vRock.w))*opacity,opacity*(1.-.65*vRock.w)*(.23+.77*smoothstep(.01,.39,u)));
}
// A thin layer of vapor between the two limbs expands into a ragged
// sheet. Sample it in the flow of the jet, with successively finer
// eddies bending the same material and dark dust crossing in front.
vec4 moltenBlade(vec2 l,float age,float after) {
  float t=clamp(age,0.,1.), r=length(l);
  float flash=exp(-abs(t-.112)*29.);
  float second=exp(-abs(t-.94)*10.);
  float y=abs(l.y), s=sign(l.y);
  float travel=y-age*2.68;
  float roll=smoothstep(.0,.30,t);
  float front=.014+min(1.66,age*4.7)+min(1.72,age*2.9);
  float extent=1.-smoothstep(.26*front,front,y);
  float spread=.014+(.064+.27*roll)*y+.13*roll;
  // The arc follows the receding limb, then curls in free flight.
  float center=l.x+(.30-.21*roll)*y*y-.031*l.y;
  float fan=center/(.41+.39*y);
  vec3 q=vec3(fan*2.5,travel*2.,s*7.*smoothstep(.0,.17,y)+age*.65);
  float wave=wF(q);
  float body=wF(q*2.71+4.6*wave);
  float torn=wF(q*6.73+5.6*body+1.95*wave);
  float ash=wN(q*37.+5.7*torn);
  float curl=wave-.53+.38*(body-.47)+.15*(torn-.53)+.059*(ash-.5);
  float vein=abs(body+.36*(torn-.5)+.115*(ash-.45)-.49);
  float x=center+spread*curl*.85;
  float strip=abs(x)/spread;
  float fire=smoothstep(.31,.78,body+.53*(torn-.48)+.35*(ash-.45));
  float lane=exp(-strip*1.85);
  float veinX=center+curl*min(.26,y*.21);
  float core=exp(-abs(veinX)/(.005+.024*roll+.022*y));
  float spine=exp(-abs(veinX+.008*curl)/(.006+.009*y));
  float brim=exp(-abs(veinX+(.014+.092*y)*(.57+curl))/(.004+.017*y));
  float lace=exp(-vein*44.)*smoothstep(.34,.78,wave);
  float edge=exp(-abs(strip-.73-.79*curl)*11.);
  float billow=exp(-strip*strip*.71)*smoothstep(.37,.74,.64*body+.5*torn+.18*ash);
  float lift=extent*exp(-.91*y);
  // White at the compressed core, then thin threads of copper around
  // carbon-rich condensations. Retain shadows inside the bright plume.
  float jets=lift*(core*(.12+2.64*fire*fire)+(1.93*lane+.98*edge)*fire*fire+lace*(.35*exp(-strip*.64)+1.64*lane));
  float dust=lift*billow*roll;
  float slag=exp(-3.6*r)*roll*smoothstep(.15,.48,age);
  vec3 heat=vec3(1.,.115,.009)*(jets+.78*dust);
  heat+=vec3(1.,.95,.7)*lift*(core*(.024+1.18*fire)*exp(-1.38*y)
        +spine*(.62+2.46*ash)*exp(-2.33*y)+brim*fire*2.4*lace);
  heat+=vec3(1.,.32,.048)*lift*(.85*brim+.49*spine)*(.12+2.6*fire)*exp(-.66*y);
  heat+=vec3(1.,.61,.23)*exp(-r*9.)*(2.+.74*fire);
  heat+=vec3(1.,.32,.056)*(fire*fire*.72+lace*1.7)*slag;
  // A travelling pressure ridge precedes the ejecta.
  float shock=abs(r-.026-2.58*age-.147*curl);
  heat+=vec3(1.,.54,.23)*exp(-shock*39.-age*3.7)*(.28+1.54*fire);
  heat+=vec3(1.,.36,.075)*(flash*.65+.33*second)*exp(-r*5.);
  float light=smoothstep(.0,.034,t)*exp(-after/.0058);
  float soot=roll*extent*exp(-.97*strip)*(.24+.9*billow);
  float block=clamp((1.55*soot+1.07*slag)*light,0.,.86);
  return vec4(heat*light*(.76+.73*flash+.65*second),block);
}
void main() {
  if (vImpact==4) {o=cinder();return;}
  float cover=0.;
  float q=length(vD), crush=clamp(vHit.x,0.,1.), after=max(vHit.y,0.);
  vec2 e=vec2(cos(vHit.z),sin(vHit.z)), l=vec2(dot(vD,e),dot(vD,vec2(-e.y,e.x)));
  vec3 col=vec3(0.);
  float flash=smoothstep(-.04,.23,vHit.x)*exp(-after/.009);
  vec3 cream=vec3(1.,.77,.41), amber=vec3(1.,.23,.025);
  if(vImpact==1) {
    if (vHit.x<=0. || abs(l.x)>4. || abs(l.y)>3.52) discard;
    vec4 jet=moltenBlade(l,vHit.x,after);
    col=jet.rgb;
    cover=jet.a;
    col+=amber*exp(-q*q/(.24+240.*after))*.042*exp(-after/.013)*smoothstep(0.,.004,after);
  } else if (vImpact==0) {
    // A grazing impact shears a fan of exposed mantle tangentially.
    float y=l.y+vHit.x*.88;
    float grit=wF(vec3(l.x*13.,y*8.,5.));
    float x=abs(l.x+.32*l.y+.15*l.y*l.y+.18*(grit-.51));
    float rake=exp(-4.*x/(.19+.65*crush)-abs(l.y+.4)*.92);
    // Narrow incandescent streamers over a rolling basalt spray.
    float a=l.x/(.32+abs(l.y))+.31+.12*l.y;
    float f=wF(vec3(a*7.,y*3.,grit*2.));
    float rip=wN(vec3(a*54.,y*11.,2.5*f));
    float surge=exp(-2.7*abs(a+.7*(f-.48))-.95*q)*smoothstep(.0,.4,crush);
    float dust=surge*smoothstep(.15,.82,.52*f+.55*rip);
    float lip=exp(-21.*abs(x-(.11+.36*crush)*(.5+grit))-.81*q);
    col=(cream*(2.1*exp(-q*3.4)+1.24*dust+1.76*lip*f)+amber*rake*(.44+4.6*grit*grit)+
         vec3(1.,.16,.012)*surge*(1.78*f*f+1.4*rip*rip))*flash;
  } else if(vImpact==2) {
    // The intruder's luminous wake curls into a rolling bow of cloud.
    vec2 uv=vec2(l.x-.86*crush,l.y+.24*sin(l.x*3.-vHit.x));
    float wave=wF(vec3(uv*3.,vHit.x)+wF(vec3(uv*5.,2.))*2.);
    float wake=abs(uv.y)-.35+.47*wave;
    float trail=exp(-3.*wake*wake-.76*abs(uv.x))*smoothstep(-.2,1.5,1.-uv.x);
    float arc=length(uv*vec2(1.,.69))-.78*crush-.39*(wave-.4);
    float whorl=wF(vec3(uv*vec2(7.,19.)+wave*4.,vHit.x*2.));
    float fringe=exp(-abs(arc+.19*(whorl-.5))*24.);
    col=(vec3(.39,.72,1.)*(trail*wave*wave*(.28+2.3*whorl*whorl)+.44*fringe)+
         cream*exp(-arc*arc*69.)*.42+amber*exp(-q*2.))*flash;
  } else {
    // Just the flash between the two limbs. The shower itself travels
    // with the fragments in ring-debris.js, even after this seam closes.
    col=vec3(.52,.76,1.)*(1.7*exp(-q*3.)+
         .46*exp(-28.*abs(l.y+.49*l.x)-q*.83))*flash;
  }
  // The hole gives none of it back: nothing where it is behind, and hardly any glow where it is before.
  float hole = 1.0 - smoothstep(vHole.z * .97, vHole.z * 1.01 + 1e-4, length(vD - vHole.xy));
  col *= 1.0 - .95 * hole * smoothstep(0.0, .004, after);
  col = col * (1.0 - hole * vHole.w) * (1.0 - smoothstep(.025, .05, after));
  col *= (1.0 - smoothstep(5.0, 7.0, q)) * mix(vec3(1.0, .86, .72), vec3(1.0), uNight);
  o = vec4(worldShow(col), cover);
}`;

// Follow dust in each world's moving, tilted plane. The same map
// carries free grains inward and traces the visible gas back out.
// Rotation accelerates at small radii. Neither direction has a seam.
const VORTICITY = /* glsl */ `
float dustTurn(float r, float phase, float seed) {
  float turn=(.99+.56*seed)*phase+(1.19+.91*seed)*log(1.23/(r+.23));
  return turn+(.82+.39*sin(29.*seed))*(1.-r);
}
float flightAge(float age, float r) {
  return age-${f(STARDUST.flight)}*(1.-r);
}
`;

const DELIVERY = VORTICITY + /* glsl */ `
struct Flow {
  vec2 body;
  vec2 extent;
  float tilt;
  float seed;
  float age;
  float phase;
};
Flow capture(int id, float P) {
  vec4 rock=worldCell(id,0);
  float seed=rock.w;
  vec2 plane=worldPlane(id,P);
  float age=planetAge(worldCell(id,1).xy,P);
  float moon=worldCell(id,4).w;
  float scale=acData(23).z*acNear(plane,P);
  // Nearby material shares the orbital plane, with a small spread
  // in inclinations. Satellite clouds fit inside the parent's wake.
  float width=(4.03+2.47*rock.x+.6*seed)*scale*mix(1.,.27,moon);
  float tilt=SN_TILT+.56*(seed-.5);
  // Rotation stays on the common elapsed clock even as neighbouring
  // clouds begin and finish collecting their material at different times.
  float phase=.138*acClocks(P).y+4.96;
  return Flow(worldScreen(plane,P),width*vec2(1.,.52+.29*seed),tilt,seed,age,phase);
}
vec2 dustPlane(Flow f, vec2 local) {
  return f.body+snOrbit(local*f.extent,f.tilt);
}
`;

// Draw the whole local cloud. Density travels through this patch
// from all azimuths. Only turbulent folds light up against the sky.
export const STREAM_VS = STELLAR_FLOW + DELIVERY + /* glsl */ `
out vec2 vLocal;
flat out vec4 vCloud;
void main() {
  int i=gl_InstanceID;
  float P=transitP(uH);
  if(i>=worldCount()-1) {gl_Position=GONE;return;}
  Flow flow=capture(i,P);
  if(flow.age<=${f(STARDUST.front)} || flow.age>=${f(STARDUST.tail+STARDUST.flight)}) {gl_Position=GONE;return;}
  vLocal=vec2(gl_VertexID%2,gl_VertexID/2)*2.-1.;
  vec2 pos=dustPlane(flow,vLocal);
  float weight=worldCell(i,4).w>.5 ? .33 : mix(.74,1.11,smoothstep(.39,1.15,worldCell(i,0).x));
  vCloud=vec4(flow.seed,flow.age,weight,flow.phase);
  gl_Position=raceProject(vec3(pos*uRegion.zw/dd(0).xy,0.));
}`;
export const STREAM_FS = STELLAR_FLOW + VORTICITY + /* glsl */ `
in vec2 vLocal;
flat in vec4 vCloud;
float dustRidge(float x,float w){float d=x/w;return exp(-d*d);}
void main() {
  float seed=vCloud.x,age=vCloud.y;
  float r=length(vLocal);
  if(r>=1.) discard;
  float packet=flightAge(age,r);
  float wake=smoothstep(${f(STARDUST.front)},-.13,packet)*(1.-smoothstep(.26,${f(STARDUST.tail)},packet));
  if(wake<.001) discard;
  // Undo the angular travel and label material by its arrival time.
  // An irregular mixture of cool gas and knots crosses each shell.
  vec2 dir=snOrbit(vLocal,dustTurn(r,vCloud.w,seed))/max(.064,r);
  vec2 field=dir*(1.66-1.92*packet)+vec2(17.31,38.1)*seed;
  field+=vec2(sin(5.6*packet+27.*seed),cos(6.2*packet+9.*seed))*.36;
  vec2 drift=vec2(fbm3(field),fbm3(field+2.63))-.43;
  vec2 q=field*2.68+drift*1.89;
  float bank=fbm3(q)-.43;
  float fold=fbm3(2.85*q+vec2(bank,-bank)*2.61)-.43;
  float lace=fbm3(8.06*q+fold*2.53+bank)-.43;
  float grain=noise(32.*q+lace*2.31);
  float knot=smoothstep(-.15,.31,drift.x+.69*bank+.42*fold);
  float slope=drift.y+.61*bank+.39*fold+.13*lace+.052*(grain-.5);
  float ridge=dustRidge(slope-.061,.044)+.41*dustRidge(slope+.075+.13*lace,.025);
  float soot=smoothstep(.04,.37,fold-.81*bank+.51*lace);
  float fog=dustRidge(slope,.26)*(.16+.93*knot);
  float warmth=clamp(.91-.89*r+.85*bank+.44*fold,0.,1.);
  vec3 ash=mix(vec3(.106,.226,.31),vec3(.51,.23,.084),warmth);
  vec3 gold=mix(vec3(.46,.67,.92),vec3(1.,.75,.43),warmth);
  vec3 dust=ash*(.26+.59*grain)*fog+gold*ridge*(.053+.67*knot*knot)*(.38+grain*grain);
  dust+=vec3(1.,.89,.74)*knot*(.07+.56*ridge)*smoothstep(.66,.97,grain);
  // Taper irregularly across a wide margin; no hard circular boundary.
  vec2 air=snOrbit(vLocal,.7*vCloud.w)*5.82+vec2(17.,31.)*seed;
  float wind=fbm3(air)-.43;
  float smoke=fbm3(3.76*air+wind*2.7)-.43;
  float diffuse=smoothstep(-.11,.31,wind+.63*smoke-.12*bank);
  dust*=.63+.79*diffuse;
  dust+=mix(vec3(.055,.104,.19),vec3(.29,.18,.073),warmth)*diffuse*(.12+.65*fog+.47*grain*grain);
  float edge=1.-smoothstep(.25,1.,r*(1.+.64*drift.x+.46*fold-.38*wind));
  float mass=wake*vCloud.z*edge*(1.-smoothstep(.74,1.,r))*smoothstep(.0,.082,r);
  float alpha=clamp(.22*fog+.26*soot+.11*ridge,0.,.72);
  o=vec4(dust*(1.-.71*soot),alpha)*mass;
}`;

// Each grain can be traced from its shock to a moving embryo. The
// skin covers the grains when they hit. Reversing time returns each
// one to its original fold in the nebula.
export const MOTES_VS = STELLAR_FLOW + SN_GRAVITY + SN_FRONTS + ORBIT_DUST + DELIVERY + /* glsl */ `
out vec2 vL;
flat out vec4 vC;
// Project a loose grain and its trailing edge in the same plane as
// snCirrus. Only the finest grains lie exactly on the midplane.
vec2 grainImage(vec2 q,float height,vec4 sheet) {
  return trRotate(vec2(q.x,q.y*sheet.y+height))*(sheet.x/(1.-sheet.z*q.y));
}
void looseGrain(float id,float P) {
  vec2 h=hash2(vec2(.27*id,25.38));
  vec2 seed=hash2(vec2(.33*id,71.45));
  float r=3.1+13.4*h.x, angle=TAU*h.y;
  vec2 q=r*vec2(cos(angle),sin(angle));
  float bank=snBank(q).x;
  float clump=smoothstep(-.14,.23,bank);
  float phase=acClocks(P).y;
  vec4 sheet=snSheet(P,phase);
  float rate=snSweep(r);
  vec2 moving=snOrbit(q,-sheet.w*rate);
  float height=(seed.x-.5)*(.16+1.27*(1.-clump));
  vec2 point=grainImage(moving,height,sheet);
  vec3 ripple=snRipple(point,P,phase);
  float visible=mix(1.,smoothstep(2.62,3.7,length(point)),smoothstep(.522,.539,P));
  vec2 toS=uRegion.zw/dd(0).xy;
  vec2 trail=(point-grainImage(snOrbit(moving,.043*rate),height,sheet))*dd(23).z*toS;
  float speed=length(trail);
  vec2 axis=trail/max(.0001,speed);
  float coarse=seed.y*seed.y*seed.y;
  float size=(.46+.76*coarse)*clamp(dd(23).z*.026,.75,1.28);
  float len=min(8.,speed*(.5+.58*seed.x))/size;
  vec2 uv=QUAD[gl_VertexID]*2.-1.;
  vL=vec2(uv.x<0. ? -2.8-len : 2.8,uv.y*2.8);
  float glint=.71+.29*sin(4.2*moving.x+angle);
  float light=(.056+.59*coarse)*(.22+1.28*clump)*glint*visible;
  vC=vec4(snScattered(P,r,bank)*light*(1.+ripple.z),len);
  vec2 pos=(dd(24).xy+(point+ripple.xy)*dd(23).z)*toS;
  pos+=(axis*vL.x+vec2(-axis.y,axis.x)*vL.y)*size;
  gl_Position=raceProject(vec3(pos,0.));
}
vec2 carriedGrain(float P,int root,int n,vec3 event,vec2 plume,int host,
                  float bind,float land,float twist,vec2 scatter) {
  vec2 wh=acData(0).xy;
  vec3 star=snGravity(wh,P);
  vec2 motion=snMotion(P);
  float age=snAge(root,n,max(0.,P-event.z));
  vec3 front=snFront(wh,event.xy,root,age);
  vec2 birth=front.xy+front.z*snOrbit(plume,snPlume(root,age));
  vec2 swept=star.xy+star.z*snCarried((birth-star.xy)/star.z,motion);
  if(P<=bind) return swept;
  if(host!=worldCount()-1) {
    Flow flow=capture(host,P);
    vec2 window=planetWindow(worldCell(host,1).xy);
    float s=1.+(P-land)/(${f(STARDUST.flight)}*(window.y-window.x));
    // Adjacent packets start at different longitudes in the
    // surrounding gas. Let the outer folds detach from the star's
    // reservoir early, before it has compressed into the core.
    // Continue the radial velocity through the capture radius.
    float r=1.-s;
    if(s<0.) r=1.-s/(1.-3.2*s);
    float angle=twist-dustTurn(r,flow.phase,flow.seed);
    vec2 local=r*vec2(cos(angle),sin(angle));
    local+=r*.14*scatter;
    float lock=smoothstep(bind,bind+.071,P);
    return mix(swept,dustPlane(flow,local),lock);
  }
  vec2 body=star.xy;
  float t=clamp((P-bind)/(land-bind),0.,1.);
  // Tidal capture peels off one strand at a time. The near end
  // falls in first, winding the outer layers around the core.
  float f=t*t*(2.-t);
  vec2 offset=snOrbit(swept-body,-SN_TILT);
  float tilt=mix(1.,.56,smoothstep(.0,.78,t));
  offset.y/=tilt;
  float shear=twist*f*(.43+.57*f);
  vec2 curl=snOrbit(offset,-shear);
  curl.y*=tilt;
  curl+=star.z*.17*scatter*f;
  return body+snOrbit(curl*(1.-f),SN_TILT);
}
void main() {
  int id=gl_InstanceID-uFirst;
  float P=transitP(uH);
  if(id<0) {looseGrain(float(gl_InstanceID),P);return;}
  vec4 data=dd(25);
  int n=int(data.x), base=int(data.y), clouds=n+int(data.w);
  int cloud=id%clouds, row=id/clouds, at=base+5*cloud;
  vec4 record=dd(at+3);
  int parent=cloud<n ? cloud : int(dd(at+1).y);
  int host=int(record.z);
  // A different part of each shell feeds the primary at the centre.
  // Sample each stream continuously along its length, with a little
  // thickness perpendicular to it. Never reseed as the camera moves.
  int filament=row%${STARDUST.streams};
  bool sun=filament<${STARDUST.primary} || host==worldCount()-1;
  if(sun) host=worldCount()-1;
  vec2 stream=hash2(vec2(float(cloud)+.3,float(filament)+.7));
  vec2 h=hash2(vec2(float(row)+1.4,float(cloud)+.78));
  vec2 d=hash2(vec2(float(id)*.153,63.2))-.5;
  vec2 h2=hash2(vec2(float(id)*.341,7.65));
  float along=h.x;
  vec2 window=planetWindow(record.xy);
  float arrive=sun ? ${f(STARDUST.solar)}+${f(STARDUST.solarTrain)}*along+${f(STARDUST.solarScatter)}*stream.y
                   : mix(window.x,window.y,${f(STARDUST.first)}+${f(STARDUST.train)}*along+${f(STARDUST.scatter)}*stream.x);
  vec3 event=dd(base+5*parent).xyz;
  if(P<=max(event.z,${f(STARDUST.start)}) || P>=arrive){gl_Position=GONE;return;}
  float bind=sun ? .194+.044*stream.y : window.x-.097+.035*stream.y+.021*along;
  bind=max(event.z+.034,bind);
  float spread=filament%4==0 ? .62 : .148;
  vec2 scatter=spread*(d+h2-.5);
  float az=TAU*stream.x+1.62*(along-.5)+.13*sin(along*7.+stream.y*22.)+scatter.y;
  float rho=.37+.52*stream.y+.16*(along-.5)+.071*sin(az*3.)+scatter.x;
  vec2 plume=vec2(cos(az),sin(az))*rho;
  // Stratify the source angles, then break up the rays with shear
  // and a broad distribution of arrival directions at each longitude.
  float twist=sun ? 2.4+2.83*stream.y+.42*along
                  : 2.3999632*float(filament)+TAU*float(cloud)*.17+.81*(along-.5)
                   +1.16*(h2.x-.5)+.51*sin(9.*along+11.*stream.x)+.66*scatter.y;
  vec2 toS=uRegion.zw/dd(0).xy;
  vec2 pos=carriedGrain(P,parent,n,event,plume,host,bind,arrive,twist,scatter);
  vec2 was=carriedGrain(P-.0014,parent,n,event,plume,host,bind,arrive,twist,scatter);
  vec2 trail=(pos-was)*toS;
  float speed=length(trail);
  vec2 axis=speed>.001 ? trail/speed : vec2(1.,0.);
  float f=smoothstep(bind,arrive,P);
  float light=smoothstep(${f(STARDUST.start)},.193,P)*smoothstep(.001,.039,P-event.z);
  float coarse=h.y*h.y*h.y*h.y;
  float size=(.40+.76*coarse+.37*h2.y)*mix(.75,1.1,f);
  float len=min(8.,speed*(.11+.49*f))/size;
  vec2 q=QUAD[gl_VertexID]*2.-1.;
  vL=vec2(q.x<0. ? -2.8-len : 2.8,q.y*2.8);
  vec3 gas=mix(vec3(.36,.69,.86),vec3(1.,.72,.41),smoothstep(.27,.64,stream.x));
  vec3 hot=mix(vec3(.91,.68,.41),vec3(1.,.96,.86),coarse);
  float power=(.048+.48*coarse)*(.24+.70*f)*(.34+.92*h2.x);
  if(!sun) {
    float s=1.+(P-arrive)/(${f(STARDUST.flight)}*(window.y-window.x));
    power*=.36+1.96*smoothstep(.0,.72,s);
    power*=1.-smoothstep(.86,1.,s)*(1.-smoothstep(.12,.69,planetAge(record.xy,P)));
  }
  vC=vec4(mix(gas,hot,f)*light*power,len);
  vec2 point=pos*toS+(axis*vL.x+vec2(-axis.y,axis.x)*vL.y)*size;
  gl_Position=raceProject(vec3(point,0.));
}`;
export const MOTES_FS = /* glsl */ `
in vec2 vL;
flat in vec4 vC;
void main() {
  float x=vL.x>0. ? vL.x : vL.x*2.8/(2.8+vC.w);
  float d=x*x+vL.y*vL.y;
  o=vec4(vC.rgb*(exp(-1.62*d)+.107*exp(-.46*d)),0.);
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
  float show = .17*smoothstep(.37, .45, P) * (1.0 - smoothstep(t.w - .01, t.w + .03, P));
  show *= 1.-.95*smoothstep(.49,.526,P);
  vC = mix(vec3(1.0, .80, .50), vec3(.52, .78, .98), kind.x > .5 ? .75 : look.x) * show;
  gl_Position = raceProject(vec3(q + vec2(-d.y, d.x) * side * 3.6, 0.0));
}`;
export const TRAILS_FS = /* glsl */ `
uniform float uNight;
in vec2 vT;
flat in vec3 vC;
void main() {
  float a = exp(-vT.x * vT.x * 4.0) * vT.y * vT.y * (.72 + .28 * sin(vT.y * 210.0) * sin(vT.y * 87.0));
  o = vec4(vC * a * mix(.50, .40, uNight), 0.0);
}`;
