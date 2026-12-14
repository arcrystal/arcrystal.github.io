#!/usr/bin/env node
// A real-time film of a held seam (default Outdoors → Photography): scrolled at an even pace between
// moments of its clock P and held at rest, recorded by CDP screencast with the compositor's timestamps
// kept (as ink_film.mjs), so stalls a visitor would see stay in the film. Needs the site served.
//   node tools/site/lens_film.mjs [--seam darkroom] [--size 1440x900@2] [--name NAME] [--out scene-shots/lens]
//     [--script "rest -0.2 2; scroll -0.2 1.22 30; rest 1.22 10"] [--pointer 0.62,0.4] [--hide-text]
//     [--step [--fps 30]]
// --step samples one screenshot per output frame at a fixed scroll and scene time, independent of
// Chrome's capture speed. Use this for reviewing motion. Omit it to measure real-time frame gaps.
// "scroll a z secs" moves the page evenly in scroll position from P a to P z; "rest P secs" seeks and holds.
// P > 1.2 means that many screens past the band's release. --pointer puts a mouse at that fraction of the
// viewport before recording (desktop only; touch sizes have none).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { launch, parseSize } from './cdp.mjs';
import { CLOCK, HIDE_TEXT, openHome, sleep } from './lens-common.mjs';

const { values: o } = parseArgs({ options: {
  seam: { type: 'string', default: 'darkroom' },
  size: { type: 'string', default: '1440x900@2' },
  out: { type: 'string', default: 'scene-shots/lens' },
  name: { type: 'string', default: 'seam' },
  script: { type: 'string', default: 'rest -0.2 2; scroll -0.2 1.22 30; rest 1.22 10' },
  pointer: { type: 'string' },
  step: { type: 'boolean', default: false },
  fps: { type: 'string' },
  'hide-text': { type: 'boolean', default: false },
  'reduced-motion': { type: 'boolean', default: false },
  base: { type: 'string', default: 'http://127.0.0.1:8101' },
} });
const fps = Number(o.fps ?? 30);
if (o.fps !== undefined && !o.step) throw Error('--fps requires --step');
if (!Number.isInteger(fps) || fps < 1 || fps > 120) throw Error('--fps must be an integer from 1 to 120');
const size = parseSize(o.size), { width, height } = size, style = o.seam;
const steps = o.script.split(';').map(s => s.trim()).filter(Boolean).map(s => { const [kind, ...v] = s.split(/\s+/); return { kind, v: v.map(Number) }; });

async function recordStepped(p, dir) {
  await p.eval(() => window.__clock.freeze());
  // Subdivide into at most 1/60 s ticks to keep the scene's adaptive resolution stable.
  // A final frozen draw lets the page respond to the exact target before Chrome takes the shot.
  const ticks = Math.ceil(60 / fps);
  let frame = 0, elapsed = 0;
  for (const { kind, v } of steps) {
    if (kind !== 'rest' && kind !== 'scroll') throw Error(`unknown step ${kind}`);
    const [a, z, seconds] = kind === 'rest' ? [v[0], v[0], v[1]] : v;
    if (![a, z, seconds].every(Number.isFinite) || seconds < 0) throw Error(`bad ${kind} arguments`);
    const [start, end] = await p.eval((a, z, st) => [window.__seekTop(a, st), window.__seekTop(z, st)], a, z, style);
    // Half-open intervals: the following shot owns the shared endpoint. Round cumulative times
    // so fractional-duration steps don't add up to a drift in the length of the film.
    elapsed += seconds;
    const count = Math.round(elapsed * fps) - frame;
    for (let i = 0; i < count; i++, frame++) {
      await p.eval(async (top, ticks, ms) => {
        scrollTo({ top, behavior: 'instant' });
        for (let k = 0; k < ticks; k++) {
          window.__clock.advance(ms / ticks);
          await new Promise(requestAnimationFrame);
        }
        await new Promise(requestAnimationFrame);
      }, start + (end - start) * (i / count), ticks, frame === 0 ? 0 : 1000 / fps);
      const file = path.join(dir, `${String(frame).padStart(5, '0')}.jpg`);
      await p.screenshot(file, { format: 'jpeg', quality: 96 });
    }
  }
  if (!frame) throw Error('The script is too short to capture a frame');
  return {
    input: ['-framerate', String(fps), '-i', path.join(dir, '%05d.jpg')],
    filter: `scale=${width}:${height}:flags=lanczos,pad=ceil(iw/2)*2:ceil(ih/2)*2`,
    summary: `${frame} stepped frames at ${fps} fps over ${(frame / fps).toFixed(2)} s`,
  };
}

