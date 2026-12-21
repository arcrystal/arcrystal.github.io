// node tools/site/repertoire_check.mjs
// Exercise the writer and the static reader against one throwaway book.
// The user's repertoire is never written, and no Chess.com API requests leave Chrome.
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { withBrowser } from './cdp.mjs';
import { useChessFixtures } from './fixtures/chess/index.mjs';
import { createEditorServer } from './repertoire.mjs';

const dir = await mkdtemp(path.join(tmpdir(), 'chess-editor-'));
const file = path.join(dir, 'repertoire.json');
const fixture = {version:1, openings:[
  {id:'open', name:'Open Game', side:'white', description:'Example',
    lines:[{name:'Vienna',moves:['e4','e5','Nc3']},{name:'Scotch',source:'WhiteMood',moves:['e4','e5','Nf3','Nc6','d4'],
      notes:{2:'Play for the center. [Scotch Game PDF · p. 1]'}}]},
]};
await writeFile(file, JSON.stringify(fixture));
const server = await createEditorServer({file});
const editor = server.url + 'tools/site/repertoire/';
const publicBook = server.url + 'chess/chess.html#repertoire';
async function set(page, selector, value) {
  await page.eval((sel, v) => {
    const el = document.querySelector(sel);
    el.value = v;
    el.dispatchEvent(new Event('input', {bubbles:true}));
    el.dispatchEvent(new Event('change', {bubbles:true}));
  }, selector, value);
}
const sq = key => `.book-cell[data-sq="${key}"]`;
const position = page => page.eval(() => Number(document.querySelector('.book-stage').dataset.ply));
const fits = page => page.eval(() => document.documentElement.scrollWidth <= innerWidth);
async function boardSize(page, width, pieceWidth) {
  const sizes = await page.eval(() => {
    const board = document.querySelector('.book-grid').getBoundingClientRect();
    const piece = document.querySelector('.book-cell .book-piece');
    const cell = piece.parentElement.getBoundingClientRect(), man = piece.getBoundingClientRect();
    return {
      board: board.width, piece: man.width, bottom: board.bottom, screen: innerHeight,
      dx: man.x + man.width / 2 - cell.x - cell.width / 2,
      dy: man.y + man.height / 2 - cell.y - cell.height / 2,
    };
  });
  assert.ok(Math.abs(sizes.board - width) < .1, `Expected board width ${width}, got ${sizes.board}`);
  assert.ok(Math.abs(sizes.piece - pieceWidth) < .1, 'Keep pieces at their original size');
  assert.ok(Math.hypot(sizes.dx, sizes.dy) < .1, 'Center pieces on the enlarged squares');
  assert.ok(sizes.bottom <= sizes.screen, 'All eight ranks should be visible');
}
async function drag(page, from, to) {
  const points = await page.eval(sels => {
    document.querySelector('.book-field').scrollIntoView({block:'center', behavior:'instant'});
    return sels.map(sel => {
      const r = document.querySelector(sel).getBoundingClientRect();
      return [r.x+r.width/2,r.y+r.height/2];
    });
  }, [sq(from),sq(to)]);
  await page.drag(...points);
}
async function arrow(page, direction, ply) {
  await page.press('Arrow' + direction);
  assert.equal(await position(page), ply, `Arrow${direction} should reach ply ${ply}`);
}
async function playScotch(page) {
  await drag(page,'g1','f3');
  assert.equal(await position(page),3);
  assert.ok(await page.eval(() => document.activeElement.matches('.book-cell')));
  await page.press('Shift+ArrowLeft');
  assert.equal(await page.eval(() => document.activeElement.dataset.sq), 'f1');
  assert.equal(await position(page),3);
  await arrow(page,'Left',2);
  await arrow(page,'Right',3);
  await arrow(page,'Down',0);
  await arrow(page,'Up',5);
  // The visible board should also work without a click on any control.
  await page.eval(() => document.activeElement.blur());
  await arrow(page,'Down',0);
  await arrow(page,'Right',1);
  await arrow(page,'Left',0);
  await arrow(page,'Up',5);
}
async function nativeArrows(page, selector) {
  const before = await position(page);
  // Check for preventDefault without opening the OS picker or changing lines.
  assert.ok(await page.eval(sel => {
    const el = document.querySelector(sel);
    el.focus({preventScroll:true});
    return ['ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].every(key =>
      el.dispatchEvent(new KeyboardEvent('keydown', {key, bubbles:true, cancelable:true})));
  }, selector), `Keep native arrow keys in ${selector}`);
  assert.equal(await position(page),before);
}
async function frenchMistake(page) {
  const reds = () => page.eval(() => [...document.querySelectorAll('.book-arrows [data-kind="mistake"]')]
    .map(path => [path.dataset.from, path.dataset.to, path.hasAttribute('data-played'), getComputedStyle(path).fill]));
  await page.click('.book-moves [data-ply="2"]');
  assert.deepEqual(await reds(), [['c2','c4',false,'rgb(207, 51, 42)']]);
  await drag(page,'c2','c4');
  assert.deepEqual(await reds(), [['c2','c4',true,'rgb(207, 51, 42)']]);
  assert.ok(await page.eval(() => document.querySelector('.book-arrows [data-san=d5]') !== null));
  await arrow(page,'Right',4);
  assert.deepEqual(await reds(), []);
}
async function write(page) {
  await page.goto(editor);
  await page.waitFor(() => document.querySelector('#editor:not([hidden])'));
  assert.ok(await fits(page));
  await boardSize(page, 716.5, 73.3125);
  assert.equal(await page.eval(() => document.querySelector('#line optgroup').label), 'ChessMood · WhiteMood');
  await set(page,'#line','1');
  await page.click('.book-moves [data-ply="2"]');
  await playScotch(page);
  await page.click(sq('e5'));
  await page.click(sq('d4'));
  assert.equal(await position(page),6);
  assert.equal(await page.eval(() => document.querySelector('#line optgroup')), null);
  await page.click('#undo');
  assert.equal(await page.eval(() => document.querySelector('#line optgroup option').value),'1');
  await page.click('#new-opening');
  await set(page,'#opening-dialog [name=title]','New defense');
  await set(page,'#opening-dialog [name=side]','black');
  await page.click('#opening-dialog .primary');
  assert.equal(await page.eval(() => document.querySelector('.book-cell').dataset.sq), 'h1');
  await drag(page,'e2','e4');
  assert.equal(await position(page),1);
  await page.click(sq('c7'));
  await page.click(sq('c5'));
  assert.equal(await position(page),2);
  await page.click('.book-transport [data-act=prev]');
  await page.click(sq('e7'));
  await page.click(sq('e5'));
  assert.equal(await page.eval(() => document.querySelector('#line').length), 2);
  await page.click('#edit-line');
  await set(page, '#line-dialog [name=title]', 'A branch');
  await page.click('#line-dialog .primary');
  await page.click('#undo');
  assert.equal(await page.eval(() => document.querySelector('#line').selectedOptions[0].text), 'Line 2');
  await page.click('#redo');
  await page.click('#mistake');
  await set(page, '#note', 'An opening note <em>on e5</em>.');
  await nativeArrows(page,'#note');
  await page.click('#import');
  await set(page, '#import-dialog [name=moves]', '1. e4 e9');
  await page.click('#import-dialog .primary');
  await page.waitFor(() => document.querySelector('#import-dialog [role=alert]').textContent);
  await set(page, '#import-dialog [name=moves]', '1. e4 d5 {Scandinavian} 2. exd5 Qxd5');
  await page.click('#import-dialog .primary');
  assert.equal(await position(page),4);
  await page.click('#import');
  await set(page, '#import-dialog [name=moves]', '1. e4 e6 2. c4? d5');
  await page.click('#import-dialog .primary');
  await frenchMistake(page);
  await page.click('#save');
  await page.waitFor(() => document.querySelector('#state').textContent === 'Saved locally');
  const disk = JSON.parse(await readFile(file, 'utf8'));
  const added = disk.openings.at(-1);
  assert.deepEqual(disk.openings[0], fixture.openings[0]);
  assert.equal(added.side,'black');
  assert.deepEqual(added.lines.map(l => l.moves), [['e4','c5'],['e4','e5'],['e4','d5','exd5','Qxd5'],['e4','e6','c4','d5']]);
  assert.deepEqual(added.lines[3].mistakes,[3]);
  assert.equal(added.lines[1].name,'A branch');
  assert.deepEqual(added.lines[1].mistakes,[2]);
  assert.equal(added.lines[1].notes[2],'An opening note <em>on e5</em>.');
  assert.equal(added.lines[2].notes[2],'Scandinavian');
  await page.goto(editor);
  await page.waitFor(() => document.querySelector('#opening')?.length === 2);
  assert.deepEqual(page.problems().exceptions, []);
}

