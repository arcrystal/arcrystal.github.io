import assert from 'node:assert/strict';
import test from 'node:test';

// util.js reads the initial preference and registers listeners on import.
// Give each case a fresh module and restore even Node's lazy storage getter.
async function load(t, initial = null, denied = false) {
  const frames = [], classes = new Set(), tab = new EventTarget();
  let id = 0;
  const storage = {
    value: initial, reads: 0,
    getItem(key) {
      this.reads++;
      if (denied) throw new Error('Storage disabled');
      return key === 'ac-motion' ? this.value : null;
    },
    setItem(key, value) {
      if (denied) throw new Error('Storage disabled');
      if (key === 'ac-motion') this.value = value;
    },
  };
  const classList = { toggle(name, on) { if (on) classes.add(name); else classes.delete(name); } };
  const stubs = {
    window: tab, document: { documentElement: { classList } }, localStorage: storage,
    requestAnimationFrame(fn) { frames.push(fn); return ++id; },
  };
  for (const [name, value] of Object.entries(stubs)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, name, original);
      else delete globalThis[name];
    });
  }
  const { onTick, motion } = await import('../../../static/site/lib/util.js?' + encodeURIComponent(t.name));
  return { onTick, motion, frames, storage, classes, tab };
}

test('a ticker added during dispatch joins the next frame without scheduling a second loop', async t => {
  const { onTick, frames } = await load(t);
  const calls = [];
  const stop = onTick((dt, time) => {
    calls.push(['first', time]);
    stop();
    const end = onTick((dt, time) => { calls.push(['second', time]); end(); });
  });
  frames.shift()(100);
  assert.deepEqual(calls, [['first', 100]]);
  assert.equal(frames.length, 1);
  frames.shift()(116);
  assert.deepEqual(calls, [['first', 100], ['second', 116]]);
  assert.equal(frames.length, 0);
  const restart = onTick(() => restart());
  assert.equal(frames.length, 1);
  frames.shift()(200);
  assert.equal(frames.length, 0);
});

test('motion reads storage once and updates its cache and page class on local changes', async t => {
  const { motion, storage, classes } = await load(t, 'paused');
  assert.ok(classes.has('motion-paused'));
  for (let i = 0; i < 60; i++) assert.equal(motion.paused, true);
  motion.set(false);
  assert.equal(motion.paused, false);
  assert.equal(classes.has('motion-paused'), false);
  assert.equal(storage.value, 'playing');
  motion.set(true);
  assert.equal(storage.value, 'paused');
  assert.equal(storage.reads, 1);
});

test('motion follows cross-tab changes and clear while ignoring unrelated or unchanged values', async t => {
  const { motion, storage, classes, tab } = await load(t);
  const changes = [];
  motion.subscribe(value => changes.push(value));
  const send = key => tab.dispatchEvent(Object.assign(new Event('storage'), { key, newValue: storage.value }));
  send('other');
  assert.equal(storage.reads, 1);
  storage.value = 'paused';
  send('ac-motion');
  send('ac-motion');
  assert.equal(motion.paused, true);
  assert.ok(classes.has('motion-paused'));
  storage.value = null;
  send(null);
  assert.equal(motion.paused, false);
  assert.equal(classes.has('motion-paused'), false);
  assert.deepEqual(changes, [true, false]);
});

test('motion remains controllable when storage reads and writes are denied', async t => {
  const { motion, classes } = await load(t, null, true);
  assert.equal(motion.paused, false);
  const changes = [];
  motion.subscribe(value => changes.push(value));
  motion.set(true);
  assert.equal(motion.paused, true);
  assert.ok(classes.has('motion-paused'));
  motion.set(false);
  assert.equal(motion.paused, false);
  assert.deepEqual(changes, [true, false]);
});
