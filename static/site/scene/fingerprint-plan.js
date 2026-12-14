// An invented whorl. The spiral, shoulders and lower folds meet at two
// triangular deltas. All three are drawn in the same soft, tilted coordinate
// field so even a ridge that runs almost straight has a little give.
const { PI, abs, cos, exp, hypot, max, min, sin, sqrt } = Math;
const PITCH = .038;

function ease(t) {
  t = min(1, max(0, t));
  return t * t * (3 - 2 * t);
}

// [position along the curve, signed span]. Meet the ridge one pitch
// away with a common tangent, then leave a gap before starting again.
function fork(t, [at, span]) {
  const d = (t - at) / abs(span);
  if (d <= -1 || d >= .59) return 0;
  if (d > 0) return null;
  return Math.sign(span) * ease(1 + d);
}

const turns = [[3.032,.115], [5.322,-.091], [8.616,.066], [9.068,-.05]];
const shoulders = { 2:[-.304,.22], 4:[.834,-.19], 6:[-.955,.17], 8:[.08,-.15] };
const sides = { 2:[.16,.1], '-4':[.265,-.135] };
const folds = { 3:[.294,-.16], 6:[-.19,.132], 10:[.061,-.132] };

function ridges() {
  const paths = [];
  let points = [], id = 0;
  function cut() {
    const length = points.at(-1)?.s;
    if (length > .08) paths.push({ points, length, pieces:0 });
    points = [];
  }
  function point(u, v) {
    const tilt = exp(-1.95 * (u*u + v*v));
    let x = u - .435*v*tilt + .022*sin(7.6*v + 1.3);
    let y = v + .071*sin(4.6*u + 1.5)*tilt;
    x += .005*sin(12*v+3*u) + .0016*sin(55*v+14*u+id) + .002*sin(20*u-18*v);
    y += .006*cos(14*u-3*v) + .0017*cos(50*u-11*v+id) + .003*sin(18*v+25*u);
    // Clip each ridge separately, as if the pressure diminished at the edge.
    const r = hypot(x / (.764 * (1 - .05*y)), y);
    if (r > .983 + .016*sin(id*82) + .009*sin(34*x+29*y+id)) return cut();
    const prev = points.at(-1);
    points.push({x, y, s:prev ? prev.s + hypot(x-prev.x, y-prev.y) : 0});
  }

  for (let n=0; n<=2450; n++) {
    const turn = n/2450 * 10.75, a = turn*2*PI;
    let offset = 0;
    for (const branch of turns) {
      offset = fork(turn, branch);
      if (offset !== 0) break;
    }
    if (offset === null) { cut(); continue; }
    const r = .017 + PITCH * (turn + offset);
    point(r*cos(a), -.1 + 1.14*r*sin(a));
  }
  cut();

  // The outer turn ends above the core. Complete its left flank down
  // to the first delta, and run a short ridge along each delta's base.
  for (let j=-76; j<=68; j++) {
    const t = j/68;
    const x = t < 0 ? (.414 + PITCH*ease((-t-.78)/.33))*sqrt(1-.431*t*t) : .414-.078*t*t;
    point(-x, -.1+.31*t);
  }
  cut();
  for (const sign of [-1,1]) {
    for (let j=0; j<=90; j++) {
      const t = j/90;
      point(sign*(.314+.191*t), .21-.002*sin(t*3.1)+.072*t*t);
    }
    cut();
  }

  // Each shoulder travels up the left, over the tip, then down the right.
  for (let k=0; k<15; k++) {
    id++;
    const q = .453 + PITCH*k;
    function side(t, sign) {
      const branch = sides[k*sign];
      const offset = branch ? fork(t, branch) : 0;
      if (offset === null) return cut();
      const a = t-.31;
      const flare = .5*(a+sqrt(a*a+.0035))*(1.12+.045*k);
      const x = q + offset*PITCH - .046*ease(t/.32) + flare*ease(t/.14);
      point(sign*x, t-.1);
    }
    for (let i=90; i>0; i--) side(i/90, -1);
    for (let n=-142; n<=142; n++) {
      const a = n/284 * PI;
      const offset = shoulders[k] ? fork(a, shoulders[k]) : 0;
      if (offset === null) { cut(); continue; }
      const r = q + offset*PITCH;
      point(r*sin(a), -.1-1.14*r*cos(a));
    }
    for (let i=1; i<=90; i++) side(i/90, 1);
    cut();
  }

  for (let k=0; k<16; k++) {
    id++;
    for (let n=-100; n<=100; n++) {
      const x = .8*n/100, a = abs(x), b = max(0,a-.375);
      const offset = folds[k] ? fork(x, folds[k]) : 0;
      if (offset === null) { cut(); continue; }
      const y = .437 + .041*(k+offset) - (.166-.0028*k)*ease((a-.024)/.35)
        + (.94-.016*k)*(sqrt(.0045+b*b)-.067);
      point(x,y);
    }
    cut();
  }
  return paths;
}

// One row per dated mark. Split by arc length, then order whole segments
// left to right so their paths cross as little as possible on the way down.
// RGBA = position (y down), relative width, arrival of the elliptical wave.
export function fingerprintPlan(count=224, steps=64) {
  const paths = ridges();
  const core = paths[0].points[0];
  // Give each successive cut to the most underrepresented path.
  for (let i=0; i<count; i++) {
    let best, priority = 0;
    for (const path of paths) {
      const value = path.length / (path.pieces + .45);
      if (value > priority) { priority = value; best = path; }
    }
    best.pieces++;
  }

  const rows = [], stride = 4*(steps+1);
  let phase = 0;
  for (const {points, length, pieces} of paths) {
    phase += length;
    if (!pieces) continue;
    const span = length/pieces;
    let k = 1;
    for (let i=0; i<pieces; i++) {
      const data = new Float32Array(stride);
      const n = rows.length;
      // A few wider interruptions among hairline cuts.
      const gap = min(.24*span, .002 + .039*(.5+.5*cos(n*12.15+n*n*.63+phase*8))**11);
      const start = i ? i*span + gap : 0, end = (i+1)*span;
      let sumX = 0;
      for (let j=0; j<=steps; j++) {
        const s = start + (end-start)*j/steps;
        while (k < points.length-1 && points[k].s < s) k++;
        const a = points[k-1], b = points[k], f = (s-a.s)/(b.s-a.s);
        const x = a.x + (b.x-a.x)*f, y = a.y + (b.y-a.y)*f;
        data[4*j] = x;
        data[4*j+1] = y;
        data[4*j+2] = 1 + .08*sin(s*32+phase) + .04*cos(s*81+y);
        data[4*j+3] = min(1, hypot((x-core.x)/.76, y-core.y)/1.1);
        sumX += x;
      }
      rows.push({sumX, data});
    }
  }
  rows.sort((a,b) => a.sumX-b.sumX);
  const texture = new Float32Array(count*stride);
  // Uncurl towards the page baseline. Reversing the ascending curves
  // avoids folding a line through itself as its ends come into register.
  rows.forEach(({data},i) => {
    if (data[1]<=data[stride-3]) texture.set(data,i*stride);
    else for (let j=0; j<=steps; j++) {
      const offset=i*stride+4*(steps-j);
      for (let k=0;k<4;k++) texture[offset+k]=data[4*j+k];
    }
  });
  return texture;
}
