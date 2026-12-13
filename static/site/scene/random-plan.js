// A side-on camera. Y=900 is a continuous cut through the street and the
// roof of the stadium. The train and the diamond occupy the same print.
import { clamp01, smoothstep } from '../lerp.js';

export const between = (p,a,b) => clamp01((p-a)/(b-a));
export const ease = (p,a,b) => smoothstep(between(p,a,b));
export const mix = (a,b,t) => a + (b-a)*t;

export function viewAt(p,w,h) {
  const pan = ease(p,.24,.59), drop = ease(p,.475,.662);
  const dolly = ease(p,.635,.782);
  // Limit the tilt of the viewing cone on very wide, shallow screens.
  const portrait = 1-ease(w/h,.5,.83);
  const height = Math.min(mix(835,985+100*portrait,drop) - (83-65*portrait)*dolly
    - 140*Math.sin(Math.PI*ease(p,.29,.57)), 2750*h/w);
  const scale = h/height;
  const span = Math.min(740-300*portrait, (3000-835*w/h)/2 - 2);
  // Pan in one direction. Finish the lateral move inside the descent,
  // before any of the scoreboard lettering reaches the viewer.
  const offset = -Math.max(0,span)*(1-ease(p,.24,.55));
  const x = 1500 + offset;
  const y = mix(Math.max(height/2,469), 1400+(40-33*portrait)*dolly, drop);
  const approach = ease(p,.215,.566);
  const nose = x + mix(-Math.min(800,w/scale*.52), Math.min(1070,w/scale*.63),approach);
  return { x, y, scale, nose, offset, drop, pan };
}

// The last frame is also the page masthead. Keep the print above the
// title in portrait, and beside it in landscape.
export function printBox(w,h) {
  const stacked = w <= 759 && h >= w || w <= h * .92;
  const top = Math.min(112, Math.max(72, h*.108));
  const bottom = stacked ? (h < 700 ? .565 : .635)*h : .913*h;
  const height = Math.max(1,bottom-top);
  const width = Math.min(height*1.52, (stacked ? .89 : .51)*w);
  return {left: stacked ? (w-width)*.5 : .73*w-width*.5, top, width, height, stacked};
}

// A pitch, then a drive straight out over home plate toward the audience.
// The final frame is covered by unprinted stock, right out to the corners.
export function flyBall(t,w,h) {
  const d = Math.hypot(w,h);
  const u = ease(t,.18,1);
  return {
    x: Math.min(w,h)*.11*Math.sin(Math.PI*u),
    y: -h*.27*Math.sin(Math.PI*u*.98),
    r: 4 + Math.min(w,h)*.04*u + d*.92*t**7,
    turn: Math.PI * (2.35*u + .34*t),
  };
}
