function send(packet) {
  const transfer = packet.records ? [packet.records.buffer] : packet.done ?
    [packet.ledger.buffer, packet.massBook.buffer, packet.tileBook.buffer,
      packet.tileDonors.buffer, ...(packet.headFrames ? [packet.headFrames.buffer] : [])] : [];
  self.postMessage(packet, transfer);
}

self.onmessage = async ({ data }) => {
  try {
    const planner = data.planner || new URL('./ink-material-plan.js', import.meta.url).href;
    const cache = data.cache || new URL('./worker-cache.js', import.meta.url).href;
    if (new URL(cache).origin !== self.location.origin) throw Error('Ink cache helper must use the worker origin');
    const { planCache, refreshInkMaterialDependencies } = await import(cache);
    const plans = planCache('ink', import.meta.url);
    const key = JSON.stringify([data.aspect, !!data.mobile, data.headCells]);
    const cached = await plans.load(key);
    if (cached?.end?.done && cached.meta?.keys > 0 && cached.meta.keys === cached.records?.length &&
        cached.records.every(frame => frame instanceof Uint16Array && frame.length === cached.meta.count * 8)) {
      self.postMessage({ meta: cached.meta });
      cached.records.forEach((records, key) => send({ key, records }));
      send(cached.end);
      return;
    }
    await refreshInkMaterialDependencies(planner);
    const { prepareInkMaterial } = await import(planner);

    // Keep streaming the frames while the worker owns their buffers. Snapshot
    // the initial metadata before the planner appends its diagnostics.
    let meta, end;
    const { records } = prepareInkMaterial(data.aspect, !!data.mobile, packet => {
      if (!plans.available) { send(packet); return; }
      if (packet.meta) meta = { ...packet.meta };
      if (packet.done) end = packet;
      else self.postMessage(packet);
    }, {}, { headCells: data.headCells });
    // The main thread terminates this worker on receipt of the last packet.
    if (end) {
      await plans.save(key, { meta, records, end });
      send(end);
    }
  } catch (error) {
    self.postMessage({ failed: true, error: String(error?.stack || error) });
  }
};
