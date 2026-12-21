import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Chess } from '../../../static/vendor/chess/chess.js';
import { guide, lessonStart, follow, truncate } from '../../../chess/page/lib/repertoire-guide.js';

const line = (moves, extra = {}) => ({name: 'Example', moves: moves.split(' '), ...extra});
const opening = (id, side, ...lines) => ({id, name:id, description:'', side, lines});
function after(moves) {
  const chess = new Chess();
  for (const san of moves.split(' ')) chess.move(san);
  return chess.fen();
}

test('the published course plays through the French c4 lesson and keeps the colors on each side', () => {
  const source = new URL('../../../chess/page/repertoire.json', import.meta.url);
  const book = guide(JSON.parse(readFileSync(source, 'utf8')));
  function play(side, start, steps) {
    let path = line(start);
    const chess = new Chess(after(start));
    let ply = path.moves.length;
    for (const [san, kind] of steps) {
      const choice = book.replies(chess.fen(), side, true, path).find(o => o.san === san);
      assert.equal(choice?.kind, kind, start + ' → ' + san);
      path = follow(path, ply, choice.entry);
      assert.equal(path.moves[ply++], san);
      chess.move(san);
    }
    return path;
  }
  for (const start of ['e4 e6 d4 d5', 'd4 e6 e4 d5']) {
    const path = play('black', start + ' e5 Bd7 Nf3 a6', [
      ['c4', 'mistake'], ['dxc4', 'course'], ['Bxc4', 'reply'], ['Bc6', 'course'],
    ]);
    assert.equal(path.moves.join(' '), start + ' e5 Bd7 Nf3 a6 c4 dxc4 Bxc4 Bc6');
    assert.deepEqual(path.mistakes, [9]);
    for (const ply of [9, 10, 11, 12]) assert.match(path.notes[ply], /\[French Attack PDF · p\. 5\]$/);
  }
  play('black', 'd4 e6 c4 f5 g3 Nf6 Bg2 d5 Nf3 c6 O-O Bd6', [
    ['Bf4', 'mistake'], ['Bxf4', 'course'], ['gxf4', 'reply'],
  ]);
  play('white', 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qxd4', [['Nf6', 'mistake'], ['e5', 'course']]);
  play('white', 'e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3', [
    ['e5', 'mistake'], ['dxe5', 'course'], ['Nxe5', 'reply'], ['Qe2', 'course'], ['Qe7', 'reply'],
  ]);
});

test('the personal 2.Nf3 French exchange rejoins the course after d4 and answers Nc3 with …d4', () => {
  const source = new URL('../../../chess/page/repertoire.json', import.meta.url);
  const book = guide(JSON.parse(readFileSync(source, 'utf8')));
  const replies = (moves, only = false) => book.replies(after(moves), 'black', only);
  const colors = (moves, only) => Object.fromEntries(replies(moves, only).map(r => [r.san, r.kind]));
  const start = 'e4 e6 Nf3 d5';
  const exchange = start + ' exd5 exd5';
  assert.deepEqual(colors(start), {Nc3:'reply', exd5:'reply'});
  assert.deepEqual(colors(start, true), {Nc3:'reply'});
  assert.deepEqual(colors(start + ' exd5'), {exd5:'recommended'});
  assert.deepEqual(colors(exchange), {d4:'reply', Nc3:'mistake'});
  assert.deepEqual(colors(exchange, true), {});
  assert.deepEqual(colors(exchange + ' Nc3'), {d4:'recommended'});
  const answer = replies(exchange + ' Nc3')[0].entry.line;
  assert.equal(answer.source, undefined);
  assert.match(answer.notes[7], /knight on c3 and gain space/);
  const transposed = exchange + ' d4';
  assert.deepEqual(colors(transposed), {Nc6:'course', Bd6:'course', Bg4:'course'});
  for (const {entry, san} of replies(transposed)) {
    const path = follow(line(transposed), 7, entry);
    assert.equal(path.moves.slice(0, 8).join(' '), transposed + ' ' + san);
  }
});

test('the repertoire distinguishes taught moves, regular replies, mistakes, warnings and personal lines', () => {
  const training = {source: 'BlackMood'};
  const black = opening('french', 'black',
    line('e4 e6 d4 d5 Nd2 Nc6 e5 Nxd4', {...training, mistakes: [7]}),
    line('e4 e6 d4 d5 Nd2 Nc6 c3 Nf6', {...training, mistakes: [8]}),
    line('e4 e6 d4 d5 Nd2 Nc6 c3 e5', training),
    line('e4 c5'));
  const white = opening('caro-kann', 'white', line('e4 c6 d4', {source:'WhiteMood'}));
  const book = guide({version: 1, openings:[black, white]});
  const inspect = (moves, side = 'black', only = false) =>
    Object.fromEntries(book.replies(after(moves), side, only).map(r => [r.san, r.kind]));
  assert.deepEqual(inspect('e4'), {e6:'course', c5:'personal'});
  assert.deepEqual(inspect('e4', 'black', true), {e6:'course'});
  assert.deepEqual(inspect('e4', 'white'), {c6:'reply'});
  assert.deepEqual(inspect('e4 e6 d4 d5 Nd2 Nc6'), {e5:'mistake', c3:'reply'});
  assert.deepEqual(inspect('e4 e6 d4 d5 Nd2 Nc6 c3'), {Nf6:'warning', e5:'course'});
  assert.deepEqual(inspect('e4 e6 d4 d5 Nd2 Nc6 e5'), {Nxd4:'course'});
  assert.deepEqual(inspect('e4 b5'), {});
  assert.equal(lessonStart(black.lines,'black'), 1);
});

test('a Dutch move order can join the French and retain both the played moves and relevant notes', () => {
  const dutch = line('d4 e6 e4 d5', {notes:{2:'Flexible.',4:'From the Dutch. [BlackMood PGN]'}});
  const french = line('e4 e6 d4 d5 Nd2 Nc6 e5 Nxd4', {
    source:'BlackMood', notes:{2:'Different order.',4:'From the French.',6:'Watch d4.'}, mistakes:[7],
  });
  const book = guide({version:1, openings:[opening('dutch','black',dutch), opening('french','black',french)]});
  const fen = after('d4 e6 e4 d5');
  const [option] = book.replies(fen, 'black', false, dutch);
  assert.equal(option.san, 'Nd2');
  const path = follow(dutch, 4, option.entry);
  assert.equal(path.moves.join(' '), 'd4 e6 e4 d5 Nd2 Nc6 e5 Nxd4');
  assert.deepEqual(path.notes, {...dutch.notes,6:'Watch d4.'});
  assert.deepEqual(path.mistakes, [7]);
  assert.deepEqual(truncate(path, 4), { moves:dutch.moves, notes:dutch.notes });
  assert.equal(follow(french, 4, option.entry), french);
  assert.deepEqual(book.replies(fen.replace('KQkq','KQ'), 'black'), []);
  assert.equal(book.replies(fen.replace(/0 3$/, '5 9'), 'black').length, 1);
});
