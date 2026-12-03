// Shared piece profiles and the knight's smooth carved volume, built off the
// page's thread. board3d.js uploads exactly the same fields used by formation.
self.onmessage = async ({ data }) => {
  try {
    const { LAYERS, PROF, bodyOf, profileField, sculptedHeadField } = await import(data.staunton);
    const all = new Float32Array(PROF.w * PROF.h * LAYERS.length);
    [...LAYERS].forEach((t, i) => all.set(profileField(bodyOf(t)), i * PROF.w * PROF.h));
    const head = sculptedHeadField();
    self.postMessage({ all, head }, [all.buffer, head.buffer]);
  } catch (e) { self.postMessage({ failed: String(e && e.stack || e) }); }
};
