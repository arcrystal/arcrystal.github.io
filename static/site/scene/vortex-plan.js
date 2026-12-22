// The sky is assembled by the original seeded permutation. Find the paper
// cell carrying each star by running that permutation backwards once.
import { clamp01, cosmosStorm, integratedRamp, smoothstep } from '../lerp.js';
import { GIANTS, giantCount } from './giants.js';

export const CONTACT = .25;
// Beyond the last flight the blurred sky is the only snapshot in use.
export const WIND_END = .411;

// Transfer turns from the river to the last approach. Work in unwrapped
// turns of the wind so the sparks, paper wakes and both funnels accelerate
// together, even while the scroll clock stretches the middle of the shot.
const wind = P => (P + .2) * 50 / (2 * Math.PI) + cosmosStorm(P);
function spinProfile(start, drift, fewerTurns) {
  const a = wind(start), b = wind(CONTACT), c = wind(.38);
  // Each smooth speed ramp covers its width times the mean end speed.
  // Solve for a crest near three revolutions a second on both layouts.
  // Losing whole turns preserves the old exit orientation and velocity.
  const peak = (c + b - 2 * fewerTurns - drift * (a + b)) / (c - a);
  return t => drift * t + (peak - drift) * integratedRamp(t, a, b)
    - (peak - 1) * integratedRamp(t, b, c);
}
const desktopSpin = spinProfile(0, .14, 1);
const touchSpin = spinProfile(.064, .08, 2);

export function stormTurns(P, touch) {
  return (touch ? touchSpin : desktopSpin)(wind(P));
}

// Tips in fractions of viewport height, upper visibility, then the
// opening of the joined throat. The moving edge of About Me can still
// mask the crown on short screens. Wait until it clears before lighting it.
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

// Two strands catch the light in succession. Their unwrapped angles are
// also the spark clock. Rewinding doesn't leave a shower behind on the sky.
export function stormCurrents(P, turn) {
  const ease = (a, b) => smoothstep((P - a) / (b - a));
  const arcs = [];
  function add(kind, phase, light, heat) {
    if (light > 0) arcs.push({ kind, phase, light, heat: light * heat });
  }
  add(0, turn + 2.4, ease(-.183, -.077) * (1 - ease(.116, .269)), .64 * ease(-.10, .024));
  // Lock the second strand to the bright spot in goldCurrent in glsl/vortex.js.
  add(1, turn - 9 * (P - .13) * 1.83, ease(.10, .235) * (1 - ease(.58, .746)), 1);
  return arcs;
}

// The pressure front leaves the point of contact before the close pass.
export const IGNITION = { start: .267, end: .81, slope: .165, aspect: .81 };
export function waveDistance(dx, dy) {
  return Math.hypot(dx, (dy + IGNITION.slope * dx) / IGNITION.aspect);
}

export function stormRelease(P, w, h) {
  const x=.5, y=.5;
  const extent = waveDistance(Math.max(x, 1-x)*w, Math.max(y, 1-y)*h);
  const t = clamp01((P - IGNITION.start) / (IGNITION.end - IGNITION.start));
  const radius = (extent + .28 * Math.min(w,h)) * t * (1.49 - .49 * t);
  return [x*w, y*h, radius, Math.min(w,h)];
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
