// Match the object the reader chose across the router's existing DOM swap.
// A full article can take time to fetch. Leave the current page interactive
// until beforeSwap, then take the old view just before it is unmounted.
const PAIRS = {
  about: [['.ab-sketch', '.d-hero .ab-sketch']],
  hills: [['.ab-sketch', '#hills-title']],
  'deep-space': [['.sx-orbit-stage', '#deep-space .sx-orbit-stage']],
  'featured-race': [['.r-stop:first-child time', '.r-days a time'], ['.r-stop:last-child time', '.r-days p time']],
  training: [['.r-stop:first-child', '#training .r-tiles h3']],
  'forty-eight': [['[data-skyline-band] .o-skyline', '#forty-eight .o-skyline']],
  japan: [['[data-frame="t-mount-fuji"] img', '#japan img[src*="t-mount-fuji"]'],
          ['[data-frame="p10"] img', '#japan img[src*="p10-"]']],
  'opening-scotch': [['.pv-board-wrap', '#opening-scotch .replay-board']],
};
const names = ['chapter-art', 'chapter-pair'];

export function pageTurn(intent, link) {
  const root = document.documentElement;
  const chapter = (intent.route.hash || '').slice(1) || intent.route.page;
  const pairs = link?.closest('.band') ? PAIRS[chapter] : null;
  const still = () => !document.startViewTransition || document.hidden ||
    matchMedia('(prefers-reduced-motion: reduce)').matches || root.classList.contains('motion-paused');
  let transition, release, resume, stopped = false;
  const marked = [];
  function mark(side) {
    pairs?.forEach((selectors, i) => {
      const el = document.querySelector(selectors[side]);
      if (!el) return;
      const box = el.getBoundingClientRect();
      if (box.width && box.bottom > 0 && box.top < innerHeight) {
        el.style.viewTransitionName = names[i];
        marked.push(el);
      }
    });
  }
  function clean() {
    for (const el of marked) el.style.removeProperty('view-transition-name');
    marked.length = 0;
    if (root.dataset.turn === String(intent.id)) {
      delete root.dataset.turn;
      delete root.dataset.turnTo;
    }
    intent.signal.removeEventListener('abort', skip);
  }
  function skip() {
    stopped = true;
    transition?.skipTransition();
    resume?.();
    release?.();
    clean();
  }
  async function capture() {
    if (stopped || still()) return;
    root.dataset.turn = String(intent.id);
    root.dataset.turnTo = pairs ? chapter : 'index';
    mark(0);
    // Always release both sides on a failed capture, navigation or Escape.
    const before = new Promise(resolve => { resume = resolve; });
    const after = new Promise(resolve => { release = resolve; });
    try {
      transition = document.startViewTransition(() => { resume(); return after; });
      transition.ready.catch(() => {});
      // A skipped snapshot can finish without the normal reveal path.
      transition.finished.then(() => { resume(); clean(); }, skip);
      await before;
    } catch { skip(); }
  }
  async function reveal() {
    document.dispatchEvent(new CustomEvent('xp:reveal'));
    if (!transition || stopped) { clean(); return; }
    // Let the new layout paint in its final position. The incoming view
    // already supplies the title motion, so don't play it a second time.
    document.querySelector('main [data-hero]')?.classList.add('arrived');
    mark(1);
    release();
    await transition.finished.catch(() => {});
    clean();
  }
  intent.signal.addEventListener('abort', skip, {once:true});
  return { capture, reveal, skip, cancel:skip, fail:skip, slow() {}, covered:Promise.resolve() };
}
