// The last stroke of the greeting lands on a rail in the About illustration.
// Cache the untransformed drawing on resize so scrolling never needs a layout read.
import { openingPose, openingProgress, openingScreens } from './scene/opening-plan.js';

// Shared with the isolated art study. All motion is a function of scroll.
const pinAt = .789;
export function printSketch(style, pose, previous, target, rise, width, height) {
  const [x,top,w,h] = target;
  const y = top + rise;
  // Look down the returning stroke at the bridge. Its span initially
  // fills the frame. Keep the train wheels on the stroke at every size.
  const close = pose.phase < pinAt || !w ? 0 : 1 - pose.rail;
  const dx = close*(width*.5 - x - .5*w);
  const dy = close*(height*.539 - y - .6*h);
  const scale = close ? 1 + close*(width*1.37/w - 1) : 1;
  if (close) style.setProperty('--rail-view',`translate(${dx}px,${dy}px) scale(${scale})`);
  else if (!previous || previous.phase >= pinAt && previous.rail < 1) style.removeProperty('--rail-view');
  for (const name of ['title','body','sketch','train']) {
    if (previous?.[name] !== pose[name]) style.setProperty('--about-'+name,pose[name]);
  }
  return [x+dx-.5*w*(scale-1), y+dy-.6*h*(scale-1), w*scale, h*scale];
}

export function sectionCaption(band) {
  const cap = document.createElement('p');
  cap.className = 'seam-cap';
  cap.textContent = band.querySelector('.band-title a').textContent.trim();
  return cap;
}

