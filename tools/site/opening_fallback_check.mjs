#!/usr/bin/env node
// node tools/site/opening_fallback_check.mjs [--only noscript|nowebgl|reduced|shader|cold|pause|anchor|navigation|context] [--size 390x844@2]
// Independent sessions exercise entry at the top, deep links and a missing renderer.
import assert from 'node:assert/strict';
import { parseArgs } from 'node:util';
import { setTimeout as wait } from 'node:timers/promises';
import { launch, parseSize } from './cdp.mjs';
import { useChessFixtures } from './fixtures/chess/index.mjs';
import { OPENING_JOBS } from '../../static/site/scene/opening.js';

const { values: { base, only, size } } = parseArgs({ options: {
  base: { type: 'string', default: 'http://127.0.0.1:8100' },
  size: { type: 'string' }, only: { type: 'string' },
} });
const cases = ['noscript','nowebgl','reduced','shader','cold','pause','anchor','navigation','context'];
const expectedHolds = ['cosmos', 'glass', 'folio', 'darkroom', 'ink'];
if (only && !cases.includes(only)) throw Error('Use --only ' + cases.join(', '));

function inject(mode, openingShader) {
  if (mode === 'nowebgl') {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (name, ...args) {
      return name.includes('webgl') ? null : get.call(this, name, ...args);
    };
  }
  if (mode === 'shader') {
    window.rejectedOpening = 0;
    const api = WebGL2RenderingContext.prototype, source = api.shaderSource;
    api.shaderSource = function (shader, code) {
      if (!window.rejectedOpening && code === openingShader) {
        window.rejectedOpening++;
        code += '\n#error unavailable_opening\n';
      }
      source.call(this, shader, code);
    };
  }
}

function state() {
  const hero = document.querySelector('[data-home-hero]'), about = document.querySelector('#band-about');
  const link = about.querySelector('.band-title a'), role = about.querySelector('.ab-band-role');
  const rail = about.querySelector('svg.ab-sketch'), caption = about.querySelector('a.ab-caption');
  const h = hero.getBoundingClientRect(), a = about.getBoundingClientRect();
  const visible = el => {
    if (!el?.getClientRects().length) return false;
    for (; el && el !== about.parentElement; el = el.parentElement) {
      const style = getComputedStyle(el);
      if (style.visibility !== 'visible' || Number(style.opacity) < .1) return false;
    }
    return true;
  };
  const reachable = el => visible(el) && !el.closest('[inert]') && [...el.getClientRects()].some(r =>
    el.contains(document.elementFromPoint(r.left + r.width/2, r.top + r.height/2)));
  const gl = document.querySelector('canvas.scene')?.getContext('webgl2');
  // The live bridge uses the same x coordinate for the lamp as the
  // drawing, but the lower angle of the camera puts it at y=427.
  const city=about.querySelector('canvas.ab-sunrise');
  function litTrain(){
    if(!city?.width || !visible(city))return false;
    const ctx=city.getContext('2d');
    const lamp=ctx.getImageData(Math.floor(city.width*.72),Math.floor(city.height*.70),
      Math.ceil(city.width*.012),Math.ceil(city.height*.024)).data;
    for(let i=0;i<lamp.length;i+=4)
      if(lamp[i]>227 && lamp[i+1]>170 && lamp[i+3]===255)return true;
    return false;
  }
  return {
    oldMarks: !!about.querySelector('.signed-hello, .thread-wave'),
    sketchCount: about.querySelectorAll('svg.ab-sketch').length,
    railVisible: visible(rail), roleVisible: visible(role),
    trainVisible: visible(rail.querySelector('.ab-cars')) || litTrain(),
    captionTarget: caption?.pathname === '/about/' && caption.hash === '#hills',
    captionBelow: caption?.getBoundingClientRect().bottom > innerHeight,
    captionHit: reachable(caption),
    visible: Number(getComputedStyle(link.closest('.band-title')).opacity),
    scrollY, gap: a.top - h.bottom, bandTop: a.top, height: innerHeight, overflow: document.documentElement.scrollWidth - innerWidth,
    opening: document.querySelectorAll('[data-opening]').length, paused: document.documentElement.classList.contains('motion-paused'),
    gl: document.documentElement.classList.contains('gl'), glError: gl?.getError(), rejected: window.rejectedOpening ?? 0,
    holds: [...document.querySelectorAll('.seam-hold')].map(el => el.dataset.to),
    reachable: link.pathname === '/about/' && reachable(link),
  };
}

