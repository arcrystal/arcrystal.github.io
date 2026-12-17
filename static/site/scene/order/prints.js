// The tray is the horizon. Both sides of the surface use the same crossing in seconds.
import { CROSSING, leads } from './passage.js';

export const waterline = t => Math.max(0, .92 * (1 - (Math.max(0, t) / CROSSING) ** 2.6358381667684117));

const mix = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, x) => {
  const k = Math.max(0, Math.min((x - a) / (b - a), 1));
  return k * k * (3 - 2 * k);
};
const { sin, cos, min, max, PI } = Math;
const black = '#090b10', white = '#f6efdc';
const dark = ['#b36b52', '#391c19', '#0c0a0d', '#060810', '#20222c', '#0a0b0f', '#977460'];
const light = ['#997869', '#dcb688', '#fff9ec', '#fff8e2', '#d5c4a9', '#c3a78f', '#fff9e9'];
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

// In the falling part the underside stays round as the stem thins. After contact we
// advect that same bulge through the horizon. The reflected edge draws the other half.
function fall(c, r, length, pale, phase, pinch) {
  const neck = .45 * r;
  const bend = .51 * neck * sin(phase), root = min(2.4 * r, .73 * length);
  const bulb = min(r, .5 * length);
  const foot = length - bulb, gap = min(foot * .66, bulb * 2.5);
  const base = foot - gap, stem = min(base * .76, root * 1.72);
  const tether = neck * (1 - smooth(.5, 1, pinch));
  const split = smooth(1, 1.42, pinch);
  const end = mix(base, stem * .36, split);
  const tip = mix(stem, end * .6, split);
  const turn = bend * (1 - split);
  c.fillStyle = ramp(c.createLinearGradient(-r, 0, r, 0), pale ? light : dark);
  c.beginPath();
  c.moveTo(-root, -1);
  c.bezierCurveTo(-neck, 0, -neck + turn, tip * .61, -neck + turn, tip);
  c.bezierCurveTo(-neck + turn, mix(tip, end, .58), -tether, mix(tip, end, .76), -tether, end);
  if (pinch > 1) c.lineTo(0, base + split * (gap - bulb));
  c.bezierCurveTo(-tether, base + gap * (.32 + .3 * split), -bulb, foot - .95 * bulb, -bulb, foot);
  c.arc(0, foot, bulb, PI, 0, true);
  c.bezierCurveTo(bulb, foot - .95 * bulb, tether, base + gap * (.32 + .3 * split), tether, base + split * (gap - bulb));
  if (pinch > 1) c.lineTo(0, end);
  c.bezierCurveTo(tether, mix(tip, end, .76), neck + turn, mix(tip, end, .58), neck + turn, tip);
  c.bezierCurveTo(neck + turn, tip * .61, neck, 0, root, -1);
  c.fill();
  c.clip();
  const shade = c.createLinearGradient(0, foot - 1.5 * bulb, 0, length);
  c.fillStyle = ramp(shade, ['#100d1000', '#150c0700', pale ? '#ad664180' : '#0303048a', '#ffeaccbd']);
  c.fillRect(-r, foot - 1.5 * bulb, 2 * r, 2.5 * bulb);
  const ink = pale ? white : black;
  c.fillStyle = ramp(c.createLinearGradient(0, 0, 0, root * .64), [ink, ink + '00']);
  c.fillRect(-root, -1, root * 2, root * .64 + 1);
  c.lineCap = 'round';
  c.strokeStyle = pale ? '#ffffffcc' : '#ebbd9890';
  c.lineWidth = r * .052;
  c.beginPath();
  c.moveTo(-.92 * root, 0);
  c.bezierCurveTo(-.67 * neck, r * .2, -.68 * neck + turn, tip * .71, -.68 * neck + turn, tip);
  c.bezierCurveTo(-.72 * neck + turn, mix(tip, end, .58), -.66 * tether, mix(tip, end, .76), -.66 * tether, end);
  c.stroke();
  if (pinch === 0) {
    // A moving catchlight along the stretched neck picks up the warm safelight.
    const shine = c.createLinearGradient(0, 0, 0, length);
    const high = pale ? '#ffffff' : '#ebb18d';
    c.globalAlpha = .72;
    for (let i = 0; i <= 20; i++) {
      const amount = (.5 + .5 * sin(phase * 4 - i * .74)) ** 2;
      shine.addColorStop(i / 20, high + Math.round(amount * 192).toString(16).padStart(2, '0'));
    }
    c.strokeStyle = shine;
    c.lineWidth = r * .08;
    c.beginPath();
    c.moveTo(.94 * root, 0);
    c.bezierCurveTo(.8 * neck, r * .3, .74 * neck + turn, tip * .69, .74 * neck + turn, tip);
    c.bezierCurveTo(.74 * neck + turn, mix(tip, end, .58), .66 * tether, mix(tip, end, .76), .66 * tether, end);
    c.stroke();
    c.globalAlpha = 1;
  }
  ellipse(c, -.55 * bulb, foot - .3 * bulb, .105 * bulb, .23 * bulb, '#fff4dfe8');
  ellipse(c, .62 * bulb, foot + .45 * bulb, .08 * bulb, .1 * bulb, '#fff4dfb8');
}

