import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { choices, readLine, validateRepertoire, writePgn } from '../../../chess/page/lib/repertoire-model.js';

const study = () => ({
  version: 1,
  openings: [{
    id: 'scotch', name: 'Scotch Game', side: 'white', description: '',
    lines: [
      { name: 'Main', moves: ['e4', 'e5', 'Nf3'], notes: { 0: 'Start here.', 2: 'Develop.' } },
      { name: 'Two knights', moves: ['e4', 'e5', 'Nf3', 'Nc6'] },
      { name: 'Vienna', moves: ['e4', 'e5', 'Nc3'] },
      { name: 'Other defense', moves: ['e4', 'c5', 'Nc3'] },
    ],
  }],
});

test('the published repertoire validates and all its lines export as readable PGNs', () => {
  const source = new URL('../../../chess/page/repertoire.json', import.meta.url);
  const data = JSON.parse(readFileSync(source, 'utf8'));
  const before = structuredClone(data);
  assert.equal(validateRepertoire(data), data);
  assert.deepEqual(data, before);
  for (const opening of data.openings) for (const line of opening.lines) {
    const imported = readLine(writePgn(opening, line));
    assert.deepEqual(imported.moves, line.moves);
    assert.deepEqual(imported.mistakes, line.mistakes);
    assert.equal(imported.source, line.source);
    assert.equal(imported.recommended, line.recommended);
  }
});

test('the current continuation comes first and counts include only lines with the same prefix', () => {
  const { lines } = study().openings[0];
  assert.deepEqual(choices(lines, 0, 1), [{ san: 'e4', index: 1, count: 4 }]);
  assert.deepEqual(choices(lines, 1, 3), [{ san: 'c5', index: 3, count: 1 }, { san: 'e5', index: 0, count: 3 }]);
  assert.deepEqual(choices(lines, 2, 1), [{ san: 'Nf3', index: 1, count: 2 }, { san: 'Nc3', index: 2, count: 1 }]);
  assert.deepEqual(choices(lines, 2, 3), [{ san: 'Nc3', index: 3, count: 1 }]);
  assert.deepEqual(choices(lines, 3, 0), [{ san: 'Nc6', index: 1, count: 1 }]);
  assert.deepEqual(choices(lines, 3, 2), []);
  assert.deepEqual(choices(lines, 4, 0), []);
  assert.deepEqual(choices([], 0, 0), []);
});

test('only known course URLs round-trip through the PGN Source tag', () => {
  const book = study();
  const opening = book.openings[0], line = opening.lines[0];
  line.source = 'WhiteMood';
  validateRepertoire(book);
  const pgn = writePgn(opening, line);
  assert.ok(pgn.includes('[Source "https://chessmood.com/course/whitemood-openings"]'));
  assert.equal(readLine(pgn).source, line.source);
  assert.equal(readLine(pgn.replace('chessmood.com', 'example.org')).source, undefined);
  for (const source of ['constructor', 'https://example.org', ['WhiteMood'], null]) {
    line.source = source;
    assert.throws(() => validateRepertoire(book), /unknown course/);
  }
});

test('shared moves are allowed but identical paths in one opening and duplicate IDs are rejected', () => {
  const book = study();
  const first = book.openings[0];
  book.openings.push({ ...first, id: 'scotch-defense', side: 'black' });
  validateRepertoire(book);
  book.openings[1].id = first.id;
  assert.throws(() => validateRepertoire(book), /duplicate ID/);
  book.openings.pop();
  first.lines.push({ ...first.lines[0], name: 'Copy' });
  assert.throws(() => validateRepertoire(book), /repeats the moves of line 1/);
});

test('saving rejects malformed records, invalid note positions, oversized fields and unsupported properties', () => {
  for (const bad of [null, [], { ...study(), version: 2 }, { ...study(), other: true }, { version: 1, openings: [] }]) {
    assert.throws(() => validateRepertoire(bad));
  }
  for (const patch of [{ id: '../escape' }, { id: 'a--b' }, { side: 'b' }, { lines: [] }, { name: ' ' },
    { description: null }, { description: 'x'.repeat(2001) }, { url: 'https://example.org' }]) {
    const book = study();
    Object.assign(book.openings[0], patch);
    assert.throws(() => validateRepertoire(book));
  }
  for (const patch of [{ name: '' }, { moves: [] }, { moves: Array(201).fill('Nf3') }, { extra: true },
    { notes: [] }, { notes: { 4: 'past the end' } }, { notes: { '01': 'alias' } }, { notes: { 0: 3 } }]) {
    const book = study();
    Object.assign(book.openings[0].lines[0], patch);
    assert.throws(() => validateRepertoire(book));
  }
});

