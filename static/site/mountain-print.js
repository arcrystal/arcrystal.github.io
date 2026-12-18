// Frame 02 is the upright Patagonia print. The Sidereal contact sheet
// and the live gallery use the same twelve frames and responsive layout.
export const MOUNTAIN = 1;

export function printSources(reel) {
  const prints = Array.from(reel?.querySelectorAll('.dr-print img') ?? []);
  return prints.length === 12 && prints[MOUNTAIN].src.includes('/p33-') ? prints : null;
}

// Weave the prints across shallow arcs, like two (three in portrait)
// staggered drying lines.
export function printLayout(width, height, aspects) {
  const rows = width < height ? 3 : 2, columns = aspects.length / rows;
  const step = width * .93 / (columns + .35);
  const top = Math.min(.14 * height, Math.max(.082 * height, 66));
  const bow = .041 * height;
  const pitch = (.461 * height - bow - top) / rows;
  return Array.from(aspects, (aspect, i) => {
    const row = i % rows, column = Math.floor(i / rows);
    // Portrait film enters from the right. Keep frame 01 on that side
    // through the lift into the gallery.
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

// Enlarged type can take some of the space above the prints. Keep each
// print centred on its own column, preserving proportions and row order.
export function fitCaption(layout, height, captionBottom) {
  const top = Math.min(...layout.map(({ rect }) => rect[1]));
  const scale = Math.min(1, (height - captionBottom) / (height - top));
  if (scale >= 1) return layout;
  return layout.map(({ rect: [x,y,w,h], ...rest }) => ({
    ...rest, rect: [x + (1-scale)*w/2, captionBottom + (y-top)*scale, w*scale, h*scale],
  }));
}
