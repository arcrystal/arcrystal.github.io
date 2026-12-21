// The replay board, printed in ink on a heavy sheet of paper. The sheet (deckle edge, ink-wash dark
// squares, a hand-ruled border) is drawn once as an image; inked pieces lift, glide and land on it;
// each move leaves a brush stroke that fades over the next moves, and "Whole game" paints every move
// at once. Under the board a brush-stroke timeline (one tick per ply, its height the material balance)
// is the scrubber, beside Play, Whole game and Turn; the move list and factual notes sit to the side.
// Motion is transforms and opacity only and stops with the site's Motion setting. All listeners go
// through the page scope, so unmounting leaves nothing behind. The helpers before createReplay are
// pure and tested under Node (tools/site/tests/replay-board.test.mjs).
import { ReplayModel, keyAction, FILES } from './replay-model.js';
import { annotate, endSummary, moveLabel, material } from './pgn.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const SPRITE = new URL('../pieces.svg', import.meta.url).href;

export const STEP_MS = 1250;         // Allow time to see the destination before the next move
export const GLIDE_MS = 410;
export const FADE_PLIES = 6;         // a move's stroke fades over the next six moves
export const EASE_IN_OUT_CUBIC = 'cubic-bezier(0.65, 0, 0.35, 1)';
const LIFT_MS = 80;
const LAND_MS = 120;
const TURN_MS = 900;
const PAINT_MS = 1400;               // Whole game: the strokes are laid down over this long
const STROKE_ALPHA = 0.42;
const WHOLE_ALPHA = 0.3;

// The sheet is 420 units square: the board's 8 × 45 squares inside a 30-unit margin that holds the
// ruled border and the coordinates.
export const SHEET = 420;
export const MARGIN = 30;
const SQ = 45;

// ---- pure helpers ---------------------------------------------------------------------------------

export const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2);

// A small seeded generator (mulberry32), so every hand-drawn wobble is the same on every visit.
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const r2 = (n) => Math.round(n * 100) / 100;

// Where a square is drawn: column and row from the top left, for either side of the board.
export function cellOf(sq, flipped = false) {
  const file = FILES.indexOf(sq[0]);
  const rank = Number(sq[1]);
  return flipped ? { col: 7 - file, row: rank - 1 } : { col: file, row: 8 - rank };
}

// What changes between two plies. One ply forward is a 'step' and one back is a 'back': the pieces
// that glide (with castling's rook), the piece taken (on its own square for en passant) and a
// promotion. Anything else is a 'jump', drawn at once. → { kind, ply, glides, capture, promotion } | null
export function transition(game, from, to) {
  if (!game?.ok || from === to) return null;
  const forward = to === from + 1;
  if (!forward && to !== from - 1) return { kind: 'jump' };
  const m = game.moves[forward ? from : to];
  if (!m) return { kind: 'jump' };
  const rank = m.from[1];
  const glides = [{ from: m.from, to: m.to, code: `${m.color}${m.piece.toUpperCase()}` }];
  if (m.flags.includes('k')) glides.push({ from: `h${rank}`, to: `f${rank}`, code: `${m.color}R` });
  if (m.flags.includes('q')) glides.push({ from: `a${rank}`, to: `d${rank}`, code: `${m.color}R` });
  const capture = m.captured
    ? { sq: m.flags.includes('e') ? `${m.to[0]}${m.from[1]}` : m.to, code: `${m.color === 'w' ? 'b' : 'w'}${m.captured.toUpperCase()}` }
    : null;
  const promotion = m.promotion ? { sq: m.to, code: `${m.color}${m.promotion.toUpperCase()}`, pawn: `${m.color}P` } : null;
  if (forward) return { kind: 'step', ply: m.ply, glides, capture, promotion };
  return { kind: 'back', ply: m.ply, glides: glides.map((g) => ({ from: g.to, to: g.from, code: g.code })), capture, promotion };
}

// The timeline's ticks: the material balance from White's side after every ply.
export function materialTicks(game) {
  if (!game?.ok) return [];
  return game.moves.map((m, i) => ({ ply: m.ply, balance: material(game.boards[i + 1]).balance, capture: !!m.captured }));
}

// A tick's extent in timeline units (the timeline runs from -12 to 12): up when White is ahead,
// down when Black is, a short mark when material is level.
export function tickExtent(balance) {
  const size = 2.2 + Math.min(10, Math.abs(balance)) * 0.92;
  if (balance > 0) return { top: -size, bottom: 0.7 };
  if (balance < 0) return { top: -0.7, bottom: size };
  return { top: -1.1, bottom: 1.1 };
}

// How strongly a move's stroke shows at the current ply, from 1 (just played) down to nothing six
// moves later. In the whole-game painting every move shows evenly.
export function strokeStrength(ply, index, whole = false) {
  if (ply < 1) return 0;
  if (whole) return 1;
  const age = index - ply;
  if (age < 0 || age >= FADE_PLIES) return 0;
  return 1 - age / FADE_PLIES;
}

