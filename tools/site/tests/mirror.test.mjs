import test from 'node:test';
import assert from 'node:assert/strict';
import { DEW, defaultCard, makeShards, mirrorFacets, scienceDrops } from '../../../static/site/scene/dew-plan.js';

for (const [W,H] of [[1440,900], [390,844]]) {
  test(`Racing mirror cuts share their crack fronts and keep every orbit pivot at ${W}×${H}`, () => {
    const mirrors = scienceDrops(W,H);
    const records = mirrors.map(({c,r,i}) => ({ c, science:i, V0:r**3, end:Infinity }));
    const plan = { W, H, records, seed:DEW.seed, cardRect:defaultCard(W,H,W<700) };
    makeShards(plan,false);
    for (const {r,i} of mirrors) {
      const shards = plan.shards.filter(s => s.rec === i);
      const facets = mirrorFacets(shards,r,i === 0 ? 23 : -1);
      assert.equal(facets.length,48);
      const owns = ({planes},x,y) => planes.every(([[nx,ny,c]]) => nx*x+ny*y+c >= 0);
      const unmatched = new Map();
      facets.forEach((f,k) => {
        const {start,c} = shards[k];
        assert.ok(owns(f,start[0]-c[0],start[1]-c[1]));
        for (const [[nx,ny,d,weight],[lo,inv,a,b]] of f.planes) {
          assert.ok(0 <= a && a < 1 && 0 <= b && b < 1);
          const key = (x,y,z) => [x,y,z].map(v => Math.round(v*1e6)).join(',');
          const other = key(-nx,-ny,-d);
          if (unmatched.has(other)) {
            const p = unmatched.get(other);
            assert.equal(p.weight,weight);
            assert.equal(p.a,b);
            assert.equal(p.b,a);
            assert.ok(Math.abs(p.lo + lo + 1/inv) < 1e-5);
            unmatched.delete(other);
          } else unmatched.set(key(nx,ny,d),{weight,a,b,lo});
        }
      });
      assert.equal(unmatched.size,0,'both sides of each cut use the same clock');
      for (let y=-.98; y<1; y+=.059) for (let x=-.98; x<1; x+=.059) {
        if (x*x+y*y<1) assert.equal(facets.filter(f => owns(f,x*r,y*r)).length,1,'no gaps or overlaps');
      }
    }
  });
}
