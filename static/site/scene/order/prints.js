// The tray is the horizon. Both sides of the surface use the same crossing in seconds.
import { CROSSING, leads } from './passage.js';
import { MOUNTAIN } from '../../mountain-print.js';

export const waterline = t => Math.max(0, .92 * (1 - (Math.max(0, t) / CROSSING) ** 2.6358381667684117));

const mix = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, x) => {
  const k = Math.max(0, Math.min((x - a) / (b - a), 1));
  return k * k * (3 - 2 * k);
};
const { sin, cos, min, max, PI } = Math;
const black = '#090b10', white = '#f6efdc';

// A parcel released from the lip picks up speed as it falls. Read the
// flow rate backwards from its time of arrival so the two halves of the
// current carry the same swells across the moving surface.
// Invert h = .38 t + 1.9 t² in viewport heights.
function travel(h) {
  return 2 * h / (.38 + Math.sqrt(.38 * .38 + 7.6 * h));
}
function pulse(dark, age) {
  const a = age * (dark ? 22.5 : 19.8) + .36 * sin(12 * age + (dark ? .7 : 2.2));
  const swell = .5 + .5 * cos(a + (dark ? 1.78 : 2.28));
  return .68 + .85 * swell * swell * swell + .13 * sin(1.77 * a + .4);
}
function front(dark, age) {
  return (dark ? 24 : 29) * max(0, age);
}
function profile(q, neck) {
  return q < 1 ? Math.sqrt(max(0, q * (2 - q))) : mix(1, neck, smooth(1, 3.35, q));
}
const dropSize = (dark, age) => (dark ? .031 : .024) * (1 + 1.3 * max(0, age));
export function entryRadius(dark, age) {
  return dropSize(dark, age) * profile(front(dark, age), .46 * pulse(dark, age));
}

function ramp(g, colors) {
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}

function ellipse(c, x, y, a, b, color) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, a, b, 0, 0, 2 * PI);
  c.fill();
}

// A light probe for the curved surface of a stream. Each row is a
// meridian tilt, each column an angle around it. Bake the room once so
// a single light catches the throat, belly and lip of every moving bead.
function safelight(night) {
  const probe = new Uint8ClampedArray(2 * 128 * 256 * 4);
  const sq = x => x * x;
  const glow = (d, w) => 1 / sq(1 + sq(d / w));
  for (let j = 0; j < 128; j++) {
    const y = j / 63.5 - 1;
    const f = Math.sqrt(1 - y * y);
    for (let i = 0; i < 256; i++) {
      const x = (i / 127.5 - 1) * f;
      const z = Math.sqrt(max(0, f * f - x * x));
      const rim = (1 - z) ** 2.8;
      // The long amber window at left, paper reflected from the right,
      // and the trough of warm light beneath the falling paint.
      const amber = glow(x + .79, night ? .19 : .38) * glow(y + .1, .85);
      const soft = glow(x - .48, .42) * glow(y + .29, .76);
      const side = glow(x - .88, .16) * glow(y - .15, .75);
      const tray = glow(y - .53 - .2 * x * x, .18) * z;
      const slit = glow(x + .7 - .18 * y, night ? .042 : .103) * glow(y + .03, .39);
      const lamp = glow(x + .48, .17) * glow(y + .36, .17);
      const spec = .76 * slit + lamp + .49 * side * glow(x - .85, .053) +
        .42 * glow(y - .47, .041) * glow(x - .38, .34);
      const warm = 54 * amber + 41 * side + 42 * tray + 128 * rim;
      const cool = (night ? 13 : 32) * soft + 18 * glow(x - .42, .086) * glow(y, .32);
      const shade = 74 * (.44 + .32 * x + .28 * y) + 39 * tray + 29 * rim +
        46 * glow(x + .74, .34) + 68 * glow(x - .58, .26) + 11 * glow(y - .25, .21);
      const light = 16 * amber + 16 * side + 81 * rim + 121 * spec;
      const p = (256 * j + i) * 4, q = p + 128 * 256 * 4;
      probe[p] = 6 + warm + .68 * cool + 249 * spec;
      probe[p + 1] = 7 + (night ? .24 : .72) * warm + .86 * cool + 221 * spec;
      probe[p + 2] = 12 + (night ? .25 : .63) * warm + cool + (night ? 218 : 192) * spec;
      probe[q] = 255 - (night ? .94 : .57) * shade + .68 * light + (night ? 65 * amber : 0);
      probe[q + 1] = 251 - (night ? 1.08 : .84) * shade + .86 * light;
      probe[q + 2] = 236 - (night ? .86 : .97) * shade + 1.05 * light;
    }
  }
  return probe;
}

