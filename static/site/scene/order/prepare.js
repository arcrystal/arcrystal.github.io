// Compile one three-dimensional description of the entire passage. It is
// independent of the screen, theme, GL device and position on the clock.
// Each yield is also a place to give the page back if workers are blocked.
import { TYPES } from '../staunton.js';
import { cast, ease, random } from './passage.js';
import { filaments } from './filaments.js';
import { sculpt } from './sculpt.js';
import { volume } from './volume.js';
import { guides, KNOTS } from './anatomy.js';
import { reservoirs, SUPPLY } from './pigment.js';
import { apertureMap } from './illumination.js';
import { deposition } from './deposition.js';

export function* compilePassage() {
  const models = { pawn: sculpt('P', true) },
    fields = {},
    paths = {};
  let rows = 0;
  for (const k of [...TYPES, 'S']) {
    yield;
    if (k !== 'S') {
      models[k] = sculpt(k);
      yield;
      fields[k] = volume(models[k]);
      yield;
    }
    paths[k] = guides(k, models[k], fields[k]);
    for (const guide of paths[k]) {
      guide.row = rows;
      rows += 4;
    }
  }
  yield;
  const atlas = new Float32Array(rows * KNOTS * 4);
  for (const list of Object.values(paths))
    for (const { points, landing, freedom, row } of list)
      for (let i = 0; i < KNOTS; i++) {
        atlas[4 * (row * KNOTS + i) + 3] = freedom[i];
        for (let j = 0; j < 12; j++)
          atlas[4 * ((row + Math.floor(j / 3)) * KNOTS + i) + (j % 3)] =
            j < 9 ? points[i * 9 + j] : landing[i * 3 + j - 9];
      }
  const all = cast();
  const { banks, receivers } = reservoirs(all, paths);
  const deposits = deposition();
  for (const body of receivers) {
    yield;
    // Choose one sampling demand for all the tributaries of a pulse.
    // Until their fork they cover identical geometry and labels. Use
    // the mean line load after division to bound the cost of filling
    // deep, tightly folded sections without undersampling the lip.
    const { o } = body;
    for (const f of body.folds) {
      const length = f.routes.reduce((s, g) => s + g.length, 0) / f.routes.length;
      // Subdivide by the size of the carrier sheet. A more concentrated
      // dye changes its optical depth without changing the path geometry.
      const mass = (f.mass * f.weight) / (SUPPLY * f.guide.weight);
      const load = mass / (f.routes.length * o.size * o.size * length);
      f.detail = 0.68 + 0.32 * ease(0.007, o.kind === 'N' ? 0.101 : 0.051, load);
      f.extent = Math.min(1.117, 0.383 + 0.41 * length);
      // Long return circuits need more subdivisions through the turn.
      if (o.leg && !o.tile && f.laps) f.extent *= 1 + .35 * ease(1.33, 3.12, length);
      f.stretch = ease(0.03, 0.19, mass);
    }
    deposits.fill(body);
  }
  // Retain the small guide records shared by tributaries. The full rolls
  // and position samples now live in the atlas and the deposition field.
  for (const routes of Object.values(paths))
    for (const g of routes) g.edges = g.points = g.landing = g.freedom = undefined;
  const openings = apertureMap();
  const rng = random(613);
  const noise = new Uint8Array(256 * 256);
  for (let i = 0; i < noise.length; i++) noise[i] = rng() * 256;
  yield;
  let micro;
  for (const pixels of filaments()) {
    micro = pixels;
    yield;
  }
  return { models, fields, atlas, rows, deposits: deposits.atlas, openings, noise, micro, all, banks, receivers };
}

export function transferList({ models, fields, atlas, deposits, openings, noise, micro }) {
  const list = [atlas.buffer, deposits.buffer, openings.buffer, noise.buffer, micro.buffer];
  for (const m of Object.values(models)) list.push(m.vertices.buffer, m.indices.buffer);
  for (const f of Object.values(fields)) list.push(f.data.buffer);
  return list;
}
