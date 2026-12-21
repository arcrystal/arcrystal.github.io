// node --test tools/site/tests/*.test.mjs    The replay board's pure helpers: squares on the sheet,
// what a step animates, the timeline's ticks, the fading strokes, the brush shapes and the sheet image.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cellOf, transition, materialTicks, tickExtent, strokeStrength, brushPath, strokeFor, sheetSVG, washSVG,
  easeInOutCubic, seeded, FADE_PLIES, STEP_MS, GLIDE_MS,
} from '../../../chess/page/lib/replay.js';
import { ReplayModel } from '../../../chess/page/lib/replay-model.js';
import { readGame } from '../../../chess/page/lib/pgn.js';

// En passant, a promotion that captures, and castling on both sides.
const busy = () => readGame(['e4', 'd5', 'e5', 'f5', 'exf6', 'Nc6', 'fxg7', 'Bf5', 'gxh8=Q', 'Qd7', 'Nf3', 'O-O-O', 'Be2', 'e5', 'O-O']);

test('the replay leaves time to study each move after landing', () => {
  assert.ok(STEP_MS >= 1200 && STEP_MS - GLIDE_MS >= 700);
  assert.ok(GLIDE_MS >= 380 && GLIDE_MS < 600);
  assert.equal(FADE_PLIES, 6);
  assert.equal(easeInOutCubic(0), 0);
  assert.equal(easeInOutCubic(0.5), 0.5);
  assert.equal(easeInOutCubic(1), 1);
  assert.ok(Math.abs(easeInOutCubic(0.25) + easeInOutCubic(0.75) - 1) < 1e-12);
  assert.ok(easeInOutCubic(0.1) < 0.1 && easeInOutCubic(0.9) > 0.9);
});

test('the seeded generator repeats and stays in [0, 1)', () => {
  const a = seeded(42);
  const b = seeded(42);
  const xs = Array.from({ length: 200 }, () => a());
  assert.deepEqual(xs, Array.from({ length: 200 }, () => b()));
  assert.ok(xs.every((x) => x >= 0 && x < 1));
  assert.notDeepEqual(xs.slice(0, 5), Array.from({ length: 5 }, seeded(43)));
});

test('cells agree with the model for both sides of the board', () => {
  const m = new ReplayModel(busy());
  for (const flipped of [false, true]) {
    if (m.flipped !== flipped) m.flip();
    for (const s of m.squares()) assert.deepEqual(cellOf(s.sq, flipped), { col: s.col, row: s.row }, `${s.sq} flipped=${flipped}`);
  }
  assert.deepEqual(cellOf('a8'), { col: 0, row: 0 });
  assert.deepEqual(cellOf('a8', true), { col: 7, row: 7 });
});

test('one ply forward is a step, one back is a step back, anything else a jump', () => {
  const g = busy();
  assert.equal(transition(g, 3, 3), null);
  assert.deepEqual(transition(g, 0, 5), { kind: 'jump' });
  assert.deepEqual(transition(g, 15, 0), { kind: 'jump' });
  assert.deepEqual(transition(g, 0, 1), { kind: 'step', ply: 1, glides: [{ from: 'e2', to: 'e4', code: 'wP' }], capture: null, promotion: null });
  assert.deepEqual(transition(g, 1, 0), { kind: 'back', ply: 1, glides: [{ from: 'e4', to: 'e2', code: 'wP' }], capture: null, promotion: null });
  assert.equal(transition({ ok: false }, 0, 1), null);
});

test('en passant takes the pawn beside, not the square landed on', () => {
  const t = transition(busy(), 4, 5);        // 3. exf6 e.p.
  assert.deepEqual(t.glides, [{ from: 'e5', to: 'f6', code: 'wP' }]);
  assert.deepEqual(t.capture, { sq: 'f5', code: 'bP' });
});

test('a promotion that captures, both ways', () => {
  const g = busy();
  const t = transition(g, 8, 9);             // 5. gxh8=Q
  assert.deepEqual(t.glides, [{ from: 'g7', to: 'h8', code: 'wP' }]);
  assert.deepEqual(t.capture, { sq: 'h8', code: 'bR' });
  assert.deepEqual(t.promotion, { sq: 'h8', code: 'wQ', pawn: 'wP' });
  const back = transition(g, 9, 8);
  assert.equal(back.kind, 'back');
  assert.deepEqual(back.glides, [{ from: 'h8', to: 'g7', code: 'wP' }]);
  assert.deepEqual(back.capture, { sq: 'h8', code: 'bR' });
});

test('castling moves the rook too, on either wing', () => {
  const g = busy();
  assert.deepEqual(transition(g, 11, 12).glides, [{ from: 'e8', to: 'c8', code: 'bK' }, { from: 'a8', to: 'd8', code: 'bR' }]);
  assert.deepEqual(transition(g, 14, 15).glides, [{ from: 'e1', to: 'g1', code: 'wK' }, { from: 'h1', to: 'f1', code: 'wR' }]);
  assert.deepEqual(transition(g, 15, 14).glides, [{ from: 'g1', to: 'e1', code: 'wK' }, { from: 'f1', to: 'h1', code: 'wR' }]);
});

