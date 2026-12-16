// A year between the Notch and the Twins. All the fronts move with the flight, including the gust
// and the shadows. Holding, seeking or retracing the route doesn't advance a second weather clock.
const changes = [
  [.452, .544],   // the first snow works down through the firs
  [.55, .662],    // snowmelt, starting low
  [.563, .671],   // leaves open behind the thaw
  [.645, .699],   // canopy deepens to full summer before the climb
];

export function seasonAt(P) {
  const [freeze, thaw, leaf, summer] = changes.map(([a, b]) => {
    const t = Math.max(0, Math.min(1, (P - a) / (b - a)));
    return t * t * (3 - 2 * t);
  });
  return { freeze, thaw, leaf, summer };
}

export const WEATHER_GLSL = /* glsl */ `
float pkP, pkFreeze, pkThaw, pkLeafOut, pkSummer, pkWinter, pkSpring, pkAir, pkSnowline;
vec3 PK_SUN, pkDay, pkAmbient, pkMist;
void pkWeather(float P) {
  pkP = P;
  vec4 phase = smoothstep(vec4(${changes.map(c => c[0]).join(', ')}),
                         vec4(${changes.map(c => c[1]).join(', ')}), vec4(P));
  pkFreeze = phase.x; pkThaw = phase.y; pkLeafOut = phase.z; pkSummer = phase.w;
  pkWinter = pkFreeze * (1.0 - pkThaw);
  pkSpring = pkThaw * (1.0 - pkSummer);
  pkAir = smoothstep(.265, .393, P) * (1.0 - smoothstep(.79, .922, P));

  // Elevation in feet. Spend most of the descent on the shoulder in front of the
  // camera. The valleys fill last, then clear well before the high cirques do.
  pkSnowline = 5500. - 3000. * pkFreeze - 3200. * smoothstep(.508, .55, P)
             + 5100. * pkThaw + 3550. * pkSummer * pkSummer;

  // The light on the canvas turns into amber sidelight along Lincoln. The sky lights the blue
  // sides of the snow cornices. A higher, warmer sun clears the valley in the last leg.
  float az = mix(2.3562, 2.04, smoothstep(.13, .38, P)) + 1.5 * smoothstep(.405, .76, P)
           + .97 * smoothstep(.557, .708, P);
  float el = mix(.625, .235, smoothstep(.19, .425, P)) + .195 * pkFreeze
           + .29 * pkThaw - .34 * smoothstep(.747, 1.0, P);
  PK_SUN = vec3(cos(el) * cos(az), sin(el), cos(el) * sin(az));
  pkDay = mix(vec3(2.35, 1.47, .73), vec3(1.32, 1.35, 1.49), pkFreeze);
  pkDay = mix(pkDay, vec3(2.04, 1.87, 1.4), pkThaw);
  pkDay += vec3(.35, .09, .06) * pkSpring + vec3(.47, .19, .11) * pkSummer;
  pkDay = mix(pkDay, vec3(2.1, 1.53, .94), smoothstep(.76, .96, P));
  pkAmbient = mix(vec3(.25, .29, .42), vec3(.19, .28, .47), pkWinter);
  pkAmbient = mix(pkAmbient, vec3(.245, .254, .415), pkThaw);
  pkAmbient = mix(pkAmbient, vec3(.181, .226, .357), pkSummer);
  pkMist = mix(vec3(.72, .61, .53), vec3(.34, .49, .76), pkFreeze);
  pkMist = mix(pkMist, vec3(.536, .472, .654), pkThaw);
  pkMist = mix(pkMist, vec3(.34, .482, .656), pkSummer);
}

vec3 pkHorizon(vec3 rd) {
  float facing = max(0.0, dot(rd, PK_SUN));
  vec3 light = mix(vec3(1.25, .75, .34), vec3(.85, .91, .99), pkFreeze);
  return pkMist + light * (.17 - .14 * pkWinter - .105 * pkSummer + .66 * pow(facing, 4.0))
       + vec3(.36, .168, .064) * pkSpring;
}

// Two different cloud decks. Their perspective converges toward the horizon. Sample the same
// periodic turbulence as the land at kilometre scales, with a slant through the lower bank to
// find the sunlit fringes of the cloud and the cooler undersides.
vec2 pkWind() { return (pkP - .42) * vec2(31., 13.); }
float pkVapour(vec2 uv) { return textureLod(uTerrainDetail, uv, .6).g; }
float pkDeck(vec2 xy) {
  vec2 p = (xy - pkWind()) / vec2(52., 34.);
  return pkVapour(p) + .41 * pkVapour(OCT * p + .37) + .19 * pkVapour(p * 5.2);
}
// Summer towers beyond the Presidentials. The broad bases sit at a common
// height. Sample up and toward the sun to model light on the smaller billows.
float pkBillows(vec2 p, vec2 wind) {
  float top = max(1.68 - length(p - vec2(.53, .91)), 1.22 - length(p + vec2(1.22, -.52)));
  float base = 1.01 - length(p * vec2(.31, 1.) - vec2(.0, .11));
  vec2 v = p - wind;
  float curl = pkVapour(v / 13.) + .48 * pkVapour(v / 5.3) + .21 * pkVapour(v / 1.84);
  return min(max(base, top) + .91 * curl, p.y + .28 * curl);
}
vec3 pkCumulus(vec3 sky, vec3 rd, vec3 origin) {
  vec2 axis = vec2(.9563, .2924), right = vec2(axis.y, -axis.x);
  float face = dot(rd.xz, axis);
  if (face < .35) return sky;
  vec2 delta = origin.xz - vec2(39.95, 38.4);
  float depth = (17. - dot(delta, axis)) / face;
  vec2 p = vec2(dot(delta + depth * rd.xz, right), origin.y + depth * rd.y - 2.62);
  p.x += (pkP - .72) * 13.;
  if (p.y < -.45 || p.y > 4.) return sky;
  // A lower bank off the left shoulder breaks up before the taller updraft.
  bool left = p.x < -1.;
  vec2 q = left ? vec2(-p.x - 7.8, p.y + .26) * vec2(.87, 1.65) : p - vec2(3.54, .0);
  q.y /= .38 + .62 * pkSummer;
  vec2 wind = vec2(.7, 2.1) * (pkP - .72) + (left ? vec2(4., 7.) : vec2(.0));
  float mass = pkBillows(q, wind);
  if (mass < -.19) return sky;
  float sun = pkBillows(q + vec2(left ? -.18 : .18, .22), wind);
  float rim = smoothstep(-.14, .48, mass - sun);
  float lit = smoothstep(.02, 2.1, q.y + .89 * rim - .54 * mass);
  // A second layer of rounded lobes within the broad white tower.
  float billow = pkVapour((q-wind)/8.)+.32*pkVapour((q-wind)/2.);
  lit = clamp(lit+.34*billow-.11*mass,.0,1.);
  vec3 cloud = mix(vec3(.185, .251, .391), vec3(1.44, 1.42, 1.355), lit);
  cloud += vec3(.82, .81, .724) * rim * smoothstep(.0, .65, q.y);
  float opacity = smoothstep(-.19, .245, mass) * (1. - smoothstep(3.22, 4.43, abs(q.x)));
  return mix(sky, cloud, opacity * (left ? .76 : .92) * pkSummer);
}
vec3 pkSky(vec3 rd, vec3 origin) {
  float h = max(rd.y, 0.), s = max(0., dot(rd, PK_SUN));
  vec3 horizon = pkHorizon(rd);
  vec3 zenith = mix(vec3(.039, .135, .34), vec3(.035, .078, .155), pkWinter);
  zenith = mix(zenith, vec3(.058, .179, .41), pkThaw);
  zenith = mix(zenith, vec3(.026, .113, .271), pkSummer);
  vec3 sky = mix(horizon, zenith, 1.0 - exp(-(7.65 + 6.8 * pkSummer) * h));
  if (h > .004) {
    vec2 plane = rd.xz / (h + .042);
    // The flight passes beneath the lower deck. Reflections see that same bank
    // from the surface of the lake, with the high cirrus much farther away.
    vec2 cloud = plane * 2.5 + origin.xz;
    float high = pkVapour(plane * vec2(.067, .145) - pkWind() * .019);
    cloud += vec2(high, pkVapour(plane * .043)) * .49;
    sky += vec3(.54, .56, .62) * smoothstep(.07, .52, high) * smoothstep(.0, .22, h) * (1. - .63 * pkWinter - .94 * pkSummer);
    float n = pkDeck(cloud);
    float cover = .19 - .42 * pkWinter - .105 * pkSpring + .058 * pkSummer;
    float c = smoothstep(cover - .09, cover + .165, n);
    float sunward = pkDeck(cloud + PK_SUN.xz * .38);
    float rim = smoothstep(-.06, .32, n - sunward);
    vec3 pearl = mix(vec3(1.14, .83, .57), vec3(.98, 1., 1.1), pkFreeze);
    pearl += vec3(.54, .1, .045) * pkSpring;
    vec3 shade = mix(vec3(.48, .45, .49), vec3(.27, .37, .52), pkFreeze);
    shade *= 1. - .42 * pkWinter;
    vec3 bank = mix(shade, pearl, clamp(.72 + .63 * rim - .88 * n - .49 * pkWinter, .08, 1.0));
    bank += pearl * (.32 + .7 * pow(s, 6.0)) * rim;
    sky = mix(sky, bank, c * smoothstep(.012, .095, h) * (.89 - .72 * pkSummer));
    if (pkSummer > .0) sky = pkCumulus(sky, rd, origin);
    sky += vec3(1.0, .75, .48) * (pow(s, 21.0) * .65 + pow(s, 870.0) * 4.0) * (1.0 - c * .82);
  }
  return sky;
}

// A pair of hawks banking above the summer ridge. The nearer bird crosses
// the frame first. A few beats of the wings give way to a long glide.
vec3 pkSoar(vec3 sky, vec3 rd, float focal) {
  if (pkP <= .672 || pkP >= .786 || rd.y < .025 || rd.y > .22) return sky;
  vec2 sight = vec2(dot(rd.xz, vec2(.2924, -.9563)), rd.y);
  for (int i = 0; i < 2; i++) {
    float bird = float(i), u = (pkP - .672) / .114;
    float arc = sin(3.14159 * u);
    float pass = arc * arc;
    vec2 pos = vec2(.63 * u - .335 - .087 * bird, .067 + .055 * arc + .046 * bird);
    float span = (.011 + .022 * pass) * (1. - .41 * bird);
    vec2 p = (sight - pos) / span;
    if (dot(p, p) > 1.25) continue;
    float bank = .58 * sin(5.6 * u + 1.1 * bird);
    p = rot(-bank) * p;
    float beat = sin(u * 36. + bird * 3.8) * (1. - smoothstep(.14, .48, u));
    float x = abs(p.x), hand = smoothstep(.52, 1., x);
    float bow = x * (.41 + .33 * beat) - x * x * .31 + hand * (.12 * beat - .04);
    float width = (.081 + .025 * sin(x * 5.)) * (1. - .27 * hand);
    float wing = max(abs(p.y - bow) - width, x - .939 + .067 * sin(68. * p.y));
    float body = length(p * vec2(1., .48)) - .084;
    float head = length(p - vec2(.024, .133)) - .054;
    vec2 tail = rot(.31 * bank) * p;
    float fan = max(length(tail) - .286 + .011 * sin(95. * tail.x), abs(tail.x) + .37 * tail.y - .014);
    float edge = .77 / (R.y * focal * span);
    float mask = 1. - smoothstep(-edge, edge, min(min(wing, fan), min(body, head)));
    vec3 feathers = mix(vec3(.012, .014, .021), vec3(.14, .068, .029), smoothstep(.01, .12, p.y - bow));
    sky = mix(sky, feathers, mask * smoothstep(.0, .57, arc) * (.96 - .17 * bird));
  }
  return sky;
}

// A moving shadow line crosses the ridge before the snowfall. By summer the sun breaks through
// the last gap in the clouds, first on the near shoulder, then across the valley.
float pkCloud(vec2 xz) {
  float cloud = pkVapour((xz - pkWind()) / vec2(87., 63.));
  float front = dot(xz, vec2(.76, .65)) - 38.0 - (pkP - .502) * 109.;
  float shade = exp(-front * front / 6.) * smoothstep(.46, .51, pkP) * (1. - smoothstep(.535, .595, pkP));
  float cover = smoothstep(-.12, .36, cloud) * (.65 + .14 * pkWinter);
  if (pkSummer > 0.) {
    float shadow = pkDeck(xz + PK_SUN.xz * 2.6);
    cover = mix(cover, .86 * smoothstep(.025, .365, shadow), pkSummer);
  }
  float frontEdge = 36. + (pkP - .667) * 186.;
  float opening = smoothstep(frontEdge - 3., frontEdge + 2., xz.x + cloud * 4.);
  return clamp(cover + .68 * shade + .57 * opening * pkSummer, 0., 1.);
}

// Integral of density exp(-k*y) along the actual ray, finite even looking down from the map.
// The horizontal limit avoids dividing by a vanishing difference of endpoint heights.
float pkDensity(float y0, float y1, float t) {
  float d = .59 * (y1 - y0);
  return abs(d) < .001 ? t * exp(-.295 * (y0 + y1))
                       : t * (exp(-.59 * y0) - exp(-.59 * y1)) / d;
}
vec3 pkAtmosphere(vec3 col, vec3 ro, vec3 rd, vec3 p, float t) {
  if (pkAir <= .0) return col;
  float fog = pkDensity(ro.y, p.y, t) * (.052 + .021 * pkWinter + .004 * pkSpring + .016 * pkSummer);
  float valley = 1.0 - smoothstep(.47, 1.54, p.y + .18 * pkVapour(p.xz / 28.0));
  float wisps = pkVapour(p.xz / vec2(78., 28.) - pkWind() * .021);
  fog += valley * (.16 + .62 * pkSpring - .016 * pkSummer) * smoothstep(-.31, .38, wisps) * smoothstep(.45, 3.8, t);
  // Scattering in slanting curtains of light. Project to a common cloud base from three depths.
  vec3 air = mix(pkMist * vec3(.38, .62, .91), pkHorizon(rd), smoothstep(4., 41., t));
  if (t > 1. && pkP < .83) {
    vec2 s = PK_SUN.xz / PK_SUN.y;
    vec2 a = ro.xz + s * (3.4 - ro.y) - pkWind();
    vec2 b = (rd.xz - rd.y * s) * min(11., t);
    float rays = pkVapour((a + b * .25) / 27.) + pkVapour((a + b * .53) / 27.) + pkVapour((a + b * .79) / 27.);
    air += vec3(1.15, .92, .54) * smoothstep(.17, .92, rays) * smoothstep(1., 5., t)
         * (1. - .76 * pkSpring * smoothstep(1.05, 1.94, p.y))
         * (1. - smoothstep(.77, .83, pkP)) * (1. - .7 * pkWinter - .61 * pkSummer);
    air += vec3(.66, .23, .05) * (1. - pkFreeze) * valley;
  }
  return mix(col, air, pkAir * (1.0 - exp(-fog)));
}

// A crosswind carries the last maples up over the ridge. The first snow falls
// through them. Two depths give the nearby flakes more parallax than the far ones.
vec3 pkGust(vec3 col, vec2 uv, float focal, float t) {
  float flurry = smoothstep(.473, .526, pkP) * (1. - smoothstep(.555, .602, pkP));
  if (flurry > 0.) {
    float clock = pkP - .5;
    vec2 drift = vec2(3.5, -3.8) * clock + vec2(.022 * sin(clock * 59.), 0.);
    for (int k = 0; k < 2; k++) {
      float depth = k == 0 ? 1.68 : 1.;
      vec2 q = (uv / focal * depth - drift) * 20.;
      vec2 r = hash2(floor(q) + depth * 37.);
      vec2 d = fract(q) - .2 - .6 * r;
      if (dot(d, d) > .038 || r.y > .54) continue;
      d.x += .05 * sin(clock * 117. + 15. * r.y);
      float radius = .014 + .047 * r.y + .017 * r.x * r.x;
      vec2 streak = vec2(d.x - d.y, d.x + d.y) * vec2(.43, .78) / radius;
      col += vec3(.8, .9, 1.) * flurry * exp(-dot(streak, streak) * 1.6) * (.21 + .63 * r.x);
    }
  }

  // In spring a much lighter gust carries a few translucent petals past the lens.
  bool blossom = pkP > .56;
  float gust = blossom ? smoothstep(.61, .637, pkP) * (1. - smoothstep(.658, .69, pkP))
                       : smoothstep(.397, .43, pkP) * (1. - smoothstep(.47, .512, pkP));
  if (gust <= .0) return col;
  float clock = pkP - (blossom ? .631 : .415);
  float freq = blossom ? 4.4 : 2.36;
  vec2 wind = blossom ? vec2(5.3, 1.65) : vec2(5.75, 1.13);
  for (int k = 0; k < 2; k++) {
    float depth = k == 0 ? 1.6 : 1.;
    vec2 q = (uv / focal * depth - wind * clock) * freq;
    vec2 r = hash2(floor(q) + depth * (blossom ? 71. : 37.));
    vec2 d = fract(q) - .21 - .58 * r;
    if (dot(d, d) > .05 || r.y > .35) continue;
    float a = clock * (43. + 31. * r.y) + r.x * 17.;
    d -= vec2(.042 * cos(a), .076 * sin(a));
    float radius = blossom ? .024 + .066 * r.x * r.x : .021 + .037 * r.x;
    vec2 l = rot(a) * d / radius;
    l.x /= .44 + .63 * abs(sin(a * 1.41));
    float edge = max(.025, freq * depth / (R.y * focal * radius));
    if (blossom) {
      // A curled petal turns edge-on, then catches the sun along its fold.
      // A few whole blossoms tumble with it. Fold the angle into five petals.
      bool whole = r.y < .065;
      float centre = length(l);
      if (whole) {
        float angle = mod(atan(l.x, l.y) + .62832, 1.25664) - .62832;
        l = vec2(sin(angle), cos(angle)) * centre * 1.85 - vec2(.0, .95);
      } else l.x += .26 * l.y * l.y;
      float petal = length(l * vec2(1.69 - .64 * l.y, 1.)) - 1. + .22 * exp(-12. * abs(l.x));
      float fold = abs(l.x + .09 * sin(4. * l.y));
      vec3 silk = mix(vec3(.81, .046, .124), vec3(1.78, 1.05, .96), smoothstep(-.73, .84, l.y + .71 * fold));
      silk *= .81 + .22 * sin(a) + .34 * smoothstep(-.18, .11, l.x);
      if (whole) silk = mix(vec3(1.3, .51, .015), silk, smoothstep(.06, .24, centre));
      float blur = edge + .045 + .19 * (depth - 1.);
      col = mix(col, silk, .94 * gust * (1. - smoothstep(-blur, blur, petal)));
    } else {
      // Fold a lobed maple blade along its midrib. Its petiole trails the tip.
      l.x += .13 * l.y * l.y;
      float angle = abs(atan(l.x, l.y + .26));
      float tooth = .075 * sin(17. * angle) + .038 * sin(37. * angle);
      float lengthAt = .86 + .27 * cos(6.0 * angle) + tooth;
      lengthAt *= (1. - smoothstep(1.48, 2.72, angle)) * (1.14 - .18 * angle);
      float blade = length(l + vec2(0., .26)) - lengthAt;
      float stem = max(abs(l.x) - .033, abs(l.y + .70) - .43);
      float leaf = min(blade, stem);
      vec3 maple = mix(vec3(.54, .034, .003), vec3(1.33, .53, .025), r.y * 2.8);
      maple *= .73 + .52 * smoothstep(-.1, .1, l.x) + .25 * sin(a) + .11 * cos(18. * l.y);
      maple += vec3(.35, .16, .014) * exp(-31. * abs(l.x));
      float blur = .052 + .18 * (depth - 1.);
      float mask = 1. - smoothstep(-edge - blur, edge + blur, leaf);
      col = mix(col, maple, mask * gust * smoothstep(.016, .045, t));
    }
  }
  return col;
}
`;
