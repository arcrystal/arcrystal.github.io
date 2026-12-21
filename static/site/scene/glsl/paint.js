// Racing → Outdoors's first act (glsl/peaks.js): a primed canvas on an easel, thick paint
// landing on it a drop at a time, and the paint creeping out along the land until the canvas is the
// painted map (paint-plan.js works out where and when). Read from uReach (unit 5) while the seam draws:
// rows 0..255 the paint's arrival over the map (T, colour), row 256 the drops.
//   Physical: each drop's splash (its spread, Allen's fingers, the satellites their tips pinch off, the
//   spray, an oblique drop's stretch downrange); the paint's thickness lit as impasto (its slope from
//   the height's derivatives, a key light from the upper left, a wet gloss, the shadow its rim casts).
//   Artistic: the canvas's weave, the paint's colours and strokes, the pace.
import { PAINT, OCTOBER } from '../paint-plan.js';
const f = x => Number(x).toFixed(4);
const pigment = name => 'vec3(' + OCTOBER[name].map(f).join(', ') + ')';
export const PAINT_GLSL = /* glsl */ `
const float PT_FALL = ${f(PAINT.fall)}, PT_SPREAD = ${f(PAINT.spread)}, PT_FINGERS = ${f(PAINT.fingers)}, PT_PINCH = ${f(PAINT.pinch)};
const float PT_OWN0 = ${f(PAINT.own[0])}, PT_OWN1 = ${f(PAINT.own[1])}, PT_MELT = ${f(PAINT.melt)}, PT_MOLD1 = ${f(PAINT.mold[1])}, PT_REAL0 = ${f(PAINT.real[0])}, PT_REAL1 = ${f(PAINT.real[1])};
const int PT_N = ${PAINT.grid}, PT_MAX = ${PAINT.maxSplash}, PT_CELLS = ${PAINT.cells};
// The studio's key light, from the upper left (screen: x right, y up, z out of the canvas).
const vec3 PT_L = vec3(-.5735, .5735, .5848);
vec4 ptHead() { return texelFetch(uReach, ivec2(0, PT_N), 0); }
// The place of the lowest bit set (from its float's exponent: GLSL ES 3.00 has no findLSB).
int ptLow(uint bits) { return int(floatBitsToUint(float(bits & (~bits + 1u))) >> 23u) - 127; }
// The drops that can reach map point xz at all (paint-plan.js paintReach): a bit a drop, twenty a channel.
vec4 ptNear(vec2 xz) {
  ivec2 c = clamp(ivec2(floor(xz / PK_SIZE * float(PT_CELLS))), ivec2(0), ivec2(PT_CELLS - 1));
  int k = c.y * PT_CELLS + c.x;
  return texelFetch(uReach, ivec2(k % PT_N, PT_N + 1 + k / PT_N), 0);
}
// The paint's arrival at map point xz (P) and the colour it brings, bilinear between cells.
vec4 ptGrid(vec2 xz) {
  vec2 g = xz / PK_SIZE * float(PT_N) - .5, fr = fract(g);
  ivec2 i = ivec2(floor(g)), a = clamp(i, ivec2(0), ivec2(PT_N - 1)), b = clamp(i + 1, ivec2(0), ivec2(PT_N - 1));
  vec4 v00 = texelFetch(uReach, a, 0), v10 = texelFetch(uReach, ivec2(b.x, a.y), 0);
  vec4 v01 = texelFetch(uReach, ivec2(a.x, b.y), 0), v11 = texelFetch(uReach, b, 0);
  return mix(mix(v00, v10, fr.x), mix(v01, v11, fr.x), fr.y);
}
// Wet paint picks up colour from the same October canopy the camera will
// dive through. Leave the individual crowns unresolved at brush scale.
vec3 ptLand(vec2 xz, vec4 t, vec2 g, float fp) {
  if (pkCover(t) == 0) {
    vec3 water = mix(${pigment('shoal')}, ${pigment('deep')}, smoothstep(.002, .012, t.g - t.r));
    return water + mix(vec3(.093,.182,.22),vec3(.008,.067,.19),uNight);
  }
  vec3 n = normalize(vec3(-g.x, 1., -g.y)), unused;
  vec3 forest = pkLand(xz, n, t, max(.036, fp), false, unused);
  // Scattered warm light in the lowlands and slate-coloured bounce
  // above the tree line. Weaken this as cast shadows come into view.
  float lit = clamp(.55 - dot(g, PT_L.xy) * 1.3, .0, 1.);
  vec3 sky = mix(vec3(.043, .026, .018), vec3(.019, .024, .036),
                 smoothstep(1800., 4100., t.r / PK_KMFT));
  return forest * mix(.65, 1.08, lit) + sky * (1. - .6 * gPkHeave);
}
// How far (ft) a point is from the band of height that is kind fam's own (water: never theirs).
float ptOff(float fam, float ft, float wet) {
  if (wet > PK_WET) return 3000.0;
  if (fam < 1.5) return max(PK_WHITE - ft, 0.0);
  if (fam < 2.5) return max(max(PK_GREEN - ft, ft - PK_WHITE), 0.0);
  return max(ft - PK_GREEN, 0.0);
}
// The canvas: gesso over a plain linen weave a few pixels a thread (pitch km); its height.
vec3 ptCanvas(vec2 xz, float pitch, float vis, out float hw) {
  vec2 u = xz / pitch;
  vec2 id = floor(u), fu = fract(u) - .5;
  float slubU = .75 + .5 * hash(vec2(id.x, 3.0)), slubV = .75 + .5 * hash(vec2(7.0, id.y));
  float warp = max(1.0 - pow(abs(fu.x) * 2.0 / slubU, 2.0), 0.0), weft = max(1.0 - pow(abs(fu.y) * 2.0 / slubV, 2.0), 0.0);
  float over = mod(id.x + id.y, 2.0);
  // While separate threads are below pixel size, the broader slubs and
  // knots are still visible. Keep both scales attached to the same linen.
  float knot = noise(u * .14);
  vec2 bundle = sin(2. * u + 3. * knot);
  float linen = .5 + .042 * (bundle.x + bundle.y) + .10 * (knot - .5);
  hw = mix(linen, mix(weft * .75 + warp * .3, warp * .75 + weft * .3, over), vis);
  return vec3(.6, .53, .42) * (.92 + .14 * hw) * (.96 + .08 * noise(xz / (pitch * 60.0)));
}
// The paint at map point xz: its colour over col, its height h (in strokes' thickness), its gloss, and
// the shadow the splashes' rims and the falling drops cast on what is under them. ft, wet: the land
// there; land: its painted colour; fp: km a pixel spans.
void ptPaint(vec2 xz, float P, float fp, float ft, float wet, vec3 land, inout vec3 col, inout float h, inout float gloss, inout float shadow) {
  vec4 H = ptHead();
  // The fronts: past them the paint has arrived; just at them a glossy bead; behind them the colour
  // they brought gives way to the land's own.
  // (Looked up a little off true, so the fronts' edges wander as paint does rather than follow the grid.)
  float cell = PK_SIZE / float(PT_N);
  vec4 G = ptGrid(xz + cell * .55 * (vec2(noise(xz / (cell * 2.3)), noise(xz / (cell * 2.3) + 17.0)) - .5));
  float since = P - G.x, bw = max(H.w * 3.0 * fp, .0015);
  float mold = smoothstep(-bw, .0, since), spread = fwidth(G.x);
  if (mold > 0.0) {
    float bead = exp(-pow(abs(since - bw) / (bw * 1.1), 2.0)) * mold;
    // Bristles trailing the moving edge. Using the front's arrival time as the transverse
    // coordinate curves the striations with the slope, including while the camera tilts.
    float grain = pkDT(xz, 1.42, fp).g;
    float drag = sin(G.x * 1900. + 2.8 * grain) * (1. - smoothstep(.0005, .0028, spread));
    float oil = .35 + .65 * (1. - smoothstep(.0, .13, since));
    vec3 mc = mix(mix(land, G.yzw, .4), land, smoothstep(.004, .04, since));
    col = mix(col, mc * (1.0 + .25 * bead + .095 * grain + .055 * drag), mold);
    h = mix(h, .28 + .5 * bead + .085 * grain + .065 * drag, mold);
    gloss = mix(gloss, (.29 + .57 * bead + .15 * grain) * oil, mold);
  }
  // Once the last splash has melted, only the painted surface remains.
  if (P >= H.z + PT_OWN1 + PT_MELT) return;
  int n = int(H.x);
  // The drops in the order they land, only those that can reach this part of the map (the others are
  // more than three radii away, where a drop draws nothing: the test below).
  vec4 near = ptNear(xz);
  bool done = false;
  for (int ch = 0; ch < (PT_MAX + 19) / 20; ch++) {
    uint bits = uint(near[ch]);
    for (int bit = 0; bit < 20; bit++) {
      if (bits == 0u) break;
      int i = ch * 20 + ptLow(bits);
      bits &= bits - 1u;
      if (i >= n) { done = true; break; }
      vec4 A = texelFetch(uReach, ivec2(1 + 3 * i, PT_N), 0);
      float age = P - A.z;
      if (age < -PT_FALL) { done = true; break; }
      if (age >= PT_OWN1 + PT_MELT) continue;
      vec2 d = xz - A.xy;
      float R = A.w;
      if (dot(d, d) > R * R * 9.0) continue;
      vec4 B = texelFetch(uReach, ivec2(2 + 3 * i, PT_N), 0), C = texelFetch(uReach, ivec2(3 + 3 * i, PT_N), 0);
      float N = B.x, sd = B.y * 97.0;
      vec2 ax = vec2(cos(B.w), sin(B.w));
      float beadR = R / (2.37 * sqrt(N));
      // At the upright easel +z points up. Each bead accelerates down,
      // narrowing toward a small trailing tip, and meets its shadow on
      // the canvas. Its path and penumbra stay within the 3R search disc.
      if (age < 0.0) {
        float u = -age / PT_FALL, stretch = 4. * u * (1. - u);
        float rd = beadR * (1. + .72 * u) * (1. - smoothstep(.81, 1., u));
        vec2 travel = vec2(-ax.x * B.z * u, 2.27 * u * (1.71 - .71 * u));
        vec2 centre = d - travel * R;
        vec2 pen = centre + PT_L.xy * R * (.115 + 1.36 * u);
        float blur = fp + R * (.026 + .23 * u);
        float shadeCast = 1. - smoothstep(max(.0, rd - blur), rd + blur, length(pen));
        shadow = max(shadow, shadeCast * (.64 - .57 * u) * smoothstep(.0, fp, rd));
        vec2 p = centre / max(rd, .0001);
        p.y /= 1. + .78 * stretch;
        p.x *= 1. + stretch * (.13 + .41 * max(.0, p.y));
        float r2 = dot(p,p);
        if (r2 > 4.) continue;
        float aa = max(fp, .0001);
        float cover = 1. - smoothstep(-aa, aa, (sqrt(r2) - 1.) * rd);
        vec3 nd = vec3(p, sqrt(max(.0, 1. - r2)));
        float light = max(dot(nd, PT_L), .0);
        float shine = max(dot(nd, normalize(PT_L + vec3(.0, .0, 1.))), .0);
        float rim = pow(1. - nd.z, 3.) * (.08 + .3 * light);
        vec3 drop = C.rgb * (.27 + 1.04 * light) + mix(vec3(1., .96, .8),vec3(1.34,.84,.37),uNight) *
                    (pow(shine, mix(48.,112.,uNight)) * 1.46 + pow(shine, 11.) * .18 + rim);
        col = mix(col, drop, cover);
        h = mix(h, .4, cover);
        shadow *= 1. - cover;
        gloss *= 1. - cover;
        continue;
      }
      // A splash outside its altitude band is entirely absorbed by its surroundings.
      float own = smoothstep(A.z + PT_OWN0, A.z + PT_OWN1, P);
      float off = ptOff(floor(C.w), ft, wet), thr = 3200.0 * pow(1.0 - own, 1.6);
      float keep = 1.0 - smoothstep(thr, thr + 380.0, off);
      if (keep <= 0.) continue;
      // The splash, in its own frame (stretched downrange along dir if it came in at a slant).
      float skew = B.z * smoothstep(.0, .85, age / PT_SPREAD);
      vec2 l = vec2(dot(d, ax) - skew * R * .3, dot(d, vec2(-ax.y, ax.x)));
      l.x /= 1.0 + skew;
      float r = length(l), th = atan(l.y, l.x);
      float s = age / PT_SPREAD;
      float base = s < 1.0 ? sqrt(mix(beadR * beadR, R * R * 1.1664, s))
                           : R * (1.08 - .08 * smoothstep(1.0, 2.4, s));
      float Rb = base * (1.0 + .025 * sin(th * N * 2.0 + sd) + .09 * (noise(2. * vec2(cos(th), sin(th)) + sd) - .5));
      float dist = r - Rb, hh = .55 + .45 * smoothstep(base * .45, base * .9, r), part = 0.0;
      // Its fingers (N of them, of random lengths, longer downrange), and the satellites their tips
      // pinch off.
      float gf = smoothstep(.3, 1.0, age / PT_FINGERS), pinch = smoothstep(PT_PINCH * .55, PT_PINCH, age);
      float stp = 6.2831853 / N, k0 = floor(th / stp + .5);
      for (int j = -1; j <= 1; j++) {
        float k = k0 + float(j), kk = mod(k, N);
        float hk = hash(vec2(kk, sd)), hk2 = hash(vec2(kk + 31.0, sd)), hk3 = hash(vec2(kk - 17.0, sd));
        float phi = (k + .35 * (hk2 - .5)) * stp;
        vec2 dk = vec2(cos(phi), sin(phi));
        float L = R * (.1 + .6 * hk * hk) * (1.0 + 2.2 * skew * max(dk.x, 0.0)) * gf * (1.0 - .3 * pinch);
        float w = R * (.05 + .06 * hk3);
        vec2 a = dk * Rb * .7, ba = dk * (Rb + L) - a, pa = l - a;
        float u = clamp(dot(pa, ba) / max(1e-10, dot(ba, ba)), 0.0, 1.0);
        float df = length(pa - ba * u) - w * mix(1.0, .5, u);
        dist = smin(dist, df, R * .07);
        if (hk2 > .28 && pinch > 0.0) {
          vec2 sc = dk * (Rb + L + w * (.9 + 2.5 * hk) * pinch + w);
          float rs = w * (.5 + .4 * hk3) * smoothstep(.0, .4, pinch);
          float ds = length(l - sc) - rs;
          if (ds < dist) { dist = ds; part = 1.0; hh = .75 * sqrt(max(1.0 - pow(length(l - sc) / max(rs, 1e-5), 2.0), 0.0)) + .1; }
        }
      }
      // The spray: fine drops thrown out beyond the fingers (more of them downrange).
      float sp = smoothstep(.6, 1.4, s);
      if (sp > 0.0 && r > R * 1.15 && r < R * 2.6) {
        float band = R * .16, ri = floor((r - R * 1.15) / band), ai = floor((th + 3.1415927) / 6.2831853 * 56.0);
        vec2 cid = vec2(ai, ri) + sd;
        float pr = .3 * (1.0 + 1.5 * skew * max(cos(th), 0.0)) * (1.0 - ri / 10.0);
        if (hash(cid) < pr) {
          float rr = R * 1.15 + (ri + .2 + .6 * hash(cid + 1.0)) * band, aa = (ai + .2 + .6 * hash(cid + 2.0)) / 56.0 * 6.2831853 - 3.1415927;
          float rs = R * (.012 + .03 * hash(cid + 3.0)) * sp;
          float ds = length(l - rr * vec2(cos(aa), sin(aa))) - rs;
          if (ds < dist) { dist = ds; part = 1.0; hh = .45; }
        }
      }
      // Draw the wet bead out with a curved filbert stroke. Each bundle
      // of bristles ends at a different point, leaving ridges of thick
      // colour and a broken, dry edge on the grain. The stroke stays in
      // its own 3R search disc, even for the most oblique landings.
      float pull = smoothstep(.004, .043, age);
      float stroke = 0., ridges = 0., bands = 0.;
      if (pull > .0) {
        vec2 st = vec2(dot(d, ax), dot(d, vec2(-ax.y, ax.x))) / R;
        float pressure = st.x / (1. + 1.46*pull);
        float arc = (.24 + .29*B.z)*sin(pressure*3.1+B.y*6.28);
        float crosswise = st.y - arc * pressure;
        float coarse = noise(vec2(crosswise*5. + sd, st.x*.61));
        float fine = noise(vec2(crosswise*25. + sd, st.x*1.09));
        float filterK = 1. - smoothstep(.013, .056, fp/R);
        ridges = (fine-.5)*filterK;
        bands = (coarse-.5);
        float width = .84 - .41*pressure + .28*bands + .146*ridges;
        float end = 1. + pull*(.93 + 1.36*B.z + .52*bands + .37*ridges);
        float brush = max(abs(crosswise)-width, max(-st.x, st.x-end));
        float wipe = smoothstep(.0, .72, st.x)*pull;
        stroke = wipe * (1.-smoothstep(.0,.18,brush));
        dist = smin(dist, R*(brush + (1.-pull)*.58), R*.18*pull + .0001);
        hh = mix(hh, .72 + .32*bands + .21*ridges, stroke);
      }
      dist=max(dist,length(d)-2.93*R);
      // Drawing back, after it lands, onto its own kind of land: its edge slides along the contours.
      float cov = (1. - smoothstep(-fp * .8, fp * 1.2, dist)) * keep;
      // The rim's shadow on whatever is beneath, away from the light.
      if (dist > 0.0 && part < .5) shadow = max(shadow, (1.0 - smoothstep(0.0, R * .1 + fp * 2.0, dist)) * max(dot(normalize(d), -normalize(PT_L.xy)), 0.0) * .45 * keep);
      if (cov <= 0.0) continue;
      // Pigment follows the outward surge. The meniscus picks up a narrow,
      // darker tide line while the thinner interior shows the local canopy.
      float radial = r / base;
      float fold = noise(l / R * 2.5 + sd);
      float swirl = sin(14. * radial + 7. * fold + sd) * smoothstep(.08, .65, radial);
      float pool = smoothstep(.07, .55, -dist / R);
      float varnish = 1. - smoothstep(.0, .083, age);
      vec3 pc = C.rgb * (.79 + .36 * fold + .085 * swirl + .065 * pool + pull*(.56*bands + .32*ridges));
      pc += vec3(.094,.068,.039)*pull*smoothstep(.09,.47,bands+.53*ridges);
      float melt = smoothstep(A.z + PT_OWN1 - .02, A.z + PT_OWN1 + PT_MELT, P);
      pc = mix(pc, land, mix(.34 * pool * (1. - varnish), 1., melt));
      col = mix(col, pc, cov);
      float edge = smoothstep(.0, R * .06 + fp * 2.0, -dist), settle = 1.0 - melt;
      hh += (1. - part) * (.028 * swirl + .20 * (1. - pool) + pull*(.24*bands+.29*ridges)) * varnish;
      h = mix(h, max(h * .45, 0.0) + hh * (.35 + .65 * edge) * 1.25 * settle * keep, cov);
      gloss = mix(gloss, (.065 + .94 * varnish) * settle, cov);
    }
    if (done) break;
  }
}
// The same meniscus catches the light when the canvas starts to lift.
// Thick paint obscures the linen even on the first frame in relief.
vec2 ptSlope(float h, float weave, float P) {
  float relief = (h * 2.2 + weave * .24 * (1. - smoothstep(.0, .4, h))) *
                 (1. - smoothstep(.14, .38, P));
  return vec2(dFdx(relief), dFdy(relief));
}
vec3 ptLight(vec3 paint, vec2 xz, float diffuse, float sheen, float gloss) {
  // The woven sheet and its lifting terrain see the same light in map
  // coordinates. The wet meniscus returns a tighter image of the lamp.
  vec2 p=(xz/PK_SIZE-.5)*vec2(1.,1.23);
  if(uNight>.5){
    vec2 d=p+vec2(.122,-.09);
    float lamp=.25+.75/(1.+12.*dot(d,d));
    vec3 fill=vec3(.048,.088,.19);
    vec3 key=vec3(.82,.51,.29)*lamp*diffuse;
    return paint*(fill+key)+vec3(1.23,.61,.205)*gloss*lamp*
      (1.48*pow(sheen,62.)+.34*pow(sheen,6.));
  }
  vec2 window=abs(vec2(p.x-.34*p.y+.145,p.y+.24*p.x-.038));
  float bars=smoothstep(.0,.055,window.x)*smoothstep(.0,.046,window.y);
  return paint*(.2+.88*diffuse)+vec3(.93,.975,1.)*gloss*(.46+.54*bars)*
    (1.19*pow(sheen,27.)+.31*pow(sheen,6.));
}
// The painting at map point xz, lit in the studio (the top view, before it rises): colour (linear).
// pitch: the canvas's thread; fp: the projected footprint of a pixel in km.
vec3 ptStudio(vec2 xz, float P, float fp, float pitch, vec4 t) {
  float hw;
  vec3 col = ptCanvas(xz, pitch, smoothstep(1.9, 3.2, pitch / fp), hw);
  if (uIceReady < .5) return col;
  float h = 0.0, gloss = 0.0, shadow = 0.0;
  // At the boundary with the 3D pass the sheet is still flat.
  vec3 land = ptLand(xz, t, vec2(.0), fp);
  ptPaint(xz, P, fp, t.r / PK_KMFT, t.g - t.r, land, col, h, gloss, shadow);
  vec3 n = normalize(vec3(-ptSlope(h, hw, P), 1.0));
  float dif = max(dot(n, PT_L), 0.0) / PT_L.z;
  float sheen = max(.0, reflect(-PT_L, n).z);
  return ptLight(col*(1.-shadow), xz, dif, sheen, gloss);
}
`;
