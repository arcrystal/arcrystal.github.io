// Frame 02 is the upright Patagonia print. The Sidereal contact sheet
// and the live gallery use the same twelve frames and responsive layout.
export const MOUNTAIN = 1;

// Indices in the original album. Follow the stock around each bend,
// starting on the left in landscape and on the right in portrait.
// The two prints from Japan share a length of film before either lifts.
export const PRINT_FEED = Object.freeze({
  wide: Object.freeze([0, 4, 2, 8, 6, 10,   11, 9, 7, 5, 3, 1]),
  tall: Object.freeze([0, 8, 2, 9,   1, 3, 7, 10,   11, 4, 5, 6]),
});
export const FUJI = 2, DEER = 8;

export function printSources(reel) {
  const prints = Array.from(reel?.querySelectorAll('.dr-print img') ?? []);
  return prints.length === 12 && prints[MOUNTAIN].src.includes('/p33-') ? prints : null;
}

// Weave the prints across shallow arcs, like two (three in portrait)
// staggered drying lines.
export function printLayout(width, height, aspects) {
  const tall = width < height, rows = tall ? 3 : 2, columns = aspects.length / rows;
  const feed = tall ? PRINT_FEED.tall : PRINT_FEED.wide;
  const step = width * .93 / (columns + .35);
  const top = Math.min(.14 * height, Math.max(.082 * height, 66));
  const bow = .041 * height;
  const pitch = (.461 * height - bow - top) / rows;

  // Use the full negatives, at equal height. Their inner margins share
  // a pool of light. Split the remaining rail evenly on either side.
  const gap = Math.max(8, Math.min(step * .125, pitch * .142));
  // The atlas stores its aspect ratios in a Float32Array. Use that same
  // precision for centres and tilt even when measuring the DOM images.
  const ratio = i => Math.fround(aspects[i]);
  const pairAspect = ratio(FUJI) + ratio(DEER);
  const pairHeight = Math.min(pitch * 1.10, ((tall ? 2.49 : 2.13) * step - gap) / pairAspect);
  const wing = (width - pairHeight * pairAspect - gap) / 2;
  const outsideWidth = i => Math.min(step * (tall ? .76 : .888), pitch * .84 * ratio(i));
  // Allocate the spare space by the actual widths of the negatives.
  // This keeps a portrait among landscapes from stranding an empty gap.
  const offsets = [];
  const count = columns / 2 - 1;
  for (const side of [-1, 1]) {
    const ids = side < 0 ? feed.slice(0, count) : feed.slice(columns - count, columns).reverse();
    const space = (wing - ids.reduce((total, i) => total + outsideWidth(i), 0)) / (count + 1);
    let x = space;
    for (const i of ids) {
      const w = outsideWidth(i);
      offsets[i] = (tall ? -side : side) * (width / 2 - x - w / 2);
      x += w + space;
    }
  }
  return Array.from(aspects, (aspect, i) => {
    const slot = feed.indexOf(i), row = Math.floor(slot / columns), column = slot % columns;
    const reverse = tall ? row % 2 === 0 : row % 2 === 1;
    const col = reverse ? columns - 1 - column : column;
    const lane = row / (rows - 1) - .5;
    if (i === FUJI || i === DEER) {
      const w = aspect * pairHeight;
      const x = i === FUJI ? wing : width - wing - w;
      const y = top + (pitch - pairHeight) / 2 + bow * (tall ? .36 : .61);
      return { rect:[x,y,w,pairHeight], tilt:i === FUJI ? -.016 : .012, lane };
    }
    // Keep the lower lines registered to the descent into the water.
    const offset = row === 0 ? offsets[i] : (col - (columns - 1) / 2 + lane * .35) * step;
    const cx = width / 2 + offset;
    const cy = top + (row + .5) * pitch + bow * (1 - (row ? 1 : .55) * (2 * offset / width) ** 2);
    const w = row === 0 ? outsideWidth(i) : Math.min(step * (tall ? .838 : .888), pitch * .84 * aspect);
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

// The incoming film, gallery and outgoing emulsion must share the same
// four painted edges. Snap once before the browser applies the tilt.
export function printEdges([x,y,w,h]) {
  const left = Math.round(x), top = Math.round(y);
  return [left, top, Math.round(x+w) - left, Math.round(y+h) - top];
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
