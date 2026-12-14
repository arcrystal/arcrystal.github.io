// Measure the actual text run. The link's own box includes a hover arrow
// from ::after, and the h2 spans the entire grid column.
export function measureOpeningType(anchor) {
  const text = anchor?.textContent?.trim();
  if (!text) return null;
  const range = anchor.ownerDocument.createRange();
  range.selectNodeContents(anchor);
  const rects = range.getClientRects();
  if (rects.length !== 1) return null;
  const { left, top, width, height } = rects[0];
  if (!(width > 0 && height > 0)) return null;
  const s = getComputedStyle(anchor);
  return {
    box: [left, top, width, height], text,
    font: `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`,
    letterSpacing: s.letterSpacing, fontKerning: s.fontKerning,
  };
}

// Draw once at a fixed sampling density, independent of the display's
// device pixel ratio. The font box includes the ascent and descent, while
// actualBoundingBoxAscent would omit the space above these particular letters.
function inkMask({box:[,,w,h], text, font, letterSpacing, fontKerning}, height) {
  const canvas = document.createElement('canvas');
  canvas.height = height;
  // Keep rows aligned when the relief is uploaded as a single GL_RED channel.
  const width = canvas.width = Math.min(2048, 4*Math.ceil(height*w/h/4));
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  if (!ctx) return null;
  ctx.font = font;
  ctx.fontKerning = fontKerning;
  if ('letterSpacing' in ctx) ctx.letterSpacing = letterSpacing;
  const m = ctx.measureText(text);
  const baseline = (h + m.fontBoundingBoxAscent - m.fontBoundingBoxDescent)/2;
  const tolerance = Math.max(1,w*.025);
  if (!Number.isFinite(baseline)) return null;
  ctx.scale(width/w,height/h);
  if (Math.abs(m.width-w)<=tolerance) {
    ctx.fillText(text,0,baseline);
  } else {
    // Older canvases ignore tracking. Subtract each suffix's advance so
    // pair kerning before the next letter is included in its position.
    const spacing = parseFloat(letterSpacing);
    if (!Number.isFinite(spacing) || Math.abs(m.width+spacing*text.length-w)>tolerance) return null;
    for (let i=0; i<text.length; i++) {
      const x = m.width - ctx.measureText(text.slice(i)).width + i*spacing;
      ctx.fillText(text[i],x,baseline);
    }
  }
  return ctx.getImageData(0,0,width,height);
}

// Low-discrepancy R2 sequence with a small seeded displacement to break up
// diagonals. Work in a square before cropping so distances are isotropic.
function scatter({data, width, height}, count) {
  let ink = 0;
  for (let i=3; i<data.length; i+=4) if (data[i]>=128) ink++;
  if (ink < width*height*.01) return null;
  const jitter = .47*Math.sqrt(ink/count);
  const size = Math.max(width,height);
  const limit = 2*Math.ceil(count*size*size/ink);
  let state = 0x6aca51;
  function random() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 8)/16777216;
  }
  const points = new Float32Array(count*4);
  const bins = new Uint32Array(width);
  // The inverse plastic constant and its square as 32-bit fractions.
  // Incrementing modulo 2^32 walks the sequence without floating remainders.
  const unit = size/4294967296;
  let n=0, u=0x80000000, v=0x80000000;
  for (let i=1; i<=limit && n<points.length; i++) {
    u = (u + 0xc13fa9a9) >>> 0;
    v = (v + 0x91e10da6) >>> 0;
    if (v*unit>=height+jitter) continue;
    const y = Math.fround((v*unit + (random()-.5)*jitter)/height);
    if (y<0 || y>=1) continue;
    const x = Math.fround((u*unit + (random()-.5)*jitter)/width);
    if (x<0 || x>=1) continue;
    const col = Math.floor(x*width);
    if (data[4*(Math.floor(y*height)*width+col)+3]<128) continue;
    bins[col]++;
    points[n++] = x;
    points[n++] = y;
    points[n++] = random();
    points[n++] = random();
  }
  if (n!==points.length) return null;

  // Counting sort in mask columns, preserving the scatter within each.
  for (let i=1; i<width; i++) bins[i]+=bins[i-1];
  const ordered = new Float32Array(n);
  for (let i=n-4; i>=0; i-=4) {
    const j = 4*--bins[Math.floor(points[i]*width)];
    for (let k=0; k<4; k++) ordered[j+k]=points[i+k];
  }
  return ordered;
}

