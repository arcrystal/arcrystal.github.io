// node tools/site/headwaters_check.mjs · local Chrome with H.264 playback and Node 22+
import assert from 'node:assert/strict';
import { launch } from './cdp.mjs';
import { createServer } from './serve.mjs';

const site = await createServer({ port: 0 });
const browser = await launch({ preset: 'nowebgl' });
try {
  const page = await browser.newPage({ width: 1280, height: 720, timeout: 25000 });
  const icon = '.ph[data-world="photography"]';
  const gallery = () => page.waitFor(() => document.querySelector('[data-page="photography"] .d-hero.is-in')
    && !document.querySelector('.headwaters') && !document.documentElement.dataset.xp);
  const home = async () => {
    await page.goto(site.url);
    await page.waitFor(() => document.documentElement.classList.contains('app-ready'));
  };
  const opened = () => page.waitFor(() => document.querySelector('.headwaters[open]') && document.body.dataset.page === 'photography');
  const requests = [];
  page.on('Network.requestWillBeSent', e => {
    if (e.request.url.includes('/static/headwaters/')) requests.push(e.request.url);
  });

  await page.goto(site.url + 'image%20portfolio/gallery.html');
  await gallery();
  await home();
  await page.setMedia({ reducedMotion: true });
  await page.click(icon);
  await gallery();
  await page.setMedia({ reducedMotion: false });
  await home();
  await page.click('.motion-toggle');
  await page.click(icon);
  await gallery();
  await page.click('.motion-toggle');
  assert.deepEqual(requests, [], 'No film assets on direct or reduced-motion visits');

  // Entering through either menu or reel always goes straight to the album.
  await home();
  await page.click(icon);
  await gallery();
  assert.deepEqual(requests, [], 'Reel opens the gallery without loading the movie');
  assert.equal(await page.eval(() => document.querySelector('[data-watch]').pathname), '/static/headwaters/flight.mp4');
  await page.click('[data-watch]');
  await opened();
  const beforeEscape = await page.eval(() => scrollY);
  await page.press('Escape');
  await page.waitFor(() => !document.querySelector('.headwaters'));
  assert.equal(await page.eval(() => scrollY), beforeEscape);
  await gallery();
  const onButton = () => page.eval(() => document.activeElement.matches('[data-watch]'));
  assert.ok(await onButton());
  await page.press('Enter');
  await opened();
  await page.click('.hw-skip');
  await gallery();
  await home();
  const before = requests.length;
  await page.click('.site-header [data-nav="photography"]');
  await gallery();
  assert.equal(requests.length, before);
  await page.click('[data-watch]');
  await opened();
  await page.eval(() => history.back());
  await page.waitFor(() => document.body.dataset.page === 'home' && !document.documentElement.dataset.xp);
  assert.equal(await page.eval(() => !!document.querySelector('video, .headwaters')), false);
  await page.eval(() => history.forward());
  await gallery();

  await home();
  await page.setBlockedUrls(['*/static/headwaters/flight.mp4*']);
  await page.click(icon);
  await gallery();
  await page.click('[data-watch]');
  await page.waitFor(() => performance.getEntriesByType('resource').some(e => e.name.includes('headwaters/flight')));
  await gallery();
  await page.setBlockedUrls([]);

  await home();
  await page.click(icon);
  await gallery();
  await page.click('[data-watch]');
  await page.waitFor(() => document.querySelector('.headwaters video')?.currentTime > .1);
  await page.click('.hw-play');
  assert.equal(await page.eval(() => document.querySelector('video').paused), true);
  await page.click('.hw-audio');
  assert.equal(await page.eval(() => document.querySelector('video').muted), false);
  await page.click('.hw-play');
  await page.eval(() => { document.querySelector('video').currentTime = 59.35; });
  await page.waitFor(() => document.querySelector('.headwaters[data-phase="reel"] canvas')?.width > 1000);
  await gallery();
  assert.ok(await onButton());
  assert.deepEqual(page.errors, []);
  console.log('Headwaters passed navigation, motion preferences, controls, history, missing media and the gallery reveal.');
} finally {
  await browser.close();
  await site.close();
}
