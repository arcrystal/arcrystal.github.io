// The cover and the About band share the fixed scene, but the text and
// the real timeline remain in the page. Measure the landing points once
// per layout. During the flight they move together with the incoming type.
import { openingPose, openingProgress, openingScreens } from './scene/opening-plan.js';

export function createCover(hero, about, header, scope) {
  const strip = about.querySelector('.pm-strip');
  const dial = hero.querySelector('[data-crystal]');
  const bars = [...strip.querySelectorAll('rect')];
  const marks = new Float32Array(bars.length * 4);
  const view = strip.viewBox.baseVal;
  for (const [i, bar] of bars.entries()) {
    const r = bar.getBBox();
    marks.set([r.x / view.width, r.y / view.height, r.width / view.width, r.height / view.height], 4 * i);
  }

  let spacer, cap, top, excess, lead, target, shift = 0, last, disc;
  function enable(on) {
    if (on === !!spacer) return;
    about.classList.toggle('from-cover', on);
    hero.classList.toggle('has-dial', on);
    if (on) {
      spacer = document.createElement('div');
      spacer.dataset.opening = '';
      spacer.setAttribute('aria-hidden','true');
      cap = document.createElement('p');
      cap.className = 'seam-cap';
      cap.innerHTML = '<span class="seam-cap-k">Palace of Hours</span> <span aria-hidden="true">→</span> <span class="seam-cap-to">About Me</span><i></i>';
      spacer.append(cap);
      hero.after(spacer);
    } else {
      spacer.remove();
      spacer = cap = null;
      shift = 0;
      hero.style.removeProperty('--cover');
      hero.style.removeProperty('--cover-drift');
      hero.classList.remove('departed');
      hero.classList.remove('departing');
      header?.removeAttribute('data-prism');
      for (const prop of ['--paper-rise','--heading','--details','--marks']) about.style.removeProperty(prop);
      about.classList.remove('in-flight');
    }
    last = null;
  }
  function size(h, touch) {
    if (!spacer) return;
    const px = Math.round((openingScreens(touch)-1) * h) + 'px';
    if (spacer.style.height !== px) spacer.style.height = px;
  }
  function measure(band, heroBox, vh) {
    const rect = dial.getBoundingClientRect();
    disc = [rect.left + rect.width / 2, rect.top + scrollY + rect.height / 2, rect.width / 2];
    top = band.top;
    excess = heroBox.top + scrollY + Math.max(0,heroBox.height - vh);
    const padding = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    lead = Math.min(.067,(padding + 1)/(top - excess));
    const box = strip.getBoundingClientRect();
    target = [box.left, box.top + scrollY - top - shift, box.width, box.height];
    last = null;
    return disc;
  }
  function frame(sy, h) {
    if (!spacer) return null;
    const y = top - sy;
    const p = openingProgress(y, top, excess);
    if (p === 1 && last === 1) return null;
    const pose = openingPose(p,y,h,lead);
    if (last !== p || shift !== pose.shift) {
      last = p;
      shift = pose.shift;
      const style = about.style;
      hero.style.setProperty('--cover',pose.cover);
      hero.style.setProperty('--cover-drift',Math.min(p,.08)*(top-excess)*.94+'px');
      hero.classList.toggle('departed',pose.cover === 0);
      hero.classList.toggle('departing',pose.cover <= 2/3);
      style.setProperty('--paper-rise',shift+'px');
      style.setProperty('--heading',pose.title);
      style.setProperty('--details',pose.body);
      style.setProperty('--marks',pose.ink);
      about.classList.toggle('in-flight',pose.phase < .955);
      cap.style.setProperty('--p',p);
      cap.style.setProperty('--caption-alpha',pose.caption);
      header?.toggleAttribute('data-prism',pose.night > .36);
    }
    if (p >= 1) return null;
    return { p, phase:pose.phase, marks, dial:[disc[0],disc[1]-Math.min(sy,excess),disc[2]],
      strip:[target[0],target[1]+y+shift,target[2],target[3]] };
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
  scope.on(hero,'focusin', e => {
    if (tabbing && spacer && last > .06 && !e.target.closest('.is-playing')) scrollTo({top:0,behavior:'instant'});
  });
  return { enable, measure, size, frame, get enabled() { return !!spacer; } };
}
