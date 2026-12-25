#!/usr/bin/env node
// node tools/site/cosmos_fallback_check.mjs [--only nowebgl|reduced|legacy|steel|missing|pause|context]
// Exercise the public Science transition through independent browser contexts.
import assert from 'node:assert/strict';
import { parseArgs } from 'node:util';
import { setTimeout as wait } from 'node:timers/promises';
import { launch, parseSize } from './cdp.mjs';

const { values: { base, only } } = parseArgs({ options: {
  base: { type: 'string', default: 'http://127.0.0.1:8100' }, only: { type: 'string' },
} });
const cases = ['nowebgl', 'reduced', 'legacy', 'steel', 'missing', 'pause', 'context'];
if (only && !cases.includes(only)) throw Error('Use --only ' + cases.join(', '));

// Disable individual storm programs. Check the separate front/back draws,
// the depth-tested stellar field and the independent click cover.
function instrument(mode) {
  if (mode === 'nowebgl') {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (name, ...args) {
      return name.includes('webgl') ? null : get.call(this, name, ...args);
    };
    return;
  }
  const api = WebGL2RenderingContext.prototype;
  const probe = window.scienceProbe = {
    rejected: 0, back: 0, front: 0, cover: 0, cubes: 0, crest: 0, steel: 0,
    helix: 0, sparks: 0, shells: 0, field: 0, water: 0, canopy: 0, cubeOverlap: 0,
  };
  if (mode === 'legacy' || mode === 'steel') {
    const marker = mode === 'legacy' ? '// STORM_CUBES' : '// STORM_STEEL';
    const source = api.shaderSource;
    api.shaderSource = function (shader, code) {
      if (code.includes(marker)) {
        probe.rejected++;
        code += '\n#error unavailable_storm\n';
      }
      source.call(this, shader, code);
    };
  }
  const draw = api.drawArraysInstanced;
  api.drawArraysInstanced = function (mode, start, count, instances) {
    const program = this.getParameter(this.CURRENT_PROGRAM);
    // The crest and its sparks share uArc. Only the sparks use a single quad.
    if (this.getUniformLocation(program, 'family') && this.getUniformLocation(program, 'spin') && this.isEnabled(this.DEPTH_TEST)) {
      probe.field |= 1 << this.getUniform(program, this.getUniformLocation(program, 'family'));
    } else if (mode === this.TRIANGLE_STRIP && this.getUniformLocation(program, 'divisions')) {
      probe.water += instances;
    } else if (mode === this.TRIANGLE_STRIP && this.getUniformLocation(program, 'bowCentre') &&
        this.getUniform(program, this.getUniformLocation(program, 'uPass')) === 2) {
      probe.canopy += instances;
    } else if (count === 6 && this.getParameter(this.DEPTH_WRITEMASK) && this.getUniformLocation(program, 'uFormation') &&
        this.getUniformLocation(program, 'uStorm') && !this.getUniformLocation(program, 'uPass')) {
      const p = this.getUniform(program, this.getUniformLocation(program, 'uH'));
      if (p > .46 && p < .59) probe.shells = Math.max(probe.shells, instances);
    } else if (instances && this.getUniformLocation(program, 'uArc')) {
      if (count === 6) probe.steel++;
      else probe.crest++;
    } else if (count === 36 && instances > 100) {
      const click = this.getUniformLocation(program, 'uClick');
      const pass = this.getUniformLocation(program, 'uPass');
      if (click && this.getUniform(program, click)) probe.cover++;
      else if (pass) {
        const p = this.getUniform(program, this.getUniformLocation(program, 'uH'));
        if (p > .46 && p < .59) probe.cubeOverlap++;
        const side = this.getUniform(program, pass);
        if (side === 0) probe.back++;
        if (side === 1) probe.front++;
        probe.cubes = instances;
      }
    } else if (probe.front && this.getUniformLocation(program, 'uTurn')) {
      // The outer wind and its sparks must weave around the near cubes.
      // A prepainted background or a flat overlay would fail this check.
      const pass = this.getUniformLocation(program, 'uPass');
      if (this.isEnabled(this.DEPTH_TEST) && !this.getParameter(this.DEPTH_WRITEMASK)) {
        if (pass && this.getUniform(program, pass) === 1) probe.helix++;
        if (count === 6) probe.sparks = Math.max(probe.sparks, instances);
      }
    }
    draw.call(this, mode, start, count, instances);
  };
}

