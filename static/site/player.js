// Play the page. The chapter boundaries come from the same layout that drives
// the scene, so a jump, a replay and ordinary scrolling share one timeline.
import { SCREENS_PER_SECOND } from './lerp.js';
export { SCREENS_PER_SECOND };
const MAX_WAIT = 8000;
const READING_MS = 2000;

// Exactly one stop on the first complete frame of a chapter. In particular
// the last print and the first frame of the dive share a scroll position.
export function landingBetween(list, from, to) {
  for (const chapter of list) {
    if (!chapter.name) continue;
    const y = Math.ceil(chapter.rest ?? chapter.end);
    if (from < y && to >= y) return y;
  }
  return null;
}

// Never charge a hidden tab, a cold GPU pipeline or a stalled compositor
// against the choreography. Keep fractional movement on high-refresh screens.
export function playbackDistance(elapsedMs, height) {
  return Math.min(Math.max(elapsedMs, 0), 1000 / 24) * SCREENS_PER_SECOND * height / 1000;
}

export function chapterAt(chapters, y) {
  // A seek to a fractional CSS pixel can land half a pixel short.
  let index = 0;
  while (index + 1 < chapters.length && chapters[index + 1].start <= y + .5) index++;
  const { start, end } = chapters[index];
  const progress = Math.max(0, Math.min(1, (y - start) / Math.max(1, end - start)));
  return { index, progress };
}

