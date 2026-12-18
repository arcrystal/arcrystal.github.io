import { stage, COLORS, MONO, rgba } from './stage.js';
import { PLANETS, START, phaseAt, COMPACT_START_DAY, DISPLAY_STAR_AU, trappistLayout, trappistPlanets } from '../../../static/site/scene/trappist-layout.js';
export { PLANETS, phaseAt };
export const STAR_RADIUS_KM = 0.1192 * 695700;
const EARTH_KM = 6371;

// The fraction of the star's light a planet blocks in transit: the ratio of their disc areas.
export const transitDepth = rEarth => ((rEarth * EARTH_KM) / STAR_RADIUS_KM) ** 2;
// Neighbouring period ratios, the near-resonant chain (about 8:5, 5:3, 3:2, 3:2, 4:3, 3:2).
export const periodRatios = () => PLANETS.slice(1).map((p, i) => p.period / PLANETS[i].period);

export const caption = 'Seven Earth-sized planets orbit TRAPPIST-1, a red dwarf about 40 light-years away. Their years last from 1.5 to 19 days.';
export const sources = [{ title: 'Agol et al. (2021), Planetary Science Journal 2, 1', url: 'https://doi.org/10.3847/PSJ/abd022' }];

// At phase .25 a planet is directly between the viewer and the star.
// Use the same illustrative orbit scale for the plot on every screen.
// Enlarging the star stretches the duration, preserving the physical depth.
const TAU = Math.PI * 2;
const smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const depths = PLANETS.map(p => transitDepth(p.radius));
const ratios = depths.map(Math.sqrt);

export function nextCrossing(day) {
  let next = Infinity;
  PLANETS.forEach((p, i) => {
    const phase = phaseAt(p, day, START[i]);
    const delta = .25 - phase;
    next = Math.min(next, day + (delta > 1e-8 ? delta : 1 + delta) * p.period);
  });
  return next;
}

export function lightAt(day, active) {
  if (active) active.length = 0;
  let flux = 1;
  for (let i = 0; i < PLANETS.length; ++i) {
    const p = PLANETS[i], phase = phaseAt(p, day, START[i]);
    if (phase >= .5) continue; // behind the star
    const separation = Math.abs(Math.cos(phase * TAU)) * p.a / DISPLAY_STAR_AU;
    const r = ratios[i];
    if (separation >= 1 + r) continue;
    // Smooth approximation to the partial overlap at ingress and egress.
    flux -= depths[i] * smooth((1 + r - separation) / (2 * r));
    active?.push(i);
  }
  return flux;
}

const first = nextCrossing(COMPACT_START_DAY);
const label = MONO.replace('11px', '12px');

function circle(ctx, x, y, r, fill, stroke, width = 1) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
}

// The final orbit of the incoming spiral contracts onto this red dwarf.
// All of the ignition, including the glint, retraces the same path on scroll.
function star(ctx, { cx, cy, starR, radii }, pulse) {
  const heat = Math.sin(Math.PI * smooth((pulse - .2) / .76));
  const radius = starR * (.55 + .45 * smooth(pulse * 1.7) + .2 * heat);
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius * 5.5);
  glow.addColorStop(0, '#FFF3D0');
  glow.addColorStop(.10, '#FFCC83');
  glow.addColorStop(.176, '#FF7240');
  glow.addColorStop(.187, '#FF63326F');
  glow.addColorStop(.5, '#FF45251F');
  glow.addColorStop(1, '#FF723000');
  circle(ctx, cx, cy, radius * 5.5, glow);
  if (heat > 0) {
    const r = radius + (radii[6] - radius) * (1 - smooth(pulse / .82));
    circle(ctx, cx, cy, r, null, rgba(COLORS.accent3, .72 * heat), 1.5);
    circle(ctx, cx, cy, radius, rgba(COLORS.accent3, .55 * heat));
  }
}

