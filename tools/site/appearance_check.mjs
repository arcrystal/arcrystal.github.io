// node tools/site/appearance_check.mjs
// Keep the header and browser theme in sync through real page swaps.
// Use the static artwork here so this test can run without a GPU.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { withBrowser } from './cdp.mjs';
import { createServer } from './serve.mjs';
import { useChessFixtures } from './fixtures/chess/index.mjs';

const { destinations } = JSON.parse(readFileSync(new URL('../../static/site/destinations.json', import.meta.url)));
const toggle = '[data-theme-toggle]';

async function check(page, mode, saved = mode) {
  await page.waitFor(mode => document.documentElement.dataset.theme === mode, { args: [mode] });
  const result = await page.eval(selector => {
    const button = document.querySelector(selector), style = getComputedStyle(document.body);
    return {
      mode: style.colorScheme,
      saved: localStorage.getItem('ac-theme'),
      pressed: button.getAttribute('aria-pressed'),
      focusable: !button.hidden && !button.disabled && button.tabIndex === 0,
      browser: document.querySelector('meta[name="theme-color"]').content === style.backgroundColor,
      fits: document.documentElement.scrollWidth <= innerWidth + 1,
    };
  }, toggle);
  assert.deepEqual(result, { mode, saved, pressed: String(mode === 'dark'), focusable: true, browser: true, fits: true });
}

async function ready(page, id) {
  await page.waitFor(id => document.documentElement.classList.contains('app-ready') &&
    document.body.dataset.page === id && !document.documentElement.dataset.xp &&
    document.documentElement.dataset.menu !== 'open', { args: [id] });
}

async function exercise(browser, url, width, height) {
  const mobile = width < 900;
  const page = await browser.newPage({ width, height, mobile, isolate: true, colorScheme: 'light',
    reducedMotion: true, init: ["localStorage.setItem('ac-motion','paused')"] });
  try {
    await useChessFixtures(page, 'success');
    await page.goto(url);
    await ready(page, 'home');
    await check(page, 'light', null);
    await page.setMedia({ colorScheme: 'dark', reducedMotion: true });
    await check(page, 'dark', null);
    await page.eval(() => document.querySelector('[data-motion-toggle]').focus());
    await page.press('Shift+Tab');
    assert.ok(await page.eval(sel => document.activeElement.matches(sel), toggle));
    await page.press('Enter');
    await check(page, 'light');
    await page.press('Space');
    await check(page, 'dark');
    await page.setMedia({ colorScheme: 'light', reducedMotion: true });
    await page.reload();
    await ready(page, 'home');
    let mode = 'dark';
    await check(page, mode);
    for (const { id } of destinations) {
      if (mobile) await page.click('[data-menu-toggle]');
      await page.click(`.site-nav [data-nav="${id}"]`);
      await ready(page, id);
      await check(page, mode);
      await page.click(toggle);
      mode = mode === 'dark' ? 'light' : 'dark';
      await check(page, mode);
    }
    assert.deepEqual(page.problems().exceptions, []);
    console.log(`${width}×${height} passed`);
  } finally {
    await page.close();
  }
}

const server = await createServer();
try {
  await withBrowser({ preset: 'nowebgl' }, async browser => {
    await exercise(browser, server.url, 390, 844);
    await exercise(browser, server.url, 1440, 900);
  });
} finally {
  await server.close();
}