test('a planned step leads exactly to the next position', () => {
  const g = busy();
  for (let i = 0; i < g.moves.length; i += 1) {
    const board = { ...g.boards[i] };
    const t = transition(g, i, i + 1);
    if (t.capture) delete board[t.capture.sq];
    const moved = t.glides.map((x) => [x.to, board[x.from]]);
    for (const x of t.glides) delete board[x.from];
    for (const [sq, code] of moved) board[sq] = code;
    if (t.promotion) board[t.promotion.sq] = t.promotion.code;
    assert.deepEqual(board, g.boards[i + 1], `ply ${i + 1}`);
  }
});

test('timeline ticks carry the material balance after every ply', () => {
  const g = busy();
  const ticks = materialTicks(g);
  assert.equal(ticks.length, g.moves.length);
  assert.deepEqual(ticks.slice(0, 5).map((t) => t.balance), [0, 0, 0, 0, 1]);
  assert.equal(ticks[4].capture, true);
  assert.equal(ticks[8].balance, 1 + 1 + 5 + 8);   // pawns on f5 and g7, the rook, a pawn become a queen
  assert.deepEqual(materialTicks({ ok: false }), []);
});

test('ticks rise for White, fall for Black, and stop growing at ten points', () => {
  const level = tickExtent(0);
  assert.ok(level.top < 0 && level.bottom > 0 && level.bottom === -level.top);
  const white = tickExtent(3);
  const black = tickExtent(-3);
  assert.ok(white.top < level.top && white.bottom < level.bottom);
  assert.ok(black.bottom > level.bottom && black.top > level.top);
  assert.equal(white.top, -black.bottom);
  assert.equal(tickExtent(10).top, tickExtent(30).top);
  assert.ok(tickExtent(30).top >= -12);
});

test('a stroke fades over the next six plies; the whole game shows them all', () => {
  assert.equal(strokeStrength(10, 10), 1);
  assert.ok(strokeStrength(10, 11) < 1 && strokeStrength(10, 11) > strokeStrength(10, 12));
  assert.ok(strokeStrength(10, 15) > 0);
  assert.equal(strokeStrength(10, 16), 0);
  assert.equal(strokeStrength(10, 9), 0);
  assert.equal(strokeStrength(0, 0), 0);
  assert.equal(strokeStrength(30, 2, true), 1);
  assert.equal(strokeStrength(0, 2, true), 0);
});

const numbers = (d) => d.match(/-?\d+(\.\d+)?/g).map(Number);

test('a brush path is repeatable, finite and runs from 0 to its length', () => {
  const d = brushPath(90, { bend: 3, seed: 7 });
  assert.equal(d, brushPath(90, { bend: 3, seed: 7 }));
  assert.notEqual(d, brushPath(90, { bend: 3, seed: 8 }));
  assert.equal((d.match(/Z/g) || []).length, 3);   // the body and two dry hairs
  const n = numbers(d);
  assert.ok(n.every(Number.isFinite));
  const xs = n.filter((_, i) => i % 2 === 0);
  assert.ok(Math.min(...xs) > -6 && Math.max(...xs) < 90 * 1.08);
});

test('strokes start at the from-square and a knight bows toward the corner of its L', () => {
  const g = readGame(['Nf3']);
  const s = strokeFor(g.moves[0]);
  assert.deepEqual([s.x, s.y], [6 * 45 + 22.5, 7 * 45 + 22.5]);    // g1
  assert.equal(Math.round(s.length), Math.round(Math.hypot(45, 90)));
  assert.equal(Math.abs(s.bend), 10);
  const a = (s.angle * Math.PI) / 180;
  const mid = [s.x + (s.length / 2) * Math.cos(a) - s.bend * Math.sin(a), s.y + (s.length / 2) * Math.sin(a) + s.bend * Math.cos(a)];
  const straight = [s.x + (s.length / 2) * Math.cos(a), s.y + (s.length / 2) * Math.sin(a)];
  const corner = [s.x, s.y - 90];                                   // g3: two up, then one across
  const dist = (p) => Math.hypot(p[0] - corner[0], p[1] - corner[1]);
  assert.ok(dist(mid) < dist(straight));
  const flipped = strokeFor(g.moves[0], true);
  assert.deepEqual([flipped.x, flipped.y], [1 * 45 + 22.5, 0 * 45 + 22.5]);
});

test('the sheet has 32 ink-wash squares, each with its own seeded filter', () => {
  const svg = sheetSVG();
  assert.equal(svg, sheetSVG());
  const washes = [...svg.matchAll(/<filter id="w(\d+)"[^>]*>(.*?)<\/filter>/g)];
  assert.equal(washes.length, 32);
  const seeds = washes.map(([, , body]) => body.match(/seed="(\d+)"/)[1]);
  assert.equal(new Set(seeds).size, 32);
  assert.ok(washes.every(([, , body]) => body.includes('feDisplacementMap') && body.includes('feTurbulence')));
  assert.equal((svg.match(/filter="url\(#w\d+\)"/g) || []).length, 32);
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 420 420"/);
  assert.ok(!/[<>]\s*(script|image|foreignObject)/i.test(svg));
  assert.match(washSVG(3), /fill="#2F4A6B"/);
});