async function seek(fraction) {
  const { HOLD, holdFor } = await import('/static/site/lerp.js');
  const hold = document.querySelector('.seam-hold[data-to="cosmos"]');
  const pin = matchMedia('(pointer:coarse)').matches || innerWidth < 700 ? HOLD.pinTouch : HOLD.pin;
  const { leadIn, leadOut } = holdFor('cosmos', pin);
  const start = hold.getBoundingClientRect().top + scrollY - leadIn * innerHeight;
  const span = hold.offsetHeight + (leadIn + leadOut - 1) * innerHeight;
  scrollTo({ top: Math.ceil(start + span * fraction), behavior: 'instant' });
  await new Promise(resolve => setTimeout(resolve, 350));
  return { width: innerWidth, height: innerHeight, scrollWidth: document.documentElement.scrollWidth, coarse: matchMedia('(pointer:coarse)').matches,
    hold: hold.offsetHeight, screens: span / innerHeight };
}

async function storm() {
  return (await import('/static/site/scene/scene.js')).getScene()?.cosmosState();
}

async function checkRecovery(page, pose) {
  for (const size of ['844x390', '390x844', '820x1180', '1280x800']) {
    await page.setViewport({ ...parseSize(size + '@1'), mobile: false });
    await wait(60);
  }
  await wait(350);
  const geometry = await page.eval(seek, .46);
  const resized = await page.eval(storm);
  console.log('Resize', geometry, 'original P', pose.P, 'restored P', resized?.P);
  assert.ok(resized?.active && Math.abs(pose.P - resized.P) < .002, 'Cube storm lost after resize');
  assert.deepEqual(resized.stars, pose.stars, 'Star plan lost after resize');
  const lose = await page.eval(() => {
    const gl = document.querySelector('canvas.scene').getContext('webgl2');
    window.lostStorm = gl.getExtension('WEBGL_lose_context');
    window.lostStorm?.loseContext();
    return !!window.lostStorm;
  });
  if (!lose) throw Error('Context recovery requires WEBGL_lose_context');
  await page.waitFor(() => !document.querySelector('.seam-hold[data-to="cosmos"]'));
  await page.eval(() => window.lostStorm.restoreContext());
  await page.waitFor(() => document.querySelector('.seam-hold[data-to="cosmos"]'), { timeout: 60000 });
  await page.eval(seek, .46);
  await page.waitFor(async () => (await import('/static/site/scene/scene.js')).getScene()?.cosmosState()?.active, { timeout: 60000 });
  const restored = await page.eval(storm);
  assert.ok(Math.abs(pose.P - restored.P) < .002, 'Cube storm lost after WebGL recovery');
  assert.deepEqual(restored.stars, pose.stars, 'Star plan lost after WebGL recovery');
}

