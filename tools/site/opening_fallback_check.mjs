#!/usr/bin/env node
// node tools/site/opening_fallback_check.mjs [--only nowebgl|reduced|shader|pause|anchor|navigation] [--size 390x844@2]
// Independent sessions exercise entry at the top, deep links and a missing renderer.
import assert from 'node:assert/strict';
import { parseArgs } from 'node:util';
import { setTimeout as wait } from 'node:timers/promises';
import { launch, parseSize } from './cdp.mjs';
import { useChessFixtures } from './fixtures/chess/index.mjs';

const { values: { base, only, size } } = parseArgs({ options: {
  base: { type: 'string', default: 'http://127.0.0.1:8100' },
  size: { type: 'string' }, only: { type: 'string' },
} });
const cases = ['nowebgl', 'reduced', 'shader', 'pause', 'anchor', 'navigation'];
const expectedHolds = ['cosmos', 'glass', 'folio', 'darkroom', 'ink'];
if (only && !cases.includes(only)) throw Error('Use --only ' + cases.join(', '));

function inject(mode) {
  if (mode === 'nowebgl') {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (name, ...args) {
      return name.includes('webgl') ? null : get.call(this, name, ...args);
    };
  }
  if (mode === 'shader') {
    window.rejectedOpening = 0;
    const api = WebGL2RenderingContext.prototype, source = api.shaderSource;
    api.shaderSource = function (shader, code) {
      if (code.includes('// DIAL_OPENING')) {
        window.rejectedOpening++;
        code += '\n#error unavailable_opening\n';
      }
      source.call(this, shader, code);
    };
  }
}

function state() {
  const hero = document.querySelector('[data-home-hero]'), about = document.querySelector('#band-about');
  const link = about.querySelector('.band-title a'), role = about.querySelector('.ab-band-role');
  const rail = about.querySelector('svg.ab-sketch'), caption = about.querySelector('a.ab-caption');
  const h = hero.getBoundingClientRect(), a = about.getBoundingClientRect();
  const visible = el => {
    if (!el?.getClientRects().length) return false;
    for (; el && el !== about.parentElement; el = el.parentElement) {
      const style = getComputedStyle(el);
      if (style.visibility !== 'visible' || Number(style.opacity) < .1) return false;
    }
    return true;
  };
  const reachable = el => visible(el) && !el.closest('[inert]') && [...el.getClientRects()].some(r =>
    el.contains(document.elementFromPoint(r.left + r.width/2, r.top + r.height/2)));
  const gl = document.querySelector('canvas.scene')?.getContext('webgl2');
  return {
    oldMarks: !!about.querySelector('.signed-hello, .thread-wave'),
    sketchCount: about.querySelectorAll('svg.ab-sketch').length,
    railVisible: visible(rail), roleVisible: visible(role),
    train: about.classList.contains('from-cover') ? Number(about.style.getPropertyValue('--about-train')) : 1,
    captionTarget: caption?.pathname === '/about/' && caption.hash === '#hills',
    captionBelow: caption?.getBoundingClientRect().bottom > innerHeight,
    captionHit: reachable(caption),
    visible: Number(getComputedStyle(link.closest('.band-title')).opacity),
    scrollY, gap: a.top - h.bottom, bandTop: a.top, height: innerHeight, overflow: document.documentElement.scrollWidth - innerWidth,
    opening: document.querySelectorAll('[data-opening]').length, paused: document.documentElement.classList.contains('motion-paused'),
    gl: document.documentElement.classList.contains('gl'), glError: gl?.getError(), rejected: window.rejectedOpening ?? 0,
    holds: [...document.querySelectorAll('.seam-hold')].map(el => el.dataset.to),
    reachable: link.pathname === '/about/' && reachable(link),
  };
}

