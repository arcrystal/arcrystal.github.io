// TRAPPIST-1 from above: seven planets on their orbits around a small red star, at their real
// periods and relative sizes (Agol et al. 2021), with time running at a day a second (drag
// sideways to run it faster, slower or backward). Below, the light curve a telescope on the near
// side would record: each planet that crosses the star dims it by the share of its face it covers.
// Orbits are to scale with each other; the star and planets are drawn far larger than life, and the
// starting positions are illustrative.
import { stage, COLORS, MONO, rgba } from './stage.js';
import { PLANETS, phaseAt, COMPACT_START_DAY, trappistLayout, trappistPlanets } from '../../../static/site/scene/trappist-layout.js';
export { PLANETS, phaseAt };
export const STAR_RADIUS_KM = 0.1192 * 695700;
const EARTH_KM = 6371;

// The fraction of the star's light a planet blocks in transit: the ratio of their disc areas.
export const transitDepth = rEarth => ((rEarth * EARTH_KM) / STAR_RADIUS_KM) ** 2;
// Neighbouring period ratios, the near-resonant chain (about 8:5, 5:3, 3:2, 3:2, 4:3, 3:2).
export const periodRatios = () => PLANETS.slice(1).map((p, i) => p.period / PLANETS[i].period);

export const caption = 'Seven Earth-sized planets orbit TRAPPIST-1, a red dwarf about 40 light-years away. Their years last from 1.5 to 19 days; e, f and g orbit where liquid water could last.';
export const sources = [{ title: 'Agol et al. (2021), Planetary Science Journal 2, 1', url: 'https://doi.org/10.3847/PSJ/abd022' }];

// Phase 0.25 puts the planet on the near side, in front of the star.
function starlight({ cx, cy, starR }, planets) {
  let flux = 1;
  for (let i = 0; i < planets.length; ++i) {
    const { x, y, r } = planets[i];
    if (y <= cy) continue;
    const inFront = Math.max(0, 1 - Math.abs(x - cx) / (starR + r));
    flux -= transitDepth(PLANETS[i].radius) * Math.min(1, inFront * 1.6);
  }
  return flux;
}

// The last light of the homepage vortex travels out from the dwarf. Its
// wavefront launches one wake per orbit, aimed at the planet's live phase
// even when the visitor changes the speed or scrubs back through the seam.
function orbitPulse(ctx, { cx, cy, starR, radii }, planets, p, plotTop) {
  const outer = radii[6], tau = 2 * Math.PI;
  const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
  // Reuse the plot's radial fills and strokes. New blend modes and gradient
  // strokes can stall the first pass while the browser compiles them.
  function glow(x, y, size, tint, amount) {
    const radius = Math.min(size, plotTop - y);
    if (radius <= 0) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, '#fff');
    g.addColorStop(.25, tint);
    g.addColorStop(.5, rgba(tint, .33));
    g.addColorStop(1, rgba(tint, 0));
    ctx.globalAlpha = amount;
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, radius, 0, tau); ctx.fill();
  }
  ctx.save();
  const flare = ease(p / .11) * ease((.56 - p) / .45);
  if (flare) glow(cx, cy, starR * 4.6, COLORS.accent2, .82 * flare);

  // A soft pressure wave skims over the faint orbital lines.
  const arrival = .59;
  if (p < .66) {
    const edge = outer * Math.min(1, p / arrival);
    ctx.globalAlpha = .24 * ease(p / .15) * ease((.66 - p) / .15);
    ctx.strokeStyle = COLORS.accent3;
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(cx, cy, edge, 0, tau); ctx.stroke();
    ctx.globalAlpha *= .24; ctx.lineWidth = 6; ctx.stroke();
  }
  planets.forEach(({ angle, r, habitable }, i) => {
    const radius = radii[i];
    const age = (p - arrival * radius / outer) / (1 - arrival);
    if (age <= 0 || age >= 1) return;
    const light = ease(age / .16) * ease((1 - age) / .33);
    const contact = ease((age - .46) / .21) * ease((1 - age) / .33);
    const tint = habitable ? COLORS.accent : COLORS.accent2;
    const head = angle - (2.6 - radius / outer) * ease(1 - age / .67);
    const tail = head - (1.9 - .8 * radius / outer) * ease((1 - age) / .5);
    const x = cx + Math.cos(head) * radius, y = cy + Math.sin(head) * radius;
    // Overlapping arcs build up a bright head and taper to a fine tail.
    ctx.strokeStyle = tint;
    for (let j = 0; j < 6; j++) {
      ctx.beginPath(); ctx.arc(cx, cy, radius, tail + (head - tail) * j / 6, head);
      ctx.globalAlpha = (.04 + j * .043) * light; ctx.lineWidth = 4.2; ctx.stroke();
      ctx.globalAlpha = (.16 + j * .1) * light; ctx.lineWidth = 1 + j * .18; ctx.stroke();
    }
    glow(x, y, r * (1.48 + 2.27 * contact), tint, .94 * light);
    if (contact) {
      // Glint along the tangent, clear of the radial letter labels.
      ctx.save();
      ctx.translate(x, y); ctx.rotate(head);
      ctx.globalAlpha = .75 * contact; ctx.fillStyle = COLORS.ink;
      ctx.beginPath();
      ctx.moveTo(0, -3 * r); ctx.lineTo(.23 * r, 0);
      ctx.lineTo(0, 3 * r); ctx.lineTo(-.23 * r, 0);
      ctx.fill(); ctx.restore();
    }
  });
  ctx.restore();
}

