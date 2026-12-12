// Outdoors → Photography's plan, off the page's thread: the window's light sources (census) thinned to
// the discs that will draw them (select), as texels (planTexels). lens-resources.js spawns it with the
// page's versioned URL of lens-plan.js, which imports nothing, so ?v= is never lost.
self.onmessage = async ({ data }) => {
  const { plan, W, H, world, key, keep } = data;
  try {
    const { census, select, planTexels } = await import(plan);
    const sel = select(W, H, census(W, H, world), { keep });
    const tex = planTexels(sel);
    self.postMessage({ key, data: tex.data, n: tex.height, stats: sel.stats }, [tex.data.buffer]);
  } catch (e) { self.postMessage({ key, error: String(e && e.stack || e) }); }
};
