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
    // Change the navigation ink before the reel crosses behind it.
    night: ease(.073,.154) * (1 - ease(.752,.876)),
    // Let the strip rise under the prints, then release it to page scroll
    // with unit velocity. The type and the target share this translation.
    shift: -.965 * d*d / (d + .038*h) * ease(.718,.818),
    title: ease(.852,.924),
    body: ease(.911,.971),
    ink: ease(.982,.999),
    caption: ease(.094,.142) * (1 - ease(.79,.853)),
  };
}

// The slot at 5 o'clock holds the sunset in Patagonia. Move its centre
// to the optical axis *before* the strong magnification at the end of the
// push. With a linear change of radius the reel would lurch on takeoff.
export const slideAngle = 2.5 * Math.PI * 2 / 7;
export const slideSize = [218, 163];
export const slideRadius = 373.5;

export function reelView(p, w, h, dial) {
  const ease = (a,b) => smoothstep((p-a)/(b-a));
  const toCentre = ease(0,.113), aim = ease(.078,.187);
  const turn = -slideAngle * ease(0,.182);
  const full = Math.max(w/slideSize[0],h/slideSize[1]);
  const scale = dial[2]/500 * Math.pow(1.78,ease(0,.155));
  const zoom = scale * Math.pow(full*1.055/scale,ease(.105,.267));
  return [
    dial[0] + (w/2-dial[0])*toCentre,
    dial[1] + (h/2-dial[1])*toCentre + aim*slideRadius*zoom,
    zoom, turn
  ];
}
