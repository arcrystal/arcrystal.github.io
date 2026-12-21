// The public book and the local writing desk share one board. The caller
// chooses which legal moves are available and what a played move does.
import { Chess, SQUARES } from '../../../static/vendor/chess/chess.js';
import { moveLabel } from './pgn.js';
import { keyAction } from './replay-model.js';
import { writePgn } from './repertoire-model.js';

const sprite = new URL('../study-pieces.svg', import.meta.url).href;
const names = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };
const color = side => side === 'w' ? 'White' : 'Black';
const paths = {
  first: 'M5 5v14 M18 5l-8 7 8 7', prev: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7', last: 'M19 5v14 M6 5l8 7-8 7',
  play: 'M7 4l13 8-13 8Z', pause: 'M6 5h4v14H6z M14 5h4v14h-4z',
  flip: 'M3 9a9.5 9.5 0 0 1 16-3l2 3 M21 3v6h-6 M21 15a9.5 9.5 0 0 1-16 3l-2-3 M3 21v-6h6',
  down: 'M6 9l6 6 6-6', download: 'M12 3v12m-5-5 5 5 5-5 M4 16v4h16v-4',
  branch: 'M5 3v9q0 5 5 5h10m-4-4 4 4-4 4 M5 11q1-4 6-4h9m-4-4 4 4-4 4',
};
export function icon(name) {
  const solid = name === 'play' || name === 'pause';
  return `<svg aria-hidden="true" viewBox="0 0 24 24" width="21" height="21" fill="${solid ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="${solid ? 1 : 2}" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
}

function piece({ type, color }) {
  return `<svg class="book-piece ${color}" aria-hidden="true" viewBox="0 0 48 48"><use href="${sprite}#${type}"/></svg>`;
}

// Group adjacent course lines without reordering the user's main line or
// changing the mapping from selectedIndex to the saved book.
export function lineOptions(lines) {
  const options = document.createDocumentFragment();
  let parent = options;
  lines.forEach(({ name, source }, index) => {
    if (!source) parent = options;
    else if (source !== lines[index - 1]?.source) {
      parent = document.createElement('optgroup');
      parent.label = 'ChessMood · ' + source;
      options.append(parent);
    }
    parent.append(new Option(name, index));
  });
  return options;
}

export function downloadLine(opening, line) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([writePgn(opening, line)], { type: 'application/x-chess-pgn' }));
  const position = opening.lines.indexOf(line);
  a.download = opening.id + '-' + (position < 0 ? 'analysis' : position + 1) + '.pgn';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// Preserve focus on move buttons while the board is stepping through a line.
export function notation(root, moves, ply) {
  const key = moves.join(' ');
  if (root.dataset.moves !== key) {
    root.dataset.moves = key;
    root.replaceChildren();
    for (let i = 0; i < moves.length; i += 2) {
      const pair = document.createElement('span');
      const number = document.createElement('small');
      number.textContent = (i / 2 + 1) + '.';
      pair.append(number);
      for (let j = i; j < Math.min(i + 2, moves.length); j++) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.ply = j + 1;
        button.textContent = moves[j];
        button.setAttribute('aria-label', moveLabel(j + 1, moves[j]));
        pair.append(button);
      }
      root.append(pair);
    }
  }
  root.querySelector('[aria-current]')?.removeAttribute('aria-current');
  const active = root.querySelector(`[data-ply="${ply}"]`);
  active?.setAttribute('aria-current', 'step');
  if (!ply) root.scrollTop = 0;
  if (active && root.scrollHeight > root.clientHeight) {
    const rect = root.getBoundingClientRect(), step = active.getBoundingClientRect();
    if (step.bottom > rect.bottom || step.top < rect.top) root.scrollTop += step.top - rect.top - 10;
  }
}

// One square is 100 units. Moves on the same ray (e.g. ...d6 and ...d5)
// take parallel tracks so each arrow has a visible start and tip.
function drawArrows(layer, arrows, legal, indexOf) {
  const marks = [];
  for (const { san, kind, played } of arrows) {
    // A just-played mistake is no longer in the list of legal moves.
    const move = played ?? legal.find(m => m.san === san);
    if (!move) continue;
    const { from, to, captured } = move;
    const a = indexOf(from), b = indexOf(to);
    const dx = b % 8 - a % 8, dy = (b >> 3) - (a >> 3);
    const angle = Math.atan2(dy, dx) * 180 / Math.PI;
    const length = Math.hypot(dx, dy) * 100;
    marks.push({ from, to, san, kind, a, angle, length, captured, played });
  }
  layer.replaceChildren();
  for (const mark of marks) {
    const { from, to, san, kind, a, angle, length, captured, played } = mark;
    const ray = marks.filter(m => m.from === from && m.angle === angle);
    const offset = (ray.indexOf(mark) - (ray.length - 1) / 2) * Math.min(36, 72 / ray.length);
    const trim = played || captured || marks.some(m => m.to === to && m.from !== from) ? 23 : 10;
    const tip = length - trim, base = tip - 30;
    const path = document.createElementNS(layer.namespaceURI, 'path');
    Object.assign(path.dataset, { from, to, san, kind });
    if (played) path.dataset.played = '';
    path.setAttribute('transform', `translate(${(a % 8) * 100 + 50} ${(a >> 3) * 100 + 50}) rotate(${angle}) translate(0 ${offset})`);
    path.setAttribute('d', `M31 -10 H${base} V-23 L${tip} 0 L${base} 23 V10 H31 A10 10 0 0 1 31 -10 Z`);
    layer.append(path);
  }
}

export function study(root, { onMove, onSeek, onFlip, paused = () => false }) {
  const labels = { first: 'First position', prev: 'Previous move', play: 'Play line', next: 'Next move', last: 'Last position', flip: 'Flip board' };
  root.innerHTML = `
    <div class="book-field">
      <div class="book-grid" role="group" aria-label="Chessboard. Left and right step through moves. Down goes to the start, up to the end. Hold Shift with arrows to reach a square and press Enter to choose it."></div>
      <svg class="book-arrows" viewBox="0 0 800 800" aria-hidden="true"></svg>
      <div class="book-promotion" role="group" aria-label="Choose a promotion" hidden></div>
    </div>
    <div class="book-transport">
      <span class="book-turn" aria-live="polite" aria-atomic="true"></span>
      ${Object.entries(labels).map(([act, label]) => `<button type="button" data-act="${act}" title="${label}" aria-label="${label}">${icon(act)}</button>`).join('')}
    </div>
    <p class="book-feedback" role="status"></p>`;
  const grid = root.querySelector('.book-grid'), promote = root.querySelector('.book-promotion');
  const arrows = root.querySelector('.book-arrows');
  const feedback = root.querySelector('.book-feedback'), status = root.querySelector('.book-turn');
  const buttons = Object.fromEntries([...root.querySelectorAll('[data-act]')].map(b => [b.dataset.act, b]));
  for (const [act, key] of Object.entries({ first: 'Down', prev: 'Left', next: 'Right', last: 'Up' })) {
    buttons[act].setAttribute('aria-keyshortcuts', 'Arrow' + key);
    buttons[act].title += ' (' + key + ' arrow)';
  }
  buttons.flip.insertAdjacentHTML('beforeend', '<span>Flip</span>');
  const squares = Array.from({length: 64}, (_, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'book-cell ' + ((i + (i >> 3)) % 2 ? 'green' : 'light');
    b.tabIndex = i === 52 ? 0 : -1;
    grid.append(b);
    return b;
  });
  const game = new Chess();
  let ply = 0, count = 0, moves = [], flipped = false, legal = [], selected = '', drag, timer, choice;
  let suggestions = [], ignoreClick = false, dropped = false;
  const at = i => SQUARES[flipped ? 63 - i : i];
  const indexOf = sq => flipped ? 63 - SQUARES.indexOf(sq) : SQUARES.indexOf(sq);
  const cell = sq => squares[indexOf(sq)];
  const focus = b => {
    grid.querySelector('[tabindex="0"]').tabIndex = -1;
    b.tabIndex = 0;
    b.focus({ preventScroll: true });
  };
  const animated = () => !paused() && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  function pause() {
    clearInterval(timer);
    timer = null;
    buttons.play.setAttribute('aria-label', buttons.play.title = labels.play);
    buttons.play.innerHTML = icon('play');
  }
  function point(san) {
    if (san && arrows.lastElementChild?.dataset.san === san && arrows.classList.contains('preview')) return;
    const preview = legal.find(move => move.san === san);
    let focused;
    for (const arrow of arrows.children) {
      const active = arrow.dataset.san === san;
      arrow.classList.toggle('active', active);
      if (active) focused = arrow;
    }
    arrows.classList.toggle('preview', !!focused);
    if (focused) arrows.append(focused);
    for (const b of squares) b.classList.toggle('hint', !!preview && [preview.from, preview.to].includes(b.dataset.sq));
  }
  function select(sq = '') {
    selected = sq;
    arrows.classList.toggle('selecting', !!sq);
    for (const arrow of arrows.children) arrow.classList.toggle('candidate', arrow.dataset.from === sq);
    feedback.textContent = '';
    promote.hidden = true;
    choice = null;
    for (const b of squares) {
      b.setAttribute('aria-pressed', String(b.dataset.sq === sq));
      b.classList.toggle('target', !!sq && legal.some(m => m.from === sq && m.to === b.dataset.sq));
    }
  }
  function activate(sq) {
    pause();
    const targets = legal.filter(m => m.from === selected && m.to === sq);
    if (targets.length === 1) return onMove(targets[0].san);
    if (targets.length > 1) {
      choice = targets;
      promote.innerHTML = targets.map((m, i) => `<button type="button" data-index="${i}" aria-label="Promote to ${names[m.promotion]}">${piece({ type: m.promotion, color: m.color })}</button>`).join('') + '<button type="button" aria-label="Cancel promotion">×</button>';
      promote.hidden = false;
      promote.firstElementChild.focus({ preventScroll: true });
      return;
    }
    if (sq === selected) return select();
    if (legal.some(m => m.from === sq)) return select(sq);
    if (selected) {
      feedback.textContent = 'Choose a marked square or select another piece.';
      return;
    }
    feedback.textContent = !legal.length ? status.textContent : `Choose a ${color(game.turn()).toLowerCase()} piece.`;
    if (legal.length) for (const b of squares) b.classList.toggle('hint', legal.some(m => m.from === b.dataset.sq));
  }
  function cancelPromotion() {
    if (choice) { focus(cell(selected)); select(); }
  }
  promote.onclick = e => {
    const b = e.target.closest('button');
    if (!b || !choice) return;
    const move = choice[b.dataset.index];
    cancelPromotion();
    if (move) onMove(move.san);
  };
  promote.onkeydown = e => { if (e.key === 'Escape') cancelPromotion(); };

  function endDrag() {
    if (!drag) return;
    const { id, image, source, target } = drag;
    drag = null;
    image?.remove();
    target?.classList.remove('drop');
    source.classList.remove('dragging');
    if (source.hasPointerCapture(id)) source.releasePointerCapture(id);
    if (image) ignoreClick = true;
  }
  const underPointer = e => {
    const b = document.elementFromPoint(e.clientX, e.clientY)?.closest('.book-cell');
    return grid.contains(b) ? b : null;
  };
  grid.oncontextmenu = e => { if (drag) e.preventDefault(); };
  grid.onpointerdown = e => {
    if (e.button !== 0 || !e.isPrimary) return;
    const b = e.target.closest('button');
    if (!b) return;
    endDrag();
    settle();
    ignoreClick = false;
    cancelPromotion();
    pause();
    point();
    focus(b);
    if (!legal.some(m => m.from === b.dataset.sq)) return;
    drag = { source: b, id: e.pointerId, x: e.clientX, y: e.clientY };
    b.setPointerCapture(e.pointerId);
  };
  grid.onpointermove = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const { source, x, y } = drag;
    if (!drag.image && Math.hypot(e.clientX - x, e.clientY - y) > 5) {
      select(source.dataset.sq);
      const img = drag.image = source.querySelector('svg').cloneNode(true);
      img.classList.add('book-ghost');
      source.classList.add('dragging');
      grid.parentElement.append(img);
    }
    if (drag.image) {
      const r = grid.getBoundingClientRect();
      // Keep the destination visible underneath a fingertip.
      const offset = e.pointerType === 'touch' ? 90 : 50;
      drag.image.style.transform = `translate(${e.clientX-r.left}px,${e.clientY-r.top}px) translate(-50%, -${offset}%)`;
      const b = underPointer(e);
      if (b !== drag.target) {
        drag.target?.classList.remove('drop');
        drag.target = b;
        b?.classList.add('drop');
      }
    }
  };
  grid.onpointerup = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const { image, source, x, y } = drag;
    const moved = image || Math.hypot(e.clientX - x, e.clientY - y) > 5;
    endDrag();
    if (!moved) return;
    // A captured pointer also dispatches click on the source after release.
    ignoreClick = true;
    if (!image) select(source.dataset.sq);
    const b = underPointer(e);
    if (!b?.classList.contains('target')) return select();
    dropped = true;
    try { activate(b.dataset.sq); }
    finally { dropped = false; }
  };
  grid.onlostpointercapture = grid.onpointercancel = e => {
    if (drag?.id !== e.pointerId) return;
    endDrag();
    select();
  };
  grid.onclick = e => {
    if (ignoreClick && e.detail) { ignoreClick = false; return; }
    const b = e.target.closest('button');
    if (b) { point(); activate(b.dataset.sq); }
  };
  grid.onkeydown = e => {
    const dir = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -8, ArrowDown: 8 }[e.key];
    if (dir && e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey) {
      e.preventDefault();
      e.stopPropagation();
      const index = squares.indexOf(e.target), next = index + dir;
      if (Math.abs(dir) === 1 && (next >> 3) !== (index >> 3)) return;
      if (squares[next]) focus(squares[next]);
    } else if (e.key === 'Escape') { endDrag(); select(); point(); }
  };

  const animations = [];
  let captured;
  function settle() {
    for (const animation of animations) animation.cancel();
    animations.length = 0;
    captured?.remove();
    captured = null;
  }
  // Measure the piece before the grid changes. An immediate undo can then
  // turn it around in flight, without snapping it to its destination first.
  function movement({ move, back }) {
    const paths = [];
    const glide = (a, b, lift = false) => {
      const from = cell(back ? b : a), to = cell(back ? a : b);
      const start = (from.firstElementChild || from).getBoundingClientRect();
      const end = to.getBoundingClientRect();
      if (!end.width) return;
      // The piece is smaller than its square. Travel between centers, even
      // when reversing an animation before it has reached the next square.
      const x = start.left - end.left + (start.width - end.width) / 2;
      const y = start.top - end.top + (start.height - end.height) / 2;
      paths.push({ to, x, y, lift, size: end.width });
    };
    if (!dropped) glide(move.from, move.to, move.isKingsideCastle() || move.isQueensideCastle());
    const rank = move.from[1];
    if (move.isKingsideCastle()) glide('h' + rank, 'f' + rank);
    if (move.isQueensideCastle()) glide('a' + rank, 'd' + rank);
    if (!paths.length) return;
    const taken = move.captured && cell(move.isEnPassant() ? move.to[0] + rank : move.to);
    const victim = taken && !back && taken.firstElementChild;
    return () => {
      const distance = Math.max(...paths.map(({ x, y, size }) => Math.hypot(x, y) / size));
      const duration = paths.length > 1 ? 520 : Math.min(540, 255 + distance * 63);
      for (const { to, x, y, lift, size } of paths) {
        // On castling, lift the king just enough to read it crossing the rook.
        const arc = lift ? size * (indexOf(to.dataset.sq) < 8 ? .46 : -.46) : 0;
        const frames = (lift ? [0, .25, .5, .75, 1] : [0, 1]).map(t => ({
          transform: `translate(${x * (1-t)}px, ${(y + arc * 4 * t) * (1-t)}px)`,
          zIndex: lift ? 4 : 3,
        }));
        animations.push(to.firstElementChild.animate(frames, { duration, easing: 'cubic-bezier(.27,.1,.23,1)' }));
      }
      // Leave the victim on its square until the capturing piece arrives.
      if (victim) {
        captured = victim;
        taken.append(victim);
        const fade = victim.animate([{ opacity: 1, offset: .53 }, { opacity: 0 }], { duration, fill: 'forwards' });
        fade.onfinish = () => victim.remove();
        animations.push(fade);
      } else if (taken && back) {
        animations.push(taken.firstElementChild.animate([{ opacity: 0 }, { opacity: 1, offset: .6 }], { duration }));
      }
      if (arrows.childElementCount) {
        animations.push(arrows.animate([{ opacity: 0 }, { opacity: 0, offset: .7 }, { opacity: 1 }], { duration: duration + 90 }));
      }
    };
  }
  function draw(last, motion) {
    const animate = motion && animated() ? movement(motion) : null;
    settle();
    endDrag();
    point();
    select();
    const check = game.inCheck();
    status.dataset.turn = game.turn();
    status.textContent = game.isCheckmate() ? 'Mate' : game.isStalemate() ? 'Stalemate' :
      color(game.turn()) + (check ? ' in check' : ' to move');
    for (const [i, b] of squares.entries()) {
      const sq = at(i), man = game.get(sq);
      b.dataset.sq = sq;
      b.dataset.rank = i % 8 ? '' : sq[1];
      b.dataset.file = i < 56 ? '' : sq[0];
      b.classList.toggle('last', last?.from === sq || last?.to === sq);
      b.classList.toggle('available', legal.some(m => m.from === sq));
      b.classList.toggle('check', check && man?.type === 'k' && man.color === game.turn());
      b.setAttribute('aria-label', sq + (man ? ' ' + color(man.color) + ' ' + names[man.type] : ' empty'));
      const code = man ? man.color + man.type : '';
      if (b.dataset.piece !== code) {
        b.dataset.piece = code;
        b.innerHTML = man ? piece(man) : '';
      }
    }
    drawArrows(arrows, suggestions, legal, indexOf);
    animate?.();
    buttons.first.disabled = buttons.prev.disabled = ply === 0;
    buttons.next.disabled = buttons.last.disabled = ply === count;
    buttons.play.disabled = !count;
    buttons.flip.setAttribute('aria-pressed', String(flipped));
    root.dataset.ply = ply;
    root.dataset.flipped = flipped;
  }
  const played = [];
  function show(line, index, { side, allowed, arrows = [] } = {}) {
    const back = index < ply;
    const prev = played.at(-1);
    // Keep the common part of a variation in chess.js. Normal stepping
    // makes or undoes just one move even in a long line.
    let common = 0;
    while (common < Math.min(ply, index) && moves[common] === line.moves[common]) common++;
    const sameView = side == null || flipped === (side === 'black');
    const single = sameView && root.dataset.ply != null && Math.abs(index - ply) === 1 && common === Math.min(ply, index);
    while (played.length > common) { game.undo(); played.pop(); }
    while (played.length < index) played.push(game.move(line.moves[played.length], {strict: true}));
    const last = played.at(-1);
    moves = line.moves.slice();
    count = moves.length;
    ply = index;
    if (side) flipped = side === 'black';
    legal = game.moves({verbose: true}).filter(m => !allowed || allowed.includes(m.san));
    const fen = game.fen();
    suggestions = typeof arrows === 'function' ? arrows(fen, last) : arrows;
    draw(last, single && {move: back ? prev : last, back});
    if (timer && ply === count) pause();
    return fen;
  }
  function action(act) {
    if (act === 'play' && !timer && count) {
      if (ply === count) onSeek(0);
      buttons.play.innerHTML = icon('pause');
      buttons.play.setAttribute('aria-label', buttons.play.title = 'Pause line');
      timer = setInterval(() => { if (document.hidden || !root.isConnected) pause(); else onSeek(ply+1); }, 1450);
      return;
    }
    pause();
    if (act === 'flip') {
      if (onFlip) return onFlip();
      flipped = !flipped;
      draw(played.at(-1));
      return;
    }
    const index = { first: 0, prev: ply-1, next: ply+1, last: count }[act];
    if (index >= 0 && index <= count) onSeek(index);
  }
  root.querySelector('.book-transport').onclick = e => {
    const b = e.target.closest('button');
    if (b) action(b.dataset.act);
  };
  const keyboard = (e, container) => {
    const act = keyAction(e.key, e);
    if (!act || e.defaultPrevented || e.target.isContentEditable ||
        e.target.closest('input, select, textarea, dialog') || !promote.hidden) return;
    // Allow stepping without a preliminary click while the board is in view.
    // Leave page scrolling and shortcuts alone elsewhere on the site.
    if (!container.contains(e.target)) {
      if (!e.key.startsWith('Arrow') || e.shiftKey || !e.target.matches('body, html, main, #repertoire')) return;
      const { top, height } = grid.getBoundingClientRect();
      const center = top + height / 2;
      if (!height || center < 0 || center > innerHeight) return;
    }
    e.preventDefault();
    action(act);
  };
  return { show, pause, point, keyboard };
}
