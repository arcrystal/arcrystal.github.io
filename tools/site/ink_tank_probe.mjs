#!/usr/bin/env node
// The whole rain into an otherwise quiet tank, on the real compiled solver (no scene, no frame clock): every drop
// released by the real drive at its hit while the story advances at the Play-the-page pace on fixed 1/60 s steps of
// the water's own time. Deterministic, so variants can be compared exactly. Reports at each checkpoint the share of
// clear water (columns under .03, as ink-fluid.js measure(); and under .10, about where ink starts to show), the
// column percentiles of the inked remainder and the ink's mean concentration. Writes a side-view sheet per checkpoint.
// A variant may set plume (PLUME fields), frame (the drive's water constants), modes (a scale on the broad modes) and
// family (release only that family's drops: its footprint).
//   node tools/site/ink_tank_probe.mjs [--at .40,.62,.72] [--variants '[{"name":"base"},{"name":"p15","plume":{"peak":1.5}}]']
//                                      [--mobile] [--out DIR]
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { launch } from './cdp.mjs';

const { values: o } = parseArgs({ options: {
  base: { type: 'string', default: 'http://127.0.0.1:8100' },
  at: { type: 'string', default: '.40,.62,.72' },
  variants: { type: 'string', default: '[{"name":"base"}]' },
  mobile: { type: 'boolean', default: false },
  out: { type: 'string', default: 'scene-shots/ink-tank-probe' },
} });
const at = o.at.split(',').map(Number).sort((a, b) => a - b), variants = JSON.parse(o.variants);
fs.mkdirSync(o.out, { recursive: true });
const browser = await launch({ preset: 'gpu' });
const report = [];
try {
  for (const variant of variants) {
    // A fresh page per variant: nothing carries over between runs.
    const page = await browser.newPage({ width: 800, height: 800, timeout: 300000 });
    await page.goto(o.base + '/static/site/scene/ink-sim.js');
    const r = await page.eval(async (variant, at, mobile) => {
      const { createInkSim } = await import('/static/site/scene/ink-sim.js');
      const { INK_SIM_PROGRAMS } = await import('/static/site/scene/glsl/ink-sim.js');
      const { createInkDrive, INK_FLUID } = await import('/static/site/scene/ink-fluid.js');
      const { INK_CLOCK, playPace } = await import('/static/site/scene/ink-clock.js');
      const { HOLD } = await import('/static/site/lerp.js');
      const { birthSites } = await import('/static/site/scene/living-ink-plan.js');
      const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl2');
      const vertex = '#version 300 es\nvoid main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0,1);}';
      const compile = (name, fs) => {
        const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(name + ': ' + gl.getShaderInfoLog(s)); return s; };
        const p = gl.createProgram(); gl.attachShader(p, shader(gl.VERTEX_SHADER, vertex)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(name + ': ' + gl.getProgramInfoLog(p));
        const U = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name.replace(/\[0\]$/, ''); U[n] = gl.getUniformLocation(p, n); }
        return { p, U };
      };
      const programs = {}; for (const { name, fs } of INK_SIM_PROGRAMS) programs[name] = compile(name, fs);
      const W = mobile ? 390 : 1440, H = mobile ? 844 : 900, aspect = W / H, pin = mobile ? HOLD.pinTouch : HOLD.pin;
      const sim = createInkSim(gl, mobile, programs); sim.resize(W, H);
      if (!sim.usable || !sim.ready()) return { error: 'float targets unavailable' };
      const sites = birthSites(aspect), dt = INK_FLUID.step;
      let P = INK_FLUID.window[0];
      sim.seed({ progress: P });
      const only = variant.family !== undefined ? new Set((await import('/static/site/scene/ink-tank.js')).PRECIPITATION.filter(d => d.parent === variant.family).map(d => d.id)) : undefined;
      const drive = createInkDrive(19711, sim.layerCount, { plume: variant.plume, frame: variant.frame, modes: variant.modes, only });
      const checkpoints = [], sheets = [];
      const measure = () => {
        const { dye, dx, dy } = sim.inspect();
        const column = []; let mass = 0;
        for (let i = 0; i < dye.length; i += 4) { const c = dye[i] + dye[i + 1]; column.push(c); mass += c; }
        const inked = column.filter(x => x >= .03).sort((a, b) => a - b), q = p => inked.length ? +inked[Math.min(inked.length - 1, Math.floor(p * inked.length))].toFixed(3) : 0;
        const cv = document.createElement('canvas'); cv.width = dx; cv.height = dy; const x = cv.getContext('2d'), img = x.createImageData(dx, dy);
        for (let y = 0; y < dy; y++) for (let i = 0; i < dx; i++) {
          const k = 4 * (i + dx * y), b = dye[k], w = dye[k + 1], T = Math.exp(-.9 * b - .65 * w), white = w / Math.max(1e-6, b + w);
          const g = 205 * T + (1 - T) * (white * 235 + (1 - white) * 25), j = 4 * (i + dx * (dy - 1 - y));
          img.data[j] = img.data[j + 1] = img.data[j + 2] = Math.round(g); img.data[j + 3] = 255;
        }
        x.putImageData(img, 0, 0); sheets.push(cv.toDataURL('image/png'));
        // The inked share of each quarter of the carrier's height, top (the surface) first.
        const bands = [0, 0, 0, 0]; for (let i = 0; i < column.length; i++) if (column[i] >= .03) bands[3 - Math.min(3, Math.floor(4 * Math.floor(i / dx) / dy))]++;
        return { bands: bands.map(b => +(4 * b / column.length).toFixed(2)), clear03: +(1 - inked.length / column.length).toFixed(3), clear10: +(column.filter(x => x < .10).length / column.length).toFixed(3),
          p50: q(.5), p90: q(.9), p99: q(.99), mean: +(mass / column.length).toFixed(4) };
      };
      let steps = 0;
      for (const target of at) {
        while (P < target) {
          // The story at the Play-the-page pace; the water at 1x (INK_CLOCK.water seconds per visible second).
          P = Math.min(target, P + playPace(P, pin) * dt / INK_CLOCK.water);
          const state = drive.step(P, dt, W, H, sites, []);
          if (state.packets.length) sim.splat(state.packets, { aspect });
          sim.step(dt, state); steps++;
        }
        checkpoints.push({ P: target, steps, ...measure() });
      }
      return { name: variant.name, plume: variant.plume ?? null, frame: variant.frame ?? null, modes: variant.modes ?? 1, size: sim.size, checkpoints, sheets };
    }, variant, at, o.mobile);
    await page.close?.();
    if (r.error) throw Error(r.error);
    const dir = path.join(o.out, `${o.mobile ? 'phone' : 'desktop'}-${r.name}`); fs.mkdirSync(dir, { recursive: true });
    r.sheets.forEach((u, i) => fs.writeFileSync(path.join(dir, `P${at[i].toFixed(2)}.png`), Buffer.from(u.split(',')[1], 'base64')));
    delete r.sheets; report.push(r);
    console.log(`${r.name} ${JSON.stringify({ plume: r.plume ?? undefined, frame: r.frame ?? undefined, modes: r.modes })}`);
    for (const c of r.checkpoints) console.log(`  P ${c.P.toFixed(2)}  clear(.03) ${(100 * c.clear03).toFixed(1)}%  clear(.10) ${(100 * c.clear10).toFixed(1)}%  inked by depth ${c.bands.join(' ')}  p50 ${c.p50} p90 ${c.p90}  mean ${c.mean}`);
  }
  fs.writeFileSync(path.join(o.out, `${o.mobile ? 'phone' : 'desktop'}.json`), JSON.stringify(report, null, 1));
} finally { await browser.close(); }
