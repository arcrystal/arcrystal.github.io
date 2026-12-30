// The chapter owns its two transparent layers. Shared scene hosts draw
// the live Photography and Chess sections beneath them at either end.
import { ORDER_SECONDS, orderRaw, transitP } from '../../lerp.js';
import { DURATION, IMMERSED, CROSSING, IMPACT, compactView } from './passage.js';

export function passage(archive, frames, scope) {
  const main = archive.closest('main');
  const board = main.querySelector('#band-chess .pv-board-wrap');
  const body = archive.querySelector('.band-body');
  let layer, sea, prints, shot, layout, preparing;
  let previous, previousBox, previousNight, previousLive, ready = false, failed = false, decoded = false, packed = false;
  const handoff = { live: true };

  function hide() {
    if (!layer || layer.hidden) return;
    layer.hidden = true;
    previous = undefined;
    body.style.visibility = '';
  }

  function release() {
    hide();
    shot?.dispose();
    prints?.dispose();
    if (sea) sea.width = sea.height = 0;
    layer?.remove();
    shot = prints = layer = sea = undefined;
  }

  function fallback(err) {
    if (scope.disposed || failed) return;
    failed = true;
    release();
    console.warn('The Chess chapter is using the still board.', err);
    document.documentElement.classList.add('ink-static');
    document.dispatchEvent(new CustomEvent('ink:static'));
  }

  function sizeWater(w, h) {
    // Limit the shared multisample storage as well as the backing canvas.
    // Keep the choice stable while paused, reversing or seeking.
    const pixels = 1320000 - 320000 * compactView(w, h);
    const scale = Math.min(devicePixelRatio, 2, Math.sqrt(pixels / (w * h)));
    const width = Math.round(w * scale),
      height = Math.round(h * scale);
    if (sea.width !== width) sea.width = width;
    if (sea.height !== height) sea.height = height;
  }

  function packPrints() {
    if (!prints || !decoded || failed || scope.disposed) return;
    prints.measure(layout, main.clientWidth).then(complete => {
      if (!complete || failed || scope.disposed) return;
      if (!packed && layer.hidden) prints.warm(main.clientWidth, innerHeight);
      packed = true;
      previous = undefined;
    }).catch(fallback);
  }

  async function load() {
    // A direct seek can skip the native lazy-load threshold entirely.
    // Underwater frames need only the atlas, even on a slow connection.
    Promise.all(frames.map(frame => {
      const image = frame.querySelector('img');
      image.loading = 'eager';
      return image.decode().catch(() => {});
    })).then(() => {
      if (scope.disposed) return;
      decoded = true;
      packPrints();
    }).catch(fallback);
    const [{ loadWash, ocean }, { createPrints }] = await Promise.all([import('./ocean.js'), import('./prints.js')]);
    if (scope.disposed || failed) return;
    const wash = await loadWash();
    if (scope.disposed || failed) return wash.close?.();
    layer = document.createElement('div');
    layer.setAttribute('aria-hidden', 'true');
    layer.className = 'ink-passage';
    layer.hidden = true;
    Object.assign(layer.style, { position: 'fixed', inset: 0, zIndex: -1, pointerEvents: 'none' });
    document.querySelector('canvas.scene').after(layer);
    function canvas() {
      const el = document.createElement('canvas');
      Object.assign(el.style, { position: 'absolute', inset: 0, width: '100%', height: '100%' });
      return el;
    }
    sea = canvas();
    layer.append(sea);
    sizeWater(main.clientWidth, innerHeight);
    const gl = sea.getContext('webgl2', { alpha: true, antialias: false });
    if (!gl) {
      wash.close?.();
      throw Error('WebGL2 unavailable');
    }
    scope.on(sea, 'webglcontextlost', fallback);
    // Upload one photograph per frame while the worker builds the
    // underwater geometry. Attach the plate only once its backdrop
    // exists. Until then the original gallery remains interactive.
    const water = ocean(gl, wash, () => scope.disposed || failed);
    const plate = canvas();
    scope.on(plate, 'webglcontextlost', fallback);
    try {
      prints = createPrints(plate, frames);
      packPrints();
    } catch (error) {
      fallback(error);
    }
    shot = await water;
    if (!shot || scope.disposed || failed) {
      shot?.dispose();
      return;
    }
    layer.append(plate);
    ready = true;
  }
  function prepare(expired = false) {
    if (failed || (ready && packed)) return true;
    if (expired) {
      fallback(new Error('The underwater scene did not finish loading.'));
      return true;
    }
    preparing ??= load().catch(fallback);
    return false;
  }
  function draw(p, w, h, box, dt) {
    if (p <= 0 || p >= 1) {
      hide();
      return;
    }
    prepare();
    if (!ready || failed) return;
    // Rotation or navigation can temporarily collapse the live board.
    // Keep the last frame until the card has a usable projection again.
    if (!(w > 0 && h > 0 && box[2] > 0 && box[3] > 0)) return;
    // A cold seek to the first two seconds can beat the photo decodes.
    // Leave the gallery in place until the contact sheet is available.
    if (!packed && p * DURATION < CROSSING) return hide();
    // Both canvases can be at rest during a theme change. Relight the same
    // frame together, keeping the lens and the current's history in place.
    const night = document.documentElement.dataset.theme === 'dark';
    const live = p * DURATION > IMPACT && board?.classList.contains('is-gl');
    if (previous === p && previousNight === night && previousLive === live && box.every((v, i) => v === previousBox[i])) return;
    previousNight = night;
    previousLive = live;
    previousBox = box;
    // Filter only small wheel steps. Big seeks are absolute, and the
    // built-in player already advances at the display refresh rate.
    const gap = previous == null ? Infinity :
      Math.abs(orderRaw(transitP(p)) - orderRaw(transitP(previous))) * ORDER_SECONDS;
    if (dt && gap > 0.0008 && gap < 0.45) p += (previous - p) * Math.exp(-dt / 0.04);
    previous = p;
    const t = p * DURATION;
    sizeWater(w, h);
    layer.hidden = false;
    if (t < CROSSING || prints.visible) {
      prints.draw(t, w, h, night);
      prints.visible = t < CROSSING;
    }
    body.style.visibility = 'hidden';
    // Keep the travelling front opaque until it has crossed the near dunes.
    // The live game underneath carries the very same settled crests.
    const s = Math.max(0, Math.min(1, (t - IMPACT - .86) / .88));
    layer.style.opacity = String(1 - s * s * (3 - 2 * s));
    if (s < 1) shot.render(t, w, h, box, t, night, live ? handoff : null);
  }
  scope.add(() => {
    release();
    if (failed) document.documentElement.classList.remove('ink-static');
  });
  return {
    prepare,
    draw,
    hide,
    backdropBottom(target, h) {
      // The wheel filter stays between the last frame and its target.
      // Keep the deeper of the two waterlines, plus the full swell and
      // a margin for resampling the differently sized canvases.
      if (!packed || previous == null || layer.hidden || Math.max(previous, target) * DURATION > IMPACT) return h;
      const t = Math.min(previous, target) * DURATION;
      if (t < IMMERSED) return h;
      const line = prints.waterline(t);
      return Math.ceil(h * (line + .05)) + 2;
    },
    measure(items) {
      previous = undefined;
      layout = items;
      packPrints();
    },
  };
}
