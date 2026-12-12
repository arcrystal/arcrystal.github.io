// Photography's palette: one set of colours for the darkroom. The page's tokens (styles.json's darkroom
// style; a test keeps them the same), its scene (glsl/darkroom.js: the safelight, the lamp, the dust, the
// tray) and Outdoors → Photography (the lens, which lands on that scene) read them from here.
//
// A darkroom is lit by a safelight: a lamp behind red glass, the one colour paper is blind to. So the
// scene is a black room, a red cone of light and what that light catches: dust in the beam, dust too near
// the lens to be sharp, glints on the developing tray.
//
// css and lens are display (sRGB) hexes. scene is in the scene's own display-space [0, 1] values, as
// glsl/darkroom.js has always drawn them (so DR_RICH 0 there stays the darkroom it was, bit for bit).
const freeze = o => Object.freeze(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Array.isArray(v) ? Object.freeze(v) : v])));

export const PHOTO = Object.freeze({
  name: 'Darkroom',
  css: freeze({ bg: '#0B0A09', surface: '#171513', ink: '#F2EEE6', mute: '#A39C91', accent: '#E5483F', accent2: '#C7302A', accent3: '#D8B98A', rule: '#F2EEE624' }),
  // The walls (bg), the safelight (red), the lamp's bloom above the frame (lamp), the dust it lights
  // (dust), the tray's crests (crest), the dust too near the lens to be sharp (near).
  scene: freeze({ bg: [0.043, 0.039, 0.035], red: [0.78, 0.19, 0.16], lamp: [1, 0.4, 0.32], dust: [1, 0.6, 0.5], crest: [1, 0.55, 0.45], near: [1, 0.45, 0.38] }),
  // The lens's film white point and the click's star (Outdoors → Photography).
  lens: freeze({ white: '#F2EEE6', accent: '#E5483F' }),
});

// sRGB hex → display [0, 1].
export const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

// A GLSL float literal: the number as written (0.043 stays 0.043, 1 becomes 1.0), so the constants
// compile to exactly the floats glsl/darkroom.js had.
const lit = x => (Number.isInteger(x) ? x.toFixed(1) : String(x));
const v3 = c => `vec3(${c.map(lit).join(', ')})`;
const d3 = h => `vec3(${rgb(h).map(v => v.toFixed(5)).join(', ')})`;

// GLSL: the darkroom's colours, and the lens's (display space).
export const photoGLSL = (p = PHOTO) => `
const vec3 DR_BG = ${v3(p.scene.bg)};
const vec3 DR_RED = ${v3(p.scene.red)};
const vec3 DR_LAMP = ${v3(p.scene.lamp)};
const vec3 DR_DUST = ${v3(p.scene.dust)};
const vec3 DR_CREST = ${v3(p.scene.crest)};
const vec3 DR_NEAR = ${v3(p.scene.near)};
const vec3 LN_WHITE = ${d3(p.lens.white)};
const vec3 LN_ACCENT = ${d3(p.lens.accent)};
`;