// The lip stays wet while the thread stretches. The bulb contracts
// into a free drop and the cut end recoils towards the paper.
function fall(ink, probe, d, top, line, { x, y, shear, r, length, pale, phase, pinch, primary, age, height }) {
  const distance = line - y;
  const clock = age + travel(distance / height);
  const bulb = min(r, length * .5);
  const foot = length - bulb, gap = min(foot * .63, bulb * 2.52);
  const base = foot - gap;
  const split = smooth(1, 1.21, pinch);
  const narrow = smooth(.52, 1, pinch);
  const end = mix(base, min(1.65 * r, base * .56), split);
  const start = base + split * (gap - bulb);
  const root = min((primary ? 2.35 : 1.98) * r, length * 1.58);
  const sag = smooth(1.9, 4.1, length / r);
  const row0 = max(0, Math.floor((y - 1) * d));
  const row1 = min(Math.ceil(line * d), Math.ceil((y + length) * d));
  const { data, width } = ink;
  const offset = pale ? 128 * 256 * 4 : 0;
  const color = pale ? [246, 239, 220] : [9, 11, 16];
  let prevW = 0, prevX = 0;
  for (let j = row0 - 1; j < row1; j++) {
    const h = max(0, (j + .5) / d - y);
    // Accelerating liquid thins until it reaches the leading bead.
    const u = h / r;
    const flight = clock - travel(h / height);
    const surge = primary ? pulse(!pale, flight) : 1;
    const widen = 1 + .89 * (1 / (1 + .35 * u) - 1 / (1 + .35 * distance / r));
    const w = bulb * .46 * widen * surge;
    const shoulder = (root - w) / (1 + .69 * u) ** 3;
    let a;
    if (primary) {
      // The leading drop becomes a travelling constriction. Once in
      // contact, the column accelerates through it, continuing below.
      a = bulb * profile((length - h) / bulb, w / bulb) +
        shoulder * (1 - smooth(0, min(distance, foot), h));
    } else {
      const throat = w * (1 - narrow * smooth(end - min(.86 * end, 3 * r), end, h));
      if (h <= end) a = shoulder * (1 - smooth(0, end, h)) + throat;
      else if (h < start) a = 0;
      else if (h <= foot) {
        const b = (h - start) / (foot - start);
        a = mix(w * (1 - narrow), bulb, mix(b * b * (3 - 2 * b), Math.sqrt(b * (2 - b)), split));
      } else a = Math.sqrt(max(0, bulb * bulb - (h - foot) ** 2));
    }
    // Before the weight has drawn out a thread the drop is a single
    // hanging cap, tangent to the expanding pool at the paper's edge.
    if (sag < 1 && h < foot) {
      const cap = bulb + (root - bulb) * (1 - h / foot) ** 4;
      a = mix(cap, a, sag);
    }
    const sway = smooth(0, 3, u) * smooth(0, 3, (distance - h) / r);
    const bend = sway * (.22 * sin(10 * flight + phase) + .14 * sin(21 * flight + .65 * phase));
    const center = (x + h * shear + r * bend) * d;
    const dw = (a - prevW) * d, dx = center - prevX;
    prevW = a;
    prevX = center;
    if (j < row0 || a <= 0) continue;
    const radius = a * d, lo = max(0, Math.floor(center - radius)), hi = min(width, Math.ceil(center + radius));
    const wet = smooth(-.5, max(1, .68 * r), h);
    const fluting = .143 * sin(15 * flight + phase);
    for (let i = lo; i < hi; i++) {
      const edge = i + .5 - center;
      const l = min(1, max(-1, edge / radius));
      // Outward normal of a moving surface of revolution.
      const slope = -dw - l * dx;
      const v = slope / Math.sqrt(1 + slope * slope);
      // Fluting in the neck gently shifts the reflection of the safelight.
      const tilt = l + fluting * (1 - l * l);
      const row = (1 + v) * 63.5;
      const p = offset + 4 * (256 * Math.floor(row) + Math.round((1 + tilt) * 127.5));
      const next = row < 127 ? p + 1024 : p, blend = row - Math.floor(row);
      const q = ((j - top) * width + i) * 4;
      // A short path through the rim bends the warm light of the tray.
      const thin = 1 / (1 + a * (1 - l * l) * 1.4);
      const caustic = thin * (pale ? -14 - 14 * l : 13 + 17 * l);
      const alpha = min(1, min(2 * radius, radius + .5 - Math.abs(edge)));
      if (alpha < .99 && data[q + 3] > 254 * alpha) continue;
      data[q] = mix(color[0], mix(probe[p], probe[next], blend) + caustic, wet);
      data[q + 1] = mix(color[1], mix(probe[p + 1], probe[next + 1], blend) + caustic * .45, wet);
      data[q + 2] = mix(color[2], mix(probe[p + 2], probe[next + 2], blend) + caustic * .22, wet);
      data[q + 3] = 255 * alpha;
    }
  }
}

