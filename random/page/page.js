// Poster and the two playable prints. No idle animation; an action can
// be run again as soon as its picture has come to rest.
import { createPress } from '/static/site/scene/random.js';

export function mount(main,{scope,motion}) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const press = createPress();
  const prints = new Map();
  const ro = new ResizeObserver(entries => {
    for(const {target,contentRect} of entries) {
      const print = prints.get(target);
      print.w = contentRect.width;
      print.h = contentRect.height;
      print.paint();
    }
  });
  for (const host of main.querySelectorAll('.d-hero-art, [data-print]')) {
    const kind = host.dataset.print || 'poster';
    const canvas = document.createElement('canvas');
    if (!canvas.getContext('2d')) continue;
    canvas.setAttribute('aria-hidden','true');
    host.append(canvas);
    const button = main.querySelector('[data-action="'+kind+'"]');
    const print = {
      raf:0, t:1, button,
      paint() {
        if (print.w && print.h) press.draw(canvas,kind,print.t,print.w,print.h);
      },
      stop() {
        cancelAnimationFrame(print.raf);
        print.raf=0;
        print.t=1;
        print.paint();
        button?.removeAttribute('aria-disabled');
      },
    };
    prints.set(host,print);
    ro.observe(host);
    if (button) scope.on(button,'click',() => {
      if(print.raf || reduced.matches || motion.paused) return;
      button.setAttribute('aria-disabled','true');
      const start = performance.now();
      function playing(now) {
        print.t = Math.max(0,now-start)/(kind==='city' ? 3900 : 2340);
        if(print.t>=1) {print.stop(); return;}
        print.paint();
        print.raf = requestAnimationFrame(playing);
      }
      print.raf=requestAnimationFrame(playing);
    });
  }
  function setMotion() {
    for(const print of prints.values()) {
      if (print.button) print.button.hidden = reduced.matches || motion.paused;
      if (print.raf) print.stop();
    }
  }
  scope.on(reduced,'change',setMotion);
  setMotion();
  scope.add(() => {
    for(const print of prints.values()) cancelAnimationFrame(print.raf);
    ro.disconnect();
    press.release();
  });
  return {setMotion};
}
