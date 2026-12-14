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
    cover: 1 - ease(.003, .046),
    // Change the navigation ink before the reel crosses behind it.
    night: ease(.055,.108) * (1 - ease(.796,.854)),
    // Let the strip rise under the ridges, then release it to page scroll
    // with unit velocity. The type and the target share this translation.
    shift: -.965 * d*d / (d + .038*h) * ease(.718,.818),
    title: ease(.852,.924),
    body: ease(.935,.982),
    ink: ease(.982,.999),
    caption: ease(.116,.176) * (1 - (h < 680 ? ease(.588,.643) : ease(.746,.802))),
  };
}

// Set the spindle on the optical axis. At the end of the push the
// illustration (r = 218 on the 1000-unit stock) encloses every corner.
export const sealRadius = 218;
export function reelView(p, w, h, dial) {
  // The dial takes up the first part of the turn in place, so the
  // name clears before the left edge of the reel passes through it.
  const centre = smoothstep((p-.021)/.1);
  const zoom = smoothstep((p-.038)/.178);
  const start = dial[2]/500;
  const end = .51*Math.hypot(w,h)/sealRadius;
  return [
    dial[0] + (w/2 - dial[0])*centre,
    dial[1] + (h/2 - dial[1])*centre,
    start * Math.pow(end/start,zoom),
    -.31*Math.sin(Math.PI*smoothstep(p/.121)),
  ];
}

// World x and y lie on the lake. Height is positive above the water.
// Focal length and screen offsets are in short sides of the viewport.
// The crystal touches the origin. The camera first comes down to meet
// it, banks across the swell and cranes up to see the whole impression.
export function lakeCamera(p, w, h) {
  const ease = (a,b) => smoothstep((p-a)/(b-a));
  const tall = h/Math.min(w,h);
  const flight = ease(.124,.423), dive = ease(.421,.517), climb = ease(.506,.713);
  const f = 1.08 + .42*(tall-1);
  const focus = (.205 + .038*flight - .181*dive) * (1-climb);
  const tilt = Math.atan2(f,(focus+.008+.035*flight)*tall) + .015*dive;
  const pitch = tilt*(1-climb) + .19*ease(.612,.722)*(1-ease(.698,.807));
  const scale = Math.min(.401*tall,.53) * (1 - .072*ease(.694,.795));
  const distance = (1.83 - .78*flight - .157*dive)*(1-climb) + f/scale*climb;
  const bank = -.053*Math.sin(Math.PI*flight) + .268*Math.sin(Math.PI*ease(.432,.652));
  const yaw = -1.53 + 1.79*ease(.412,.735) - .085*ease(.729,.816);
  return {
    lens:[f,distance,Math.cos(pitch),Math.sin(pitch)],
    aim:[.085*Math.sin(Math.PI*ease(.434,.633)),focus*tall,yaw,bank],
  };
}
