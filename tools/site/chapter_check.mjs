#!/usr/bin/env node
// node tools/site/chapter_check.mjs [--base http://127.0.0.1:8100/] [--keyboard]
// Exercise the examples on both sides of a page turn and on Back. These
// checks use the real router and 2D canvases with WebGL explicitly off.
// --keyboard instead tests native Tab order through the live WebGL holds.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { launch } from './cdp.mjs';
import { createServer } from './serve.mjs';

const { values: { base, keyboard } } = parseArgs({ options: { base: { type: 'string' }, keyboard: { type: 'boolean' } } });

async function arrived(page, hash, selector) {
  await page.waitFor((hash, selector) => location.hash === hash &&
    !document.documentElement.dataset.xp && !!document.querySelector(selector),
  { args: [hash, selector], timeout: 10000 });
  assert.ok(await page.eval(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'horizontal overflow at ' + selector);
}

async function back(page, selector, hash = '') {
  await page.eval(() => history.back());
  await arrived(page, hash, selector);
}

function diagram() {
  const fig=document.querySelector('[data-sim="pulsar"]');
  const c=fig.querySelector('.sx-pulsar-stage canvas:last-child');
  const pixel=c.getContext('2d').getImageData(c.width/2,c.height/2,1,1).data;
  if(pixel[0]<180||pixel[3]<180)throw Error('Missing star on '+location.href);
  return {angle:fig.pulsar.angle, tilt:fig.pulsar.tilt, caption:fig.querySelector('[data-reading]')?.textContent ?? null};
}

async function science(page) {
  await page.eval(() => document.querySelector('.band--science').scrollIntoView({block:'center',behavior:'instant'}));
  await arrived(page,'','.sx-band-sim.is-live canvas');
  await page.waitFor(() => getComputedStyle(document.querySelector('.sx-band')).opacity === '1');
  const preview = {angle:90, tilt:90, caption:null};
  assert.deepEqual(await page.eval(diagram),preview);
  assert.equal(await page.eval(()=>document.querySelectorAll('.sx-band-sim :is(input,.sx-trace)').length),0);
  const intro = '.band--science .band-cta a';
  assert.deepEqual(await page.eval(() => [...document.querySelectorAll('.band--science .band-inner a')]
    .map(a => a.getAttribute('href'))), ['/science/', '/science/'], 'title and CTA both open the overview');
  await page.click(intro);
  await arrived(page,'','.d-index a[href="#pulsar"]');
  await page.click('.d-index a[href="#pulsar"]');
  await arrived(page,'#pulsar','#pulsar .is-live canvas');
  await page.waitFor(()=>document.querySelector('#pulsar .sx-pulsar-stage').clientHeight>0);
  await page.eval(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok(true)))));
  assert.equal((await page.eval(diagram)).angle,54);
  await page.waitFor(() => {
    const trace = document.querySelector('#pulsar .sx-trace canvas');
    if (!trace || trace.height < 2) return false;
    const pixels = trace.getContext('2d').getImageData(0, 0, trace.width, trace.height / 2).data;
    return pixels.some((value, i) => i % 4 === 3 && value > 128);
  });
  await page.eval(()=>document.querySelector('#pulsar [data-view]').focus());
  await page.press('Home');
  const selected=await page.eval(diagram);
  assert.equal(selected.angle,0);
  assert.match(selected.caption,/No pulse/);
  await page.press('ArrowRight');
  assert.equal((await page.eval(diagram)).angle,1);
  await page.click('[data-mode="fold"]');
  await page.click('[data-fold]');
  assert.equal(await page.eval(()=>document.querySelector('[data-fold]').getAttribute('aria-pressed')),'true');
  await page.click('[data-mode="fix"]');
  await page.click('[data-add]');
  assert.match(await page.eval(()=>document.querySelector("#pulsar [data-reading]").textContent),/2 of 4/);
  await back(page,'.d-index');
  await page.setMedia({reducedMotion:true});
  for (const hash of ['#interference', '#imaging']) {
    await page.click(`.d-index a[href="${hash}"]`);
    await arrived(page,hash,hash+' .is-live canvas');
    await back(page,'.d-index');
  }
  await back(page,'.sx-band-sim.is-live canvas');
  assert.deepEqual(await page.eval(diagram),preview);
  await page.setMedia({reducedMotion:false});
  console.log('  Science – overview, beam, measuring, stellar fix, both optics links and Back');
}