// Rake the snow of print 02 with the amber safelight. Multiplication
// carries the original fractures of the snow through the light and
// leaves the deep rock nearly untouched. Follow the central gully down
// to the existing ivory bead on the edge, before the paper washes out.
function snowLight(c, width, height, t, feed, night) {
  if (t <= 0 || t >= .63) return;
  const u = smooth(.014, .61, t);
  c.save();
  c.beginPath();
  c.rect(0, 0, width, height);
  c.clip();
  c.translate(width * mix(.56, feed, u), height * (.17 + .91 * u));
  c.rotate(.235 * (1 - u));
  c.scale(width * (.51 - .31 * u), height * ((night ? .123 : .20) - .049 * u));
  c.globalCompositeOperation = 'multiply';
  c.globalAlpha = smooth(0, .147, t) * (1 - smooth(.51, .63, t));
  c.fillStyle = ramp(c.createRadialGradient(0, 0, 0, 0, 0, 1),
    night ? ['#ff9657', '#ff5725c8', '#ff48189e', '#ff5e3433', '#ff724000']
      : ['#ffd293', '#ff9464ca', '#ff8f629e', '#ff7b5a44', '#ff724000']);
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}

// An emulsion collecting unevenly along the lower paper edge. The image remains
// registered to the paper while the edge grows into a pool feeding the falls.
function print(c, p, x, y, zoom, t, pale, feed, night) {
  const { width, height, tilt, border } = p;
  const age = t - .1 * (1 + sin(1.7 * p.id));
  const wash = smooth(.2, 1.59, age), pool = smooth(0, .71, age);
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  c.scale(zoom, zoom);
  c.translate(-width / 2, -height);
  // Carry the drying-line shadow down to the tray. The reflection reads
  // it from this same plate, so its footprint follows the paper on both sides.
  const stretch = smooth(.02, 1.29, t);
  c.globalAlpha = 1 - .87 * stretch;
  c.drawImage(p.shadow, -40, -40, width + 80, (height + 92) * (1 + .24 * stretch));
  c.globalAlpha = 1;
  c.fillStyle = '#f2eee6';
  c.fillRect(-border, -border, width + 2 * border, height + 2 * border);
  // The two proofreader's marks leave with the gallery caption.
  if (p.mark && t < .3) {
    c.save();
    c.translate(width * .28 + p.mark * .5, height + 9);
    c.rotate(-7 * PI / 180);
    c.scale(p.mark / 100, .1);
    c.translate(-50, -50);
    c.globalAlpha = 1 - smooth(0, .3, t);
    c.fillStyle = '#ffaf7c';
    c.fill(p.stroke);
    c.restore();
  }
  if (p.crop) {
    const [left, top, cw, ch] = p.crop;
    // Emulsion accelerates down the existing image. Adjacent strips
    // share a broad valley but slide faster over the thinnest rivulets.
    // Keep the top attached to paper and leave the actual print border.
    const drain = smooth(.06, 1.46, age);
    const count = drain ? Math.ceil(width * .5) : 1;
    const inc = width / count;
    for (let i = 0; i < count; i++) {
      const u = i / count, k = p.id * 5.3 + age * 2.48;
      const d = u - feed;
      const stream = 1 / (1 + 69 * d * d);
      const ripple = .075 * sin(13 * u + k) + .044 * cos(32 * u - .76 * k);
      const stretch = 1 + drain * (.31 + .82 * stream + ripple);
      const overlap = drain && i < count - 1 ? .56 : 0;
      c.drawImage(p.sheet, left + u * cw, top, cw / count + overlap * cw / width, ch / stretch,
        width * u, 0, inc + overlap, height);
    }
    if (p.id === MOUNTAIN) snowLight(c, width, height, t, feed, night);
    if (wash > 0) {
      // As colour drains the small details go first. The broad tones
      // come from the same crop, softened to the scale of the pools.
      c.globalAlpha = wash * .9;
      c.drawImage(p.sheet, p.crop[0], p.crop[1] - 14, 21, 12 - 3.8 * wash * wash, 0, 0, width, height);
      c.fillStyle = ramp(c.createLinearGradient(0, 0, 0, height),
        ['#f2eee6', '#f2eee6a0', '#f2eee650', '#f2eee600']);
      c.fillRect(0, 0, width, height);
      c.globalAlpha = 1;
    }
  }
  if (pool > 0) {
    const ink = pale ? white : black;
    c.save();
    c.beginPath();
    c.rect(0, 0, width, height);
    c.clip();
    // Unequal reservoirs crowd the edge. The deepest one keeps its
    // centre on the moving stream as we pass between the photographs.
    for (let j = 0; j < 5; j++) {
      const phase = j * 5.1 + p.id;
      const center = j ? (j - .5) / 4 + .055 * sin(phase + age) : feed;
      const span = (j ? .38 + .12 * sin(phase) : .69) * (.24 + .76 * pool) * (1 + .25 * wash);
      c.save();
      c.translate(width * center, height * 1.03);
      c.scale(width * .67 * span, height * span);
      c.fillStyle = ramp(c.createRadialGradient(0, 0, 0, 0, 0, 1),
        [ink, ink + 'd7', ink + '76', ink + '23', ink + '00']);
      c.globalAlpha = pool * (j ? .82 : .94);
      c.fillRect(-1, -1, 2, 1);
      c.restore();
    }
    c.restore();
    const start = height - height * (.16 + pool * .1);
    c.fillStyle = ramp(c.createLinearGradient(0, start, 0, height), [ink + '00', ink + '50', ink]);
    c.globalAlpha = pool;
    c.fillRect(0, start, width, height - start);
    c.translate(0, height);
    c.beginPath();
    c.moveTo(0, -border * .25);
    for (let i = 0; i <= 40; i++) {
      const a = i / 40;
      c.lineTo(width * a, -border * pool * (2.6 + 1.1 * sin(18 * a + p.id) + .65 * sin(38 * a + age)));
    }
    const lip = a => {
      const d = a - feed;
      const depth = .22 + .78 * sin(13 * a + p.id + age) ** 6 +
        .27 * sin(29 * a + p.id) ** 2 + 1.4 / (1 + 144 * d * d);
      return border * pool * min(1, 14 * a, 14 - 14 * a) * (1.2 + depth);
    };
    for (let i = 80; i >= 0; i--) c.lineTo(width * i / 80, lip(i / 80));
    c.closePath();
    c.fillStyle = ramp(c.createLinearGradient(0, -4 * border, 0, 4.6 * border), [ink + '00', ink + '62', ink, ink, pale ? '#eedec2' : '#261d23', pale ? '#ddc09e' : '#774633']);
    c.fill();
    // Narrow specular line at the lower lip of the wet film.
    c.lineWidth = .17 * border;
    c.strokeStyle = ramp(c.createLinearGradient(0, 0, width, 0),
      ['#ffddaa00', '#fff5cc68', '#ffedce00', '#fff6df5a', '#ffddaa00']);
    c.beginPath();
    for (let i = 1; i < 80; i++) c.lineTo(width * i / 80, lip(i / 80) - .31 * border);
    c.stroke();
  }
  c.restore();
}

