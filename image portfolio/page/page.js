// Both enhancements use the same album and release their handlers on navigation.
import { createLightbox } from './lightbox.js';
import { mountRanker } from './ranker.js';

export async function mount(main, ctx) {
  const lightbox = createLightbox(main, ctx.scope);
  mountRanker(main, ctx.scope);
  return {
    unmount() { lightbox.close(); },
  };
}
