// The long Science page can have several experiments mounted. Keep a clock
// only while the drawing is visible and the instrument is still advancing.
export function opticsStage(el, { motion, reducedMotion = false }, frame, freeze) {
  const box = el.querySelector('.optics-stage');
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error('2D context unavailable');
  canvas.setAttribute('aria-hidden', 'true');
  box.append(canvas);
  const scope = new AbortController();
  const on = (target, type, fn) => target.addEventListener(type, fn, { signal:scope.signal });
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  const paused = () => preference.matches || (motion?.paused ?? reducedMotion);
  let frozen = paused(), visible = false, raf = 0, last = 0;
  function wake() {
    if (raf || !visible || document.hidden || scope.signal.aborted) return;
    raf = requestAnimationFrame(draw);
  }
  function draw(now) {
    raf=0;
    if (!visible || document.hidden) { last=0; return; }
    const w = box.clientWidth, h = box.clientHeight;
    if (w<1 || h<1) return;
    const dpi = Math.min(devicePixelRatio,2);
    if (canvas.width!==Math.round(w*dpi) || canvas.height!==Math.round(h*dpi)) {
      canvas.width=Math.round(w*dpi);
      canvas.height=Math.round(h*dpi);
    }
    ctx.setTransform(dpi,0,0,dpi,0,0);
    const dt = last && !frozen ? Math.min((now-last)/1000,.065) : 0;
    last=now;
    const active = frame(ctx,w,h,dt,dpi);
    if (active && !frozen) wake();
    else last=0;
  }
  const resize = new ResizeObserver(wake);
  resize.observe(box);
  const view = new IntersectionObserver(([entry]) => {
    visible=entry.isIntersecting;
    last=0;
    wake();
  });
  view.observe(box);
  on(document,'visibilitychange',()=>{last=0;wake();});
  function update() {
    const next = paused();
    if (next===frozen) return;
    frozen=next;
    freeze(next);
    wake();
  }
  on(preference,'change',update);
  const unsubscribe = motion?.subscribe(update);
  return { canvas, on, wake, get frozen(){return frozen;}, destroy(){
    scope.abort();
    unsubscribe?.();
    cancelAnimationFrame(raf);
    resize.disconnect();
    view.disconnect();
    canvas.remove();
    el.removeAttribute('data-ready');
  } };
}

export function line(ctx,x,y,u,v,color,width=1) {
  ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
}

export function polygon(ctx,points,fill,stroke) {
  ctx.beginPath();
  for (const [x,y] of points) ctx.lineTo(x,y);
  ctx.closePath();
  if (fill) {ctx.fillStyle=fill;ctx.fill();}
  if (stroke) {ctx.strokeStyle=stroke;ctx.lineWidth=.8;ctx.stroke();}
}

export function glow(ctx,x,y,w,h,color,intensity=1) {
  ctx.save();
  ctx.translate(x,y);ctx.scale(w,h);
  ctx.globalAlpha*=intensity;
  const g = ctx.createRadialGradient(0,0,0,0,0,1);
  g.addColorStop(0,color);g.addColorStop(.23,color+'77');g.addColorStop(1,color+'00');
  ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);
  ctx.restore();
}

export const mono = size => '500 '+size+'px "JetBrains Mono", monospace';
export const ease = t => t*t*(3-2*t);
