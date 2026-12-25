// Sample just the two printed patches at the Science landing. Leave the
// line breaks (including text-wrap:pretty) and flex gaps to the browser.
export function scienceInk(band, inset) {
  // Browsers can withhold canvas readback. Leave the sky and all the
  // other draws running, and remember the failure until the next layout.
  try { return sample(band, inset); }
  catch { return null; }
}

function sample(band, inset) {
  const head = band.querySelector('.band-head'), info = band.querySelector('.band-info');
  const box = head.getBoundingClientRect();
  if (!box.width || !box.height) return null;
  const dy = inset - band.getBoundingClientRect().top;
  const scale = Math.min(devicePixelRatio, 2, Math.sqrt(210000 / (box.width * box.height)));
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const range = document.createRange();
  const records = [];
  function patch(rect, paint) {
    const x = Math.floor(rect.left) - 4, y = Math.floor(rect.top + dy) - 4;
    canvas.width = Math.ceil(scale * (rect.width + 8));
    canvas.height = Math.ceil(scale * (rect.height + 8));
    ctx.setTransform(scale, 0, 0, scale, -x * scale, (dy-y) * scale);
    paint();
    records.push({ x, y, pixels: ctx.getImageData(0, 0, canvas.width, canvas.height) });
  }
  function run(el) {
    const style = getComputedStyle(el);
    ctx.font = [style.fontStyle,style.fontWeight,style.fontSize,style.fontFamily].join(' ');
    ctx.fontKerning = style.fontKerning;
    ctx.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing;
    ctx.fillStyle = style.color;
    ctx.globalAlpha = Number(style.opacity);
    for (const node of el.childNodes) {
      if (node.nodeType !== Node.TEXT_NODE) continue;
      // Shape a whole line together to preserve kerning.
      const lines = [];
      for (const word of node.data.matchAll(/\S+/g)) {
        range.setStart(node, word.index);
        range.setEnd(node, word.index + word[0].length);
        const r = range.getBoundingClientRect();
        if (!r.width) continue;
        const last = lines.at(-1);
        if (last && Math.abs(last.top-r.top) < 1) last.text += ' ' + word[0];
        else lines.push({ left:r.left, top:r.top, height:r.height, text:word[0] });
      }
      for (const line of lines) {
        const text = style.textTransform === 'uppercase' ? line.text.toUpperCase() : line.text;
        const m = ctx.measureText(text);
        const ascent = m.fontBoundingBoxAscent ?? m.actualBoundingBoxAscent ?? .8*line.height;
        const descent = m.fontBoundingBoxDescent ?? m.actualBoundingBoxDescent ?? .2*line.height;
        const baseline = line.top + (line.height + ascent - descent)/2;
        ctx.fillText(text, line.left, baseline);
      }
    }
    ctx.globalAlpha = 1;
  }
  patch(box, () => {
    for (const mark of head.querySelectorAll('.reel-marks i')) {
      const r = mark.getBoundingClientRect(), s = getComputedStyle(mark);
      ctx.fillStyle = s.backgroundColor;
      ctx.globalAlpha = Number(s.opacity);
      ctx.fillRect(r.x, r.y, r.width, r.height);
    }
    head.querySelectorAll('.band-n, .d-n, .d-style, .band-title a, .band-line, .band-cta a, .band-cta a span').forEach(run);
    const link = head.querySelector('.band-cta a');
    const r = link.getBoundingClientRect(), s = getComputedStyle(link);
    const h = parseFloat(s.borderBottomWidth);
    ctx.fillStyle = s.borderBottomColor;
    ctx.fillRect(r.left, r.bottom-h, r.width, h);
  });
  if (info) {
    const r = info.getBoundingClientRect(), s = getComputedStyle(info);
    patch(r, () => {
      ctx.beginPath();
      ctx.arc(r.x+r.width/2, r.y+r.height/2, r.width/2-.5, 0, 2*Math.PI);
      ctx.fillStyle = s.backgroundColor;
      ctx.fill();
      ctx.strokeStyle = s.borderTopColor;
      ctx.stroke();
      run(info.querySelector('span'));
    });
  }
  // One RGBA32F texel per occupied sample. A float stores all 24 bits
  // of the source colour exactly, with coverage kept separate.
  let count = 0;
  for (const {pixels:{data}} of records)
    for (let i=3; i<data.length; i+=4) if (data[i]) count++;
  if (!count) return null;
  const data = new Float32Array(4096*Math.ceil(count/1024));
  let n = 0;
  for (const {x,y,pixels:{width,data:rgba}} of records) {
    for (let i=0; i<rgba.length; i+=4) {
      if (!rgba[i+3]) continue;
      data[n++] = x + (i/4 % width + .5)/scale;
      data[n++] = y + (Math.floor(i/4/width) + .5)/scale;
      data[n++] = (rgba[i]<<16) + (rgba[i+1]<<8) + rgba[i+2];
      data[n++] = rgba[i+3]/255;
    }
  }
  return { data, count, pitch:1/scale };
}