function impact(c, x, y, unit, age, pale) {
  if (age < 0) return;
  c.save();
  c.translate(x, y);
  const r = unit * dropSize(!pale, 0);
  const size = unit * dropSize(!pale, age);
  // Each crest has a dark trough. Break the highlight over the
  // returning side and let its reflection disappear into the water.
  for (let i = 0; i < 3; i++) {
    const u = age - .11 * i;
    if (u < 0) break;
    c.globalAlpha = smooth(0, .08, u) * (1 - smooth(.02, .73, u));
    const a = r * (.85 + 9 * u), b = .129 * a;
    c.beginPath();
    c.ellipse(0, 0, a, b, 0, 0, PI * 2);
    c.lineWidth = max(.76, .07 * size);
    c.strokeStyle = ramp(c.createLinearGradient(-a, 0, a, 0),
      ['#fce1bf00', '#ffefd9aa', '#ffefd912', '#ffefd9cc', '#fce1bf22']);
    c.stroke();
    c.strokeStyle = '#1a161958';
    c.translate(0, 1);
    c.stroke();
    c.translate(0, -1);
  }
  const belly = unit * entryRadius(!pale, age);
  c.globalAlpha = smooth(0, .042, age);
  const rim = pale ? '#c89970' : '#826355';
  ellipse(c, 0, 0, belly * 1.36, size * .104,
    ramp(c.createLinearGradient(-belly, 0, belly, 0), [rim, pale ? white : black, pale ? white : black, rim]));
  for (let i = 0; i < 8; i++) {
    const u = age / (.26 + .09 * sin(i * 1.7));
    if (u > 1) continue;
    const x = (i % 2 ? 1 : -1) * size * (.56 + u * (.9 + .4 * i));
    const y = -size * u * (1 - u) * (3.5 + 2 * cos(i * 1.1));
    ellipse(c, x, y, size * .05, size * .085, pale ? white : '#e8ccb6');
  }
  c.restore();
}

