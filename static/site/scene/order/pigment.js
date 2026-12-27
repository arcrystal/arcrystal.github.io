// Finite supplies in world space. A strip is a continuous population of
// parcels, labelled by (u,v) on a folded surface. Each label belongs to
// exactly one source and, for captured material, one receiver. Neither
// visibility nor tessellation is an input to the transport.
import { TALL } from '../staunton.js';
import { ease, clamp, random, mix, leads } from './passage.js';
import { inlets } from './currents.js';

const { cos, sin, hypot, min, max, PI } = Math;

// Source centres, half lengths and inclinations along the channel.
// Capture from the *same* bank on both sides of a bend. e5 and e2 use
// the actual submerged ends of the two photographed columns as well.
// Optional drifts give onset, end and a world displacement. The crest
// and its residual layers are swept out together, across the low turn
// and up the walls of the channel. The camera never enters this field.
function cap(i, radius, tilt, drift) {
  const [, , x, z] = leads[i];
  return [x, 1.34, z, radius, tilt, drift, i];
}
const beds = {
  e5: [
    cap(0, 1.17, 0.24),
    [-1.79, -0.55, 11.36, 2.9, 0.57],
    [0.82, -1.94, 8.44, 2.13, -0.33],
    [3.73, 3.57, 10.1, 1.75, -1.2],
  ],
  e2: [
    cap(1, 1.12, -0.63),
    [5.86, -1.34, 11.7, 1.98, 0.06],
    [3.61, -1.93, 8.41, 2.31, -0.71],
    [5.84, 2.52, 9.14, 2.44, 0.34, [3.14, 5.57, 1.47, -2.58, 1.16]],
    [2.5, 2.83, 7.1, 1.6, -0.12, [3.32, 5.25, -1.35, 1.14, -0.38]],
  ],
  g1: [
    [2.45, 3.97, 8.93, 2.28, 0.74, [3.51, 5.79, -0.28, 1.04, -0.33]],
    [6.19, 0.41, 6.89, 1.66, -0.49, [3.83, 5.74, -0.14, -0.88, 0.26]],
    [4.97, 5.72, 8.48, 2.24, 0.17],
    [2.59, 0.82, 5.71, 1.93, 0.94],
    [7.54, 2.43, 5.19, 2.59, 1.13],
    [5.84, 2.52, 9.14, 2.44, 0.34, [3.14, 5.57, 1.47, -2.58, 1.16]],
  ],
  h8: [
    [6.52, 5.92, 7.24, 2.44, -0.58],
    [9.89, 2.14, 9.33, 3.97, -0.94],
    [8.18, 0.36, 5.38, 2.11, -0.17],
    [3.75, 4.48, 5.19, 2.35, 0.18, [4.88, 7.71, -1.1, 2.88, 0.84]],
    [7.91, 3.62, 3.42, 2.86, 1.03],
    [7.42, 0.68, 10.8, 1.64, 0.28],
  ],
  f1: [
    [-0.58, 3.06, 6.11, 1.72, 0.78],
    [2.86, 0.36, 3.53, 2.39, -0.45, [6.32, 9.41, 1.63, -2.18, 0.63]],
    [-1.64, 1.62, 3.65, 2.42, -1.17, [7.82, 10.08, -0.17, 0.41, 0.43]],
    [1.11, 5.32, 3.65, 2.59, 0.07, [5.29, 8.24, -0.23, 0.93, 0.11]],
    [2.59, 0.82, 5.71, 1.93, 0.94],
  ],
  d8: [
    [3.9, 0.36, 0.42, 2.63, -0.65],
    [2.31, 3.55, 1.19, 3.55, 0.08],
    [-1.19, -1.63, 2.72, 2.74, 0.36],
    [-0.95, 2.51, 3.62, 1.84, 0.52, [6.72, 9.12, -0.63, 1.16, 1.61]],
    [1.42, -1.94, 4.81, 1.94, -0.98],
    [3.75, 4.48, 5.19, 2.35, 0.18, [4.88, 7.71, -1.1, 2.88, 0.84]],
  ],
  c7: [
    [-1.19, -1.63, 2.72, 2.74, 0.36],
    [-0.95, 2.51, 3.62, 1.84, 0.52, [6.72, 9.12, -0.63, 1.16, 1.61]],
    [-3.24, 0.33, 5.22, 2.19, 0.85],
    [0.94, -1.26, 5.76, 2.36, 0.41],
    [-1.19, 1.16, 2.04, 1.58, -0.72, [7.35, 10.12, -0.28, -3.84, -0.58]],
  ],
  c8: [
    [-4.76, 0.78, 1.12, 2.59, 0.32, [7.31, 9.89, -1.76, -2.7, 0.85]],
    [-5.47, 3.42, -2.72, 3.25, 1.31, [6.4, 9.26, 0.27, 4.53, -1.23]],
    [-2.56, -1.1, -2.81, 2.51, -0.52],
    [-0.59, 3.32, -1.84, 2.38, 0.09, [7.69, 11.72, 1.31, 3.97, -2.31]],
    [-1.19, 1.16, 2.04, 1.58, -0.72, [7.35, 10.12, -0.28, -3.84, -0.58]],
  ],
  e1: [
    // The lower curl turns out below the king's collar as the
    // heavier returns to the two knights cross behind it.
    [-0.04, -1.32, 1.17, 2.27, -0.11, [10.4, 11.35, 1.38, -0.53, -0.28]],
    [-2.95, 2.94, -1.47, 1.81, 0.21, [8.42, 11.36, -2.68, 3.34, -0.96]],
    [1.74, 2.98, 1.56, 2.83, -0.86, [6.67, 9.11, 1.67, 1.71, -0.23]],
    [1.87, 0.58, -3.45, 3.74, 0.27, [7.78, 11.29, 3.34, -2.56, -1.97]],
    [-1.83, -1.65, -2.51, 2.08, -0.11],
    [-1.64, 1.62, 3.65, 2.42, -1.17, [7.82, 10.08, -0.17, 0.41, 0.43]],
  ],
  b8: [
    [-12.1, -0.9, -4.4, 4.6, 0.67],
    [-8.71, 6.24, -6.3, 4.91, 0.23],
    [-4.76, 0.78, 1.12, 2.59, 0.32, [7.31, 9.89, -1.76, -2.7, 0.85]],
    [-7.24, -3.14, -6.75, 3.32, 0.11],
    [-3.25, 6.13, -2.54, 3.94, -0.45, [7.16, 11.4, -2.28, 1.32, -1.53]],
    [-1.18, 2.86, -8.71, 3.43, 0.57],
    [-13.48, 3.56, -2.74, 3.98, -1.23],
    [-0.64, -2.58, -5.34, 4.5, -0.48],
    [-5.47, 3.42, -2.72, 3.25, 1.31, [6.4, 9.26, 0.27, 4.53, -1.23]],
    [-15.3, -3.66, -1.73, 3.93, 0.7],
    [4.38, 4.32, -6.36, 4.55, -0.58],
    [6.42, -3.34, -8.75, 4.86, -0.25],
  ],
  b1: [
    [10.26, -1.48, 1.83, 4.57, 0.23],
    [8.22, 4.29, 0.67, 4.32, -0.86],
    [2.86, 0.36, 3.53, 2.39, -0.45, [6.32, 9.41, 1.63, -2.18, 0.63]],
    [4.4, -3.2, 1.06, 3.4, 0.37],
    [2.48, 4.85, -2.37, 3.66, 0.31, [7.55, 11.63, 3.89, 2.33, -2.07]],
    [1.87, 0.58, -3.45, 3.74, 0.27, [7.78, 11.29, 3.34, -2.56, -1.97]],
    [6.24, -1.7, -5.31, 3.58, 1.22],
    [1.74, 2.98, 1.56, 2.83, -0.86, [6.67, 9.11, 1.67, 1.71, -0.23]],
  ],
};

