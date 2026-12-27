#!/usr/bin/env node
// node tools/site/order_check.mjs — real home page, local assets and hardware WebGL2.
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { intervalStats, withBrowser } from './cdp.mjs';
import { decode } from './lens-common.mjs';
import { createServer } from './serve.mjs';
import { ORDER_SECONDS, SCREENS_PER_SECOND } from '../../static/site/lerp.js';
import { frameCamera, framePoints, project } from '../../static/site/scene/staunton.js';
import { CROSSING, DURATION, IMPACT } from '../../static/site/scene/order/passage.js';

const desktop = { width: 1440, height: 900, deviceScaleFactor: 2 };
const phone = { width: 390, height: 844, mobile: true, deviceScaleFactor: 3 };

// Detect a quiet drop to direct alpha after resize. The default framebuffer
// can still show an image even when a shared attachment is the wrong size.
function observeIntegration() {
  const p = WebGL2RenderingContext.prototype;
  const blendFunc = p.blendFunc;
  p.blendFunc = function (src, dst) {
    if (src === this.ONE && dst === this.ONE && this.canvas.closest('.ink-passage')) {
      this.canvas.lastIntegration = [this.drawingBufferWidth, this.drawingBufferHeight];
    }
    return blendFunc.call(this, src, dst);
  };
}

async function checkIntegration(page) {
  const { size, integrated, error } = await page.eval(() => {
    const c = document.querySelector('.ink-passage canvas');
    return { size: [c.width, c.height], integrated: c.lastIntegration, error: c.getContext('webgl2').getError() };
  });
  assert.equal(error, 0, 'WebGL rendered without errors');
  assert.deepEqual(integrated, size, 'liquid integrated at the current resolution');
}

// Use the layout a visitor sees. The extra travel on short displays lets the
// sticky board clear the header and is part of the chapter.
function range(page) {
  return page.eval(() => {
    const band = document.querySelector('#band-chess');
    const hold = document.querySelector('.seam-hold[data-to=ink]');
    const start = hold.parentElement.getBoundingClientRect().top + scrollY - innerHeight;
    const shift = parseFloat(band.style.getPropertyValue('--held-shift'));
    const span = innerHeight + hold.offsetHeight + shift;
    return { start, span, shift, height: innerHeight, progress: (scrollY - start) / span };
  });
}

async function seek(page, progress) {
  const { start, span } = await range(page);
  await page.eval(top => { scrollTo({ top, behavior: 'instant' }); }, start + span * progress);
  await sleep(350);
  const actual = await range(page);
  assert.ok(Math.abs(actual.progress - progress) * span <= 1, 'seek reached the requested pixel');
}

// Avoid scrollIntoView on sticky elements. Hit-test in place, then send real pointer input.
async function target(page, selector) {
  return page.waitFor(s => {
    const el = document.querySelector(s);
    if (!el || el.closest('[inert]')) return false;
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    return el.contains(document.elementFromPoint(x, y)) && { x, y };
  }, { args: [selector], timeout: 4000 });
}

async function click(page, selector) {
  const { x, y } = await target(page, selector);
  await page.clickAt(x, y);
}

async function active(page) {
  await page.waitFor(() => {
    const c = document.querySelector('.ink-passage:not([hidden]) canvas');
    if (!c || !c.width || !c.height || getComputedStyle(c).pointerEvents !== 'none') return false;
    const r = c.getBoundingClientRect();
    return r.width === document.querySelector('main').clientWidth && r.height === innerHeight &&
      Math.abs(c.width / c.height - r.width / r.height) < .005 &&
      getComputedStyle(document.querySelector('#band-photography .band-body')).visibility === 'hidden';
  }, { timeout: 10000 });
}

async function live(page) {
  await page.waitFor(() => {
    const board = document.querySelector('#band-chess .pv-board-wrap.is-gl');
    return board && +getComputedStyle(board).opacity === 1 &&
      getComputedStyle(board).visibility === 'visible' &&
      document.querySelector('.ink-passage[hidden]') &&
      document.querySelector('#band-chess').style.getPropertyValue('--surface') === '1.000';
  }, { timeout: 5000 });
  await target(page, '#band-chess .band-title a');
}

