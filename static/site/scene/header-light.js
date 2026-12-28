import { smoothstep, ORDER_SCENE } from '../lerp.js';

// A cue is a reading of the material passing behind the type, independent
// of the color of the destination. Use the same eased P as the renderer.
// Soft support is localized to the three groups of letters in site.css.
function windowAt(p, start, end, feather) {
  return smoothstep((p-start)/feather) * smoothstep((end-p)/feather);
}

// The ink must swap cleanly, but a broad pool of light changing color
// on the very same frame reads as a flash. Carry it across the swap
// over a few tenths of a second of scroll, in either direction.
function shade(p, start, end, width) {
  return windowAt(p, start-width/2, end+width/2, width);
}

// Racing's track passes under the navigation as its band scrolls on, and stays there until its lanes
// have come away as the easel's timber (Outdoors' clock, null before it). top, bottom: the oval's, px
// from the navigation's own. How strongly the lettering is held clear of it.
export function trackLight(top, bottom, height, easel, night) {
  const over = smoothstep((height + 40 - top) / 56) * (easel == null ? smoothstep((bottom + 24) / 56) : 1 - smoothstep((easel + .085) / .05));
  return over * (night ? .5 : .86);
}

export function headerLight(style, p, night, touch) {
  switch (style) {
    case 'cosmos': {
      // Follow the river's far bank as it rises past the navigation.
      const wave = windowAt(p,.012,.19,.05);
      const field = windowAt(p,.08,1.07,.12);
      // The axial flare can now cross the centre of the navigation.
      const jets = windowAt(p,.154,.94,.11);
      return { shade: night ? 1 : shade(p,touch ? .063 : .07,.921,.04),
        strength: Math.max(.64*wave, .34*field, .72*jets, .61*windowAt(p,.78,1.11,.105)) };
    }
    case 'glass': {
      // The sky darkens with the first shell. Protect the letters again
      // when the solar limb and the hot sheet pass under the header.
      const turn = -.084;
      const blast = Math.max(windowAt(p,-.108,.24,.042), windowAt(p,.33,.454,.039),
                             windowAt(p,.546,.627,.012));
      // The light is full only as the lettering changes over: past that the sky itself is pale enough.
      const dawn = windowAt(p,.986,1.056,.03), day = windowAt(p,.986,1.16,.04);
      // By day it turns dark again as the morning reaches the top of the screen.
      const dusk = smoothstep((p-turn)/.020+.5), morning = smoothstep((1.031-p)/.023);
      return { shade: night ? 1 : dusk*morning,
        strength: Math.max(.15*windowAt(p,-.112,1.07,.041), (touch ? .72 : .61)*blast, .29*windowAt(p,.51,1.14,.105), .7*dawn, .36*day) };
    }
    case 'folio': {
      const forest = shade(p,.32,.485,.044) + shade(p,.776,1.154,.044);
      const summit = windowAt(p,.432,.888,.09);
      return { shade: night ? 1 : forest,
        strength: windowAt(p,-.15,1.2,.05)*(.61-.12*summit) };
    }
    case 'darkroom': {
      // Follow the smoothed lens clock through both shutter directions.
      const sunset = windowAt(p,-.061,.15,.046);
      const silver = windowAt(p,.17,.59,.09);
      const peel = windowAt(p,.91,1.167,.054);
      return { shade: night ? 1 : shade(p,-.024,1.05,.046),
        strength: Math.max(.55*windowAt(p,-.127,1.16,.052),.69*sunset,.68*silver,.65*peel) };
    }
    case 'ink': {
      const seconds = (p+.2)/1.4*ORDER_SCENE.duration;
      const water = windowAt(seconds,.72,ORDER_SCENE.duration-.23,.5);
      const pour = 1-smoothstep((seconds-2.1)/.8);
      return { shade: night ? 1 : shade(seconds,1.60,13.34,.24),
        strength: water*(night ? .18+.14*pour : .28+.11*pour) };
    }
    default: return null;
  }
}
