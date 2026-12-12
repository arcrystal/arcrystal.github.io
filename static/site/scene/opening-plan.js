// An extra stretch of travel from the cover to the top of the first band.
// Keep the whole cover readable before take-off, even if the text wraps.
import { clamp01, smoothstep } from '../lerp.js';

export const openingScreens = touch => touch ? 3.9 : 6;
export function openingProgress(y, top, height) {
  return clamp01(1 - y / (top - Math.max(0, height)));
}
export function openingPose(travel, y, h, lead = 0) {
  // A direct link stops one header's scroll padding before the origin.
  // Finish writing by then. The paper keeps moving with the page.
  const p = clamp01(travel + lead * smoothstep((travel - .72) / .21));
  const ease = (a,b) => smoothstep((p - a) / (b - a));
  const d = Math.max(0,y);
  return {
    phase:p,
    cover: 1 - ease(.006, .074),
    // Change the navigation ink before the dial crosses behind it.
    night: ease(.073,.154) * (1 - ease(.752,.876)),
    // Let the strip rise under the scales, then release it to page scroll
    // with unit velocity. The type and the target share this translation.
    shift: -.965 * d*d / (d + .038*h) * ease(.718,.818),
    title: ease(.852,.924),
    body: ease(.876,.952),
    ink: ease(.982,.999),
    caption: ease(.094,.142) * (1 - ease(.79,.853)),
  };
}

// Off-axis perspective keeps the horizon level so the pool can reflect
// the same geometry below y = 0. Compress the avenue on a narrow screen
// without stretching the sun or the circular instrument.
export function palaceView(p, w, h) {
  const ease = (a,b) => smoothstep((p - a)/(b - a));
  const aspect = w/h;
  const narrow = 1 - smoothstep((aspect - .46)/.62);
  const side = Math.min(w,h);
  const lift = ease(.57,.81);
  const z = (p - .436)*92 - 4.5*lift;
  const x = .57*Math.sin((p-.46)*16)* (1 - ease(.53,.73));
  const eye = 1.5 - .81*ease(.33,.57) + .84*lift;
  const horizon = h*(.57 + .052*lift + .026*Math.sin((p-.34)*15));
  const focal = h*(.89 - .235*narrow + .15*lift);
  const radius = side*(.072 + .066*ease(.445,.739));
  const sx = w*.5 + side*.047*Math.sin((p-.47)*13)*(1-lift);
  const sy = horizon - radius*(1.26 + .12*narrow) + side*.016*ease(.64,.765);
  return { eye:[x,eye,z,horizon], lens:[focal,1-.32*narrow,sx,sy], radius };
}