// An emulsion collecting unevenly along the lower paper edge. The image remains
// registered to the paper while the edge grows into a pool feeding the falls.
function print(c, p, x, y, zoom, age, pale) {
  const { img, width, height, tilt, border } = p;
  const wash = smooth(.19, 1.67, age), pool = smooth(0, .8, age);
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  c.scale(zoom, zoom);
  c.translate(-width / 2, -height);
  c.fillStyle = '#f2eee6';
  c.fillRect(-border, -border, width + 2 * border, height + 2 * border);
  if (img.naturalWidth) {
    const crop = min(img.naturalWidth / width, img.naturalHeight / height);
    const w = crop * width, h = crop * height;
    const u = (img.naturalWidth - w) / 2, v = (img.naturalHeight - h) / 2;
    c.drawImage(img, u, v, w, h, 0, 0, width, height);
    if (wash > 0) {
      // Rows of colour stretch along the grain, with long rivulets under the ridge.
      const count = Math.min(148, Math.ceil(width * (p.id === 5 ? .88 : .43)));
      const dx = width / count;
      const a = height * .235;
      const b = height - a;
      for (let i = 0; i < count; i++) {
        const f = i / count;
        const noise = .55 * sin(f * 23 + p.id) + .28 * cos(53 * f) + .17 * sin(78 * f);
        const speed = .55 + .29 * cos(6.28 * f + p.id) + .15 * noise;
        c.drawImage(img, u + w * f, v + h * a / height, w / count, h * b / height * (1 - speed * wash),
          dx * i, a, dx + .42, b);
      }
      c.fillStyle = ramp(c.createLinearGradient(0, 0, 0, height),
        ['#f2eee6', '#f2eee6bd', '#f2eee68f', '#f2eee600']);
      c.globalAlpha = wash;
      c.fillRect(0, 0, width, height);
      c.globalAlpha = 1;
    }
  }
  if (pool > 0) {
    const ink = pale ? white : black;
    const start = height - height * (.28 + pool * .21);
    c.fillStyle = ramp(c.createLinearGradient(0, start, 0, height), [ink + '00', ink + '29', ink]);
    c.globalAlpha = pool;
    c.fillRect(0, start, width, height - start);
    c.translate(0, height);
    c.beginPath();
    c.moveTo(0, -border * .25);
    for (let i = 0; i <= 40; i++) {
      const a = i / 40;
      c.lineTo(width * a, -border * pool * (2.6 + 1.1 * sin(18 * a + p.id) + .65 * sin(38 * a + age)));
    }
    for (let i = 40; i >= 0; i--) {
      const a = i / 40;
      const depth = .36 + .5 * sin(12 * a + p.id + age) ** 4 + .24 * sin(39 * a + p.id) ** 2;
      c.lineTo(width * a, border * pool * min(1, 14 * a, 14 - 14 * a) * (1.2 + depth));
    }
    c.closePath();
    c.fillStyle = ramp(c.createLinearGradient(0, -4 * border, 0, 2.4 * border), [ink + '00', ink + '62', ink, ink, ink, pale ? '#dfc696' : '#6a3626']);
    c.fill();
  }
  c.restore();
}

