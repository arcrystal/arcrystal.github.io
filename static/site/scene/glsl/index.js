// The shared scene program and the mountain flight. quality sets the fbm octaves.
import { HEADER, NOISE, COMMON } from './common.js';
import { FLIGHT, SEAM_TEX } from './flight.js';
import { INK } from './ink.js';
import { GLACIER } from './glacier.js';
import { COSMOS } from './cosmos.js';
import { FOLIO } from './folio.js';
import { DARKROOM } from './darkroom.js';
import { HOUSE } from './house.js';
import { SEAMS } from './seams.js';
import { REACH_LOOK } from './reach.js';
import { DEW_GLSL } from './dew.js';
import { PEAKS_GLSL } from './peaks.js';
import { LENS_GLSL } from './lens.js';
import { PLUME_GLSL } from './plume.js';
import { TRANSIT } from './transit.js';
import { OPENS, MAIN } from './opens.js';

export const VERTEX = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export function fragment(quality = 5) {
  return [HEADER, `#define Q ${quality | 0}`, NOISE, COMMON, FLIGHT, INK, GLACIER, COSMOS, FOLIO, DARKROOM, HOUSE, SEAMS, REACH_LOOK, SEAM_TEX, DEW_GLSL, LENS_GLSL, PLUME_GLSL, TRANSIT, OPENS, MAIN].join('\n');
}

// Keep the two long marches through terrain and fog off the shared
// shader. This also lets the rest of the site run without a 3D sampler.
// The track, resting window and screen coordinates are shared verbatim.
export const PEAKS_JOB = {
  name: 'peaks', vs: VERTEX,
  fs: [HEADER, '#define Q 5', NOISE, COMMON, GLACIER, FOLIO, PEAKS_GLSL].join('\n') + /* glsl */ `
void main() {
  R = uView;
  T = uTime;
  PTR = uPointer;
  gCardMix = 0.;
  vec2 screen = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;
  vec2 px = screen;
  if (uCard.z <= .0) px.y += clamp(uVel, -3., 3.) * 14. * (noise(screen * .008 + T) - .5);
  vec3 col = groundPeaks(screen - uRegion.xy, px, uH);
  outColor = vec4(col + (hash(gl_FragCoord.xy + fract(T)*17.) - .5)/255., 1.);
}
`,
};