function state() {
  const band = document.querySelector('.band--science'), fig = band.querySelector('.sx-band-sim');
  const hold = document.querySelector('.seam-hold[data-to="cosmos"]');
  const still = fig.querySelector('.sx-still'), canvas = fig.querySelector('.sx-pulsar-stage canvas:last-child');
  const link = band.querySelector('.band-title a'), target = canvas || still;
  const r = target.getBoundingClientRect();
  const style = getComputedStyle(target);
  const gl = document.querySelector('canvas.scene')?.getContext('webgl2');
  return {
    hold: hold ? hold.closest('.seam-wrap') ? 'wrapped' : 'free' : 'none',
    gl: !!gl, glError: gl?.getError(), paused: document.documentElement.classList.contains('motion-paused'),
    racing: !!document.querySelector('.seam-hold[data-to="glass"]'),
    live: !!canvas && fig.classList.contains('is-live'), phase: fig.pulsar?.phase,
    flying: !!fig.inFlight, shine: link.classList.contains('is-lit'),
    visible: r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight &&
      style.visibility === 'visible' && Number(style.opacity) > .9,
    accessible: !band.closest('[inert]') && link.pathname === '/science/' && getComputedStyle(link).visibility === 'visible',
    hit: document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === target,
    draws: window.scienceProbe,
  };
}

