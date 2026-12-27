// Rebuild the same population as ocean(), without a canvas. Keep
// references to the carvings so tests can sample the actual 3D fields.
import { TYPES } from '../../static/site/scene/staunton.js';
import { cast } from '../../static/site/scene/order/passage.js';
import { sculpt } from '../../static/site/scene/order/sculpt.js';
import { volume } from '../../static/site/scene/order/volume.js';
import { guides } from '../../static/site/scene/order/anatomy.js';
import { deposition } from '../../static/site/scene/order/deposition.js';
import { reservoirs, inventory, supplied, transferred, account } from '../../static/site/scene/order/pigment.js';

export const paths = {},
  fields = {};
for (const kind of TYPES) {
  const mesh = sculpt(kind);
  fields[kind] = volume(mesh);
  paths[kind] = guides(kind, mesh, fields[kind]);
}
paths.S = guides('S');
export const bodies = cast();
export const { banks, receivers } = reservoirs(bodies, paths);

// This report follows only labels assigned to one owner. Its four
// stocks and the two inlet states partition that owner's supply.
// Per-bank free columns are a breakdown of free, not additional dye.
export function ledger(square) {
  const r = receivers.find(({ o }) => !o.tile && o.id === square);
  if (!r) throw Error('No starting piece on ' + square);
  const field = deposition();
  field.fill(r);
  const stores = r.pools.map(b => b.folds.filter(f => f.owner === r.o.index));
  function sample(t) {
    const { free, travelling, liquid, solid } = account(r, t, field.locked);
    let pending = 0,
      jet = 0;
    const sources = stores.map(folds => {
      let suspended = 0;
      for (const fold of folds) {
        const { bank, mass } = fold;
        suspended += transferred(fold, t).free;
        if (bank.cap < 0) continue;
        const stock = inventory(bank, t);
        const released = supplied(fold, (bank.initial - stock.pending) / bank.take);
        pending += (1 - released) * mass;
        jet += (released - supplied(fold, stock.share)) * mass;
      }
      return suspended;
    });
    return { pending, jet, free, travelling, liquid, solid, sources };
  }
  return { sample, mass: r.mass, ids: r.pools.map(b => b.id) };
}