function reflection(c, plate, w, h, t, line, night) {
  const d = plate.height / h;
  const strength = smooth(.02, .5, t);
  c.save();
  c.globalAlpha = strength * (1 - smooth(1.18, 1.88, t));
  const depth = min(line, h * .3);
  c.fillStyle = ramp(c.createLinearGradient(0, line - 2, 0, line + h * .41),
    night ? ['#713033aa', '#782d344d', '#58293300'] : ['#ffd9bd9e', '#f8ad9873', '#dc9e9700']);
  c.fillRect(0, line - 2, w, h - line + 2);
  // Read the painted side in oscillating horizontal bands. Near the meniscus the
  // bands become almost still, joining the falling drop exactly to its reflection.
  c.translate(0, line);
  c.scale(1, -1);
  for (let y = 0; y < min(depth, h - line);) {
    // One device-pixel strip avoids combing through the mirrored rim.
    const f = y / depth, height = 1 / d;
    const dx = (5 * sin(.29 * y - 12 * t) + 12 * cos(.106 * y + 6 * t)) * f;
    const dy = (.036 * y) * sin(.12 * y + 8 * t);
    const compression = (1 - smooth(.93, 1.5, t)) * 8 / h;
    const src = y * (1 + y * compression);
    const row = height * (1 + 2 * y * compression);
    c.globalAlpha = strength * (.83 - .81 * smooth(1.14, 1.73, t)) * (1 - smooth(.08, 1, f));
    c.drawImage(plate, 0, d * (line - src + dy - row), plate.width, row * d, dx, -y - height, w, height + .05);
    y += height;
  }
  for (let i = 0; i < 52; i++) {
    const x = (sin(i * 129.123) * .48 + .5) * w;
    const y = (sin(i * 31.654 + t * 1.2) - 1) * (i % 6) * depth * .048;
    c.globalAlpha = strength * .16 * (.5 + .5 * sin(t * 4 + i)) * (1 - smooth(1.4, CROSSING, t));
    ellipse(c, x, y, min(w, h) * (.004 + .05 * sin(5 * i) ** 4), .3 + .5 * cos(i + t) ** 2, i % 3 ? '#fff0cd' : '#180b0b');
  }
  c.globalAlpha = strength;
  c.fillStyle = ramp(c.createLinearGradient(0, -4, 0, 4), night
    ? ['#4d3d3800', '#543a3f', '#f9e8cc', '#efd6bd22', '#d0825700']
    : ['#8f787700', '#a9767573', '#fff7e0', '#ffe1c85b', '#f8a87e00']);
  c.fillRect(0, -4, w, 8);
  c.restore();
}