const finish = {
  e2: 6.55,
  g1: 8.06,
  h8: 9.48,
  f1: 10.87,
  d8: 11.38,
  c7: 11.76,
  c8: 13.72,
  e1: 14.4,
  b8: 13.55,
  b1: 13.69,
};
export const featured = o => !!(o.star || o.guard);
export const collection = o => {
  const start = o.guard ? (o.black ? 7.12 : 7.03) : o.start;
  // A distant column spans several squares and has a much longer
  // return current. Keep it suspended through the foreground pass.
  const length = o.size > 4 ? 1.63 : 1;
  const end = o.guard ? (o.black ? 11.94 : 11.71) : o.start + o.span * length;
  // Include a short residence time for the last returning eddy even
  // on a thin square. Complete the last seal before landing.
  const stop = !o.tile && featured(o) ? finish[o.id] : min(o.land, end + (o.tile ? 0.075 : 0.16) * o.span);
  return { start, end, stop };
};

// du has density 6u(1-u) so the cumulative mass is a cubic. Integrate
// analytically, including the partial section under the advancing lip.
export function inventory(bank, t) {
  const entry = inlets[bank.cap];
  const total = bank.initial;
  const released = entry ? entry.released(t) : 1;
  const received = entry ? entry.received(t) : 1;
  return {
    pending: total * (1 - released),
    jet: total * (released - received),
    unclaimed: max(0, total * received - bank.take),
    share: min(1, 5 * received),
  };
}

