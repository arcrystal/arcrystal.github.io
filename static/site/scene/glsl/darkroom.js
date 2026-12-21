// Darkroom (Photography): black walls under a red safelight. The light falls in a soft cone from
// above; at the bottom the developing tray's liquid ripples and catches it in red streaks; dust
// drifts through the beam. The pointer stirs the tray.
//
// Seen through a lens focused on the room (2 m, f/2), as Outdoors → Photography leaves it: dust at
// that distance is a sharp point, dust nearer the lens a soft disc its circle of confusion wide, and
// the tray (1.8 m) turns each crest's highlight into a small round glint. Nothing here adds light
// over the text column (drKeep). The colours are photo-palette.js's.
import { photoGLSL } from '../photo-palette.js';

// The safelight's cone, shared with the lens's landing (glsl/lens.js), which lights its dust as the room will.
export const DR_CONE = /* glsl */ `
// Where a point sits in the safelight's cone (the lamp just above the frame, the cone's spread).
vec2 drCone(vec2 px) {
  vec2 L = R * vec2(0.5, -0.1);
  return (px - L) / vec2(R.x * 0.6, R.y * 0.8);
}
float drGlow(vec2 px) { vec2 dl = drCone(px); return exp(-dot(dl, dl) * 2.0); }
// The lamp itself, blooming.
float drLamp(vec2 px) { vec2 dl = drCone(px); return exp(-dot(dl, dl) * 14.0); }
`;

// The tray's crests, the text's keep and the dust's bob, shared the same way.
export const DR_MOTES = /* glsl */ `
// The tray's liquid at a point: a slow ripple field, stirred where the pointer is; how much of a crest
// it is there.
float drCrest(vec2 at) {
  vec2 q = vec2(at.x * 0.005, at.y * 0.016);
  float stir = uPtrOn * exp(-pow(length(at - PTR) / 220.0, 2.0));
  float h = fbm3(q + vec2(T * 0.03, -T * 0.08)) + 0.25 * sin(length(at - PTR) * 0.05 - T * 3.0) * stir;
  return pow(smoothstep(0.45, 0.85, h), 3.0);
}

// 1 where the darkroom may add light, 0 over the text column: left of 40% of a landscape screen,
// above 45% of a portrait one (the band's ▸05, heading and call to action; the first frames of
// Photography → Chess).
// How much a mote centred at "at", of radius r, may show: none over the text, measured from the mote's
// edge so it goes whole, never cut by the margin. The text is the host's measured box (uKeep: the band's
// heading, the gallery's hero, the Next card); without one, the column where a band's heading sits.
float drKeep(vec2 at, float r) {
  if (uKeep.z > 0.0) return smoothstep(16.0, 48.0, length(max(max(uKeep.xy - at, at - uKeep.xy - uKeep.zw), 0.0)) - r);
  vec2 uv = at / R;
  return R.x >= R.y ? smoothstep(0.40, 0.50, uv.x) : smoothstep(0.45, 0.58, uv.y);
}

// A mote's wander inside its own cell: a slow bob, 5 px top to bottom and 3 across, at its own phase
// and pace, so the dust lives without leaving its place.
vec2 drBob(vec2 id) {
  vec2 h = hash2(id + 41.7);
  return vec2(1.5 * sin(T * (0.31 + 0.2 * h.x) + h.y * 40.0), 2.5 * sin(T * (0.23 + 0.17 * h.y) + h.x * 50.0));
}
`;