async function chessLink(page) {
  await click(page, '#band-chess .band-title a');
  await page.waitFor(() => location.pathname === '/chess/chess.html' &&
    document.querySelector('main[data-page="chess"] [data-replay-root]') &&
    !document.querySelector('.ink-passage'), { timeout: 8000 });
  await page.eval(() => history.back());
  await page.waitFor(() => document.querySelector('.seam-hold[data-to=ink]') &&
    document.querySelector('main:not([inert]) #band-photography'), { timeout: 8000 });
  await seek(page, .55);
  await active(page);
  assert.equal(await page.eval(() => document.querySelectorAll('.ink-passage').length), 1);
}

async function photos(page) {
  await seek(page, 0);
  assert.ok(await page.eval(() => document.querySelector('.ink-passage').hidden));
  await target(page, '#band-photography .band-title a');
  // The fully developed contact sheet stays live across an ordinary
  // scroll step. Check inside that interval, away from the exact join.
  await page.eval(() => scrollBy({ top: -innerHeight * .12, behavior: 'instant' }));
  await sleep(220);
  const y = await page.eval(() => scrollY);
  await click(page, '.dr-print:nth-child(6) a');
  await page.waitFor(() => document.querySelector('dialog.mt-lightbox[open]'));
  await page.press('Escape');
  await page.waitFor(() => !document.querySelector('dialog[open]'));
  await page.waitFor(() => document.activeElement.matches('.dr-print:nth-child(6) a'));
  assert.equal(await page.eval(() => scrollY), y);
}

// Include the two edge currents, excluding the header, scrollbar and captions.
async function sample(page) {
  await active(page);
  const clip = await page.eval(() => ({
    x: 0, y: Math.floor(scrollY + innerHeight * .15),
    width: document.querySelector('main').clientWidth, height: Math.floor(innerHeight * .6), scale: .25,
  }));
  return (await page.screenshot(null, { clip })).buffer;
}

function difference(a, b) {
  const left = decode(a).rgb, right = decode(b).rgb;
  assert.equal(left.length, right.length);
  let total = 0;
  for (let i = 0; i < left.length; i++) total += Math.abs(left[i] - right[i]);
  return total / left.length;
}