export function transferred(fold, t) {
  const { depart, arrive, sweep, mass, bank } = fold;
  const share = bank.cap < 0 ? 1 : inventory(bank, t).share;
  const gone = mass * ease(depart, depart + sweep, t);
  const caught = mass * ease(arrive, arrive + sweep, t);
  return { free: mass * share - gone, travelling: gone - caught, caught };
}

const supply = { N: 3.11, P: 0.484, B: 0.753, R: 0.966, Q: 0.984, K: 1.217, S: 0.68 };
const colors = (o, j) => (o.black ? 1 : 0) + '/' + j.slice(0, 3).join('/');

// A common, low current supplies the smaller squares. The more distant
// back ranks pass through a larger, less concentrated stratum.
// A pair of intertwining streams on each side of the shot. Neighbouring
// files draw from common bends. The high crests lie beyond the dolly.
function outlying(o) {
  const side = Math.sign(o.x0);
  const next = Math.round(o.z0 / 4.8);
  const high = o.size > 3;
  const inlet = (j, i) => {
    // Ivory from the westernmost print curls into c1. The right-hand
    // mouth supplies two squares on the near edge of the board.
    if (j === 2 && !high && !o.black && !o.tile && side < 0 && i === 1)
      return cap(2, 1.53, -0.25, [2.86, 4.74, -1.37, 0.72, 1.42]);
    if (j === 2 && o.black && o.tile && side > 0 && i === 1)
      return cap(3, 1.86, 0.68, [2.82, 4.88, 1.93, 2.07, 3.39]);
    const k = j * 2.14 + i * 3.87 + side + (o.black ? 4.6 : 0);
    const z = j * 4.8 + sin(k) * 1.14;
    if (o.tile)
      return [
        side * (3.8 + 2.2 * i + 1.61 * cos(k)),
        -4.42 + 0.74 * cos(k - 3),
        z,
        2.45 + 0.77 * sin(k + 1),
        sin(k + 2) * 0.4,
      ];
    const wall = (high ? 14.61 : 10) + 2.34 * cos(k + 3);
    return [side * (wall + i * 1.2), 0.75 + 3.84 * cos(k + 0.5), z, 3.86 + cos(k), 0.91 * sin(k + 0.41)];
  };
  const j = next + (o.z0 > next * 4.8 ? 1 : -1);
  return o.tile ? [inlet(next, 0), inlet(j, 1)] : [inlet(next, 0), inlet(next, 1), inlet(j, 0)];
}

