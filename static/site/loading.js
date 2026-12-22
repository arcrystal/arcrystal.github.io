// Preparation belongs to the mounted page. Navigation, scrolling and focus
// remain native throughout. The cover has its own earlier opening:ready signal.
// visuals:ready tells diagnostics and layout observers when the rest has settled.
export function prepareVisuals({ scene, scope, motion }) {
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let timer, started;

  function check() {
    const still = !scene || motion.paused || reduced.matches || root.classList.contains('no-gl');
    const status = !still && scene.loadingStatus();
    if (still || status.ready || status.failed) {
      root.classList.add('visuals-ready');
      document.dispatchEvent(new Event('visuals:ready'));
      return;
    }
    // Stop polling if a driver or worker never responds. The renderer
    // retains its built-in fallbacks and the page remains fully interactive.
    if (performance.now() - started < 120000) timer = setTimeout(check, 100);
  }
  function start() {
    clearTimeout(timer);
    root.classList.remove('visuals-ready');
    started = performance.now();
    check();
  }
  scope.add(() => clearTimeout(timer));
  scope.add(motion.subscribe(start));
  scope.on(reduced, 'change', start);
  start();
}