async function racing(page) {
  const home = '.band--racing .r-band-race .r-track-still';
  await arrived(page, '', home);
  const preview = await page.eval(() => {
    const band = document.querySelector('.band--racing');
    return {
      links: [...band.querySelectorAll('.band-cta a')].map(a => a.hash),
      subheader: !!band.querySelector('.band-line'),
      controls: !!band.querySelector('.r-band :is(button, input, select, a, [role="button"])'),
      text: band.textContent,
    };
  });
  assert.deepEqual(preview.links, ['#races', '#featured-race']);
  assert.equal(preview.subheader, false);
  assert.equal(preview.controls, false);
  assert.doesNotMatch(preview.text, /\bmile\b|4:54/i);
  await page.click('.band--racing .band-cta a:first-child');
  await arrived(page, '#races', '#races [data-races]');
  assert.deepEqual(await page.eval(() => {
    const row = document.querySelector('[data-races] time[datetime="2024-03-24"]').closest('.r-race');
    return [row.querySelector('.r-race-title').textContent, row.querySelector('.r-race-time strong').textContent];
  }), ['Home Meet Mile', '4:54']);
  await back(page, home);
  await page.click('.band--racing .band-cta a:last-child');
  await arrived(page, '#featured-race', '#featured-race [data-race-pace]');
  const dates = await page.eval(() => [...document.querySelectorAll('#featured-race .r-days time')].map(t => t.dateTime));
  assert.deepEqual(dates, ['2026-02-17', '2026-02-21']);
  await page.click('#featured-race .r-days a');
  await arrived(page, '#training', '#training [data-tnr]');
  await page.click('#training [data-tnr]');
  await arrived(page, '#races', '[data-race-filters] [data-sport="tnr"][aria-pressed="true"]');
  const rows = await page.eval(() => [...document.querySelectorAll('[data-races] .r-race:not([hidden])')].map(row =>
    ({ day: row.querySelector('time').dateTime, name: row.querySelector('.r-race-title').textContent, series: row.dataset.series })));
  assert.ok(rows.length > 1 && rows.every(r => r.series === 'tnr'), 'Tuesday series filter');
  assert.deepEqual(rows.find(r => r.day === dates[0]), { day: dates[0], name: 'TNR #7', series: 'tnr' });
  await back(page, '#training', '#training');
  await back(page, '#featured-race', '#featured-race');
  await back(page, home);
  console.log('  Racing – track, race log, Birkie dates, Tuesday series and Back');
}

function selection() {
  const fig = document.querySelector('[data-skyline]');
  const peak = fig.querySelector('.sk-peak.is-now');
  return { name: fig.querySelector('[data-sk-peak]').textContent,
    day: fig.querySelector('[data-sk-date]').dateTime, hike: fig.querySelector('[data-sk-hike]').textContent,
    lit: peak.dataset.name, outing: peak.dataset.outing };
}

