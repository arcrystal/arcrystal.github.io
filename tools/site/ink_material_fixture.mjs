import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { deserialize, serialize } from 'node:v8';
import { prepareInkMaterial } from '../../static/site/scene/ink-material-plan.js';

const viewports = [['desktop', 1440, 900, false], ['phone', 390, 844, true]];

export function loadAuditPlans(file) {
  if (file) return deserialize(readFileSync(file));
  const hashes = {};
  for (const name of ['ink-material-plan.js', 'ink-material-sampling.js', 'ink-sculpture.js', 'ink-assembly.js', 'ink-material-config.js', 'ink-material-anatomy.js', 'ink-tank.js', 'ink-tiles-plan.js', 'staunton.js',
    'ink-material-support.js', 'ink-material-membrane.js', 'ink-material-transfer.js', 'glsl/ink-material.js']) {
    const source = new URL('../../static/site/scene/' + name, import.meta.url);
    hashes[name] = createHash('sha256').update(readFileSync(source)).digest('hex');
  }
  const plans = viewports.map(([label, W, H, mobile]) => ({
    label, W, H, plan: prepareInkMaterial(W / H, mobile)
  }));
  return { hashes, plans };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const file = process.argv[2];
  if (!file) throw new Error('Usage: node tools/site/ink_material_fixture.mjs OUTPUT.bin');
  const data = serialize(loadAuditPlans());
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, data);
}