// A tapered brush stroke along the x axis from 0 to length: a pressed, rounded head, a slight bow
// (bend, at the middle, in +y) and a tail that thins and splits into two dry hairs.
export function brushPath(length, { width = 8.5, bend = 0, seed = 1 } = {}) {
  const rnd = seeded(seed * 2654435761);
  const n = 16;
  const top = [];
  const bottom = [];
  const at = (t, w) => {
    const x = t * length;
    const y = bend * 4 * t * (1 - t);
    const slope = (bend * 4 * (1 - 2 * t)) / Math.max(1, length);
    const k = 1 / Math.hypot(1, slope);
    return [[x - slope * k * w, y + k * w], [x + slope * k * w, y - k * w]];
  };
  for (let i = 0; i <= n; i += 1) {
    const t = i / n;
    const press = t < 0.1 ? 0.7 + (t / 0.1) * 0.3 : 1 - ((t - 0.1) / 0.9) ** 1.5 * 0.82;
    const [a, b] = at(t, (width / 2) * press * (0.9 + rnd() * 0.2));
    top.push(a);
    bottom.push(b);
  }
  const p = ([x, y]) => `${r2(x)} ${r2(y)}`;
  const head = (width / 2) * 0.7;
  let d = `M${p(bottom[0])}A${r2(head)} ${r2(head)} 0 0 0 ${p(top[0])}L${top.slice(1).map(p).join('L')}L${bottom.slice(1).reverse().map(p).join('L')}Z`;
  // Two dry hairs off the tail, each a thin sliver.
  for (const side of [-1, 1]) {
    const t0 = 0.5 + rnd() * 0.15;
    const t1 = Math.min(1.06, 0.96 + rnd() * 0.1);
    const off = side * (width / 2) * (0.45 + rnd() * 0.2);
    const [a] = at(t0, off);
    const [b] = at((t0 + t1) / 2, off * 1.05);
    const [c] = at(t1, off * 1.1);
    const w = 0.55 + rnd() * 0.35;
    d += `M${p(a)}Q${r2(b[0])} ${r2(b[1] - w)} ${p(c)}Q${r2(b[0])} ${r2(b[1] + w)} ${p(a)}Z`;
  }
  return d;
}

// The brush stroke for a move on the board (0–360 units): where it starts, its angle and its shape.
// A knight's stroke bows out toward the corner of its L; other strokes bow a little, by chance.
export function strokeFor(move, flipped = false) {
  const a = cellOf(move.from, flipped);
  const b = cellOf(move.to, flipped);
  const x1 = a.col * SQ + SQ / 2;
  const y1 = a.row * SQ + SQ / 2;
  const dx = (b.col - a.col) * SQ;
  const dy = (b.row - a.row) * SQ;
  const length = Math.hypot(dx, dy);
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  const rnd = seeded(move.ply * 7919 + 17);
  let bend = (rnd() - 0.5) * 5;
  if (move.piece === 'n' && length) {
    const [cx, cy] = Math.abs(dx) > Math.abs(dy) ? [dx, 0] : [0, dy];
    const side = (-cx * dy + cy * dx) / length;   // the corner, in the stroke's own y
    bend = Math.sign(side) * 10;
  }
  return { x: x1, y: y1, length, angle, bend, d: brushPath(length, { bend, seed: move.ply }) };
}

// The wash on one dark square: displaced edges, uneven tone, darker wet edges and granulation.
function washFilter(id, seed) {
  return `<filter id="${id}" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB">`
    + `<feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="2" seed="${seed}" result="n1"/>`
    + '<feDisplacementMap in="SourceGraphic" in2="n1" scale="3.6" xChannelSelector="R" yChannelSelector="G" result="shape"/>'
    + `<feTurbulence type="fractalNoise" baseFrequency="0.032" numOctaves="2" seed="${seed + 1}" result="n2"/>`
    + '<feColorMatrix in="n2" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1.1 0 0 0 0.3" result="tone"/>'
    + '<feComposite in="shape" in2="tone" operator="in" result="body"/>'
    + '<feGaussianBlur in="shape" stdDeviation="2.8" result="soft"/>'
    + '<feComposite in="shape" in2="soft" operator="arithmetic" k2="2.4" k3="-2.4" result="rim"/>'
    + `<feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="1" seed="${seed + 2}" result="n3"/>`
    + '<feColorMatrix in="n3" type="matrix" values="0 0 0 0 0.09  0 0 0 0 0.075  0 0 0 0 0.06  1.15 0 0 0 -0.64" result="specks"/>'
    + '<feComposite in="specks" in2="shape" operator="in" result="grain"/>'
    + '<feMerge><feMergeNode in="body"/><feMergeNode in="rim"/><feMergeNode in="grain"/></feMerge></filter>';
}