function impact(c, x, y, r, age, pale) {
  if (age < 0) return;
  c.save();
  c.translate(x, y);
  const size = r * (1 + age * 1.3);
  for (let i = 0; i < 4; i++) {
    const u = age - .083 * i;
    if (u < 0) break;
    c.globalAlpha = smooth(0, .04, u) * (1 - smooth(.02, .62, u));
    const a = size * (.72 + 8 * u), b = .095 * a;
    c.beginPath();
    c.ellipse(0, 0, a, b, 0, 0, PI * 2);
    c.lineWidth = max(.8, .04 * size);
    c.strokeStyle = '#ffefd9';
    c.stroke();
    c.strokeStyle = '#1a1619';
    c.translate(0, 1);
    c.stroke();
    c.translate(0, -1);
  }
  c.globalAlpha = smooth(0, .08, age);
  ellipse(c, 0, 0, size * .86, size * .14, pale ? white : black);
  for (let i = 0; i < 8; i++) {
    const u = age / (.26 + .09 * sin(i * 1.7));
    if (u > 1) continue;
    const x = (i % 2 ? 1 : -1) * size * (.56 + u * (.9 + .4 * i));
    const y = -size * u * (1 - u) * (3.5 + 2 * cos(i * 1.1));
    ellipse(c, x, y, size * .05, size * .085, pale ? white : '#e8ccb6');
  }
  c.restore();
}

function reflection(c, plate, w, h, t, line) {
  const d = plate.height / h;
  const strength = smooth(.02, .5, t);
  c.save();
  c.globalAlpha = strength * (1 - smooth(1.35, CROSSING, t));
  const depth = min(line, h * .3);
  c.fillStyle = ramp(c.createLinearGradient(0, line - 2, 0, line + h * .41), ['#46272999', '#c68b6988', '#93646600']);
  c.fillRect(0, line - 2, w, h - line + 2);
  // Read the painted side in oscillating horizontal bands. Near the meniscus the
  // bands become almost still, joining the falling drop exactly to its reflection.
  c.translate(0, line);
  c.scale(1, -1);
  for (let y = 0; y < min(depth, h - line);) {
    const f = y / depth, height = 1.2 + y * .017;
    const dx = (9 * sin(.29 * y - 13 * t) + 13 * cos(.13 * y + 8 * t)) * f;
    const dy = (.082 * y) * sin(.21 * y + 10 * t);
    const compression = (1 - smooth(.93, 1.5, t)) * 8 / h;
    const src = y * (1 + y * compression);
    const row = height * (1 + 2 * y * compression);
    c.globalAlpha = strength * (.78 - .73 * smooth(1.28, 1.83, t)) * (1 - smooth(.08, 1, f));
    c.drawImage(plate, 0, d * (line - src + dy - row), plate.width, row * d, dx, -y - height, w, height + .4);
    y += height;
  }
  for (let i = 0; i < 52; i++) {
    const x = (sin(i * 129.123) * .48 + .5) * w;
    const y = (sin(i * 31.654 + t * 1.2) - 1) * (i % 6) * depth * .048;
    c.globalAlpha = strength * .16 * (.5 + .5 * sin(t * 4 + i)) * (1 - smooth(1.4, CROSSING, t));
    ellipse(c, x, y, min(w, h) * (.004 + .05 * sin(5 * i) ** 4), .3 + .5 * cos(i + t) ** 2, i % 3 ? '#fff0cd' : '#180b0b');
  }
  c.globalAlpha = strength;
  c.fillStyle = ramp(c.createLinearGradient(0, -4, 0, 4), ['#4d3d3800', '#543a3f', '#f9e8cc', '#efd6bd22', '#d0825700']);
  c.fillRect(0, -4, w, 8);
  c.restore();
}

