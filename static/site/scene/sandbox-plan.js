// From the elevated line, through the switchbacks, to the lake. Each
// dimension is measured in the original printed plates' coordinates.
import { clamp01, smoothstep } from '../lerp.js';

export const between = (p,a,b) => clamp01((p-a)/(b-a));
export const ease = (p,a,b) => smoothstep(between(p,a,b));
export const mix = (a,b,t) => a + (b-a)*t;
export const STREET = 900, SHAFT = 630, ROOF = STREET + SHAFT;
export const LAKE_BOTTOM = ROOF + 1000;

// Track the new strip's visible centre as it rises below Chess. Ease the
// last part of that lift to a stop so the map keeps moving through pinning.
export function mapAt(p,w,h,top=0) {
  const t=ease(p,.026,.215);
  const opening=ease(p,.215,.323);
  const zoom=Math.max(w/2720,h/1500,Math.min(1.45,w/560,Math.max(h/960,w/1830))*(.93+.33*t+.6*opening));
  const backBay=mix(786,675,ease(w/h,.52,1.06));
  // The paper's velocity drops to zero when it sticks. Carry the whole
  // residual offset in the drawing as it approaches that point.
  const lift=Math.max(0,top)*(1-.5*ease(top/h,0,.44));
  return { t, opening, zoom,
    px:w*.5+(1-t)*backBay*zoom, py:h*.5-lift-(1-t)*308*zoom,
  };
}

export function viewAt(p,w,h) {
  const pan = ease(p,.232,.523), drop = ease(p,.423,.695);
  const portrait = 1-ease(w/h,.5,.93);
  const rush = 130*Math.sin(Math.PI*ease(p,.281,.534));
  const span = Math.max(0,Math.min(740-300*portrait,(3000-835*w/h)/2 - 2));
  const offset = -span*(1-ease(p,.222,.502));
  const x = 1500+offset;
  const cityH = Math.min(835-rush,2750*h/w);
  const approach = ease(p,.201,.502);
  const nose = x + mix(-Math.min(800,w*cityH/h*.52), Math.min(1070,w*cityH/h*.66),approach);

  // The descending camera overshoots neither lake nor street. The light
  // moves along the actual stair landings as they pass the optical axis.
  const dolly = ease(p,.67,.818);
  const vaultH = Math.min(990+224*portrait-52*dolly,2840*h/w);
  const height = mix(cityH,vaultH,drop);
  const y = mix(469,Math.min(LAKE_BOTTOM-vaultH/2,2026+12*dolly),drop);
  const lantern = between(y,STREET-108,STREET+567);
  const light = ease(p,.642,.815);
  return {x,y,height,nose,offset,pan,drop,lantern,light};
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

export function frameAt(p,w,h) {
  const view = viewAt(p,w,h);
  const box = printBox(w,h);
  const pull = ease(p,.795,.963);
  // As the book closes, the intervening geology slips under the top edge
  // of the cavern. The lake and arena never change plates or crossfade.
  const seam = mix(SHAFT,39,pull);
  const width = mix(w,box.width,pull), height = mix(h,box.height,pull);
  const visibleH = mix(view.height,1939,pull);
  const scale = Math.max(width/2994,height/visibleH);
  const x = mix(view.x,1500,pull);
  const y = mix(view.y,LAKE_BOTTOM-1939/2,pull);
  return {
    ...view,x,y,pull,seam,scale,width,height,
    // On portrait screens the island sits deeper into the chamber, and
    // retreats more slowly than the near wall as the viewpoint withdraws.
    island:1-.335*(1-ease(w/h,.48,1.04))*(1-pull),
    nose:mix(view.nose,1500+Math.min(box.width/scale*.32,650),pull),
    cx:mix(w*.5,box.left+box.width*.5,pull),
    cy:mix(h*.5,box.top+box.height*.5,pull),
    radius:pull*Math.min(box.width*.49,box.height*.42),
    stacked:box.stacked,
  };
}
