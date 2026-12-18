// The same chronological skyline appears twice. Keep a choice on its own
// history entry, independent of scroll position. Only the explicit link from
// the band to the log passes that choice to a fresh page.
let nextSummit;
const dates = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

function remember(name) {
  if (history.state?.summit === name) return;
  try { history.replaceState({ ...history.state, summit: name }, ''); } catch (_) {}
}

export function skyline(fig, { scope }) {
  const peaks = [...fig.querySelectorAll('.sk-peak')].sort((a, b) => a.dataset.i - b.dataset.i);
  if (!peaks.length) return;
  const band = fig.closest('.band--outdoors');
  const section = fig.closest('#forty-eight');
  const select = fig.querySelector('select');
  const marker = fig.querySelector('[data-sk-marker]');
  const svg = fig.querySelector('.o-skyline');
  const glint = svg.querySelector('[data-sk-glint]');
  const date = fig.querySelector('[data-sk-date]');
  const rows = [...(section?.querySelectorAll('.o-hike') || [])];
  const path = location.pathname;
  svg.querySelector('.is-now')?.classList.remove('is-now');
  let current;
  let entry;

  function show(peak) {
    if (!peak || current === peak) return;
    current?.classList.remove('is-now');
    current = peak;
    peak.classList.add('is-now');
    const { name, ft, hike, date: iso, x, y, outing } = peak.dataset;
    glint.setAttribute('transform', `translate(${x} ${y})`);
    select.value = name;
    fig.querySelector('[data-sk-peak]').textContent = name;
    fig.querySelector('[data-sk-name]').textContent = name + ' · ';
    fig.querySelector('[data-sk-ft]').textContent = ft + ' ft';
    fig.querySelector('[data-sk-hike]').textContent = hike;
    date.dateTime = iso;
    date.textContent = dates.format(new Date(iso));
    if (marker) {
      entry?.classList.remove('is-chosen');
      entry?.querySelector('[aria-current]')?.removeAttribute('aria-current');
      entry = rows.find(row => row.dataset.outing === outing);
      entry.classList.add('is-chosen');
      for (const s of entry.querySelectorAll('[data-summit]')) {
        if (s.dataset.summit === name) s.setAttribute('aria-current', 'true');
      }
      marker.href = '#' + entry.id;
      marker.setAttribute('aria-label', `Find ${name} in the log, ${date.textContent}`);
      fig.querySelector('[data-sk-stats]').replaceChildren(...entry.querySelector('.o-hike-meta').cloneNode(true).childNodes);
    }
    remember(name);
  }

  const byName = name => peaks.find(peak => peak.dataset.name === name);
  const step = n => show(peaks[(Number(current.dataset.i) + n + peaks.length) % peaks.length]);

  if (band) {
    scope.on(document, 'section-leave', ({ detail }) => {
      const link = detail?.link;
      nextSummit = link?.hash === '#forty-eight' && band.contains(link) ? current.dataset.name : null;
    });
  }
  const incoming = section && location.hash === '#forty-eight' && !history.state?.summit && nextSummit;
  nextSummit = null;
  const restore = () => {
    if (location.pathname !== path) return;
    const saved = byName(history.state?.summit);
    const row = rows.find(row => '#' + row.id === location.hash);
    // A direct link to a hike picks its first summit. Following the marker
    // within an outing keeps the exact peak the visitor already selected.
    const chosen = saved || current;
    const target = row && chosen?.dataset.outing !== row.dataset.outing
      ? peaks.find(peak => peak.dataset.outing === row.dataset.outing)
      : chosen;
    show(target || byName(incoming) || peaks.at(-1));
    remember(current.dataset.name);
  };
  restore();
  scope.on(window, 'hashchange', restore);
  scope.on(window, 'popstate', restore);
  if (incoming) {
    // The router places the fragment after mount. Transfer its focus to
    // this outing, keeping the title, skyline and selected date together.
    scope.on(section, 'focus', () => {
      marker.focus({ preventScroll: true });
      if (marker.getBoundingClientRect().bottom > innerHeight) marker.scrollIntoView({ block: 'nearest' });
    }, { once: true });
  }

  for (const control of fig.querySelectorAll('button, select')) control.hidden = false;
  fig.classList.add('sk-ready');
  scope.on(select, 'change', () => show(byName(select.value)));
  for (const button of fig.querySelectorAll('[data-sk-step]')) {
    scope.on(button, 'click', () => step(Number(button.dataset.skStep)));
    scope.on(button, 'keydown', e => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.key === 'ArrowLeft') step(-1);
      else if (e.key === 'ArrowRight') step(1);
      else if (e.key === 'Home') show(peaks[0]);
      else if (e.key === 'End') show(peaks.at(-1));
      else return;
      e.preventDefault();
    });
  }
  scope.on(svg, 'click', e => {
    const face = e.target.closest('.sk-peak');
    if (face) return show(face);
    // A click above the ridge is still useful on a short or narrow screen.
    const { left, width } = svg.getBoundingClientRect();
    const i = Math.round((e.clientX - left) / width * (peaks.length + 1)) - 1;
    show(peaks[Math.max(0, Math.min(i, peaks.length - 1))]);
  });
}
