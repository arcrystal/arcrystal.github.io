// Science → Racing: remnant gas, condensation and frost, then a track-shaped drain and a shared
// stadium surface. The worker prepares records and an arrival atlas; every moving element is a
// function of progress. Click navigation keeps its radial point sink and dawn aperture.
import { ACCRETION_SURFACE } from './accretion.js';
import { SN, NEB_RGB, SKY, SPOTS, FREEZE, CLICK, DISC, WORLDS, STARDUST } from '../dew-config.js';
import { WORLD_PATHS } from './worlds.js';
import { REMNANTS } from './remnants.js';
import { PALETTE, rgb, toLinear } from '../palette.js';
const f = x => Number(x).toFixed(6);
const v3 = c => `vec3(${c.map(f).join(', ')})`;
const C = NEB_RGB;
// The diffuse gas's faint glow: the colour of Science's haze (palette.js), linear, its brightest channel .06.
const ISM = (c => c.map(v => v / Math.max(...c) * 0.06))(toLinear(rgb(PALETTE.sky.body)));
export const DEW_GLSL = ACCRETION_SURFACE + WORLD_PATHS + /* glsl */ `
uniform float uIceReady;
uniform float uIceDetail;
// Water's index, red, green, blue (Hale & Querry), its spread about green drawn three times over
// (artistic) so the edge of what each drop sees shows a fringe.
const vec3 DEW_WATER = vec3(1.3345 - 3.0 * .0035, 1.3345, 1.3345 + 3.0 * .0045);
const vec3 DEW_FROST = vec3(.80, .90, 1.0);
const vec3 DEW_LIGHT = vec3(-.4, -.7, .6) / 1.0247;  // the light on Science's chrome (cosmos.js)
vec4 dewData(int i) { return texelFetch(uReach, ivec2(i % 1024, i / 1024), 0); }
vec3 dewLinear(vec3 c) { return mix(c / 12.92, pow(max((c + .055) / 1.055, 0.0), vec3(2.4)), step(vec3(.04045), c)); }
vec3 dewDisplay(vec3 c) { c = max(c, 0.0); return mix(12.92 * c, 1.055 * pow(c, vec3(1.0 / 2.4)) - .055, step(vec3(.0031308), c)); }
// Hue-preserving roll-off above .7 (the brightest channel, every channel scaled alike).
vec3 dewCompress(vec3 c) { float m = max(c.r, max(c.g, c.b)); return m <= .7 ? c : c * ((.7 + .3 * (1.0 - exp(-(m - .7) / .3))) / m); }
float dewG(float x, float c, float w) { float d = (x - c) / w; return exp(-d * d); }

// ---- a click's schedules (dew-plan.js CLICK) -----------------------------------------------------------
float gClick = 0.0;   // 1 while a click draws (dewSpots and dewScience read its clocks)
float dewUp(vec2 q) { return clamp(length(q - uPoint) / farCorner(uPoint), 0.0, 1.0); }
float dewClickEcho(float up) { return ${f(CLICK.echo[0])} + ${f(CLICK.echo[1])} * up; }
float dewClickSpots(float up) { return dewClickEcho(up) + ${f(CLICK.spots)}; }
float dewClickFreeze(float up) { return ${f(CLICK.freeze[0])} + ${f(CLICK.freeze[1])} * up; }
float dewClickFlight(float up) { return ${f(CLICK.fly[0])} + ${f(CLICK.fly[1])} * up * up; }
float dewClickOpen(float up) { return dewClickFreeze(up) + ${f(CLICK.split + CLICK.lag + CLICK.stagger + CLICK.open)} + dewClickFlight(up); }
float dewClearStart(vec2 q) { float up = dewUp(q); return .84 + .18 * up + .006 * sin(q.x * .008) * sin(q.y * .007) * up; }
float dewClear(vec2 q, float P, bool click) { if (!click) return 0.0; float c = dewClearStart(q); return smoothstep(c, c + .08, P); }

// ---- the nebulae ------------------------------------------------------------------------------------
// A remnant's radius over its final one: free expansion joined onto Sedov–Taylor (plan: remnantFrac);
// a planetary nebula's shell (plan: shellFrac).
float dewRemnant(float x) {
  if (x <= 0.0) return 0.0;
  // Factor x out of the inverse-cube blend so the young shell has no near-zero divisors.
  const float k3 = ${f(Math.pow(SN.xst, 1.8))};
  return x * pow((1.0 + k3) / (k3 + pow(x, 1.8)), 1.0 / 3.0);
}
// A supernova's light curve: a soft breakout glow, then ⁵⁶Ni → ⁵⁶Co decay heating (plan: lightCurve).
float dewLight(float s) {
  if (s <= 0.0) return 0.0;
  float decay = ${f(1 - SN.epsCo)} * exp(-s / ${f(SN.tauNi)}) + ${f(SN.epsCo)} * exp(-s / ${f(SN.tauCo)});
  return .45 * exp(-s / .004) * (1.0 - exp(-pow(s / .0015, 2.0))) + decay * (1.0 - exp(-pow(s / ${f(SN.rise)}, 2.0)));
}
uniform sampler2D uGas;   // the lit gas over the screen at a fraction of its resolution (transit.js)
// Which giants have ended by P (each dims as its core collapses, then is gone in its flash).
void dewGiantsGone(float P) {
  vec4 m = dewData(25);
  int n = int(m.x), eb = int(m.y);
  // The first slot now belongs to the live pulsar. Leave the blue
  // giant behind it in the sky until the shell swallows that sky.
  for (int k = uSkyStar.z>0. ? 1 : 0; k < 7; k++) {
    if (k >= n) break;
    float s = P - dewData(eb + 5 * k).z;
    if (s > -.003) gGiantGone[int(dewData(eb + 5 * k + 1).y)] = s < 0.0 ? smoothstep(-.003, 0.0, s) * .85 : 1.0;
  }
}
// Turbulence: the sum of |noise| over octaves, whose valleys are thin, wispy filaments.
float dewTurb(vec2 p) { float s = 0.0, a = .5; for (int i = 0; i < 5; i++) { s += a * abs(2.0 * noise(p) - 1.0); p = OCT * p; a *= .5; } return s; }
// Science's interstellar gas (plan px), faint: hydrogen in wispy filaments through its clouds, oxygen
// smoother and patchier, and lanes of dust, twice domain-warped. A supernova's flash lights it.
void dewISM(vec2 p, out float ha, out float o3, out float dust) {
  vec2 q = p / 340.0;
  vec2 w = vec2(fbm(q * 1.2 + 3.1), fbm(q * 1.2 - 7.7)) - .5;
  vec2 w2 = vec2(fbm(q * 2.3 + w * 2.0 + 13.0), fbm(q * 2.3 + w * 2.0 - 5.0)) - .5;
  vec2 sp = q + 1.5 * w + .7 * w2;
  float cloud = smoothstep(.28, .72, fbm(sp * .8 + 2.0));
  float wisp = 1.0 - dewTurb(sp * 2.2);
  ha = cloud * (pow(max(wisp, 0.0), 4.0) * 2.2 + .05);
  o3 = smoothstep(.38, .8, fbm(sp * 1.1 - 9.0)) * (.25 + .75 * pow(max(1.0 - dewTurb(sp * 1.4 + 4.0), 0.0), 3.0));
  dust = smoothstep(.46, .74, fbm(sp * 1.7 + w2 * 3.0 + 21.0)) * (.35 + .65 * cloud);
}
// The lines' colours (linear sRGB; plan: NEB_RGB).
const vec3 N_HA = ${v3(C.ha)}, N_S2 = ${v3(C.s2)}, N_O3 = ${v3(C.o3)}, N_SYN = ${v3(C.syn)}, N_GOLD = ${v3(C.gold)};
const vec3 N_ISM = ${v3(ISM)};   // the faint diffuse gas: the sky's haze colour
const vec3 N_BLUE = ${v3(C.blue)}, N_GREEN = ${v3(C.green)}, N_WHITE = ${v3(C.white)};
// 3D value noise on Hoskins' hash, each lattice value read through a triangle wave (uniform still, and
// continuous where the hash wraps, so the plan's mirror, dew-plan.js noise3G, agrees with it).
float dewH3(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float dewT3(vec3 p) { return 1.0 - abs(2.0 * dewH3(p) - 1.0); }
float dewN3(vec3 p) {
  vec3 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(dewT3(i), dewT3(i + vec3(1.0, 0.0, 0.0)), u.x), mix(dewT3(i + vec3(0.0, 1.0, 0.0)), dewT3(i + vec3(1.0, 1.0, 0.0)), u.x), u.y),
             mix(mix(dewT3(i + vec3(0.0, 0.0, 1.0)), dewT3(i + vec3(1.0, 0.0, 1.0)), u.x), mix(dewT3(i + vec3(0.0, 1.0, 1.0)), dewT3(i + vec3(1.0)), u.x), u.y), u.z);
}
// Turbulence in 3D: Σ |2n − 1| over octaves, whose valleys are thin sheets and filaments; and plain fbm.
float dewTurb3(vec3 p) { float s = 0.0, a = .5; for (int i = 0; i < 4; i++) { s += a * abs(2.0 * dewN3(p) - 1.0); p = p * 2.07 + vec3(1.7, 9.2, 4.4); a *= .5; } return s; }
float dewFbm3(vec3 p) { float s = 0.0, a = .5; for (int i = 0; i < 3; i++) { s += a * dewN3(p); p = p * 2.03 + vec3(5.1, 2.3, 7.9); a *= .5; } return s; }
// A supernova's disc at frame offset u from its middle (|u| in disc radii), x its age over its growth, sd
// its seed, hot how hot its progenitor was (0 red .. 1 blue), A = (position angle, cos of its tilt), spin
// which way it turns: its light (linear) and its dust. Seen in perspective, as a galaxy is: the
// sightline from an eye a few radii off is met with five or seven thin sheets through the disc (plan:
// discPoint), nearest first, so the near edge is larger and one seen nearly edge on still has a body.
// On each sheet the gas is wound into two ragged trailing arms, wisps of turbulence along them; dust in
// the middle sheets darkens what lies behind it, the core too, so a lane crosses a disc seen aslant on
// its near side. The structure is the disc's own, so it grows with it, turning slowly.
vec2 dewDiscPoint(vec2 u, vec2 A, float w) {
  float c = cos(A.x), s = sin(A.x), ci = A.y, si = sqrt(1.0 - ci * ci);
  vec2 e = vec2(c * u.x + s * u.y, -s * u.x + c * u.y);
  float y = (e.y * (${f(DISC.eye)} - w * ci) + ${f(DISC.eye)} * w * si) / max(${f(DISC.eye)} * ci + e.y * si, .02);
  return vec2(e.x * (${f(DISC.eye)} - y * si - w * ci) / ${f(DISC.eye)}, y);
}
vec2 dewWind(vec2 p, float spin, float x) {
  float psi = spin * (${f(DISC.wind)} * log(length(p) + .14) + ${f(DISC.turn)} * x);
  float c = cos(psi), s = sin(psi);
  return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}
vec4 dewDisc(vec2 u, float x, float sd, float hot, vec2 A, float spin) {
  vec2 mid = dewDiscPoint(u, A, 0.0);
  vec3 o = vec3(sd * 37.1, sd * 19.7, sd * 7.3 + x * .5);
  float K = pow(max(A.y, .12), -.55), arm0 = sd * 17.0;
  vec3 em = vec3(0.0);
  float clear = 1.0, body = 0.0;
  // The core: a small bulge of older light, behind the dust on its near side.
  float c = cos(A.x), s = sin(A.x);
  vec2 e = vec2(c * u.x + s * u.y, -s * u.x + c * u.y);
  float bulge = length(vec2(e.x, e.y / (.5 + .5 * A.y)));
  vec3 core = mix(N_GOLD, N_WHITE, .62) * .95 * exp(-bulge / .105) + N_WHITE * 1.7 * exp(-bulge / .034);
  float young = .45 * exp(-x / .1);
  // Where the sightline passes the whole slab by, there is only the core's own faint reach.
  vec2 top = dewDiscPoint(u, A, ${f(DISC.slab)}), through = dewDiscPoint(u, A, -${f(DISC.slab)}) - top;
  if (length(top + through * clamp(-dot(top, through) / max(dot(through, through), 1e-6), 0.0, 1.0)) > 1.14)
    return vec4(mix(core, dot(core, vec3(.3, .4, .3)) * mix(N_WHITE, N_BLUE, .4), young), 0.0);
  // Its colours, by place: gold and amber (Hα, [S II]) with [O III] along the arms, more from a hotter star.
  vec2 mw = dewWind(mid, spin, x);
  float reach = length(mid);
  float teal = (.45 + .5 * hot) * smoothstep(.14, .42, reach) * smoothstep(.4, .62, dewN3(vec3(mw * 2.6, 0.0) + o + 21.0));
  vec3 warm = mix(N_HA, N_GOLD, smoothstep(.35, .75, dewN3(vec3(mw * 2.9, 1.0) + o + 4.0)));
  vec3 gasC = mix(mix(warm, N_S2, .4 * smoothstep(.55, 1.0, reach)), mix(N_O3, N_BLUE, .3 + .3 * hot), teal);
  gasC = mix(gasC, N_WHITE, .34 * exp(-reach * 3.4));
  int sheets = A.y > .6 ? ${DISC.layers[1]} : ${DISC.layers[0]};
  float stride = 6.0 / float(sheets);
  for (int k = 0; k < ${DISC.layers[0]}; k++) {
    if (k >= sheets) break;
    float h = 1.0 - (2.0 * float(k) + 1.0) / float(sheets), w = h * ${f(DISC.slab)};
    vec2 p = dewDiscPoint(u, A, w);
    float rho = length(p);
    // (A discus: deep at its middle, thin at its rim.)
    float thick = stride * exp(-pow(h / (.3 + .75 * exp(-2.6 * rho)), 2.0));
    if (rho > 1.14 || thick < .03) continue;
    vec2 q = dewWind(p, spin, x);
    float soft = smoothstep(.32, .72, dewFbm3(vec3(q * 2.3, w * 5.0) + o + 9.0));
    float wisp = pow(max(1.0 - dewTurb3(vec3(q * 3.9, w * 6.0) + o), 0.0), 5.0);
    float wave = .5 + .5 * ((q.x * q.x - q.y * q.y) * cos(arm0) - 2.0 * q.x * q.y * sin(arm0)) / max(rho * rho, 1e-5);
    float arm = smoothstep(.18, .92, wave + .5 * (soft - .5));
    float edge = 1.0 - smoothstep(.7, 1.04, rho + .34 * (.5 - soft));
    float gas = (.05 + .36 * soft) * (.2 + .8 * arm) + 4.4 * wisp * (.3 + .7 * soft) * (.25 + .95 * arm);
    float light = clear * edge * (.34 + .9 * exp(-2.3 * rho)) * gas * thick * K / 3.0;
    // Young clusters strung along the arms, blue-white and small.
    float cluster = smoothstep(.76, .95, dewN3(vec3(q * 15.0, w * 9.0) + o + 51.0)) * arm * soft;
    em += gasC * light + clear * edge * thick * (N_WHITE * pow(wisp, 3.0) * arm * .22 + mix(N_WHITE, N_BLUE, .5) * cluster * .5 * smoothstep(.1, .3, rho));
    float lane = smoothstep(.5, .74, dewN3(vec3(q * 4.3, 0.0) + o + vec3(31.0, 31.0, 3.0))) * (.35 + .65 * (1.0 - arm)) * edge;
    clear *= exp(-(.07 + 1.5 * lane) * K * stride * .32 * exp(-pow(h / .42, 2.0)));
    body = max(body, edge);
  }
  float behind = mix(1.0, clear, smoothstep(-.03, .07, e.y));
  em += core * behind;
  // Young, it is hotter: whiter and bluer.
  em = mix(em, dot(em, vec3(.3, .4, .3)) * mix(N_WHITE, N_BLUE, .4), young);
  return vec4(em, body * (1.0 - clear) * mix(.42, .9, uNight));
}
${REMNANTS}
// The core stays in the instrument. Its expanding shell drifts into the
// old remnant's flow before the first planet-feeding grains detach.
vec2 dewOrigin(vec2 wh,vec2 giant,int k) {
  return k==0 && uSkyStar.z>0. ? (uSkyStar.xy+.5*uSkyStar.zw)*wh/R : giant;
}
vec3 dewFront(vec2 wh,vec3 event,int k,float age,float P) {
  vec2 centre=dewOrigin(wh,event.xy,k);
  if(k==0) centre=mix(centre,event.xy,smoothstep(event.z,${f(STARDUST.start)},P));
  return snFront(wh,centre,k,age);
}
// The lit gas at a sky point (plan px), linear light, and its dust (rendered by transit.js into uGas).
// The scroll collects the expanding fronts. Click navigation keeps the
// separately baked gas for the drops and their refracted light.
vec4 dewGasField(vec2 qp, float P, bool click) {
  vec4 m = dewData(25);
  int n = int(m.x), eb = int(m.y);
  vec2 WH = dewData(0).xy;
  float sc = WH.y / 900.0;
  float first = click ? dewData(eb+4).w : dewData(eb).z;
  float ism = smoothstep(first - .02, first + .1, P);
  if (!click) ism *= 1.0 - .80 * smoothstep(.27, .45, P);
  if (ism <= 0.0) return vec4(0.0);
  vec3 em = vec3(0.0);
  bool moving=!click && worldCount()>0 && P>SN_DRIFT;
  vec2 motion=moving ? snMotion(P) : vec2(0.);
  float pull=motion.x;
  vec3 gravity = vec3(.5*WH,min(WH.y,WH.x*1.32));
  vec2 ahead=qp, local=vec2(0.), material=vec2(0.);
  if (moving) {
    gravity = snGravity(WH,P);
    local=(qp-gravity.xy)/gravity.z;
    material=snMaterial(local,motion);
    ahead=snSource(material,gravity);
  }
  float ha, o3, dust;
  dewISM(ahead, ha, o3, dust);
  // Sample the very same clouds as Science, at the parcel's original
  // position. A moving shock backlights the far side of this dust while
  // the nearer strands still cut through the luminous shell.
  float oldCloud=click ? 0. : 1.-smoothstep(.141,.193,P);
  vec3 grainLight=vec3(0.);
  float column=0., shadow=0.;
  if (oldCloud>0.) {
    vec3 sky=cosmosSky(ahead/WH*R);
    column=smoothstep(.036,.29,dot(sky,vec3(.24,.59,.17)));
    shadow=smoothstep(.20,.71,dust+.23*column)*(.36+.64*column);
    grainLight=mix(SN_OXYGEN,SN_GOLD,smoothstep(.0,.32,sky.r-sky.b));
  }
  float ionH = 0.0, ionO = 0.0, dd = 0.0, cav = 0.0;
  // Planetary knots draw directly from the fronts in MOTES_VS.
  for (int k = 0; k < n; k++) {
    int b = eb + 5 * k;
    vec4 E0 = dewData(b);
    if (click) { E0.z = dewData(b+4).w; E0.w = ${f(SN.cover)} - E0.z; }
    float s = P - E0.z;
    if (s <= 0.0) continue;
    vec4 E1 = dewData(b + 1), E2 = dewData(b + 2);
    float x = s / E0.w;
    vec2 d = qp - E0.xy;
    float r = length(d), L = E1.z, Rm = E1.x;
    {
      float range = length(ahead-(click ? E0.xy : dewOrigin(WH,E0.xy,k)));
      float c = 26000.0 * sc, since = s - range / c;
      float reach = 1.0 - smoothstep(1.0, 1.6, r / Rm);
      if (!click) reach = snPower(k)*exp(-range/max(WH.x,WH.y));
      float arrive = smoothstep(-.008, .01, since);
      if (arrive > 0.0 && reach > 0.0) {
        float sp = max(since, 0.0);
        ionO = max(ionO, arrive * exp(-sp / .07) * reach * L);
        ionH = max(ionH, arrive * (1.0 - exp(-sp / .02)) * exp(-sp / .4) * reach * L);
      }
      // The light echo: the flash lighting the dust in a thin ring racing out at c.
      float echo = dewG(range, c * s, 16.0 * sc + .07 * c * s);
      vec3 scattered = uA == 3 ? N_SYN * (.25 * echo + .4 * echo * echo * echo) : mix(N_WHITE, N_O3, .35) * echo * 1.2;
      if (!click) scattered = mix(SN_OXYGEN,SN_GOLD,.36)*echo*.32*snPower(k);
      em += scattered * exp(-s / .03) * dust * L;
    }
    if (!click) {
      float age=snAge(k,n,s);
      // The older walls leave the field. The near blast and final
      // shell remain in material coordinates all the way to ignition.
      float wind=1.-smoothstep(.51,1.37,age);
      if (k==0 && n>4) wind*=1.-smoothstep(-.039,.064,P);
      if (k==2 || k==n-1) wind=1./(1.+.57*max(age-.83,0.));
      if (wind>0.) {
        vec3 front=dewFront(WH,E0.xyz,k,age,P);
        vec2 u=(ahead-front.xy)/front.z;
        if (length(u)<1.35) {
          float px=min(.027,(1.32+3.6*pull*pull)/front.z);
          vec4 spray=snEjecta(u,age,k,E1.w,E2.x,px);
          float heat=snPower(k)*wind*smoothstep(.0,.072,age);
          // Dense knots catch the edge of the shock. Thin interstellar
          // gas scatters some light beyond the shock itself.
          float scatter=(.097*column+.045*dust)*(.21+.77*o3+.93*ha);
          float rim=dewG(length(u),.69,.32)*(1.-smoothstep(1.08,1.35,length(u)));
          spray.rgb*=1.+oldCloud*(.32*column-.28+.18*o3);
          spray.rgb+=oldCloud*grainLight*scatter*rim;
          float opaque=min(.98,spray.a*heat);
          em=em*(1.-opaque)+spray.rgb*heat;
          dd+=opaque*(1.-dd);
        }
      }
      continue;
    }
    float R=Rm*dewRemnant(x);
    if (R<1. || r>R*1.6) continue;
    vec2 u=d/R;
    vec2 tilt=E2.xy;
    // Its disc sweeps up the thin gas in its own plane: dark round its arms.
    float rho = length(dewDiscPoint(u, tilt, 0.0));
    cav = max(cav, .5 * (1.0 - smoothstep(.45, 1.1, rho)));
    vec4 neb = dewDisc(u, clamp(x, 0.0, 1.0), E1.w, smoothstep(0.0, 1.0, (log(E2.z * 10000.0) - ${f(Math.log(3400))}) / ${f(Math.log(25000 / 3400))}), tilt, dewData(b + 4).z);
    float lit=(1.+2.5*exp(-x/.06))/(1.+1.2*x);
    em+=neb.rgb*lit*L*1.2;
    dd=max(dd,neb.a);
  }
  float open_ = (1.0 - cav) * (uA == 3 ? .36 : 1.0);
  if (!click) {
    // The light from the smaller eruptions passes behind the first
    // shock. Recombination briefly reveals the old dust lanes in relief.
    float bank=(.17+.74*ionO+.42*ionH)*(1.-.84*dust)*ism;
    em+=mix(vec3(.015,.044,.056),vec3(.062,.037,.024),ha)*bank*(.08+.53*o3+.71*ha)*open_;
    em*=1.-oldCloud*.72*shadow;
    em*=1.-.32*dd*smoothstep(.37,.8,dust);
    if(pull>0.) return snInfall(local,material,P,pull,vec4(em,max(dd,dust*.5*ism*open_)));
  } else {
    em += (N_ISM * ha * ism + (N_O3 * o3 * ionO * .9 + N_HA * ha * ionH * .85 + N_S2 * ha * ionH * smoothstep(.3, .9, dust) * .4) * .6) * open_;
  }
  return vec4(em, max(max(dust * .5 * ism * open_, dd), cav * mix(.12, .62, uNight)));
}
vec4 dewGasPacked(vec2 px, float P) {
  vec4 g = dewGasField(px * dewData(0).xy / R, P, uE > .5);
  return vec4(sqrt(clamp(g.rgb / 4.0, 0.0, 1.0)), g.a);
}
vec4 dewGasAt(vec2 qs, vec2 S) {
  vec4 g = textureLod(uGas, vec2(clamp(qs.x / S.x, 0.0, 1.0), 1.0 - clamp(qs.y / S.y, 0.0, 1.0)), 0.0);
  return vec4(g.rgb * g.rgb * 4.0, g.a);
}
// ---- gravity's spots (dew-plan.js makeClumps) ---------------------------------------------------------
// Free fall: a shell's radius over its first, cos²β, where β + sin β cos β = τπ/2 (τ = t / t_ff).
float dewFreeFall(float tau) {
  if (tau <= 0.0) return 1.0;
  if (tau >= 1.0) return 0.0;
  float b = tau * PI * .25;
  // (Newton's method, rising to the root from below; done once it has stopped moving.)
  for (int i = 0; i < 8; i++) {
    float was = b;
    b = clamp(b - (b + sin(b) * cos(b) - tau * PI * .5) / max(1.0 + cos(2.0 * b), .02), 0.0, PI * .5);
    if (abs(b - was) < 1e-6) break;
  }
  return cos(b) * cos(b);
}
// The gas as it falls into its clumps (linear light; q: the screen point). Before they fall the pattern
// shows first, faintly, its contrast growing (e^{σt}: each cell brighter at its middle, dimmer at its
// edges). Then each clump's cell of gas falls in on itself, every point toward its middle by the free-
// fall factor (a uniform sphere falls in all at once, homologous), so what was there is seen gathering,
// its light squeezed brighter (the same light in less room) while the lanes between cells go dark; as
// it nears its drop's size its light condenses into the drop (glsl/units.js drops), with a soft bloom.
// A little of the gas is left behind (residual). glow: the light that blooms over its surroundings.
// (Worked a clump at a time, reading the tile's list again rather than keeping it in arrays, which cost
// the GPU more than the reads (each clump is written out whole in the list: dew-plan.js packDew); and only
// where something changes: a clump not yet falling has its cell as it was, so all of them take their
// shares of the gas at q from one sum, and a fallen one has nothing left in its cell. The glow is left
// out only where it is under a millionth.)
// (The list's entry e is three texels from dewData(16).y + 3e: where the clump is, its Jeans length, how
// far its cell reaches; when it starts to fall, when its drop snaps in, the drop's radius, its record;
// its colour.)
vec3 dewSpots(vec2 q, vec2 S, float P, vec3 g0) {
  if (gClick < .5 && P < ${f(SPOTS.grow0)}) return g0;
  vec4 h16 = dewData(16), h17 = dewData(17);
  // (A click's clocks: the pattern after its light has passed, the falls nearest the click first.)
  float g0P = gClick > .5 ? dewClickEcho(dewUp(q)) + .01 : ${f(SPOTS.grow0)};
  float g1P = gClick > .5 ? dewClickSpots(dewUp(q)) : ${f(SPOTS.start)};
  float lastP = gClick > .5 ? dewClickSpots(1.0) + ${f(CLICK.kappa * SPOTS.tffMax)} : h17.y;
  if (P < g0P || h16.w < .5) return g0;
  float res = ${f(SPOTS.residual)};
  if (P > lastP + .04) return g0 * res;
  vec2 toPlan = dewData(0).xy / S, qp = q * toPlan;
  int cols = int(h16.w), rows = int(h17.x), eb = int(h16.y);
  ivec2 t = clamp(ivec2(floor(qp / h16.z)), ivec2(0), ivec2(cols - 1, rows - 1));
  vec4 head = dewData(int(h16.x) + t.y * cols + t.x);
  int n = min(int(head.y), 16), e0 = int(head.x);
  if (n == 0) return g0;
  // When each clump falls (τ), the nearest middle, and the pull of every clump at q (each falling off
  // over its Jeans length): the soft partition's sum for the clumps not yet falling.
  float dmin2 = 1e6, pull = 0.0;
  bool activeFall = false;
  for (int i = 0; i < 16; i++) {
    if (i >= n) break;
    int e = eb + 3 * (e0 + i);
    vec4 A = dewData(e);
    vec2 c = A.xy;
    vec2 dc = (qp - c) / A.z;
    float d2 = dot(dc, dc);
    dmin2 = min(dmin2, d2);
    // Before the earliest possible fall only the nearest distance matters.
    if (gClick < .5 && P < ${f(SPOTS.start - SPOTS.jitter)}) continue;
    if (!activeFall) activeFall = P > (gClick > .5 ? dewClickSpots(dewUp(c / toPlan)) : dewData(e + 1).x);
    pull += exp(-d2 / .3);
  }
  float grow = smoothstep(g0P, g1P, P);
  // Before any of them falls: only the pattern, each point brighter the nearer its clump's middle.
  float M = 1.0 + grow * .45 * (1.6 * exp(-dmin2 / .2) - .5);
  if (!activeFall) return g0 * M;
  vec3 sum = vec3(0.0), glow = vec3(0.0);
  float still = 0.0;
  for (int j = 0; j < 16; j++) {
    if (j >= n) break;
    int e = eb + 3 * (e0 + j);
    vec4 A = dewData(e), T = dewData(e + 1);
    vec2 cc = A.xy;
    // (As the plan's record has it: its Jeans length, when it starts to fall, when it snaps in, its reach.)
    vec4 cl = vec4(A.z, T.xy, A.w);
    if (gClick > .5) { float ts = dewClickSpots(dewUp(cc / toPlan)); cl.z = ts + ${f(CLICK.kappa)} * (cl.z - cl.y); cl.y = ts; }
    // Once the bead has cooled, this site has neither gas nor a visible halo.
    if (P > cl.z + .027) continue;
    vec2 delta = qp - cc;
    float tau = clamp((P - cl.y) / max(cl.z - cl.y, 1e-4), 0.0, 1.0), d = length(delta);
    // Its core's glow as it nears its drop, and the bloom as the drop snaps in.
    float late = smoothstep(.45, .95, tau) * (1.0 - smoothstep(cl.z, cl.z + .012, P)), bloom = dewG(P, cl.z, .007);
    bool falling = tau > 0.0 && tau < 1.0;
    float rd = T.z;
    vec3 col = vec3(0.0);
    if (falling || late > 0.0 || bloom > 1e-6) {
      col = dewData(e + 2).rgb;
      float hot = exp(-d * d / (rd * rd * 5.0)) * late * .5 + exp(-d / (rd * 2.5)) * bloom * .35;
      if (gClick < .5) {
        // As a lens forms it catches the same narrow cross of light as its parent star.
        float glint = 0.0;
        if (bloom > .002) {
          float gain = smoothstep(.36, .94, hash(cc));
          glint = exp(-min(abs(delta.x), abs(delta.y)) / .64 - d / (rd * (1.2 + gain))) * (.09 + .84 * gain * gain);
        }
        // Let the largest knots carry the flashes. Smaller beads stay
        // in the gas with just enough of an edge to follow their fall.
        float mass=smoothstep(2.,7.,rd);
        glow += (col * hot * .37 + mix(col, N_WHITE, .58) * glint * bloom)*(.24+.76*mass);
      } else glow += col * hot;
    }
    // Not yet falling: its cell as it was, so its share of the gas at q is its pull over the sum above.
    if (tau <= 0.0) {
      float dj = d / cl.x, own = exp(-dj * dj / .3) / max(pull, 1e-6);
      if (d <= cl.w * 1.3 && own >= .002) still += own;
      continue;
    }
    // Fallen in: its gas is all in its drop.
    if (!falling) continue;
    // cos²(τπ/4) bounds the current radius from above since β ≥ τπ/4.
    // Reject samples beyond it before solving for the precise free-fall angle.
    float least = rd * 1.1 / cl.x;
    if (d > cl.w * 1.3 * max(.5 + .5 * cos(tau * PI * .5), least) * 1.001 + .01) continue;
    float sc = max(dewFreeFall(tau), least);
    float dp = d / sc, dj = dp / cl.x;
    if (dp > cl.w * 1.3) continue;
    vec2 p = cc + delta / sc;
    // Its share of the gas at p: a soft partition (each clump's pull falling off over its Jeans length),
    // so cells have no hard borders and round off as they fall.
    // (Once the others' pull leaves it under the share it needs, below, the rest need not be added.)
    // (Late in a fall p is far from here, among clumps this tile does not list: what lies past the
    // clump's own Jeans length is theirs.)
    float kept = 1.0 - smoothstep(0.0, .3, tau) * smoothstep(.65, 1.0, dj);
    if (kept < .004) continue;
    float wj = exp(-dj * dj / .3), wsum = wj;
    for (int k = 0; k < 16; k++) {
      if (k >= n || wsum * .002 > wj) break;
      if (k != j) { vec4 o = dewData(eb + 3 * (e0 + k)); vec2 dk = (p - o.xy) / o.z; wsum += exp(-dot(dk, dk) / .3); }
    }
    float own = wj / max(wsum, 1e-6);
    own *= kept;
    if (own < .002) continue;
    // Squeezed, the same light in less room (up to a point), its colours mixing toward its drop's.
    vec3 gp = dewGasAt(p / toPlan, S).rgb;
    float sq = min(1.0 / (sc * sc), 7.0), mixd = smoothstep(.5, .95, tau);
    gp = mix(gp, col * dot(gp, vec3(.3, .5, .2)) * 1.4, mixd * .7);
    if (gClick < .5) {
      // Thin streams threaded through the falling gas. Evaluate the streak
      // upstream so it travels with that gas all the way into the droplet.
      vec2 axis = hash2(cc) - .5;
      axis *= inversesqrt(max(dot(axis, axis), .001));
      float along = dot(delta, axis), across = dot(delta, vec2(-axis.y, axis.x));
      float silk = dewG(across, .35 * along * dj, .7 + 1.7 * sc) * dewG(dj, .41, .27);
      gp *= 1.0 + smoothstep(.06, .54, tau) * (silk * 1.8 - .24);
    }
    sum += gp * own * M * sq * (1.0 - smoothstep(.82, 1.0, tau));
  }
  sum += g0 * M * still;
  return g0 * res + sum * (1.0 - res) + glow;
}
// The fast knots of ejecta overtake the slower plumes. Each has a seed fixed
// in angle and a speed measured against the shell, so reversing a blast
// gathers its light back into the same star. Draw these at display resolution.
vec3 dewKnots(vec2 d, float r, float radius, float seed, vec3 tint) {
  if (r < 3.0 || r > radius * 1.58) return vec3(0.0);
  vec2 v = d / r;
  float sector = fract(atan(d.y, d.x) / TAU + seed) * 128.0;
  vec2 rnd = hash2(vec2(floor(sector), seed * 107.0));
  float across = fract(sector) - .3 - .4 * rnd.x;
  float thin = dewG(across, 0.0, min(.14, 13.0 / r)) + .14 * dewG(across, 0.0, min(.22, 42.0 / r));
  float dist = r / radius;
  float head = .43 + .87 * rnd.y;
  float wake = dewG(dist, head - .026, .043) * .112 + dewG(dist, head, .009);
  float clump = noise(v * 7.0 + seed * 63.0);
  float mask = smoothstep(.09, .32, dist) * smoothstep(4.0, 34.0, r) * clump * clump;
  vec3 plume = mix(tint, SN_GOLD, rnd.y * rnd.y);
  return mask * (plume * wake * thin * 1.29 + tint * dewG(dist, .49, .28) * .066);
}
// What is drawn sharp over the gas (screen px): each supergiant dims
// as its core collapses, then breaks out: a white-hot point swelling into a soft bloom with four
// diffraction spikes (the telescope's, as on Science's stars), fading along the nickel–cobalt light
// curve, warm as it cools. Its total light (out) dims the rest of the scene a little, as an eye adapts.
vec3 dewFlashes(vec2 px, float P, out float glare) {
  vec4 m = dewData(25);
  int n = int(m.x), eb = int(m.y);
  vec2 toPlan = dewData(0).xy / R;
  vec3 c = vec3(0.0);
  glare = 0.0;
  for (int k = 0; k < 7; k++) {
    if (k >= n) break;
    int b = eb + 5 * k;
    vec4 E0 = dewData(b);
    float s = P - E0.z;
    if (s < (k==0 ? -.064 : -.022) || s > .19) continue;
    vec4 E1 = dewData(b + 1);
    vec2 d = px - dewOrigin(R,E0.xy/toPlan,k);
    float r2 = dot(d, d), L = E1.z;
    vec3 tint=mix(SN_BLUE,SN_ICE,.43);
    // Gather the light of the last two jets onto the same hot point.
    if (k==0 && s<.008) {
      float breath=smoothstep(-.064,-.001,s)*(1.-smoothstep(0.,.008,s));
      float r=sqrt(r2), axis=min(abs(d.x),abs(d.y));
      float squeeze=smoothstep(-.026,-.004,s);
      float tremor=sin(s*525.)*sin(s*364.)*(1.-squeeze);
      float glow=exp(-r/(5.+(35.+11.*tremor)*(1.-squeeze)))+.25*exp(-axis/1.14-r/51.);
      float height=min(.415*uSkyStar.w,.307*uSkyStar.z);
      vec2 pole=d/vec2(3.+.048*height,6.+.94*height*(1.-breath));
      c+=tint*.46*exp(-dot(pole,pole))*sin(PI*breath);
      c+=tint*L*breath*((2.6+6.*squeeze)*exp(-r2/mix(48.+11.*tremor,8.,squeeze))+.84*glow);
    }
    if (s < 0.0) continue;
    float Lc=snPower(k)*dewLight(s/snDuration(k))*(1.-smoothstep(.12,.19,s));
    glare+=Lc*L;
    float r = sqrt(r2);
    float star = smoothstep(.012,.089,s);
    vec3 hot = mix(SN_WHITE,mix(vec3(.46,.71,.81),SN_GOLD,.38),star);
    if (r<800.) {
      vec2 ad=abs(d);
      float core=dewG(r,0.,1.9+7.*Lc);
      float bloom=exp(-r/(9.+36.*Lc))+exp(-r/(32.+146.*Lc))*.17;
      float spikes=exp(-min(ad.x,ad.y)/(.52+Lc)-r/(28.+131.*Lc));
      float flare=exp(-ad.y/(1.82+3.44*Lc)-r/(80.+154.*Lc));
      c+=(SN_WHITE*(core*12.+spikes*1.9)+hot*(bloom*2.14+flare*.47))
         *Lc*L*(1.-smoothstep(570.,800.,r));
    }
    if (k==0 || k==2) {
      float age=snAge(k,n,s);
      vec3 front=dewFront(R,vec3(E0.xy/toPlan,E0.z),k,age,P);
      vec2 pos=snTurn(px-front.xy,snPlume(k,age));
      float tail=k==0 ? 1.-smoothstep(-.022,.055,P) : 1.-smoothstep(.10,.19,s);
      c+=dewKnots(pos,length(pos),front.z,E1.w,tint)*L*tail;
    }
  }
  return c;
}

// ---- Science's chrome drops as water (cosmos.js, on a click from Science) ----------------------------
float gDewTan0 = .1;     // a click: tan δ₀, the window onto Racing at this point
float gDewLight = 0.0;   // the light's turn about the view axis
float gDewDawn = 1.0;    // a click: how far day has come to Racing
vec3 gDewTint = vec3(1.0);
vec3 dewJewel(vec3 c) {
  float l = dot(c, vec3(.2126, .7152, .0722));
  vec3 j = mix(vec3(.008, .05, .2), vec3(.03, .55, 1.0), smoothstep(.4, .92, l));
  return mix(j, vec3(.3, 1.0, .82) * 1.25, smoothstep(.86, 1.0, l) * .55);
}
vec3 dewRacing(vec2 p, vec2 S, float lod) {
  vec3 c = dewLinear(textureLod(uTexB, vec2(clamp(p.x / S.x, 0.0, 1.0), 1.0 - clamp(p.y / S.y, 0.0, 1.0)), lod).rgb);
  return mix(dewJewel(c), c * gDewTint, gDewDawn);
}
vec3 dewNight(vec2 p, vec2 S, float lod) {
  return dewLinear(textureLod(uTexA, vec2(clamp(p.x / S.x, 0.0, 1.0), 1.0 - clamp(p.y / S.y, 0.0, 1.0)), lod).rgb);
}
// The light that lights everything wet or cut: a window (four panes) above and to the left, turning
// slowly with the seam, as the drops show it, with a hot point at its middle.
vec3 dewLightDir() { vec3 L = DEW_LIGHT; L.xy = mat2(cos(gDewLight), sin(gDewLight), -sin(gDewLight), cos(gDewLight)) * L.xy; return L; }
vec3 dewWindow(vec3 rf) {
  vec3 L = dewLightDir();
  float c = dot(rf, L);
  if (c < .75) return vec3(0.0);
  vec3 ax = normalize(cross(L, vec3(0.0, 0.0, 1.0)) + vec3(1e-4, 0.0, 0.0)), ay = cross(L, ax);
  vec2 w = vec2(dot(rf, ax), dot(rf, ay)) / c;
  float box = smoothstep(.2, .17, abs(w.x)) * smoothstep(.15, .12, abs(w.y));
  float bars = 1.0 - .85 * max(exp(-abs(w.x) / .009), exp(-abs(w.y) / .009));
  return vec3(1.0, .98, .95) * box * bars * 2.6 + vec3(1.0, .97, .92) * pow(c, 600.0) * 6.0;
}
// The cap normal at a point of a lone metaball (Science's drops): its field is F = z²/d², so the
// point lies s = 1/√F of the way out, along the field's slope.
vec3 dewMetaNormal(vec2 G, float Fd) {
  float s = clamp(inversesqrt(max(Fd, 1e-4)), 0.0, 1.0);
  vec2 g = length(G) > 1e-6 ? -normalize(G) : vec2(0.0);
  float alpha = asin(clamp(s * sin(radians(62.0)), 0.0, 1.0));
  return vec3(g * sin(alpha), cos(alpha));
}
// Science's chrome drops once water (cosmos.js calls this on a click, so it reads only the snapshots).
vec3 dewLensOne(vec3 n, vec2 p, float a, vec2 S) {
  float alpha = acos(clamp(n.z, 0.0, 1.0));
  vec2 dir = length(n.xy) > 1e-5 ? -normalize(n.xy) : vec2(0.0);
  float sa = sin(alpha), sd = clamp(DEW_WATER.g * sin(alpha - asin(sa / DEW_WATER.g)), 0.0, .9995), t = sd / sqrt(1.0 - sd * sd);
  float F = .55 * S.y, lod = clamp(log2(F * .3 / max(a, 1.0) * .6), 0.0, 5.0);
  float w = smoothstep(gDewTan0 * 1.04, gDewTan0 * .96, t);
  vec3 col = mix(w < 1.0 ? dewNight(p + dir * F * .35 * t, S, lod + 1.0) : vec3(0.0), w > 0.0 ? dewRacing(p + dir * F * t, S, lod) : vec3(0.0), w);
  float fr = .02 + .98 * pow(1.0 - n.z, 5.0);
  vec3 rf = reflect(vec3(0.0, 0.0, -1.0), n);
  float sp = max(dot(rf, dewLightDir()), 0.0);
  return col * (1.0 - fr) + vec3(.02, .025, .05) * fr + vec3(1.0, .97, .92) * (pow(sp, 90.0) * 9.0 + pow(sp, 18.0) * .12);
}
vec3 dewDropWater(vec2 G, float Fd, vec2 px) {
  vec3 c = dewLensOne(dewMetaNormal(G, Fd), px, R.y * .06, R);
  c += vec3(.55, .7, .9) * smoothstep(.93, 1.0, inversesqrt(max(Fd, 1e-4))) * .25;
  return dewDisplay(dewCompress(c));
}
// Science's drops (cosmos.js): they settle where the plan has them; the front of cold (from Racing's
// card on the scroll, from the click on a click) frosts each over, and it splits into mirror shards
// (glsl/units.js shards) as the water drops do.
void dewScience(float P, vec2 S, bool click) {
  for (int i = 0; i < 6; i++) {
    vec2 base = dewData(4 + i).xy * S / dewData(0).xy;
    if (click) {
      // (Settling as the light passes; frosting over as the click's cold reaches it; split, gone.)
      float up = dewUp(base), tf = dewClickFreeze(up);
      gDrop[i] = vec4(0.0, 0.0, 1.0 - smoothstep(dewClickEcho(up), dewClickEcho(up) + .1, P), 0.0);
      gDropIce[i] = smoothstep(tf, tf + ${f(CLICK.split)}, P);
      gDropScale[i] = 1.0 - step(tf + ${f(CLICK.split)}, P);
      continue;
    }
    // Let the reflections on the instrument recede into the first light.
    // Nothing in the foreground is used as a planetary silhouette.
    gDropScale[i] = 1.0 - smoothstep(-.18,-.062,P);
  }
}
// The final wash of hoarfrost under the cracks. The travelling split is
// drawn by the shards themselves in units.js, before they start to move.
vec3 dewChromeIce(vec3 face, vec2 px) {
  int i = gIceDrop;
  float prog = gDropIce[i];
  float frost = smoothstep(0.0, .7, prog), flash = dewG(prog,.95,.06) * .25;
  vec3 f = mix(face, face * .75 + vec3(.55, .66, .74) * (.6 + .4 * noise(px * .04 + float(i))) * .35, frost * .5);
  return f + vec3(1.0, .98, .94) * flash * .9;
}

// ---- cold from the card, the vacuum (the scroll; dew-plan.js makeShards) -----------------------------
// Racing's card where the plan has it (plan px), and how far q is from it (0 inside).
float dewCardDist(vec2 qp) { if(dewData(23).w>.5)return length(qp-dewData(24).xy);return trDistance(qp,trFrame(dewData(0).xy,dewData(19),0.0)); }
// When the front from the card reaches q (dew-plan.js freezeTime).
float dewFreezeAt(vec2 qp) {
  vec4 h = dewData(18), g = dewData(22);
  float d = dewCardDist(qp);
  float wave = .6 * sin(qp.x * .0061 + qp.y * .0037) * sin(qp.y * .0053 - qp.x * .0029) + .4 * sin(qp.x * .0113 - qp.y * .0071 + 1.3);
  return g.x + d / h.w + g.y * wave * min(1.0, d / 160.0);
}
// The field at q (bilinear on the plan's grid): the direction of its line, how long its gas takes to
// reach the card, and when q has been emptied.
vec4 dewFieldAt(vec2 qp) {
  vec4 h = dewData(20);
  vec2 g = clamp(qp / h.w, vec2(0.0), vec2(h.y, h.z) - 1.001);
  ivec2 i = ivec2(floor(g));
  vec2 fr = fract(g);
  int cols = int(h.y), o = int(h.x) + i.y * cols + i.x;
  vec4 v = mix(mix(dewData(o), dewData(o + 1), fr.x), mix(dewData(o + cols), dewData(o + cols + 1), fr.x), fr.y);
  v.xy /= max(length(v.xy), 1e-4);
  return v;
}
// The old world drawn in along the field: what is at q now came from upstream along its line, smeared
// along it (line integral convolution, as iron filings show a magnet's field), thinning as the vacuum
// takes it. k: how far it has gone (0 → 1); dir: the line's direction (toward the card), screen px.
vec3 dewDrain(vec2 q, vec2 S, vec2 dir, float k, out vec3 sky) {
  // (On the scroll it begins from the sky as it stands, its stars softening as they are drawn out.)
  float d = 90.0 * k * k, L = 80.0 * k, lod = 3.0 * smoothstep(0.0, .5, k);
  vec3 g = vec3(0.0);
  sky = vec3(0.0);
  for (int j = 0; j < 5; j++) {
    vec2 p = q - dir * (d + L * float(j) / 4.0);
    g += dewGasAt(p, S).rgb;
    sky += textureLod(uTexA, vec2(clamp(p.x / S.x, 0.0, 1.0), 1.0 - clamp(p.y / S.y, 0.0, 1.0)), lod).rgb;
  }
  sky = dewLinear(sky / 5.0);
  return g / 5.0;
}
// Behind the front from the card the sky is colder, a touch bluer; at the front, a delicate line of
// frost, fibrous (hoar frost's needles), catching the light.
vec3 dewColdFront(vec3 col, vec2 qp, float P, float tf) {
  float behind = smoothstep(tf - .002, tf + .025, P);
  col = mix(col, col * vec3(.8, .94, 1.12) + vec3(.003, .008, .016), behind * .65);
  float x = (P - tf) / .0028;
  float fib = noise(qp * .34 + 8.0 * noise(qp * .058));
  float broken = smoothstep(.35, .75, noise(qp * .02 + 7.0));
  col += vec3(.45, .79, 1.0) * exp(-x * x) * fib * broken * .10;
  return col;
}
// Two depths of unresolved stars. Reuse the same source coordinates
// on both sides of the critical curve so arcs appear in conjugate pairs.
vec3 gravityStars(vec2 p, float cell, float exposure) {
  vec2 tile = floor(p/cell);
  vec2 d = fract(p/cell)-.16-.68*hash2(tile);
  vec2 seed = hash2(tile+43.);
  float m = seed.x*seed.x;
  float r2 = dot(d,d)*cell*cell;
  float core = exp(-r2/(.16+.34*m));
  float glow = exp(-r2*.29)*.065*m*m;
  return mix(vec3(.36,.65,1.),vec3(1.,.79,.51),seed.y*seed.y)
       * (core+glow)*exposure*m*m*m;
}
// Unresolved stars behind the ejecta. Integrate a Gaussian core
// over the pixel footprint so that a subpixel transit keeps its flux.
// A few of the brightest stars have a tight diffraction pattern.
vec3 shellStars(vec2 p, float pitch, float size, float seed) {
  vec2 cells=p/pitch;
  vec2 tile=floor(cells)+seed;
  vec2 d=(fract(cells)-.15-.7*hash2(tile))*pitch;
  vec2 rnd=hash2(tile+41.);
  float f=rnd.x*rnd.x*rnd.x;
  float a=size*(.29+.61*f);
  float v=a*a+.21;
  float r2=dot(d,d);
  float mag=.075*f+.76*f*f*f*f;
  float star=exp(-r2/v)*a*a/v+.031*f*exp(-r2/(v*6.));
  if (size>1. && rnd.x>.67) {
    vec2 ray=abs(d);
    star+=.047*exp(-length(d)/(2.6*size))+
          .14*f*exp(-min(ray.x,ray.y)*2.1-max(ray.x,ray.y)/5.);
  }
  return mix(vec3(.55,.79,1.),vec3(1.,.67,.32),rnd.y*rnd.y)*star*mag;
}
vec3 gravitySky(vec2 q, vec2 qp, float P, float transmission) {
  float unit=dewData(23).z;
  vec2 center=dewData(24).xy;
  vec2 p=(qp-center)/unit;
  float travel=acClocks(P).y;
  vec3 ripple=snRipple(p,P,travel);
  p-=ripple.xy;
  float rr=dot(p,p);
  // The Einstein radius grows with the square root of lens strength.
  // Ease that radius itself, softening the deflection through the last
  // visible layers of the sun until the centre is hidden in shadow.
  float lens=smoothstep(.522,.539,P);
  float coreRadius=3.1*(1.-lens);
  float focus=lens*lens*(1.-smoothstep(.66,.79,P))*(1.-smoothstep(49.,196.,rr));
  vec2 source=p*(1.-focus*16.5/(max(rr,.16)+coreRadius*coreRadius));
  // Distant stars have less parallax than the illuminated foreground.
  vec2 u=mix((q-center)/unit-ripple.xy,p,.23+.77*focus)+(source-p);
  // The last wisps keep moving behind the planets as the bright
  // knots settle. Nearer gas circulates faster than the distant stars.
  float drift=travel-acIntegratedRamp(travel,-8.,4.)+2.;
  vec2 s=rot(.52+.070*drift)*source+vec2(.54,.30-.027*travel);
  vec2 haze=s*vec2(.24,.41);
  float gas=fbm3(haze+fbm3(.68*s)*1.35);
  float folds=fbm3(s*1.45+gas*4.6);
  float y=s.y+.127*s.x+1.31*(gas-.44)+.52*(folds-.41);
  float shade=smoothstep(.21,.72,gas+.28*folds);
  float filament=exp(-.40*y*y)*shade*(.23+folds);
  float dark=smoothstep(.51,.53,P)*(1.-smoothstep(.533,.548,P));
  float warmth=smoothstep(.319,.492,P)*(1.-smoothstep(.507,.529,P));
  vec3 ink=vec3(.00091,.00212,.00561)*(.6+.6*gas);
  ink+=vec3(.005,.021,.054)*(filament+.47*gas*gas);
  ink+=vec3(.087,.033,.007)*warmth*shade*(.13+filament)*exp(-rr*.014);
  float reveal=smoothstep(.527,.54,P);
  if(focus*reveal>0.) {
    float core=snLayer(y,.19)+1.28*snLayer(y+.15*folds,.046);
    float knot=snLayer(length(s-vec2(-.28,.46)),.092)+snLayer(length(s-vec2(.72,.023)),.041);
    vec3 tint=mix(vec3(.17,.52,1.),vec3(1.,.54,.21),smoothstep(-.92,.47,s.x));
    ink+=focus*reveal*(tint*shade*exp(-.17*s.x*s.x)*(.034*core+.085*filament)+knot*vec3(.6,.76,1.));
    // One close alignment. Both images of this passing star lengthen
    // into arcs and turn about the centre as the sight line crosses it.
    if(P<.546) {
      vec2 offset=source-vec2(49.*(P-.538),.129);
      float d=dot(offset,offset);
      float star=exp(-d*1600.)+.065*exp(-d*166.);
      float pass=smoothstep(.529,.536,P)*(1.-smoothstep(.539,.546,P));
      ink+=vec3(.61,.80,1.)*star*pass*focus;
    }
  }
  vec2 field = u*unit+vec2(.43,-.20)*travel;
  // Let dark dust silhouettes read against the green and copper
  // filaments before returning to the cold sky of the collapse.
  ink*=mix(vec3(.28,.13,.051),vec3(1.),smoothstep(.26,.432,P));
  // Most of the distant points lie behind both walls of the shell.
  // Larger, closer stars pass across its face as the cloud expands.
  float depth=1.-smoothstep(.159,.259,P);
  vec2 offset=vec2(.73,-.32)*travel;
  float through=mix(1.,transmission,depth);
  ink=(ink+gravityStars(field,11.,.17))*through;
  ink+=gravityStars(rot(.026*drift)*field+94.+offset*.25,34.,.90);
  if (P<.473) {
    // The turbulent filaments obscure most of the fine star field.
    // Dark gaps open sight lines through to a much deeper layer.
    float light=(1.-smoothstep(.237,.473,P))*(.26+.74*smoothstep(.32,.59,gas));
    vec3 dust=shellStars(field,7.13,.55,51.)+.61*shellStars(field+8.,14.4,.89,31.);
    ink+=dust*light*through*(1.-.37*depth);
    vec3 nearStars=shellStars(field+offset,87.3,1.86,60.);
    ink*=transmission;
    ink+=nearStars*mix(2.64*light,2.15+1.7*light,depth)*mix(transmission,1.,depth);
  } else {
    ink*=transmission;
  }
  if(P>SN_LOOSE && P<SN_SPENT) ink+=snCirrus(p,P,travel);
  return ink*(1.-.49*dark)*(1.+ripple.z);
}
// The scroll begins on the live Science sky. Its giants seed the nebulae.
// The falling worlds, shards and ring are instanced over this background.
vec4 dewScroll(vec2 q, vec2 px, vec2 S, float P) {
  float first=dewData(int(dewData(25).y)).z;
  if (P < first - .064) return vec4(sceneCosmos(px), 1.0);
  bool orbit=dewData(23).w>.5;
  if(!orbit||P<${f(WORLDS.until)}){
    if(orbit)gChrome=.1*(1.-smoothstep(-.19,-.062,P));else gChrome=mix(.1,1.,smoothstep(.158,.468,P));
    gHorizon=smoothstep(.241,.421,P)*(1.-smoothstep(.422,.544,P));
    dewGiantsGone(P);dewScience(P, S, false);
  }
  vec2 toPlan = dewData(0).xy / S, qp = q * toPlan;
  if (orbit && P>.667 && P<1.02) qp = gravityRay(qp,gravityCamera(P));
  // The latest orbital drain ends by .75. Skip the entire freeze grid during
  // the long disc, lane and stadium shots.
  bool drained=orbit && P>=.76;
  float tf = !drained && P > ${f(FREEZE.f0)} - .02 ? dewFreezeAt(qp) : 9.0;
  vec4 fd = tf < 8.0 ? dewFieldAt(qp) : vec4(0.0, 0.0, 0.0, 9.0);
  float te = drained ? .65 : fd.w + .03 * (noise(qp * .006 + 5.0) - .5);
  // (The card's own glass stays dark until its shards' light fills it.)

  float open = smoothstep(te - .02, te + .035, P);
  vec3 col = vec3(0.0);
  float transmission=1.;
  if (open < 1.0 && (!orbit || P < .469)) {
    float veil = smoothstep(.48, .545, P);
    vec3 sci = vec3(0.0);
    vec4 ga = dewGasAt(qp/toPlan, S);
    float burst=smoothstep(first-.021,first+.057,P);
    // Once the last shock has crossed it, the Science sky is carried
    // by the remnant atlas. Release its full-resolution draw before
    // the first circumplanetary dust starts to gather.
    float skyDepth=orbit ? 1.-smoothstep(.118,.181,P) : 0.;
    vec2 ray=px, material=vec2(0.);
    float pull=0., pitch=0.;
    if(orbit && P>SN_DRIFT) {
      vec3 star=snGravity(dewData(0).xy,P);
      vec2 motion=snMotion(P);
      material=snMaterial((qp-star.xy)/star.z,motion);
      ray=snSource(material,star)/toPlan;
      pitch=star.z/acNear(vec2(0.),P);
      pull=motion.x;
    }
    vec3 gas;
    if (P > tf) {
      // Drawn in along the field.
      float k = smoothstep(tf, fd.w, P);
      vec3 sky;
      gas = dewDrain(q, S, fd.xy / toPlan * toPlan.y, k, sky) * mix(1.0, ${f(SPOTS.residual)}, smoothstep(0.0, .35, k)) * (1.0 - k * k);
      sci = sky * (1.0 - ga.a * .75) * (1.0 - .6 * k * k);
    } else {
      if (veil < 1.0 && (!orbit || burst<1.)) sci = sceneCosmos(px);
      if (veil > 0.0) sci = mix(sci, textureLod(uTexA, vec2(q.x / S.x, 1.0 - q.y / S.y), 0.0).rgb, veil);
      // Daylight is scattered on this side of the emerging cloud.
      // Only the night sky behind it can be occulted by the shock.
      sci = dewLinear(sci) * (1.0 - ga.a * .75 * (orbit ? uNight : 1.));
      gas = ga.rgb;
    }
    // Follow the original night sky through the blast. Keep the
    // unspent stars and the warm core visible in the gaps.
    if(orbit && skyDepth<=0.) {
      sci=vec3(0.);
    } else if(orbit && burst>0.) {
      vec3 bg=cosmosSky(ray);
      vec3 stars=cosmosStars(px)+cosmosGiants(ray);
      vec3 night=mix(bg,vec3(dot(bg,vec3(.24,.59,.17))),.33);
      vec3 sky=dewLinear(night*.50+stars*.79)*skyDepth;
      float twilight=burst*(1.+(1.-uNight)*(1.-burst));
      sci=mix(sci,sky*(1.-.91*ga.a),twilight);
      gas*=.43+.57*smoothstep(first,first+.034,P);
      transmission=1.-.88*ga.a;
    } else if(!orbit && burst>0.) {
      vec3 sky=mix(sci*vec3(.00055,.00078,.00076),sci*.085,uNight);
      sky+=vec3(.00035,.00052,.00049)*(1.-.65*ga.a);
      sci=mix(sci,sky,burst);
    }
    if(orbit && P>.142) {
      vec4 dust=snDust(material,pull,P,pitch)*smoothstep(.142,.253,P);
      gas=gas*(1.-.964*dust.a)+dust.rgb;
      float cover=1.-(1.-ga.a)*(1.-dust.a);
      transmission=1.-.88*cover;
      sci*=1.-.92*dust.a;
    }
    sci+=gas;

    if (P < ${f(SN.end + .19)}) {
      float glare;
      vec3 fl=dewFlashes(ray,P,glare);
      sci=sci/(1.+.3*glare)+fl*(1.-.57*skyDepth*ga.a);
    }
    if(orbit){
      // Rack the exposure onto a raking band of gas at the inclination
      // of the future disc. The cold front restores full contrast.
      vec2 v=(qp-dewData(24).xy)/dewData(0).xy;
      float lat=v.y+.36*v.x;
      float focus=exp(-12.*lat*lat-2.8*v.x*v.x);
      float shade=smoothstep(.05,.31,P)*(1.-smoothstep(.59,.71,P));
      sci*=mix(1.,.30+.74*focus,shade);
      float shoulder=1.3-.64*smoothstep(.183,.276,P);
      sci/=1.+shade*shoulder*max(max(sci.x,sci.y),sci.z);
    }
    // As the dust settles on the worlds, let transparent gaps
    // show the same deep star field that continues through collapse.
    col = sci;
  }
  if (open > 0.0) {
    // Leave the remaining Science stars in the distance. Delay the glacier's
    // two caustic fields and ice detail until daylight makes them visible.
    vec2 wh=dewData(0).xy;
    vec3 frame=trFrame(wh,dewData(19),P);
    vec2 dc=qp-frame.xy;
    float far=length(dc)/length(wh);
    float td=1.05+.078*far;
    float day=smoothstep(td-.018,td+.041,P);
    vec3 world=vec3(0.0);
    if(day<1.0){
      float haze=fbm3(qp*.0036+vec2(.0,T*.011));
      float lift=smoothstep(.96,1.076,P);
      vec3 night=vec3(.00062,.00115,.0033)+vec3(.002,.004,.009)*haze*haze;
      vec2 uv=vec2(q.x/S.x,1.0-q.y/S.y);
      vec3 stars=max(textureLod(uTexA,uv,0.0).rgb-.77,0.0);
      night*=.52;
      night+=stars*stars*mix(vec3(.057,.089,.145),vec3(.105),uNight)*(1.0-lift);
      // Soft light above the emitting plane, then a larger echo of the
      // original supernova shell spreading across the Racing background.
      vec2 v=vec2(dot(dc,trRotate(vec2(1,0))),dot(dc,trRotate(vec2(0,1))))/frame.z;
      float glow=exp(-4.3*abs(v.y)-1.9*abs(v.x))*(.34+haze);
      vec3 heat=mix(vec3(.148,.089,.049),vec3(.114,.039,.012),uNight);
      night+=mix(vec3(.036,.008,.002),heat,lift)*glow;
      night+=vec3(.022,.041,.066)*lift*exp(-far*1.5);
      float curl=noise(qp*.008+7.0);
      night+=vec3(.23,.57,.95)*dewG(P,te+.006,.009)*.028*(.23+curl);
      if(uNight<1.0){
        // By day the sky warms from the disc as it cools into lanes: gold along
        // its plane, rose above that, and morning blue left overhead until last.
        // (Measured against the screen's corner, so a tall one is lit as fully as a wide one.)
        float corner=length(wh*vec2(.31,.675))/frame.z;
        float reach=min(length(vec2(v.x*.62,v.y*1.35))*min(1.0,.68/corner)+.10*(haze-.5),1.0);
        float rise=smoothstep(.895+.16*reach,1.03+.07*reach,P);
        float high=1.0-smoothstep(-.52,.10,v.y*min(1.0,.68/corner)+.10*(curl-.5));
        vec3 morning=mix(vec3(1.0,.66,.29),vec3(.88,.47,.27),smoothstep(.10,.40,reach));
        morning=mix(morning,vec3(.17,.31,.60),smoothstep(.20,.60,reach)*(.40+.60*high));
        morning*=.36+.64*smoothstep(.95,1.075,P);
        night=mix(night,morning,rise*(1.0-uNight));
      }
      world=night*(1.0-day);
    }
    if(day>0.0){
      gCardMix=0.0;
      vec3 ice=dewLinear(sceneGlacier(px));
      vec3 gold=ice*vec3(.70,.575,.455)+mix(vec3(.128,.066,.018),vec3(.042,.015,.003),uNight);
      float sky=smoothstep(td+.017,td+.062,P);
      world+=day*mix(gold,ice,sky);
      vec2 dir=dc/max(1.0,length(dc));
      float ray=.38+.62*noise(dir*51.0+P*4.0)*noise(dir*13.0);
      world+=vec3(1.0,.70,.37)*(.084*dewG(P,td,.004)*ray+.07*dewG(P,td+.006,.014));
    }
    col=mix(col,world,open);
  }
  if(orbit){
    float stars=smoothstep(first-.009,first+.062,P)*(1.-smoothstep(.86,1.018,P));
    if(stars>0.) col+=gravitySky(q*toPlan,qp,P,transmission)*stars;
    return vec4(acSurface(dewDisplay(col),qp,P),1.0);
  }
  vec3 frame=trFrame(dewData(0).xy,dewData(19),P);
  vec2 tp=trLocal(qp,frame);
  float r=trRadius(tp),phase=trShapePhase(tp,TR_A,max(r,TR_IN));
  vec4 fh=dewData(21);
  int lane=int(clamp(floor((r-TR_IN)/TR_LANE),0.0,7.0));
  float land=dewData(int(fh.x)+lane*int(fh.y)+int(phase*(fh.y-1.0))).x;
  float material=smoothstep(.76,1.14,P);
  float energy=smoothstep(.65,.84,P)*(1.0-smoothstep(1.05,1.14,P));
  material=max(material,smoothstep(land-.01,land+.018,P));
  return vec4(trSurface(dewDisplay(col),qp,frame,smoothstep(.48,.56,P),material,energy),1.0);
}
// A click into Racing (dew-plan.js CLICK): the scroll's story about the click. A star dies at the click:
// its core beats and collapses, then breaks out (the flash, over the old page); its light races out as a
// thin ring, and behind it the remnants' gas over Science's sky is lit, covering the page, brightest
// just after the light passes. Gravity's spots gather the gas into drops, nearest the click first, as the
// stars condense into beads (glsl/units.js). The cold spreads out from the click as a ring of frost; the
// click draws everything in along its field (a point sink: the old world drains in, line integral
// convolution, the shards fly in along r = r₀√(1 − t/T)), and where everything has gone Racing shows,
// at night. The light gathers at the click, a new star. Once the page has changed (P .84) it goes out as
// a ring of dawn, the new page behind it (clearStart: scene.js's DOM aperture follows it).
// Premultiplied linear light, and alpha.
vec4 dewClick(vec2 q, vec2 px, vec2 S, float P) {
  gClick = 1.0;
  vec2 O = uPoint, dv = q - O, ad = abs(dv);
  float up = dewUp(q), d = length(dv);
  float te = dewClickEcho(up), tf = dewClickFreeze(up), to = dewClickOpen(up);
  // The star at the click: its beat, then its breakout, its light racing out as a ring.
  float s = P + .2;
  vec3 flash = vec3(0.0);
  if (s < .14) {
    float Lc = dewLight((s - .02) * .35), beat = (.5 + .5 * sin(TAU * s * (30.0 + 500.0 * s))) * smoothstep(0.0, .006, s) * (1.0 - smoothstep(.014, .02, s));
    vec3 hot = mix(vec3(.84, .9, 1.0), vec3(1.0, .93, .82), smoothstep(.0, .05, s));
    flash = hot * (exp(-d * d / (2.0 * pow(2.0 + 5.0 * Lc, 2.0))) * 2.0 + exp(-d / (14.0 + 50.0 * Lc)) * .55
      + (exp(-ad.y / .8) * exp(-ad.x / (40.0 + 180.0 * Lc)) + exp(-ad.x / .8) * exp(-ad.y / (40.0 + 180.0 * Lc))) * .5) * Lc
      + vec3(1.0, .85, .7) * exp(-d * d / 30.0) * beat * .9;
  }
  flash += vec3(.75, .88, 1.0) * (exp(-pow((P - te + .004) / .005, 2.0)) * .9 + exp(-pow((P - te + .01) / .015, 2.0)) * .12) * step(P, .3);
  float cover = smoothstep(te - .002, te + .02, P), open = smoothstep(to - .012, to + .02, P);
  vec3 col = vec3(0.0);
  if (cover > 0.0 && open < 1.0) {
    // Science's sky behind the light (its giants long gone, its stars condensing as their beads do
    // here, its chrome drops frosting as the cold reaches them), the remnants' gas lit.
    gSkyP = ${f(SKY.c0)} + (P - dewClickSpots(up) - .03) / ${f(CLICK.bead)};
    for (int k = 0; k < GIANT_N; k++) gGiantGone[k] = 1.0;
    dewScience(P, S, true);
    vec3 sky = dewLinear(sceneCosmos(px));
    vec4 ga = dewGasAt(q, S);
    vec3 gas;
    if (P > tf) {
      // Drawn into the click.
      float k = smoothstep(tf, to, P), dd = 6.0 + 90.0 * k * k, L = 10.0 + 70.0 * k;
      vec2 dir = d > 1.0 ? -dv / d : vec2(0.0);
      gas = vec3(0.0);
      for (int j = 0; j < 5; j++) gas += dewGasAt(q - dir * (dd + L * float(j) / 4.0), S).rgb;
      gas *= .2 * ${f(SPOTS.residual)} * (1.0 - k * k);
      sky *= 1.0 - .7 * k;
    } else gas = dewSpots(q, S, P, ga.rgb);
    col = sky * (1.0 - ga.a * .75) + gas * (1.0 + 1.4 * exp(-max(P - te, 0.0) / .03));
    col = dewColdFront(col, q, P, tf);
  }
  if (open > 0.0) col = mix(col, dewLinear(sceneGlacier(px)) * vec3(.07, .15, .27) + vec3(.002, .006, .016), open);
  // The light gathered at the click, a new star, its rays turning; let go as the page changes.
  float th = atan(dv.y, dv.x);
  float gather = smoothstep(.38, .82, P), rel = smoothstep(.84, .9, P);
  float rays = .55 + .45 * noise(vec2(th * 9.0, P * 3.0)) * noise(vec2(th * 23.0, 7.0));
  col += mix(${v3(C.gold)}, vec3(1.0, .96, .9), .55) * (exp(-d / (5.0 + 20.0 * gather)) * 1.6 + exp(-d / (40.0 + 130.0 * gather)) * .22 * rays) * gather * (1.0 - rel);
  // After the change: the light out as a ring of dawn, the new page behind it.
  float cs = dewClearStart(q), clear = P >= .84 ? smoothstep(cs, cs + .08, P) : 0.0;
  col += vec3(1.0, .85, .6) * (exp(-pow((P - cs - .022) / .007, 2.0)) * .8 * rays + exp(-pow((P - cs - .03) / .02, 2.0)) * .12) * step(.84, P);
  float a = cover * (1.0 - clear);
  return vec4(col * a + flash * (1.0 - .6 * cover), a);
}
vec4 dewMaterial(vec2 q, vec2 px, vec2 S, float P, bool click, bool reveal) {
  if (P <= -.2) return click ? vec4(0.0) : vec4(sceneCosmos(px), 1.0);
  if (click && P >= 1.12) return vec4(0.0);
  // (Science's stars stay in the sky until it is drawn away; only a click condenses them.)
  // (A branch, not min(): the same value, but Apple's compiler makes the whole ground a quarter slower with min.)
  if (!click) { gTracked = 1.0 - smoothstep(.10, .24, P); gSkyP = P; if (P > ${f(SKY.c0 - 0.025)}) gSkyP = ${f(SKY.c0 - 0.025)}; }
  // The scroll's end: Racing, its track in place (the band's own world draws the same).
  if (!click && P >= 1.18) { gCardMix = 1.0; return vec4(sceneGlacier(px), 1.0); }
  if (uIceReady < .5) {
    float clear = dewClear(q, P, click);
    if (click) { float f = smoothstep(-.2, .72, P) * (1.0 - clear); return vec4(dewDisplay(DEW_FROST * .55) * f, f); }
    return vec4(mix(sceneCosmos(px), sceneGlacier(px), smoothstep(-.2, 1.12, P)), 1.0);
  }
  if (!click) return dewScroll(q, px, S, P);
  vec4 o = dewClick(q, px, S, P);
  // (Premultiplied: shown in display light, kept premultiplied.)
  return vec4(dewDisplay(o.rgb / max(o.a, 1e-4)) * o.a + (o.a <= 0.0 ? dewDisplay(o.rgb) : vec3(0.0)), o.a);
}
`;
