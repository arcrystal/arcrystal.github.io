// Light and water content in a bank of fair-weather cumulus. Built
// entirely in the terrain worker. Keep its sequence independent of
// the terrain, the camera path and the aspect-dependent paint plan.
function rng(seed) {
  return () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// Valley fog and the summer cloud towers use opposite views of one
// volume. The horizontal directions wrap. Leave both vertical ends
// transparent so the wind can bend the bank without exposing a box.
// R is the water content. G, B and A are the fractions of light that
// reach each voxel from overhead and from two sides of the range.
export function makeCloudBank() {
  const n = 128, layers = 32, plane = n*n, count = plane*layers;
  const water = new Float32Array(count).fill(-1);
  const data = new Uint8Array(4*count), random = rng(1978);
  const wrap = n - 1;
  function billow(x, y, z, width, height) {
    const end = Math.min(layers - 1, Math.ceil(z + 1.4*height));
    const r = Math.ceil(1.4*width);
    for (let k = Math.max(1, Math.floor(z - 1.4*height)); k < end; k++) {
      const top = 1 - ((k-z)/height)**2;
      for (let j = Math.floor(y)-r; j <= y+r; j++) {
        const slice = top - ((j-y)/width)**2;
        if (slice < -1) continue;
        const row = k*plane + (j & wrap)*n;
        for (let i = Math.floor(x)-r; i <= x+r; i++) {
          const at = row + (i & wrap);
          water[at] = Math.max(water[at], slice - ((i-x)/width)**2);
        }
      }
    }
  }
  // Small updrafts form lobes around the rim of a larger one. Their
  // shared base dissolves into gaps between the separate columns.
  for (let i = 0; i < 57; i++) {
    const x = n*random(), y = n*random(), z = 8+4*random();
    const r = 8+10*random(), rise = 5+7*random();
    billow(x, y, z, r, rise);
    for (let j = 0; j < 9; j++) {
      const a = 6.283185*random(), h = .12+.92*random();
      const d = r*(1.1-.54*h)*(.4+.69*random());
      const size = 3+4.6*random();
      const u = x+d*Math.cos(a), v = y+d*Math.sin(a), w = z+rise*h;
      billow(u, v, w, size, size*.88);
      billow(u+size*.6, v-size*.53, w+size*.42, size*.56, size*.47);
    }
  }
  // Erode the soft boundaries at two scales. The lattice wraps at the
  // same seam as the billows, including interpolation across that seam.
  for (const cell of [8, 2]) {
    const size = n/cell, mask = size-1;
    const lattice = new Float32Array(size*size*(layers/cell+1));
    for (let i = 0; i < lattice.length; i++) lattice[i] = random()-.5;
    const lerp = (a, b, f) => a+(b-a)*f;
    const strength = cell === 8 ? .82 : .41;
    for (let k = 1; k < layers-1; k++) {
      const v = k/cell, fz = v%1;
      for (let j = 0; j < n; j++) {
        const u = j/cell, fy = u%1;
        const a = Math.floor(v)*size*size + Math.floor(u)*size;
        const b = Math.floor(v)*size*size + ((Math.floor(u)+1)&mask)*size;
        const row = k*plane + j*n, slab = size*size;
        for (let i = 0; i < n; i++) {
          if (water[row+i] < -.88) continue;
          const x = Math.floor(i/cell), y = (x+1)&mask, fx = i/cell-x;
          const lo = lerp(lerp(lattice[a+x],lattice[a+y],fx),lerp(lattice[b+x],lattice[b+y],fx),fy);
          const hi = lerp(lerp(lattice[a+slab+x],lattice[a+slab+y],fx),lerp(lattice[b+slab+x],lattice[b+slab+y],fx),fy);
          water[row+i] += strength*lerp(lo,hi,fz);
        }
      }
    }
  }
  // Integrate light once, from the sky down. A slanting beam covers
  // more distance per layer. Share its attenuation across adjacent
  // columns to soften the penumbra and preserve silver edges.
  for (let k = layers-1; k >= 0; k--) {
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const voxel = k*plane+j*n+i, at = voxel*4;
      const d = Math.min(1, Math.max(0, water[voxel]+.26));
      const density = d*d*(3-2*d)*Math.min(1,k/5,(layers-1-k)/3);
      data[at] = Math.round(255*density);
      if (k === layers-1) {
        data[at+1] = data[at+2] = data[at+3] = 255;
        continue;
      }
      const above = at+4*plane, west = above+4*(((i-1)&wrap)-i);
      const nw = west+4*n*(((j+1)&wrap)-j), sw = west+4*n*(((j-1)&wrap)-j);
      const tau = Math.exp(-.28*density);
      data[at+1] = Math.round(data[above+1]*tau);
      data[at+2] = Math.round((.48*data[west+2]+.52*data[nw+2])*tau*tau);
      data[at+3] = Math.round((.32*data[west+3]+.68*data[sw+3])*tau*tau);
    }
  }
  return { n, layers, data };
}