async function relight(page) {
  const theme = () => page.eval(() => document.documentElement.dataset.theme);
  const original = await theme();
  const toggle = () => page.eval(async () => {
    document.querySelector('[data-theme-toggle]').click();
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  // The very first moving frame should transmit the actual room through
  // the wet tray. Stay below the prints and away from the player.
  const corner = async () => {
    const clip = await page.eval(() => ({
      x: 0, y: Math.floor(scrollY + innerHeight * .94),
      width: Math.floor(innerWidth * .21), height: Math.floor(innerHeight * .045), scale: .5,
    }));
    return (await page.screenshot(null, { clip })).buffer;
  };
  if (original !== 'light') await toggle();
  await seek(page, 0);
  const rest = await corner();
  await seek(page, .01 / ORDER_SECONDS);
  await active(page);
  assert.ok(difference(rest, await corner()) < 8, 'the first moving tray continues the gallery');

  // Changing appearance while stationary relights both canvases without
  // needing another wheel event or advancing any of the formations.
  for (const t of [1.61, 5.15, 6.15, 7.78, 9.76, IMPACT-.18, IMPACT+.64]) {
    await seek(page, t / DURATION);
    const y = await page.eval(() => scrollY);
    const day = await sample(page);
    await toggle();
    assert.equal(await theme(), 'dark');
    const night = await sample(page);
    assert.ok(difference(day, night) > 18, `distinct underwater light at scene time ${t}`);
    await toggle();
    assert.equal(await page.eval(() => scrollY), y);
    assert.ok(difference(day, await sample(page)) < 3, `same position after relighting at scene time ${t}`);
  }
  if (original !== 'light') await toggle();
}

// Keep the viewport stationary. Clipping the screenshot in CDP can
// temporarily resize a short landscape page and move its sticky hold.
async function boardFrame(page) {
  const { rect, y } = await page.eval(() => {
    const board = document.querySelector('#band-chess .pv-board-wrap.is-gl').getBoundingClientRect();
    const rect = [board.left, board.top, board.width, board.height].map(x => x * devicePixelRatio);
    return { rect, y: scrollY };
  });
  const pixels = decode((await page.screenshot(null)).buffer);
  assert.equal(await page.eval(() => scrollY), y, 'screenshot kept the scroll position');
  return { ...pixels, rect };
}

function aligned(a, b) {
  assert.deepEqual(a.rect, b.rect);
  assert.equal(a.w, b.w);
  assert.equal(a.h, b.h);
  const [left, top, width, height] = a.rect;
  const camera = frameCamera(width / height);
  // Trace the far rail, silhouettes of the back rank and both front
  // corners down to the underside of the slab in framePoints order.
  const points = framePoints();
  const outline = [0, 8, 14, 4, 6, 7, 3, 2, 0].map(i => {
    const [x, y] = project(camera, points[i]);
    return [left + (1 + x) * width / 2, top + (1 - y) * height / 2];
  });
  let centre = 0, peak = 0, total = 0, count = 0;
  for (let y = 0; y < a.h; y++) {
    let lo = a.w, hi = -1;
    for (let i = 1; i < outline.length; i++) {
      const [x0, y0] = outline[i - 1], [x1, y1] = outline[i];
      if (y < Math.min(y0, y1) || y >= Math.max(y0, y1)) continue;
      const x = x0 + (x1 - x0) * (y - y0) / (y1 - y0);
      lo = Math.min(lo, x);
      hi = Math.max(hi, x);
    }
    const v = (y - top) / height;
    for (let x = Math.floor(lo); x < Math.ceil(hi); x++) {
      const u = (x - left) / width;
      for (let j = 0; j < 3; j++) {
        const k = 3 * (y * a.w + x) + j, d = Math.abs(a.rgb[k] - b.rgb[k]);
        if (u > .16 && u < .83 && v > .16 && v < .83) centre += d;
        total += d;
        count++;
        peak = Math.max(peak, d);
      }
    }
  }
  assert.ok(count > 1.5 * width * height, 'the comparison includes the board');
  assert.equal(centre, 0, 'the live board is exposed after recoil');
  // The negative space between pieces includes the moving paper grain.
  assert.ok(peak <= 3 && total / count < .08, `registration at the rails (peak ${peak}, mean ${total / count})`);
}

async function exposedBoard(page) {
  await seek(page, (IMPACT + .94) / DURATION);
  await active(page);
  await checkIntegration(page);
  const ocean = visibility => page.eval(v => {
    document.querySelector('.ink-passage canvas').style.visibility = v;
  }, visibility);
  const settling = await boardFrame(page);
  await ocean('hidden');
  const game = await boardFrame(page);
  await ocean('');
  aligned(settling, game);
  await seek(page, (DURATION - .042) / DURATION);
  aligned(await boardFrame(page), game);
}

async function landing(page) {
  // Sample before the lettering arrives, while the sea is still opaque.
  // Re-enter from the live game to exercise a complete release and remount.
  const front = (IMPACT + .42) / DURATION;
  await seek(page, (IMPACT - .18) / DURATION);
  const falling = await sample(page);
  await seek(page, front);
  const lifted = await sample(page);
  assert.ok(!falling.equals(lifted), 'impact displaces the bed');
  await exposedBoard(page);
  await seek(page, 1);
  await live(page);
  await seek(page, front);
  assert.ok(lifted.equals(await sample(page)), 'reverse from the live board restores wave and grains');
}

async function scrub(page, end, distance) {
  await page.eval(async (end, distance) => {
    for (let i = 8; i >= 0; i--) {
      scrollTo({ top: end + distance * i / 8, behavior: 'instant' });
      await new Promise(requestAnimationFrame);
    }
  }, end, distance);
  await sleep(350);
}

async function edgeJets(page) {
  const { start, span, shift, height } = await range(page);
  assert.equal(span - shift, Math.round(height * SCREENS_PER_SECOND * ORDER_SECONDS),
    'the unshifted chapter has the intended playback length');
  const melt = 1.14 / DURATION;
  // The room behind the transparent plate has its own free-running grain.
  // Compare only the ink, prints and reflection that follow chapter time.
  const plate = () => page.eval(() => document.querySelector('.ink-passage canvas:last-child').toDataURL());
  await seek(page, melt);
  await active(page);
  // The SVG paper wash is expensive to paint even at near-zero opacity.
  // The live board still needs the measured rectangle behind the dive.
  assert.ok(await page.eval(() => {
    const wrap = document.querySelector('#band-chess .pv-board-wrap');
    return wrap.offsetWidth > 0 && getComputedStyle(wrap).visibility === 'hidden';
  }), 'the fallback board stays measurable and unpainted behind the prints');
  const reflection = await plate();
  // Scrub through the waterline at several times the player speed. Compare
  // the same advancing tips after a direct jump and both scroll directions.
  const target = (CROSSING + .4) / DURATION;
  await seek(page, target);
  const expected = await sample(page);
  for (const offset of [-.65, .65]) {
    await scrub(page, start + span * target, span * offset / DURATION);
    assert.ok(expected.equals(await sample(page)), `edge jets after fast ${offset < 0 ? 'forward' : 'reverse'} travel`);
  }
  await seek(page, melt);
  assert.ok(reflection === await plate(), 'reverse through the waterline restores the melt and reflection');
}

async function formations(page) {
  const { start, span } = await range(page);
  // Playback seconds. Revisit each direct seek from further down the chapter,
  // in steps small enough to engage the wheel smoothing on both layouts.
  const cues = [
    [2.68, 'plume'], [4.08, 'pawn'], [4.78, 'knight and rook'], [5.56, 'rook'],
    [5.88, 'tile passage'], [6.85, 'bishop and queen'], [8.77, 'king approach'],
    [9.43, 'king turn'], [9.95, 'opposing knights'], [10.7, 'suspended board'],
    [11.5, 'assembly'], [12.3, 'crossing diagonals'], [12.9, 'ranks'], [13.65, 'pressure front'],
  ];
  const direct = [];
  for (const [seconds, name] of cues) {
    await seek(page, seconds / ORDER_SECONDS);
    const frame = await sample(page);
    if (direct.length) assert.ok(difference(direct.at(-1), frame) > 1, `view advances to ${name}`);
    direct.push(frame);
  }
  for (const [seconds, name] of cues.reverse()) {
    await scrub(page, start + span * (seconds / ORDER_SECONDS), span * .65 / ORDER_SECONDS);
    const delta = difference(direct.pop(), await sample(page));
    assert.ok(delta < 1, `reverse restores ${name} at ${seconds}s (mean channel difference ${delta})`);
  }
}

async function reverse(page) {
  const crest = 7.25 / DURATION;
  await seek(page, crest);
  const first = await sample(page);
  await checkIntegration(page);
  const descent = 8.43 / DURATION;
  await seek(page, descent);
  const middle = await sample(page);
  await seek(page, .73);
  const second = await sample(page);
  assert.ok(!first.equals(middle) && !middle.equals(second), 'distinct views through the passage');
  await seek(page, descent);
  assert.ok(middle.equals(await sample(page)), 'reverse travel reconstructs the descent');
  await seek(page, crest);
  assert.ok(first.equals(await sample(page)), 'reverse travel reconstructs the crest');
  const y = await page.eval(() => scrollY);
  await page.wheel(100);
  await page.waitFor(start => scrollY > start, { args: [y] });
  await sleep(350);
  assert.ok(!first.equals(await sample(page)), 'wheel moved the view');
  await page.wheel(-100);
  await sleep(350);
  assert.ok(first.equals(await sample(page)), 'small reverse wheel step settles on the original view');
}

async function resize(page, viewport) {
  const { progress } = await range(page);
  await page.setViewport(viewport);
  await sleep(500);
  const after = await range(page);
  assert.ok(Math.abs(after.progress - progress) * after.span < 2,
    `resize kept the scroll position (${progress} → ${after.progress})`);
  await active(page);
  await checkIntegration(page);
}

async function accessibility(page) {
  await seek(page, .48);
  await active(page);
  await page.setMedia({ reducedMotion: true });
  await page.waitFor(() => !document.querySelector('.seam-hold[data-to=ink]') &&
    document.querySelector('.ink-passage').hidden && document.querySelector('[data-autoscroll]').hidden &&
    !document.querySelector('.dr-reel').inert, { timeout: 4000 });
  await page.setMedia({ reducedMotion: false });
  await page.waitFor(() => document.querySelector('.seam-hold[data-to=ink]'));
  await seek(page, .64);
  await active(page);
  await click(page, '[data-motion-toggle]');
  await page.waitFor(() => document.querySelector('.motion-paused .ink-passage[hidden]') &&
    !document.querySelector('.seam-hold[data-to=ink]'), { timeout: 4000 });
  await click(page, '[data-motion-toggle]');
  await page.waitFor(() => document.querySelector('.seam-hold[data-to=ink]'));
}

async function playback(page) {
  await page.eval(() => { scrollTo({ top: 0, behavior: 'instant' }); });
  await click(page, '[data-autoscroll]');
  await click(page, '[data-chapter=chess]');
  await active(page);
  await page.waitFor(() => !document.querySelector('[data-waiting]'));
  const initial = await range(page);
  let { progress } = initial;
  assert.ok(progress >= 0 && progress < .1, 'player entered through Photography');
  // Sample the real player, independently of CDP polling and film capture.
  // Keep device-specific frame intervals descriptive, not a pass threshold.
  await page.eval(({ start, span }) => {
    const dt = window.inkIntervals = [];
    let previous;
    function sample(now) {
      if (previous !== undefined) dt.push(now - previous);
      previous = now;
      if (scrollY < start + span) requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  }, initial);
  const start = performance.now();
  while (progress < 1) {
    assert.ok(performance.now() - start < 60000, 'chapter did not finish');
    // The player scrolls on to Contact after the handoff. Catch the
    // link while it is still fully inside the viewport.
    await sleep(progress > .97 ? 16 : 250);
    const next = (await range(page)).progress;
    assert.ok(next >= progress, 'chapter advances monotonically');
    if (next < .98) await active(page);
    progress = next;
  }
  const elapsed = (performance.now() - start) / 1000;
  const played = elapsed / (progress - initial.progress);
  const expected = initial.span / (initial.height * SCREENS_PER_SECOND);
  assert.ok(Math.abs(played - expected) < .5, `player took ${played.toFixed(2)}s, expected ${expected.toFixed(2)}s`);
  await page.press('Escape');
  await live(page);
  const intervals = await page.eval(() => window.inkIntervals);
  const fps = 1000 * intervals.length / intervals.reduce((a, b) => a + b, 0);
  console.log('Player frame intervals (ms)', intervalStats(intervals), fps.toFixed(2), 'fps');
  console.log('Player traversed Photography to the live board in', played.toFixed(2), 's');
}

const server = await createServer();
try {
  await withBrowser({ preset: 'gpu' }, async browser => {
    const page = await browser.newPage({ ...desktop, init: [`(${observeIntegration})()`] });
    async function home() {
      await page.goto(server.url);
      await page.waitFor(() => document.querySelector('.gl.app-ready [data-autoscroll]:enabled:not([hidden])') &&
        document.querySelector('.seam-hold[data-to=ink]'));
    }
    try {
      await home();
      // First scroll skips the lazy-loaded photographs altogether.
      await reverse(page);
      await edgeJets(page);
      await formations(page);
      await relight(page);
      await landing(page);
      await resize(page, { width: 1390, height: 840 });
      await seek(page, 1);
      await live(page);
      await photos(page);
      await seek(page, .46);
      await resize(page, { width: 844, height: 390, mobile: true, deviceScaleFactor: 2 });
      await exposedBoard(page);
      await seek(page, .46);
      await resize(page, phone);
      // Rotate through the closest pass. A shorter document can clamp
      // scrollY before the chapter has measured the new spacers.
      await seek(page, 11.14 / DURATION);
      await resize(page, { ...phone, width: 844, height: 390 });
      await resize(page, { ...phone, width: 402, height: 681 });
      // Some engines truncate a scrollTo at a fractional sticky offset.
      const { start, span } = await range(page);
      await page.eval(top => scrollTo({ top, behavior: 'instant' }), Math.floor(start + span));
      await live(page);
      await seek(page, 11.14 / DURATION);
      await resize(page, phone);
      await edgeJets(page);
      await formations(page);
      await relight(page);
      await landing(page);
      await seek(page, 1);
      await live(page);
      await photos(page);
      await accessibility(page);
      await seek(page, 1);
      await live(page);
      await chessLink(page);
      console.log('Seeks, jet and formation reversals, resize, Chess navigation and return, lightbox and motion switches passed.');
      for (const layout of [desktop, phone]) {
        await page.setViewport(layout);
        await home();
        await playback(page);
      }
    } finally {
      const { exceptions, consoleErrors, logErrors, failedRequests, httpErrors } = page.problems();
      assert.deepEqual([...exceptions, ...consoleErrors, ...logErrors, ...failedRequests, ...httpErrors], []);
    }
  });
} finally {
  await server.close();
}