export function mountPlayer(main, { scope, motion, chapters, ready, chapterReady }) {
  const play = main.querySelector('[data-autoscroll]');
  if (!play) return;
  const hero = play.parentElement, next = play.nextSibling;
  const label = play.querySelector('[data-autoscroll-label]');
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const bands = [...main.querySelectorAll('[data-band]')];
  const names = bands.map(el => el.querySelector('.band-title a').textContent.trim());

  const player = document.createElement('div');
  player.hidden = true;
  player.dataset.player = '';
  player.className = 'page-player';
  player.setAttribute('role', 'group');
  player.setAttribute('aria-label', 'Page playback');
  player.innerHTML = `
    <button type="button" class="player-action" data-replay aria-label="Replay this chapter" title="Replay this chapter">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11a9 9 0 1 1 2.4 7M3 4v7h7"/></svg>
    </button>
    <div class="player-track">
      <p class="player-status" role="status" aria-atomic="true"><span></span> <b></b></p>
      <div class="player-chapters" role="group" aria-label="Play a chapter"></div>
    </div>
    <button type="button" class="player-action" data-close-player aria-label="Close player" title="Close player (Esc)">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M5 19 19 5"/></svg>
    </button>`;
  const track = player.querySelector('.player-chapters');
  const process = player.querySelector('.player-status span');
  const destination = player.querySelector('.player-status b');
  const replay = player.querySelector('[data-replay]');
  const close = player.querySelector('[data-close-player]');
  const frames = bands.map((el, i) => {
    const frame = document.createElement('button');
    frame.type = 'button';
    frame.dataset.chapter = el.dataset.band;
    const number = String(i + 1).padStart(2, '0');
    const shortName = el.dataset.band === 'photography' ? 'Photos' : names[i];
    frame.setAttribute('aria-label', 'Play chapter ' + number + ', ' + shortName);
    frame.title = names[i];
    frame.innerHTML = '<span></span><small></small>';
    frame.firstChild.textContent = shortName;
    frame.lastChild.textContent = number;
    track.append(frame);
    scope.on(frame, 'click', () => seek(i));
    return frame;
  });
  hero.before(player);

  let raf = 0, last = 0, carry = 0, index = -1, waiting = 0, ended = false;
  function setLabel() {
    const text = player.hidden ? 'Play the page' : raf ? 'Pause' : ended ? 'Replay page' : 'Resume';
    label.textContent = text;
    play.setAttribute('aria-pressed', String(!!raf));
    play.classList.toggle('is-playing', !!raf);
    if (player.hidden) play.removeAttribute('title');
    else play.title = text;
  }
  let reading = 0;
  function pause() {
    cancelAnimationFrame(raf);
    raf = last = waiting = reading = 0;
    player.removeAttribute('data-waiting');
    setLabel();
  }
  function exit() {
    if (player.hidden) return;
    const focused = player.contains(document.activeElement);
    player.hidden = true;
    main.removeAttribute('data-playing-page');
    hero.insertBefore(play, next);
    play.className = 'control hero-play';
    pause();
    // Keep the reader's place when closing several chapters below the cover.
    if (focused && !scope.disposed) (scrollY < innerHeight * .1 && !play.hidden ? play : main).focus({ preventScroll: true });
  }
  function sync() {
    if (player.hidden) return;
    const list = chapters();
    // The end of the contact sheet is also the first frame of the dive.
    // Leave the label on Photography while the viewer is reading it.
    const landing = reading ? list.findIndex(c => Math.ceil(c.rest ?? c.end) === scrollY) : -1;
    const { index: current, progress } = landing < 0 ? chapterAt(list, scrollY) : { index: landing, progress: 1 };
    const bottom = scrollY + innerHeight >= root.scrollHeight - 2;
    if (ended !== bottom) {
      ended = bottom;
      if (ended) pause();
      else setLabel();
    }
    if (current !== index) {
      index = current;
      frames.forEach((button, i) => {
        if (i === index) button.setAttribute('aria-current', 'step');
        else button.removeAttribute('aria-current');
        button.style.setProperty('--progress', i < index ? 1 : 0);
      });
    }
    frames[index].style.setProperty('--progress', progress.toFixed(3));
    const caption = waiting ? 'Preparing' : progress < 1 ? list[index].name : '';
    const title = ended ? 'End of reel' : names[index];
    if (process.textContent !== (caption || '')) process.textContent = caption || '';
    if (destination.textContent !== title) destination.textContent = title;
  }
  function step(t) {
    // A direct chapter jump can beat the background preparation of a later
    // effect. Hold only this playback, briefly, with every control still live.
    if (waiting) {
      if (t < waiting && !chapterReady(index)) {
        raf = requestAnimationFrame(step);
        return;
      }
      waiting = 0;
      player.removeAttribute('data-waiting');
      sync();
    }
    if (reading) {
      reading = Math.max(0, reading - Math.max(0, t - last));
      last = t;
      raf = requestAnimationFrame(step);
      return;
    }
    if (last) carry += playbackDistance(t - last, innerHeight);
    last = t;
    const px = Math.floor(carry);
    carry -= px;
    const stop = px ? landingBetween(chapters(), scrollY, scrollY + px) : null;
    if (stop != null) {
      scrollTo({ top: stop, behavior: 'instant' });
      // Count the scrollable gallery area toward its reading time.
      const chapter = chapters().find(c => Math.ceil(c.rest ?? c.end) === stop);
      const travel = (chapter?.room || 0) / (SCREENS_PER_SECOND * innerHeight);
      reading = chapter === chapters().at(-1) ? 3300 : Math.max(0, READING_MS - 1000 * travel);
    } else if (px) scrollBy({ top: px, behavior: 'instant' });
    if (scrollY + innerHeight >= root.scrollHeight - 2) { sync(); return; }
    raf = requestAnimationFrame(step);
  }
  function start(i) {
    cancelAnimationFrame(raf);
    last = carry = reading = 0;
    waiting = chapterReady && !chapterReady(i) ? performance.now() + MAX_WAIT : 0;
    player.toggleAttribute('data-waiting', !!waiting);
    raf = requestAnimationFrame(step);
    setLabel();
    sync();
  }
  function seek(i) {
    const top = i === 0 ? 0 : chapters()[i].start;
    scrollTo({ top, behavior: 'instant' });
    start(i);
  }
  function toggle() {
    if (player.hidden) {
      player.hidden = false;
      main.dataset.playingPage = '';
      // Keep the original button and keyboard focus throughout the tour.
      player.prepend(play);
      play.className = 'player-action player-toggle';
      play.focus({ preventScroll: true });
      seek(0);
    } else if (raf) {
      pause();
      sync();
    } else if (ended) seek(0);
    else start(index);
  }
  scope.on(play, 'click', toggle);
  scope.on(replay, 'click', () => seek(index));
  scope.on(close, 'click', exit);
  scope.on(window, 'scroll', sync, { passive: true });
  scope.on(window, 'resize', sync);
  scope.on(document, 'visibilitychange', () => { last = 0; });
  scope.on(track, 'keydown', e => {
    const i = frames.indexOf(e.target);
    const next = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: frames.length - 1 }[e.key];
    if (next == null) return;
    e.preventDefault();
    frames[(next + frames.length) % frames.length].focus({ preventScroll: true });
  });

  function interrupt() {
    if (raf) { pause(); sync(); }
  }
  // The first gesture outside the player gives control back to the visitor.
  // The dock stays available for resuming, including after viewing a print.
  scope.on(window, 'wheel', interrupt, { passive: true });
  for (const event of ['pointerdown', 'touchstart', 'focusin']) {
    scope.on(document, event, e => { if (!player.contains(e.target)) interrupt(); }, { passive: true });
  }
  scope.on(main, 'click', e => { if (e.target.closest('[data-lightbox-item]')) interrupt(); });
  scope.on(document, 'keydown', e => {
    if (player.hidden || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Escape' && !document.querySelector('dialog[open]') && !root.dataset.menu &&
        !main.querySelector('.band-algo.is-open') && !e.target.closest?.('.band-algo')) exit();
    else if (!player.contains(e.target) || ['PageDown', 'PageUp', 'Home', 'End', 'ArrowUp', 'ArrowDown'].includes(e.key)) interrupt();
  });

  function availability() {
    play.hidden = motion.paused || reduced.matches;
    play.disabled = !play.hidden && !ready();
    if (play.hidden || play.disabled) exit();
    if (player.hidden) label.textContent = play.disabled ? 'Preparing reel' : 'Play the page';
  }
  const changes = new MutationObserver(availability);
  changes.observe(root, { attributes: true, attributeFilter: ['class'] });
  scope.on(document, 'opening:ready', availability);
  scope.on(document, 'visuals:ready', availability);
  scope.on(reduced, 'change', availability);
  scope.add(motion.subscribe(availability));
  scope.add(() => {
    changes.disconnect();
    exit();
    player.remove();
  });
  availability();
}