// One [range x, range y, seed, seed] record per fleck. Cache until the
// measured type changes. A failed canvas leaves the native heading intact.
export function sampleOpeningType(measure, count) {
  if (!measure || !Number.isInteger(count) || count<1) return null;
  try {
    const mask = inkMask(measure,Math.min(512,Math.ceil(2.5*Math.sqrt(count))));
    return mask && scatter(mask,count);
  } catch {
    return null;
  }
}

// Locate the half-coverage contour between adjacent texel centres. Keep
// the fractional crossing rather than snapping a bevel to the pixel grid.
// Each crossing contributes only within the fixed 16-texel texture range.
function relief({data, width, height}) {
  const n = width*height, span = Math.max(width,height);
  const costs = new Float32Array(n);
  const best = new Float32Array(n).fill(256);
  const sites = new Int32Array(span), cuts = new Float32Array(span);
  function sweep(w,h,dx,dy) {
    costs.fill(256);
    for (let y=0; y<h; y++) {
      const base = y*dy;
      let prev = 0;
      for (let x=0; x<=w; x++) {
        const alpha = x<w ? data[4*(base+x*dx)+3] : 0;
        if ((alpha>=128)!==(prev>=128)) {
          const edge = x-1+(127.5-prev)/(alpha-prev);
          const end = Math.min(w,x+16);
          for (let i=Math.max(0,x-16); i<end; i++) {
            const p = base+i*dx;
            costs[p] = Math.min(costs[p],(i-edge)*(i-edge));
          }
        }
        prev=alpha;
      }
    }
    // Complete the distance transform down each column. Each row offers
    // a parabola cost + (y-row)^2. Keep the lower envelope by discarding
    // a site whenever its new intersection precedes its old one.
    for (let x=0; x<w; x++) {
      const base = x*dx;
      let k = -1;
      for (let y=0; y<h; y++) {
        const cost = costs[base+y*dy];
        if (cost>=256) continue;
        let cut = -Infinity;
        while (k>=0) {
          const p = sites[k];
          cut = ((cost+y*y)-(costs[base+p*dy]+p*p))/(2*(y-p));
          if (cut>cuts[k]) break;
          k--;
        }
        sites[++k] = y;
        cuts[k] = cut;
      }
      if (k<0) continue;
      let j=0;
      for (let y=0; y<h; y++) {
        while (j<k && cuts[j+1]<y) j++;
        const p = sites[j], i = base+y*dy;
        best[i] = Math.min(best[i],costs[base+p*dy]+(y-p)*(y-p));
      }
    }
  }
  // Include both orientations so horizontal and vertical stems are
  // equally smooth. Outside the unpadded crop the coverage is zero.
  sweep(width,height,1,width);
  sweep(height,width,width,1);
  const bytes = new Uint8Array(n);
  let ink = false;
  for (let i=0; i<n; i++) {
    const inside = data[i*4+3]>=128;
    ink ||= inside;
    const d = Math.round(Math.sqrt(best[i])*8);
    bytes[i] = inside ? Math.min(255,128+d) : 128-d;
  }
  return ink ? {width,height,data:bytes} : null;
}

// Signed distance in the same y-down range as the flecks. One texel
// corresponds to eight counts, positive into the letter, 128 at the edge.
export function openingTypeRelief(measure) {
  if (!measure) return null;
  try {
    const mask = inkMask(measure,measure.box[2]<240 ? 192 : 320);
    return mask && relief(mask);
  } catch {
    return null;
  }
}