// The sheet as an SVG document: paper with a deckle edge and grain, the 32 dark squares in ink wash
// (each with its own seeded filter) and the hand-ruled border. Drawn once and shown as an image, so
// the filters never run per frame. Light squares are the paper itself.
export function sheetSVG(seed = 11) {
  const rnd = seeded(seed);
  const S = SHEET;
  const M = MARGIN;
  const B = 8 * SQ;
  const pts = [];
  const edge = (x0, y0, x1, y1) => {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const steps = Math.round(len / 5);
    const nx = (y1 - y0) / len;
    const ny = -(x1 - x0) / len;
    for (let i = 0; i < steps; i += 1) {
      const t = i / steps;
      const j = (rnd() - 0.5) * 2.4 + (rnd() < 0.08 ? (rnd() - 0.5) * 3 : 0);
      pts.push(`${r2(x0 + (x1 - x0) * t + nx * j)} ${r2(y0 + (y1 - y0) * t + ny * j)}`);
    }
  };
  const e = 4.5;
  edge(e, e, S - e, e);
  edge(S - e, e, S - e, S - e);
  edge(S - e, S - e, e, S - e);
  edge(e, S - e, e, e);
  const deckle = `M${pts.join('L')}Z`;

  const defs = [
    `<filter id="deckle" x="-3%" y="-3%" width="106%" height="106%"><feTurbulence type="fractalNoise" baseFrequency="0.12" numOctaves="3" seed="${seed}"/><feDisplacementMap in="SourceGraphic" scale="4.2" xChannelSelector="R" yChannelSelector="G"/></filter>`,
    `<filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="${seed + 1}"/><feColorMatrix type="matrix" values="0 0 0 0 0.36  0 0 0 0 0.32  0 0 0 0 0.26  0.6 0 0 0 -0.3"/><feComposite in2="SourceAlpha" operator="in"/></filter>`,
    `<filter id="cloud" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.011" numOctaves="2" seed="${seed + 2}"/><feColorMatrix type="matrix" values="0 0 0 0 0.55  0 0 0 0 0.49  0 0 0 0 0.4  0.55 0 0 0 -0.22"/><feComposite in2="SourceAlpha" operator="in"/></filter>`,
    `<filter id="rule" x="-2%" y="-2%" width="104%" height="104%"><feTurbulence type="fractalNoise" baseFrequency="0.3" numOctaves="2" seed="${seed + 3}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.2" xChannelSelector="R" yChannelSelector="G"/></filter>`,
  ];
  let squares = '';
  let n = 0;
  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      if ((row + col) % 2 === 0) continue;
      n += 1;
      const id = `w${n}`;
      defs.push(washFilter(id, seed * 31 + n * 7));
      const x = M + col * SQ;
      const y = M + row * SQ;
      const j = () => (rnd() - 0.5) * 1.1;
      squares += `<rect x="${r2(x + 0.8 + j())}" y="${r2(y + 0.8 + j())}" width="${r2(43.4 + j())}" height="${r2(43.4 + j())}" fill-opacity="${r2(0.37 + rnd() * 0.07)}" filter="url(#${id})" transform="rotate(${r2((rnd() - 0.5) * 0.9)} ${x + SQ / 2} ${y + SQ / 2})"/>`;
    }
  }
  const rule = (x0, y0, x1, y1, w, o) => {
    const mx = (x0 + x1) / 2 + (rnd() - 0.5) * 0.9;
    const my = (y0 + y1) / 2 + (rnd() - 0.5) * 0.9;
    return `<path d="M${r2(x0)} ${r2(y0)}Q${r2(mx)} ${r2(my)} ${r2(x1)} ${r2(y1)}" stroke-width="${w}" stroke-opacity="${o}"/>`;
  };
  const frame = (d, w, o, over) => {
    const a = M - d;
    const b = M + B + d;
    const o1 = () => over * (0.6 + rnd() * 0.8);
    const j = () => (rnd() - 0.5) * 0.7;
    return rule(a - o1(), a + j(), b + o1(), a + j(), w, o) + rule(b + j(), a - o1(), b + j(), b + o1(), w, o)
      + rule(b + o1(), b + j(), a - o1(), b + j(), w, o) + rule(a + j(), b + o1(), a + j(), a - o1(), w, o);
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}" width="${S}" height="${S}"><defs>${defs.join('')}</defs>`
    + `<g filter="url(#deckle)"><path d="${deckle}" fill="#FBF8F1"/><path d="${deckle}" filter="url(#cloud)"/><path d="${deckle}" filter="url(#grain)"/>`
    + `<path d="${deckle}" fill="none" stroke="#8E877C" stroke-opacity="0.45" stroke-width="0.7"/></g>`
    + `<g fill="#2B241C">${squares}</g>`
    + `<g fill="none" stroke="#1C1A17" stroke-linecap="round" filter="url(#rule)">${frame(8, 1.5, 0.82, 2.4)}${frame(0, 0.75, 0.62, 1.2)}</g></svg>`;
}

// The last move's indigo wash, one square's worth, with the same wet edge as the board's squares.
export function washSVG(seed) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SQ} ${SQ}" width="${SQ}" height="${SQ}"><defs>${washFilter('wash', seed)}</defs>`
    + `<rect x="2.6" y="2.6" width="39.8" height="39.8" fill="#2F4A6B" fill-opacity="0.5" filter="url(#wash)"/></svg>`;
}

// ---- the board ------------------------------------------------------------------------------------

const ICONS = {
  play: { d: 'M8 5.6c0-.9 1-1.4 1.7-.9l9.1 6.4c.6.4.6 1.4 0 1.8l-9.1 6.4c-.7.5-1.7 0-1.7-.9z', fill: true },
  pause: { d: 'M7.2 5.2c0-.6.5-1 1-1h1.9c.6 0 1 .4 1 1v13.6c0 .6-.4 1-1 1H8.2c-.5 0-1-.4-1-1zM13 5.2c0-.6.4-1 1-1h1.9c.5 0 1 .4 1 1v13.6c0 .6-.5 1-1 1H14c-.6 0-1-.4-1-1z', fill: true },
  flip: { d: 'M7 4l-4 4h3v8a3 3 0 003 3h2M17 20l4-4h-3V8a3 3 0 00-3-3h-2', fill: false },
  brush: { d: 'M3.4 19.2c2.6-.1 4.6-1.4 6.7-3.4 2.6-2.5 5.3-6.2 10.3-10.2.5-.4 1.1.2.7.7-3.3 4.6-6.4 8.6-9.4 11.1-2.4 2-4.8 3-8.2 2.9-.7 0-.8-1-.1-1.1z', fill: true },
};

let boards = 0;
let sheetUrl = '';
let washUrls = null;

// The sheet and the washes are made once per page load and shared by every board.
function images() {
  if (!sheetUrl) {
    const url = (text) => URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' }));
    sheetUrl = url(sheetSVG());
    washUrls = [url(washSVG(401)), url(washSVG(733))];
  }
  return { sheet: sheetUrl, washes: washUrls };
}

