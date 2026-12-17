// The chapter owns its two transparent layers. Shared scene hosts draw
// the live Photography and Chess sections beneath them at either end.
import { DURATION, CROSSING } from './passage.js';

export function passage(archive, frames, scope) {
  const body = archive.querySelector('.band-body');
  let layer, sea, prints, shot, layout, preparing;
  let previous, previousBox, ready = false, failed = false, decoded = false;
  function hide() {
    if (!layer || layer.hidden) return;
    layer.hidden = true;
    previous = undefined;
    body.style.visibility = '';
  }

  function fallback(err) {
    if (scope.disposed || failed) return;
    failed = true;
    hide();
    console.warn('The Chess chapter is using the still board.', err);
    document.documentElement.classList.add('ink-static');
    document.dispatchEvent(new CustomEvent('ink:static'));
  }

  async function load() {
    // A direct seek can skip the native lazy-load threshold entirely.
    // Underwater frames need only the atlas, even on a slow connection.
    Promise.all(frames.map(frame => {
      const image = frame.querySelector('img');
      image.loading = 'eager';
      return image.decode().catch(() => {});
    })).then(() => { decoded = true; previous = undefined; });
    const [{ loadWash, ocean }, { createPrints }] = await Promise.all([import('./ocean.js'), import('./prints.js')]);
    const wash = await loadWash();
    if (scope.disposed) return;
    layer = document.createElement('div');
    layer.setAttribute('aria-hidden', 'true');
    layer.className = 'ink-passage';
    layer.hidden = true;
    Object.assign(layer.style, { position: 'fixed', inset: 0, zIndex: -1, pointerEvents: 'none' });
    document.querySelector('canvas.scene').after(layer);
    function canvas() {
      const el = document.createElement('canvas');
      Object.assign(el.style, { position: 'absolute', inset: 0, width: '100%', height: '100%' });
      layer.append(el);
      return el;
    }
    sea = canvas();
    const gl = sea.getContext('webgl2', { alpha: true, antialias: true });
    if (!gl) throw Error('WebGL2 unavailable');
    scope.on(sea, 'webglcontextlost', fallback);
    shot = ocean(gl, wash);
    prints = createPrints(canvas());
    prints.measure(layout);
    ready = true;
  }
  function prepare() {
    preparing ??= load().catch(fallback);
    return (ready && decoded) || failed;
  }
  function draw(p, w, h, box, dt) {
    if (p <= 0 || p >= 1) {
      hide();
      return;
    }
    prepare();
    if (!ready || failed) return;
    if (previous === p && box.every((v, i) => v === previousBox[i])) return;
    previousBox = box;
    // Filter only small wheel steps. Big seeks are absolute, and the
    // built-in player already advances at the display refresh rate.
    const gap = Math.abs(p - previous) * DURATION;
    if (dt && gap > 0.0008 && gap < 0.45) p += (previous - p) * Math.exp(-dt / 0.04);
    previous = p;
    const t = p * DURATION;
    const scale = Math.min(devicePixelRatio, 2, Math.sqrt(1450000 / (w * h)));
    const width = Math.round(w * scale),
      height = Math.round(h * scale);
    if (sea.width !== width) sea.width = width;
    if (sea.height !== height) sea.height = height;
    layer.hidden = false;
    if (t < CROSSING || prints.visible) {
      prints.draw(t, w, h);
      prints.visible = t < CROSSING;
    }
    body.style.visibility = 'hidden';
    const s = Math.max(0, Math.min(1, (t - 17.94) / 1.48));
    layer.style.opacity = String(1 - s * s * (3 - 2 * s));
    if (s < 1) shot.render(t, w, h, box);
  }
  scope.add(() => {
    hide();
    shot?.dispose();
    prints?.dispose();
    layer?.remove();
    if (failed) document.documentElement.classList.remove('ink-static');
  });
  return {
    prepare,
    draw,
    hide,
    measure(items) {
      previous = undefined;
      layout = items;
      prints?.measure(layout);
    },
  };
}
