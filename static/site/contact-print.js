// One continuous strip of 35 mm film. Lengths along the emulsion are in frame
// pitches. The two return bends turn the print over, so expose 03–05 backwards.
import { clamp, lerp, smooth } from './lib/util.js';

const PITCH = 816, HEIGHT = 640;
const titles = ['MOUNT FUJI', 'SŌUNKYŌ', 'HÀ GIANG', 'NINH BÌNH', 'LOS CUERNOS', 'LAS TORRES', 'PERITO MORENO'];
const windows = [1.125, 2.125, 5, 6, 7, 9.875, 10.875];
const end = 11.625;
const lastX = windows[6] - 10;
const picture = 768 / PITCH;

function printStock(sheet) {
  // Keep individual canvases inside mobile texture limits. Each starts
  // exactly on a perforation pitch and can pass through either bend.
  return [0, 4, 8].map(start => {
    const stock = document.createElement('canvas');
    stock.width = PITCH * 4;
    stock.height = HEIGHT;
    const c = stock.getContext('2d');
    const base = c.createLinearGradient(0, 0, 0, HEIGHT);
    for (const [at, color] of [[0,'#c39364'], [.011,'#3f3027'], [.18,'#241d19'], [.49,'#120e0c'],
      [.83,'#211b17'], [.99,'#36261f'], [1,'#b48c69']]) base.addColorStop(at, color);
    c.fillStyle = base;
    c.fillRect(0, 0, stock.width, HEIGHT);
    for (const y of [5, 94, 545, 634]) {
      c.fillStyle = '#a4764c66';
      c.fillRect(0, y, stock.width, 2);
    }
    for (let k = 0; k < 32; k++) {
      const x = (k + 0.5) * PITCH / 8;
      for (const y of [40, HEIGHT - 79]) {
        c.beginPath();
        c.roundRect(x - 27, y, 54, 39, 7);
        c.strokeStyle = '#efb48255';
        c.lineWidth = 3;
        c.stroke();
        c.globalCompositeOperation = 'destination-out';
        c.fill();
        c.globalCompositeOperation = 'source-over';
      }
    }
    c.fillStyle = '#e5a45c';
    windows.forEach((at, i) => {
      if (at < start || at >= start + 4) return;
      c.save();
      c.translate((at - start) * PITCH, 0);
      if (start === 4) c.scale(-1, 1);
      c.drawImage(sheet, i % 4 * 768, Math.floor(i / 4) * 432, 768, 432, -384, 104, 768, 432);
      const n = '0' + (i + 1);
      c.font = 'bold 26px "JetBrains Mono", monospace';
      c.fillText(n + '  ▸  ' + titles[i], -378, 30);
      c.fillText(n + 'A', 324, 629);
      c.font = '22px "JetBrains Mono", monospace';
      c.fillText('AC  400', 282, 29);
      c.fillText('HEADWATERS   •   35 MM', -378, 626);
      for (let j = 0; j < 56; j++) {
        if ((7 * j + i) % 11 < 6) c.fillRect(30 + j * 4, 607, 3, 21);
      }
      c.restore();
    });
    return stock;
  });
}

