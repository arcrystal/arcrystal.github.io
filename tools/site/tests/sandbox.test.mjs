import test from 'node:test';
import assert from 'node:assert/strict';
import { HOLD, HELD, easeFor, holdAt, holdFor, transitP } from '../../../static/site/lerp.js';
import { mapAt, frameAt, printBox, viewAt, STREET, ROOF, LAKE_BOTTOM } from '../../../static/site/scene/sandbox-plan.js';

const sizes = [[320,568],[390,844],[768,1024],[844,390],[1280,800],[1536,864],[2240,900]];

test('the street grid fills the rising paper and arrives smoothly at the Boston stop', () => {
  for (const pin of [HOLD.pin,HOLD.pinTouch]) {
    const {leadIn,pin:factor}=holdFor('sandbox',pin);
    for(const [w,h] of sizes) {
      const top=p=>Math.max(0,leadIn-p*(factor*pin+leadIn))*h;
      const screenY=p=>mapAt(p,w,h,top(p)).py+top(p);
      const at=leadIn/(factor*pin+leadIn), dt=.0001;
      assert.ok(Math.abs(screenY(at-dt)-2*screenY(at)+screenY(at+dt)) < .00001*h, 'no jump at pinning');
      let last=mapAt(0,w,h,top(0));
      for(let i=1;i<=323;i++) {
        const p=i/1000;
        const shot=mapAt(p,w,h,top(p));
        const {zoom,px,py,t,opening}=shot;
        assert.ok(t>=last.t && opening>=last.opening && zoom>=last.zoom);
        assert.ok(-px/zoom>=-2060 && (w-px)/zoom<=1830);
        assert.ok(-py/zoom>=-1080 && (h-top(p)-py)/zoom<=1230);
        if (i>=215) {
          assert.equal(px,w/2);
          assert.equal(py,h/2);
          assert.equal(t,1);
        }
        last=shot;
      }
      assert.equal(last.opening,1);
    }
  }
});

test('the descent crosses street level, stairwell and water in order', () => {
  for (const [w,h] of sizes) {
    let last = viewAt(.215,w,h);
    for (let i=216; i<=798; i++) {
      const shot = viewAt(i/1000,w,h);
      assert.ok(shot.x>=last.x && shot.y>=last.y-1e-6, 'no camera reversal');
      if (i<=500) assert.ok(shot.nose>=last.nose, 'no reversal on the viaduct');
      assert.ok(shot.light>=last.light && shot.lantern>=last.lantern);
      if (shot.light>0) {
        assert.equal(shot.lantern,1);
        assert.equal(shot.x,1500);
        assert.ok(shot.y>ROOF);
      }
      last = shot;
    }
    const station=viewAt(.32,w,h), train=viewAt(.462,w,h), stair=viewAt(.55,w,h);
    assert.ok(station.nose<station.x && train.nose>train.x);
    assert.ok(stair.y>STREET && stair.y<ROOF);
    assert.ok(stair.lantern>0 && stair.lantern<1);
    assert.equal(viewAt(.83,w,h).light,1);
  }
});

test('one cutaway fills the screen throughout the trip and closes into the printed arch', () => {
  for (const [w,h] of sizes) {
    const box=printBox(w,h);
    let prev=frameAt(.214,w,h);
    for(let i=215;i<=1000;i++) {
      const f=frameAt(i/1000,w,h);
      const dx=f.width/(2*f.scale), dy=f.height/(2*f.scale);
      assert.ok(f.x-dx>=0 && f.x+dx<=3000, 'horizontal edge inside the drawing');
      assert.ok(f.y-dy>=ROOF-f.seam-STREET-.001, 'top inside the skyline');
      assert.ok(f.y+dy<=LAKE_BOTTOM+.001, 'bottom inside the water');
      if (i>=690) {
        assert.ok(f.y-dy<ROOF+190 && f.y+dy>ROOF+790, 'ceiling, sign and lake remain visible');
        assert.ok(f.x-dx<1350 && f.x+dx>1650, 'legible entrance');
      }
      assert.ok(Math.abs(f.scale/prev.scale-1)<.018, 'continuous zoom');
      assert.ok(Math.abs(f.cy-prev.cy)<h*.005 && Math.abs(f.cx-prev.cx)<w*.005);
      prev=f;
    }
    assert.ok(Math.abs(prev.cx-prev.width/2-box.left)<.001);
    assert.ok(Math.abs(prev.cy-prev.height/2-box.top)<.001);
    assert.equal(prev.pull,1);
    assert.ok(box.left>0 && box.left+box.width<w);
    assert.ok(box.top>=64 && box.height>180);
    if (box.stacked) assert.ok(box.top+box.height<=h*.64);
    else assert.ok(box.left>w*.46 && box.top+box.height<h*.92);
  }
});

test('Sandbox releases as one complete poster, reversible on desktop and touch', () => {
  for(const pin of [HOLD.pin,HOLD.pinTouch]) {
    const {pin:factor,leadIn,leadOut}=holdFor('sandbox',pin);
    assert.equal(leadOut,0);
    const elapsed=(factor*pin+leadIn)/.6;
    assert.ok(pin===HOLD.pin ? elapsed>12 && elapsed<13 : elapsed>7 && elapsed<8);
    const sample = k => {
      const {p}=holdAt(1000*(k*(pin*factor+leadIn)-leadIn),0,1000*(pin*factor+1),1000,leadIn,leadOut);
      return easeFor('sandbox',pin)(p);
    };
    const points=Array.from({length:501},(_,i)=>i/500);
    const take = k => frameAt(sample(k),1280,800);
    assert.deepEqual(points.map(take),[...points].reverse().map(take).reverse());
    assert.ok(transitP(sample(.84))<HELD.sandbox[0]);
    assert.ok(transitP(sample(1))>=HELD.sandbox[0]+HELD.sandbox[1]);
  }
});