async function outdoors(page) {
  const home = '[data-skyline-band].sk-ready';
  await arrived(page, '', home);
  const { hikes } = JSON.parse(readFileSync(new URL('../../outdoors/page/peaks.json', import.meta.url), 'utf8'));
  const pemi = hikes[0], last = hikes.at(-1);
  const initial = await page.eval(selection);
  assert.equal(initial.name, 'Jackson');
  assert.equal(initial.day, last.date);
  assert.equal(initial.hike, last.label || last.hike);
  await page.click('[data-sk-step="-1"]');
  assert.equal((await page.eval(selection)).name, 'Pierce');
  await page.eval(() => document.querySelector('[data-sk-step="-1"]').focus());
  await page.press('ArrowRight');
  assert.deepEqual(await page.eval(selection), initial);

  // The first ten summits share one outing. The next arrow should
  // change both the route and the date, not just the lit peak.
  assert.equal(pemi.hike, 'Pemi Loop');
  assert.equal(pemi.peaks.length, 10);
  await page.press('Home');
  for (const name of pemi.peaks) {
    assert.deepEqual(await page.eval(selection),
      { name, lit: name, day: pemi.date, hike: pemi.hike, outing: '1' });
    await page.press('ArrowRight');
  }
  const next = await page.eval(selection);
  assert.equal(next.name, hikes[1].peaks[0]);
  assert.equal(next.day, hikes[1].date);
  assert.equal(next.hike, hikes[1].label || hikes[1].hike);
  // Choose the second peak on an outing. Falling back to the first peak
  // from the same date on either page must fail the test.
  await page.press('Home');
  await page.press('ArrowRight');
  const chosen = await page.eval(selection);
  assert.equal(chosen.name, chosen.lit);
  assert.notEqual(chosen.day, initial.day);
  await page.click('.band--outdoors .band-cta a');
  await arrived(page, '#forty-eight', '#forty-eight .sk-ready [data-sk-marker]');
  assert.deepEqual(await page.eval(selection), chosen);
  const id = await page.eval(() => document.querySelector('[data-sk-marker]').hash);
  await page.click('[data-sk-marker]');
  await arrived(page, id, '.o-hike.is-chosen [aria-current="true"]');
  const entry = await page.eval(() => {
    const row = document.querySelector(location.hash);
    return { name: row.querySelector('[aria-current="true"]').dataset.summit, outing: row.dataset.outing,
      day: row.querySelector('time').dateTime, hike: row.querySelector('.o-hike-name').textContent };
  });
  assert.deepEqual(entry, { name: chosen.name, day: chosen.day, hike: chosen.hike, outing: chosen.outing });
  await back(page, '#forty-eight .sk-ready', '#forty-eight');
  assert.deepEqual(await page.eval(selection), chosen);
  await back(page, home);
  assert.deepEqual(await page.eval(selection), chosen);
  console.log('  Outdoors – Jackson, ten Pemi summits, matching outing and Back');
}

async function photography(page) {
  const frame = '.dr-print[data-frame="t-mount-fuji"] a';
  await page.eval(s => document.querySelector(s).scrollIntoView({ block: 'center', behavior: 'instant' }), frame);
  const y = await page.eval(() => scrollY);
  await page.click(frame);
  await page.waitFor(() => document.querySelector('.mt-lightbox[open] img')?.src.includes('mount-fuji'));
  await page.press('Escape');
  await page.waitFor(sel => document.activeElement.matches(sel), { args: [frame] });
  assert.ok(Math.abs(await page.eval(() => scrollY) - y) < 2);
  await page.click('.band--photography .band-cta a');
  await arrived(page, '#japan', '#japan img[src*="t-mount-fuji"]');
  const names = await page.eval(() => [...document.querySelectorAll('#japan .mt-pair img')].map(n => n.alt));
  assert.match(names[0], /fog/);
  assert.match(names[1], /deer/i);
  await back(page, '.dr-reel');
  await page.click('.band--photography .band-cta a:last-child');
  await arrived(page, '#top-50', '#top-50-title');
  assert.ok(await page.eval(() => document.getElementById('top-50').compareDocumentPosition(
    document.getElementById('picture-ranker')) & Node.DOCUMENT_POSITION_FOLLOWING));
  assert.ok(!page.requests.some(r => r.url.includes('/static/headwaters/')));
  await back(page, '.dr-reel');
  console.log('  Photography – print focus, both Japan frames, album before Ranker and no film download');
}