async function recordLive(p, dir) {
  const frames = [];
  const off = p.on('Page.screencastFrame', e => {
    const file = `${String(frames.length).padStart(5, '0')}.jpg`;
    fs.writeFileSync(path.join(dir, file), Buffer.from(e.data, 'base64'));
    frames.push({ file, time: e.metadata.timestamp });
    p.send('Page.screencastFrameAck', { sessionId: e.sessionId }).catch(() => {});
  });
  await p.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: width, maxHeight: height, everyNthFrame: 1 });
  for (const s of steps) {
    if (s.kind === 'rest') { await p.eval((P, st) => window.__seek(P, st), s.v[0], style); await sleep(s.v[1] * 1000); }
    else if (s.kind === 'scroll') {
      await p.eval((a, z, secs, st) => new Promise(done => {
        const A = window.__seekTop(a, st), Z = window.__seekTop(z, st);
        let t0; const tick = t => { t0 ??= t; const k = Math.min(1, (t - t0) / (secs * 1000)); scrollTo({ top: A + (Z - A) * k, behavior: 'instant' }); if (k < 1) requestAnimationFrame(tick); else done(); };
        requestAnimationFrame(tick);
      }), s.v[0], s.v[1], s.v[2], style);
    } else throw Error(`unknown step ${s.kind}`);
  }
  await sleep(200);
  await p.send('Page.stopScreencast'); off();
  if (!frames.length) throw Error('The browser did not deliver any screencast frames');
  const entry = frame => `file '${frame.file}'\noption framerate 1000`;
  const manifest = frames.map((frame, i) => `${entry(frame)}\nduration ${Math.max(0, (frames[i + 1]?.time ?? frame.time + 1 / 30) - frame.time).toFixed(6)}`).join('\n') + `\n${entry(frames.at(-1))}\n`;
  fs.writeFileSync(path.join(dir, 'frames.txt'), manifest);
  // Gaps between delivered frames: the screencast drops frames the page did not draw in time.
  const gaps = frames.slice(1).map((f, i) => (f.time - frames[i].time) * 1000).sort((x, y) => x - y);
  const span = frames.length > 1 ? frames.at(-1).time - frames[0].time : 0;
  return {
    input: ['-f', 'concat', '-safe', '0', '-i', path.join(dir, 'frames.txt')],
    filter: 'pad=ceil(iw/2)*2:ceil(ih/2)*2,fps=30',
    summary: `${frames.length} frames over ${span.toFixed(1)} s; frame gap p90 ${gaps[Math.floor(gaps.length * 0.9)]?.toFixed(1)} ms, max ${gaps.at(-1)?.toFixed(1)} ms`,
  };
}

fs.mkdirSync(o.out, { recursive: true });
const b = await launch({ preset: 'gpu' });
let failed = false;
try {
  const p = await b.newPage({ ...size, timeout: 120000, reducedMotion: o['reduced-motion'], init: o.step ? [CLOCK] : [] });
  await openHome(p, o.base, { ink: style === 'ink' });
  if (o['hide-text']) await p.eval(css => { const s = document.createElement('style'); s.textContent = css; document.head.append(s); }, HIDE_TEXT);
  if (o.pointer && !size.mobile) { const [fx, fy] = o.pointer.split(',').map(Number); await p.mouse(fx * width, fy * height); }
  // Arrive a little before the first moment, so whatever the seam builds is already alive.
  const first = steps[0].v[0];
  await p.eval((P, s) => window.__seek(P, s), Math.max(-0.2, first - 0.02), style);
  await sleep(600);
  await p.eval((P, s) => window.__seek(P, s), first, style);
  await sleep(1200);
  const dir = path.join(o.out, `${o.name}-frames`);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const { input, filter, summary } = await (o.step ? recordStepped : recordLive)(p, dir);
  const target = path.join(o.out, `${o.name}.mp4`);
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...input, '-vf', filter, '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', target], { encoding: 'utf8' });
  if (r.error) throw r.error;
  if (r.status !== 0) throw Error(r.stderr || 'Video encoding failed');
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(target, summary);
  const problems = p.problems();
  if (problems.exceptions.length || problems.consoleErrors.length) { console.log('problems', JSON.stringify(problems).slice(0, 1500)); failed = true; }
} finally { await b.close(); }
process.exit(failed ? 1 : 0);