async function read(page, width) {
  await useChessFixtures(page,'offline');
  await page.send('Page.addScriptToEvaluateOnNewDocument', {source: `
    window.engineTraffic = [];
    const WorkerBase = window.Worker;
    window.Worker = class extends WorkerBase {
      constructor(...args) {
        super(...args);
        this.engine = String(args[0]).includes('stockfish');
        if (this.engine) window.engineTraffic.push('started');
      }
      postMessage(message, ...args) {
        if (this.engine) window.engineTraffic.push(message);
        super.postMessage(message, ...args);
      }
    };
  `});
  await page.goto(publicBook);
  await page.waitFor(() => document.querySelector('.book-cell'));
  if (width === 1440) await boardSize(page, 734, 73.75);
  else await boardSize(page, 382, 45.25);
  assert.equal(await page.eval(() => document.querySelector('.chess-section').id), 'repertoire');
  assert.equal(await page.eval(() => document.querySelector('.book-cell').dataset.sq), 'h1');
  assert.equal(await position(page), 1);
  assert.equal(await page.eval(() => document.querySelector('.book-arrows [data-san=e5]').dataset.kind), 'warning');
  await page.click('.book-transport [data-act=flip]');
  assert.equal(await position(page), 2);
  assert.ok(await fits(page));
  assert.equal(await page.eval(() => document.querySelectorAll('.book-choices button').length), 2);
  assert.equal(await page.eval(() => document.querySelector('.book-arrows [data-san=Nf3]').dataset.kind), 'course');
  await page.click('.book-choices button[data-san=Nc3]');
  assert.equal(await position(page),3);
  await page.click('.book-filter input');
  assert.equal(await position(page),2);
  assert.equal(await page.eval(() => document.querySelector('.book-score select').length),1);
  assert.equal(await page.eval(() => document.querySelector('.book-annotation small').textContent),'Scotch Game PDF · p. 1');
  assert.equal(await page.eval(() => document.querySelector('.book-course').href),'https://chessmood.com/course/whitemood-openings');
  await page.click('.book-filter input');
  assert.equal(await page.eval(() => document.querySelector('.book-score select').selectedIndex),1);
  await nativeArrows(page,'.book-score select');
  await playScotch(page);
  await arrow(page,'Left',4);
  await arrow(page,'Left',3);
  await page.click('.book-transport [data-act=next]');
  assert.equal(await position(page),4);
  await page.press('ArrowLeft');
  assert.equal(await position(page),3);
  await page.click('.book-return');
  assert.equal(await position(page),2);
  await page.click('.book-moves [data-ply="1"]');
  assert.equal(await position(page),1);
  await page.click('.book-transport [data-act=flip]');
  assert.equal(await page.eval(() => document.querySelector('.book-cell').dataset.sq), 'h1');
  await set(page,'.book-intro select','new-defense');
  assert.ok(await page.eval(() => document.querySelector('.book-filter').hidden && document.querySelector('.book-course').hidden));
  assert.equal(await position(page),1);
  await page.click('.book-choices button[data-san=e6]');
  assert.ok(await page.eval(() => !!document.querySelector('.book-choices [data-kind=mistake][data-san=c4]')));
  await frenchMistake(page);
  await arrow(page,'Left',3);
  await page.click('.book-key button');
  assert.equal(await page.eval(() => document.querySelector('.book-arrows').childElementCount),0);
  await page.click('.book-key button');
  await page.click('.book-moves [data-ply="1"]');
  await page.click('.book-choices button[data-san=e5]');
  assert.equal(await page.eval(() => document.querySelector('.book-annotation').textContent), 'An opening note <em>on e5</em>.');
  await page.click('.book-choices button');
  assert.equal(await position(page),1);
  await page.click('.book-transport [data-act=first]');
  await page.click('.book-transport [data-act=play]');
  await page.waitFor(() => document.querySelector('.book-stage').dataset.ply === '2');
  assert.equal(await page.eval(() => document.querySelector('.book-transport [data-act=play]').title),'Play line');
  await drag(page,'a2','a3');
  assert.equal(await position(page),3);
  assert.equal(await page.eval(() => document.querySelector('.book-arrows').childElementCount),0);
  await page.click('.book-return');
  assert.equal(await position(page),2);
  assert.deepEqual(await page.eval(() => window.engineTraffic), []);
  assert.ok(!page.requests.some(r => r.url.includes('stockfish')));
  await page.click('.engine-toggle');
  await page.waitFor(() => document.querySelector('.engine-output span').textContent.length);
  await page.click('.book-transport [data-act=first]');
  await page.waitFor(() => document.querySelector('.engine-output:not([hidden]) span')?.textContent.startsWith('1.'));
  const commands = await page.eval(() => window.engineTraffic);
  assert.deepEqual(commands.filter(m => m.startsWith('setoption name Threads')), ['setoption name Threads value 1']);
  assert.deepEqual(commands.filter(m => m.startsWith('go ')), ['go depth 30', 'go depth 30']);
  await page.click('.engine-toggle');
  assert.equal(await page.eval(() => document.querySelector('.engine-toggle').textContent), 'Load Stockfish');
  assert.deepEqual(page.problems().exceptions, []);
}
try {
  await withBrowser({preset:'nowebgl'}, async browser => {
    const desk = await browser.newPage({width:1300,height:850,isolate:true});
    try { await write(desk); console.log('Local creation, drag, branching, undo, import, save and reload passed.'); }
    finally { await desk.close(); }
    for (const width of [1440,390]) {
      const page = await browser.newPage({width,height:width===390?844:900,mobile:width===390,isolate:true});
      try { await read(page, width); console.log('Public play, notes, switching sides and navigation passed at',width); }
      finally { await page.close(); }
    }
  });
} finally {
  await server.close();
  await rm(dir,{recursive:true, force:true});
}