export function createPrints(canvas) {
  const c = canvas.getContext('2d');
  const plate = document.createElement('canvas');
  const back = plate.getContext('2d');
  let prints = [], lead, neighbor;

  function measure(layout) {
    prints = Array.from(document.querySelectorAll('.dr-print img'), (img, id) => {
      const el = img.closest('.dr-print');
      const { rect, tilt } = layout?.[id] ?? {
        rect: ['left', 'top', 'width', 'height'].map(key => parseFloat(el.style[key])),
        tilt: parseFloat(el.style.rotate) || 0,
      };
      const [left, top, width, height] = rect;
      return { id, img, tilt, width, height, x: left + width / 2, y: top + height,
        border: max(2, min(5, min(width, height) * .034)) };
    });
    lead = prints[5]; // Presidential Traverse, sunset above the dark ridges.
    // The nearest print on that row changes between landscape and portrait.
    neighbor = prints.filter(p => p.x > lead?.x && Math.abs(p.y - lead.y) < lead.height * .6)
      .sort((a, b) => a.x - b.x)[0];
  }

  function draw(t, w, h) {
    if (t < 0 || t >= CROSSING || !lead?.width) {
      c.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    const dpr = min(devicePixelRatio || 1, max(1, 1560 / w), 2);
    const cw = Math.round(dpr * w), ch = Math.round(dpr * h);
    if (canvas.width !== cw || plate.width !== cw) canvas.width = plate.width = cw;
    if (canvas.height !== ch || plate.height !== ch) canvas.height = plate.height = ch;
    for (const ctx of [c, back]) {
      ctx.setTransform(cw / w, 0, 0, ch / h, 0, 0);
      ctx.clearRect(0, 0, w, h);
    }
    const line = waterline(t) * h, size = min(w, h);
    const scale = 1 + .18 * t + .218 * t ** 2 + .086 * t ** 3;
    const [impactX, contact] = leads[0];
    const anchor = mix(lead.x, impactX * w, smooth(0, contact, t));
    const base = lead.y - (lead.y - .403 * h) * (.19 * t / contact + .81 * (t / contact) ** 1.89);
    const hits = [];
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
      const age = t - .1 * (1 + sin(1.7 * p.id));
      if (!ivory && (x < -.64 * u || x > w + .64 * u)) continue;
      if (y > -u * .15) print(back, p, x, y, scale, age, pale);
      for (let j = main || ivory ? 3 : 2 + p.id % 4; j >= 0; j--) {
        const primary = (main || ivory) && j === 0;
        const seed = 19 * p.id + 7.2 * j;
        const release = primary ? .08 : .095 + .29 * (1 + sin(seed));
        if (t < release) continue;
        const [impact, impactTime] = leads[main ? 0 : 1];
        const f = j ? (main ? [-.4, -.285, .346] : ivory ? [.287, .152, .41] :
          [-.39, -.17, .27, .4, -.31])[j - 1] + .038 * sin(seed) : .065 * sin(seed);
        const target = primary ? mix(x, w * impact, smooth(0, impactTime, t)) : x + f * u;
        // Keep the feed on the correct print as perspective carries it past
        // the camera. The lower lip stays attached to the submerged column.
        const sx = primary ? max(x - u * .3, min(x + u * .3, target)) : target;
        const sy = y + (sx - x) * angle + p.border * scale * (primary ? .47 : 1.12);
        const radius = size * (main ? .031 : .024);
        const r = primary ? radius * (1 + 1.3 * max(0, t - impactTime))
          : min(u, .31 * h) * (.011 + .018 * sin(seed) ** 2);
        const k = smooth(release, release + .51, t);
        const reach = (t - release) / (impactTime - release);
        const length = primary ? max(0, line - sy) * reach ** 2.48 + max(0, t - impactTime) * size * .72
          : r * k * (2.9 + (t - release) ** 2 * (1.8 + 17 * sin(seed * 2.5) ** 6));
        const pinch = primary ? 0 : (t - release) * (.78 + .4 * sin(seed * 2.5) ** 4);
        if (length > 0 && sy + length > 0) {
          back.save();
          back.transform(1, 0, (target - sx) / max(1, line - sy), 1, sx, sy);
          fall(back, r * k, length, pale, 3 * t + seed, pinch);
          back.restore();
        }
        if (primary) hits.push([target, line, radius, t - impactTime, pale]);
      }
    }
    back.restore();
    c.drawImage(plate, 0, 0, w, h);
    reflection(c, plate, w, h, t, line);
    for (const args of hits) impact(c, ...args);
  }
  function dispose() {
    prints = [];
    lead = neighbor = null;
    plate.width = plate.height = canvas.width = canvas.height = 0;
  }
  return { measure, draw, dispose };
}
