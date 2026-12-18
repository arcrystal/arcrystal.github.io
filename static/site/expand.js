// The router asks for the outgoing view immediately before a DOM swap.
// Links and history use a quick page turn. The next-page cards at the ends
// of articles keep their full material transitions when motion is enabled.
import { pageTurn } from './turn-page.js';
import { open } from './effects.js';
import { getScene } from './scene/scene.js';

export function createExpand({ motion }) {
  const root = document.documentElement;
  const runs = new WeakMap();      // intent → run
  let pending = null, point = null, current = null, leaving = null;

  // The click is seen first (capture), so travel() knows which element and where.
  function install(scope) {
    scope.on(document, 'click', e => {
      pending = null;
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target?.closest?.('a[href]');
      if (!a) return;
      pending = a;
      point = e.detail === 0 ? null : { x: e.clientX, y: e.clientY };
      setTimeout(() => { if (pending === a) pending = null; }, 0);
    }, { capture: true });
    scope.on(document, 'keydown', e => { if (e.key === 'Escape' && current) current.skip?.(); });
    scope.on(document, 'pointerdown', () => { if (current && !current.interactive) current.skip?.(); }, { capture: true });
  }

  const cardOf = link => (link?.closest('.ph') && document.querySelector('[data-crystal]'))
    || link?.closest('.band')?.querySelector('.band-body') || link?.closest('.d-next-card') || link || null;

  function originRect(link, vw, vh) {
    let r = null;
    const el = cardOf(link);
    if (el) r = el.getBoundingClientRect();
    if (!r || r.width < 2 || r.bottom < 0 || r.top > vh) {
      const w = Math.min(vw * 0.3, 280), h = w * 1.25;
      r = { left: (vw - w) / 2, top: (vh - h) / 2, width: w, height: h };
    }
    return { left: r.left, top: r.top, width: r.width, height: r.height, right: r.left + r.width, bottom: r.top + r.height };
  }

  function finish(run) {
    if (current !== run) return;
    current = null;
    delete root.dataset.xp;
  }

  function register(intent, kind, run) {
    current = run;
    runs.set(intent, run);
    root.dataset.xp = kind;
    return {
      finished: run.interactive ? run.finished : run.covered,
      skip: () => run.skip(),
      cancel: () => { run.cancel(); runs.delete(intent); finish(run); },
    };
  }

  function travel(intent) {
    const link = pending;
    pending = null;
    if (intent.source === 'initial') return null;
    const vw = root.clientWidth, vh = innerHeight;
    leaving = document.body.dataset.page || null;
    const atClick = point;
    point = null;
    if (current) { current.cancel(); finish(current); }
    document.dispatchEvent(new CustomEvent('section-leave', { detail: { link } }));
    // On the homepage the reader has already seen the full chapter.
    // Take the short route to its example. Retain the six original material
    // entrances for the next-page cards at the foot of a full article.
    if (!link?.closest('.d-next-card') || motion.paused || matchMedia('(prefers-reduced-motion: reduce)').matches)
      return register(intent, 'page', pageTurn(intent, link));
    const from = document.body.dataset.style || 'house';
    const to = intent.route?.place?.destination?.style || 'house';
    const rect = originRect(link, vw, vh);
    const origin = to === 'glass' ? link.getBoundingClientRect() : rect;
    const at = atClick || { x: origin.left + origin.width / 2, y: origin.top + origin.height / 2 };
    const scene = getScene();
    const el = cardOf(link);
    const cardR = el ? parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0 : 24;
    const kind = to === 'glass' && !(scene?.iceClickReady?.() ?? scene?.iceReady?.()) ? 'fade' : to;
    const run = scene?.ready && kind !== 'fade'
      ? scene.open(kind, { rect, point: at, from, to, cardR })
      : open(kind, { rect, point: at, vw, vh, from, to });
    return register(intent, kind, run);
  }

  // The router waits for the cover before it swaps.
  async function beforeSwap(intent) {
    const run = runs.get(intent);
    if (run?.capture) await run.capture();
    else if (run) await run.covered;
  }

  async function afterSwap(intent) {
    const run = runs.get(intent);
    if (!run) return;
    runs.delete(intent);
    const page = leaving;
    const card = () => (page ? document.querySelector(`.band[data-band="${CSS.escape(page)}"] .band-body`) : null);
    await run.reveal({ card, panelRect: () => card()?.getBoundingClientRect() || null });
    finish(run);
  }

  // 'slow' (over 1.2 s): a waiting line on the overlay. 'error': the overlay lets go.
  function status(intent, state) {
    const run = runs.get(intent);
    if (!run) return;
    if (state === 'slow') run.slow();
    if (state === 'error') { run.fail(); runs.delete(intent); finish(run); }
  }

  return { install, travel, beforeSwap, afterSwap, status, get active() { return !!current; } };
}