function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v === null || v === undefined) continue;
    if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

function svg(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

function icon(name) {
  const { d, fill } = ICONS[name];
  const root = svg('svg', { viewBox: '0 0 24 24', width: 20, height: 20, 'aria-hidden': 'true', focusable: 'false' });
  root.append(svg('path', fill
    ? { d, fill: 'currentColor' }
    : { d, fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
  return root;
}

// root: an element to fill. scope: the page scope ({ on, add }). motion: the site's motion setting
// ({ paused }); without it the board follows prefers-reduced-motion. Returns a controller.
export function createReplay(root, { scope, label = 'Chess board', motion = null, onPosition = null }) {
  const uid = (boards += 1);
  let model = null;
  let notes = [];
  let timer = 0;
  let whole = false;
  let scrubbing = false;
  let pieces = new Map();        // square → piece element, in step with model.board
  const strokeEls = new Map();   // ply → stroke group
  const running = new Set();     // animations in flight, settled before anything is redrawn

  root.classList.add('replay');
  root.dataset.state = 'empty';

  // The sheet: paper, coordinates, and the field of squares with washes, strokes, pieces and effects.
  const paper = h('div', { class: 'rb-paper' });
  const coords = svg('svg', { class: 'rb-coords', viewBox: `0 0 ${SHEET} ${SHEET}`, 'aria-hidden': 'true', focusable: 'false' });
  const strokes = svg('svg', { class: 'rb-strokes', viewBox: `0 0 ${8 * SQ} ${8 * SQ}`, 'aria-hidden': 'true', focusable: 'false' });
  const washes = [h('span', { class: 'rb-wash' }), h('span', { class: 'rb-wash' })];
  const check = h('span', { class: 'rb-check' }, h('i'), h('b'));
  const pieceLayer = h('div', { class: 'rb-pieces' });
  const fx = h('div', { class: 'rb-fx' });
  const field = h('div', { class: 'rb-field', 'aria-hidden': 'true' }, ...washes, strokes, check, pieceLayer, fx);
  const sheet = h('div', { class: 'rb-sheet', role: 'img', 'aria-label': label }, paper, coords, field);
  const shadow = h('div', { class: 'rb-shadow', 'aria-hidden': 'true' });
  const board = h('div', {
    class: 'replay-board', tabindex: '0', role: 'group',
    'aria-label': `${label}. Left and right step through moves. Down or Home goes to the start, up or End to the end. F turns the board, P plays.`,
  }, shadow, sheet);

  // The timeline: a brush stroke with one tick per ply; a native range input on top does the work.
  const clipRect = svg('rect', { x: -1, y: -13, width: 1, height: 26 });
  const clip = svg('clipPath', { id: `rb-past-${uid}` });
  clip.append(clipRect);
  const defs = svg('defs');
  defs.append(clip);
  const baseLine = svg('path', { class: 'rb-base' });
  const ticks = svg('path', { class: 'rb-tick' });
  const pastBase = svg('path', { class: 'rb-base is-past' });
  const pastTicks = svg('path', { class: 'rb-tick is-past' });
  const past = svg('g', { 'clip-path': `url(#rb-past-${uid})` });
  past.append(pastBase, pastTicks);
  const marker = svg('line', { class: 'rb-marker', x1: 0, x2: 0, y1: -12, y2: 12 });
  const timeline = svg('svg', { class: 'rb-ticks', preserveAspectRatio: 'none', viewBox: '0 -12 1 24', 'aria-hidden': 'true', focusable: 'false' });
  timeline.append(defs, baseLine, ticks, past, marker);
  const subject = root.hasAttribute('data-line') ? 'line' : 'game';
  const range = h('input', { type: 'range', class: 'rb-range', min: '0', max: '0', step: '1', value: '0', 'aria-label': `Timeline of the ${subject}` });
  const scrub = h('div', { class: 'rb-scrub' }, timeline, range);

  const playBtn = h('button', { type: 'button', class: 'rb-btn rb-play', 'data-act': 'play', 'aria-label': 'Play the moves', title: 'Play the moves' }, icon('play'));
  const wholeBtn = h('button', { type: 'button', class: 'rb-chip', 'data-act': 'whole', 'aria-pressed': 'false', title: 'Paint every move at once' }, icon('brush'), h('span', {}, `Whole ${subject}`));
  const flipBtn = h('button', { type: 'button', class: 'rb-btn', 'data-act': 'flip', 'aria-pressed': 'false', 'aria-label': 'Turn the board around', title: 'Turn the board around' }, icon('flip'));
  const caption = h('p', { class: 'replay-caption', 'aria-live': 'polite' });
  const bar = h('div', { class: 'rb-bar', role: 'group', 'aria-label': 'Replay controls' }, playBtn, caption, h('div', { class: 'rb-tools' }, wholeBtn, flipBtn));
  const stage = h('div', { class: 'replay-stage' }, board, scrub, bar);

  const moves = h('ol', { class: 'replay-moves', 'aria-label': 'Moves' });
  const noteBox = h('ul', { class: 'replay-notes', 'aria-label': `Notes on this ${subject}` });
  const summary = h('p', { class: 'replay-summary' });
  const source = h('p', { class: 'replay-source' });
  const side = h('div', { class: 'replay-side' }, moves, noteBox, summary, source);
  const layout = h('div', { class: 'replay-layout' }, stage, side);
  const empty = h('p', { class: 'replay-empty' }, 'No game loaded.');
  empty.hidden = true;
  layout.hidden = true;
  root.replaceChildren(layout, empty);

  // ---- motion -------------------------------------------------------------------------------------

  const still = () => (motion?.paused ?? document.documentElement.classList.contains('motion-paused'))
    || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const canAnimate = () => !still() && typeof sheet.animate === 'function';

  function track(anim, done = null) {
    const entry = { anim, over: false };
    entry.end = () => {
      if (entry.over) return;
      entry.over = true;
      running.delete(entry);
      done?.();
    };
    anim.addEventListener('finish', entry.end);
    anim.addEventListener('cancel', entry.end);
    running.add(entry);
    return anim;
  }

  // Ends every animation at once in its final state (and runs what it would have done at the end).
  function settle() {
    for (const entry of [...running]) {
      entry.anim.cancel();
      entry.end();
    }
  }

  // ---- drawing --------------------------------------------------------------------------------------

  const at = (sq) => {
    const { col, row } = cellOf(sq, model.flipped);
    return `translate(${col * 100}%, ${row * 100}%)`;
  };

  function makePiece(code) {
    const art = svg('svg', { class: 'rb-pc-art', viewBox: '0 0 45 45', 'aria-hidden': 'true', focusable: 'false' });
    art.append(svg('use', { href: `${SPRITE}#${code}` }));
    const ink = h('span', { class: 'rb-pc-ink' }, art);
    return h('span', { class: 'rb-pc', 'data-code': code }, h('span', { class: 'rb-pc-up' }, h('span', { class: 'rb-pc-shadow' }), ink));
  }

  function setArt(el, code) {
    el.querySelector('use').setAttribute('href', `${SPRITE}#${code}`);
  }

  function place(el, sq) {
    el.style.transform = at(sq);
  }

  // Makes the piece elements match the position at once, reusing the ones already in place.
  function syncPieces() {
    const board = model.board;
    const next = new Map();
    for (const [sq, el] of pieces) {
      if (board[sq] === el.dataset.code) next.set(sq, el); else el.remove();
    }
    for (const [sq, code] of Object.entries(board)) {
      if (next.has(sq)) continue;
      const el = makePiece(code);
      pieceLayer.append(el);
      next.set(sq, el);
    }
    pieces = next;
    for (const [sq, el] of pieces) place(el, sq);
  }

  // Lift, glide and land: the piece rises (scale 1.06, its shadow spreads), glides with
  // easeInOutCubic and settles back onto the paper.
  function glide(el, from, to, delay, onLand) {
    const a = at(from);
    const b = at(to);
    const total = LIFT_MS + GLIDE_MS + LAND_MS;
    const up = LIFT_MS / total;
    const down = (LIFT_MS + GLIDE_MS) / total;
    el.style.transform = b;
    el.classList.add('is-moving');
    track(el.animate([{ transform: a }, { transform: b }], { duration: GLIDE_MS, delay: LIFT_MS + delay, easing: EASE_IN_OUT_CUBIC, fill: 'backwards' }), () => {
      el.classList.remove('is-moving');
      onLand?.();
    });
    track(el.querySelector('.rb-pc-ink').animate([
      { transform: 'translateY(0) scale(1)', easing: 'ease-out' },
      { transform: 'translateY(-5%) scale(1.06)', offset: up },
      { transform: 'translateY(-5%) scale(1.06)', offset: down, easing: 'ease-in' },
      { transform: 'translateY(0) scale(1)' },
    ], { duration: total, delay }));
    track(el.querySelector('.rb-pc-shadow').animate([
      { transform: 'scale(1)', opacity: 1, easing: 'ease-out' },
      { transform: 'scale(1.35)', opacity: 0.5, offset: up },
      { transform: 'scale(1.35)', opacity: 0.5, offset: down, easing: 'ease-in' },
      { transform: 'scale(1)', opacity: 1 },
    ], { duration: total, delay }));
  }

  function effect(kind, sq, keyframes, options) {
    const el = h('span', { class: kind });
    fx.append(el);
    const T = at(sq);
    track(el.animate(keyframes.map((k) => ({ ...k, transform: `${T} ${k.transform}` })), { fill: 'both', ...options }), () => el.remove());
  }

  // A small ring of ink where a piece lands.
  const inkDrop = (sq, delay) => effect('rb-drop', sq, [
    { opacity: 0.8, transform: 'scale(0.3)' },
    { opacity: 0, transform: 'scale(1.3)' },
  ], { duration: 640, delay, easing: 'cubic-bezier(0.2, 0.6, 0.3, 1)' });

  const mist = (sq, delay) => effect('rb-mist', sq, [
    { opacity: 0, transform: 'scale(0.6)' },
    { opacity: 0.95, transform: 'scale(1.05)', offset: 0.3 },
    { opacity: 0, transform: 'translateY(-14%) scale(1.8)' },
  ], { duration: 780, delay, easing: 'ease-out' });

  // A capture dissolves into mist; stepping back, the piece condenses out of it again.
  function dissolve(el, sq, delay) {
    const T = at(sq);
    el.classList.add('is-leaving');
    track(el.animate([
      { opacity: 1, transform: T },
      { opacity: 0, transform: `${T} translateY(-10%) scale(1.08)` },
    ], { duration: 520, delay, easing: 'ease-out', fill: 'forwards' }), () => el.remove());
    mist(sq, delay);
  }

  function condense(el, sq, delay) {
    const T = at(sq);
    track(el.animate([
      { opacity: 0, transform: `${T} translateY(-10%) scale(1.08)` },
      { opacity: 1, transform: T },
    ], { duration: 460, delay, easing: 'ease-out', fill: 'backwards' }));
    mist(sq, Math.max(0, delay - 120));
  }

  // Animates one ply forward or back. Returns false (and touches nothing) when the elements on the
  // board do not lead to the model's position, so the caller draws it at once instead.
  function movePieces(plan) {
    const forward = plan.kind === 'step';
    const movers = plan.glides.map((g) => ({ ...g, el: pieces.get(g.from) }));
    const taken = forward && plan.capture ? pieces.get(plan.capture.sq) : null;
    if (movers.some((m) => !m.el) || (forward && plan.capture && !taken)) return false;
    const next = new Map(pieces);
    if (taken) next.delete(plan.capture.sq);
    for (const m of movers) next.delete(m.from);
    for (const m of movers) next.set(m.to, m.el);
    const codes = new Map([...next].map(([sq, el]) => [sq, el.dataset.code]));
    if (plan.promotion) codes.set(movers[0].to, forward ? plan.promotion.code : plan.promotion.pawn);
    if (!forward && plan.capture) codes.set(plan.capture.sq, plan.capture.code);
    const want = Object.entries(model.board);
    if (want.length !== codes.size || want.some(([sq, code]) => codes.get(sq) !== code)) return false;

    pieces = next;
    const lead = movers[0];
    if (plan.promotion) {
      lead.el.dataset.code = forward ? plan.promotion.code : plan.promotion.pawn;
      if (!forward) setArt(lead.el, plan.promotion.pawn);
    }
    movers.forEach((m, i) => glide(m.el, m.from, m.to, i ? 40 : 0, i || !forward || !plan.promotion ? null : () => setArt(lead.el, plan.promotion.code)));
    if (taken) dissolve(taken, plan.capture.sq, LIFT_MS + GLIDE_MS * 0.55);
    if (!forward && plan.capture) {
      const el = makePiece(plan.capture.code);
      pieceLayer.prepend(el);
      place(el, plan.capture.sq);
      pieces.set(plan.capture.sq, el);
      condense(el, plan.capture.sq, LIFT_MS + GLIDE_MS * 0.5);
    }
    if (forward) inkDrop(lead.to, LIFT_MS + GLIDE_MS - 20);
    return true;
  }

  // The last move's indigo wash on both squares, and the ring around a king in check.
  function drawMarks(plan, { pulse = true } = {}) {
    const m = model.move;
    washes.forEach((w, i) => {
      w.hidden = !m;
      if (!m) return;
      place(w, i ? m.to : m.from);
      if (plan) track(w.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, delay: plan.kind === 'step' ? LIFT_MS : 0, easing: 'ease-out', fill: 'backwards' }));
    });
    const sq = model.checkSquare;
    check.hidden = !sq;
    if (!sq) return;
    place(check, sq);
    if (!pulse || scrubbing || !canAnimate()) return;
    const timing = { duration: 950, iterations: 3, delay: plan?.kind === 'step' ? LIFT_MS + GLIDE_MS : 0, easing: 'ease-out' };
    track(check.querySelector('b').animate([{ opacity: 0.75, transform: 'scale(0.85)' }, { opacity: 0, transform: 'scale(1.5)' }], { ...timing, fill: 'both' }));
    track(check.querySelector('i').animate([{ transform: 'scale(1)' }, { transform: 'scale(1.07)', offset: 0.3 }, { transform: 'scale(1)' }], timing));
  }

  function makeStroke(move) {
    const s = strokeFor(move, model.flipped);
    const g = svg('g', { class: `rb-stroke rb-stroke-${move.color}`, transform: `translate(${r2(s.x)} ${r2(s.y)}) rotate(${r2(s.angle)})` });
    const draw = svg('g', { class: 'rb-stroke-draw' });
    draw.append(svg('path', { d: s.d }));
    g.append(draw);
    g.dataset.ply = String(move.ply);
    return g;
  }

  function drawIn(g, delay, duration) {
    track(g.firstChild.animate([{ transform: 'scaleX(0.05)', opacity: 0 }, { transform: 'scaleX(1)', opacity: 1 }], { duration, delay, easing: EASE_IN_OUT_CUBIC, fill: 'backwards' }));
  }

  function clearStrokes() {
    strokes.replaceChildren();
    strokeEls.clear();
  }

  // Each move's stroke, fading over the next moves; or, in the whole-game painting, every move.
  function drawStrokes(plan, { paint = false } = {}) {
    const want = new Map();
    const first = whole ? 1 : Math.max(1, model.index - FADE_PLIES + 1);
    const last = whole ? model.max : model.index;
    for (let p = first; p <= last; p += 1) want.set(p, strokeStrength(p, model.index, whole));
    for (const [ply, g] of strokeEls) {
      if (!want.has(ply)) { g.remove(); strokeEls.delete(ply); }
    }
    const alpha = whole ? WHOLE_ALPHA : STROKE_ALPHA;
    let added = false;
    for (const [ply, strength] of want) {
      let g = strokeEls.get(ply);
      if (!g) {
        g = makeStroke(model.game.moves[ply - 1]);
        strokeEls.set(ply, g);
        strokes.append(g);
        added = true;
        if (plan?.kind === 'step' && plan.ply === ply) drawIn(g, LIFT_MS, GLIDE_MS);
        else if (paint && canAnimate()) drawIn(g, ((ply - 1) / Math.max(1, model.max)) * PAINT_MS, 340);
      }
      g.style.opacity = (strength * alpha).toFixed(3);
    }
    if (added) strokes.append(...[...strokeEls.values()].sort((a, b) => a.dataset.ply - b.dataset.ply));
  }

  function drawCoords() {
    coords.replaceChildren();
    for (let i = 0; i < 8; i += 1) {
      const c = MARGIN + i * SQ + SQ / 2;
      const file = svg('text', { x: c, y: SHEET - 10.5, class: 'rb-coord', 'text-anchor': 'middle' });
      file.textContent = model.flipped ? FILES[7 - i] : FILES[i];
      const rank = svg('text', { x: 13, y: c + 3.4, class: 'rb-coord', 'text-anchor': 'middle' });
      rank.textContent = String(model.flipped ? i + 1 : 8 - i);
      coords.append(file, rank);
    }
  }

  // The timeline in its own units: x from 0 (the start) to the number of plies, y from -12 to 12.
  function drawTimeline() {
    const n = Math.max(1, model.max);
    timeline.setAttribute('viewBox', `0 -12 ${n} 24`);
    scrub.style.setProperty('--plies', String(n));
    const rnd = seeded(n * 131 + 7);
    const top = [];
    const bottom = [];
    const steps = 28;
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const w = (t < 0.04 ? 0.75 + t * 6 : 1 - t * 0.55) * (0.92 + rnd() * 0.16) * 1.05;
      const y = Math.sin(t * 5.3 + 0.7) * 0.25;
      top.push(`${r2(t * n)} ${r2(y - w)}`);
      bottom.push(`${r2(t * n)} ${r2(y + w)}`);
    }
    const base = `M${top.join('L')}L${bottom.reverse().join('L')}Z`;
    baseLine.setAttribute('d', base);
    pastBase.setAttribute('d', base);
    const d = materialTicks(model.game).map((t) => {
      const { top: a, bottom: b } = tickExtent(t.balance);
      return `M${t.ply} ${r2(a)}V${r2(b)}`;
    }).join('');
    ticks.setAttribute('d', d);
    pastTicks.setAttribute('d', d);
    range.max = String(model.max);
  }

  function drawMoves() {
    moves.replaceChildren();
    let row = null;
    model.game.moves.forEach((m) => {
      if (m.color === 'w' || !row) {
        row = h('li', { class: 'mv' }, h('span', { class: 'mv-n', 'aria-hidden': 'true' }, `${Math.ceil(m.ply / 2)}.`));
        if (m.color === 'b') row.append(h('span', { class: 'mv-gap', 'aria-hidden': 'true' }, '…'));
        moves.append(row);
      }
      row.append(h('button', { type: 'button', class: 'mv-b', 'data-ply': m.ply, 'aria-label': moveLabel(m.ply, m.san).replace('…', ' …') }, m.san));
    });
  }

  function drawNotes() {
    noteBox.replaceChildren(...notes.map((n) => h('li', {}, h('button', { type: 'button', class: 'note-b', 'data-ply': n.ply }, n.text))));
    noteBox.hidden = !notes.length;
  }

  // Everything that depends on the side the board is seen from.
  function redraw() {
    sheet.classList.toggle('is-flipped', model.flipped);
    drawCoords();
    for (const [sq, el] of pieces) place(el, sq);
    drawMarks(null, { pulse: false });
    clearStrokes();
    drawStrokes(null);
    render();
  }

  function render() {
    root.dataset.index = String(model.index);
    root.dataset.flipped = String(model.flipped);
    onPosition?.(model);
    caption.replaceChildren(h('strong', {}, model.index ? model.label : 'Start position'), ' ', h('span', {}, model.index ? model.caption : `${model.toMove} to move.`));
    sheet.setAttribute('aria-label', `${label}: ${model.index ? model.caption : 'start position.'} ${model.toMove} to move.`);
    range.value = String(model.index);
    range.setAttribute('aria-valuetext', model.index ? `${model.label}, ply ${model.index} of ${model.max}` : `Start position, before ply 1 of ${model.max}`);
    clipRect.setAttribute('width', String(model.index + 1));
    marker.setAttribute('x1', String(model.index));
    marker.setAttribute('x2', String(model.index));
    for (const b of moves.querySelectorAll('.mv-b')) {
      if (Number(b.dataset.ply) === model.index) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
    }
    const active = moves.querySelector('[aria-current="step"]');
    // Scroll the list itself, never the page.
    moves.scrollTop = active ? Math.max(0, active.offsetTop - moves.clientHeight / 2 + active.offsetHeight / 2) : 0;
    for (const b of noteBox.querySelectorAll('button')) {
      if (Number(b.dataset.ply) === model.index) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
    }
  }

  // Shows the model's ply, coming from ply `before`: one ply either way glides, anything else is
  // drawn at once (and so is everything while motion is paused).
  function show(before, animate) {
    settle();
    const plan = animate && !scrubbing && canAnimate() ? transition(model.game, before, model.index) : null;
    const moved = !!plan && plan.kind !== 'jump' && movePieces(plan);
    if (!moved) syncPieces();
    drawMarks(moved ? plan : null);
    drawStrokes(moved ? plan : null);
    render();
  }

  // ---- controls -------------------------------------------------------------------------------------

  function setPlaying(on) {
    playBtn.replaceChildren(icon(on ? 'pause' : 'play'));
    playBtn.setAttribute('aria-label', on ? 'Pause' : 'Play the moves');
    playBtn.title = on ? 'Pause' : 'Play the moves';
    root.dataset.playing = String(on);
  }

  function stop() {
    if (!timer) return;
    window.clearInterval(timer);
    timer = 0;
    setPlaying(false);
  }

  function play() {
    if (!model) return;
    if (timer) { stop(); return; }
    if (model.atEnd) {
      const before = model.index;
      model.first();
      show(before, false);
    }
    setPlaying(true);
    timer = window.setInterval(() => {
      const before = model.index;
      model.next();
      show(before, true);
      if (model.atEnd) stop();
    }, STEP_MS);
  }

  function setWhole(on) {
    whole = on;
    wholeBtn.setAttribute('aria-pressed', String(on));
    root.dataset.whole = String(on);
    settle();
    clearStrokes();
    drawStrokes(null, { paint: on });
  }

  // Turning the board: the sheet spins half a turn, tilting back in perspective as it goes, while
  // the pieces keep upright; at the end everything is redrawn from the other side.
  function turn() {
    settle();
    model.flip();
    flipBtn.setAttribute('aria-pressed', String(model.flipped));
    if (!canAnimate()) { redraw(); return; }
    const P = 'perspective(1600px)';
    const timing = { duration: TURN_MS, easing: EASE_IN_OUT_CUBIC, fill: 'forwards' };
    const spin = sheet.animate([
      { transform: `${P} rotateX(0deg) rotate(0deg) scale(1)` },
      { transform: `${P} rotateX(16deg) rotate(90deg) scale(0.9)`, offset: 0.5 },
      { transform: `${P} rotateX(0deg) rotate(180deg) scale(1)` },
    ], timing);
    const along = [...pieces.values()].map((el) => el.firstChild.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(-180deg)' }], timing));
    along.push(shadow.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(0.88)', opacity: 0.5, offset: 0.5 }, { transform: 'scale(1)', opacity: 1 }], timing));
    along.push(coords.animate([{ opacity: 1 }, { opacity: 0, offset: 0.16 }, { opacity: 0 }], timing));
    root.dataset.turning = 'true';
    track(spin, () => {
      delete root.dataset.turning;
      redraw();
      along.forEach((a) => a.cancel());
      spin.cancel();
      if (canAnimate()) track(coords.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 280, easing: 'ease-out' }));
    });
  }

  function go(i, animate = true) {
    stop();
    const before = model.index;
    model.go(i);
    show(before, animate);
  }

  function act(action) {
    if (!model) return;
    if (action === 'play') { play(); return; }
    if (action === 'whole') { setWhole(!whole); return; }
    stop();
    if (action === 'flip') { turn(); return; }
    const before = model.index;
    model.act(action);
    show(before, true);
  }

  scope.on(root, 'click', (e) => {
    const target = e.target instanceof Element ? e.target.closest('button') : null;
    if (!model || !target || !root.contains(target) || target.disabled) return;
    if (target.dataset.act) act(target.dataset.act);
    else if (target.dataset.ply) go(Number(target.dataset.ply));
  });
  scope.on(root, 'keydown', (e) => {
    if (!model || (e.target instanceof Element && e.target.closest('input, textarea, select'))) return;
    const action = keyAction(e.key, e);
    if (!action) return;
    e.preventDefault();
    act(action);
  });
  // The range input moves through the game: a drag or a click jumps, a single arrow key glides.
  scope.on(range, 'input', () => { if (model) go(Number(range.value), true); });
  scope.on(range, 'pointerdown', () => { scrubbing = true; });
  const release = () => { scrubbing = false; };
  scope.on(range, 'pointerup', release);
  scope.on(range, 'pointercancel', release);
  scope.on(range, 'change', release);
  scope.on(window, 'pointerup', release);
  scope.add(() => { stop(); settle(); });

  return {
    get model() { return model; },
    // game: a successfully read game (pgn.js readGame).
    // options: { source: { label, url, note }, notes, startAt: 'end' | 'start' | ply, flipped }.
    load(game, { source: src = null, notes: withNotes = true, startAt = 'end', flipped = false } = {}) {
      stop();
      settle();
      model = new ReplayModel(game, { flipped });
      notes = withNotes ? annotate(game) : [];
      model.go(startAt === 'end' ? model.max : startAt === 'start' ? 0 : startAt);
      root.dataset.state = 'ready';
      layout.hidden = false;
      empty.hidden = true;
      flipBtn.setAttribute('aria-pressed', String(model.flipped));
      const art = images();
      if (!paper.style.backgroundImage) {
        paper.style.backgroundImage = `url("${art.sheet}")`;
        washes.forEach((w, i) => { w.style.backgroundImage = `url("${art.washes[i]}")`; });
      }
      pieceLayer.replaceChildren();
      fx.replaceChildren();
      pieces = new Map();
      syncPieces();
      sheet.classList.toggle('is-flipped', model.flipped);
      drawCoords();
      drawTimeline();
      drawMoves();
      drawNotes();
      summary.textContent = withNotes ? endSummary(game) : '';
      summary.hidden = !withNotes;
      source.replaceChildren();
      if (src) {
        source.append('Source: ', src.url
          ? h('a', { href: src.url, target: '_blank', rel: 'noopener noreferrer' }, src.label, ' ', h('span', { 'aria-hidden': 'true' }, '↗'))
          : src.label);
        if (src.note) source.append(` ${src.note}`);
      }
      source.hidden = !src;
      clearStrokes();
      drawStrokes(null);
      drawMarks(null, { pulse: false });
      render();
      return model;
    },
    goTo(i) { if (model) go(i); },
    pause() { stop(); settle(); },
    focus() { board.focus({ preventScroll: true }); },
    // Shows a message instead of the board (a game that cannot be read, nothing selected yet).
    clear(message) {
      stop();
      settle();
      model = null;
      root.dataset.state = 'empty';
      layout.hidden = true;
      empty.textContent = message || 'No game loaded.';
      empty.hidden = false;
    },
    destroy() { stop(); settle(); model = null; root.replaceChildren(); },
  };
}
