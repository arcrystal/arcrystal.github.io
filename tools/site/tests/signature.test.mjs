import assert from 'node:assert/strict';
import test from 'node:test';
import { signaturePlan, signatureTexture } from '../../../static/site/scene/signature-plan.js';

test('the silk traces the first loop of the h from entry to pen lift', () => {
  for (const count of [112, 224, 448]) {
    const sheet = signatureTexture(count);
    let lift = 1;
    while (sheet[4*lift+3] > 0) lift++;
    const sample = i => sheet.slice(4*(count+i)+2, 4*(count+i)+4);
    assert.deepEqual(sample(0), sheet.slice(0, 2));
    assert.deepEqual(sample(count-1), sheet.slice(4*lift, 4*lift+2));
    for (let i = 1; i < count; i++) {
      const [x,y] = sample(i), [a,b] = sample(i-1);
      assert.ok(Math.hypot(x-a,y-b) < 1/count, 'no gap across a pen lift');
    }
  }
});

test('hello fits its centred frame at each sampling density', () => {
  const original = signaturePlan();
  assert.ok(original instanceof Float32Array);
  for (const count of [112,224,448]) {
    const plan = signaturePlan(count);
    assert.equal(plan.length, 4*count);
    assert.ok(plan.every(Number.isFinite));
    const xs = plan.filter((_,i) => i%4===0);
    const ys = plan.filter((_,i) => i%4===1);
    assert.equal(Math.min(...xs), -.5);
    assert.equal(Math.max(...xs), .5);
    assert.ok(Math.abs(Math.min(...ys)+Math.max(...ys)) < 1e-6);
    assert.ok(Math.max(...ys)>.2 && Math.max(...ys)<.25);
  }
  assert.deepEqual(signaturePlan(224), original);
});

test('the h and both l loops rise distinctly above the e and o', () => {
  for (const count of [112,224,448]) {
    const plan = signaturePlan(count);
    const loops = [];
    for (let i=4; i<plan.length; i+=4) {
      if (plan[i-3]>=-.15 && plan[i+1]<-.15) loops.push(plan[i]);
    }
    assert.equal(loops.length, 3);
    const [h,first,second] = loops;
    assert.ok(h<-.25 && first>.05 && second-first>.11);
  }
});

test('the greeting and underline taper at all four pen lifts', () => {
  for (const count of [12,112,224,448]) {
    const plan = signaturePlan(count);
    assert.equal(plan[3], 0);
    assert.equal(plan.at(-1), 0);
    let gaps=0, samples=0;
    for (let i=7; i<plan.length; i+=4) {
      const width=plan[i];
      assert.ok(width>=0 && width<2);
      if (!width && !plan[i-4]) {
        assert.ok(samples>0);
        gaps++;
        samples=0;
      }
      if (width) samples++;
    }
    assert.equal(gaps, 3);
    assert.ok(samples>0);
  }
  assert.throws(() => signaturePlan(11), RangeError);
});

test('all 224 samples follow the pen with even spacing through tight bends', () => {
  const plan = signaturePlan();
  for (let i=4; i<plan.length; i+=4) {
    const x=plan[i]-plan[i-4], y=plan[i+1]-plan[i-3];
    const length=Math.hypot(x,y);
    if (!plan[i+3] && !plan[i-1]) {
      assert.ok(length>.09, 'a lift must span a real gap');
      continue;
    }
    assert.ok(length>.020 && length<.024);
    for (const angle of [plan[i-2],plan[i+2]]) {
      assert.ok((x*Math.cos(angle)+y*Math.sin(angle))/length > .55);
    }
  }
});

test('pen order is independent of the left-to-right landing on the dated marks', () => {
  for(const n of [128,224,312]){
    const plan=signatureTexture(n);
    assert.deepEqual(plan.slice(0,4*n),signaturePlan(n));
    const centres=Array(n);
    for(let i=0;i<n;i++){
      const rank=plan[4*(i+n)],a=4*i,b=4*Math.min(i+1,n-1);
      assert.ok(Number.isInteger(rank) && rank>=0 && rank<n);
      assert.equal(plan[4*(rank+n)+1],i,'the flecks return to the correct pen stroke');
      assert.equal(centres[rank],undefined);
      centres[rank]=plan[a+3]+plan[b+3]>0 ? (plan[a]+plan[b])*.5 : plan[a];
    }
    assert.deepEqual(centres,[...centres].sort((x,y)=>x-y));
  }
});
