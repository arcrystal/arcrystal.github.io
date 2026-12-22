import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { bostonLines, BOSTON_RAIL } from '../../../static/site/scene/boston-profile.js';

const print=readFileSync(new URL('../../../about/page/boston-lines.svg',import.meta.url),'utf8');

test('the generated Boston print and GPU profiles still match transit.svg', () => {
  execFileSync(process.execPath,[fileURLToPath(new URL('../boston_lines.mjs',import.meta.url)), '--check']);
  const levels=bostonLines(), checked=new Set();
  assert.equal(levels.length,61);
  for(const [,number,line] of print.matchAll(/<path class="ab-lines" data-level="(\d+)" d="M([^"]+)"/g)) {
    assert.ok(!checked.has(+number));
    checked.add(+number);
    const samples=levels[+number];
    assert.equal(samples.length,501);
    const coords=line.split(' ').map(Number);
    assert.equal(coords[0],0);
    assert.equal(coords.at(-2),1000);
    let k=2;
    for(let x=0;x<=1000;x+=2) {
      while(x>coords[k]) k+=2;
      const dx=coords[k]-coords[k-2];
      const y=((coords[k]-x)*coords[k-1]+(x-coords[k-2])*coords[k+1])/dx;
      assert.ok(y>=0 && y<=600 && Math.abs(samples[x/2]-y)<1e-6);
    }
  }
  assert.equal(checked.size,61);
});

test('the engraved landmarks, rail and Science reflections keep their measured registration', () => {
  const lines=bostonLines();
  assert.equal(lines[24][386/2],124); // Hancock roof
  assert.equal(lines[24][490/2],19);  // Prudential antenna, x=489 in the source
  assert.equal(BOSTON_RAIL,36);
  assert.ok(lines[BOSTON_RAIL].every(y=>y===360));
  assert.ok(lines[45].every(y=>y===455));
  for(const x of [92,296,500,704,908]) assert.ok(Math.abs(lines[44][x/2]-394)<.5);
  assert.match(print,/viewBox="0 0 1000 600"/);
  assert.deepEqual([...print.matchAll(/<use href="#ab-car" x="(\d+)"/g)].map(m=>+m[1]),[166,306,446,586]);
  assert.match(print,/class="ab-headlight" cx="726" cy="342"/);
  for(const [j,i] of [16,23,30,41,50].entries())
    assert.ok(print.split('\n').some(row=>row.includes('data-level="'+i+'"') && row.includes('--fit-thread'+(j+1))));
});