async function checkPlayAndPause(page) {
  const titles = await page.eval(() => [...document.querySelectorAll('[data-band] .band-title a')].map(el => el.textContent.trim()));
  assert.deepEqual(await page.eval(() => [...document.querySelectorAll('.seam-cap')].map(el => el.textContent.trim())),
    titles, 'Scroll captions should show only the destination headings');
  // Use the control in its natural position. CDP's click(selector) would
  // centre the opener and change scrollY before the first frame.
  await page.eval(() => document.querySelector('[data-autoscroll]').click());
  await page.waitFor(() => scrollY >= innerHeight * .24, { timeout: 4000 });
  const stopped = await page.eval(() => {
    const control = document.querySelector('[data-autoscroll]');
    const r = control.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    control.click();
    return { hit: !!hit && control.contains(hit), scrollY };
  });
  assert.ok(stopped.hit, 'The Pause control is offscreen during playback');
  await wait(180);
  assert.ok(Math.abs(stopped.scrollY - (await page.eval(state)).scrollY) <= 1, 'Play the page did not stop');
  await page.click('[data-player] [data-autoscroll]');
  await page.waitFor(y => scrollY > y + 20, { args: [stopped.scrollY], timeout: 4000 });
  // Check the actual transition positions, not just the text in the dock.
  const chapters = await page.eval(async () => {
    const { HOLD } = await import('/static/site/lerp.js');
    return [...document.querySelectorAll('[data-band]')].map((band, i) => {
      const hold = document.querySelector('.seam-hold[data-to="' + band.dataset.style + '"]');
      const region = band.closest('.seam-wrap') || hold;
      return [band.dataset.band, i ? region.getBoundingClientRect().top + scrollY - innerHeight * HOLD.leadIn : 0];
    });
  });
  assert.equal(chapters.length, 6);
  for (const [name, top] of [...chapters.slice(1), chapters[0]]) {
    await page.click('[data-chapter="' + name + '"]');
    await page.waitFor(id => document.querySelector('[data-chapter][aria-current]')?.dataset.chapter === id,
      { args: [name], timeout: 4000 });
    const [at, status, preparing] = await page.eval(() => [
      scrollY, document.querySelector('.player-status').textContent, document.querySelector('[data-player]').hasAttribute('data-waiting'),
    ]);
    const title = titles[chapters.findIndex(([id]) => id === name)];
    assert.equal(status, preparing ? 'Preparing ' + title : title);
    assert.ok(Math.abs(at - top) < 120, name + ' jumped to ' + at + ' instead of ' + top);
  }
  await page.waitFor(() => scrollY > innerHeight * .25, { timeout: 4000 });
  await page.click('[data-replay]');
  await page.waitFor(() => scrollY < innerHeight * .15, { timeout: 4000 });
  await page.press('Escape');
  await page.waitFor(() => document.querySelector('[data-player]').hidden);
  assert.equal(await page.eval(() => document.querySelector('[data-autoscroll]').getAttribute('aria-pressed')), 'false');
  const seek = () => {
    const start = Math.max(0, document.querySelector('[data-home-hero]').offsetHeight - innerHeight);
    const end = scrollY + document.querySelector('#band-about').getBoundingClientRect().top;
    scrollTo({ top: start + (end - start) * .58, behavior: 'instant' });
  };
  const atPose = async () => {
    const rendered = (await import('/static/site/scene/scene.js')).getScene()?.openingState();
    return rendered?.active && Math.abs(rendered.p - .58) < .003;
  };
  await page.eval(seek);
  await page.waitFor(atPose);
  await page.eval(() => document.querySelector('[data-motion-toggle]').click());
  await page.waitFor(() => !document.querySelector('[data-opening]'));
  const paused = await page.eval(state);
  assert.ok(paused.paused && !paused.holds.length && Math.abs(paused.gap) <= 1, 'Motion off left a hold or gap');
  await page.eval(() => document.querySelector('[data-motion-toggle]').click());
  await page.waitFor(() => document.querySelectorAll('[data-opening]').length === 1);
  const resumed = await page.eval(state);
  assert.ok(!resumed.paused);
  assert.deepEqual(resumed.holds, expectedHolds, 'Motion on did not restore the holds');
  await page.eval(seek);
  await page.waitFor(atPose);
}

async function checkNavigation(page) {
  // Each frame and its preview must lead to the same destination.
  const worlds = ['about','science','racing','outdoors','photography','chess'];
  const sequence = await page.eval(() => ({
    frames: [...document.querySelectorAll('.ph[data-world]')].map(el => [el.dataset.world,el.pathname]),
    bands: [...document.querySelectorAll('[data-band]')].map(el => [el.dataset.band,el.querySelector('.band-title a').pathname]),
  }));
  assert.deepEqual(sequence.frames.map(([id]) => id), worlds);
  assert.deepEqual(sequence.bands, sequence.frames);
  const dial = await page.eval(() => {
    if (!matchMedia('(hover:hover) and (pointer:fine)').matches) return null;
    const r = document.querySelector('[data-crystal]').getBoundingClientRect();
    return { x:r.x + r.width/2, y:r.y + r.height/2, radius:.32*r.width };
  });
  if (dial) {
    for (const [i,world] of worlds.entries()) {
      const a = 2*Math.PI*(i+.5)/worlds.length;
      await page.mouse(dial.x+dial.radius*Math.sin(a),dial.y-dial.radius*Math.cos(a));
      await wait(240);
      const preview = await page.eval(() => {
        const ph = document.querySelector('.ph.is-on');
        return ph && document.querySelector('[data-fact-t]').textContent === ph.dataset.fact && ph.dataset.world;
      });
      assert.equal(preview,world,'Reel preview for ' + world);
      assert.equal((await page.eval(state)).glError,0);
    }
    await page.mouse(1,1);
  }
  const active = () => document.activeElement?.outerHTML.slice(0,160);
  await page.eval(() => document.querySelector('[data-autoscroll]').focus({preventScroll:true}));
  await page.press('Tab');
  await wait(250);
  assert.ok((await page.eval(state)).reachable, 'Tab left About offscreen at '+await page.eval(active));
  await page.press('Shift+Tab');
  await wait(250);
  assert.ok((await page.eval(state)).scrollY <= 1, 'Shift+Tab missed the cover at '+await page.eval(active));
  await page.eval(() => {
    const link = document.querySelector('.ph[data-world="about"]');
    link.focus({preventScroll:true});
    link.click();
  });
  await page.waitFor(() => document.querySelector('main[data-page="about"]'));
  await wait(1650);
  await page.eval(() => history.back());
  await page.waitFor(() => document.querySelector('main[data-page="home"] [data-opening]'));
  await wait(1650);
  const restored = await page.eval(state);
  assert.ok(restored.scrollY <= 1 && restored.opening === 1 && !restored.glError, 'Back from About skipped the cover');
}

