export function mountCommon(root, scope) {
  // Only the footer's year: destinations may use data-year for their own markup (a timeline's dates).
  document.querySelectorAll('.site-foot [data-year]').forEach(n => { n.textContent = new Date().getFullYear(); });
  mountFaces(root, scope);
}

// Load a block's own fonts three screens ahead, once its position has settled.
const FACES_SETTLE_MS = 1200;
function mountFaces(root, scope) {
  const blocks = [...root.querySelectorAll('[data-faces]')];
  if (!blocks.length) return;
  if (!('IntersectionObserver' in window)) { blocks.forEach(b => b.classList.add('faces')); return; }
  // About shares the cover's fonts. Set its metrics before measuring the cover.
  const about = root.dataset.page === 'home' && root.querySelector('#band-about');
  if (about) about.classList.add('faces');
  const pending = new Map(), t0 = performance.now();
  let visible;
  function give(target) {
    target.classList.add('faces');
    io.unobserve(target);
    visible?.unobserve(target);
    clearTimeout(pending.get(target));
    pending.delete(target);
  }
  function approach(target) {
    // WebKit can run the whole opening before the later holds exist. In that
    // temporary layout even Outdoors gets close enough to reflow at sunrise.
    // Keep the long-range observer for the final layout and honor direct jumps.
    if (about && about.classList.contains('from-cover') && !document.documentElement.classList.contains('gl')) {
      visible ??= new IntersectionObserver(entries => {
        for (const e of entries) if (e.isIntersecting) give(e.target);
      });
      visible.observe(target);
    } else give(target);
  }
  const io = new IntersectionObserver(entries => entries.forEach(({ target, isIntersecting, boundingClientRect: r }) => {
    clearTimeout(pending.get(target));
    pending.delete(target);
    if (!isIntersecting) return;
    const wait = FACES_SETTLE_MS - (performance.now() - t0);
    if (r.top < innerHeight && r.bottom > 0) give(target);
    else if (wait <= 0) approach(target);
    else pending.set(target, setTimeout(() => approach(target), wait));
  }), { rootMargin: '300% 0px 300% 0px' });
  for (const block of blocks) if (block !== about) io.observe(block);
  scope.add(() => { io.disconnect(); visible?.disconnect(); pending.forEach(t => clearTimeout(t)); });
}
