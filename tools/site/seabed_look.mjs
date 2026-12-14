#!/usr/bin/env node
// Follow the warm sand from the bottom of the frame to the Chess paper.
// Compare two fixed patches in the left margin, clear of the board and header.
//   node tools/site/seabed_look.mjs [--size 1280x800@1] [--out DIR] [--base URL]
// Requires ffmpeg and the local site. Set NOSHOOT=1 to reuse the PNGs.
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';

const { values: o } = parseArgs({ options: {
  size: { type: 'string', default: '1280x800@1' },
  out: { type: 'string', default: '/tmp/seabed-look' },
  base: { type: 'string', default: 'http://127.0.0.1:8100' },
} });
const [W, H] = o.size.split('@')[0].split('x').map(Number);
const phases = [1.04, 1.085, 1.11, 1.135, 1.15, 1.17, 1.196];
if (!process.env.NOSHOOT) {
  execFileSync(process.execPath, ['tools/site/seam_shots.mjs', '--seam', 'ink', '--size', o.size,
    '--at', phases.join(','), '--out', o.out, '--base', o.base], { stdio: 'inherit' });
}

function patch(raw, row) {
  let red = 0, green = 0, blue = 0, count = 0;
  for (let y = Math.floor(H * row); y < H * (row + .1); y++) {
    for (let x = Math.floor(.012 * W); x < .048 * W; x++) {
      const i = 3 * (y * W + x);
      red += raw[i];
      green += raw[i + 1];
      blue += raw[i + 2];
      count++;
    }
  }
  const luma = (.2126 * red + .7152 * green + .0722 * blue) / count;
  const warmth = (red - blue) / count;
  return { luma, warmth };
}

const format = ({ luma, warmth }) => `luma ${luma.toFixed(1)}  R−B ${warmth.toFixed(1)}`;
for (const P of phases) {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', `${o.out}/P${P}.png`, '-vf', `scale=${W}:${H}`,
    '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 3 * W * H });
  const top = patch(raw, .21), bottom = patch(raw, .78);
  console.log(`P ${P.toFixed(3)}  top ${format(top)}  bottom ${format(bottom)}  Δluma (bottom − top) ${(bottom.luma - top.luma).toFixed(1)}`);
}
