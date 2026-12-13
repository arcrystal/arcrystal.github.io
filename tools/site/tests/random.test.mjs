import test from 'node:test';
import assert from 'node:assert/strict';
import { HOLD, HELD, easeFor, holdAt, holdFor, transitP } from '../../../static/site/lerp.js';
import { flyBall, printBox, viewAt } from '../../../static/site/scene/random-plan.js';

const sizes = [[320,568],[390,844],[768,1024],[844,390],[1280,800],[1536,864],[2240,900]];

test('the El crosses the city in one direction and the camera reaches home plate before the pitch', () => {
  for (const [w,h] of sizes) {
    let last = viewAt(.215,w,h);
    for (let i=216; i<=850; i++) {
      const shot = viewAt(i/1000,w,h);
      assert.ok(shot.x>=last.x && shot.y>=last.y-1e-6, 'no camera reversal');
      assert.ok(shot.x-w*.5/shot.scale>=0 && shot.x+w*.5/shot.scale<=3000, 'within the print');
      assert.ok(shot.y >= h*.5/shot.scale);
      if (i<=535) assert.ok(shot.nose>=last.nose, 'no reversal on the viaduct');
      if (i>=698) {
        assert.equal(shot.x,1500);
        assert.ok(Math.abs(1684-shot.y)*shot.scale < h*.4, 'contact point visible');
      }
      last = shot;
    }
    assert.ok((viewAt(.32,w,h).nose-viewAt(.32,w,h).x)<0);
    assert.ok((viewAt(.48,w,h).nose-viewAt(.48,w,h).x)>0);
  }
});

test('the ball covers every corner before the arch finishes printing', () => {
  for(const [w,h] of sizes) {
    const {r,x,y}=flyBall(1,w,h);
    assert.ok(r>Math.hypot(w/2+Math.abs(x),h/2+Math.abs(y)));
    const box=printBox(w,h);
    assert.ok(box.left>0 && box.left+box.width<w);
    assert.ok(box.top>=64 && box.height>180);
    if (box.stacked) assert.ok(box.top+box.height<=h*.64);
    else assert.ok(box.left>w*.46 && box.top+box.height<h*.92);
  }
});

test('Random releases as one complete poster, reversible on desktop and touch', () => {
  for(const pin of [HOLD.pin,HOLD.pinTouch]) {
    const {pin:factor,leadIn,leadOut}=holdFor('random',pin);
    assert.equal(leadOut,0);
    const elapsed=(factor*pin+leadIn)/.6;
    assert.ok(pin===HOLD.pin ? elapsed>12 && elapsed<13 : elapsed>7 && elapsed<8);
    const sample = k => {
      const {p}=holdAt(1000*(k*(pin*factor+leadIn)-leadIn),0,1000*(pin*factor+1),1000,leadIn,leadOut);
      return easeFor('random',pin)(p);
    };
    const points=Array.from({length:501},(_,i)=>i/500);
    const take = k => viewAt(sample(k),1280,800);
    assert.deepEqual(points.map(take),[...points].reverse().map(take).reverse());
    assert.ok(transitP(sample(.84))<HELD.random[0]);
    assert.ok(transitP(sample(1))>=HELD.random[0]+HELD.random[1]);
  }
});
