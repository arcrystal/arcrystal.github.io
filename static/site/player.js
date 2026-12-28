// Play the page. The chapter boundaries come from the same layout that drives
// the scene, so a jump, a replay and ordinary scrolling share one timeline.
import { SCREENS_PER_SECOND } from './lerp.js';
export { SCREENS_PER_SECOND };
const MAX_WAIT = 8000;
const SHOT_WAIT = 30000;
const READING_MS = 2000;

// Exactly one stop on the first complete frame of a chapter. In particular
// the last print and the first frame of the dive share a scroll position.
export function landingBetween(list, from, to) {
  for (const chapter of list) {
    if (chapter.rest == null) continue;
    const y = Math.ceil(chapter.rest);
    if (from < y && to >= y) return y;
  }
  return null;
}

// A timed shot starts at its first frame, even if the gallery's reading
// stop ended a little way uphill. A single step can cross the shared edge.
export function timedEntryBetween(list, from, to) {
  if (to <= from) return -1;
  return list.findIndex(c => c.seconds && from <= Math.ceil(c.start) && to > Math.round(c.start));
}

// Never charge a hidden tab, a cold GPU pipeline or a stalled compositor
// against the choreography. Keep fractional movement on high-refresh screens.
export function playbackDistance(elapsedMs, height, chapter) {
  const speed = chapter?.seconds ? (chapter.end - chapter.start) / chapter.seconds : SCREENS_PER_SECOND * height;
  return Math.min(Math.max(elapsedMs, 0), 1000 / 24) * speed / 1000;
}

export function chapterAt(chapters, y) {
  // A seek to a fractional CSS pixel can land half a pixel short.
  let index = 0;
  while (index + 1 < chapters.length && chapters[index + 1].start <= y + .5) index++;
  const { start, end } = chapters[index];
  const progress = Math.max(0, Math.min(1, (y - start) / Math.max(1, end - start)));
  return { index, progress };
}

