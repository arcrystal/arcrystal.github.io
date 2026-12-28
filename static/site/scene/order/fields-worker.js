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
    do result = tasks.next();
    while (!result.done);
    self.postMessage(result.value, transferList(result.value));
  } catch {
    // Network or worker failure. Build from the page's versioned modules.
    self.postMessage(null);
  }
};