async function checkTrip(page, mode) {
  const stopped = mode==='reduced' || mode==='paused';
  const read=()=> {
    const panel=document.querySelector('#band-about .ab-trip');
    const input=panel.querySelector('input[type=range]');
    return {
      enabled:!input.disabled, labelled:input.labels[0]?.checkVisibility(),
      metres:input.valueAsNumber, display:panel.querySelector('output').value,
      times:[...panel.querySelectorAll('td')].map(td=>td.textContent),
      paths:[...panel.querySelectorAll('.trip-speed path[class]')].map(path=>path.getAttribute('d')),
      running:panel.classList.contains('trip-running'),
      translation:document.querySelector('#band-about .ab-cars').style.translate,
    };
  };
  const before=await page.eval(read);
  assert.equal(before.enabled,mode!=='noscript');
  assert.ok(before.labelled && before.paths.length===2 && before.paths[0]!==before.paths[1]);
  assert.equal(before.metres,300);
  assert.deepEqual(before.times,['34.6 s','0.0 s','29.5 s','3.8 s']);
  if(mode==='noscript')return;
  await page.eval(()=>{
    const input=document.querySelector('#ab-distance');
    input.scrollIntoView({block:'center',behavior:'instant'});
    input.focus({preventScroll:true});
  });
  await wait(200);
  await page.press('ArrowRight');
  const incremented=await page.eval(read);
  assert.equal(incremented.metres,310);
  assert.equal(incremented.display,'310 m');
  await page.press('End');
  const end=await page.eval(read);
  assert.deepEqual(end.times,['106.9 s','70.9 s','101.7 s','76.0 s']);
  assert.ok(end.paths.every((d,i)=>d!==before.paths[i]),'Both velocity profiles must respond');
  if(stopped) assert.ok(!end.running && end.translation==='','Motion off still moved the train');
  // Move the stop along the actual rail in sketch coordinates. The thumb
  // was at 1600 m, then the mouse ends at (420,360) for an 850 m journey.
  const [a,b]=await page.eval(async()=>{
    const svg=document.querySelector('#band-about .ab-sketch');
    svg.scrollIntoView({block:'center',behavior:'instant'});
    await new Promise(requestAnimationFrame);
    return [232,420].map(x=>{
      const p=new DOMPoint(x,360).matrixTransform(svg.getScreenCTM());
      return [p.x,p.y];
    });
  });
  await wait(250);
  await page.drag(a,b,{steps:9});
  const dragged=await page.eval(read);
  assert.ok(Math.abs(dragged.metres-850)<=10,'Pointer drag on the rail missed the stop '+JSON.stringify(dragged));
  if(stopped){
    assert.ok(!dragged.running && dragged.translation==='','The drag moved the train with motion off');
  }else{
    assert.ok(dragged.running && parseFloat(dragged.translation)<0,'The train did not start');
    if(mode==='navigation'){
      await wait(100);
      assert.equal((await page.eval(state)).trainVisible,false,'The sunlit train did not leave the station');
    }
    await page.eval(()=>scrollBy({top:12,behavior:'instant'}));
    await wait(150);
    const back=await page.eval(read);
    assert.ok(!back.running && back.translation==='','The train missed the Science handoff position');
  }
}

