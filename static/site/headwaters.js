// The optical path from the homepage reel through the SLR to the darkroom.
// Loaded by expand.js only on an intentional visit. Navigation can commit as
// soon as the studio fills the viewport, independently of the film's duration.
import { scope, clamp, smooth, lerp } from './lib/util.js';
import { contactPrint } from './contact-print.js';

const media = '/static/headwaters/';
const enterTime = 3.08;
const markup = `
  <div class="hw-room"></div>
  <canvas aria-hidden="true"></canvas>
  <img class="hw-body" alt="" width="2400" height="1560">
  <div class="hw-screen">
    <video playsinline muted preload="auto" aria-label="Headwaters. A one-minute flight from Mount Fuji through Sōunkyō, Hà Giang, Ninh Bình, Los Cuernos and the Torres to Perito Moreno. Original instrumental music."></video>
    <div class="hw-glass"></div>
  </div>
  <div class="hw-controls">
    <button class="hw-play" aria-label="Pause film" hidden>
      <svg viewBox="0 0 20 20" aria-hidden="true"><path class="hw-pause" d="M5 3h3v14H5zm7 0h3v14h-3z"/><path class="hw-resume" d="M5 3v14l12-7z"/></svg>
    </button>
    <button class="hw-audio" aria-label="Turn sound on">
      <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2 7h4l5-4v14l-5-4H2z"/>
      <g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">
        <path class="hw-off" d="M14 8l4 4m0-4l-4 4"/><path class="hw-on" d="M14 7q3 3 0 6m2-9q6 6 0 12"/>
      </g></svg>
    </button>
    <button class="hw-skip" autofocus>Skip to gallery <span aria-hidden="true">→</span></button>
  </div>`;

