// Indices match the prints in the Photography tile. Each interval of a divided exposure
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
  return Array.from(aspects, (aspect, i) => {
    const row = i % rows, column = Math.floor(i / rows);
    // Portrait film enters from the right. Keep frame 01 on that side
    // through the lift into the gallery and the handoff to the ink bath.
    const col = rows === 3 && row === 0 ? columns - 1 - column : column;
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

// The same drying lines hang lower while the caption is still above
// them. Leave air between rows on narrow screens and space for the tray.
export function galleryLayout(width, height, aspects) {
  return printLayout(width, height, aspects).map(({rect:[x,y,w,h],tilt,lane}) => {
    const lift = width < height ? .347 : .296;
    const gap = width < height ? .054 : .035;
    return { rect:[x, y + (lift + lane * gap) * height, w, h], tilt, lane };
  });
}

export function mountainPrint(reel) {
  const prints = printSources(reel);
  if (!prints) return null;
  const aspects = prints.map(img => +img.getAttribute('width') / +img.getAttribute('height'));
  let layout, gallery, W, H, spilling = false, missed = false;
  const rects = new Float32Array(prints.length * 4);
  const pose = new Float32Array(prints.length * 3);
  const mountain = rects.subarray(MOUNTAIN * 4, MOUNTAIN * 4 + 4);

  function release() {
    missed = false;
    if (!spilling) return;
    reel.classList.remove('is-spilling');
    reel.style.removeProperty('--reel-ink');
    spilling = false;
  }

  function update(distance, P, width, height, ready) {
    if (P <= -.2 || distance >= HOLD.leadIn * height) { release(); return null; }
    if (!ready) {
      release();
      missed = P > -.195;
      return null;
    }
    if (missed || P >= .89) return null;
    if (!layout || width !== W || height !== H) {
      W = width; H = height;
      layout = printLayout(W, H, aspects);
      gallery = galleryLayout(W, H, aspects);
      release();
    }
    if (P >= CAMERA.end) return { rect: layout[MOUNTAIN].rect, submerged: true };
    if (!spilling) {
      spilling = true;
      reel.classList.add('is-spilling');
    }
    // Follow the gallery exactly during the handoff. The Hermite curve
    // starts at scroll speed and ends at rest before the first drip.
    const take = smoothstep((P + .2) / .009);
    const travel = (H - distance) / H, coast = .116;
    const t = Math.min(1, Math.max(0, (travel - coast) / .315));
    reel.style.setProperty('--reel-ink', String(1 - take));
    for (let i = 0; i < prints.length; i++) {
      const {rect:[x,y,w,h],tilt,lane} = layout[i];
      const rise = (gallery[i].rect[1] - y) / H;
      const remaining = (rise - coast) * (1 - smoothstep(t)) - (travel - coast) * (1 - t) ** 2;
      rects[i*4] = x;
      rects[i*4+1] = y + H * remaining;
      rects[i*4+2] = w;
      rects[i*4+3] = h;
      pose[i*3] = aspects[i];
      pose[i*3+1] = tilt;
      pose[i*3+2] = lane;
    }
    return { rect: mountain, rects, pose, transfer: take };
  }
  return { update, release };
}
