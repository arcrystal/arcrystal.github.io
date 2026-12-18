// Parallel to the relay wall are x and y. The hidden room is at positive z.
// Distances are in board squares, scaled to a 20 cm laboratory model.
export const PS_PER_RADIUS = 2 * .20 / 299792458 * 1e12;
export const DENSITY = [4, 7, 11, 16, 22];
export const PRECISION = [200, 100, 50, 25, 12.5]; // bin widths in ps
export const CENTER = .91;
export const VOLUME = { x: -.49, y: -.07, z: .49, step: 1/72, w: 72, h: 86, d: 60 };
export const RANGE = 2.45;

// Sample a different part of the wall with every pulse. A raster would only
// constrain one coordinate for the entire first line.
export function scanPath(n) {
  const spots = [];
  for (let y=0; y<n; y++) {
    for (let x=0; x<n; x++) {
      spots.push([-.90+1.8*x/(n-1), -.16+1.38*y/(n-1)]);
    }
  }
  let seed = 351;
  for (let i=spots.length-1; i>0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed%(i+1);
    [spots[i], spots[j]] = [spots[j], spots[i]];
  }
  return spots;
}
