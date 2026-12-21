import { TRACK_GLSL } from '../track-plan.js';
import { TRACK_SURFACE } from './track.js';
// Winter sun through ice. The resting running track uses the finale's exact analytic surface.
export const GLACIER = TRACK_GLSL + TRACK_SURFACE + /* glsl */ `
// The classic water-caustic web: a few rounds of domain warping.
float caustic(vec2 p, float t, float sharp) {
  vec2 i = p;
  float c = 1.0;
  for (int n = 0; n < 4; n++) {
    float tt = t * (1.0 - 3.5 / float(n + 1));
    i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
    c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / 0.005), p.y / (cos(i.y + tt) / 0.005)));
  }
  c /= 4.0;
  c = 1.17 - pow(c, 1.4);
  return pow(abs(c), sharp);
}

vec3 glacierAt(vec2 px, float soft) {
  vec2 uv = px / R;
  // Low amber light enters from the track side. The snow beneath the type
  // stays close to the paper, even when the light follows the pointer.
  vec3 paper = mix(vec3(1., .922, .808), vec3(.149, .098, .067), uNight);
  vec3 amber = mix(vec3(.997, .624, .286), vec3(.40, .166, .064), uNight);
  vec3 line = mix(vec3(.66, .22, .07), vec3(1., .65, .27), uNight);
  float side = smoothstep(.13, .98, mix(uv.y, uv.x, smoothstep(.7, 1.25, R.x / R.y)));
  float depth = smoothstep(-.11, 1.12, uv.y + .16 * (fbm3(px * .0016) - .5));
  float lit = .67 * side + .33 * depth * depth;
  vec3 col = mix(paper, amber, lit);
  vec2 p = px / R.y * 3.1 - 250.0;
  float t = T * 0.26 + 23.0;
  float sharp = mix(7.0, 2.4, soft);
  float c = caustic(p, t, sharp) * 0.6 + caustic(p * 1.6 + 3.0, t * 1.25, sharp) * 0.3;
  float glow = uPtrOn * exp(-pow(length(px - PTR) / 300.0, 2.0));
  float k = c * (1.0 - 0.5 * smoothstep(.15, 1.05, uv.y)) * (1.0 + 0.7 * glow);
  // Roll off the hottest intersections of the caustics before adding
  // the brighter shafts and snow. The web stays visible in both lights.
  float web = k / (.36 + k) * (.24 + .76 * lit) * mix(1., .55, soft);
  vec3 sun = mix(vec3(.11, .34, .53), vec3(.43, .27, .12), uNight);
  col += sun * web;
  col += vec3(.018, .033, .036) * depth * sin(px.x * .0035 + T * .2);
  if (soft < 0.5) {
    // Cool ice in the upper reflections.
    float ax = px.x / R.y;
    float curtain = smoothstep(0.32, 0.0, uv.y - 0.06 - 0.05 * sin(ax * 2.3 + T * 0.15) - 0.03 * sin(ax * 5.1 - T * 0.11));
    float rays = 0.6 + 0.4 * sin(ax * 40.0 + 3.0 * fbm3(vec2(ax * 3.0, T * 0.05)));
    col += vec3(.015, .10, .127) * curtain * rays * (.34 + side);
    float shaft = pow(max(0.0, sin((px.x * 0.55 + px.y) * 0.0032 - T * 0.05 + 1.4 * fbm3(px * 0.0018))), 12.0);
    col += shaft * vec3(.084, .078, .075) * (.28 + lit);
    float iso = abs(fract(fbm3(px * 0.0021 + 4.0) * 13.0) - 0.5);
    col = mix(col, line, .126 * (1. - smoothstep(.0, .035, iso)) * smoothstep(.33, .98, uv.y));
    vec2 g = px / 96.0 + vec2(T * 0.04, -T * 0.22 - uVel * 0.35);
    vec2 id = floor(g);
    float d = length(fract(g) - hash2(id)) * 96.0;
    col += (1. - smoothstep(.6, 2.4, d)) * step(.74, hash(id + 9.1)) * (.35 + .4 * lit);
  }
  return min(col, vec3(1.));
}

vec3 sceneGlacier(vec2 px) {
  vec3 col = glacierAt(px, 0.0);
  if (uCard.z > 0.0 && gCardMix > .001) {
    col = trSurface(col, px, trFrame(R, uCard, 1.2), gCardMix, 1.0, 0.0);
  }
  return col;
}
`;