export function reservoirs(bodies, anatomy) {
  const banks = [],
    receivers = [],
    named = new Map();
  const rng = random(9284);
  const bank = (o, row) => {
    const key = colors(o, row);
    if (named.has(key)) return named.get(key);
    const [x, y, z, r, tilt, drift, cap = -1] = row;
    const b = {
      id: banks.length,
      black: o.black,
      cap,
      pos: [x, y, z],
      radius: r,
      tilt,
      drift,
      seed: rng() * 2 * PI,
      bearing: (rng() - 0.5) * 2.37,
      take: 0,
      folds: [],
    };
    banks.push(b);
    named.set(key, b);
    return b;
  };
  for (const o of bodies) {
    const special = featured(o);
    const rows = special ? beds[o.id] : outlying(o);
    const pools = rows.map(row => bank(o, row));
    const { start, end, stop } = collection(o),
      span = end - start;
    const routes = anatomy[o.kind];
    const total = routes.reduce((v, guide) => v + guide.weight, 0);
    // Equivalent cross section in square world units. The excess mass
    // of the distant giants is compressed as they come back to file.
    const mass =
      supply[o.kind] * (o.tile && !special ? 0.54 : 1) * o.size ** (special ? 2 : 1.12) * (o.black ? 1 : 0.815);
    const receiver = { o, start, end, stop, last: start, mass, folds: [], pools, height: TALL[o.kind] || 0.16 };
    receivers.push(receiver);
    const rand = random(1487 + 171 * o.index);
    const phase = Math.floor(rand() * pools.length);
    for (let j = 0; j < routes.length; j++) {
      const guide = routes[j],
        b = pools[(j + phase) % pools.length];
      let when = guide.arrival + 0.052 * (rand() - 0.5);
      if (o.kind === 'N') {
        // Separate the first, light circuit from the two heavy returns.
        when +=
          0.014 - 0.077 * ease(0.435, 0.296, when) - 0.099 * ease(0.826, 0.641, when) * ease(0.411, 0.548, when);
      } else if (!o.tile) when -= 0.082 * ease(0.64, 0.35, when);
      if (o.guard) when += 0.023 - 0.012 * when;
      // Bring the deep fold over the shoulder while there is still a
      // clean view through it to the next piece.
      if (o.kind === 'N' && special) when -= (o.guard ? 0.011 : 0.021) * ease(0.65, 0.82, guide.arrival);
      if (o.tile) when = when * 0.95;
      // Narrow the first few lips in time. Give the faint scaffolding
      // a beat in open water before the two large returns overtake it.
      const first = o.kind === 'N' ? ease(0.524, 0.432, guide.arrival) : 0;
      when -= first * (0.081 + 0.048 * ease(0.32, 0.425, guide.arrival));
      const contour = o.kind === 'N' ? ease(0.475, 0.545, guide.arrival) * ease(0.733, 0.666, guide.arrival) : 0;
      const surge = ease(0.59, 0.613, guide.arrival - (guide.fringe ? 0.039 : 0));
      const upper = guide.fringe && guide.arrival > 0.58;
      when += contour * mix(upper ? -0.116 : -0.046, 0.036, surge);
      const dist = hypot(b.pos[0] - o.x0, b.pos[1] - o.y0, b.pos[2] - o.z0) / o.size;
      const sweep =
        min((o.kind === 'N' ? 0.079 : 0.202) + 0.118 * rand(), 1.94 * (1 - when), 1.18 * when) *
        span *
        (1 - 0.55 * first - 0.41 * contour);
      // The far edge of a returning wave stays in circulation longer.
      // Its head can have settled before its last outward branch lands.
      // Give the mane and the last turn of the plinth the widest detour.
      const last = guide.arrival;
      const curl =
        o.kind === 'N'
          ? guide.fringe
            ? ease(0.69, 0.875, last)
            : 0.12 * ease(0.766, 0.895, last)
          : 0.49 * ease(0.765, 0.946, last);
      const delay = (stop - end) * curl * (0.55 + 0.28 * sin(1.17 * j + o.seed));
      const arrive = start + span * when - 0.5 * sweep + delay;
      const flight =
        span * (1 - 0.235 * contour) * min(special ? 0.442 : 0.27, 0.163 + 0.032 * dist + 0.066 * rand());
      const depart = max(
        start + 0.021 * span * rand(),
        arrive - flight - 0.29 * delay,
        b.cap >= 0 ? inlets[b.cap].ready + 0.047 : 0,
      );
      const fold = {
        guide,
        bank: b,
        owner: o.index,
        mass: (mass * guide.weight) / total,
        depart,
        arrive,
        sweep,
        phase: rand() * 2 * PI,
        reverse: rand() < 0.5 && !guide.forward,
        turn: (rand() > 0.46 ? 1 : -1) * (0.54 + 0.87 * rand()),
      };
      receiver.last = max(receiver.last, arrive + sweep);
      b.take += fold.mass;
      b.folds.push(fold);
      receiver.folds.push(fold);
    }
  }
  // Allocate the quartet *after* sharing. A second receiver cannot
  // withdraw pigment that is already travelling to its neighbour.
  for (const bank of banks) {
    bank.free = 4 * bank.take;
    bank.initial = bank.free + bank.take;
  }
  return { banks, receivers };
}