test('saving requires legal canonical SAN, including checkmate, without pass moves or annotations', () => {
  const book = study();
  const line = book.openings[0].lines[0];
  for (const bad of ['--', 'e4', null, { from: 'e7', to: 'e5' }, 'e5!', 'e5+', 'e7e5']) {
    line.moves = ['e4', bad];
    assert.throws(() => validateRepertoire(book), /line 1, move 1 \(Black\)/);
  }
  line.moves = ['f3', 'e5', 'g4', 'Qh4'];
  assert.throws(() => validateRepertoire(book), /Use Qh4#/);
  line.moves[3] = 'Qh4#';
  validateRepertoire(book);
});

test('paste accepts compact move numbers, a plain line, comments and a zero-spelled castle', () => {
  const expected = ['e4', 'e5', 'Nf3', 'Nc6'];
  assert.deepEqual(readLine('  e4   e5\nNf3 Nc6  '), { moves: expected, notes: {} });
  assert.deepEqual(readLine('1.e4 e5 2.Nf3!? Nc6 *').moves, expected);
  const line = readLine('[Event "An idea (1-0)"]\n\n{Before} 1.e4 {Idea (a)} 1... e5 2.Nf3 Nc6 ; Develop\n3.Bb5 a6 4.Ba4 Nf6 5.0-0 {Safe} *');
  assert.deepEqual(line.moves, [...expected, 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O']);
  assert.deepEqual(line.notes, { 0: 'Before', 1: 'Idea (a)', 4: 'Develop', 9: 'Safe' });
  const pgn = writePgn({ name: 'Open Game' }, { name: 'Castle', ...line });
  assert.match(pgn, /\[Opening "Open Game"\]/);
  assert.match(pgn, /\[Variation "Castle"\]/);
  assert.deepEqual(readLine(pgn), line);
});

test('PGN export keeps titles and notes from breaking out of their tags and comments', () => {
  const pgn = writePgn({ name: 'An "idea"\n[Event "two"]' }, {
    name: 'Test', moves: ['e4'], notes: { 1: 'A } e5 { trick. } c5 {' },
  });
  assert.deepEqual(readLine(pgn), { moves: ['e4'], notes: { 1: 'A ] e5 [ trick. ] c5 [' } });
});

test('paste reports illegal moves, empty input, variations, custom starts and multi-game PGNs', () => {
  assert.throws(() => readLine(' '), /Paste/);
  assert.throws(() => readLine('*'), /one move/);
  assert.throws(() => readLine('1.e4 e4'), /Invalid move/);
  assert.throws(() => readLine('1.e4 (1.d4 d5) e5'), /variation/);
  assert.throws(() => readLine('[SetUp "1"]\n[FEN "8/4k3/8/4P3/8/8/8/4K3 b - - 0 8"]\n\n8... Kd7'), /initial position/);
  assert.throws(() => readLine('1.e4 e5 *\n\n[Event "B"]\n\n1.d4 d5 *'), /one game/);
  assert.throws(() => readLine('1.e4 e5\n\n1.d4 d5'), /one game/);
});

test('mistake tags round-trip with PGNs and stay within the line', () => {
  const book = study();
  const o = book.openings[0], l = o.lines[0];
  l.mistakes = [1, 3];
  assert.deepEqual(readLine(writePgn(o, l)).mistakes, [1, 3]);
  for (const marks of [0, [0], [4], ['2'], [2, 2], [2, 1], [1.5]]) {
    l.mistakes = marks;
    assert.throws(() => validateRepertoire(book), /mistake positions/);
  }
});

test('PGN mistake glyphs merge with explicit marks without counting tags, notes or move numbers', () => {
  const line = readLine(`[Event "a3? $2"]
[MistakePlies "1 6"]

{1. d4??} 1.e4! {e5? $4} 1...e5$2 2.Nf3!? Nc6 $1 $6
3.Bb5?! a6?? $4 4.Ba4 $16 Nf6 $40 ; 5. O-O?! $6
5.0-0? Be7 $4 *`);
  assert.deepEqual(line.moves, ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7']);
  assert.deepEqual(line.mistakes, [1, 2, 4, 5, 6, 9, 10]);
  assert.equal(line.notes[1], 'e5? $4');
  assert.deepEqual(readLine('1.f3? e5! 2.g4?? Qh4#!! 0-1').mistakes, [1, 3]);
  assert.equal(readLine('1.e4!? $5 e5!! $20 2.Nf3 $60 Nc6 $24').mistakes, undefined);
  assert.throws(() => readLine('[MistakePlies "2 1"]\n\n1.e4? e5 *'), /mistake positions/);
});
