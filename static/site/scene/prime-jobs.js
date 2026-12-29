// The opening has its own renderer. Only the subsequent chapters need
// these WebGL programs. Match their blend and attachment formats so that
// Metal can reuse the pipelines when the main canvas draws them.
import { VORTEX_JOBS } from './vortex.js';
import { AFTERIMAGE_JOBS } from './afterimage.js';
import { UNIT_PROGRAMS } from './glsl/units.js';
import { VERTEX, PEAKS_JOB } from './glsl/index.js';
import { BOARD3D_FS, BOARD3D_BLIT } from './glsl/board3d.js';

export function collectPrimeJobs() {
  return [
    ...VORTEX_JOBS.map(({ name, vs, fs }) => ({
      name, vs, fs,
      depth: name === 'stormLight' || name === 'stormResolve' ? 0 : 16,
      blend: name === 'stormLight' ? 'opaque' : 'over',
      grid: true,
    })),
    PEAKS_JOB,
    ...AFTERIMAGE_JOBS.map(({ name, vs, fs }) => ({
      name, vs, fs, depth: 24,
      blend: ['nightSky', 'studio'].includes(name) ? 'opaque'
        : ['sidereal', 'echoes', 'dust', 'transportLight'].includes(name) ? 'add' : 'over',
    })),
    ...Object.entries(UNIT_PROGRAMS).map(([name, { vs, fs, blend }]) => ({ name, vs, fs, blend, depth: 0, grid: true })),
    { name: 'board', vs: VERTEX, fs: BOARD3D_FS, depth: 0, blend: 'opaque' },
    { name: 'boardBlit', vs: VERTEX, fs: BOARD3D_BLIT, blend: 'over' },
  ];
}
