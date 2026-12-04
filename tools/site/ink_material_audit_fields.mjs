// CPU counterparts to the grouped head-frame texture and the reserve uniform.
import { materialGrowth } from '../../static/site/scene/ink-material-plan.js';
import { PLUMES } from '../../static/site/scene/ink-tank.js';
import { TILE_RESERVE, plumeTileFraction } from '../../static/site/scene/ink-tiles-plan.js';

export function pigmentScale(meta, time, bodyTimes) {
  const free = new Float64Array(meta.plumeCount);
  for (const [owner, site] of meta.sites.entries()) {
    free[site.plume] += meta.targetMass[owner] * (1 - materialGrowth(meta, bodyTimes?.[owner] ?? time, owner));
  }
  return PLUMES.map(({ id, file, white }) => {
    const reserve = TILE_RESERVE * (1 - plumeTileFraction(time, id, file, white));
    return free[id] > 1e-12 ? 1 + reserve * meta.plumeMass[id] / free[id] : 1;
  });
}

export function headFrame(plan, time, plume) {
  const { meta, headFrames } = plan;
  const key = Math.max(0, Math.min(1, time / meta.end)) * (meta.keys - 1);
  const lo = Math.floor(key), hi = Math.min(meta.keys - 1, lo + 1);
  return Array.from({ length: 8 }, (_, component) => {
    const at = key => headFrames[(key * meta.plumeCount + plume) * 8 + component];
    const v = at(lo) + (at(hi) - at(lo)) * (key - lo);
    return component >= 4 && component <= 6 ? Math.max(.012, v) : v;
  });
}

export function peakMass(meta, plume) {
  return (1 + TILE_RESERVE) * meta.peakCoreMass[plume];
}
