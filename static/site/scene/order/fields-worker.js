// One short-lived module worker, independent of viewport and theme.
self.onmessage = async ({ data: { version, cache } }) => {
  try {
    const entry = new URL('./prepare.js', import.meta.url);
    entry.search = version;
    if (version) {
      const helper = new URL('../worker-cache.js', import.meta.url);
      helper.search = cache;
      const { refreshOrderDependencies } = await import(helper.href);
      await refreshOrderDependencies(entry);
    }
    const { compilePassage, transferList } = await import(entry.href);
    const tasks = compilePassage();
    let result;
    // A slow device may need several seconds for the fields. Signal
    // actual completed stages, never a heartbeat from a separate timer.
    let checkpoint = performance.now();
    self.postMessage('progress');
    do {
      result = tasks.next();
      if (!result.done && performance.now() - checkpoint > 640) {
        self.postMessage('progress');
        checkpoint = performance.now();
      }
    } while (!result.done);
    self.postMessage(result.value, transferList(result.value));
  } catch {
    // Network or worker failure. Build from the page's versioned modules.
    self.postMessage(null);
  }
};