// Fraction of the descent still to go, independent of the amount
// captured. The descent carries whole banks below the playing surface.
export const suspended = t => 1 - ease(10.68, 14.62, t);

// The slow, unclaimed part rides with its bank. The inlet banks stay
// tied to Photography until their stems have left the top of the shot.
// On the crane the free ink is swept below and out past the four rails.
export function bankPosition(b, t, caps, out = [0, 0, 0]) {
  const { pos, seed: k, radius: r, cap } = b;
  const time = 0.36 * t + k;
  const settle = 1 - suspended(t);
  const inlet = cap >= 0 && caps?.[cap];
  const tether = inlet ? 1 - ease(cap < 2 ? 2.39 : 2.81, 3.51, t) : 0;
  const coast = 1.65 * r * settle;
  const a = Math.atan2(pos[2], pos[0]);
  out[0] = pos[0] + r * 0.19 * sin(time) + cos(a) * coast;
  out[1] = pos[1] + r * 0.176 * cos(time * 1.31) + 0.16 * sin(k + t * 0.58);
  out[2] = pos[2] + r * 0.163 * sin(time * 0.87) + sin(a) * coast;
  if (b.drift) {
    const [from, to, x, y, z] = b.drift;
    const current = ease(from, to, t);
    out[0] += current * x;
    out[1] += current * y;
    out[2] += current * z;
  }
  out[1] = mix(out[1], -5.5 - r, settle);
  if (tether) for (let j = 0; j < 3; j++) out[j] = mix(out[j], inlet[j], tether);
  return out;
}

// Evaluate the four populations independently of view or render order.
// Only splitting the delivered mass between liquid and solid needs
// quadrature. The three totals above are exact even between samples.
export function account(receiver, t, locked) {
  let free = 0,
    travelling = 0,
    liquid = 0,
    solid = 0;
  for (const f of receiver.folds) {
    const d = transferred(f, t);
    free += d.free;
    travelling += d.travelling;
    if (d.caught === 0) continue;
    if (t >= receiver.stop) {
      solid += d.caught;
      continue;
    }
    let set = 0;
    const end = clamp((t - f.arrive) / f.sweep);
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * end,
        b = ((i + 1) / 48) * end;
      set += f.mass * (ease(0, 1, b) - ease(0, 1, a)) * locked(receiver, f, (a + b) * 0.5, t);
    }
    solid += set;
    liquid += d.caught - set;
  }
  return { free, travelling, liquid, solid };
}
