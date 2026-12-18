import { createLightbox } from './lightbox.js';
import { mountRanker } from './ranker.js';

// Nothing from the film is fetched on the way to a photograph. A plain
// link still opens the movie in a native player with motion turned off.
function watchFilm(trigger, { scope, motion }) {
  let player, pending = false;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  scope.on(document, 'keydown', e => {
    if (e.key === 'Escape') pending = false;
  });
  scope.on(trigger, 'click', async e => {
    if (e.button || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || motion.paused || reduced.matches) return;
    e.preventDefault();
    if (player || pending) return;
    pending = true;
    try {
      const { enter } = await import('/static/site/headwaters.js');
      if (!pending || scope.disposed || motion.paused || reduced.matches) return;
      const rect = trigger.getBoundingClientRect();
      player = enter({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }, motion);
      await player.finished;
      if (!scope.disposed) trigger.focus({ preventScroll: true });
    } catch {
      if (pending && !scope.disposed) location.assign(trigger.href);
    } finally {
      pending = false;
      player = null;
    }
  });
  scope.add(() => player?.cancel());
}

export async function mount(main, ctx) {
  const lightbox = createLightbox(main, ctx.scope);
  mountRanker(main, ctx.scope);
  watchFilm(main.querySelector('[data-watch]'), ctx);
  return {
    unmount() { lightbox.close(); },
  };
}