async function run(browser, mode) {
  const animated = ['pause','anchor','navigation'].includes(mode);
  const page = await browser.newPage({
    ...parseSize(size || (animated ? '1280x800@1' : '390x844@2')),
    isolate: true, reducedMotion: mode === 'reduced', init: ['(' + inject + ')(' + JSON.stringify(mode) + ')'],
  });
  console.log('Checking', mode);
  try {
    if (mode === 'pause') await useChessFixtures(page, 'success');
    await page.goto(base + '/' + (mode === 'anchor' ? '#band-about' : ''), { waitUntil: 'load' });
    await page.waitFor(() => document.documentElement.classList.contains('app-ready') &&
      document.documentElement.classList.contains('visuals-ready'), { timeout: 125000 });
    await page.eval(async () => { await document.fonts.ready; });
    await wait(300);
    const initial = await page.eval(state);
    assert.equal(initial.opening, animated ? 1 : 0, 'Unexpected opening spacer count');
    assert.ok(!initial.oldMarks && initial.sketchCount === 1, 'Expected only the rail sketch in About Me');
    assert.ok(!initial.glError && initial.overflow <= 0, 'WebGL error or horizontal overflow');
    if (mode !== 'anchor') assert.ok(initial.scrollY <= 1, 'The first view jumped ahead');
    if (!animated) assert.ok(Math.abs(initial.gap) <= 1, 'The static fallback has empty scroll space');
    if (mode === 'nowebgl') assert.ok(!initial.gl, 'Unexpected WebGL');
    if (mode === 'reduced') {
      const still = await page.eval(() => [...document.querySelectorAll('#band-about > .band-inner > *')].every(el => {
        const style = getComputedStyle(el);
        return style.translate === 'none' && style.opacity === '1' && style.transitionDuration === '0s';
      }));
      assert.ok(still, 'Reduced motion still animates the About introduction');
    }
    if (mode === 'shader') assert.ok(initial.rejected > 0, 'Opening shader failure was not injected');
    if (animated || mode === 'shader') {
      assert.ok(initial.gl, 'Global renderer lost');
      assert.deepEqual(initial.holds, expectedHolds, 'Affected a later hold');
    } else assert.deepEqual(initial.holds, [], 'A static page retained transition spacers');
    if (mode === 'pause') await checkPlayAndPause(page);
    if (mode === 'navigation') await checkNavigation(page);
    if (mode !== 'anchor') {
      await page.eval(() => document.querySelector('#band-about').scrollIntoView({ behavior: 'instant', block: 'start' }));
    }
    await wait(1100);
    const settled = await page.eval(state);
    console.log(mode, settled);
    assert.ok(settled.reachable && !settled.glError && settled.overflow <= 0, 'About Me unavailable');
    assert.ok(!settled.oldMarks && settled.sketchCount === 1, 'Unexpected illustration after landing');
    assert.equal(settled.visible, 1, 'The live About link was not fully visible');
    assert.equal(settled.train, 1, 'The direct link stopped before the train arrived');
    assert.ok(settled.roleVisible && settled.railVisible, 'The introduction or sketch did not land');
    assert.ok(settled.captionTarget, 'The rail caption must link to the transit idea');
    // A taller About Me layout can continue below the fold on short devices.
    if (settled.captionBelow) {
      await page.eval(() => document.querySelector('#band-about a.ab-caption').scrollIntoView({ behavior: 'instant', block: 'center' }));
      await page.waitFor(() => {
        const r = document.querySelector('#band-about a.ab-caption').getBoundingClientRect();
        return r.top >= 0 && r.bottom <= innerHeight;
      });
    }
    assert.ok((await page.eval(state)).captionHit, 'Rail caption link unavailable');
    if (mode === 'anchor') assert.ok(Math.abs(initial.bandTop) < .45 * initial.height, 'Direct link skipped About Me');
    const problems = page.problems();
    for (const key of ['exceptions', 'consoleErrors', 'logErrors', 'failedRequests', 'httpErrors'])
      assert.deepEqual(problems[key], [], key + ': ' + JSON.stringify(problems[key]));
  } finally { await page.close(); }
}

const browser = await launch({ preset: 'gpu' });
try {
  for (const mode of only ? [only] : cases) {
    try { await run(browser, mode); } catch (error) { console.error(mode, error); process.exitCode = 1; }
  }
} finally { await browser.close(); }
process.exit(process.exitCode ?? 0);