export function mount(el, { reducedMotion = false, compact = false, motion } = {}) {
  const plot = compact ? el.querySelector('.sx-orbit-stage') ?? el : el;
  const preference = compact ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  let days = compact ? COMPACT_START_DAY : 0, speed = 1, dragX = null, view, paused = reducedMotion;
  const planets = [], sample = [];
  const curve = [];   // [day, flux]

  function onPointer(type, p) {
    if (type === 'pointerdown') dragX = p.x;
    if (type === 'pointermove' && p.down && dragX !== null) { speed = Math.max(-6, Math.min(12, speed + (p.x - dragX) * 0.02)); dragX = p.x; }
    if (type === 'leave') dragX = null;
  }
  function start() {
    const S = stage(plot, draw, { reducedMotion: paused || !!preference?.matches, onPointer });
    S.canvas.style.cursor = 'ew-resize';
    return S;
  }
  let S = start();
  function restart() {
    S.destroy();
    dragX = null;
    S = start();
  }
  let unsubscribe;
  if (compact) {
    preference.addEventListener('change', restart);
    unsubscribe = motion?.subscribe(on => { paused = on; restart(); });
  }

  function draw(ctx, w, h, t, dt) {
    const changed = view?.w !== w || view.h !== h;
    if (changed) view = { w, h, layout: trappistLayout(w, h, compact) };
    const { layout } = view;
    const {plotH, cx, cy, starR, radii} = layout;
    days += dt * speed;
    if (compact) el.trappistDays = days;
    else if (reducedMotion && !curve.length) days = 7.3;
    ctx.clearRect(0, 0, w, h);
    if (radii[6] <= 0) return;
    trappistPlanets(layout, days, planets);

    // The habitable zone, between the orbits of e and g.
    ctx.beginPath();
    ctx.arc(cx, cy, radii[5] + 8, 0, Math.PI * 2);
    ctx.arc(cx, cy, Math.max(0, radii[3] - 8), 0, Math.PI * 2, true);
    ctx.fillStyle = rgba(COLORS.accent, 0.06);
    ctx.fill('evenodd');
    // The line of sight toward us, down the screen.
    ctx.strokeStyle = rgba(COLORS.accent2, 0.25);
    ctx.setLineDash([3, 5]);
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, h - plotH - 6); ctx.stroke();
    ctx.setLineDash([]);
    // The star.
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, starR * 4);
    g.addColorStop(0, '#FFE2C2'); g.addColorStop(0.25, '#FF8A55'); g.addColorStop(0.5, 'rgba(255, 90, 60, 0.25)'); g.addColorStop(1, 'rgba(255, 90, 60, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, starR * 4, 0, Math.PI * 2); ctx.fill();

    const pulse = compact && !paused && !preference.matches && el.vortexPulse;
    if (pulse > 0 && pulse < 1) orbitPulse(ctx, layout, planets, pulse, h - plotH);

    PLANETS.forEach((p, i) => {
      const { x, y, r: pr } = planets[i];
      ctx.strokeStyle = p.habitable ? rgba(COLORS.accent, 0.35) : COLORS.rule;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(cx, cy, radii[i], 0, Math.PI * 2); ctx.stroke();
      const metal = ctx.createRadialGradient(x - pr * 0.4, y - pr * 0.4, 0, x, y, pr);
      metal.addColorStop(0, '#FFFFFF'); metal.addColorStop(0.35, p.habitable ? '#A6F0EA' : '#C9D6DA'); metal.addColorStop(0.8, '#1E3A48'); metal.addColorStop(1, COLORS.accent);
      ctx.fillStyle = metal;
      ctx.beginPath(); ctx.arc(x, y, pr, 0, Math.PI * 2); ctx.fill();
      if (!compact) {
        ctx.font = MONO; ctx.fillStyle = p.habitable ? COLORS.accent : COLORS.mute;
        ctx.fillText(p.id, x + pr + 4, y - pr - 2);
      }
    });
    if (compact) {
      // Keep letters off the star, inside the outer orbit and clear of
      // neighbouring planets as they cross each other in projection.
      ctx.save();
      ctx.font = MONO;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < planets.length; i += 2) {
        const b = planets[i], offset = (i === 6 ? -1 : 1) * (b.r + 9);
        const x = b.x + Math.cos(b.angle) * offset, y = b.y + Math.sin(b.angle) * offset;
        let gap = Math.min(y, h - plotH - y);
        for (const other of planets) if (other !== b) gap = Math.min(gap, Math.hypot(x - other.x, y - other.y) - other.r);
        ctx.globalAlpha = Math.min(1, Math.max(0, (gap - 5) / 4));
        ctx.fillStyle = b.habitable ? COLORS.accent : COLORS.mute;
        ctx.fillText(PLANETS[i].id, x, y);
      }
      ctx.restore();
    }

    // The light curve: the last few days of starlight, newest at the right.
    // Fill the compact plot immediately, recalculating on resize because
    // the displayed stellar disc changes with the available space.
    if (compact && changed) {
      for (let i = 0; i <= 240; ++i) {
        const d = days + (i - 240) / 40;
        const point = curve[i] ??= [0, 0];
        point[0] = d;
        point[1] = starlight(layout, trappistPlanets(layout, d, sample));
      }
      curve.length = 241;
    }
    if (!curve.length || days !== curve[curve.length - 1][0]) curve.push([days, starlight(layout, planets)]);
    while (curve.length > 2 && Math.abs(curve[curve.length - 1][0] - curve[0][0]) > 6) curve.shift();
    const top = h - plotH + 8, bottom = h - 14, left = 14, right = w - 14;
    ctx.strokeStyle = COLORS.rule;
    ctx.beginPath(); ctx.moveTo(left, top); ctx.lineTo(right, top); ctx.stroke();
    ctx.font = MONO; ctx.fillStyle = COLORS.mute;
    ctx.fillText('starlight', left, top + 13);
    ctx.fillText('−1%', left, bottom);
    const y = f => top + 18 + (1 - f) * 100 * (bottom - top - 22);
    ctx.strokeStyle = COLORS.accent; ctx.lineWidth = 1.6;
    ctx.beginPath();
    const now = days;
    curve.forEach(([d, f], k) => {
      const x = right - (Math.abs(now - d) / 6) * (right - left - 60);
      if (k) ctx.lineTo(x, y(f)); else ctx.moveTo(x, y(f));
    });
    ctx.stroke();
    ctx.textAlign = 'right';
    ctx.fillStyle = COLORS.ink;
    ctx.fillText(`day ${days.toFixed(1)} · ${speed.toFixed(1)} days/s`, right, top + 13);
    ctx.textAlign = 'left';
  }
  return {
    destroy() {
      unsubscribe?.();
      if (compact) {
        preference.removeEventListener('change', restart);
        delete el.trappistDays;
      }
      S.destroy();
    },
  };
}
