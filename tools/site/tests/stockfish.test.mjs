import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess, DEFAULT_POSITION } from '../../../static/vendor/chess/chess.js';
import { readAnalysis } from '../../../chess/page/lib/analysis.js';

function after(...moves) {
  const game = new Chess();
  for (const san of moves) game.move(san);
  return game.fen();
}

test('Stockfish uses White’s perspective on both sides of a move', () => {
  const white = 'info depth 12 seldepth 18 multipv 1 score cp 47 nodes 11244 time 42 pv e2e4 e7e5 g1f3';
  assert.deepEqual(readAnalysis(DEFAULT_POSITION, white), {
    depth: 12, evaluation: '+0.47', line: '1.e4 e5 2.Nf3',
  });
  const black = 'info depth 19 seldepth 22 multipv 1 score cp -47 nodes 681674 time 610 pv e5d4 f3d4 g8f6';
  assert.deepEqual(readAnalysis(after('e4', 'e5', 'Nf3', 'Nc6', 'd4'), black), {
    depth: 19, evaluation: '+0.47', line: '3…exd4 4.Nxd4 Nf6',
  });
});

test('Stockfish shows mate, promotion and castling in algebraic notation', () => {
  const mate = 'info depth 30 seldepth 2 multipv 1 score mate 1 nodes 710 pv d8h4';
  assert.deepEqual(readAnalysis(after('f3', 'e5', 'g4'), mate), {
    depth: 30, evaluation: '−M1', line: '2…Qh4#',
  });
  const promotion = '7k/P7/8/8/8/8/8/7K w - - 0 41';
  assert.equal(readAnalysis(promotion, 'info depth 4 score mate 4 pv a7a8q').line, '41.a8=Q+');
  const kingside = after('e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6');
  assert.equal(readAnalysis(kingside, 'info depth 9 score cp 0 pv e1g1').line, '4.O-O');
});

test('intermediate bounds and unusable Stockfish output do not replace the last full score', () => {
  for (const packet of [
    'info depth 6 score cp 48 upperbound pv d2d4',
    'info depth 6 score cp 19 lowerbound pv e2e4',
    'info depth 1 score cp 12',
    'info depth 5 score cp 35 pv g8f6',
    'bestmove e2e4 ponder e7e5',
  ]) assert.equal(readAnalysis(DEFAULT_POSITION, packet), null);
});
