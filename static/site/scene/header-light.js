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
      // The first group of shells erupts later on a narrow screen.
      const start = touch ? .154 : .117;
      const blast = windowAt(p,start-.056,.65,.05);
      const dawn = windowAt(p,1.016,1.16,.052);
      return { shade: night ? 1 : shade(p,start,1.102,.046),
        strength: Math.max(.61*blast, .29*windowAt(p,.51,1.14,.105), .62*dawn) };
    }
    case 'folio': {
      const forest = shade(p,.32,.485,.044) + shade(p,.776,1.154,.044);
      const summit = windowAt(p,.432,.888,.09);
      return { shade: night ? 1 : forest,
        strength: windowAt(p,-.15,1.2,.05)*(.61-.12*summit) };
    }
    case 'darkroom': {
      // Follow the smoothed lens clock through both shutter directions.
      const silver = windowAt(p,.17,.59,.09);
      const peel = windowAt(p,.91,1.167,.054);
      return { shade: night ? 1 : shade(p,-.062,1.05,.051),
        strength: Math.max(.55*windowAt(p,-.127,1.16,.052),.68*silver,.65*peel) };
    }
    case 'ink': {
      const seconds = (p+.2)/1.4*ORDER_SCENE.duration;
      const water = windowAt(seconds,1.07,ORDER_SCENE.duration-.23,.6);
      return { shade: night ? 1 : shade(seconds,1.60,13.34,.42),
        strength: water*(night ? .53+.16*(1-smoothstep((seconds-1.95)/.9)) : .66) };
    }
    default: return null;
  }
}
