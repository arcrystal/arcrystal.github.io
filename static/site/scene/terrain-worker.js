// Unpack the USGS field once. The paint and camera share this exact projection, and travel together
// in the texture keyed by viewport shape. The cloud bank is independent of screen size.
import { makeTerrain, makeDetail, mipChain, toHalf } from './terrain-plan.js';
import { makeCloudBank } from './cloud-bank.js';
import { makePaint } from './paint-plan.js';
import { appendFlight } from './peaks-flight.js';
import { loadMountains } from './white-mountains.js';
let field = null;
self.onmessage = async ({ data }) => {
  try {
    if (data.paint) {
      if (!field) return;
      const t0 = performance.now(), { W, H, phone, key } = data.paint;
      const p = appendFlight(makePaint(field, W, H, phone), field, W, H, phone);
      self.postMessage({ paint: { key, w: p.w, h: p.h, data: p.data, count: p.splashes.length, ms: performance.now() - t0 } }, [p.data.buffer]);
      return;
    }
    const t0 = performance.now();
    try {
      field = await loadMountains(data.N);
    } catch (error) {
      // A missing local asset shouldn't hold the whole homepage behind its loading screen.
      console.warn('White Mountains data unavailable, using the illustrated relief.', error);
      field = makeTerrain({ N: data.N === 1024 ? 384 : 512 });
    }
    const half = toHalf(field.data), d = makeDetail(), mips = mipChain(d.data, d.n).map(toHalf);
    const clouds = makeCloudBank();
    self.postMessage({ N: field.N, size: field.size, data: half, dn: d.n, detail: mips, clouds, ms: performance.now() - t0 },
      [half.buffer, clouds.data.buffer, ...mips.map(m => m.buffer)]);
  } catch (error) {
    self.postMessage({ error: String(error.stack || error) });
  }
};
