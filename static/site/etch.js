// The sweep cuts through the live heading, paragraphs and link together.
// Use the browser's actual word positions, including pretty wrapping and
// the separate arrow span. Coordinates stay local as the whole head moves.
const measured = new WeakMap();
function measureLines(head, box) {
  const lines = [], doc = head.ownerDocument, range = doc.createRange();
  for (const el of head.querySelectorAll('.band-title a,.ab-band-role,.ab-band-interest,.band-cta a')) {
    const style = getComputedStyle(el);
    const font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const walker = doc.createTreeWalker(el, 4); // SHOW_TEXT
    for (let node; (node = walker.nextNode());) {
      for (const {0:text, index} of node.data.matchAll(/\S+/g)) {
        range.setStart(node, index);
        range.setEnd(node, index + text.length);
        const r = range.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        const x = r.left - box.left, y = r.top - box.top;
        let line = lines.at(-1);
        if (!line || Math.abs(y - line.y) > 5) {
          line = {font, spacing:style.letterSpacing, y, h:r.height, words:[]};
          lines.push(line);
        }
        line.words.push({text,x});
        line.end = x + r.width;
      }
    }
  }
  return lines;
}

// One small, detached mask per layout. No canvas access during a sweep.
function mask(doc, box, lines) {
  const canvas = doc.createElement('canvas');
  canvas.width = Math.ceil(box.width);
  canvas.height = Math.ceil(box.height);
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  if (!ctx) return null;
  for (const {font,spacing,y,h,words} of lines) {
    ctx.font = font;
    if ('letterSpacing' in ctx) ctx.letterSpacing = spacing === 'normal' ? '0px' : spacing;
    const m = ctx.measureText('Mg');
    const baseline = y + (h + m.fontBoundingBoxAscent - m.fontBoundingBoxDescent)/2;
    if (!Number.isFinite(baseline)) return null;
    for (const {text,x} of words) {
      if ('letterSpacing' in ctx || !parseFloat(spacing)) ctx.fillText(text, x, baseline);
      else {
        // Preserve kerning and tracking on older WebKit.
        const width = ctx.measureText(text).width;
        for (let i=0; i<text.length; i++) {
          const dx = width - ctx.measureText(text.slice(i)).width + i*parseFloat(spacing);
          ctx.fillText(text[i], x+dx, baseline);
        }
      }
    }
  }
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

// Scan up and down through the *ink* in each column. A weighted quantile
// alternates between the upper and lower strokes of loops without aiming
// at the hole in the middle. Bridge spaces, then round the turns in x so
// an instant reversal follows exactly the same path in the other direction.
function trace({data,width,height}, {y,h}, index) {
  const top = Math.max(0, Math.floor(y)), bottom = Math.min(height, Math.ceil(y+h));
  const stride = 4*width, path = new Float32Array(width);
  let last = -1;
  for (let x=0; x<width; x++) {
    const start = top*stride + 4*x+3, end = bottom*stride;
    let ink = 0;
    for (let i=start; i<end; i+=stride) ink += data[i];
    if (ink < 64) continue;
    const angle = 2*Math.PI*x/Math.max(44,h) + 2.4*index;
    let target = ink*(.5 + .43*Math.cos(angle)), i = start;
    while (target > data[i]) { target -= data[i]; i += stride; }
    path[x] = top + (i-start)/stride + target/data[i];
    if (last < 0) path.fill(path[x], 0, x);
    else for (let j=last+1; j<x; j++) path[j] = path[last] + (path[x]-path[last])*(j-last)/(x-last);
    last = x;
  }
  if (last < 0) return null;
  const radius = Math.max(2, Math.round(h*.05)), smooth = new Float32Array(last+1);
  for (let x=0; x<=last; x++) {
    let sum = 0;
    for (let j=-radius; j<=radius; j++) {
      sum += path[Math.max(0, Math.min(last,x+j))] * (radius+1-Math.abs(j));
    }
    smooth[x] = sum/((radius+1)**2);
  }
  return smooth;
}

export function measureEtching(head) {
  const box = head.getBoundingClientRect(), lines = measureLines(head, box);
  const key = JSON.stringify(lines);
  const cached = measured.get(head);
  if (cached?.key === key) return cached;
  let image;
  try { image = mask(head.ownerDocument, box, lines); }
  catch { /* Privacy settings can disable canvas readback. Keep the fan. */ }
  const paths = lines.map((line,i) => image && trace(image, line, i));
  const etching = {
    key,
    sample(x, out) {
      out.fill(0);
      const u = Math.max(0, x-.5), col = Math.floor(u);
      for (let i=0; i<lines.length && i<out.length; i++) {
        const p = paths[i];
        if (!p) {
          if (x < lines[i].end) out[i] = lines[i].y + lines[i].h/2;
        } else if (x < p.length) {
          out[i] = p[col] + (u-col)*(p[Math.min(col+1,p.length-1)]-p[col]);
        }
      }
      return out;
    },
  };
  measured.set(head, etching);
  return etching;
}
