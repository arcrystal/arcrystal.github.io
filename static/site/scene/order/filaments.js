// Subdivisions finer than the geometric folds. Project a rolled cross
// section sideways in *material coordinates*. Two nearby turns can
// project on top of each other, split and rejoin along a sheet. These
// labels travel with the water, even through a turn at the camera.
import { random } from './passage.js';

export const EXTENT = 256,
  VARIANTS = 8,
  DENSITY = 12;

export function* filaments() {
  const lut = Float32Array.from({ length: 16384 }, (_, i) => Math.sin((i * 2 * Math.PI) / 16384));
  const wave = x => lut[(x * 2607.5946 + 65536) & 16383];
  const size = EXTENT,
    samples = size * 3,
    rng = random(5421);
  const bytes = new Uint8Array(size * size * VARIANTS);
  const line = new Float32Array(size);
  // Normalise the dye in the crest and its two thin skirts together
  // with the rolled section. Their mips then filter as one population.
  const core = Float32Array.from({ length: size }, (_, j) => {
    const v = (j + 0.5) / size;
    const x = 24.8 * (v - 0.5);
    return 0.047 * 6 * v * (1 - v) + 0.292 * 13.992 * Math.exp(-x * x);
  });
  for (let layer = 0; layer < VARIANTS; layer++) {
    const k = 6.28 * rng(),
      w = 7 + 6 * rng(),
      phase = 6.28 * rng();
    for (let i = 0; i < size; i++) {
      const u = i / (size - 1);
      line.fill(0);
      const lean = 0.49 * Math.sin(6.4 * u + k) + 0.24 * Math.cos(14.2 * u + phase);
      const a = w * u + phase,
        b = 7.3 * u + k,
        c = 0.62 * Math.cos(a * 1.43);
      for (let j = 0; j < samples; j++) {
        const v = (j + 0.5) / samples;
        const h = 4 * v * (1 - v);
        let x = v - 0.5;
        let z = 0.18 * wave(1.5708 + 9.3 * x + b) + 0.133 * wave(13 * x - a);
        x += h * (0.27 * lean + 0.142 * wave(6.4 * z + a + 4 * x));
        z += 0.084 * wave(15 * x + 1.5 * b);
        x += h * (0.071 * wave(17 * z + 9 * x + 2.14 * a) + 0.063 * wave(21 * x - c));
        z += 0.05 * wave(1.5708 + 32 * x + 1.53 * b);
        x += h * (0.019 * wave(37 * z - 1.63 * a) + 0.0067 * wave(1.5708 + 73 * z + 17 * x + b));
        const edge = Math.max(0, Math.abs(x) - 0.34);
        x -= Math.sign(x) * (edge - edge / (1 + 6.25 * edge));
        const q = (0.5 + x) * size - 0.5;
        const y = Math.floor(q);
        if (y < 0 || y >= size - 1) continue;
        line[y] += h * (1 - (q - y));
        line[y + 1] += h * (q - y);
      }
      // Concentrate pigment where turns overlap, leaving a thinner
      // skirt between them. Normalise AFTER focusing each column so
      // a rolled crest still carries its assigned share of the bank.
      let sum = 0;
      for (let j = 0; j < size; j++) {
        const v = (j + 0.5) / size;
        const h = line[j] + 0.49 * v * (1 - v);
        line[j] = Math.min(43, h * (0.47 + 0.127 * h));
        sum += line[j];
      }
      let error = 0;
      for (let j = 0; j < size; j++) {
        const n = error + (255 * (core[j] + (0.661 * size * line[j]) / sum)) / DENSITY;
        const value = Math.min(255, Math.round(n));
        error = n - value;
        bytes[(layer * size + j) * size + i] = value;
      }
    }
    yield bytes;
  }
}