async function checkPlayAndPause(page) {
  const titles = await page.eval(() => [...document.querySelectorAll('[data-band] .band-title a')].map(el => el.textContent.trim()));
  assert.deepEqual(await page.eval(() => [...document.querySelectorAll('.seam-cap')].map(el => el.textContent.trim())),
    titles, 'Scroll captions should show only the destination headings');
  // Use the control in its natural position. CDP's click(selector) would
  // centre the opener and change scrollY before the first frame.
  await page.eval(() => document.querySelector('[data-autoscroll]').click());
  await page.waitFor(() => scrollY >= innerHeight * .24, { timeout: 4000 });
  const stopped = await page.eval(() => {
    const control = document.querySelector('[data-autoscroll]');
    const r = control.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    control.click();
    return { hit: !!hit && control.contains(hit), scrollY };
  });
  assert.ok(stopped.hit, 'The Pause control is offscreen during playback');
  await wait(180);
  assert.ok(Math.abs(stopped.scrollY - (await page.eval(state)).scrollY) <= 1, 'Play the page did not stop');
  await page.click('[data-player] [data-autoscroll]');
  await page.waitFor(y => scrollY > y + 20, { args: [stopped.scrollY], timeout: 4000 });
  // Check the actual transition positions, not just the text in the dock.
  const chapters = await page.eval(async () => {
    const { HOLD } = await import('/static/site/lerp.js');
    return [...document.querySelectorAll('[data-band]')].map((band, i) => {
      const hold = document.querySelector('.seam-hold[data-to="' + band.dataset.style + '"]');
      const region = band.closest('.seam-wrap') || hold;
      return [band.dataset.band, i ? region.getBoundingClientRect().top + scrollY - innerHeight * HOLD.leadIn : 0];
    });
  });
  assert.equal(chapters.length, 6);
  for (const [name, top] of [...chapters.slice(1), chapters[0]]) {
    await page.click('[data-chapter="' + name + '"]');
    await page.waitFor(id => document.querySelector('[data-chapter][aria-current]')?.dataset.chapter === id,
      { args: [name], timeout: 4000 });
    const [at, status, preparing] = await page.eval(() => [
      scrollY, document.querySelector('.player-status').textContent, document.querySelector('[data-player]').hasAttribute('data-waiting'),
    ]);
    const title = titles[chapters.findIndex(([id]) => id === name)];
    assert.equal(status, preparing ? 'Preparing ' + title : title);
    assert.ok(Math.abs(at - top) < 120, name + ' jumped to ' + at + ' instead of ' + top);
  }
  await page.waitFor(() => scrollY > innerHeight * .25, { timeout: 4000 });
  await page.click('[data-replay]');
  await page.waitFor(() => scrollY < innerHeight * .15, { timeout: 4000 });
  await page.press('Escape');
  await page.waitFor(() => document.querySelector('[data-player]').hidden);
  assert.equal(await page.eval(() => document.querySelector('[data-autoscroll]').getAttribute('aria-pressed')), 'false');
  const seek = () => {
    const start = Math.max(0, document.querySelector('[data-home-hero]').offsetHeight - innerHeight);
    const end = scrollY + document.querySelector('#band-about').getBoundingClientRect().top;
    scrollTo({ top: start + (end - start) * .58, behavior: 'instant' });
  };
  const atPose = async () => {
    const rendered = (await import('/static/site/scene/scene.js')).getScene()?.openingState();
    return rendered?.active && Math.abs(rendered.p - .58) < .003;
  };
  await page.eval(seek);
  await page.waitFor(atPose);
  await page.eval(() => document.querySelector('[data-motion-toggle]').click());
  await page.waitFor(() => !document.querySelector('[data-opening]'));
  const paused = await page.eval(state);
  assert.ok(paused.paused && !paused.holds.length && Math.abs(paused.gap) <= 1, 'Motion off left a hold or gap');
  await checkTrip(page,'paused');
  await page.eval(() => document.querySelector('[data-motion-toggle]').click());
  await page.waitFor(() => document.querySelectorAll('[data-opening]').length === 1);
  const resumed = await page.eval(state);
  assert.ok(!resumed.paused);
  assert.deepEqual(resumed.holds, expectedHolds, 'Motion on did not restore the holds');
  await page.eval(seek);
  await page.waitFor(atPose);
}

const worlds = ['about','science','racing','outdoors','photography','chess'];