async function keyboardHolds(page) {
  await page.eval(async () => {
    await document.fonts.ready;
    const link = document.querySelector('.band--science .band-cta a');
    link.scrollIntoView({ block: 'center', behavior: 'instant' });
    link.focus({ preventScroll: true });
  });
  assert.equal(await page.eval(() => document.querySelectorAll('.seam-wrap > .band[inert]').length), 3);
  const controls = {
    racing: ['.band-cta a:last-child'],
    outdoors: ['[data-sk-step="-1"]', '[data-skyline] select', '[data-sk-step="1"]'],
    photography: ['.band-cta a:last-child', ...Array.from({length:12}, (_, i) => '.dr-print:nth-child(' + (i + 1) + ') a')],
    chess: ['[data-scotch-reply]', '[data-scotch-replay]'],
  };
  async function tab(selector, backwards = false) {
    await page.press(backwards ? 'Shift+Tab' : 'Tab');
    await page.waitFor(sel => {
      const el = document.activeElement;
      if (!el.matches(sel) || el.closest('[inert]')) return false;
      // A hit on a moving ridge can leave focus offscreen one frame later.
      const ridge = el.closest('.band--outdoors');
      if (ridge && parseFloat(ridge.style.getPropertyValue('--ridge-rise')) !== 0) return false;
      const box = el.getBoundingClientRect();
      const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      return el.contains(hit);
    }, { args: [selector], interval: 30, timeout: 3500 })
      .catch(err => { throw new Error('Tab failed to reach ' + selector, { cause: err }); });
  }
  for (const [name, extra] of Object.entries(controls)) {
    for (const selector of ['[data-band-info]', '.band-title a', '.band-cta a:first-child', ...extra])
      await tab('.band--' + name + ' ' + selector);
    if (name === 'racing') {
      await tab('.band--racing .band-cta a:first-child', true);
      await tab('.band--racing .band-cta a:last-child');
    }
  }
  await tab('[data-scotch-reply]', true);
  await tab('.band--chess .band-cta a', true);
  await tab('.band--chess .band-title a', true);
  await tab('.band--chess [data-band-info]', true);
  await tab('.dr-print:last-child a', true);
  await page.eval(() => {
    const hold = document.querySelector('.seam-hold[data-to="darkroom"]');
    scrollBy({ top: hold.parentElement.getBoundingClientRect().top + .42 * hold.offsetHeight, behavior: 'instant' });
  });
  await page.waitFor(() => document.querySelector('.band--photography.has-archive'), {timeout: 7500});
  console.log('  Keyboard – held chapters, all twelve prints, Chess and reverse');
}

const server = base ? null : await createServer();
let browser;
try {
  browser = await launch({ preset: keyboard ? 'gpu' : 'nowebgl' });
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    const page = await browser.newPage({ width, height, mobile: width < 600 });
    try {
      console.log(width + '×' + height);
      await page.goto(base || server.url);
      await page.waitFor(() => document.documentElement.classList.contains('visuals-ready'), { timeout: 125000 });
      if (keyboard) await keyboardHolds(page);
      else {
        // A single pixel of overflow can change the visual viewport on
        // mobile and silently cancel every shared-element animation.
        await page.eval(() => {
          window.turnFailures = [];
          if (!document.startViewTransition) return;
          const start = document.startViewTransition.bind(document);
          document.startViewTransition = fn => {
            const t = start(fn);
            t.ready.catch(error => window.turnFailures.push(error.message));
            return t;
          };
        });
        await science(page);
        await racing(page);
        await outdoors(page);
        await photography(page);
        assert.deepEqual(await page.eval(() => window.turnFailures), []);
      }
      const problems = page.problems();
      for (const kind of ['exceptions', 'consoleErrors', 'logErrors', 'failedRequests', 'httpErrors'])
        assert.deepEqual(problems[kind], [], kind);
    } finally { await page.close(); }
  }
} finally {
  await browser?.close();
  await server?.close();
}
