// The same position is sampled for the paper diagram and the 3D landing.
// No rating service, autoplay loop or second clock is involved.
import { FILES, TYPES, SCOTCH, scotchAt, scotchBuilt, squareOf } from './scene/staunton.js';
import { D4, rememberScotch, sendScotch, takeScotch } from '../../chess/page/lib/scotch.js';

const { lead, ply, move, melt } = SCOTCH;

// Play only the requested segment. In particular, let the wash settle on
// d4 without the next pawn moving, even after a long frame or a tab switch.
export function scotchFrame(plies, from, to, elapsed) {
  const line = plies.slice(0, to);
  const first = lead + from * ply;
  const end = lead + (to - 1) * ply + move + melt;
  const t = first + (elapsed - (from ? 120 : 230)) * (from ? 1.1 : 2);
  const done = t >= end;
  const index = done ? to : Math.max(from, Math.floor((t - lead - move) / ply) + 1);
  const position = done ? scotchBuilt(line) : scotchAt(Math.max(0, t), line);
  if (position.marks) {
    if (done) position.marks.age = melt;
    if (position.marks.to === 'd4') position.marks.from = 'd4';
  }
  return { index: Math.min(to, index), position, done };
}

// Slot order is permanent, including captured pieces. Only write a transform
// on a moving piece. A replay can put the original 32 back in one paint.
function paperBoard(board) {
  const pieces = board.querySelector('[data-pieces]');
  const marks = board.querySelector('[data-marks]');
  const ns = 'http://www.w3.org/2000/svg';
  const uses = scotchAt(0).slots.map(s => {
    const use = document.createElementNS(ns, 'use');
    use.setAttribute('href', '#' + (s.black ? 'b' : 'w') + TYPES[s.type]);
    use.setAttribute('width', '45');
    use.setAttribute('height', '45');
    return use;
  });
  pieces.replaceChildren(...uses);
  let prev;
  return pos => {
    if (pos === prev) return;
    pos.slots.forEach((s, i) => {
      const p = prev?.slots[i];
      if (p && p.x === s.x && p.z === s.z && p.melt === s.melt) return;
      const use = uses[i];
      use.setAttribute('transform', `translate(${45 * (s.x + 3.5)} ${45 * (s.z + 3.5)})`);
      use.style.opacity = Math.max(0, 1 - s.melt);
      if (s.melt) use.removeAttribute('data-sq');
      else use.dataset.sq = squareOf(s.file, s.rank);
    });
    const sq = pos.marks?.to;
    if (!prev || sq !== prev.marks?.to) {
      marks.replaceChildren();
      if (sq) {
        const rect = document.createElementNS(ns, 'rect');
        const attrs = { class: 'pv-hl', x: FILES.indexOf(sq[0]) * 45, y: (8 - Number(sq[1])) * 45, width: 45, height: 45 };
        for (const [k, v] of Object.entries(attrs)) rect.setAttribute(k, v);
        marks.append(rect);
      }
    }
    prev = pos;
  };
}

export function scotchPreview(board, { scope, motion }) {
  const band = board.closest('.band');
  const wrap = board.querySelector('.pv-board-wrap');
  const plies = board.dataset.plies.split(' ');
  const moves = board.querySelector('[data-moves]');
  const notation = moves.textContent.split(' ').filter(word => !word.endsWith('.'));
  const caption = board.querySelector('[data-scotch-caption]');
  const question = caption.textContent;
  const answer = board.querySelector('[data-scotch-answer]');
  const reply = board.querySelector('[data-scotch-reply]');
  const replay = board.querySelector('[data-scotch-replay]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const path = location.pathname;
  const paper = paperBoard(board);
  const still = () => motion.paused || reduced.matches;
  const waiting = () => band.parentElement.classList.contains('seam-wrap') && !whole;
  const initial = scotchAt(0);
  let restored = takeScotch();
  let whole = false, seen = false, begun = false, gl = false;
  let animation = 0, goal = D4, index = -1, position = initial;
  answer.hidden = true;
  board.querySelector('.ch-controls').hidden = false;

  function render(frame) {
    position = frame.position;
    // The page turn lifts this drawing out of the WebGL overlay.
    paper(position);
    if (index === frame.index) return;
    index = frame.index;
    board.dataset.index = String(index);
    const text = index < D4 ? 'The Scotch Game' : index === D4 ? question
      : index === D4 + 1 ? 'Black takes the pawn.' : answer.textContent;
    if (text !== caption.textContent) caption.textContent = text;
    moves.textContent = notation.slice(0, index).map((move, i) => i % 2 ? move : `${1 + i / 2}. ${move}`).join(' ') || 'White to move';
  }

  function stop() {
    cancelAnimationFrame(animation);
    animation = 0;
  }
  function run(from, to, animate) {
    stop();
    goal = to;
    begun = true;
    const started = performance.now();
    const step = now => {
      const frame = scotchFrame(plies, from, to, animate ? now - started : Infinity);
      render(frame);
      if (frame.done) {
        animation = 0;
        if (path === location.pathname) rememberScotch(index);
      } else animation = requestAnimationFrame(step);
    };
    step(started);
  }

  function sync() {
    if (waiting()) {
      stop();
      begun = false;
      render({ index: 0, position: initial });
      return;
    }
    if (begun) {
      if (animation && (still() || !seen)) run(0, goal, false);
      if (seen) restored = null;
      return;
    }
    if (restored || still()) {
      run(0, restored?.index ?? D4, false);
      if (seen) restored = null;
    } else if (seen) run(0, D4, true);
    else render({ index: 0, position: initial });
  }
  scope.on(reply, 'click', () => run(D4, plies.length, !still()));
  scope.on(replay, 'click', () => run(0, D4, !still()));
  scope.on(document, 'section-leave', ({ detail }) => {
    const link = detail?.link;
    if (link?.hash === '#opening-scotch' && animation) run(0, goal, false);
    sendScotch(link, index);
  });
  scope.on(band, 'band:surfaced', () => { whole = true; sync(); });
  scope.on(band, 'band:unsurfaced', () => { whole = false; sync(); });
  scope.on(reduced, 'change', sync);
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(entries => {
      seen = entries.at(-1).intersectionRatio >= .2;
      sync();
    }, { threshold: .2 });
    io.observe(wrap);
    scope.add(() => io.disconnect());
  } else seen = true;
  scope.add(stop);
  sync();
  return {
    setGL(on) {
      if (on !== gl) {
        gl = on;
        wrap.classList.toggle('is-gl', gl);
      }
    },
    setMotion() { whole = false; sync(); },
    position() { return waiting() ? initial : position; },
  };
}