async function run(browser, mode) {
  const missing = mode === 'missing', legacy = mode === 'legacy';
  const mobile = mode !== 'pause' && mode !== 'context' && !legacy;
  const page = await browser.newPage({
    ...parseSize(mobile ? '390x844@2' : '1280x800@1'), isolate: true, reducedMotion: mode === 'reduced',
    init: ['(' + instrument + ')(' + JSON.stringify(mode) + ')'],
    blockUrls: missing ? ['*/science/page/sims/pulsar.js*'] : [],
  });
  console.log('Checking', mode);
  try {
    await page.goto(base + '/', { waitUntil: 'load' });
    await page.waitFor(() => document.documentElement.classList.contains('app-ready') &&
      document.documentElement.classList.contains('visuals-ready'), { timeout: 125000 });
    const initial = await page.eval(state);
    assert.equal(initial.gl, mode !== 'nowebgl');
    if (mode === 'reduced' || mode === 'nowebgl') {
      assert.equal(initial.hold, 'none');
      await page.eval(() => document.querySelector('.sx-band-sim').scrollIntoView({ behavior: 'instant', block: 'center' }));
    } else {
      assert.equal(initial.hold, 'free');
      assert.ok(initial.racing, 'Racing hold lost');
      // Ignore the small offscreen shader warmup.
      await page.eval(() => Object.assign(window.scienceProbe,
        { steel: 0, crest: 0, shells: 0, field: 0, water: 0, canopy: 0, cubeOverlap: 0 }));
      const geometry = await page.eval(seek, .46);
      console.log('Hold', geometry);
      const mid = await page.eval(state), pose = await page.eval(storm);
      assert.equal(mid.glError, 0, 'WebGL error during the storm');
      assert.equal(mid.draws.rejected > 0, legacy || mode === 'steel', 'Shader failure injection');
      assert.equal(mid.draws.steel > 0, !legacy && mode !== 'steel', 'Incorrect steel spark draw');
      assert.equal(mid.draws.crest > 0, !legacy, 'Incorrect golden crest draw');
      assert.equal(!!pose?.active, !legacy, 'Incorrect storm renderer');
      assert.ok(mid.draws.back > 0 && mid.draws.front > 0, 'Missing rear or front cubes');
      if (!legacy) {
        assert.equal(mid.draws.cubes, pose.cols * pose.rows, 'Incomplete cube draw');
        assert.ok(mid.draws.helix > 0, 'Missing depth-tested outer helix');
        assert.ok(mid.draws.sparks > 0, 'Missing sparks on the wind');
        assert.ok(mid.draws.water > 0, 'Missing river folds on the funnels');
        await page.eval(seek, .64);
        const star = await page.eval(state);
        assert.ok(star.draws.shells >= 3 * 224 + 6000, 'Missing dipole marks and sparks');
        assert.equal(star.draws.cubeOverlap, 0, 'The field should turn clear of the cube swarm');
        assert.equal(star.draws.field & 63,63,'Incomplete magnetosphere');
        assert.ok(star.draws.field & (1 << 9), 'Missing rotating magnetic beams');
        assert.ok(star.draws.field & (1 << 10), 'Missing equatorial spiral arms');
        assert.ok(star.draws.field & (1 << 11), 'Missing spray from the spinning arms');
        assert.ok(star.draws.canopy > 0, 'Missing underside of the shock');
      }
      if (mode === 'context') await checkRecovery(page, pose);
      if (mode === 'pause') {
        // Toggle in the middle of the final reflection, with the plot entering.
        await page.eval(seek, .915);
        const lit = await page.eval(state);
        assert.ok(lit.shine && lit.flying, 'Expected a lit title and active approach');
        await page.click('[data-motion-toggle]');
        await page.waitFor(() => !document.querySelector('.seam-hold[data-to="cosmos"]'));
        await page.eval(() => document.querySelector('.sx-band-sim').scrollIntoView({ behavior: 'instant', block: 'center' }));
        await page.waitFor(() => document.querySelector('.sx-band-sim.is-live'));
        const stopped = await page.eval(state);
        assert.ok(stopped.paused && stopped.accessible && stopped.visible);
        assert.ok(!stopped.shine && !stopped.flying, 'Science light persisted after pause');
        await wait(350);
        assert.equal((await page.eval(state)).phase, stopped.phase);
        await page.click('[data-motion-toggle]');
        await page.waitFor(() => document.querySelector('.seam-hold[data-to="cosmos"]'));
        assert.equal((await page.eval(state)).hold, 'free');
        await page.eval(seek, .55);
        const resumed = await page.eval(storm);
        assert.ok(resumed?.active && resumed.P > .25 && resumed.P < .6, 'Vortex did not resume');
      }
      await page.eval(seek, 1);
      if (mobile) assert.ok(geometry.scrollWidth <= 390 && geometry.width <= 390, 'Science overflowed the viewport');
      assert.ok(Math.abs(geometry.screens - (mobile ? 3.6 : 4.8)) < .005, 'Unexpected Science hold');
    }
    if (!missing) await page.waitFor(() => document.querySelector('.sx-band-sim.is-live'), { timeout: 10000 });
    await wait(800);
    const final = await page.eval(state);
    console.log(mode, final);
    assert.ok(final.visible && final.accessible && !final.paused && !final.glError);
    assert.ok(!final.shine, 'Lingering title reflection');
    if (final.hold === 'none') assert.equal(final.flying, false);
    assert.equal(final.live, !missing);
    if (mode === 'reduced') {
      await wait(350);
      assert.equal((await page.eval(state)).phase, final.phase);
    }
    if (mode === 'pause') {
      assert.ok(final.hit, 'The released pulsar canvas must respond to the pointer');
      const initialCover = await page.eval(() => window.scienceProbe.cover);
      await page.click('.site-nav [data-nav="science"]');
      await page.waitFor(() => location.pathname === '/science/' && document.querySelector('main h1'), { timeout: 15000 });
      await wait(1400);
      const click = await page.eval(() => window.scienceProbe.cover);
      console.log('Science click cover draws', click);
      assert.equal(click, initialCover, 'The direct header route should skip the particle cover');
    }
    const problems = page.problems();
    if (missing) {
      assert.ok(problems.blockedByTest > 0);
      problems.consoleErrors = problems.consoleErrors.filter(e => !e.text.includes('pulsar did not start'));
    }
    for (const category of ['exceptions', 'consoleErrors', 'logErrors', 'httpErrors', 'failedRequests']) {
      assert.deepEqual(problems[category], []);
    }
  } catch (error) {
    console.error(mode, await page.eval(state).catch(() => null), page.problems());
    throw error;
  } finally { await page.close(); }
}

const browser = await launch({ preset: 'gpu' });
try {
  for (const mode of only ? [only] : cases) {
    try { await run(browser, mode); } catch (error) { console.error(error); process.exitCode = 1; }
  }
} finally { await browser.close(); }
process.exit(process.exitCode ?? 0);
