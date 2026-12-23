// Each train brakes as hard as it accelerates. These are illustrative
// values in metres and seconds. The printed inset uses the live model too.
const LIMIT = 18;
const rates = [1, 1.4];
const initial = 300;
const trips = distance => rates.map(a => trip(distance, a));

export function trip(distance, rate, limit = LIMIT) {
  const peak = Math.min(limit, Math.sqrt(distance * rate));
  const ramp = peak / rate;
  const cruise = Math.max(0, (distance - limit * limit / rate) / limit);
  return { distance, rate, limit, peak, ramp, cruise, time: 2 * ramp + cruise };
}

export function atTime({ distance, rate, peak, ramp, time }, seconds) {
  const t = Math.max(0, Math.min(seconds, time));
  const edge = Math.min(t, time - t);
  const start = edge < ramp ? rate * edge * edge / 2 : peak * (edge - ramp / 2);
  return { x: t < time / 2 ? start : distance - start, speed: Math.min(peak, rate * edge) };
}

// Plot speed against distance, not a clock. Each ramp is an exact quadratic
// Bézier since x is quadratic in time while speed changes linearly.
export function profile({ distance, peak, ramp, limit, cruise }) {
  const dx = cruise ? 50 * peak * ramp / distance : 50;
  const h = 100 * peak / limit;
  return `M0 100Q0 ${100 - h/2} ${dx} ${100 - h}H${100 - dx}Q100 ${100 - h/2} 100 100`;
}

const metres = d => d.toLocaleString('en-US') + ' m';
const clock = t => t.toFixed(1) + ' s';
const profiles = trips(initial);
const names = ['Gentle', 'Quick'];

export const trainControls = `<div class="ab-trip" role="group" aria-label="Two illustrative train journeys">
  <div class="trip-stop">
    <label for="ab-distance">Distance to the next stop</label>
    <input type="range" id="ab-distance" min="100" max="1600" step="10" value="${initial}" aria-valuetext="${metres(initial)}" aria-describedby="ab-times" disabled>
    <output for="ab-distance">${metres(initial)}</output>
  </div>
  <div class="trip-speed" aria-hidden="true">
    <span>${LIMIT} m/s</span>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" fill="none">
      <path d="M0 0H100M0 100H100M25 0V100M50 0V100M75 0V100"/>
      <path class="trip-quick" d="${profile(profiles[1])}"/>
      <path class="trip-gentle" d="${profile(profiles[0])}"/>
    </svg>
    <i class="trip-gentle"></i><i class="trip-quick"></i>
  </div>
  <table id="ab-times">
    <caption class="sr-only">Both journeys have a speed limit of ${LIMIT} m/s. Braking matches acceleration.</caption>
    <thead><tr><th scope="col">Start</th><th scope="col">Trip</th><th scope="col">Time at top speed</th></tr></thead>
    <tbody>${profiles.map(({ rate, time, cruise }, i) =>
      `<tr><th scope="row" class="trip-${names[i].toLowerCase()}" title="${rate.toFixed(1)} m/s²">${names[i]}<span class="sr-only">, ${rate.toFixed(1)} m/s²</span></th><td>${clock(time)}</td><td>${clock(cruise)}</td></tr>`
    ).join('')}</tbody>
  </table>
</div>`;

// The train's headlight comes to rest at x=726. Pull the previous stop
// back along the rail and release it to run the quicker trip to that lamp.
const arrival = 726, span = 576;

export function mountTrain(about, scope, motion, moveTrain) {
  const panel = about.querySelector('.ab-trip');
  const sketch = about.querySelector('.ab-sketch');
  const cars = sketch?.querySelector('.ab-cars');
  if (!panel || !cars) return;
  const range = panel.querySelector('input');
  const value = panel.querySelector('output');
  const cells = panel.querySelectorAll('td');
  const paths = ['.trip-gentle', '.trip-quick'].map(name => panel.querySelector('path' + name));
  const dots = panel.querySelectorAll('i');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const scale = span / +range.max;
  const stops = document.createElementNS(sketch.namespaceURI, 'g');
  stops.setAttribute('class', 'trip-rail');
  stops.innerHTML = `<path d="M${arrival} 360H150"/><circle cx="${arrival}" cy="360" r="9"/>
    <circle cy="360" r="12"/><rect x="105" y="290" width="665" height="135"/>`;
  sketch.append(stops);
  const origin = stops.querySelector('circle:last-of-type');
  range.disabled = false;
  let journeys, frame = 0;
  const still = () => motion.paused || reduced.matches || about.matches('.in-flight,.pressing') ||
    !!panel.closest('.on-river');

  function rest() {
    if (!frame && !cars.style.translate) return;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    panel.classList.remove('trip-running');
    cars.style.removeProperty('translate');
    moveTrain(0);
  }
  function position(x){
    cars.style.translate=x+'px';
    moveTrain(x);
  }
  function show() {
    const d = range.valueAsNumber;
    journeys = trips(d);
    value.value = metres(d);
    range.setAttribute('aria-valuetext', metres(d));
    origin.setAttribute('cx', arrival - scale * d);
    journeys.forEach((journey, i) => {
      paths[i].setAttribute('d', profile(journey));
      cells[2*i].textContent = clock(journey.time);
      cells[2*i+1].textContent = clock(journey.cruise);
    });
  }
  function preview() {
    rest();
    show();
    if (!still()) position(-scale * range.valueAsNumber);
  }
  function run() {
    rest();
    if (still()) return;
    if (range.valueAsNumber !== journeys[0].distance) show();
    panel.classList.add('trip-running');
    const start = performance.now();
    function tick(now) {
      // The two markers share one accelerated clock. The train waits at
      // the station while the gentler profile completes its last metres.
      const t = (now - start) * .03;
      if (t >= journeys[0].time || still()) { rest(); return; }
      journeys.forEach((journey, i) => {
        const { x, speed } = atTime(journey, t);
        dots[i].style.left = 100 * x / journey.distance + '%';
        dots[i].style.bottom = 100 * speed / LIMIT + '%';
        if (i === 1) position(scale * (x - journey.distance));
      });
      frame = requestAnimationFrame(tick);
    }
    tick(start);
  }
  // The rail is a second pointer target for the same native control.
  // Its coordinates remain in the drawing's viewBox, including on resize.
  function drag(event) {
    if (!stops.hasPointerCapture(event.pointerId)) return;
    const x = new DOMPoint(event.clientX, event.clientY).matrixTransform(sketch.getScreenCTM().inverse()).x;
    range.valueAsNumber = (arrival - x) / scale;
    preview();
  }
  scope.on(stops, 'pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return;
    stops.setPointerCapture(e.pointerId);
    range.focus({ preventScroll: true });
    drag(e);
  });
  scope.on(stops, 'pointermove', drag);
  scope.on(stops, 'pointerup', e => { if (stops.hasPointerCapture(e.pointerId)) run(); });
  scope.on(stops, 'pointercancel', rest);
  scope.on(range, 'input', preview);
  scope.on(range, 'change', run);
  // Returning the thumb exactly to its origin can suppress native change.
  scope.on(range, 'pointerup', () => { if (!frame && cars.style.translate) run(); });
  scope.on(range, 'pointercancel', rest);
  scope.on(window, 'scroll', rest, { passive: true });
  scope.on(document, 'visibilitychange', rest);
  scope.on(reduced, 'change', rest);
  scope.add(motion.subscribe(rest));
  scope.add(() => { rest(); stops.remove(); range.disabled = true; });
  show();
}
