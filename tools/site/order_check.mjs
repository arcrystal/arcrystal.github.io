#!/usr/bin/env node
// node tools/site/order_check.mjs — real home page, local assets and hardware WebGL2.
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { withBrowser } from './cdp.mjs';
import { createServer } from './serve.mjs';

const desktop = { width: 1440, height: 900 };
const phone = { width: 390, height: 844, mobile: true, deviceScaleFactor: 2 };

// Use the layout a visitor sees. The extra travel on short displays lets the
// sticky board clear the header and is part of the chapter.
function range(page) {
  return page.eval(() => {
    const band = document.querySelector('#band-chess');
    const hold = document.querySelector('.seam-hold[data-to=ink]');
    const start = hold.parentElement.getBoundingClientRect().top + scrollY - innerHeight;
    const span = innerHeight + hold.offsetHeight + parseFloat(band.style.getPropertyValue('--held-shift'));
    return { start, span, progress: (scrollY - start) / span };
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
  await click(page, '.dr-print:nth-child(6) a');
  await page.waitFor(() => document.querySelector('dialog.mt-lightbox[open]'));
  await page.press('Escape');
  await page.waitFor(() => !document.querySelector('dialog[open]'));
}

// Compare the composited view, excluding navigation and captions. No saved
// golden images: both approaches to one scroll coordinate must agree.
async function sample(page) {
  await active(page);
  const clip = await page.eval(() => ({
    x: Math.floor(innerWidth * .2), y: Math.floor(scrollY + innerHeight * .25),
    width: Math.floor(innerWidth * .6), height: Math.floor(innerHeight * .5), scale: .25,
  }));
  return (await page.screenshot(null, { clip })).buffer;
}

async function reverse(page) {
  await seek(page, .36);
  const first = await sample(page);
  await seek(page, .73);
  const second = await sample(page);
  assert.ok(!first.equals(second), 'distinct views through the passage');
  await seek(page, .36);
  assert.ok(first.equals(await sample(page)), 'reverse travel reconstructs the same view');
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
  let { progress } = await range(page);
  assert.ok(progress >= 0 && progress < .1, 'player entered through Photography');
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
  await page.press('Escape');
  await live(page);
  console.log('Player traversed Photography to the live board in', ((performance.now() - start) / 1000).toFixed(1), 's');
}

const server = await createServer();
try {
  await withBrowser({ preset: 'gpu' }, async browser => {
    const page = await browser.newPage(desktop);
    async function home() {
      await page.goto(server.url);
      await page.waitFor(() => document.querySelector('.gl.app-ready [data-autoscroll]:enabled:not([hidden])') &&
        document.querySelector('.seam-hold[data-to=ink]'));
    }
    try {
      await home();
      // First scroll skips the lazy-loaded photographs altogether.
      await reverse(page);
      await resize(page, { width: 1390, height: 840 });
      await seek(page, 1);
      await live(page);
      await photos(page);
      await seek(page, .46);
      await resize(page, phone);
      await seek(page, 1);
      await live(page);
      await photos(page);
      await accessibility(page);
      await seek(page, 1);
      await live(page);
      await chessLink(page);
      console.log('Seeks, reversal, resize, Chess navigation and return, lightbox and motion switches passed.');
      await page.setViewport(desktop);
      await home();
      await playback(page);
    } finally {
      const { exceptions, consoleErrors, logErrors, failedRequests, httpErrors } = page.problems();
      assert.deepEqual([...exceptions, ...consoleErrors, ...logErrors, ...failedRequests, ...httpErrors], []);
    }
  });
} finally {
  await server.close();
}
