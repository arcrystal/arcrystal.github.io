// Each plot on the cover previews a destination. Below, one band
// per destination in its own style. The scene draws each band's world behind it and a seam where two styles meet. With
// motion on, each seam has a stretch of page of its own (its hold): the seam fills the screen and
// stays put while the scroll plays its transit, then lets go of the next band. Each band has one piece that shows
// something true (the transit sketch, a pulsar, the start line and a week on skis, the 48, the prints, the
// board), and arrives as it scrolls in.
//
// Per frame this reads scrollY and writes only the header's ink (when the band under it changes)
// and the cover's state; everything else is measured on resize.
import { mountTrain } from './train.js';
import { createCover, sectionCaption } from './cover.js';
import { galleryLayout, fitCaption, printEdges } from './mountain-print.js';
import { onTick, clamp } from './lib/util.js';
import { approach, smoothstep, seamAt, HOLD, HELD, holdAt, holdFor, easeFor, cosmosScrollFollower, darkroomScrollFollower, racingScrollFollower, ORDER_SECONDS, ORDER_SCENE, transitP } from './lerp.js';
import { headerLight, trackLight } from './scene/header-light.js';
import { NOVAE } from './scene/dew-config.js';
import { scienceInk } from './scene/science-ink.js';
import { getScene, STYLE_ID } from './scene/scene.js';
import { skyline } from './skyline.js';
import { summitFrame } from './scene/glsl/folio.js';
import { passage } from './scene/order/mount.js';
import { CROSSING } from './scene/order/passage.js';
import { mountPlayer } from './player.js';
import { mountSims } from './sims.js';
import { scotchPreview } from './previews.js';
import { createLightbox } from '/image%20portfolio/page/lightbox.js';
import { printOpacity } from './scene/afterimage-plan.js';

