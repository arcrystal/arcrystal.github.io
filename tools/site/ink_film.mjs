#!/usr/bin/env node
// A film of Chess's live ink (scene/living-ink.js) in real time: held still, scrolled at an even pace, scrolled
// back, and stirred by a quick scroll, so its motion at rest and under the scroll can both be judged.
// CDP screencast, timestamps kept (as accretion_movie.mjs). Needs the site served (tools/site/serve.mjs).
//   node tools/site/ink_film.mjs [--size 1440x900@2] [--out DIR] [--name NAME] [--script "rest .62 4; scroll .62 .70 5; ..."]
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { launch } from './cdp.mjs';

const { values: o } = parseArgs({ options: {
  size: { type: 'string', default: '1440x900@2' },
  out: { type: 'string', default: 'scene-shots/live-ink' },
  name: { type: 'string', default: 'event' },
  script: { type: 'string', default: [
    'scroll 0 .565 5', 'rest .565 15', 'scroll .565 .70 3', 'rest .70 1.8',
    'scroll .70 .81 4', 'rest .81 1', 'scroll .81 .89 4', 'rest .89 1',
    'scroll .89 .96 3', 'rest .96 2', 'scroll .96 1.2 4', 'rest 1.2 .6',
    'scroll 1.2 .75 4', 'scroll .75 1.2 4', 'rest 1.2 .6',
  ].join('; ') },
  init: { type: 'string', multiple: true, default: [] },
  // Optional piece and tile squares, e.g. b8,b8. Records the locations of
  // both subjects for tracking crops of the actual compositor recording.
  follow: { type: 'string' },
  'stage-stills': { type: 'boolean', default: false },
  base: { type: 'string', default: 'http://127.0.0.1:8100' },
} });
const [wh, dpr = '1'] = o.size.split('@'), [width, height] = wh.split('x').map(Number);
const steps = o.script.split(';').map(s => s.trim()).filter(Boolean).map(s => { const [kind, ...v] = s.split(/\s+/); return { kind, v: v.map(Number) }; });
fs.mkdirSync(o.out, { recursive: true });
const b = await launch({ preset: 'gpu' });
try {
  const p = await b.newPage({ width, height, deviceScaleFactor: Number(dpr), mobile: Math.min(width, height) <= 500, timeout: 120000, init: o.init });
  await p.goto(`${o.base}/`, { waitUntil: 'load', timeout: 30000 });
  await p.waitFor(() => !document.documentElement.classList.contains('site-loading'), { timeout: 125000 });
  await p.waitFor(async () => (await import('/static/site/scene/scene.js')).getScene()?.inkReady?.(), { timeout: 60000 });
  await p.eval(async () => {
    const { holdFor, HOLD, inkRaw } = await import('/static/site/lerp.js');
    const el = document.querySelector('.seam-hold[data-to="ink"]');
    const pin = matchMedia('(pointer: coarse)').matches || innerWidth < 700 ? HOLD.pinTouch : HOLD.pin;
    const L = holdFor('ink', pin), wrap = el.closest('.seam-wrap') || el;
    const shift = Number.parseFloat(getComputedStyle(wrap.querySelector('.band')).getPropertyValue('--held-shift')) || 0;
    const start = wrap.getBoundingClientRect().top + scrollY - L.leadIn * innerHeight;
    const travel = el.offsetHeight + shift + (L.leadIn + L.leadOut) * innerHeight;
    window.__seek = P => scrollTo({ top: start + inkRaw(P, pin) * travel, behavior: 'instant' });
    window.__scrollInk = (a, z, t) => scrollTo({ top: start + (inkRaw(a, pin) + (inkRaw(z, pin) - inkRaw(a, pin)) * t) * travel, behavior: 'instant' });
  });
  // Arrive a little before the first beat, so the ink is already alive.
  const first = steps[0].v[0];
  await p.eval(P => window.__seek(P), Math.max(-.19, first - .02));
  await new Promise(r => setTimeout(r, 600));
  await p.eval(P => window.__scrollInk(P - .02, P, 1), first);
  await new Promise(r => setTimeout(r, 1500));
  const dir = path.join(o.out, `${o.name}-frames`);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const frames = [];
  if(o.follow){
    if(!/^[a-h][1-8],[a-h][1-8]$/.test(o.follow))throw Error('--follow expects two squares, e.g. b8,b8');
    await p.eval(async(selection)=>{
      const [piece,tile]=selection.split(',');
      const {getScene}=await import('/static/site/scene/scene.js');
      const {inkScreenPoint,inkAssemblyBox}=await import('/static/site/scene/ink-assembly.js');
      const {materialPoses}=await import('/static/site/scene/ink-material-sampling.js');
      const scene=getScene(),sites=scene.inkState().sites;
      const index=sites.findIndex(s=>'abcdefgh'[s.piece.file]+s.piece.rank===piece);
      if(index<0)throw Error('No forming piece on '+piece);
      const square=(8-Number(tile[1]))*8+'abcdefgh'.indexOf(tile[0]);
      const canvas=document.querySelector('canvas.scene'),board=document.querySelector('.band[data-style="ink"] .pv-board-wrap');
      const samples=[];let last=-Infinity;
      function trace(t){
        if(t-last>=48){
          last=t;
          const state=scene.inkState('tiles'),P=state.clock?.anchor;
          const center=state.tiles?.centers?.[square];
          if(Number.isFinite(P)){
            const v=canvas.getBoundingClientRect(),b=board.getBoundingClientRect();
            const [pose]=materialPoses({sites:[sites[index]]},P,v.width,v.height,inkAssemblyBox(P,v.width,v.height,[b.x,b.y,b.width,b.height]));
            const [x,y]=inkScreenPoint(P,v.width,v.height,pose.x,pose.y);
            const tile=center?{...center}:null;
            if(tile){
              const [tx,ty]=inkScreenPoint(P,v.width,v.height,tile.x,v.height-tile.y);
              tile.x=v.x+tx;tile.y=v.y+v.height-ty;
            }
            samples.push({time:(performance.timeOrigin+t)/1000,P,piece:[v.x+x,v.y+v.height-y],tile,
              fraction:state.collectedFractions[index],sculpture:state.clock.sculptureSeconds});
          }
        }
        window.__inkTraceFrame=requestAnimationFrame(trace);
      }
      window.__inkTrace=samples;window.__inkTraceFrame=requestAnimationFrame(trace);
    },o.follow);
  }
  const off = p.on('Page.screencastFrame', e => { const file = `${String(frames.length).padStart(5, '0')}.jpg`; fs.writeFileSync(path.join(dir, file), Buffer.from(e.data, 'base64')); frames.push({ file, time: e.metadata.timestamp }); p.send('Page.screencastFrameAck', { sessionId: e.sessionId }).catch(() => {}); });
  await p.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: width, maxHeight: height, everyNthFrame: 1 });
  const stages=[];
  const stillsDir=path.join(o.out,o.name+'-stills');
  if(o['stage-stills'])fs.mkdirSync(stillsDir,{recursive:true});
  for (const s of steps) {
    if (s.kind === 'rest') { await p.eval(P => window.__seek(P), s.v[0]); await new Promise(r => setTimeout(r, s.v[1] * 1000)); }
    else await p.eval((a, z, secs) => new Promise(done => { let t0; const tick = t => { t0 ??= t; const k = Math.min(1, (t - t0) / (secs * 1000)); window.__scrollInk(a, z, k); if (k < 1) requestAnimationFrame(tick); else done(); }; requestAnimationFrame(tick); }), s.v[0], s.v[1], s.v[2]);
    // Retain the original screencast image for this endpoint. Capturing a
    // second screenshot would stall the recording and change its timing.
    if(o['stage-stills'] && frames.length){
      await p.eval(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
      const index=String(stages.length).padStart(2,'0'),P=s.kind==='rest'?s.v[0]:s.v[1];
      fs.copyFileSync(path.join(dir,frames.at(-1).file),path.join(stillsDir,index+'-'+s.kind+'-'+P+'.jpg'));
    }
    stages.push({...s,frame:frames.length-1,state:await p.eval(async()=>(await import('/static/site/scene/scene.js')).getScene()?.inkState?.()),glError:await p.eval(()=>document.querySelector('canvas.scene')?.getContext('webgl2')?.getError())});
  }
  await new Promise(r => setTimeout(r, 200));
  await p.send('Page.stopScreencast'); off();
  if (!frames.length) throw Error('The browser did not deliver any screencast frames');
  if(o.follow){
    const samples=await p.eval(()=>{cancelAnimationFrame(window.__inkTraceFrame);return window.__inkTrace;});
    samples.forEach(s=>{s.time-=frames[0].time;});
    if(!samples.some(s=>s.tile))throw Error('Tile tracking returned no projected positions');
    fs.writeFileSync(path.join(o.out,o.name+'-track.json'),JSON.stringify({follow:o.follow,width,height,samples}));
  }
  // The JPEG demuxer defaults to a 1/25 s time base. Preserve compositor
  // timestamps to the millisecond, including any stalls visible to a visitor.
  const entry = frame => `file '${frame.file}'\noption framerate 1000`;
  const manifest = frames.map((frame, i) => {
    const nextTime = frames[i + 1]?.time ?? frame.time + 1 / 30;
    return `${entry(frame)}\nduration ${Math.max(0, nextTime - frame.time).toFixed(6)}`;
  }).join('\n') + `\n${entry(frames.at(-1))}\n`;
  fs.writeFileSync(path.join(dir, 'frames.txt'), manifest);
  const target = path.join(o.out, `${o.name}.mp4`);
  fs.writeFileSync(path.join(o.out,`${o.name}-states.json`),JSON.stringify(stages,null,2));
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', path.join(dir, 'frames.txt'), '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2,fps=30', '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', target], { encoding: 'utf8' });
  if (r.error) throw r.error;
  if (r.status !== 0) throw Error(r.stderr || 'Video encoding failed');
  fs.rmSync(dir, { recursive: true, force: true });
  const span = frames.length > 1 ? frames.at(-1).time - frames[0].time : 0;
  const arrived = stages.find(stage => stage.kind === 'rest' && stage.v[0] >= 1.196);
  console.log(target, frames.length, 'frames over', span.toFixed(1), 's');
  if (arrived) {
    console.log('Pieces present at arrival', arrived.state?.completed);
    if (arrived.state?.completed !== 32) process.exitCode = 1;
  }
  if (stages.some(stage => stage.glError)) process.exitCode = 1;
  const problems = p.problems();
  if (problems.exceptions.length || problems.consoleErrors.length) { console.log('problems', JSON.stringify(problems).slice(0, 1500)); process.exitCode = 1; }
} finally { await b.close(); }
process.exit(process.exitCode??0);