function drawOrbits(ctx, layout, planets, active, pulse) {
  const { cx, cy, radii, starR } = layout;
  PLANETS.forEach((p, i) => {
    const ink = p.habitable ? COLORS.accent : COLORS.soft;
    circle(ctx, cx, cy, radii[i], null, rgba(ink, p.habitable ? .36 : .28));
  });
  star(ctx, layout, pulse);
  for (const planet of planets) {
    const { x, y, r, angle } = planet;
    const ink = planet.habitable ? '#8FEADF' : '#D0E7E9';
    // Light the inward faces, toward the actual star.
    const g = ctx.createRadialGradient(x - r * .68 * Math.cos(angle), y - r * .68 * Math.sin(angle), 0, x, y, r * 1.3);
    g.addColorStop(0, '#FFF9E8'); g.addColorStop(.36, ink); g.addColorStop(1, '#112F43');
    circle(ctx, x, y, r, g, rgba(ink, .75), .8);
  }
  // Reserve space for the selected planet first. Suppress letters at close
  // approaches instead of letting them collide with planets or the star.
  const placed = [];
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = label;
  function letter(i, selected) {
    const b = planets[i], offset = b.r + (selected ? 15 : 10);
    if (selected) circle(ctx, b.x, b.y, b.r + 4, null, COLORS.accent2, 1.7);
    for (const a of [0, Math.PI, Math.PI / 2, -Math.PI / 2]) {
      const x = b.x + Math.cos(a) * offset, y = b.y + Math.sin(a) * offset;
      if (y < 7 || Math.hypot(x - cx, y - cy) < starR + 8) continue;
      if (planets.some(o => b !== o && Math.hypot(x - o.x, y - o.y) < o.r + 8)) continue;
      if (placed.some(o => Math.hypot(x - o.x, y - o.y) < 15)) continue;
      ctx.fillStyle = selected ? COLORS.accent2 : COLORS.soft;
      ctx.strokeStyle = COLORS.bg;
      ctx.lineWidth = 3;
      ctx.strokeText(PLANETS[i].id, x, y);
      ctx.fillText(PLANETS[i].id, x, y);
      placed.push({ x, y });
      break;
    }
  }
  active.forEach(i => letter(i, true));
  planets.forEach((_, i) => { if (!active.includes(i)) letter(i, false); });
}

function drawCurve(ctx, width, height, { cx, cy, plotH }, day, active) {
  const top = height - plotH + 7, bottom = height - 22;
  const left = width < 380 ? 39 : 47, span = width - 2 * left;
  const timeY = height - 7;
  const flux = lightAt(day, active);
  // Keep the current day centred on the sightline. Recomputing both sides
  // avoids any trace history, including on reverse drag and after resizing.
  const count = 240;
  const y = f => top + (1 - f) * (bottom - top) * 50;
  ctx.font = label;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 1;
  for (const level of [100, 99, 98]) {
    const row = y(level / 100);
    ctx.fillStyle = COLORS.soft;
    if (level !== 99 || bottom - top >= 38) ctx.fillText(level + '%', left - 5, row);
    ctx.strokeStyle = COLORS.rule;
    ctx.beginPath(); ctx.moveTo(left, row); ctx.lineTo(left + span, row); ctx.stroke();
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.soft;
  ctx.fillText('−1 d', left, timeY);
  ctx.fillText('+1 d', left + span, timeY);
  ctx.fillStyle = COLORS.accent3;
  ctx.fillText('Day ' + day.toFixed(2), cx, timeY);

  ctx.setLineDash([2, 4]);
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, bottom + 2);
  ctx.strokeStyle = rgba(COLORS.accent2, .74);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  for (let n = 0; n <= count; ++n) {
    const t = n / count, x = left + span * t;
    const row = y(lightAt(day + 2 * t - 1));
    if (n) ctx.lineTo(x, row); else ctx.moveTo(x, row);
  }
  ctx.lineWidth = 2;
  ctx.strokeStyle = COLORS.accent;
  ctx.stroke();
  ctx.lineTo(left + span, top); ctx.lineTo(left, top);
  ctx.fillStyle = rgba(COLORS.accent, .13);
  ctx.fill();
  circle(ctx, cx, y(flux), 4.7, COLORS.accent2, COLORS.bg, 1.5);
  return flux;
}

export const arrivalDay = pulse => COMPACT_START_DAY + (first - COMPACT_START_DAY) * smooth(pulse);

// The route change retains this module. Transfer only the explicit link to
// the experiment. Back reads its own history entry, even after another jump.
let incoming;