async function checkCover(page) {
  const cover=await page.eval(()=>{
    const visible=el=>el?.checkVisibility({opacityProperty:true,visibilityProperty:true});
    const frames=[...document.querySelectorAll('[data-crystal] > a.ph[data-world][href]')];
    const h=document.querySelector('[data-home-hero]').getBoundingClientRect();
    return {
      retired: !!document.querySelector('.crystal-still,.spring-frame,.signed-hello,.thread-wave'),
      bands:[...document.querySelectorAll('[data-band]')].map(el=>[el.dataset.band,el.querySelector('.band-title a').pathname,el.querySelector('.band-title a').textContent.trim()]),
      tiles:frames.map(el=>{
        const plot=el.querySelector('svg.plot[data-plot]'), graph=plot.querySelector('svg.plot-graph');
        const field=plot.querySelector('.plot-field'), title=el.querySelector('.plot-title'), note=el.querySelector('.plot-note');
        const {x,y,width,height}=plot.getBoundingClientRect();
        return {
          link:[el.dataset.world,el.pathname,title.textContent.trim()], note:note.textContent.trim(),
          matched:plot.dataset.plot===el.dataset.world,
          shown:[el,plot,field,title,note].every(visible),
          square:width>0 && Math.abs(width-height)<1,
          field:[field.width.baseVal.value,field.height.baseVal.value],
          handles:plot.querySelectorAll('.plot-handle').length,
          path:graph.querySelector('.plot-trace')?.getTotalLength()??0,
          relief:!!plot.querySelector('.plot-corner path'), raster:!!plot.querySelector('image'),
          x,y,bottom:note.getBoundingClientRect().bottom-h.top,
        };
      }),
      screen:[innerWidth,innerHeight], height:h.height,
    };
  });
  assert.equal(cover.retired,false,'Retired opening artwork still present');
  assert.deepEqual(cover.tiles.map(t=>t.link[0]),worlds);
  assert.deepEqual(cover.tiles.map(t=>t.link),cover.bands);
  for(const [i,tile] of cover.tiles.entries()){
    assert.ok(tile.matched && tile.shown && tile.square && tile.path>0 && tile.relief && !tile.raster,JSON.stringify(tile));
    assert.equal(tile.handles,4);
    assert.deepEqual(tile.field,[180,120]);
    assert.ok(tile.note.startsWith('0'+(i+1)) && tile.note.length>10,'Missing printed fact '+tile.link[0]);
    assert.ok(tile.bottom<=cover.height+1,'Caption below the cover '+tile.link[0]);
  }
  const [w,h]=cover.screen;
  if((w===1440 && h===900)||(w===390 && h===844)){
    assert.equal(new Set(cover.tiles.map(t=>Math.round(t.x))).size,w===390?2:3);
    assert.equal(new Set(cover.tiles.map(t=>Math.round(t.y))).size,w===390?3:2);
    if(w===1440)assert.ok(cover.height<=h+1,'Desktop cover needs scrolling');
  }
}

