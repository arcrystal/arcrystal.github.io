import { COURSES } from './repertoire-model.js';
import { guide, lessonStart, follow, truncate } from './repertoire-guide.js';
import { study, icon, notation, downloadLine, lineOptions } from './study.js';
import { analysis } from './analysis.js';
import { moveLabel } from './pgn.js';

const featured = {
  black: [['dutch-attack', 'Dutch'], ['french-attack', 'French']],
  white: [['scotch', 'Scotch'], ['grand-prix', 'Grand Prix'], ['caro-kann-exchange', 'Caro-Kann Exchange']],
};
const labels = {
  course: 'ChessMood', recommended: 'My line', mistake: 'Mistake', reply: 'Reply', personal: 'My line', warning: 'Avoid',
};

function preview({line, ply}, offset) {
  return line.moves.slice(ply + 1, ply + 5).map((san, i) => {
    const n = offset + i + 2;
    return i && n % 2 === 0 ? san : moveLabel(n, san);
  }).join(' ');
}

// Keep the citation in the position comment so it travels with PGN exports
// and editor saves. Only separate the source visually in the reader.
function showNote(element, text) {
  const citation = / \[([^\[\]]*\b(?:PDF|PGN)\b[^\[\]]*)\]$/.exec(text);
  element.textContent = citation ? text.slice(0, citation.index) : text;
  if (citation) {
    const source = document.createElement('small');
    source.textContent = citation[1];
    element.append(source);
  }
}