export function mount(el, { reducedMotion = false, compact = false, motion } = {}) {
  const plot = el.querySelector('.sx-orbit-stage');
  const readout = el.querySelector('[data-reading]');
  const crossing = el.querySelector('[data-show-crossing]');
  const play = el.querySelector('[data-play-orbits]');
  const band = el.closest('.band--science');
  const path = location.pathname;
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  const saved = history.state?.transit || (!compact && location.hash === '#deep-space' && incoming);
  incoming = null;

  let frozen = reducedMotion || preference.matches;
  let following = compact && !saved && !frozen;
  let day = saved?.day ?? first, speed = saved?.speed ?? .5, playing = saved?.playing ?? false;
  let view, dragX, last, S;
  const planets = [], active = [];
  const snapshot = () => ({ day, speed, playing });

  function remember() {
    if (location.pathname !== path) return;
    try { history.replaceState({ ...history.state, transit: snapshot() }, ''); } catch (_) {}
  }

  function leave({ detail }) {
    const link = detail?.link;
    incoming = link?.hash === '#deep-space' && band?.contains(link) ? snapshot() : null;
    remember();
  }

  function draw(ctx, w, h, t, dt) {
    if (!view || view.w !== w || view.h !== h || view.dpr !== devicePixelRatio) {
      view = { w, h, dpr: devicePixelRatio, layout: trappistLayout(w, h, compact) };
      last = null;
    }
    const pulse = following && band?.previousElementSibling?.classList.contains('seam-hold')
      ? (el.vortexPulse ?? 0) : 1;
    if (following) day = arrivalDay(pulse);
    else if (playing && !frozen && last) day += speed * dt;
    if (last && last.day === day && last.pulse === pulse && last.playing === playing && last.speed === speed) return;
    last = { day, pulse, playing, speed };
    el.trappistDays = day;
    ctx.clearRect(0, 0, w, h);
    if (w < 110 || view.layout.radii[6] <= 0) return;
    const flux = drawCurve(ctx, w, h, view.layout, day, active);
    drawOrbits(ctx, view.layout, trappistPlanets(view.layout, day, planets), active, pulse);

    const ids = active.map(i => PLANETS[i].id).join(' + ');
    if (ids && el.dataset.crossing !== ids) el.dataset.crossing = ids;
    else if (!ids && el.dataset.crossing) delete el.dataset.crossing;
    let text = 'Watch the dotted line for a crossing.';
    if (playing && !frozen) text = 'Drag to change speed · ' + speed.toFixed(1) + ' days/s';
    else if (ids) {
      const percent = ((1 - flux) * 100).toFixed(2);
      text = (active.length > 1 ? 'Planets ' : 'Planet ') + ids + ' · ' + percent + '% less light';
    }
    if (readout.textContent !== text) readout.textContent = text;
  }

  function update() {
    play.textContent = playing ? 'Pause' : 'Play';
    const value = playing ? speed : 0;
    S.canvas.setAttribute('aria-valuenow', String(value));
    S.canvas.setAttribute('aria-valuetext', value ? value + ' days per second' : 'Paused');
    if (frozen) S.redraw();
  }

  function show() {
    following = playing = false;
    readout.setAttribute('role', 'status');
    day = nextCrossing(day);
    update();
    remember();
  }

  function toggle() {
    if (frozen) return;
    following = false;
    readout.removeAttribute('role');
    playing = !playing;
    update();
    remember();
  }

  function adjust(rate) {
    following = false;
    readout.removeAttribute('role');
    playing = rate !== 0;
    if (playing) speed = Math.min(12, Math.max(-6, rate));
    update();
  }

  function keydown(e) {
    const v = playing ? speed : 0;
    const rates = { ArrowRight: v + .5, ArrowUp: v + .5, ArrowLeft: v - .5, ArrowDown: v - .5, Home: -6, End: 12 };
    if (frozen || !Object.hasOwn(rates, e.key)) return;
    e.preventDefault();
    adjust(Math.round(rates[e.key] * 10) / 10);
    remember();
  }

  function onPointer(type, p) {
    if (frozen) return;
    if (type === 'pointerdown') dragX = p.x;
    if (type === 'pointermove' && p.down && dragX != null) {
      const steps = Math.trunc((p.x - dragX) / 5);
      if (steps) {
        adjust(Math.round(((playing ? speed : 0) * 10) + steps) / 10);
        dragX += steps * 5;
      }
    }
    if (type === 'leave') dragX = null;
  }

  function start() {
    last = null;
    dragX = null;
    S = stage(plot, draw, { reducedMotion: frozen, onPointer });
    play.hidden = frozen;
    el.toggleAttribute('data-frozen', frozen);
    if (!frozen) {
      const c = S.canvas;
      c.removeAttribute('aria-hidden');
      c.tabIndex = 0;
      c.style.cursor = 'ew-resize';
      c.setAttribute('role', 'slider');
      c.setAttribute('aria-label', 'Orbit speed in simulated days per second');
      c.setAttribute('aria-valuemin', '-6');
      c.setAttribute('aria-valuemax', '12');
      c.addEventListener('keydown', keydown);
    }
    update();
  }

  function restart() {
    const next = (motion?.paused ?? reducedMotion) || preference.matches;
    if (next === frozen) return;
    frozen = next;
    if (frozen && following) { day = first; following = false; }
    S.destroy();
    start();
  }

  start();
  crossing.addEventListener('click', show);
  play.addEventListener('click', toggle);
  document.addEventListener('section-leave', leave);
  preference.addEventListener('change', restart);
  const unsubscribe = motion?.subscribe(restart);
  return {
    destroy() {
      unsubscribe?.();
      preference.removeEventListener('change', restart);
      document.removeEventListener('section-leave', leave);
      crossing.removeEventListener('click', show);
      play.removeEventListener('click', toggle);
      delete el.trappistDays;
      S.destroy();
    },
  };
}