export const DARKROOM = /* glsl */ `
${photoGLSL()}
// 0: the darkroom as it was before the lens, bit for bit (tools/site/darkroom_bench.mjs proves it).
#define DR_RICH 1
${DR_CONE}// The walls as the safelight and its lamp light them.
vec3 drLight(vec2 px) {
  vec3 col = DR_BG;
  col += DR_RED * drGlow(px) * 0.62;
  col += DR_LAMP * drLamp(px) * 0.3;
  return col;
}
${DR_MOTES}
// The room around a light: the walls' mottle, the tray, the dust, the grain, the vignette. light is
// the lit walls (drLight), glow the cone's strength there (it lights the tray and the dust), eR the
// tray's exposure, gD the dust's (both 1 at rest; the lens hands its light over through them).
vec3 drCompose(vec2 px, vec3 light, float glow, float eR, float gD) {
  vec2 uv = px / R;
  vec3 col = light;
  col *= 0.94 + 0.06 * noise(px * 0.02);
  // The tray: a ripple field below 70% of the screen, its crests catching the safelight.
  float tray = smoothstep(0.66, 0.86, uv.y) * eR;
  float crest = drCrest(px);
  col += DR_RED * tray * (0.1 + crest * 0.75) * (0.4 + glow);
  col += DR_CREST * tray * pow(crest, 6.0) * 0.3;
#if DR_RICH
  float kv = sqrt(min(R.x, R.y) / 900.0);
  // Dust in the beam, in focus: a point on a fixed 34 px lattice, one cell in ten, at the light its
  // old twinkle averaged.
  vec2 id = floor(px / 34.0);
  if (hash(id) > 0.9) {
    vec2 cd = (id + 0.5 + (hash2(id) - 0.5) * 0.5) * 34.0 + drBob(id);
    float d = length(px - cd);
    col += DR_DUST * exp(-d * d * 0.5) * glow * 0.3 * drKeep(cd, 3.0) * gD;
  }
  // Near dust, between the lens and its focus (1.35 to 1.6 m): a soft disc its circle of confusion
  // wide (radius 5.3 to 10.2 px on a 900 px screen), centre-bright, no rim, its light spread over it
  // (the smaller, the brighter); one cell in ten, wandering inside its cell.
  float cn = 90.0 * kv;
  vec2 idn = floor(px / cn), hn = hash2(idn + 71.3);
  if (hn.x > 0.9) {
    float r = mix(5.3, 10.2, hash(idn + 5.3)) * kv;
    vec2 c = (idn + 0.5 + (hash2(idn + 17.9) - 0.5) * 0.6) * cn + 4.0 * kv * vec2(sin(T * 0.13 + hn.y * 30.0), sin(T * 0.11 + hn.y * 70.0));
    float dc = length(px - c), rho = min(dc / r, 1.0), gc = drGlow(c);
    float a = min(1.3, 0.25 * gc * gc * gc * (7.0 / r) * (7.0 / r));
    col += DR_NEAR * (0.8 + 0.2 * (1.0 - rho * rho)) * clamp((r - dc) / 0.6 + 0.5, 0.0, 1.0) * a * drKeep(c, r) * gD;
  }
  // Glints on the tray: a crest's highlight just short of focus (the tray at 1.8 m: a 4.7 px disc on a
  // 900 px screen). Two cells in three of a 24 px lattice hold one, each its own brightness, lit as
  // the crest passing its centre is: a crest carries a few uneven glints, not a row of beads. (On the
  // largest screens the disc stops growing at 5.1 px, so it stays inside its cell: 0.275 * 24 + 5.1 + 0.3 = 12.)
  vec2 ig = floor(px / 24.0), cg = (ig + 0.5 + (hash2(ig + 5.7) - 0.5) * 0.55) * 24.0;
  float rg = min(2.35 * kv, 5.1), dg = length(px - cg), tg = smoothstep(0.66, 0.86, cg.y / R.y) * eR;
  if (dg < rg + 0.3 && tg > 0.0 && hash(ig + 9.1) > 0.35) {
    float lit = smoothstep(0.12, 0.5, drCrest(cg)) * (0.55 + 0.45 * hash(ig + 3.3));
    col += DR_CREST * clamp((rg - dg) / 0.6 + 0.5, 0.0, 1.0) * lit * tg * (0.4 + drGlow(cg)) * 0.5 * drKeep(cg, rg) * gD;
  }
  // The paper catches daylight as the shutter opens. Preserve the lamp,
  // grain and tray in the reflection, with deeper red on the right.
  if (uNight < .5 && eR > 0.) {
    vec3 emulsion = col + (hash(px + fract(T) * 13.0) - 0.5) * 0.018;
    float edge = smoothstep(.07, 1.13, .68*uv.x + .44*uv.y);
    vec3 paper = mix(vec3(1.,.815,.788), vec3(.972,.404,.389), edge);
    paper += (emulsion - DR_BG) * vec3(.24,.65,.65) + vec3(0.,.127,.146)*glow;
    float vignette = 1.0 - 0.35 * pow(abs(uv.x - 0.5) * 1.6, 2.0);
    return mix(emulsion * vignette, paper, eR);
  }
  // Cool the safelight's amber cast as the room develops, keeping its black point.
  col = DR_BG + (col - DR_BG) * mix(vec3(1.), vec3(1.025,.90,1.06), eR);
#else
  // Dust in the beam.
  float gl = glow * gD;
  vec2 p = (px + vec2(0.0, T * 9.0)) / 34.0;
  vec2 id = floor(p), f = fract(p) - 0.5;
  float b = hash(id);
  if (b > 0.9) {
    float d = length(f - (hash2(id) - 0.5) * 0.7) * 34.0;
    col += DR_DUST * exp(-d * d * 0.5) * gl * 0.6 * (0.5 + 0.5 * sin(T + b * 30.0));
  }
#endif
  col += (hash(px + fract(T) * 13.0) - 0.5) * 0.018;
  return col * (1.0 - 0.35 * pow(abs(uv.x - 0.5) * 1.6, 2.0));
}

vec3 sceneDarkroom(vec2 px) { return drCompose(px, drLight(px), drGlow(px), 1.0, 1.0); }
`;
