// Indices match the twelve monitor links. Each interval of a divided exposure
// feeds one inlet, including the fold of p33 tracked underwater by ink-ridge.
import { HOLD, smoothstep } from './lerp.js';
import { CAMERA } from './scene/ink-tank.js';

export const PHOTO_ROUTES = [[4,15],[0,7],[10],[12],[3],[14],[2,13],[5],[8],[1],[11],[6,9]];
export const MOUNTAIN = 1;

export function printSources(reel) {
  const prints = Array.from(reel?.querySelectorAll('.dr-print img') ?? []);
  return prints.length === PHOTO_ROUTES.length && prints[MOUNTAIN].src.includes('/p33-') ? prints : null;
}

// Weave the prints across shallow arcs, like two (three in portrait)
// staggered drying lines. Keep the lower edge clear of the bath reflection.
export function printLayout(width, height, aspects) {
  const rows = width < height ? 3 : 2, columns = aspects.length / rows;
  const step = width * .93 / (columns + .35);
  const top = Math.min(.14 * height, Math.max(.082 * height, 66));
  const bow = .041 * height;
  const pitch = (.461 * height - bow - top) / rows;
  return aspects.map((aspect, i) => {
    const row = i % rows, col = Math.floor(i / rows);
    const lane = row / (rows - 1) - .5;
    const offset = (col - (columns - 1) / 2 + lane * .35) * step;
    const cx = width / 2 + offset;
    const cy = top + (row + .5) * pitch + bow * (1 - (2 * offset / width) ** 2);
    const w = Math.min(step * (rows === 3 ? .838 : .888), pitch * .84 * aspect);
    const h = Math.min(pitch * .84, w / aspect * 1.12);
    const tilt = i === MOUNTAIN ? 0 : -.165 * offset / width + .021 * Math.sin(2.1 * i);
    return { rect: [cx - w / 2, cy - h / 2, w, h], tilt, lane };
  });
}

export function mountainPrint(reel) {
  const prints = printSources(reel);
  if (!prints) return null;
  const aspects = prints.map(img => +img.getAttribute('width') / +img.getAttribute('height'));
  let layout, W, H, saved = null, missed = false;
  const rects = new Float32Array(prints.length * 4);
  const pose = new Float32Array(prints.length * 3);
  const mountain = rects.subarray(MOUNTAIN * 4, MOUNTAIN * 4 + 4);

  function release() {
    missed = false;
    if (!saved) return;
    reel.classList.remove('is-spilling');
    reel.style.removeProperty('--reel-ink');
    saved = null;
  }

  function update(distance, P, width, height, ready) {
    if (P <= -.2 || distance >= HOLD.leadIn * height) { release(); return null; }
    // Never introduce a half-loaded collection in the middle of a pour.
    if (!ready) {
      release();
      missed = P > -.195;
      return null;
    }
    if (missed || P >= .89) return null;
    if (!layout || width !== W || height !== H) {
      W = width; H = height;
      layout = printLayout(W, H, aspects);
      release();
    }
    // Also handles landing underwater from a direct seek, without DOM reads.
    if (P >= CAMERA.end) return { rect: layout[MOUNTAIN].rect, submerged: true };
    if (!saved) {
      const travel = HOLD.leadIn * H - distance;
      const entry = prints.map(img => {
        const r = img.getBoundingClientRect();
        return [r.left, r.top + travel, r.width, r.height];
      });
      if (entry.some(r => !r[2] || !r[3])) return null;
      saved = entry;
      reel.classList.add('is-spilling');
    }
    // Follow the wall exactly until each print covers its monitor.
    // Then lift them into the two or three drying lines above the water.
    const take = smoothstep((P + .2) / .009);
    const scroll = Math.min(.072 * H, HOLD.leadIn * H - distance);
    reel.style.setProperty('--reel-ink', String(1 - take));
    const t = smoothstep((P + .191) / .106);
    const lift = 1 - (1 - t) ** 2;
    for (let i = 0; i < prints.length; i++) {
      const [x, y, w, h] = saved[i];
      const { rect: [left, top, tw, th], tilt, lane } = layout[i];
      rects[i*4] = x + (left - x) * t;
      rects[i*4+1] = y - scroll + (top - y + scroll) * lift;
      rects[i*4+2] = w + (tw - w) * lift;
      rects[i*4+3] = h + (th - h) * lift;
      pose[i*3] = aspects[i];
      pose[i*3+1] = tilt * t;
      pose[i*3+2] = lane;
    }
    return { rect: mountain, rects, pose, transfer: take };
  }
  return { update, release };
}