export function createCover(hero, about, header, scope) {
  const inner = about.querySelector('.band-inner');
  const sketch = about.querySelector('.ab-sketch');
  const dial = hero.querySelector('[data-crystal]');

  let spacer, cap, width, top, excess, lead, target, shift = 0, last, disc;
  let previous, entry, lastY, lastH, compact, headerInk, pressing = false;
  function enable(on) {
    if (on === !!spacer) return;
    about.classList.toggle('from-cover', on);
    hero.classList.toggle('has-dial', on);
    if (on) {
      spacer = document.createElement('div');
      spacer.dataset.opening = '';
      spacer.setAttribute('aria-hidden','true');
      cap = sectionCaption(about);
      spacer.append(cap);
      hero.after(spacer);
    } else {
      spacer.remove();
      spacer = cap = null;
      shift = 0;
      pressing = false;
      hero.style.removeProperty('--cover');
      hero.style.removeProperty('--cover-drift');
      hero.classList.remove('departed');
      hero.classList.remove('departing');
      header?.removeAttribute('data-prism');
      header?.style.removeProperty('--prism-shade');
      header?.style.removeProperty('--prism-tone');
      for (const prop of ['--rail-view','--about-title','--about-body','--about-sketch','--about-train','--paper-rise','--grid-top','--grid-height']) about.style.removeProperty(prop);
      about.classList.remove('in-flight','pressing');
    }
    last = previous = entry = null;
  }
  function size(h, touch) {
    if (!spacer) return;
    compact = touch;
    // Measure the natural grid on layout changes, including rotation.
    if (pressing) {
      // Unpin the drawing at its natural size. Measuring a 137% span in
      // flow can grow the mobile viewport again on each theme switch.
      about.style.removeProperty('--rail-view');
      about.classList.remove('pressing');
    }
    const px = Math.round((openingScreens(touch)-1) * h) + 'px';
    if (spacer.style.height !== px) spacer.style.height = px;
  }
  function measure(band, heroBox, vh, sy) {
    const rect = dial.getBoundingClientRect();
    disc = [rect.left + rect.width / 2, rect.top + sy + rect.height / 2, rect.width / 2];
    width = about.clientWidth;
    top = band.top;
    excess = heroBox.top + sy + Math.max(0,heroBox.height - vh);
    const padding = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    lead = Math.min(.067,(padding + 1)/(top - excess));
    const box = sketch.getBoundingClientRect();
    target = [box.left, box.top + sy - top - shift, box.width, box.height];
    if (spacer) {
      const grid = inner.getBoundingClientRect();
      about.style.setProperty('--grid-top',grid.top + sy - top - shift + 'px');
      about.style.setProperty('--grid-height',grid.height + 'px');
      if (pressing) about.classList.add('pressing');
    }
    last = previous = entry = null;
    return disc;
  }
  function frame(sy, h) {
    if (!spacer) return null;
    // The preview can animate independently of the reel's geometry. Keep
    // that geometry stable between scroll samples, until a fresh measure.
    if (previous && lastY === sy && lastH === h) return entry;
    lastY = sy;
    lastH = h;
    const y = top - sy;
    const p = openingProgress(y, top, excess);
    if (p === 1 && last === 1) return null;
    const pose = openingPose(p,y,h,lead,compact);
    // Pin the illustration and the rail to the same compositor frame.
    const pin = pose.phase >= pinAt && pose.phase < 1;
    if (pin !== pressing) {
      pressing = pin;
      about.classList.toggle('pressing',pin);
    }
    const rise = pose.shift + (pressing ? y : 0);
    const rail = printSketch(about.style,pose,previous,target,y+pose.shift,width,h);
    if (last !== p || shift !== rise) {
      const style = about.style;
      if (previous?.cover !== pose.cover) {
        hero.style.setProperty('--cover',pose.cover);
        hero.classList.toggle('departed',pose.cover === 0);
        hero.classList.toggle('departing',pose.cover <= 2/3);
      }
      if (!previous || p < .08 || last < .08) hero.style.setProperty('--cover-drift',Math.min(p,.08)*(top-excess)*.94+'px');
      if (!previous || shift !== rise) style.setProperty('--paper-rise',rise+'px');
      if (!previous || (previous.phase < .955) !== (pose.phase < .955)) about.classList.toggle('in-flight',pose.phase < .955);
      if (last !== p) cap.style.setProperty('--p',p);
      if (previous?.caption !== pose.caption) cap.style.setProperty('--caption-alpha',pose.caption);
      // The top edge is the last part of the sky to brighten.
      if (previous?.shade !== pose.shade) {
        if (pose.shade) header?.style.setProperty('--prism-shade',pose.shade);
        else header?.style.removeProperty('--prism-shade');
      }
      const ink = pose.night > .5 ? 'dark' : pose.shade ? 'dimming' : null;
      if (previous?.tone !== pose.tone) {
        if (pose.tone) header?.style.setProperty('--prism-tone',Math.round(100*pose.tone)+'%');
        else header?.style.removeProperty('--prism-tone');
      }
      if (!previous || headerInk !== ink) {
        if (ink) header?.setAttribute('data-prism',ink);
        else header?.removeAttribute('data-prism');
        headerInk = ink;
      }
      last = p;
      shift = rise;
      previous = pose;
    }
    entry = p >= 1 ? null : { p, phase:pose.phase, dial:[disc[0],disc[1]-Math.min(sy,excess),disc[2]],
      rail };
    return entry;
  }
  // Move with Tab, but respect the router's preventScroll when it restores
  // focus on Back, or starts a smooth scroll from the brand.
  let tabbing = false;
  scope.on(document,'keydown',e => {
    if (e.key !== 'Tab') return;
    tabbing = true;
    setTimeout(() => { tabbing = false; },0);
  });
  scope.on(about, 'focusin', () => {
    if (tabbing && spacer && top - scrollY > 1) scrollTo({top,behavior:'instant'});
  });
  scope.on(hero,'focusin', () => {
    if (tabbing && spacer && last > .06) scrollTo({top:0,behavior:'instant'});
  });
  // Science leaves from the same measured drawing as the arriving pen.
  return { enable, measure, size, frame, get enabled() { return !!spacer; },
    get sketch() { return target; } };
}
