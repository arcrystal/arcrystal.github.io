// One shuffled album and a list of left/right picks are enough to reconstruct
// any round. Undo and a return visit both replay exactly the same pairings.
const STORAGE = 'ac-picture-ranker-v1';

export function session(ids, saved) {
  const { order, picks } = saved || {};
  if (Array.isArray(order) && order.length === ids.length && ids.every(id => order.includes(id)) &&
      Array.isArray(picks) && picks.length <= ids.length && picks.every(side => side === 0 || side === 1)) {
    return { order, picks };
  }
  const deck = [...ids];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return { order: deck, picks: [] };
}

// Keep four semifinalists. If a round is uneven, the unpaired photos advance.
// The two semifinal losers compete for third place before the final.
function* bracket(field) {
  for (let round = 1; field.length > 4; round++) {
    const count = Math.min(field.length - 4, Math.floor(field.length / 2));
    const winners = [];
    for (let i = 0; i < count; i++) {
      const pair = field.slice(2 * i, 2 * i + 2);
      const side = yield { stage: field.length <= 8 ? 'Quarterfinals' : `Round ${round}`, pair };
      winners.push(pair[side]);
    }
    field = winners.concat(field.slice(2 * count));
  }

  const a = field.slice(0, 2), b = field.slice(2);
  const first = yield { stage: 'Semifinals', pair: a };
  const second = yield { stage: 'Semifinals', pair: b };
  const bronze = [a[1 - first], b[1 - second]];
  const finalists = [a[first], b[second]];
  const third = yield { stage: 'Third place', pair: bronze };
  const winner = yield { stage: 'Final', pair: finalists };
  return { stage: 'Your top three', results: [finalists[winner], finalists[1 - winner], bronze[third]] };
}

export function matchup({ order, picks }) {
  const draw = bracket(order);
  let current = draw.next();
  for (const side of picks) current = draw.next(side);
  return current.value;
}

export function mountRanker(main, scope) {
  const root = main.querySelector('#picture-ranker');
  const album = new Map([...main.querySelectorAll('.mt-tile')].map(tile => [tile.id, tile.querySelector('a')]));
  if (!root || album.size < 4) return;
  const ids = [...album.keys()];
  let saved;
  try { saved = JSON.parse(localStorage.getItem(STORAGE)); } catch {}
  let state = session(ids, saved);

  const find = selector => root.querySelector(selector);
  const intro = find('[data-rank-intro]'), prompt = intro.textContent;
  const pair = find('[data-pair]'), results = find('[data-results]'), meter = find('progress');
  const undo = find('[data-undo]'), restart = find('[data-restart]');
  const cancel = find('[data-cancel]'), confirm = find('[data-confirm]');
  meter.max = album.size;

  function showPrint(card, id, mark) {
    const source = album.get(id);
    const { caption, alt, src } = source.dataset;
    const image = new Image();
    image.alt = alt;
    image.src = source.querySelector('img').src;
    // Reuse the small album files for comparisons. Only the viewer needs originals.
    image.onerror = () => { image.onerror = null; image.src = src; };
    const frame = document.createElement('span');
    frame.className = 'mt-print-frame';
    frame.append(image);
    const label = document.createElement('span');
    label.className = 'mt-print-label';
    const key = document.createElement('b');
    key.textContent = mark;
    label.append(key, caption);
    card.replaceChildren(frame, label);
    if (card.tagName === 'A') {
      card.href = src;
      Object.assign(card.dataset, { caption, alt, src });
      card.setAttribute('aria-label', `View number ${mark}. ${caption}. ${alt}`);
    } else {
      card.setAttribute('aria-label', `Choose ${mark}. ${caption}. ${alt}`);
    }
  }

  function render() {
    const current = matchup(state);
    const finished = !!current.results;
    const count = state.picks.length;
    const status = `${current.stage} · ${finished ? count : count + 1} / ${album.size}`;
    find('[data-round]').textContent = status;
    intro.textContent = finished ? 'Open a photograph to see it full size.' : prompt;
    meter.value = count;
    undo.disabled = !count;
    pair.hidden = finished;
    results.hidden = !finished;
    const cards = finished ? results : pair;
    const photos = current.results || current.pair;
    photos.forEach((id, i) => showPrint(cards.children[i], id, finished ? '0' + (i + 1) : 'AB'[i]));
    find('[data-rank-status]').textContent = [status, ...photos.map(id => album.get(id).dataset.alt)].join('. ');
    try {
      localStorage.setItem(STORAGE, JSON.stringify(state));
      find('[data-saved]').textContent = 'Saved in this browser';
    } catch {
      find('[data-saved]').textContent = 'Progress lasts until you leave this page';
    }
  }

  function choose(side) {
    if (pair.hidden || !confirm.hidden || ![...pair.querySelectorAll('img')].every(img => img.complete)) return;
    state.picks.push(side);
    render();
    if (pair.hidden) results.firstElementChild.focus({ preventScroll: true });
  }
  for (const button of pair.children) {
    scope.on(button, 'click', () => choose(Number(button.dataset.pick)));
  }
  scope.on(root, 'keydown', event => {
    if (event.key === 'Escape' && !confirm.hidden) cancel.click();
    if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
    const side = ['a', 'b'].indexOf(event.key.toLowerCase());
    if (side !== -1) choose(side);
  });
  scope.on(undo, 'click', () => {
    state.picks.pop();
    render();
    if (undo.disabled) pair.firstElementChild.focus({ preventScroll: true });
  });
  function confirming(open) {
    find('[data-actions]').hidden = open;
    confirm.hidden = !open;
    pair.inert = results.inert = open;
    (open ? cancel : restart).focus({ preventScroll: true });
  }
  function reset() {
    state = session(ids);
    confirming(false);
    render();
    pair.firstElementChild.focus({ preventScroll: true });
  }
  scope.on(restart, 'click', () => state.picks.length ? confirming(true) : reset());
  scope.on(cancel, 'click', () => confirming(false));
  scope.on(find('[data-clear]'), 'click', reset);
  render();
  find('[data-rank-game]').hidden = false;
}
