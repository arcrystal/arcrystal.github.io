// Shared by the Racing shaders and the worker that prepares their trajectories.
// Keeping the schedule here lets the renderer load it without the simulation.
import { PALETTE, lineRGB } from './palette.js';

export const DEW = Object.freeze({
  seed: 41,
  // A click's ring of dawn (scene.js's DOM aperture is built on it): from the click at clear0, at the
  // farthest corner clearUp later, each point clear clearD after the ring.
  click: Object.freeze({ clear0: 0.84, clearUp: 0.18, clearD: 0.08 }),
});

export const SKY = Object.freeze({ c0: 0.35, span: 0.12, grow: 0.03, r: Object.freeze([2.2, 3.0, 3.8]), shard: 0.8 });

// end: the last explosion; cover: by when the nebulae reach their full size; cool: how long a swept-up
// gas takes to cool enough for its mist to condense.
export const SN = Object.freeze({
  end: 0.16, cover: 0.28, xst: 0.15, cool: 0.24,
  tauNi: 0.006, tauCo: 0.006 * 111.3 / 8.8, rise: 0.0035, epsCo: 0.174,
});

// The colours of the remnants' light (linear sRGB, brightest channel 1): Hα with [N II], [S II],
// [O III], and the mixes the eye sees, as Science's palette maps them (palette.js).
export const NEB_RGB = lineRGB(PALETTE);

export const CLICK = Object.freeze({ echo: Object.freeze([-0.13, 0.25]), spots: 0.1, kappa: 0.5, bead: 0.35, freeze: Object.freeze([0.3, 0.24]), split: 0.02, lag: 0.006, stagger: 0.01, fly: Object.freeze([0.04, 0.16]), open: 0.012 });

//   still: when the gas is drawn for the last time (transit.js GAS_STILL); grow0: when the pattern
//   begins to show (it grows as e^{σt} until its clumps start to fall, start ± jitter); tff: the free
//   fall at ρ0, between tffMin and tffMax; ell0: λ_J at ρ0 (px at 900 px tall), between ellMin and
//   ellMax; grid: the sampling of the gas (px); beta: the drop's volume per unit of gathered light;
//   rMax: the largest drop as a share of its λ_J; ism: the faint gas between the remnants; residual:
//   how much of the gas is left behind.
export const SPOTS = Object.freeze({
  still: 0.3, grow0: 0.22, start: 0.29, jitter: 0.02, tff: 0.055, tffMin: 0.035, tffMax: 0.16,
  ell0: 22, ellMin: 15, ellMax: 110, rho0: 1, grid: 8, beta: 0.2, rMax: 0.38, ism: 0.06, residual: 0.15, tile: 32,
});

export const FREEZE = Object.freeze({ f0: 0.52, f1: 0.78, stefan: 1.1e-4, through: 0.024, cleave: 0.006, wobble: 0.03 });

export const FIELD = Object.freeze({ path: 16, lag: 0.012, grid: 32, evac: 0.035 });
export const SHARD_TEXELS = 6;