export function mountPlayer(main, { scope, motion, chapters, ready, layoutReady, chapterReady }) {
  const play = main.querySelector('[data-autoscroll]');
  if (!play) return;
  const hero = play.parentElement, next = play.nextSibling;
  const label = play.querySelector('[data-autoscroll-label]');
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const bands = [...main.querySelectorAll('[data-band]')];
  const plots = main.querySelectorAll('.plot-title');
  const names = bands.map((el, i) => el.querySelector('.band-title a')?.textContent.trim()
    || el.getAttribute('aria-label') || plots[i]?.textContent.trim() || el.dataset.band);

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
      <p class="player-status" role="status" aria-atomic="true"></p>
      <div class="player-chapters" role="group" aria-label="Play a chapter"></div>
    </div>
    <button type="button" class="player-action" data-close-player aria-label="Close player" title="Close player (Esc)">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M5 19 19 5"/></svg>
    </button>`;
  const track = player.querySelector('.player-chapters');
  const status = player.querySelector('.player-status');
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
  main.prepend(player);

  let raf = 0, last = 0, carry = 0, index = -1, waiting = null, ended = false;
  function setLabel() {
    const text = player.hidden ? 'Play the page' : raf ? 'Pause' : ended ? 'Replay page' : 'Resume';
    label.textContent = text;
    play.setAttribute('aria-pressed', String(!!raf));
    play.classList.toggle('is-playing', !!raf);
    if (player.hidden) play.removeAttribute('title');
    else play.title = text;
  }
  let reading = 0, pendingSeek = null;
  function pause() {
    cancelAnimationFrame(raf);
    raf = last = reading = 0;
    waiting = null;
    pendingSeek = null;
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
    const landing = reading ? list.findIndex(c => Math.ceil(c.rest) === scrollY) : -1;
    const { index: current, progress } = pendingSeek != null ? { index: pendingSeek, progress: 0 } :
      landing < 0 ? chapterAt(list, scrollY) : { index: landing, progress: 1 };
    const bottom = pendingSeek == null && scrollY + innerHeight >= root.scrollHeight - 2;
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
    const title = ended ? 'End of page' : waiting ? 'Preparing ' + names[index] : names[index];
    if (status.textContent !== title) status.textContent = title;
  }
  function step(t) {
    // A chapter chosen during the opening may not have a scroll position
    // yet. Resolve its start only after the real spacers are in the page.
    if (pendingSeek != null) {
      if (layoutReady()) seek(pendingSeek);
      else raf = requestAnimationFrame(step);
      return;
    }
    // Both chapter jumps and automatic arrivals can beat preparation.
    // Only the player waits. Scroll, pause and chapter controls stay live.
    if (waiting) {
      // A timed chapter must release its hold before we continue without
      // the shot. Otherwise a late reply could appear halfway through it.
      const expired = waiting.hiddenAt == null && t >= waiting.until;
      if ((!expired || waiting.timed) && !chapterReady(index, expired)) {
        raf = requestAnimationFrame(step);
        return;
      }
      waiting = null;
      player.removeAttribute('data-waiting');
      sync();
    }
    if (reading) {
      reading = Math.max(0, reading - Math.max(0, t - last));
      last = t;
      raf = requestAnimationFrame(step);
      return;
    }
    const list = chapters();
    if (last) {
      // The reading stop at a shared boundary still names the previous
      // chapter. Read the current track from its actual scroll position.
      const track = list[chapterAt(list, scrollY).index];
      carry += playbackDistance(t - last, innerHeight, scrollY < track.end ? track : null);
    }
    last = t;
    const px = Math.floor(carry);
    carry -= px;
    const stop = px ? landingBetween(list, scrollY, scrollY + px) : null;
    if (stop != null) {
      scrollTo({ top: stop, behavior: 'instant' });
      // Count the scrollable gallery area toward its reading time.
      const chapter = list.find(c => Math.ceil(c.rest) === stop);
      const travel = (chapter?.room || 0) / (SCREENS_PER_SECOND * innerHeight);
      reading = chapter === list.at(-1) ? 3300 : Math.max(0, READING_MS - 1000 * travel);
    } else if (px) {
      const entry = timedEntryBetween(list, scrollY, scrollY + px);
      if (entry >= 0 && chapterReady && !chapterReady(entry)) {
        seek(entry);
        return;
      }
      scrollBy({ top: px, behavior: 'instant' });
    }
    if (scrollY + innerHeight >= root.scrollHeight - 2) { sync(); return; }
    raf = requestAnimationFrame(step);
  }
  function start(i) {
    cancelAnimationFrame(raf);
    last = carry = reading = 0;
    // For the dive, wait for either the printed frame or the static
    // fallback. Expiring this wait mid-shot could skip both plumes.
    waiting = null;
    if (pendingSeek != null || (chapterReady && !chapterReady(i))) {
      const timed = pendingSeek == null && !!chapters()[i]?.seconds;
      const now = performance.now();
      waiting = { timed, until: now + (timed ? SHOT_WAIT : MAX_WAIT), hiddenAt: timed && document.hidden ? now : null };
    }
    player.toggleAttribute('data-waiting', !!waiting);
    raf = requestAnimationFrame(step);
    setLabel();
    sync();
  }
  function seek(i) {
    pendingSeek = i > 0 && !layoutReady() ? i : null;
    if (pendingSeek == null) {
      const c = chapters()[i];
      const top = i === 0 ? 0 : c.seconds ? Math.round(c.start) : c.start;
      scrollTo({ top, behavior: 'instant' });
    }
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
  scope.on(document, 'visibilitychange', () => {
    last = 0;
    if (!waiting?.timed) return;
    // Preparation yields to animation frames. Time away from the tab
    // cannot tell us whether the renderer has really stopped responding.
    const now = performance.now();
    if (document.hidden) waiting.hiddenAt = now;
    else if (waiting.hiddenAt != null) {
      waiting.until += now - waiting.hiddenAt;
      waiting.hiddenAt = null;
    }
  });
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
    const text = play.disabled ? 'Preparing' : 'Play the page';
    if (player.hidden && label.textContent !== text) label.textContent = text;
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
  // A canvas can use the fraction of a pixel not yet scrolled by the
  // browser. Return null when the visitor is driving the page.
  return () => raf && !waiting && !reading ? carry : null;
}