function viewer(root, book, paused) {
  root.innerHTML = `
    <div class="book-desk">
      <div class="book-stack">
        <div class="book-stage"></div>
        <div data-analysis></div>
      </div>
    </div>
    <div class="book-panel">
      <div class="book-intro">
        <div class="book-sides" role="group" aria-label="Repertoire side">
          <button type="button" data-side="black">Black</button>
          <button type="button" data-side="white">White</button>
        </div>
        <label class="book-filter"><input type="checkbox"><span>ChessMood only</span></label>
        <div class="book-shortcuts" role="group" aria-label="Featured openings"></div>
        <label class="book-picker"><span></span>${icon('down')}<select aria-label="Choose an opening"></select></label>
      </div>
      <div class="book-key">
        <span data-kind="course">ChessMood</span><span data-kind="reply">Reply</span>
        <span data-kind="mistake">Mistake</span><span data-kind="personal" hidden>My line</span>
        <span data-kind="warning" hidden>Avoid</span>
        <button type="button" aria-pressed="true" title="Show or hide move arrows">Arrows</button>
      </div>
      <p class="book-annotation" aria-live="polite"></p>
      <div class="book-replies">
        <div class="book-reply-head">
          <div class="book-label"></div>
          <button class="book-return" type="button" hidden></button>
        </div>
        <div class="book-choices"></div>
      </div>
      <div class="book-score">
        <label class="book-picker"><span></span>${icon('down')}<select aria-label="Choose a line"></select></label>
        <button class="book-download" type="button" title="Download this line with notes" aria-label="Download line as PGN">${icon('download')} PGN</button>
      </div>
      <div class="book-moves" role="group" aria-label="Moves in this line"></div>
      <a class="book-course" target="_blank" rel="noopener noreferrer" hidden></a>
    </div>`;
  const $ = s => root.querySelector(s);
  const openingSelect = $('.book-intro select'), lineSelect = $('.book-score select');
  const note = $('.book-annotation'), moves = $('.book-moves'), branches = $('.book-choices');
  const heading = $('.book-replies .book-label'), jump = $('.book-return');
  const filter = $('.book-filter input'), course = $('.book-course'), arrows = $('.book-key button');
  const shortcuts = $('.book-shortcuts');
  const engine = analysis($('[data-analysis]'));
  const memory = {};
  let side, orientation, catalog, opening, lines, selected, path, ply, options, resume;
  const board = study($('.book-stage'), {
    onMove: advance, onSeek: render, paused,
    onFlip: () => switchSide(side === 'black' ? 'white' : 'black'),
  });
  const included = line => !filter.checked || line.source;
  function listOpenings() {
    catalog = book.openings.filter(o => o.side === side && o.lines.some(included));
    const primary = featured[side].map(([id]) => catalog.find(o => o.id === id)).filter(Boolean);
    catalog = [...primary, ...catalog.filter(o => !primary.includes(o))];
    openingSelect.replaceChildren(...catalog.map(o => new Option(o.name, o.id)));
    shortcuts.replaceChildren();
    for (const o of primary) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.opening = o.id;
      button.textContent = featured[side].find(([id]) => id === o.id)[1];
      button.onclick = () => start(o);
      shortcuts.append(button);
    }
    shortcuts.hidden = !primary.length;
  }
  function listLines(o) {
    opening = o;
    lines = opening.lines.filter(included);
    openingSelect.value = opening.id;
    $('.book-intro .book-picker span').textContent = opening.name;
    for (const b of shortcuts.children) b.setAttribute('aria-pressed', String(b.dataset.opening === opening.id));
    lineSelect.replaceChildren(lineOptions(lines));
  }
  function start(o) {
    board.pause();
    listLines(o);
    selected = path = lines[0];
    resume = null;
    render(lessonStart(lines, side));
  }
  function switchSide(next) {
    if (side === next) return;
    board.pause();
    if (side) memory[side] = {opening, selected, path, ply, resume, filtered: filter.checked};
    const pool = book.openings.filter(o => o.side === next);
    // The editor can also publish a book containing only one color.
    if (!pool.length) {
      orientation = orientation === 'black' ? 'white' : 'black';
      render(ply);
      return;
    }
    orientation = side = next;
    for (const b of $('.book-sides').children) {
      b.disabled = !book.openings.some(o => o.side === b.dataset.side);
      b.setAttribute('aria-pressed', String(b.dataset.side === side));
    }
    const all = pool.flatMap(o => o.lines);
    $('.book-filter').hidden = !all.some(l => l.source) || all.every(l => l.source);
    const prior = memory[side];
    filter.checked = prior?.filtered ?? false;
    listOpenings();
    if (!prior) return start(catalog[0]);
    listLines(prior.opening);
    ({selected, path, ply, resume} = prior);
    render(ply);
  }
  filter.onchange = () => {
    board.pause();
    listOpenings();
    if (!catalog.includes(opening)) return start(catalog[0]);
    listLines(opening);
    if (!lines.includes(selected)) {
      let best = -1;
      for (const line of lines) {
        let shared = 0;
        while (shared < line.moves.length && line.moves[shared] === path.moves[shared]) shared++;
        if (shared > best) { best = shared; selected = line; }
      }
      path = selected;
      resume = null;
      ply = Math.min(ply, best);
    }
    render(ply);
  };
  function advance(san) {
    board.pause();
    const option = options.find(o => o.san === san);
    if (option) {
      const {entry} = option;
      path = follow(path, ply, entry);
      if (entry.opening !== opening) listLines(entry.opening);
      selected = entry.line;
      resume = null;
    } else {
      // Exploratory moves are temporary. Keep an exact way back to the
      // saved line even after several free moves, captures or undos.
      if (!resume || ply < resume.ply) resume = {path: resume?.path ?? path, ply};
      path = truncate(path, ply);
      path.name = 'Analysis';
      path.moves.push(san);
    }
    render(ply + 1);
  }
  function returnToBook() {
    board.pause();
    const target = resume.ply;
    path = resume.path;
    resume = null;
    render(target);
  }
  function render(step) {
    ply = step;
    const fen = board.show(path, ply, {side: orientation, arrows: (fen, last) => {
      options = book.replies(fen, side, filter.checked, selected);
      if (arrows.getAttribute('aria-pressed') !== 'true') return [];
      // Keep the opponent's mistake visible alongside the response. Look it
      // up by position so a transposition or a second line keeps the mark.
      if (last && last.color !== side[0] && book.replies(last.before, side, filter.checked)
          .some(o => o.san === last.san && o.kind === 'mistake')) {
        return [{ san: last.san, kind: 'mistake', played: last }, ...options];
      }
      return options;
    }});
    engine.position(fen);
    $('.book-key [data-kind="course"]').textContent = options.some(o => o.kind === 'recommended') ? 'Recommended' : 'ChessMood';
    for (const kind of ['personal', 'warning']) {
      $('.book-key [data-kind="' + kind + '"]').hidden = !options.some(o => o.kind === kind);
    }
    lineSelect.selectedIndex = lines.indexOf(selected);
    $('.book-score .book-picker span').textContent = path.name;
    course.hidden = !path.source;
    if (path.source) {
      course.href = COURSES[path.source];
      course.textContent = 'ChessMood · ' + path.source + ' ↗';
    }
    const hint = options[0]?.entry;
    const outside = resume && ply > resume.ply;
    const sameOrder = hint?.ply === ply && path.moves.slice(0, ply).every((m, i) => hint.line.moves[i] === m);
    showNote(note, path.notes?.[ply] || (sameOrder && hint.line.notes?.[ply]) ||
      (outside ? (options.length ? 'This position rejoins the repertoire. Choose a continuation to follow it.' :
        'You’re exploring outside the repertoire. Try any legal move or return to the last position in the book.') : opening.description));
    notation(moves, path.moves, ply);
    const ours = fen.split(' ')[1] === side[0];
    heading.textContent = options.length ? (ours ? 'Your moves' : 'Opponent replies') : outside ? 'Analysis board' : 'End of line';
    const refocus = branches.contains(document.activeElement) || document.activeElement === jump;
    // Look for the latest fork on the actual move order, including decisions
    // which led to a different opening in the same repertoire.
    let prior = -1;
    for (const o of catalog) for (const l of o.lines) {
      if (!included(l)) continue;
      const split = l.moves.findIndex((san, i) => san !== path.moves[i]);
      if (split >= 0 && split < ply) prior = Math.max(prior, split);
    }
    jump.hidden = !resume && (prior < 0 || !options.length);
    jump.textContent = resume ? '↶ Return to book' : '↶ Previous choice';
    jump.onclick = resume ? returnToBook : () => { board.pause(); render(prior); };
    branches.replaceChildren();
    for (const option of options) {
      const {san, kind, entry, count} = option;
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.kind = kind;
      b.dataset.san = san;
      b.innerHTML = '<strong></strong><span><b></b><small></small></span><em></em>' + icon('next');
      b.querySelector('strong').textContent = moveLabel(ply + 1, san);
      const title = option.openings.size > 1 || entry.opening !== opening || ply < 2 ? entry.opening.name :
        count > 1 ? count + ' lines' : entry.line.name;
      b.querySelector('b').textContent = title;
      b.querySelector('small').textContent = preview(entry, ply);
      b.querySelector('em').textContent = labels[kind];
      b.onclick = () => {
        advance(san);
        // A reply chosen below the board can otherwise leave the new
        // arrows above the viewport, especially on a phone.
        $('.book-field').scrollIntoView({block: 'nearest', behavior: 'instant'});
      };
      // A newly rendered reply can land under the resting pointer. Wait
      // for actual movement before fading the other arrows.
      b.onpointermove = e => {
        if (e.pointerType !== 'touch' && (e.movementX || e.movementY)) board.point(san);
      };
      b.onfocus = () => { if (b.matches(':focus-visible')) board.point(san); };
      b.onpointerleave = b.onblur = () => board.point();
      branches.append(b);
    }
    if (!options.length && !resume) {
      const b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = icon('branch') + '<span></span>' + icon('next');
      b.querySelector('span').textContent = prior >= 0 ? 'Back to the previous choice' : 'Back to the start';
      b.onclick = () => { board.pause(); render(Math.max(0, prior)); };
      branches.append(b);
    }
    branches.scrollTop = 0;
    if (refocus) {
      (branches.firstChild ?? jump).focus({preventScroll:true});
      board.point();
    }
  }
  arrows.onclick = () => {
    arrows.setAttribute('aria-pressed', String(arrows.getAttribute('aria-pressed') !== 'true'));
    render(ply);
  };
  openingSelect.onchange = () => start(catalog[openingSelect.selectedIndex]);
  for (const b of $('.book-sides').children) b.onclick = () => switchSide(b.dataset.side);
  lineSelect.onchange = () => {
    board.pause();
    const previous = path;
    resume = null;
    selected = path = lines[lineSelect.selectedIndex];
    const split = path.moves.findIndex((san, i) => previous.moves[i] !== san);
    render(split === -1 ? path.moves.length : split + 1);
  };
  moves.onclick = e => {
    const b = e.target.closest('[data-ply]');
    if (b) { board.pause(); render(+b.dataset.ply); }
  };
  $('.book-download').onclick = () => downloadLine(opening, path);
  switchSide(book.openings.some(o => o.side === 'black') ? 'black' : 'white');
  return { pause: board.pause, destroy: engine.destroy, keyboard: e => board.keyboard(e, root) };
}

export async function mountRepertoire(main, { scope, motion }) {
  const root = main.querySelector('[data-repertoire]');
  const examples = main.querySelector('[data-examples]');
  const response = await fetch(new URL('../repertoire.json', import.meta.url), { signal: scope.signal, cache: 'no-cache' });
  if (!response.ok) throw new Error('Opening book unavailable');
  const book = guide(await response.json());
  if (scope.signal.aborted) return;
  const board = viewer(root, book, () => motion?.paused);
  root.hidden = false;
  const expanded = examples.open;
  const linkedExample = () => ['#opening-scotch', '#opening-reti', '#opening-okelly'].includes(location.hash);
  if (!examples.contains(document.activeElement) && !linkedExample()) examples.open = false;
  scope.on(window, 'hashchange', () => { if (linkedExample()) examples.open = true; });
  scope.on(document, 'keydown', board.keyboard);
  scope.on(document, 'visibilitychange', () => { if (document.hidden) board.pause(); });
  scope.add(() => {
    board.pause();
    board.destroy();
    root.replaceChildren();
    root.hidden = true;
    examples.open = expanded;
  });
  return board;
}
