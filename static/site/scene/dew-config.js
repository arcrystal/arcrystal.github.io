// Shared by the Racing shaders and the worker that prepares their trajectories.
// Keeping the schedule here lets the renderer load it without the simulation.
import { PALETTE, lineRGB } from './palette.js';

// first: where the hold began when a click's galaxies were set (a wide screen, a narrow one). dew-plan.js
// makeEvents counts the giants' ends from it. Fixed, so the scroll's pace can change (holdStartP) without
// moving a click's drops.
export const DEW = Object.freeze({
  first: Object.freeze([-0.058018073067069076, 0.05905434526503084]),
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

// Scroll only. Let the first star catch the pulse as the instrument
// leaves. A wider interval between births on a phone gives the shells
// time to unfold before their parent discs start moving together.
export const NOVAE = Object.freeze({
  wide: Object.freeze([-.129, -.080, -.036, .018, .062, .102, .148]),
  tall: Object.freeze([-.129, -.043, .054, .133]),
});

// The discs the supernovae open into (dew-plan.js discPoint, glsl/dew.js dewDisc).
//   eye: how far off the camera stands, in disc radii (the near edge larger than the far one);
//   tilt: the inclinations, from nearly face on to nearly edge on, dealt out so no two match;
//   wind: how tightly the arms wind; turn: how far they turn as the disc grows (rad); slab: the
//   half-thickness sampled; layers: how many sheets sample it, for a disc seen steeply and one more face on.
export const DISC = Object.freeze({ eye: 2.9, tilt: [26, 74, 48, 66, 38, 79, 57], phoneTilt: [32, 74, 52, 66], wind: 2.1, turn: 0.9, slab: 0.066, layers: [7, 5] });

// The galaxies become a solar system (worlds-plan.js, glsl/worlds.js): the scroll only, a click keeps the
// drops below.
//   spin: how far each disc turns as it grows (rad); drift: how fast it turns on the clock (rad/s);
//   whirl: how much further it turns as it falls in, quickening as a skater does; wound: how much
//   tighter its arms wind meanwhile; fall: when the first disc starts to fall in, how much later each
//   next one does, how long one takes; still: when the last of the gas has been gathered.
//   split: when dust begins gathering on the arms of the first spirals;
//   from, settled: the worlds leave their places, and are on their orbits; samples: knots of a path to
//   its collision, and after it; dies: when the sun burns out; tip: when the camera, which looked down on
//   the system, tips over to the disc's own 70 degrees; until: by when the last has broken.
export const WORLDS = Object.freeze({
  spin: 3.4, drift: 0.07, whirl: 9.5, wound: 1.9, fall: Object.freeze([0.235, 0.014, 0.12]), still: 0.475,
  split: .186, from: 0.262, settled: 0.43, samples: Object.freeze([150, 12]),
  dies: Object.freeze([0.488, 0.53]), tip: Object.freeze([0.47, 0.54]), until: 0.63,
});
// The clock of everything that orbits, before the collisions and after (accretion-plan.js bakeClock, glsl
// acTimeOf): rate, the disc's units of time per unit of P once it is up to speed; slow, its share of that
// while the worlds circle and collide, so the breaking is seen; ramp, when it quickens. The debris is
// integrated from P from to P to.
export const BAKE = Object.freeze({ from: 0.56, to: 0.86, rate: 1320, slow: 0.3, ramp: Object.freeze([0.6, 0.74]) });

// The colours of the remnants' light (linear sRGB, brightest channel 1): Hα with [N II], [S II],
// [O III], and the mixes the eye sees, as Science's palette maps them (palette.js).
export const NEB_RGB = lineRGB(PALETTE);

export const CLICK = Object.freeze({ echo: Object.freeze([-0.13, 0.25]), spots: 0.1, kappa: 0.5, bead: 0.35, freeze: Object.freeze([0.3, 0.24]), split: 0.02, lag: 0.006, stagger: 0.01, fly: Object.freeze([0.04, 0.16]), open: 0.012 });

//   still: when a click's gas is drawn (the scroll's goes on to WORLDS.still); grow0: when the pattern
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