async function checkNavigation(page) {
  const touch=await page.eval(()=>matchMedia('(pointer:coarse)').matches);
  const tap=async (x,y)=>{
    await page.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    await page.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  };
  // Use the actual plot centres. Centre only while inside the cover or a
  // lower row could scroll into the opening itself on a phone.
  for(const [i,world] of worlds.entries()){
    const [x,y]=await page.eval(async id=>{
      const plot=document.querySelector(`.ph[data-world="${id}"] svg.plot`);
      const r=plot.getBoundingClientRect();
      const excess=Math.max(0,document.querySelector('[data-home-hero]').offsetHeight-innerHeight);
      scrollTo({top:Math.min(excess,r.y+scrollY+(r.height-innerHeight)*.5),behavior:'instant'});
      await new Promise(requestAnimationFrame);
      const box=plot.getBoundingClientRect();
      return [box.x+box.width*.5,box.y+box.height*.5];
    },world);
    if(touch) await tap(x,y); else await page.mouse(x,y);
    await page.waitFor(id=>document.querySelector('.ph.is-on')?.dataset.world===id,{args:[world]});
    const preview=await page.eval(async()=>{
      const el=document.querySelector('.ph.is-on');
      if(!el) return null;
      // A busy compositor may not start the CSS transition immediately
      // after input. Wait for the handle transforms, not the looping trace.
      const bars=[...el.querySelectorAll('.plot-handle')];
      await Promise.all(bars.flatMap(h=>h.getAnimations().map(a=>a.finished)));
      await new Promise(requestAnimationFrame);
      const field=el.querySelector('.plot-field').getBoundingClientRect();
      const handles=bars.map(h=>{
        const r=h.getBoundingClientRect();
        return [(r.left+r.right)/2,(r.top+r.bottom)/2];
      });
      return {
        selection:[...document.querySelectorAll('.ph.is-on')].map(p=>p.dataset.world),
        mark:[...document.querySelectorAll('.hero-inner .reel-marks i')].findIndex(el=>el.classList.contains('is-on')),
        gaps:handles.map(([a,b])=>[Math.min(Math.abs(a-field.left),Math.abs(a-field.right)),
          Math.min(Math.abs(b-field.top),Math.abs(b-field.bottom))].map(v=>v*180/field.width)),
      };
    });
    assert.deepEqual(preview?.selection,[world],'Preview for '+world);
    assert.equal(preview.mark,i,'Colour marks lost the preview');
    assert.ok(preview.gaps.flat().every(v=>Math.abs(v-9)<.5),'Handles did not move a grid cell '+JSON.stringify(preview.gaps));
    assert.equal((await page.eval(state)).glError,0);
  }
  await page.mouse(1,1);
  await page.press('Escape');
  await page.eval(()=>{
    scrollTo({top:0,behavior:'instant'});
    document.querySelector('[data-autoscroll]').focus({preventScroll:true});
  });
  for(const world of worlds){
    await page.press('Tab');
    await wait(110);
    const focused=await page.eval(()=>{
      const el=document.activeElement,style=getComputedStyle(el);
      return [el.dataset.world,el.matches(':focus-visible.is-on'),style.outlineStyle!=='none' && parseFloat(style.outlineWidth)>0];
    });
    assert.deepEqual(focused,[world,true,true],'Focus and preview must follow Tab');
  }
  const active=()=>document.activeElement?.outerHTML.slice(0,160);
  await page.press('Tab');
  await wait(250);
  assert.ok((await page.eval(state)).reachable,'Tab left About offscreen at '+await page.eval(active));
  await page.press('Shift+Tab');
  await wait(250);
  const returned=await page.eval(()=>{
    const tile=document.activeElement, r=tile.getBoundingClientRect();
    const excess=Math.max(0,document.querySelector('[data-home-hero]').offsetHeight-innerHeight);
    return tile.dataset.world==='chess' && scrollY<=excess+1 && r.top<innerHeight && r.bottom>0;
  });
  assert.ok(returned, 'Shift+Tab missed the last cover tile at '+await page.eval(active));
  const point=await page.eval(async()=>{
    document.activeElement.blur();
    scrollTo({top:0,behavior:'instant'});
    await new Promise(requestAnimationFrame);
    const r=document.querySelector('.ph[data-world="about"] svg.plot').getBoundingClientRect();
    return [r.x+r.width/2,r.y+r.height/2];
  });
  if(touch){
    await tap(...point);
    await page.waitFor(()=>!!document.querySelector('.ph[data-world="about"].is-on'));
    await tap(...point);
  } else await page.clickAt(...point);
  await page.waitFor(() => document.querySelector('main[data-page="about"]'));
  await wait(1650);
  await page.eval(() => history.back());
  await page.waitFor(() => document.querySelector('main[data-page="home"] [data-opening]'));
  await wait(1650);
  const restored = await page.eval(state);
  assert.ok(restored.scrollY <= 1 && restored.opening === 1 && !restored.glError, 'Back from About skipped the cover');
}

// Keep compilation behind the first wheel input even on a warm shader cache.
async function coldEntry(page) {
  const {promise, resolve} = Promise.withResolvers();
  await page.intercept('*/static/site/scene/opening.js*', () => promise);
  try {
    await page.goto(base + '/', {waitUntil:'domcontentloaded'});
    await page.waitFor(() => document.querySelector('canvas.scene'));
    await page.eval(() => document.fonts.ready.then(() => true));
    const y = await page.eval(() => Math.round(document.querySelector('[data-home-hero]').offsetHeight - innerHeight*.35));
    await page.wheel(y);
    await page.waitFor(target => Math.abs(scrollY-target) < 2, {args:[y]});
    const early = await page.eval(state);
    assert.equal(early.opening, 0, 'Expected a scroll before the opening was ready');
    return early.scrollY;
  } finally { resolve(); }
}