export function createPrints(canvas, frames) {
  const c = canvas.getContext('2d');
  const plate = document.createElement('canvas');
  const back = plate.getContext('2d');
  const gloss = document.createElement('canvas');
  const raster = gloss.getContext('2d');
  const probes = [safelight(false), safelight(true)];
  const stroke = new Path2D('M0 68 L80 10 100 29 35 65 86 55 50 90 Z');
  let ink;
  let prints = [], lead, neighbor;

  // Keep one contact sheet at the resolution needed during the zoom.
  // A small strip above each crop holds its broad tones. Replaying the
  // opening never needs to decode or upload the original images again.
  const sheet = document.createElement('canvas');
  const tones = sheet.getContext('2d');
  function measure(layout, decoded) {
    const mark = min(43, max(23, innerWidth * .0255));
    prints = frames.map((el, id) => {
      const img = el.querySelector('img');
      const { rect, tilt } = layout?.[id] ?? {
        rect: ['left', 'top', 'width', 'height'].map(key => parseFloat(el.style[key])),
        tilt: parseFloat(el.style.rotate) || 0,
      };
      const [left, top, width, height] = rect;
      return { id, img, tilt, width, height, x: left + width / 2, y: top + height,
        stroke, mark: el.matches('[data-frame="t-mount-fuji"],[data-frame="p10"]') ? mark : 0,
        border: max(2, min(5, min(width, height) * .034)) };
    });
    if (decoded) {
      resize(document.documentElement.clientWidth, innerHeight);
      const cols = 4;
      const cw = min(512, Math.ceil(max(...prints.map(p => p.width)) * 3.5));
      const ch = min(480, Math.ceil(max(...prints.map(p => p.height)) * 3.5));
      sheet.width = cw * cols;
      sheet.height = (ch + 14) * Math.ceil(prints.length / cols);
      for (const p of prints) {
        const { img, width, height } = p;
        // Bake the gallery's 0 12px 26px -6px shadow at layout time.
        // Cast from outside the texture so the falling lip can stretch it.
        const shadow = p.shadow = document.createElement('canvas');
        shadow.width = Math.ceil(width + 80);
        shadow.height = Math.ceil(height + 92);
        const ctx = shadow.getContext('2d');
        ctx.shadowColor = '#070306b3';
        ctx.shadowBlur = 26;
        ctx.shadowOffsetY = 12;
        ctx.shadowOffsetX = shadow.width;
        ctx.fillRect(46 - shadow.width, 46, width - 12, height - 12);
        if (!img.naturalWidth || !width || !height) continue;
        const scale = min(img.naturalWidth / width, img.naturalHeight / height);
        const w = scale * width, h = scale * height;
        const src = [(img.naturalWidth - w) / 2, (img.naturalHeight - h) / 2, w, h];
        const x = p.id % cols * cw, y = Math.floor(p.id / cols) * (ch + 14);
        p.crop = [x, y + 14, cw, ch];
        p.sheet = sheet;
        tones.drawImage(img, ...src, ...p.crop);
        tones.drawImage(img, ...src, x, y, 21, 12);
      }
    }
    lead = prints[5]; // Presidential Traverse, sunset above the dark ridges.
    // The nearest print on that row changes between landscape and portrait.
    neighbor = prints.filter(p => p.x > lead?.x && Math.abs(p.y - lead.y) < lead.height * .6)
      .sort((a, b) => a.x - b.x)[0];
  }

  function resize(w, h) {
    const dpr = min(devicePixelRatio || 1, max(1, 1560 / w), 2);
    const cw = Math.round(dpr * w), ch = Math.round(dpr * h);
    if (!cw || !ch || (ink && canvas.width === cw && canvas.height === ch)) return;
    gloss.width = plate.width = canvas.width = cw;
    gloss.height = plate.height = canvas.height = ch;
    back.imageSmoothingQuality = 'medium';
    ink = raster.createImageData(cw, ch);
  }

  function draw(t, w, h, night) {
    if (t < 0 || t >= CROSSING || !lead?.width) {
      c.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    resize(w, h);
    const probe = probes[+night];
    const { width: cw, height: ch } = canvas;
    for (const ctx of [c, back]) {
      ctx.setTransform(cw / w, 0, 0, ch / h, 0, 0);
      ctx.clearRect(0, 0, w, h);
    }
    const line = waterline(t) * h, size = min(w, h);
    const scale = 1 + .18 * t + .218 * t ** 2 + .086 * t ** 3;
    const [impactX, contact] = leads[0];
    const anchor = mix(lead.x, impactX * w, smooth(0, contact, t));
    const base = lead.y - (lead.y - .403 * h) * (.19 * t / contact + .81 * (t / contact) ** 1.89);
    const hits = [], falls = [];
    back.save();
    back.beginPath();
    back.rect(0, 0, w, line);
    back.clip();
    for (const p of prints) {
      const main = p === lead, ivory = p === neighbor;
      const pale = ivory || (!main && [1, 4, 6, 10].includes(p.id));
      const angle = p.tilt;
      const x = anchor + (p.x - lead.x - sin(angle) * p.height * .5) * scale;
      const y = base + (p.y - lead.y + (cos(angle) - 1) * p.height * .5) * scale;
      const u = p.width * scale;
      if (!ivory && (x < -.64 * u || x > w + .64 * u)) continue;
      const [impact, impactTime] = leads[main ? 0 : 1];
      const aim = mix(x, w * impact, smooth(0, impactTime, t));
      const feed = .5 + (main || ivory ? max(-.3, min(.3, (aim - x) / u)) : .065 * sin(19 * p.id));
      if (y > -u * .15) print(back, p, x, y, scale, t, pale, feed, night);
      const lower = Math.abs(p.y - lead.y) < .62 * p.height;
      for (let j = main || ivory ? 3 : 2 + p.id % 4; j >= 0; j--) {
        const primary = (main || ivory) && j === 0;
        const seed = 19 * p.id + 7.2 * j;
        const snow = p.id === MOUNTAIN && j === 0;
        const release = primary ? .08 : snow ? .16 : .095 + .29 * (1 + sin(seed));
        if (t < release) continue;
        const f = j ? (main ? [-.4, -.285, .346] : ivory ? [.287, .152, .41] :
          [-.39, -.17, .27, .4, -.31])[j - 1] + .038 * sin(seed) : .065 * sin(seed);
        const target = primary ? aim : x + f * u;
        // Keep the feed on the correct print as perspective carries it past
        // the camera. The lower lip stays attached to the submerged column.
        const sx = primary ? x + (feed - .5) * u : target;
        const sy = y + (sx - x) * angle + p.border * scale * (primary ? .47 : 1.12);
        const r = primary ? size * dropSize(main, t - impactTime)
          : min(u, .31 * h) * (snow ? .029 : .017 + .022 * sin(seed) ** 2);
        const k = smooth(release, release + .51, t);
        const reach = (t - release) / (impactTime - release);
        const pinch = primary ? 0 : (t - release) * (lower ? .91 + .48 * sin(seed * 2.5) ** 4 : .64);
        // After pinch-off the small pearls have their own downward
        // momentum, independent of the retreating upper lip.
        const free = lower ? max(0, pinch - 1.14) : 0;
        const flight = free * free / (free + .053);
        const length = primary
          ? max(0, line - sy) * min(1, reach) ** 2.48 + r * front(main, t - impactTime)
          : r * k * (2.9 + min(1.11, t - release) ** 2 * (1.8 + 15 * sin(seed * 2.5) ** 6)) + flight * h * .94;
        if (length > .1 && sy + length > 0 && sy < line) {
          falls.push({ x: sx, y: sy, shear: (target - sx) / max(1, line - sy),
            r: r * k, length, pale, phase: seed, pinch, primary, age: t - impactTime, height: h });
        }
        if (primary) hits.push([target, line, size, t - impactTime, pale]);
      }
    }
    if (falls.length) {
      // Upload the active rows in one pass. The reflection reads this
      // same plate, so the two sides meet exactly at the moving waterline.
      const d = ch / h;
      const top = max(0, Math.floor((min(...falls.map(b => b.y)) - 1) * d));
      const bottom = Math.ceil(min(line, max(...falls.map(b => b.y + b.length))) * d);
      ink.data.fill(0, 0, (bottom - top) * cw * 4);
      for (const drop of falls) fall(ink, probe, d, top, line, drop);
      raster.putImageData(ink, 0, 0, 0, 0, cw, bottom - top);
      back.drawImage(gloss, 0, 0, cw, bottom - top, 0, top / d, cw / d, (bottom - top) / d);
    }
    back.restore();
    c.drawImage(plate, 0, 0, w, h);
    reflection(c, plate, w, h, t, line, night);
    for (const args of hits) impact(c, ...args);
  }
  function dispose() {
    prints = [];
    lead = neighbor = null;
    ink = null;
    sheet.width = sheet.height = gloss.width = gloss.height = plate.width = plate.height = canvas.width = canvas.height = 0;
  }
  return { measure, draw, dispose };
}