// The camera starts at the optical centre of frame seven. Straight to start
// with, the film bows in depth as we see the two overlapping return bends.
// Orthographic strips let us keep real holes, curved reflections and smooth
// edges even on machines where the site has fallen back from WebGL.
export function contactPrint(canvas, sheet) {
  const ctx = canvas.getContext('2d', { alpha: true });
  const stock = printStock(sheet);

  return function draw(seconds, width, height, filmWidth) {
    const px = Math.min(devicePixelRatio, 2, 2400 / Math.max(width, height));
    const w = Math.round(width * px), h = Math.round(height * px);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.resetTransform();
    ctx.clearRect(0, 0, w, h);
    const pull = smooth(seconds / 3.65);
    const sheetSize = Math.min(w / 4.34, h / 3.27);
    const initial = filmWidth * px / picture;
    const zoom = initial * Math.pow(sheetSize / initial, pull);
    const bend = smooth((seconds - .95) / 2.45);
    const feed = clamp((seconds - 4.55) / 2.5);
    const winding = Math.max(14.2, end + w / (2 * sheetSize)) * feed * feed * (2 - feed);
    const roll = bend * (-.093 + .044 * Math.sin(seconds * 1.55) - .11 * feed);
    const shift = smooth((seconds - 1.05) / 2.66);
    const offsetX = -lastX * (1 - shift);
    const offsetY = -.85 * (1 - shift);
    const wave = seconds * 1.44 + winding * .45;
    const radius = Math.hypot(w, h) / (2 * zoom) + .5;

    // Projection of a vertical section of film. Both sides of a fold
    // converge at the same point with a vertical tangent.
    function sample(s) {
      const row = Math.max(0, Math.floor(s / 4));
      const u = s - row * 4 - 2;
      const x = row === 1 ? -u : u;
      // Free ends travel in a straight line past the side of the screen.
      const free = (row === 0 && x < 0) || (row === 2 && x > 0);
      const edge = free ? 0 : clamp((Math.abs(x) - 1.34) / .66);
      const turn = edge * edge;
      const curl = Math.sin(edge * Math.PI / 2);
      const X = x + Math.sign(x) * .66 * turn * (1 - edge);
      const loop = row === 1 ? -Math.sign(x) : 1 - row;
      const ripple = Math.sin(x * 2.08 + wave + row * 1.46) * (1 - edge);
      const y = (row - 1) * .85 + loop * .425 * turn
        + bend * (.066 * ripple + .122 * Math.sin(x * 1.7 + wave * .4) + .046 * x);
      const scale = 1 + bend * (.065 * ripple + .047 * (row - 1) * (1 - edge) - .1 * curl);
      return { x: X + offsetX, y: y + offsetY, height: scale * HEIGHT / PITCH, edge, ripple };
    }

    ctx.translate(w / 2, h / 2);
    ctx.rotate(roll);
    ctx.scale(zoom, zoom);
    // The leading tab and the departing tail stay free. Shorter samples in
    // the bends keep sprocket holes round as the film turns away.
    const start = .375 - winding;
    const tail = end - winding;
    for (let s = start; s < tail - .00001;) {
      const source = s + winding;
      const part = Math.floor((source + 1e-7) / 4);
      const a = sample(s);
      const step = Math.min(a.edge ? .009 : .026, (part + 1) * 4 - source,
        4 * (Math.floor(s / 4) + 1) - s, tail - s);
      const b = sample(s + step);
      const dx = b.x - a.x, dy = b.y - a.y;
      const span = Math.abs(dx) * zoom;
      if (span > .001 && Math.abs(a.x) <= radius && Math.abs(a.y) <= radius) {
        const mid = (a.height + b.height) / 2;
        // Slight overlap along the grain eliminates transparent hairlines
        // between adjacent affine slices on fractional pixel displays.
        const cover = Math.min(.8 / zoom, Math.abs(dx) * .36);
        ctx.save();
        ctx.transform(Math.sign(dx), dy / Math.abs(dx), 0, 1, a.x, a.y);
        const size = Math.abs(dx) + cover;
        const extra = cover / Math.abs(dx);
        ctx.drawImage(stock[part], (source - part * 4) * PITCH, 0, step * PITCH * (1 + extra), HEIGHT,
          0, -mid / 2, size, mid);
        // Gloss moves independently of the dye. Mask to the acetate so the
        // perforations and space behind them stay open.
        if (bend > 0) {
          const glint = Math.pow(Math.max(0, Math.sin(s * 2.36 - wave)), 18);
          const shade = a.edge * .48 + .09 * (1 - a.ripple);
          const shine = .115 * glint + .29 * Math.exp(-180 * (a.edge - .71) ** 2);
          ctx.globalCompositeOperation = 'source-atop';
          ctx.fillStyle = 'rgba(12,6,4,' + shade * bend + ')';
          ctx.fillRect(0, -mid / 2, size, mid);
          ctx.fillStyle = 'rgba(255,232,197,' + shine * bend + ')';
          ctx.fillRect(0, -mid / 2, size, mid);
        }
        ctx.restore();
      }
      s += step;
    }
    // Until the glass has receded, use the actual decoded final frame,
    // aligned pixel for pixel over its smaller print.
    return { scale: zoom / initial, opacity: 1 - smooth((seconds - .48) / .47), feed };
  };
}