export function mount(main, ctx) {
  const { scope, motion } = ctx;
  const root = document.documentElement;
  const header = document.getElementById('site-header');
  const hero = main.querySelector('[data-home-hero]');
  const windows = [...main.querySelectorAll('.ph')];
  const marks = hero.querySelectorAll('.reel-marks i');
  const bands = [...main.querySelectorAll('.band')];
  const cover = createCover(hero, bands[0], header, scope);
  mountTrain(bands[0],scope,motion,cover.moveTrain);
  const apis = [];

  // The last airborne sheet and the first paper print share a pose.
  // Measure once, before the camera moves, including direct seeks.
  const reel = main.querySelector('[data-reel]');
  const archive = reel.closest('.band');
  const frames = [...reel.querySelectorAll('.dr-print')];
  const aspects = frames.map(frame => {
    const img = frame.querySelector('img');
    return +img.getAttribute('width') / +img.getAttribute('height');
  });
  const journey = passage(archive, frames, scope);
  createLightbox(main, scope);
  const caption = archive.querySelector('.band-head');
  let paperWidth, paperHeight, paperTop, paperLayout;
  function placePrints(width, height) {
    // Allow the copy to take its natural height at larger type settings.
    // Share those exact targets with the film and the following ink pour.
    if (paperWidth !== width || paperHeight !== height) {
      archive.classList.add('has-prints');
      const top = Math.min(...galleryLayout(width, height, aspects).map(s => s.rect[1]));
      archive.style.setProperty('--print-top', top + 'px');
    }
    const bottom = headH + caption.offsetHeight;
    if (width === paperWidth && height === paperHeight && bottom === paperTop) return;
    paperWidth = width; paperHeight = height; paperTop = bottom;
    const sheetHeight = Math.max(height, bottom + (width < height ? 222 : 150));
    const layout = fitCaption(galleryLayout(width, height, aspects), sheetHeight, bottom)
      .map(item => ({ ...item, rect: printEdges(item.rect) }));
    paperLayout = layout;
    journey.measure(layout);
    archive.style.setProperty('--print-height', sheetHeight + 'px');
    frames.forEach((frame, i) => {
      const {rect:[x,y,w,h],tilt} = layout[i];
      frame.style.setProperty('--edge', Math.max(2, Math.min(5, Math.min(w,h)*.034)) + 'px');
      Object.assign(frame.style, { left:x+'px', top:y+'px', width:w+'px', height:h+'px', rotate:tilt+'rad' });
    });
  }

  // ---- layout, measured on resize -------------------------------------------------------------
  let vw = 1, vh = 1, heroTop = 0, heroH = 0, headH = 64, sections = [];
  let chapterTimes;
  const coarse = matchMedia('(pointer: coarse)');
  const racingReduced = matchMedia('(prefers-reduced-motion: reduce)');
  const telescope = main.querySelector('.sx-band-sim');
  const stage = telescope?.querySelector('.sx-pulsar-stage');
  const scienceBand = main.querySelector('.band--science');
  const scienceTitle = scienceBand?.querySelector('.band-title a');
  const bridge = main.querySelector('.ab-plate');
  const trip = bridge?.querySelector('.ab-trip');
  const sketch = bridge?.querySelector('.ab-sketch');
  let windowLight = 0, skyCopy, riverBox;
  // The optional stop control takes some of the margin below the bridge.
  // Keep the shoreline in place for the departure into Science.
  function sizeBridge(h) {
    if (!cover.enabled || !trip?.isConnected) {
      bands[0].style.removeProperty('--trip-room');
      return;
    }
    const stacked = matchMedia('(max-width:849px) and (orientation:portrait)').matches;
    const gap = parseFloat(getComputedStyle(trip.parentElement).rowGap) || 0;
    const height = trip.getBoundingClientRect().height;
    const room = stacked ? Math.floor(height) : Math.round((height+gap)/2);
    bands[0].style.setProperty('--trip-room',Math.min(room,Math.round(h*.12))+'px');
  }
  function riverLight(top) {
    const box = riverBox;
    if (!box || !bridge) return;
    // The river runs along y=455 in the engraved 1000 × 600 bridge.
    // Travel is in screen heights so the train and water leave together
    // even though the two devices give the vortex different clocks.
    const travel = Math.max(0, HOLD.leadIn - top / vh);
    const light = smoothstep(travel / .188);
    if (windowLight !== light) {
      windowLight = light;
      if (light) bridge.style.setProperty('--window-light', light.toFixed(4));
      else bridge.style.removeProperty('--window-light');
      bridge.classList.toggle('on-river',light===1);
    }
    if (travel>2.4) return;
    return [box[0], sections[0].top - frameY + box[1] + box[3]*455/600, box[2], travel];
  }
  let starBox, shine, instrumentY = 0, scienceTop = 0, typeSamples;
  function lightScience(P, rest) {
    // The sky releases before the heading clears the masthead. Let the
    // scrolling page catch up without moving the star a second time.
    const offset = P == null ? 0 : Math.min(0, frameY - rest) * smoothstep((P-.88)/.18);
    if (telescope && offset !== instrumentY) {
      instrumentY = offset;
      telescope.style.translate = offset ? '0 ' + offset + 'px' : '';
    }
    // The live field and the first supernova share one point and one
    // clock. A seek can skip the entire explosion in either direction.
    const gravity = P != null && racingHold ? transitP(racingHold.target) : -.2;
    const first = (vw < 700 ? NOVAE.tall : NOVAE.wide)[0];
    const burst = gravity >= first;
    const state = !burst ? null : racingHold.y > 0 ? 'burst' : 'past';
    if (scienceBand && scienceBand.getAttribute('data-nova') !== state) {
      if (state) {
        scienceBand.dataset.nova = state;
        const panel = scienceBand.querySelector('.band-algo');
        if (panel?.hidePopover && panel.matches(':popover-open')) panel.hidePopover();
        if (panel?.classList.contains('is-open')) {
          panel.classList.remove('is-open');
          scienceBand.querySelector('[data-band-info]').setAttribute('aria-expanded','false');
        }
      } else scienceBand.removeAttribute('data-nova');
    }
    if (telescope) telescope.collapse = clamp((gravity+.2)/(first+.2));
    const flying = P != null && (P < 1.19999 || burst);
    if (telescope && telescope.inFlight !== flying) {
      telescope.inFlight = flying;
      telescope.inert = flying;
      telescope.toggleAttribute('data-flying',flying);
      telescope.syncPulsar?.();
    }
    if (!scienceTitle) return;
    const start = vw < 700 ? 1.106 : 1.014;
    const pos = P > 1.014 && P < 1.196 ? (126-152*clamp((P-start)/(1.196-start))).toFixed(1)+'%' : null;
    if (shine === pos) return;
    shine = pos;
    scienceTitle.classList.toggle('is-lit', pos !== null);
    if (pos === null) scienceTitle.style.removeProperty('--shine');
    else scienceTitle.style.setProperty('--shine', pos);
  }
  // The holds (lerp.js HOLD): screens of scroll during which a seam's transit plays with the seam
  // held full screen. They are sized on a steady screen height, so a phone's toolbar sliding in and
  // out doesn't move the page.
  const holds = new Map();   // band index → its hold, just above it
  let holdVh = 0, holdVw = 0;
  // The text a darkroom's motes leave clear (glsl/darkroom.js drKeep): a band's heading, its contents'
  // box (overflow and all), from the screen's left and the band's top.
  const range = document.createRange();
  const textBox = (el, r) => {
    if (!el) return null;
    range.selectNodeContents(el);
    const t = range.getBoundingClientRect();
    return t.width > 0 && t.height > 0 ? [t.left, t.top - r.top, t.width, t.height] : null;
  };
  // Where a band's top is on screen: a held band waits at the top (higher by its shift) through its
  // hold, then scrolls on with the page.
  const bandTop = s => {
    const k = s.stick, up = k?.shift || 0;
    return !k ? s.top - frameY : frameY < k.top + up ? k.top - frameY : Math.min(-up, k.top + k.span - up - frameY);
  };
  // Advance the camera once per tick. The header, caption, artwork and
  // live prints all read that same sample, even as a wheel step settles.
  let photoHold, racingHold, scienceHold, inkHold, playerCarry, inkResize;
  function holdState(hold, dt) {
    if (hold.sy !== frameY || dt !== undefined) {
      // During playback take the exact distance, including fractions of
      // a pixel, and keep the manual wheel filter on that same sample.
      const carry = hold.follow || hold.passage ? playerCarry?.() : null;
      const { y, p } = holdAt(frameY + (carry ?? 0), hold.top, hold.h, vh, hold.leadIn, hold.leadOut);
      // WebKit can truncate a fractional chapter jump to the preceding
      // CSS pixel. Leave the gallery clickable and start the live game
      // even when the endpoint lies between two reachable coordinates.
      const edge = hold.passage ? 1 / Math.max(1, hold.h) : 0;
      const raw = hold.follow ? hold.follow(p, carry == null ? dt : 0) : p <= edge ? 0 : p >= 1 - edge ? 1 : p;
      hold.y = y;
      if (hold.raw !== raw) hold.target = hold.ease(raw);
      hold.raw = raw;
      hold.sy = frameY;
    }
    return hold;
  }
  const keepAt = s => s?.keep ? [s.keep[0], s.keep[1] + bandTop(s), s.keep[2], s.keep[3]] : undefined;
  function skyAt(s) {
    if (!skyCopy || !s || s.style !== 'cosmos') return;
    const top = s.hold ? Math.max(scienceTop, bandTop(s)) : bandTop(s);
    // The falloff behind the text extends at most 82px.
    // Leave the whole sky untouched throughout the fast part of the turn.
    if (top + skyCopy[1] >= vh+82) return;
    const rect = (r, dy) => [r[0], r[1]+dy, r[2], r[3]];
    return { copy: rect(skyCopy, top), star: rect(starBox, top+instrumentY), ink:typeSamples };
  }
  // (A seam's darkroom is the Photography band's, above or below it: its heading's box.)
  const darkKeep = (a, c) => keepAt(c.style === 'darkroom' ? c : a.style === 'darkroom' ? a : null);
  let headerY;
  // Read each palette on appearance changes, never during the scroll.
  const labels = {};
  function sampleInks() {
    for (const b of bands) labels[b.dataset.style] = getComputedStyle(b).color;
    typeSamples = undefined;
    headerY = undefined;
  }
  sampleInks();
  scope.on(document, 'themechange', sampleInks);
  function measure() {
    // The bands and fixed canvas both fit the page's content box. On systems
    // with a reserved scrollbar gutter this can be narrower than clientWidth
    // on the root element.
    // A resize changes all preceding spacers. Remember the last camera
    // sample before the browser can clamp scrollY to the new page height.
    const passageIndex = sections.findIndex(s => s.hold?.passage);
    const resized = vw !== main.clientWidth || vh !== innerHeight;
    const resume = resized ? inkResize?.progress ?? inkHold?.raw : null;
    const opening = resized && cover.enabled && chapterTimes?.[0];
    const progress = opening && (scrollY-opening.start)/(opening.end-opening.start);
    vw = main.clientWidth; vh = innerHeight; headH = header?.offsetHeight || 64;
    main.classList.toggle('large-type', parseFloat(getComputedStyle(root).fontSize) > 21);
    placePrints(vw, vh);
    const resizeHolds = !holdVh || vw !== holdVw || !coarse.matches || Math.abs(vh - holdVh) > 140;
    if (resizeHolds) { holdVh = vh; holdVw = vw; }
    const pin = coarse.matches || vw < 700 ? HOLD.pinTouch : HOLD.pin;
    cover.size(holdVh, pin === HOLD.pinTouch);
    sizeBridge(holdVh);
    // Allow some ordinary travel while all twelve links are still live.
    // Size this before reading scrollY so scroll anchoring during a
    // rotation cannot displace the first frame of the ink pour.
    const sheetRoom = Math.round(holdVh * (pin === HOLD.pinTouch ? .34 : .23));
    const sheetWrap = archive.closest('.seam-wrap');
    if (sheetWrap && sheetWrap.style.getPropertyValue('--sheet-room') !== sheetRoom + 'px')
      sheetWrap.style.setProperty('--sheet-room', sheetRoom + 'px');
    // Some transitions take longer (lerp.js HOLD.by: the vortex into Science).
    holds.forEach(el => {
      // Racing's hold is wrapped with its band (setHolds): the band, held on screen, is its last screen.
      const wrapped = el.parentElement?.classList.contains('seam-wrap');
      const screens = (wrapped ? 0 : 1) + pin * holdFor(el.dataset.to, pin).pin;
      const h = `${Math.round(holdVh * screens)}px`;
      if (el.style.height !== h) el.style.height = h;
    });
    const sy = scrollY;
    const hr = hero.getBoundingClientRect();
    heroTop = hr.top + sy; heroH = hr.height;
    sections = bands.map((b, i) => {
      const r = b.getBoundingClientRect();
      if (stage && b.dataset.style === 'cosmos') {
        const box = stage.getBoundingClientRect();
        starBox = [box.x, box.y - r.y - instrumentY, box.width, box.height];
        const head = b.querySelector('.band-head').getBoundingClientRect();
        skyCopy = [head.left, head.top-r.top, head.width, head.height];
        // On a short screen allow the last line to come into view first.
        scienceTop = Math.min(headH + 12, Math.floor(vh - 12 - (head.bottom-r.top)));
        if (holds.has(i) && b.style.getPropertyValue('--science-top') !== scienceTop + 'px')
          b.style.setProperty('--science-top', scienceTop + 'px');
        typeSamples = undefined;
      }
      // Chess's board, drawn by the scene (scene/board3d.js): its box, from the band's top.
      const bw = b.querySelector('.pv-board-wrap'), bwr = bw?.getBoundingClientRect();
      const boardBox = bwr ? [bwr.left, bwr.top - r.top, bwr.width, bwr.height] : null;
      const hold = holds.get(i), hr = hold?.getBoundingClientRect();
      const keep = textBox(b.querySelector('.band-head'), r);
      const wrap = hold?.parentElement?.classList.contains('seam-wrap') ? hold.parentElement : null;
      if (wrap) {
        // Racing: the band sticks at the top of the screen through the hold, under the transition, and
        // scrolls on once it ends. The hold runs from the wrapper's top for the spacer's height plus a
        // screen, so the transition ends exactly as the band lets go; the band's place is where it then is.
        const wt = wrap.getBoundingClientRect().top + sy;
        const card = b.querySelector('.r-band-race, .pv-board-wrap'), cr = card?.getBoundingClientRect();
        // Chess's board is built by its transition where the tile shows it: its card's own box (its
        // rectangle is a little larger: the card is turned) and its turn. On a screen too short to show
        // the board with the band's top at the top, the band is held higher (--held-shift), and its hold
        // is that much longer, so it lets go as the transition ends.
        const board = card?.classList.contains('pv-board-wrap');
        const box = !cr ? null : board
          ? [cr.left + (cr.width - card.offsetWidth) / 2, cr.top - r.top + (cr.height - card.offsetHeight) / 2, card.offsetWidth, card.offsetHeight, parseFloat(getComputedStyle(card).paddingLeft) || 0, (parseFloat(getComputedStyle(card).rotate) || 0) * Math.PI / 180]
          : [cr.left, cr.top - r.top, cr.width, cr.height, parseFloat(getComputedStyle(card).borderTopLeftRadius) || 24, 0];
        const shift = board ? Math.round(Math.max(0, Math.min(box[1] + box[3] + 28 - vh, box[1] - headH - 12))) : 0;
        if (b.style.getPropertyValue('--held-shift') !== `${shift}px`) b.style.setProperty('--held-shift', `${shift}px`);
        const span = hold.offsetHeight + shift;
        const room = b === archive ? sheetRoom : 0;
        return { el: b, id: b.dataset.band, style: b.dataset.style, top: wt + span - shift, h: b.offsetHeight, seam: 0,
          hold: { top: wt, h: span + vh }, stick: { top: wt, span: span + room, shift, room }, card: box, board: boardBox, keep };
      }
      const race = b.querySelector('.r-band-race')?.getBoundingClientRect();
      const raceBox = race ? [race.left, race.top-r.top, race.width, race.height, 0, 0] : null;
      const top = b === scienceBand && hr ? hr.bottom : r.top;
      return { el: b, id: b.dataset.band, style: b.dataset.style, top: top + sy, h: r.height, seam: 0,
        hold: hr ? { top: hr.top + sy, h: hr.height } : null, board: boardBox, card: raceBox, keep };
    });
    const drawing = sketch?.getBoundingClientRect();
    riverBox = drawing?.width && drawing.height
      ? [drawing.left, drawing.top + sy - sections[0].top - cover.shift, drawing.width, drawing.height] : null;
    // Use the spacer's stable phone height for both ends of the opening.
    // Only the drawing area should change when the address bar retracts.
    const coverVh = cover.enabled ? holdVh : vh;
    cover.measure(sections[0], hr, coverVh, sy);
    scienceHold = sections.find(s => s.style === 'cosmos')?.hold;
    if (scienceHold) scienceHold.follow = cosmosScrollFollower(pin);
    photoHold = sections.find(s => s.el === archive)?.hold;
    if (photoHold) photoHold.follow = darkroomScrollFollower(pin);
    headerY = undefined;
    // Keep the Chess link's click mask aligned with the live board during the hold.
    const chessHeld = sections.find(s => s.stick && s.board && s.style === 'ink');
    inkHold = chessHeld?.hold;
    if (!inkHold) inkResize = undefined;
    getScene()?.setInkBoard?.(chessHeld
      ? [chessHeld.board[0], chessHeld.board[1] - chessHeld.stick.shift, chessHeld.board[2], chessHeld.board[3]]
      : null);
    // Racing's card during its hold: the transition's fragments stream into it (scene/transit.js).
    const held = sections.find(s => s.stick && s.card && s.style === 'glass');
    racingHold = held?.hold;
    if (racingHold) racingHold.follow = racingScrollFollower(pin);
    if (held) document.dispatchEvent(new CustomEvent('dew:card', { detail: held.card.slice(0, 4) }));
    // Without a hold (motion paused), each seam straddles the boundary on the band below it: tall
    // enough to read, never more than most of the shorter band beside it.
    sections.forEach((s, i) => {
      const a = sections[i - 1];
      if (s.hold) {
        const { leadIn, leadOut } = holdFor(s.style, pin);
        Object.assign(s.hold, { leadIn, leadOut, ease: easeFor(s.style, pin), passage: s.style === 'ink' });
      }
      s.seam = a && a.style !== s.style && !s.hold ? Math.min(vh * 0.85, 820, 0.9 * Math.min(a.h, s.h)) : 0;
    });
    // Keep the player on the same scroll coordinates as the renderer, including
    // the lead-in before each sticky region and the final camera lift on Chess.
    chapterTimes = sections.map(({ hold, top, stick }, i) => {
      if (!hold) {
        const start = i ? sections[i - 1].top : heroTop + Math.max(0, heroH - coverVh);
        return { start, end: top, rest: !i && cover.enabled ? top : undefined };
      }
      const end = hold.top + hold.h - vh + hold.leadOut * vh;
      // The glass and the sky finish in the lower part of the viewport.
      // Read the live illustration when the heading reaches the masthead.
      return { start: hold.top - hold.leadIn * vh, end,
        rest: Math.max(end, top - headH - 12), room: stick?.room || 0, seconds: hold.passage ? ORDER_SECONDS : undefined };
    });
    if (resizeHolds && progress > 0 && progress < 1) {
      const {start, end} = chapterTimes[0];
      scrollTo({top:start+progress*(end-start), behavior:'instant'});
    } else if (resume > 0 && resume < 1 && sections[passageIndex]?.hold?.passage) {
      const { start, end } = chapterTimes[passageIndex];
      // WebKit truncates scrollTo to a reachable pixel. Carry the original
      // fraction through a series of resizes so a rotation back to the first
      // layout restores the exact frame. Normal scroll still samples scrollY.
      const top = Math.round(start + resume * (end - start));
      inkResize = { top, progress: resume };
      scrollTo({ top, behavior: 'instant' });
    }
  }
  measure();
  // Sizing the holds can change the observed main element's height. Apply
  // the new layout on the next frame, outside the observer delivery cycle.
  let measureFrame = 0;
  const scheduleMeasure = () => {
    if (measureFrame) return;
    measureFrame = requestAnimationFrame(() => { measureFrame = 0; measure(); });
  };
  const ro = new ResizeObserver(scheduleMeasure);
  ro.observe(main);
  ro.observe(caption);
  if (stage) ro.observe(stage);
  if (telescope) ro.observe(telescope);
  // Font and container changes can resize the landing target independently of the viewport.
  const boardCard = main.querySelector('.band--chess .pv-board-wrap');
  if (boardCard) ro.observe(boardCard);
  ro.observe(main.querySelector('.r-band-race'));
  for (const band of bands) ro.observe(band.querySelector('.band-inner') || band);
  scope.add(() => { ro.disconnect(); cancelAnimationFrame(measureFrame); });
  scope.on(window, 'resize', scheduleMeasure);
  scope.on(coarse, 'change', scheduleMeasure);
  scope.on(document.fonts, 'loadingdone', scheduleMeasure);
  scope.on(document, 'visuals:ready', measure);

  // Native Tab skips an inert subtree. Its wrapper stands in for it until
  // the same frame that reveals the chapter can focus its first control.
  function holdFocus(band, hidden) {
    if (band.inert === hidden) return;
    const wrap = band.parentElement;
    band.inert = hidden;
    if (hidden) {
      wrap.tabIndex = 0;
      wrap.setAttribute('role', 'group');
      wrap.setAttribute('aria-labelledby', band.getAttribute('aria-labelledby'));
    } else {
      if (wrap.matches(':focus-visible')) band.querySelector('[data-band-info]')?.focus({ preventScroll: true });
      wrap.removeAttribute('tabindex');
      wrap.removeAttribute('role');
      wrap.removeAttribute('aria-labelledby');
    }
  }
  let tabbing = false;
  scope.on(document, 'keydown', e => {
    if (e.key !== 'Tab') return;
    tabbing = true;
    setTimeout(() => { tabbing = false; }, 0);
  });
  scope.on(main, 'focusin', e => {
    // Native Tab can centre a summit control while the ridge is still
    // translated, then leave it below the viewport as the ridge settles.
    // Land once on entry. Let the browser follow focus within a tall band.
    const ridge = tabbing && e.target.closest('.band--outdoors');
    if (ridge && !ridge.contains(e.relatedTarget)) {
      const i = bands.indexOf(ridge);
      if (sections[i]?.hold && scrollY < chapterTimes[i].rest)
        scrollTo({ top: Math.ceil(chapterTimes[i].rest), behavior: 'instant' });
      return;
    }
    const wrap = e.target.closest('.seam-wrap');
    if (!wrap || (!tabbing && !wrap.matches(':focus-visible'))) return;
    // Shift+Tab can land on a print from beyond the sticky region. The
    // browser's default centring would put it under the next transition.
    const i = bands.indexOf(wrap.firstElementChild);
    if (!sections[i]?.stick) return;
    const rest = Math.ceil(chapterTimes[i].rest);
    if (e.target === wrap || !wrap.contains(e.relatedTarget) || scrollY < rest || bands[i] === archive)
      scrollTo({ top: rest, behavior: 'instant' });
  });

  for (const frame of frames) {
    const img = frame.querySelector('img');
    const missing = () => frame.classList.add('missing-print');
    if (img.complete && !img.naturalWidth) missing();
    scope.on(img, 'error', missing);
  }
  // Hit test the links themselves, including the printed captions.
  let world=-1;
  function preview(k) {
    world=k;
    windows.forEach((tile,i) => tile.classList.toggle('is-on',i===k));
    marks.forEach((mark,i) => mark.classList.toggle('is-on',i===k));
  }
  windows.forEach((tile,k) => {
    scope.on(tile,'pointerenter',e=>{ if(e.pointerType!=='touch') preview(k); });
    scope.on(tile,'focus',()=>{ if(tile.matches(':focus-visible')) preview(k); });
    scope.on(tile,'pointerleave',e=>{ if(e.pointerType!=='touch' && !tile.matches(':focus-visible')) preview(-1); });
    scope.on(tile,'blur',()=>{ if(world===k) preview(-1); });
    scope.on(tile,'click',e=>{
      if ((e.pointerType==='touch' || coarse.matches && e.detail) && world!==k && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        preview(k);
      }
    });
  });
  scope.on(document,'keydown',e=>{ if(e.key==='Escape') preview(-1); });
  scope.on(document,'pointerdown',e=>{ if(!e.target.closest('.ph')) preview(-1); });

  // ---- the bands arrive as they scroll in ----------------------------------------------------------
  // When each arrived: its world's sheen sweeps across once (ARRIVE_MS).
  const arrived = new Map();
  const ARRIVE_MS = 1600;
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(entries => entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('is-in'); arrived.set(e.target, performance.now()); io.unobserve(e.target); }
    }), { rootMargin: '0px 0px -18% 0px' });
    bands.forEach(b => io.observe(b));
    scope.add(() => io.disconnect());
  } else bands.forEach(b => b.classList.add('is-in'));

  // ---- each band's information panel ----------------------------------------------------------------
  // A native popover (popovertarget) where supported; elsewhere a click toggles it, and a click
  // outside or Escape closes it.
  if (!('popover' in HTMLElement.prototype)) {
    const close = () => main.querySelectorAll('.band-algo.is-open').forEach(p => {
      p.classList.remove('is-open');
      main.querySelector(`[popovertarget="${p.id}"]`)?.setAttribute('aria-expanded', 'false');
    });
    main.querySelectorAll('[data-band-info]').forEach(b => {
      const panel = main.querySelector(`#${b.getAttribute('popovertarget')}`);
      b.setAttribute('aria-expanded', 'false');
      scope.on(b, 'click', e => {
        e.stopPropagation();
        const open = !panel.classList.contains('is-open');
        close();
        panel.classList.toggle('is-open', open);
        b.setAttribute('aria-expanded', String(open));
      });
    });
    scope.on(document, 'click', e => { if (!e.target.closest?.('.band-algo')) close(); });
    scope.on(document, 'keydown', e => { if (e.key === 'Escape') close(); });
  }

  // ---- each band's piece -------------------------------------------------------------------------
  const pieceCtx = { scope, motion };
  main.querySelectorAll('[data-skyline]').forEach(el => apis.push(skyline(el, pieceCtx)));
  let prepareFigure;

  // One demonstration clock positions the SVG and the live board. The
  // initial set belongs to the ink flight until the sand has settled.
  const board = main.querySelector('.band--chess [data-pv="chess"]');
  const chessView = board && scotchPreview(board, { scope, motion });
  if (chessView) apis.push(chessView);

  // ---- header ink: the ink of whatever passes under it ---------------------------------------------
  let headInk, headStyle, wetEdge = false, exposure, tone, scienceShade = null, dawnShade = 0, studioShade = 0;
  function headerInk(sy) {
    const y = sy + headH / 2;
    let onCover = true, light;
    let style = 'house', filterOverhead = false, shade = null, dawn = 0, studio = 0;
    for (let i = 0; i < sections.length; i++) {
      const s = sections[i], next = sections[i + 1];
      // If the water context is lost, the prints still have their
      // reading spacer. The still seam can cross the masthead there.
      const room = next?.seam ? s.stick?.room || 0 : 0;
      if (y >= s.top && y < s.top + s.h + room) {
        onCover = false;
        style = s.style;
        if (style === 'cosmos') {
          shade = 100;
          // Gravity already owns the full sky during the lead-in.
          if (racingHold?.raw > 0) {
            const sky = headerLight('glass',transitP(racingHold.target),root.dataset.theme==='dark',coarse.matches || vw<700);
            if (sky.strength >= .005) { light = sky; shade = null; style = 'glass'; }
          }
        }
        // On the still layout the paper can reach the navigation before
        // the band itself. Follow its painted edge through the header.
        if (next?.style === 'ink' && next.seam) {
          const top = next.top - sy;
          const edge = top + (seamAt(top / vh) - .5) * next.seam;
          const distance = edge - headH / 2;
          if (distance <= 0) {
            style = 'ink';
            studio = smoothstep(1 + distance / (headH + 32));
          } else if (distance < headH + 32) {
            filterOverhead = true;
            dawn = smoothstep(1 - distance / (headH + 32));
          }
        }
        // The river rises into the navigation before the bridge has
        // fully scrolled out of a short or narrow viewport.
        if (next?.style === 'cosmos' && next.hold &&
            sy > next.hold.top - next.hold.leadIn * vh) {
          const P = transitP(holdState(next.hold).target);
          const river = headerLight('cosmos', P, root.dataset.theme === 'dark', coarse.matches || vw < 700);
          if (river.strength >= .005) {
            style = 'cosmos';
            light = river;
          } else shade = 0;
        }
        break;
      }
      // In a hold, the world that has more of the screen.
      if (s.hold && y >= s.hold.top && y < s.hold.top + s.hold.h) {
        onCover = false;
        const P = transitP(holdState(s.hold).target);
        style = s.style;
        light = headerLight(style, P, root.dataset.theme === 'dark', coarse.matches || vw < 700);
        if (light?.strength < .005) {
          // In the clear, use the real ink of the section beneath the header.
          if (P < .5) {
            if (style === 'cosmos') shade = 0;
            style = sections[i-1].style;
          }
          if (style === 'cosmos') shade = 100;
          light = null;
        }
        break;
      }
    }
    // The prints lift through the gallery and its spacer before Chess
    // reaches the header. Expose the letters on the camera's clock.
    if (style !== 'ink' && inkHold?.raw > 0 && inkHold.raw < 1) {
      const water = headerLight('ink', transitP(inkHold.target), root.dataset.theme === 'dark', coarse.matches || vw < 700);
      if (water.strength >= .005) { onCover = false; light = water; style = 'ink'; }
    }
    // The running track, where its band is on screen: the oval in its measured box (trackFrame).
    const race = sections.find(s => s.style === 'glass' && s.card);
    const hills = race && sections.find(s => s.style === 'folio' && s.hold)?.hold;
    // Its lanes come away on Outdoors' clock, which starts while Racing's band is still here.
    const easel = hills && sy > hills.top - hills.leadIn * vh ? transitP(holdState(hills).target) : null;
    if (race && !(coarse.matches || vw < 700) && sy > race.top && (easel == null ? style === 'glass' : easel < -.035)) {
      const middle = race.top - sy + race.card[1] + race.card[3] / 2, half = .236 * race.card[2], night = root.dataset.theme === 'dark';
      const strength = trackLight(middle - half, middle + half, headH, easel, night);
      if (strength > Math.max(.005, light?.strength ?? 0)) light = { shade: light?.shade ?? (night ? 1 : 0), strength };
    }
    const stillInk = filterOverhead && dawn > .45 ? ctx.styles?.styles?.[style]?.colors.ink ?? labels[style] : labels[style];
    const pale = light?.shade > .5;
    const ink = onCover ? null : light ? (pale ? '#fffdf6' : '#091d29') : stillInk;
    const tint = light ? Math.round(light.shade * 100) : null;
    if (tone !== tint) {
      tone = tint;
      if (tone == null) header?.style.removeProperty('--local-tone');
      else header?.style.setProperty('--local-tone', tone + '%');
    }
    const amount = light ? Math.round(light.strength * 100) : 0;
    if (amount !== exposure) {
      exposure = amount;
      if (amount) header?.style.setProperty('--local-light', String(amount / 100));
      else header?.style.removeProperty('--local-light');
    }
    if (studio !== studioShade) {
      studioShade = studio;
      if (studio) header?.style.setProperty('--studio', studio.toFixed(3));
      else header?.style.removeProperty('--studio');
      header?.toggleAttribute('data-studio', studio > 0);
    }
    if (dawn !== dawnShade) {
      dawnShade = dawn;
      if (dawn) header?.style.setProperty('--dawn', dawn.toFixed(3));
      else header?.style.removeProperty('--dawn');
    }
    if(filterOverhead!==wetEdge){
      wetEdge=filterOverhead;header?.toggleAttribute('data-wet-filter',wetEdge);
    }
    if (shade !== scienceShade) {
      scienceShade = shade;
      header?.toggleAttribute('data-science-paper', shade != null && shade < 55);
      header?.toggleAttribute('data-cosmos', shade != null && shade >= 55);
      if (shade == null) header?.style.removeProperty('--storm-shade');
      else header?.style.setProperty('--storm-shade', `${shade}%`);
    }
    if (ink === headInk && style === headStyle) return;
    headInk = ink;
    headStyle = style;
    if (light) header?.setAttribute('data-exposure', pale ? 'shade' : 'sun');
    else header?.removeAttribute('data-exposure');
    header?.toggleAttribute('data-safelight', style === 'darkroom');
    header?.toggleAttribute('data-glacier', style === 'glass');
    header?.toggleAttribute('data-passage', style === 'ink');
    if (ink) header?.style.setProperty('--l-ink', ink); else header?.style.removeProperty('--l-ink');
  }
  scope.add(() => {
    header?.style.removeProperty('--l-ink');
    header?.style.removeProperty('--dawn');
    header?.style.removeProperty('--studio');
    header?.removeAttribute('data-studio');
    header?.removeAttribute('data-wet-filter');
    header?.removeAttribute('data-safelight');
    header?.removeAttribute('data-glacier');
    header?.removeAttribute('data-passage');
    header?.style.removeProperty('--local-light');
    header?.style.removeProperty('--local-tone');
    header?.removeAttribute('data-exposure');
    header?.removeAttribute('data-cosmos');
    header?.removeAttribute('data-science-paper');
    header?.style.removeProperty('--storm-shade');
  });

  // ---- the scene: the opening plot, each band's world and the seams ------------------------------
  const scene = getScene();
  // One window for the incoming terrain, the reading interval and the
  // opening of Photography. Only a change of selection can start a pan.
  const summit = main.querySelector('[data-skyline-band] select');
  const glass = new Float32Array(4);
  let framing, selected, mapW, mapH, panFrom, panStart;
  function frameGlass() {
    const name = summit?.value;
    if (!name) return;
    const resized = mapW !== vw || mapH !== vh;
    if (resized || selected !== name) {
      panFrom = resized ? null : glass.slice(2);
      panStart = performance.now();
      framing = summitFrame(name, vw, vh);
      mapW = vw; mapH = vh; selected = name;
      glass[0] = framing[0]; glass[1] = framing[1];
    }
    // Rejoin the original projection during the walk out, before the
    // same cell sends its light through the first ridge of Photography.
    const leave = photoHold ? smoothstep((transitP(photoHold.target) + .18) / .05) : 0;
    const pan = panFrom && !motion.paused && !racingReduced.matches
      ? smoothstep((performance.now() - panStart) / 540) : 1;
    for (let i = 2; i < 4; i++) {
      const shift = pan === 1 ? framing[i] : panFrom[i-2] + pan * (framing[i] - panFrom[i-2]);
      glass[i] = shift * (1 - leave);
    }
  }
  let frameY = scrollY, vel = 0;
  function frame(dt) {
    // The hero host runs first. Read before any style writes and let all
    // subsequent hosts use this same sample, even while the page is moving.
    const lastY = frameY, nextY = scrollY;
    // On rotation WebKit can send a clamped scroll before resize. Keep
    // the last valid ink sample for measure() instead of interpreting
    // the shorter page's scroll offset against the old spacers.
    if (nextY !== lastY && inkHold?.raw > 0 && inkHold.raw < 1 &&
        (vh !== innerHeight || vw !== main.clientWidth)) return;
    frameY = nextY;
    if (inkResize && frameY !== inkResize.top) inkResize = undefined;
    vel = approach(vel, (frameY - lastY) / Math.max(dt, 1 / 120) / Math.max(vh, 1), dt, 0.12);
    const before = photoHold?.raw, raceBefore = racingHold?.raw, skyBefore = scienceHold?.raw, inkBefore = inkHold?.raw;
    if (scienceHold) holdState(scienceHold, dt);
    if (photoHold) holdState(photoHold, dt);
    if (racingHold) holdState(racingHold, dt);
    if (inkHold) holdState(inkHold, dt);
    frameGlass();
    if (frameY !== headerY || photoHold?.raw !== before || racingHold?.raw !== raceBefore ||
        scienceHold?.raw !== skyBefore || inkHold?.raw !== inkBefore) {
      headerInk(frameY);
      headerY = frameY;
    }
  }
  let entry, plotState, paperState;
  if (scene) {
    // The printed sheet and its fold.
    scope.add(scene.add({
      update(dt) {
        frame(dt);
        entry = cover.frame(frameY, vh, dt, playerCarry?.(), scene.openingStarting(), scene.riverReady());
        if (entry) {
          if (plotState?.opening !== entry)
            plotState = { region:[0,0,vw,vh], mode:7, a:0, hover:-1, e:0, opening:entry };
          return plotState;
        }
        if (cover.enabled) return null;
        const y = heroTop - frameY;
        if (y + heroH <= 0 || y >= vh) return null;
        const region = paperState?.region;
        if (!region || region[1] !== y || region[2] !== vw || region[3] !== heroH)
          paperState = { region: [0, y, vw, heroH], mode: 7, a: 0 };
        return paperState;
      },
    }));
    // Each band's world.
    bands.forEach((b, i) => scope.add(scene.add({
      update() {
        const s = sections[i];
        if (!s) return null;
        if (i === 0 && entry) {
          // A direct reverse seek can skip the frames where the outgoing
          // chapter normally clears its header mask.
          if (s.edge !== null) {
            s.edge = null;
            b.style.removeProperty('--band-edge');
          }
          return null;
        }
        // Until its release the vortex renders the entire live sky, including
        // underneath the incoming text. Avoid shading that region twice.
        if (s.style === 'cosmos' && s.hold &&
            frameY < s.hold.top + s.hold.h - vh * (1 - HOLD.by.cosmos.leadOut)) return null;
        // Once the first pulse starts, Racing draws this same sky over
        // the full viewport, including behind the departing star.
        if (s.style === 'cosmos' && sections[i+1]?.style === 'glass' && sections[i+1].hold &&
            holdState(sections[i+1].hold).raw > 0) return null;
        // The seams above and below draw their halves of the band, so the band leaves them out.
        const cutTop = s.seam / 2, cutBot = (sections[i + 1]?.seam ?? 0) / 2;   // 0 beside a hold
        let y = s.top - frameY + cutTop;
        const h = s.h - cutTop - cutBot;
        if (s.hold) {
          // The reader can travel through part of the gallery before the
          // first drip. Hold its backdrop through the actual crossing plus
          // the maximum lag of the small wheel-step filter in order/mount.
          const dive = sections[i + 1]?.hold;
          if (b === archive && y < 0 && dive?.passage &&
              holdState(dive).target * ORDER_SCENE.duration < CROSSING + .5) y = 0;
          if (s.board && holdState(s.hold).target > .89) y = bandTop(s);
        }
        if (s.style === 'folio' || s.style === 'glass' || s.style === 'house' || s.style === 'ink') {
          // Fade the outgoing tile's lettering under the fixed navigation.
          // The map, paper and track keep drawing on the canvas below it.
          const edge = (s.board || sections[i + 1]?.hold) && y < headH + 24 && y > -h ? Math.round(headH - y) : null;
          if (s.edge !== edge) {
            s.edge = edge;
            if (edge === null) b.style.removeProperty('--band-edge');
            else b.style.setProperty('--band-edge', edge + 'px');
          }
        }
        // (Chess's board is made a screen and a half before it shows, so the tile gives way off screen; its
        // region then draws nothing.)
        const ahead = s.board && chessView ? vh * 1.5 : 0;
        if (h <= 0 || y + h <= -ahead || y >= vh + ahead) return null;
        const at = arrived.get(b);
        const e = at && !motion.paused ? clamp((performance.now() - at) / ARRIVE_MS) : 0;
        const st = { region: [0, y, vw, h], mode: 0, a: STYLE_ID[s.style] ?? 0, vel: clamp(vel, -3, 3), e: e < 1 ? e : 0, keep: keepAt(s) };
        if (b === archive && inkHold?.raw > 0 && inkHold.raw < 1) {
          // The departing seam already draws the darkroom at the top.
          // Leave the full region in place for the dust's coordinates.
          const edge = photoHold?.raw === 1 && photoHold.y <= 0 ? Math.max(y, photoHold.y + vh) : y;
          const bottom = Math.min(y + h, journey.backdropBottom(inkHold.target, vh));
          st.clip = [0, edge, vw, Math.max(0, bottom - edge)];
        }
        if (i===0) st.print=cover.pendingPrint();
        if (s.style === 'cosmos') st.sky = skyAt(s);
        if (s.style === 'folio') {
          st.glass = glass;
          st.e = 0;  // the ridge light itself is the arrival
        }
        // The track remains attached to its tile after the held finale has scrolled away.
        if (s.style === 'glass' && s.card && !motion.paused && !racingReduced.matches) {
          st.card = [s.card[0], s.card[1] + s.top - frameY, s.card[2], s.card[3]];
        }
        // Chess's board: drawn by the scene where the tile's box is, once it can be (the tile then gives way).
        // (Where the band is: through its hold it waits on the screen, held higher by its shift, as its seam
        // has it.)
        if (s.board && chessView) {
          chessView.setGL(scene.boardDrawn());
          const bandY = bandTop(s);
          st.board = { rect: [s.board[0], s.board[1] + bandY, s.board[2], s.board[3]], pos: chessView.position() };
        }
        return st;
      },
    })));
    // A seam where two styles meet. In a hold: the whole screen, scrolling in with the page, held
    // while p (the transit's progress) runs 0 → 1, then scrolling away. Without one: a band of the
    // screen straddling the boundary, drawn over both, h where the boundary is on screen (0 at the
    // top, 1 at the bottom); the seam leans with it.
    bands.forEach((b, i) => {
      if (i === 0) return;
      scope.add(scene.add({
        update(dt) {
          const a = sections[i - 1], c = sections[i];
          if (!a || !c) return null;
          if (c.hold) {
            const { y, raw, target: p } = holdState(c.hold);
            // The track detaches before its tile leaves. Clear the text while
            // the lanes coast to a stop so the short phone layout stays legible.
            const lift = c.style === 'folio' && a.card && raw > 0;
            const travel = lift ? (frameY - c.hold.top) / vh + c.hold.leadIn : 0;
            if (c.style === 'folio') {
              const opacity = 1 - smoothstep(travel / (vw < 900 ? .112 : .28));
              if (opacity !== a.departure) {
                a.departure = opacity;
                a.el.style.opacity = opacity === 1 ? '' : String(opacity);
                a.el.style.pointerEvents = opacity === 0 ? 'none' : '';
              }
            }
            if (c.style === 'folio') {
              const away = sections[i+1]?.hold;
              const leave = away ? holdState(away).raw : 0;
              // Let the skyline rise into the remaining light. Measuring
              // and translating different boxes keeps the scroll span fixed.
              const P = transitP(p);
              const rise = Math.min(vh, Math.max(0, chapterTimes[i].rest - frameY)) * (vw < 900 ? .32 : .48);
              if (rise !== c.rise) {
                c.rise = rise;
                c.el.style.setProperty('--ridge-rise', -rise.toFixed(2) + 'px');
              }
              const print = smoothstep((P-1.138)/.06);
              if (print !== c.print) {
                c.print = print;
                c.el.style.setProperty('--ridge-ink', print.toFixed(3));
              }
              const glint = smoothstep((P-1.15)/.05) * (1-smoothstep(leave/.12));
              if (glint !== c.glint) {
                c.glint = glint;
                c.el.style.setProperty('--peak-light', glint.toFixed(3));
              }
            }
            let river;
            if (c.style === 'cosmos') {
              lightScience(transitP(p), chapterTimes[i].rest);
              // Let About land before creating a second WebGL context.
              // The bridge still gives the live field time to warm up.
              if (!c.warm && telescope && frameY >= a.top + .1*vh && raw < 1) {
                c.warm = true;
                prepareFigure?.(telescope);
              }
              river = riverLight(c.hold.top - frameY);
            }
            if (c.stick) {
              // A band that surfaces in place (Racing, Photography, Chess): its content comes as its transition
              // ends (--surface, site.css), wherever the page is (so it is there after a jump past it).
              const [s0, ds] = HELD[c.style], sf = clamp((transitP(p) - s0) / ds);
              if (c.surface !== sf) {
                if (sf > 0 && !(c.surface > 0)) c.el.dispatchEvent(new CustomEvent('band:surface'));
                // (Whole, or no longer whole: Chess's game starts on the first and is set back on the second.)
                if (sf >= 1 || c.surface >= 1) c.el.dispatchEvent(new CustomEvent(sf >= 1 ? 'band:surfaced' : 'band:unsurfaced'));
                c.surface = sf;
                c.el.style.setProperty('--surface', sf.toFixed(3));
                c.el.classList.toggle('is-surfacing', sf > 0 && sf < 1);
                c.el.classList.toggle('is-held', sf <= 0);
                holdFocus(c.el, sf < 1);
              }
              if (c.el === archive) {
                const paperY = bandTop(c);
                const remain = smoothstep(1 + paperY / (.163 * vh));
                const shown = printOpacity(transitP(p));
                if (c.printed !== shown) {
                  c.printed = shown;
                  archive.style.setProperty('--printed', shown.toFixed(3));
                  reel.inert = shown < 1;
                }
                if (c.remain !== remain) {
                  c.remain = remain;
                  archive.style.setProperty('--print-title', remain.toFixed(3));
                  archive.style.setProperty('--print-info', smoothstep(1 + paperY / 28).toFixed(3));
                }
              }
            }
            if (c.hold.passage) {
              // A jump past either end must release the canvases immediately.
              // Start loading as Photography approaches even before the first drop.
              if (y < 5 * vh && raw < 1) journey.prepare();
              if (raw === 0 || raw === 1) {
                journey.hide();
                const label = captions.get(i);
                if (label) hideCaption(label, true);
                return null;
              }
              const [x, top, width, height] = c.board;
              journey.draw(p, vw, vh, [x, top + bandTop(c), width, height],
                main.hasAttribute('data-playing-page') ? 0 : dt);
            }
            // A fast seek can skip the last active frame of a transition.
            const label = captions.get(i);
            if (label && c.hold.passage) hideCaption(label, raw <= 0 || raw >= 1);
            if (y + vh <= 0 || y >= vh) return null;
            // (A held band's pictures are decoded while its transition plays, not as it surfaces.)
            if (c.stick && !c.warm) { c.warm = true; [...c.el.querySelectorAll('img')].slice(0, c.el === archive ? frames.length : 6).forEach(img => img.decode?.().catch(() => {})); }
            const cap = captions.get(i);
            if (cap && Math.abs(cap.p - raw) > 0.002) {
              cap.p = raw;
              cap.el.style.setProperty('--p', (c.hold.passage ? p : raw).toFixed(3));
              if (c.hold.passage) cap.el.style.setProperty('--caption-alpha', (1 - smoothstep((p * ORDER_SCENE.duration - ORDER_SCENE.impact + 1.12) / .84)).toFixed(3));
              if (c.style === 'cosmos') {
                // Leave the first reflections on the river unobstructed,
                // then clear the caption before the Science heading rises.
                const visible = smoothstep((raw - .18) / .09) * smoothstep((c.top - frameY - vh) / (.26 * vh));
                cap.el.style.setProperty('--caption-alpha', visible.toFixed(3));
              }
            }
            if (c.hold.passage) return null;
            // Science enters the cleared foot while the vortex still fills the screen.
            // Keep drawing the full clearing curve behind it until the transition finishes.
            const science = c.style === 'cosmos' || c.style === 'glass';
            let card = [0, y, vw, vh], cardR, cardRot = 0;
            if (lift) {
              // Match both position and scroll speed at the handoff. Measure
              // from the start of the hold, including on a reverse seek.
              const coast = .075 * (1 - Math.exp(-travel / .075));
              const top = a.top - c.hold.top + (c.hold.leadIn - coast) * vh;
              card = [a.card[0], a.card[1] + top, a.card[2], a.card[3]];
            }
            if (c.stick) {
              // The caption goes as the band begins to surface (Racing's shader crystallizes its card
              // from the ice a little before).
              if (cap) hideCaption(cap, transitP(p) > HELD[c.style][0] - 0.06);
              const bandY = bandTop(c);
              if (c.card) { card = [c.card[0], c.card[1] + bandY, c.card[2], c.card[3]]; cardR = c.card[4]; cardRot = c.card[5]; }
            } else if (science && cap) hideCaption(cap, c.top - frameY < vh);
            // Sample the settled type once, ahead of the flash. The renderer
            // keeps the same dust on a reverse seek, even far past the band.
            const openSky = c.style === 'glass' && raw > 0;
            if (openSky && transitP(p) < NOVAE.spent && typeSamples === undefined)
              typeSamples = scienceInk(a.el, scienceTop);
            const clipY = (lift || openSky) && y > 0 ? 0 : science && raw < 1 ? Math.max(0, y) : y;
            // Drawn on the whole screen as if held; the strip's place on screen (clip) reveals it.
            return { region: [0, 0, vw, vh], clip: [0, clipY, vw, vh], card, cardR, cardRot, mode: 6, a: STYLE_ID[a.style] ?? 0, b: STYLE_ID[c.style] ?? 0,
              glass: c.style === 'folio' || a.style === 'folio' ? glass : null,
              river, sky: skyAt(c.style === 'cosmos' ? c : a),
              pulsar: c.style === 'cosmos' && starBox ? {
                box: [starBox[0], starBox[1]+c.top-Math.max(frameY, chapterTimes[i].rest), starBox[2], starBox[3]],
                view: telescope.pulsar,
              } : null,
              archive: c.el === archive ? archive : null,
              paperLayout: c.el === archive ? paperLayout : null,
              p, h: 1 - p, vel: clamp(vel, -3, 3), keep: darkKeep(a, c) };
          }
          if (!c.seam) return null;
          const S = c.seam;
          const by = c.top - frameY;
          const y = by - S / 2;
          if (y + S <= 0 || y >= vh) return null;
          return { region: [0, y, vw, S], card: [0, y, vw, S], mode: 6, a: STYLE_ID[a.style] ?? 0, b: STYLE_ID[c.style] ?? 0,
            sky: skyAt(c.style === 'cosmos' ? c : a),
            h: clamp(by / vh), vel: clamp(vel, -3, 3), keep: darkKeep(a, c) };
        },
      }));
    });
  } else {
    scope.add(onTick(frame));
  }

  // The opening can already be playing when the other chapters finish compiling.
  const fallback = () => !scene || root.classList.contains('no-gl');
  function syncHolds() {
    const active = !fallback() && !root.classList.contains('motion-paused') && !racingReduced.matches;
    // Before the chapter spacers are installed, Science can be inside
    // the preview margin at the exact instant the city lands. Creating
    // its WebGL context would wait on the entire WebKit compile queue.
    if (!prepareFigure && (fallback() || root.classList.contains('gl') || !scene.openingStarting() && !scene.openingReady()))
      prepareFigure = mountSims(main, pieceCtx);
    if (scene) cover.useSurface(scene.openingSurface());
    setHolds(active && root.classList.contains('gl'), active && (scene.openingReady() || scene.openingStarting()));
  }
  // Show the destination and scroll progress at the foot of each hold.
  const captions = new Map();   // band index → { el, p, hidden }
  function hideCaption(cap, hidden) {
    if (cap.hidden === hidden) return;
    cap.hidden = hidden;
    cap.el.style.visibility = hidden ? 'hidden' : '';
  }
  function setHolds(on, flight = false) {
    if (!on) journey.hide();
    const same = on === (holds.size > 0);
    if (same && cover.enabled === flight) return;
    // The initial anchor is the cover. Compensating for the new spacer at
    // scroll zero would jump straight over it. Preserve a visible band on
    // pause or recovery further down the page.
    // Chess changes height when unpinned. Keep the footer in view when
    // visitors reach Contact, even if part of the board is still visible.
    const contact = document.getElementById('contact');
    const atEnd = scrollY + vh >= document.documentElement.scrollHeight - 2;
    // Native anchors leave the previous band's last few pixels below the
    // header. Keep the band the visitor is reading in the middle of the
    // screen, including when they scrolled before WebGL became available.
    const anchor = contact && (atEnd || contact.getBoundingClientRect().top < vh / 2)
      ? contact : bands.find(b => b.getBoundingClientRect().bottom > vh / 2);
    const before = anchor?.getBoundingClientRect().top ?? 0;
    const leaving = !flight && cover.enabled && anchor === bands[0] && before >= innerHeight && scrollY > heroH * .5;
    // A wheel or swipe can move most of the cover before the shaders
    // arrive. Inserting the opening must not count as scrolling through it.
    // A fragment link or keyboard focus in About already chose that band.
    const keepOpening = flight && (cover.enabled || !bands[0].matches(':target, :focus-within'));
    const onCover = anchor === bands[0] && before > headH && (keepOpening || scrollY < heroH * .5);
    // If the opening finishes preparing after the other holds were inserted,
    // the sticky band's own top may be pinned at zero for several screens.
    // Its wrapper stays in document flow and records the full change.
    const flow = same && (anchor?.closest('.seam-wrap') || anchor);
    const flowTop = flow && flow.getBoundingClientRect().top;
    // The heading determines the mobile board's measured position. Set its
    // type with the first spacer so it won't trigger a reflow at the landing.
    if ((flight || on) && !cover.enabled) main.querySelector('#band-chess')?.classList.add('faces');
    cover.enable(flight);
    if (!same && on) {
      bands.forEach((b, i) => {
        if (b.dataset.style === 'ink' && root.classList.contains('ink-static')) return;
        if (!i || bands[i - 1].dataset.style === b.dataset.style) return;
        const el = document.createElement('div');
        el.className = 'seam-hold';
        el.dataset.to = b.dataset.style;
        el.setAttribute('aria-hidden', 'true');
        const cap = sectionCaption(b);
        el.append(cap);
        captions.set(i, { el: cap, p: -1 });
        if (HELD[b.dataset.style]) {
          // Racing, Photography and Chess surface in place: the band waits on screen under the transition
          // (sticky, held hidden), then scrolls on with the page.
          const wrap = document.createElement('div');
          wrap.className = 'seam-wrap';
          b.before(wrap);
          wrap.append(b, el);
          b.classList.add('is-held');
          holdFocus(b, true);
          b.style.setProperty('--surface', '0');
        } else b.before(el);
        holds.set(i, el);
      });
    } else if (!same) {
      lightScience(null);
      scienceBand?.style.removeProperty('--science-top');
      windowLight = 0;
      bridge?.style.removeProperty('--window-light');
      bridge?.classList.remove('on-river');
      holds.forEach(el => {
        const wrap = el.parentElement?.classList.contains('seam-wrap') ? el.parentElement : null;
        if (wrap) {
          const b = wrap.querySelector('.band');
          b.classList.remove('is-held', 'is-surfacing');
          b.inert = false;
          b.style.removeProperty('--surface');
          if (b === archive) reel.inert = false;
          b.classList.remove('has-archive');
          b.style.removeProperty('--printed');
          b.style.removeProperty('--print-title');
          b.style.removeProperty('--print-info');
          wrap.before(b);
          wrap.remove();
        } else el.remove();
      });
      const racing = main.querySelector('.band--racing');
      racing.style.removeProperty('opacity');
      racing.style.removeProperty('pointer-events');
      const outdoors = main.querySelector('.band--outdoors');
      outdoors.style.removeProperty('--peak-light');
      outdoors.style.removeProperty('--ridge-rise');
      outdoors.style.removeProperty('--ridge-ink');
      holds.clear();
      captions.clear();
    }
    if (scope.disposed) return;
    measure();
    if (leaving) scrollTo({top: heroTop + heroH, behavior:'instant'});
    else if (flow && !onCover) scrollBy({ top: flow.getBoundingClientRect().top - flowTop, behavior: 'instant' });
    else if (on && sections[bands.indexOf(anchor)]?.stick) {
      // Keep the track, prints and chessboard at the end of their new
      // spacers. Restoring the sticky top would rewind the entire transition.
      const band = sections[bands.indexOf(anchor)];
      scrollTo({ top: band.top - Math.min(-(band.stick?.shift || 0), before), behavior: 'instant' });
    }
    else if (anchor && !onCover) scrollBy(0, anchor.getBoundingClientRect().top - before);
  }
  syncHolds();
  scope.on(document, 'opening:ready', syncHolds);
  scope.on(document, 'ink:static', () => { setHolds(false, cover.enabled); syncHolds(); });
  scope.on(racingReduced, 'change', syncHolds);
  const mo = new MutationObserver(syncHolds);
  mo.observe(root, { attributes: true, attributeFilter: ['class'] });
  scope.add(() => { mo.disconnect(); setHolds(false); });

  playerCarry = mountPlayer(main, {
    scope, motion,
    chapters: () => chapterTimes,
    ready: () => fallback() || cover.enabled || (holds.size > 0 && scene.openingFailed()),
    layoutReady: () => {
      if (fallback() || holds.size) return true;
      scene.requestChapters();
      return false;
    },
    chapterReady: (i, expired) => !scene || !sections[i]?.hold ||
      (sections[i].hold.passage ? journey.prepare(expired) : scene.chapterReady(sections[i].style)),
  });

  return {
    unmount() {

      for (const frame of [...windows, ...marks]) frame.classList.remove('is-on');
    },
    setMotion(paused) { syncHolds(); apis.forEach(api => api?.setMotion?.(paused)); },
  };
}
