// The sky is assembled by the original seeded permutation. Find the paper
// cell carrying each star by running that permutation backwards once.
import { clamp01, cosmosStorm, HOLD, smoothstep } from '../lerp.js';
import { GIANTS, giantCount } from './giants.js';

export function stormTurns(P, touch) {
  return (P + .2) * 50 / (2 * Math.PI) + (touch ? 1 : 2) * cosmosStorm(P);
}

// Tips in fractions of viewport height, upper visibility, then the
// opening of the joined throat. The moving edge of About Me can still
// mask the crown on short screens. Wait until it clears before lighting it.
export const CONTACT = .25;
export function stormFormation(P, clipTop = 0, touch = false) {
  const rise = clamp01((P + .2) / (CONTACT + .2));
  // The shorter hold clears the header later. Start its descent just
  // as the space opens so a fully formed funnel never pops into view.
  const start = touch ? .068 : -.014;
  const drop = clamp01((P - start) / (CONTACT - start));
  const bottom = .5 + .515 * (1 - rise) * (1 - .48 * rise);
  const top = .5 - .415 * (1 - drop) * (1 + .36 * drop);
  const light = smoothstep(drop * 4) * (1 - smoothstep(clipTop / .048));
  return [bottom, top, light, smoothstep((P - CONTACT) / .114)];
}

// Three strands catch the light in succession. Their unwrapped angles are
// also the spark clock. Rewinding doesn't leave a shower behind on the sky.
export function stormCurrents(P, turn) {
  const ease = (a, b) => smoothstep((P - a) / (b - a));
  const arcs = [];
  function add(kind, phase, light, heat) {
    if (light > 0) arcs.push({ kind, phase, light, heat: light * heat });
  }
  add(0, turn + 2.4, ease(-.183, -.077) * (1 - ease(.116, .269)), .64 * ease(-.10, .024));
  // Lock the middle strand to the bright spot in goldCurrent in glsl/vortex.js.
  add(1, turn - 9 * (P - .13) * 1.83, ease(.10, .235) * (1 - ease(.58, .746)), 1);
  add(2, turn + 1.51, ease(.399, .593) * (1 - ease(.888, .995)), 1 - ease(.801, .939));
  return arcs;
}

// The wind folds around an existing blue-white giant. Measure the pulse in
// CSS pixels, in a plane tilted the same way as the collapsed funnel.
export const IGNITION = { star: 3, start: .916, end: 1.148, slope: .165, aspect: .81 };
export function waveDistance(dx, dy) {
  return Math.hypot(dx, (dy + IGNITION.slope * dx) / IGNITION.aspect);
}

export function stormRelease(P, w, h) {
  const { x, y } = GIANTS[IGNITION.star];
  const extent = waveDistance(Math.max(x, 1-x)*w, Math.max(y, 1-y)*h);
  const t = clamp01((P - IGNITION.start) / (IGNITION.end - IGNITION.start));
  const radius = (extent + .28 * Math.min(w,h)) * t * (1.49 - .49 * t);
  return [x*w, y*h, radius, Math.min(w,h)];
}

// The plot enters later on stacked layouts. Let its own star carry the
// last ripple until the plot is in view, even after the sky is at rest.
export function orbitPulse(starY, height, starOffset) {
  // Settle by the handoff when the plot fits. On shorter screens give
  // the outer planets enough time even when the card enters very late.
  const available = .05 + HOLD.by.cosmos.leadOut - starOffset / height;
  const span = Math.max(.2, Math.min(.49, available));
  return clamp01((1.05 - starY / height) / span);
}

export function stormPlan(width, height, { cols, rows, leave, land, dest }) {
  const n = cols * rows, from = new Uint32Array(n);
  for (let i = 0; i < n; ++i) from[dest[i]] = i;
  const stars = GIANTS.slice(0, giantCount(width)).map(g => {
    const d = Math.floor(g.y * rows) * cols + Math.floor(g.x * cols);
    const source = from[d];
    return { x: g.x * width, y: g.y * height, source, dest: d, leave: leave[source], land: land[d] };
  });
  // The red channel is addressed by source, green by wake instance. Put
  // star carriers first so reducing trail density never drops their light.
  const carriers = [...new Set(stars.map(g => g.source))];
  const data = new Float32Array(2 * n);
  for (const i of carriers) data[2*i] = 1;
  const primary = carriers.length;
  // Stagger the emitting cells from one row to the next so the lifting
  // edge has threads along its length, even when stride divides cols.
  const stride = Math.max(7, Math.ceil(n / 320));
  for (let start = 0; start < n; start += stride) {
    const row = Math.floor(start / cols);
    const i = start + (5 + 3 * row) % stride;
    if (i >= n) break;
    if (data[2*i]) continue;
    data[2*i] = .44;
    carriers.push(i);
  }
  carriers.forEach((id, k) => { data[2*k+1] = id; });
  return { cols, rows, stars, data, primary, wakes: carriers.length };
}