export function enter(origin, motion) {
  const sc = scope();
  const dialog = document.createElement('dialog');
  dialog.className = 'headwaters';
  dialog.setAttribute('aria-label', 'Headwaters — Photography');
  dialog.innerHTML = markup;
  const get = s => dialog.querySelector(s);
  const camera = get('img'), video = get('video'), screen = get('.hw-screen');
  const room = get('.hw-room'), glass = get('.hw-glass'), controls = get('.hw-controls');
  const play = get('.hw-play'), audio = get('.hw-audio');
  const prints = new Image();
  let cover, finish;
  const covered = new Promise(resolve => { cover = resolve; });
  const finished = new Promise(resolve => { finish = resolve; });
  let mounted = false, exposed = false, timer, raf, draw, lastTick;
  let w, h, filmWidth;
  const measure = () => {
    w = dialog.clientWidth;
    h = dialog.clientHeight;
    // Preserve the landscape composition on a phone. Limit the centre crop
    // and keep the same framing through both optical handoffs.
    filmWidth = Math.min(Math.max(w, h * 16 / 9), w * 1.33, h * 2.1);
    screen.style.width = filmWidth + 'px';
  };
  function expose() {
    if (!mounted || exposed) return;
    exposed = true;
    document.dispatchEvent(new CustomEvent('xp:reveal'));
  }
  function close(cancelled = false) {
    if (sc.disposed) return;
    sc.dispose();
    clearTimeout(timer);
    cancelAnimationFrame(raf);
    draw = null;
    get('canvas').width = 0;
    video.pause();
    video.removeAttribute('src');
    video.load();
    dialog.close();
    dialog.remove();
    cover();
    if (!cancelled) {
      expose();
      if (mounted) document.querySelector('main[data-page="photography"] h1')?.focus({ preventScroll: true });
    }
    finish();
  }
  const skip = () => close();
  const cancel = () => close(true);
  function reveal() {
    mounted = true;
    if (sc.disposed) expose();
    return finished;
  }
  // A failed or stalled asset must never block access to the photographs.
  function watchdog() {
    clearTimeout(timer);
    timer = setTimeout(skip, 10000);
  }
  function animate(fn) {
    let elapsed = 0;
    lastTick = null;
    const step = t => {
      if (sc.disposed) return;
      if (lastTick != null && !document.hidden) elapsed += (t - lastTick) / 1000;
      lastTick = t;
      try {
        if (fn(elapsed)) raf = requestAnimationFrame(step);
      } catch (err) {
        console.warn('Opening the gallery.', err);
        skip();
      }
    };
    raf = requestAnimationFrame(step);
  }

  function rewind() {
    clearTimeout(timer);
    play.hidden = audio.hidden = true;
    dialog.dataset.phase = 'reel';
    if (!draw) return skip();
    animate(t => {
      const { scale, opacity, feed } = draw(t, w, h, filmWidth);
      screen.style.transform = 'scale(' + scale + ') translate(-50%,-50%)';
      screen.style.opacity = opacity;
      if (t > 4.6) expose();
      room.style.opacity = 1 - smooth(feed * 1.19);
      room.style.filter = 'brightness(' + lerp(.26, 1, smooth(t / 1.6)) + ')';
      controls.style.opacity = 1 - smooth(feed * 2);
      if (t >= 7.05) return skip();
      return true;
    });
  }
  function resume() {
    watchdog();
    video.play().catch(err => {
      if (sc.disposed || err.name === 'AbortError') return;
      // A browser may require a second, explicit play gesture.
      if (err.name !== 'NotAllowedError') return skip();
      clearTimeout(timer);
      showPlayback();
    });
  }
  function showPlayback() {
    const paused = video.paused;
    dialog.classList.toggle('hw-still', paused);
    play.setAttribute('aria-label', paused ? 'Play film' : 'Pause film');
    if (paused) clearTimeout(timer);
  }
  function fly() {
    dialog.dataset.phase = 'flight';
    camera.remove();
    glass.remove();
    screen.style.transform = 'translate(-50%,-50%)';
    play.hidden = false;
    resume();
    prints.src = media + 'prints.webp';
    prints.decode().then(() => {
      if (!sc.disposed) draw = contactPrint(get('canvas'), prints);
    }).catch(() => {}); // The flight is still playable without its print.
  }

  function throughFinder(t) {
    const lift = 1 - Math.pow(1 - clamp(t / 1.05), 3);
    const push = smooth((t - .82) / (enterTime - .82));
    const light = smooth(t / .52);
    room.style.opacity = light;
    room.style.filter = 'brightness(' + (1 - .74 * smooth((push - .45) / .55)) + ')';
    if (light === 1) cover();
    // Blender's 2400 × 1560 plate has the finder at (1200,495).
    // Both layers share that pivot, including during a viewport rotation.
    const body = Math.min(.97 * w, 1.37 * h);
    const width = body * (.12 + .88 * lift) * Math.pow(filmWidth / (body * 350 / 2400), push);
    const x = lerp(origin.x, w / 2, lift) - w / 2;
    const y = lerp(origin.y, h / 2, lift) - h / 2 - (1 - push) * body * .119 * lift;
    const angle = -13 * (1 - lift) + (1 - push) * 1.7;
    const centre = `translate(${x}px,${y}px) rotate(${angle}deg)`;
    camera.style.transform = centre + ` scale(${width / 2400}) translate(-1200px,-495px)`;
    camera.style.opacity = light * (1 - smooth((push - .82) / .17));
    const scale = width * 350 / 2400 / filmWidth;
    screen.style.transform = centre + ` scale(${scale},${scale * lerp(1.15, 1, push)}) translate(-50%,-50%)`;
    screen.style.borderRadius = (5.5 * (1 - push)) + '%';
    screen.style.opacity = smooth((t - .26) / 1.1);
    glass.style.opacity = 1 - smooth((push - .35) / .62);
    if (t >= enterTime) return fly();
    return true;
  }

  document.body.append(dialog);
  dialog.dataset.phase = 'camera';
  dialog.showModal();
  measure();
  sc.on(window, 'resize', measure);
  sc.on(window, 'pagehide', skip);
  let resumeOnReturn = false;
  sc.on(document, 'visibilitychange', () => {
    lastTick = null;
    if (document.hidden) {
      resumeOnReturn = !video.paused && !video.ended;
      if (resumeOnReturn) video.pause();
    } else if (resumeOnReturn) {
      resumeOnReturn = false;
      resume();
    }
  });
  sc.on(dialog, 'cancel', e => { e.preventDefault(); skip(); });
  sc.on(get('.hw-skip'), 'click', skip);
  sc.on(play, 'click', () => video.paused ? resume() : video.pause());
  sc.on(audio, 'click', () => {
    video.muted = !video.muted;
    dialog.classList.toggle('hw-audible', !video.muted);
    audio.setAttribute('aria-label', video.muted ? 'Turn sound on' : 'Turn sound off');
  });
  sc.on(video, 'error', skip);
  sc.on(video, 'ended', rewind);
  sc.on(video, 'pause', showPlayback);
  sc.on(video, 'playing', () => { clearTimeout(timer); showPlayback(); });
  sc.on(video, 'waiting', () => { if (!video.paused) watchdog(); });
  sc.add(motion.subscribe(paused => { if (paused) skip(); }));
  sc.on(matchMedia('(prefers-reduced-motion: reduce)'), 'change', e => { if (e.matches) skip(); });
  watchdog();
  camera.fetchPriority = 'high';
  camera.src = media + 'reflex.webp';
  video.poster = media + 'finder.webp';
  video.src = media + 'flight.mp4';
  camera.decode().then(() => {
    if (sc.disposed) return;
    clearTimeout(timer);
    animate(throughFinder);
  }, skip);
  return { covered, finished, reveal, skip, cancel };
}
