// The homepage and the full experiment use the same orbits. Dimensions are
// CSS pixels in the drawing area above the caption.
// Period in days, radius in Earth radii, semi-major axis in AU
// (Agol et al. 2021, tables 2 and 6). The initial phases are illustrative.
export const PLANETS = [
  { id: 'b', period: 1.510826, radius: 1.116, a: 0.01154 },
  { id: 'c', period: 2.421937, radius: 1.097, a: 0.01580 },
  { id: 'd', period: 4.049219, radius: 0.788, a: 0.02227 },
  { id: 'e', period: 6.101013, radius: 0.920, a: 0.02925, habitable: true },
  { id: 'f', period: 9.207540, radius: 1.045, a: 0.03849, habitable: true },
  { id: 'g', period: 12.352446, radius: 1.129, a: 0.04683, habitable: true },
  { id: 'h', period: 18.772866, radius: 0.755, a: 0.06189 },
];
export const START = [0.12, 0.47, 0.81, 0.33, 0.62, 0.05, 0.9];
export const DISPLAY_STAR_AU = 0.0035;
// Start the homepage at a phase where the inner planets are well separated.
export const COMPACT_START_DAY = 3.05;
export const phaseAt = (p, t, start = 0) => (((t / p.period + start) % 1) + 1) % 1;

export function trappistLayout(w, h, compact = true) {
  const plotH = Math.max(compact ? 58 : 46, h * 0.22);
  const space = Math.max(0, h - plotH);
  const scale = Math.min(w * (compact ? 0.36 : 0.44), space * 0.46) / PLANETS[6].a;
  const radii = PLANETS.map(p => p.a * scale);
  // On a small diagram keep b clear of the exaggerated stellar disc.
  const bodyScale = compact ? Math.min(1, radii[0] / 16) : 1;
  const starR = Math.max(9 * bodyScale, scale * DISPLAY_STAR_AU);
  const cy = space * 0.5 + (compact ? Math.min(4, space * 0.02) : 4);
  return { cx: w * 0.5, cy, starR, bodyScale, plotH, radii };
}

// Reuse these seven records while drawing the orbits and sampling starlight.
export function trappistPlanets(layout, days, out = []) {
  for (let i = 0; i < PLANETS.length; ++i) {
    const p = PLANETS[i], planet = out[i] ??= {};
    const angle = (days / p.period + START[i]) * Math.PI * 2;
    planet.x = layout.cx + Math.cos(angle) * layout.radii[i];
    planet.y = layout.cy + Math.sin(angle) * layout.radii[i];
    planet.angle = angle;
    planet.r = (2.4 + p.radius * 3.4) * layout.bodyScale;
    planet.habitable = !!p.habitable;
  }
  return out;
}