async function run(browser, mode) {
  const animated = ['cold','pause','anchor','navigation','context'].includes(mode);
  const shader = mode === 'shader' ? OPENING_JOBS[0].fs : null;
  const viewport = parseSize(size || (animated && mode !== 'cold' ? '1280x800@1' : '390x844@2'));
  const page = await browser.newPage({
    ...viewport,
    isolate: true, javaScript: mode !== 'noscript', reducedMotion: mode === 'reduced',
    init: ['(' + inject + ')(' + JSON.stringify(mode) + ',' + JSON.stringify(shader) + ')'],
  });
  console.log('Checking', mode);
  try {
    if (mode === 'pause') await useChessFixtures(page, 'success');
    // Without JavaScript, Chrome also downloads every offscreen chapter's
    // lazy images. Inspect the printed SVG as soon as markup and fonts land.
    const early = mode === 'cold' ? await coldEntry(page) : null;
    if (early == null) await page.goto(base + '/' + (mode === 'anchor' ? '#band-about' : ''),
      { waitUntil: mode==='noscript' ? 'domcontentloaded' : 'load' });
    // Re-enable only the test driver. Skipped page scripts don't run retroactively.
    if(mode==='noscript') await page.setJavaScript(true);
    else await page.waitFor(() => document.documentElement.classList.contains('app-ready') &&
      document.documentElement.classList.contains('visuals-ready'), { timeout: 125000 });
    await page.eval(async () => { await document.fonts.ready; });
    await wait(300);
    const initial = await page.eval(state);
    if (mode === 'cold') {
      assert.ok(Math.abs(initial.scrollY - early) <= 1, 'Renderer moved the page from ' + early + ' to ' + initial.scrollY);
      const progress = async () => (await import('/static/site/scene/scene.js')).getScene()?.openingState()?.p;
      const phase = await page.eval(progress);
      assert.ok(phase > 0 && phase < .15, 'Expected the opening plot after the first wheel step, got ' + phase);
      // A collapsing address bar changes the viewport, while the tall
      // printed cover and the scroll offset stay exactly where they were.
      const extra = await page.eval(() => document.querySelector('[data-home-hero]').offsetHeight - innerHeight);
      if (viewport.mobile && extra > 80) {
        for (const height of [viewport.height + 80, viewport.height]) {
          await page.setViewport({...viewport, height});
          await page.eval(() => new Promise(resolve => requestAnimationFrame(() =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)))));
          const after = await page.eval(progress);
          assert.ok(Math.abs(after - phase) < .0002, 'Toolbar changed phase from ' + phase + ' to ' + after);
          assert.ok(Math.abs(await page.eval(() => scrollY) - early) <= 1, 'Toolbar shifted the cover');
        }
      }
    } else if(mode!=='anchor') await checkCover(page);
    if(mode==='noscript') assert.ok(!await page.eval(()=>!!document.querySelector('canvas.scene,[data-player]')));
    assert.equal(initial.opening, animated ? 1 : 0, 'Unexpected opening spacer count');
    assert.ok(!initial.oldMarks && initial.sketchCount === 1, 'Expected only the rail sketch in About Me');
    assert.ok(!initial.glError && initial.overflow <= 0, 'WebGL error or horizontal overflow');
    if (mode !== 'anchor' && mode !== 'cold') assert.ok(initial.scrollY <= 1, 'The first view jumped ahead');
    if (!animated) assert.ok(Math.abs(initial.gap) <= 1, 'The static fallback has empty scroll space');
    if (mode === 'nowebgl') assert.ok(!initial.gl, 'Unexpected WebGL');
    if (mode === 'reduced') {
      const still = await page.eval(() => [...document.querySelectorAll('#band-about > .band-inner > *')].every(el => {
        const style = getComputedStyle(el);
        return style.translate === 'none' && style.opacity === '1' && style.transitionDuration === '0s';
      }));
      assert.ok(still, 'Reduced motion still animates the About introduction');
    }
    if (mode === 'shader') assert.ok(initial.rejected > 0, 'Opening shader failure was not injected');
    if (animated || mode === 'shader') {
      assert.ok(initial.gl, 'Global renderer lost');
      assert.deepEqual(initial.holds, expectedHolds, 'Affected a later hold');
    } else assert.deepEqual(initial.holds, [], 'A static page retained transition spacers');
    if(mode==='context'){
      const draw=async p=>{
        const a=Math.max(0,document.querySelector('[data-home-hero]').offsetHeight-innerHeight);
        const b=document.querySelector('#band-about').getBoundingClientRect().top+scrollY;
        scrollTo({top:a+(b-a)*p,behavior:'instant'});
      };
      const active=async p=>{
        const scene=(await import('/static/site/scene/scene.js')).getScene();
        return Math.abs(scene?.openingState()?.p-p)<.002;
      };
      await page.eval(draw,.63333);
      await page.waitFor(active,{args:[.63333]});
      await page.eval(()=>{
        window.restoreOpening=document.querySelector('canvas.scene').getContext('webgl2').getExtension('WEBGL_lose_context');
        restoreOpening.loseContext();
      });
      await page.waitFor(()=>!document.documentElement.classList.contains('gl') && !document.querySelector('[data-opening]'));
      await page.eval(()=>restoreOpening.restoreContext());
      await page.waitFor(()=>document.documentElement.classList.contains('gl') && !!document.querySelector('[data-opening]'),{timeout:125000});
      for(const p of [.416111,.63333,.752,.87,.96]){
        await page.eval(draw,p);
        await page.waitFor(active,{args:[p]});
      }
      assert.deepEqual((await page.eval(state)).holds,expectedHolds);
    }
    if (mode === 'pause') await checkPlayAndPause(page);
    if (mode === 'navigation') await checkNavigation(page);
    if (mode !== 'anchor') {
      await page.eval(() => document.querySelector('#band-about').scrollIntoView({ behavior: 'instant', block: 'start' }));
    }
    await wait(1100);
    const settled = await page.eval(state);
    console.log(mode, settled);
    assert.ok(settled.reachable && !settled.glError && settled.overflow <= 0, 'About Me unavailable');
    assert.ok(!settled.oldMarks && settled.sketchCount === 1, 'Unexpected illustration after landing');
    assert.equal(settled.visible, 1, 'The live About link was not fully visible');
    assert.ok(settled.trainVisible, 'The train was hidden on the live drawing');
    assert.ok(settled.roleVisible && settled.railVisible, 'The introduction or sketch did not land');
    assert.ok(settled.captionTarget, 'The rail caption must link to the transit idea');
    // A taller About Me layout can continue below the fold on short devices.
    if (settled.captionBelow) {
      await page.eval(() => document.querySelector('#band-about a.ab-caption').scrollIntoView({ behavior: 'instant', block: 'center' }));
      await page.waitFor(() => {
        const r = document.querySelector('#band-about a.ab-caption').getBoundingClientRect();
        return r.top >= 0 && r.bottom <= innerHeight;
      });
    }
    assert.ok((await page.eval(state)).captionHit, 'Rail caption link unavailable');
    if (mode === 'anchor') assert.ok(Math.abs(initial.bandTop) < .45 * initial.height, 'Direct link skipped About Me');
    if(['noscript','reduced','navigation'].includes(mode)) await checkTrip(page,mode);
    const problems = page.problems();
    for (const key of ['exceptions', 'consoleErrors', 'logErrors', 'failedRequests', 'httpErrors'])
      assert.deepEqual(problems[key], [], key + ': ' + JSON.stringify(problems[key]));
  } finally { await page.close(); }
}

const browser = await launch({ preset: 'gpu' });
try {
  for (const mode of only ? [only] : cases) {
    try { await run(browser, mode); } catch (error) { console.error(mode, error); process.exitCode = 1; }
  }
} finally { await browser.close(); }
process.exit(process.exitCode ?? 0);
