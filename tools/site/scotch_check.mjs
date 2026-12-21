// node tools/site/scotch_check.mjs [gpu|nowebgl]
// A real click through the example, Back, rewind and replay. The API is local.
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { withBrowser } from './cdp.mjs';
import { createServer } from './serve.mjs';
import { useChessFixtures } from './fixtures/chess/index.mjs';

const preset = process.argv[2] || 'nowebgl';
const server = await createServer();
async function click(page, selector) {
  const { x, y } = await page.waitFor(s => {
    const node = document.querySelector(s);
    if (!node || node.closest('[inert]')) return false;
    const r = node.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    return node.contains(document.elementFromPoint(x, y)) && { x, y };
  }, { args: [selector], timeout: 6000 });
  await page.clickAt(x, y);
}
function at(page, ply) {
  return page.waitFor(i => {
    const board = document.querySelector('#band-chess [data-pv="chess"]');
    return board?.dataset.index === String(i) && board.querySelector('[data-sq="d4"]')?.getAttribute('href') === (i === 5 ? '#wP' : '#wN');
  }, { args: [ply], timeout: 8000 });
}
function seek(page, p) {
  return page.eval(progress => {
    const band = document.querySelector('#band-chess');
    const hold = document.querySelector('.seam-hold[data-to=ink]');
    const shift = parseFloat(band.style.getPropertyValue('--held-shift')) || 0;
    const start = (hold?.parentElement || band).getBoundingClientRect().top + scrollY - innerHeight;
    scrollTo({ top: start + progress * (innerHeight + (hold?.offsetHeight || 0) + shift) + 1, behavior: 'instant' });
  }, p);
}
async function check(page, width) {
  const offline = width === 390;
  const fixtures = await useChessFixtures(page, offline ? 'offline' : 'success');
  await page.goto(server.url);
  await page.waitFor(() => document.querySelector('.app-ready.visuals-ready'));
  await page.eval(async () => { await document.fonts.ready; });
  if (preset === 'gpu') await page.waitFor(() => document.querySelector('.seam-hold[data-to=ink]'));
  await seek(page, 1);
  await at(page, 5);
  await wait(1200);
  assert.equal(await page.eval(() => document.querySelector('[data-scotch-caption]').textContent), 'White has just played d4.');
  assert.equal(fixtures.calls.length, 0);
  await click(page, '[data-scotch-reply]');
  await at(page, 7);
  assert.equal(await page.eval(() => document.querySelector('#band-chess [data-moves]').textContent),
    '1. e4 e5 2. Nf3 Nc6 3. d4 exd4 4. Nxd4');
  const top = await page.eval(() => scrollY);
  await click(page, '#band-chess .band-cta a');
  await page.waitFor(() => location.hash === '#opening-scotch' && document.querySelector('#opening-scotch [data-replay-root][data-index="7"]'));
  await page.waitFor(() => ['games', 'form'].every(panel =>
    document.querySelector(`[data-status="${panel}"]:is([data-state="live"],[data-state="unavailable"])`)));
  assert.deepEqual(await page.eval(() => [
    document.querySelector('#opening-scotch [data-replay-root]').dataset.index,
    document.querySelector('#opening-scotch [data-replay-root]').dataset.flipped,
    document.querySelector('[data-examples]').open,
  ]), ['7', 'false', true]);
  // Public archives can populate the recent games explorer, never the saved games.
  const chess = await page.eval(() => ({
    retired: document.querySelectorAll('section#playing-style, section#selected-games, [data-featured], [data-picks]').length,
    uscf: document.querySelector('#otb-heading')?.textContent.trim(),
    rapid: document.querySelector('#current-form [data-mode="rapid"] [data-rating]')?.textContent,
    saved: document.querySelector('#saved-games')?.querySelectorAll('[data-game], [data-pick], [data-switch]').length,
    recent: document.querySelectorAll('[data-game-list] [data-game]').length,
  }));
  assert.equal(chess.retired, 0);
  assert.equal(chess.uscf, 'USCF ratings');
  assert.equal(chess.rapid, offline ? '—' : '1,500');
  assert.equal(chess.saved, 0);
  assert.equal(chess.recent, offline ? 0 : 6);
  await wait(700);
  await page.eval(() => history.back());
  await at(page, 7);
  await wait(1000);
  assert.ok(Math.abs(top - await page.eval(() => scrollY)) <= 2, 'Back restored scroll');
  await at(page, 7);
  await click(page, '[data-scotch-replay]');
  await at(page, 5);
  if (preset === 'gpu') {
    await seek(page, .75);
    await page.waitFor(() => document.querySelector('.ink-passage:not([hidden]) canvas'));
    await page.waitFor(() => document.querySelector('#band-chess [data-pv][data-index="0"]'));
    assert.equal(await page.eval(() => document.querySelectorAll('#band-chess [data-sq]').length), 32);
    await seek(page, 1);
    await at(page, 5);
  }
  assert.deepEqual(page.problems().exceptions, []);
  console.log(width, preset, 'passed');
}

try {
  await withBrowser({ preset }, async browser => {
    for (const width of [390, 1440]) {
      const page = await browser.newPage({ width, height: width === 390 ? 844 : 900, mobile: width === 390, isolate: true, timeout: 25000 });
      try { await check(page, width); }
      catch (error) {
        console.error(width, await page.eval(() => [location.href, document.documentElement.className, scrollY, history.state,
          document.querySelector('[data-scotch-caption]')?.textContent, document.querySelector('#opening-scotch [data-replay-root]')?.dataset.index]), page.problems().exceptions);
        throw error;
      } finally { await page.close(); }
    }
  });
} finally { await server.close(); }
process.exit(process.exitCode ?? 0);
