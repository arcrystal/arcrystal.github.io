import assert from 'node:assert/strict';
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
