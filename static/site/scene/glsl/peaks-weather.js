// A year between the Notch and the Twins. All the fronts move with the flight, including the gust
// and the shadows. Holding, seeking or retracing the route doesn't advance a second weather clock.
const changes = [
  [.475, .535],   // hardwoods go bare and the snow line falls
  [.558, .654],   // snowmelt, starting low
  [.591, .665],   // leaves open behind the thaw
  [.645, .697],   // canopy deepens to full summer before the climb
];

export function seasonAt(P) {
  const [freeze, thaw, leaf, summer] = changes.map(([a, b]) => {
    const t = Math.max(0, Math.min(1, (P - a) / (b - a)));
    return t * t * (3 - 2 * t);
  });
  return { freeze, thaw, leaf, summer };
}

export const WEATHER_GLSL = /* glsl */ `
float pkP, pkFreeze, pkThaw, pkLeafOut, pkSummer, pkWinter, pkSpring, pkAir;
vec3 PK_SUN, pkDay, pkAmbient, pkMist;
void pkWeather(float P) {
  pkP = P;
  vec4 phase = smoothstep(vec4(${changes.map(c => c[0]).join(', ')}),
                         vec4(${changes.map(c => c[1]).join(', ')}), vec4(P));
  pkFreeze = phase.x; pkThaw = phase.y; pkLeafOut = phase.z; pkSummer = phase.w;
  pkWinter = pkFreeze * (1.0 - pkThaw);
  pkSpring = pkThaw * (1.0 - pkSummer);
  pkAir = smoothstep(.265, .393, P) * (1.0 - smoothstep(.79, .922, P));

  // The light on the canvas turns into amber sidelight along Lincoln. The sky lights the blue
  // sides of the snow cornices. A higher, warmer sun clears the valley in the last leg.
  float az = mix(2.3562, 2.04, smoothstep(.13, .38, P)) + 1.5 * smoothstep(.405, .76, P)
           + .97 * smoothstep(.557, .708, P);
  float el = mix(.625, .235, smoothstep(.19, .425, P)) + .195 * pkFreeze
           + .29 * pkThaw - .34 * smoothstep(.747, 1.0, P);
  PK_SUN = vec3(cos(el) * cos(az), sin(el), cos(el) * sin(az));
  pkDay = mix(vec3(2.35, 1.47, .73), vec3(1.25, 1.27, 1.36), pkFreeze);
  pkDay = mix(pkDay, vec3(2.04, 1.87, 1.4), pkThaw);
  pkDay = mix(pkDay, vec3(2.1, 1.53, .94), smoothstep(.76, .96, P));
  pkAmbient = mix(vec3(.25, .29, .42), vec3(.19, .28, .47), pkWinter);
  pkAmbient = mix(pkAmbient, vec3(.16, .255, .36), pkThaw);
  pkMist = mix(vec3(.72, .61, .53), vec3(.41, .57, .83), pkFreeze);
  pkMist = mix(pkMist, vec3(.345, .56, .78), pkThaw);
}

vec3 pkHorizon(vec3 rd) {
  float facing = max(0.0, dot(rd, PK_SUN));
  vec3 light = mix(vec3(1.25, .75, .34), vec3(.85, .91, .99), pkFreeze);
  return pkMist + light * (.17 + .66 * pow(facing, 4.0));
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
vec3 pkSky(vec3 rd) {
  float h = max(rd.y, 0.), s = max(0., dot(rd, PK_SUN));
  vec3 horizon = pkHorizon(rd);
  vec3 zenith = mix(vec3(.039, .135, .34), vec3(.052, .122, .23), pkWinter);
  zenith = mix(zenith, vec3(.012, .116, .335), pkThaw);
  vec3 sky = mix(horizon, zenith, 1.0 - exp(-7.65 * h));
  if (h > .004) {
    vec2 plane = rd.xz / (h + .042);
    vec2 cloud = plane * 2.5 + vec2(28., 32.);
    float high = pkVapour(plane * vec2(.067, .145) - pkWind() * .019);
    cloud += vec2(high, pkVapour(plane * .043)) * .49;
    sky += vec3(.54, .56, .62) * smoothstep(.07, .52, high) * smoothstep(.0, .22, h);
    float n = pkDeck(cloud);
    float cover = .19 - .27 * pkWinter - .115 * pkSpring;
    float c = smoothstep(cover - .09, cover + .165, n);
    float sunward = pkDeck(cloud + PK_SUN.xz * .38);
    float rim = smoothstep(-.06, .32, n - sunward);
    vec3 pearl = mix(vec3(1.14, .83, .57), vec3(.98, 1., 1.1), pkFreeze);
    vec3 shade = mix(vec3(.48, .45, .49), vec3(.27, .37, .52), pkFreeze);
    vec3 bank = mix(shade, pearl, clamp(.72 + .63 * rim - .88 * n, .08, 1.0));
    bank += pearl * (.32 + .7 * pow(s, 6.0)) * rim;
    sky = mix(sky, bank, c * smoothstep(.012, .095, h) * .89);
    sky += vec3(1.0, .75, .48) * (pow(s, 21.0) * .65 + pow(s, 870.0) * 4.0) * (1.0 - c * .82);
  }
  return sky;
}

// A moving shadow line crosses the ridge before the snowfall. By summer the sun breaks through
// the last gap in the clouds, first on the near shoulder, then across the valley.
float pkCloud(vec2 xz) {
  float cloud = pkVapour((xz - pkWind()) / vec2(87., 63.));
  float front = dot(xz, vec2(.76, .65)) - 38.0 - (pkP - .502) * 109.;
  float shade = exp(-front * front / 6.);
  float cover = smoothstep(-.12, .36, cloud) * (.65 + .14 * pkWinter - .29 * pkSummer);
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
  float fog = pkDensity(ro.y, p.y, t) * (.052 + .029 * pkWinter + .026 * pkSpring - .011 * pkSummer);
  float valley = 1.0 - smoothstep(.47, 1.54, p.y + .18 * pkVapour(p.xz / 28.0));
  float wisps = pkVapour(p.xz / vec2(78., 28.) - pkWind() * .021);
  fog += valley * (.16 + .86 * pkSpring) * smoothstep(-.31, .38, wisps) * smoothstep(.45, 3.8, t);
  // Scattering in slanting curtains of light. Project to a common cloud base from three depths.
  vec3 air = mix(pkMist * vec3(.38, .62, .91), pkHorizon(rd), smoothstep(4., 41., t));
  if (t > 1. && pkP < .83) {
    vec2 s = PK_SUN.xz / PK_SUN.y;
    vec2 a = ro.xz + s * (3.4 - ro.y) - pkWind();
    vec2 b = (rd.xz - rd.y * s) * min(11., t);
    float rays = pkVapour((a + b * .25) / 27.) + pkVapour((a + b * .53) / 27.) + pkVapour((a + b * .79) / 27.);
    air += vec3(1.4, 1., .56) * smoothstep(.17, .92, rays) * smoothstep(1., 5., t)
         * (1. - smoothstep(.77, .83, pkP)) * (1. - .7 * pkWinter);
    air += vec3(.66, .23, .05) * (1. - pkFreeze) * valley;
  }
  return mix(col, air, pkAir * (1.0 - exp(-fog)));
}

// A few curled leaves caught in the updraft, followed by windblown ice. In a thin layer just
// ahead of the camera, project the drifting crosswind through each eye-space depth. The two
// layers have different radii and parallax, and vanish completely outside the gusts.
vec3 pkGust(vec3 col, vec2 uv, float focal, float t) {
  float leaves = smoothstep(.397, .43, pkP) * (1. - smoothstep(.465, .5, pkP));
  float flurry = smoothstep(.50, .535, pkP) * (1. - smoothstep(.56, .606, pkP));
  if (leaves + flurry <= .0) return col;
  bool ice = pkP > .5;
  for (int k = 0; k < 2; k++) {
    float depth = k == 0 ? 1.6 : 1.;
    float clock = pkP - (ice ? .50 : .415);
    vec2 q = uv / focal * depth - vec2(5.75, 1.13) * clock;
    float freq = ice ? 22. : 2.36;
    q *= freq;
    vec2 id = floor(q), r = hash2(id + depth * 37.);
    vec2 d = fract(q) - .19 - .62 * r;
    float radius = ice ? .012 + .043 * r.y : .021 + .037 * r.x;
    if (dot(d, d) > .025 || r.y > (ice ? .57 : .35)) continue;
    float a = clock * (35. + 17. * r.y) + r.x * 17.;
    vec2 l = rot(a) * d / radius;
    l.x /= .44 + .63 * abs(sin(a * 1.41));
    float edge = max(.025, freq * depth / (R.y * focal * radius));
    if (ice) {
      float streak = length(vec2(d.x - d.y * .2, d.y - d.x * .2) * vec2(.59, 1.1)) / radius;
      col += vec3(.79, .91, 1.) * flurry * exp(-streak * streak * 1.6) * (.21 + .61 * r.x);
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
      col = mix(col, maple, mask * leaves * smoothstep(.016, .045, t));
    }
  }
  return col;
}
`;
