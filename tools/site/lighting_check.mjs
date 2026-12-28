#!/usr/bin/env node
// Real header/background pairs during the six shots. Freeze ambient time
// separately from scroll position so a return to light mode is comparable.
// node tools/site/lighting_check.mjs [--base http://127.0.0.1:8100] [--size 390x844@3]
import assert from 'node:assert/strict';
import { parseArgs } from 'node:util';
import { parseSize, withBrowser } from './cdp.mjs';
import { CLOCK, checkHeaderContrast, decode, frameDiff, openHome, preparePassage, sleep } from './lens-common.mjs';
import { createServer } from './serve.mjs';
import { transitP, ORDER_SCENE } from '../../static/site/lerp.js';

const { values } = parseArgs({ options: { base: {type:'string'}, size: {type:'string'}, scene: {type:'string'} } });
const layouts = values.size ? [values.size] : ['1200x750@1', '390x844@1'];
const points = {
  opening: [.073,.176,.32,.582,.718,.817],
  cosmos: [-.12,.045,.066,.08,.11,.135,.19,.245,.275,.302,.334,.384,.465,.523,.57,.652,.729,.825,.982,1.175],
  glass: [.107,.164,.25,.405,.49,.594,.806,.894,.985,1.074,1.178],
  folio: [.04,.37,.46,.55,.586,.73,.88,1.023,1.135],
  darkroom: [-.05,-.028,-.018,.018,.05,.068,.086,.12,.139,.195,.234,.272,.315,.375,.399,.519,.644,.86,1.01,1.065,1.17],
  // Include the gallery's spacer, both sides of the waterline and both
  // changes of polarity. Read the same clock used for the actual letters.
  ink: [.94,1.37,1.57,1.61,1.67,1.93,2.1,2.16,2.51,4.44,5.51,6.03,6.6,7.65,8.56,9.97,11.16,11.64,12,
        13.3,13.36,14.18,14.94,15.64,16.68].map(t => transitP(t/ORDER_SCENE.duration)),
};
const changes = { cosmos:[.465,.57,.825], glass:[.25,.49,.806], folio:[.55], darkroom:[.05,.139,.272,.399,.519],
  ink:[1.67,2.51,7.65,11.16,14.18].map(t => transitP(t/ORDER_SCENE.duration)) };
if (values.scene) assert.ok(Object.hasOwn(points, values.scene), 'Unknown scene');
const server = values.base ? null : await createServer({port:0});
const errors = [];
try {
  await withBrowser({preset:'gpu'}, async browser => {
    for (const layout of layouts) {
      const {width,height,...rest} = parseSize(layout);
      const page = await browser.newPage({width,height,...rest,isolate:true,init:[CLOCK,
        "localStorage.setItem('ac-theme','light');localStorage.setItem('ac-motion','playing')"]});
      try {
        await openHome(page,values.base ?? server.url);
        const toggle = async () => {
          await page.eval(() => document.querySelector('[data-theme-toggle]').click());
          await sleep(110);
        };
        const shot = async () => decode((await page.screenshot()).buffer);
        for (const [scene,samples] of Object.entries(points)) {
          if (values.scene && values.scene !== scene) continue;
          if (scene === 'ink') await preparePassage(page);
          const scores = [], deltas = [];
          for (const P of samples) {
            const y = await page.eval((scene,p) => {
              if (scene === 'opening') {
                const y0 = Math.max(0,document.querySelector('[data-home-hero]').offsetHeight-innerHeight);
                const y1 = document.querySelector('#band-about').getBoundingClientRect().top + scrollY;
                scrollTo({top:y0+(y1-y0)*p,behavior:'instant'});
              } else window.__seek(p,scene);
              return scrollY;
            },scene,P);
            await sleep(P === samples[0] ? 630 : 240);
            await page.eval(() => window.__clock.freeze());
            const compare = changes[scene]?.includes(P);
            const day = compare && await shot();
            for (const mode of ['light','dark']) {
              const label = [layout,scene,P.toFixed(3),mode].join(' ');
              const contrast = await checkHeaderContrast(page,label,0);
              if (!(contrast >= 4.5)) errors.push(label+' contrast '+contrast.toFixed(2));
              scores.push(contrast);
              if (mode === 'dark' && compare) {
                const delta = frameDiff(day,await shot(),0,width,[100,height-92],4).mean;
                deltas.push(delta);
                if (!(delta > 3)) errors.push(label+' missing change in the scene, delta '+delta);
              }
              await toggle();
            }
            assert.deepEqual(await page.eval(() => [scrollY,document.documentElement.dataset.theme]),[y,'light']);
            if (compare) {
              const drift = frameDiff(day,await shot(),0,width,[100,height-92],4).mean;
              if (drift>3) errors.push(scene+' '+P+' mismatch after switching back, delta '+drift);
            }
            await page.eval(() => window.__clock.run());
          }
          console.log(layout,scene,'lowest median contrast',Math.min(...scores).toFixed(2),'RGB differences',deltas);
        }
        const {exceptions,consoleErrors,httpErrors} = page.problems();
        assert.deepEqual([...exceptions,...consoleErrors,...httpErrors],[]);
      } finally { await page.close(); }
    }
  });
} finally { await server?.close(); }
assert.deepEqual(errors,[]);
