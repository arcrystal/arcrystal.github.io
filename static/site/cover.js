// The last stroke stays on the page. The pen and the SVG use the same
// centreline and pressure, even if the card reflows during playback.
import { openingPose, openingProgress, openingScreens } from './scene/opening-plan.js';
import { signatureOutline } from './scene/signature-plan.js';

export function mountSignature(about) {
  const mark = document.createElementNS('http://www.w3.org/2000/svg','svg');
  mark.setAttribute('class','signed-hello');
  mark.setAttribute('aria-hidden','true');
  mark.setAttribute('viewBox','0 0 1000 500');
  mark.innerHTML = `<defs><linearGradient id="signed-ink">
    <stop stop-color="#ba341e"/><stop offset=".24" stop-color="#cd5721"/>
    <stop offset=".49" stop-color="#ac2857"/><stop offset=".73" stop-color="#614092"/>
    <stop offset="1" stop-color="#146788"/>
    </linearGradient></defs><path fill="url(#signed-ink)" d="${signatureOutline()}"/>`;
  about.querySelector('.band-head').prepend(mark);
  return mark;
}

export function createCover(hero, about, header, scope) {
  let signature;
  const inner = about.querySelector('.band-inner');
  const dial = hero.querySelector('[data-crystal]');

  let spacer, cap, top, excess, lead, target, shift = 0, last, disc;
  let previous, entry, lastY, lastH, compact, headerInk, pressing = false;
  function enable(on) {
    if (on === !!spacer) return;
    about.classList.toggle('from-cover', on);
    hero.classList.toggle('has-dial', on);
    if (on) {
      signature = mountSignature(about);
      spacer = document.createElement('div');
      spacer.dataset.opening = '';
      spacer.setAttribute('aria-hidden','true');
      cap = document.createElement('p');
      cap.className = 'seam-cap';
      cap.innerHTML = '<span class="seam-cap-k">In color</span> <span aria-hidden="true">→</span> <span class="seam-cap-to">About Me</span><i></i>';
      spacer.append(cap);
      hero.after(spacer);
    } else {
      signature.remove();
      signature = null;
      spacer.remove();
      spacer = cap = null;
      shift = 0;
      pressing = false;
      hero.style.removeProperty('--cover');
      hero.style.removeProperty('--cover-drift');
      hero.classList.remove('departed');
      hero.classList.remove('departing');
      header?.removeAttribute('data-prism');
      for (const prop of ['--signed','--paper-rise','--heading','--details','--marks','--grid-top','--grid-height']) about.style.removeProperty(prop);
      about.classList.remove('in-flight','pressing');
    }
    last = previous = entry = null;
  }
  function size(h, touch) {
    if (!spacer) return;
    compact = touch;
    // Measure the natural grid on layout changes, including rotation.
    if (pressing) about.classList.remove('pressing');
    const px = Math.round((openingScreens(touch)-1) * h) + 'px';
    if (spacer.style.height !== px) spacer.style.height = px;
  }
  function measure(band, heroBox, vh, sy) {
    const rect = dial.getBoundingClientRect();
    disc = [rect.left + rect.width / 2, rect.top + sy + rect.height / 2, rect.width / 2];
    top = band.top;
    excess = heroBox.top + sy + Math.max(0,heroBox.height - vh);
    const padding = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    lead = Math.min(.067,(padding + 1)/(top - excess));
    if (spacer) {
      const box = signature.getBoundingClientRect();
      target = [box.left, box.top + sy - top - shift, box.width, box.height];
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
    // Pin the paper and the small signature to the same compositor frame.
    const pin = pose.phase >= .878 && pose.phase < 1;
    if (pin !== pressing) {
      pressing = pin;
      about.classList.toggle('pressing',pin);
    }
    const rise = pose.shift + (pressing ? y : 0);
    if (last !== p || shift !== rise) {
      const style = about.style;
      if (previous?.cover !== pose.cover) {
        hero.style.setProperty('--cover',pose.cover);
        hero.classList.toggle('departed',pose.cover === 0);
        hero.classList.toggle('departing',pose.cover <= 2/3);
      }
      if (!previous || p < .08 || last < .08) hero.style.setProperty('--cover-drift',Math.min(p,.08)*(top-excess)*.94+'px');
      if (!previous || shift !== rise) style.setProperty('--paper-rise',rise+'px');
      if (previous?.signed !== pose.signed) style.setProperty('--signed',pose.signed);
      if (previous?.title !== pose.title) style.setProperty('--heading',pose.title);
      if (previous?.body !== pose.body) style.setProperty('--details',pose.body);
      if (previous?.ink !== pose.ink) style.setProperty('--marks',pose.ink);
      if (!previous || (previous.phase < .955) !== (pose.phase < .955)) about.classList.toggle('in-flight',pose.phase < .955);
      if (last !== p) cap.style.setProperty('--p',p);
      if (previous?.caption !== pose.caption) cap.style.setProperty('--caption-alpha',pose.caption);
      // While the paper crosses the navigation, the left and right ends
      // need opposite ink. Only blend the header during that short pass.
      const ink = pose.phase > .775 && pose.phase < .946 ? 'exposing' : pose.night > .36 ? 'dark' : null;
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
      signature:[target[0],target[1]+y+pose.shift,target[2],target[3]] };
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
  return { enable, measure, size, frame, get enabled() { return !!spacer; } };
}
