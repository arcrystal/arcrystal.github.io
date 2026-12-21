// Shared by the Chess page, the local editor and its save endpoint. A line
// starts on the initial board. Note 0 belongs there, note 1 after White's
// first move, and so on. A line's name and notes stay with that move order.
import { Chess, DEFAULT_POSITION } from '../../../static/vendor/chess/chess.js';

const MAX_PLIES = 200;
const MAX_TOTAL = 12000;
export const COURSES = Object.freeze({
  WhiteMood: 'https://chessmood.com/course/whitemood-openings',
  BlackMood: 'https://chessmood.com/course/blackmood-openings',
});

function record(value, label, keys) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${label} must be an object.`);
  if (keys) for (const key of Object.keys(value)) {
    if (!keys.includes(key)) throw new Error(`${label} has an unknown field “${key}”.`);
  }
}

function text(value, label, limit, required = true) {
  if (typeof value !== 'string' || (required && !value.trim())) throw new Error(`${label} is required.`);
  if (value.length > limit) throw new Error(`${label} must be at most ${limit} characters.`);
}

function list(value, label, limit = 100) {
  if (!Array.isArray(value) || !value.length || value.length > limit) {
    throw new Error(`${label} must contain 1–${limit} entries.`);
  }
}

function checkNotes(notes, length, label) {
  if (notes === undefined) return;
  record(notes, `${label} notes`);
  for (const [key, note] of Object.entries(notes)) {
    if (!/^(0|[1-9]\d*)$/.test(key) || Number(key) > length) {
      throw new Error(`${label} has a note outside the line. Use positions 0–${length}.`);
    }
    text(note, `${label} note at position ${key}`, 2000, false);
  }
}

// chess.js accepts annotations even in strict mode, as well as the special
// analysis move "--". Save only canonical SAN for real moves so matching two
// paths never depends on punctuation or alternate spellings.
function play(chess, san, index, label) {
  let actual;
  if (typeof san === 'string' && san !== '--' && san.length <= 10) {
    try { actual = chess.move(san, { strict: true }).san; } catch { /* report the exact ply below */ }
  }
  if (!actual || actual !== san) {
    const number = Math.floor(index / 2) + 1;
    const hint = actual ? `Use ${actual}.` : 'Choose a legal move.';
    throw new Error(`${label}, move ${number} (${index % 2 ? 'Black' : 'White'}) is invalid. ${hint}`);
  }
}

function checkMistakes(mistakes, length, label) {
  if (mistakes === undefined) return;
  if (!Array.isArray(mistakes) || mistakes.length > length ||
      mistakes.some((p, i) => !Number.isInteger(p) || p < 1 || p > length || (i && p <= mistakes[i - 1]))) {
    throw new Error(`${label} must list mistake positions in ascending order, from 1 to ${length}.`);
  }
}

// Let the reader index positions during the existing legality check. The
// local editor and save endpoint only need validation.
export function validateRepertoire(data, visit) {
  record(data, 'Repertoire', ['version', 'openings']);
  if (data.version !== 1) throw new Error('Expected repertoire version 1.');
  list(data.openings, 'Openings');
  const ids = new Set();
  let total = 0;
  for (const [i, opening] of data.openings.entries()) {
    const label = `Opening ${i + 1}`;
    record(opening, label, ['id', 'name', 'side', 'description', 'lines']);
    text(opening.id, `${label} ID`, 80);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(opening.id)) throw new Error(`${label} ID must use lowercase letters, digits and single hyphens.`);
    if (ids.has(opening.id)) throw new Error(`${label} has a duplicate ID “${opening.id}”.`);
    ids.add(opening.id);
    text(opening.name, `${label} name`, 120);
    text(opening.description, `${label} description`, 2000, false);
    if (!['white', 'black'].includes(opening.side)) throw new Error(`${label} side must be white or black.`);
    list(opening.lines, `${opening.name} lines`);
    const paths = new Map();
    for (const [j, line] of opening.lines.entries()) {
      const where = `${opening.name}, line ${j + 1}`;
      record(line, where, ['name', 'moves', 'notes', 'source', 'mistakes', 'recommended']);
      if (line.source !== undefined && (typeof line.source !== 'string' || !Object.hasOwn(COURSES, line.source))) {
        throw new Error(`${where} has an unknown course.`);
      }
      if (line.recommended !== undefined && (line.recommended !== true || line.source)) {
        throw new Error(`${where} can only mark a personal line as recommended.`);
      }
      text(line.name, `${where} name`, 120);
      list(line.moves, `${where} moves`, MAX_PLIES);
      total += line.moves.length;
      if (total > MAX_TOTAL) throw new Error(`The repertoire can have up to ${MAX_TOTAL} half-moves.`);
      checkNotes(line.notes, line.moves.length, where);
      checkMistakes(line.mistakes, line.moves.length, where);
      const chess = new Chess();
      for (const [index, san] of line.moves.entries()) {
        visit?.(opening, line, index, chess.fen());
        play(chess, san, index, where);
      }
      const path = line.moves.join(' ');
      if (paths.has(path)) throw new Error(`${where} repeats the moves of line ${paths.get(path)}.`);
      paths.set(path, j + 1);
    }
  }
  return data;
}

// A mark in any matching variation wins over an unmarked duplicate.
export function arrowKind(ours, line, ply, previous) {
  if (line.mistakes?.includes(ply + 1)) return ours ? 'warning' : 'mistake';
  if (previous === 'mistake' || previous === 'warning') return previous;
  if (!ours) return 'reply';
  if (line.source || previous === 'course') return 'course';
  return line.recommended ? 'recommended' : previous ?? 'personal';
}

// Report each distinct continuation once. Staying on the selected line keeps
// its notes, even if an earlier line in the book contains the same moves.
export function choices(lines, ply, lineIndex) {
  const current = lines[lineIndex]?.moves;
  if (!current || !Number.isInteger(ply) || ply < 0 || ply > current.length) return [];
  const prefix = current.slice(0, ply);
  const seen = new Map();
  if (current[ply]) seen.set(current[ply], { san: current[ply], index: lineIndex, count: 0 });
  lines.forEach(({ moves }, index) => {
    const san = moves[ply];
    if (!san || !prefix.every((move, i) => moves[i] === move)) return;
    if (!seen.has(san)) seen.set(san, { san, index, count: 0 });
    seen.get(san).count++;
  });
  return [...seen.values()];
}

// chess.js validates the moves but drops their annotation glyphs from history.
// Scan the validated, comment-free line, counting SAN tokens (including 0-0)
// independently of move numbers. Keep !? distinct from ?!, and $2 from $20.
function importedMistakes(body, header, length) {
  const explicit = header ? header.trim().split(/\s+/).map(Number) : [];
  checkMistakes(explicit, length, 'Imported line');
  const marks = new Set(explicit);
  let ply = 0;
  for (const [token] of body.matchAll(/0-0(?:-0)?|[a-z][a-z1-8=-]+|[!?]+|\$\d+/gi)) {
    if (/^[a-z0]/i.test(token)) ply++;
    else if (token.startsWith('?') || /^\$0*[246]$/.test(token)) marks.add(ply);
  }
  return [...marks].sort((a, b) => a - b);
}

export function readLine(text) {
  if (typeof text !== 'string' || !text.trim()) throw new Error('Paste a PGN or a list of moves.');
  if (text.length > 256000) throw new Error('Paste one shorter opening line at a time.');
  const pgn = text.trim();
  // chess.js silently keeps only the main variation and ignores move numbers.
  // Ignore quoted tags and comments before looking for branches and restarts.
  const body = pgn.replace(/\[\w+\s+"(?:[^"\\]|\\.)*"\s*\]|\{[^}]*\}|;[^\r\n]*/g, ' ').trim();
  if (/[()]/.test(body)) throw new Error('Import one variation at a time. Remove the moves in parentheses.');
  const afterResult = /(?:\*|1-0|0-1|1\/2-1\/2)\s*\S/.test(body);
  const restart = /\s1\.(?!\s*\.\.)/.test(body);
  if (afterResult || restart) throw new Error('Import one game at a time.');
  const chess = new Chess();
  try {
    chess.loadPgn(pgn);
  } catch (error) {
    const at = error.location?.start;
    if (at) throw new Error(`Check the notation at line ${at.line}, column ${at.column}.`);
    throw error;
  }
  const history = chess.history({ verbose: true });
  if (!history.length) throw new Error('Enter at least one move.');
  if (history.length > MAX_PLIES) throw new Error(`A line can have up to ${MAX_PLIES} half-moves.`);
  if (chess.getHeaders().SetUp === '1' || history[0].before !== DEFAULT_POSITION) {
    throw new Error('Start the line from the standard initial position.');
  }
  const comments = new Map(chess.getComments().map(({ fen, comment }) => [fen, comment.trim()]));
  const notes = {};
  [DEFAULT_POSITION, ...history.map(move => move.after)].forEach((fen, ply) => {
    if (comments.get(fen)) notes[ply] = comments.get(fen);
  });
  checkNotes(notes, history.length, 'Imported line');
  const line = { moves: history.map(move => move.san), notes };
  const source = Object.keys(COURSES).find(key => COURSES[key] === chess.getHeaders().Source);
  if (source) line.source = source;
  else if (chess.getHeaders().RepertoireRecommendation === '1') line.recommended = true;
  const marks = importedMistakes(body, chess.getHeaders().MistakePlies, history.length);
  if (marks.length) line.mistakes = marks;
  return line;
}

export function writePgn(opening, line) {
  const chess = new Chess();
  const title = name => name.replace(/[\r\n\\]/g, ' ').replace(/"/g, '’');
  chess.setHeader('Event', 'Opening repertoire');
  chess.setHeader('Opening', title(opening.name));
  chess.setHeader('Variation', title(line.name));
  if (line.source) chess.setHeader('Source', COURSES[line.source]);
  if (line.recommended) chess.setHeader('RepertoireRecommendation', '1');
  if (line.mistakes?.length) chess.setHeader('MistakePlies', line.mistakes.join(' '));
  for (let i = 0; i <= line.moves.length; i++) {
    if (i) play(chess, line.moves[i - 1], i - 1, line.name);
    // A closing brace would otherwise turn the rest of the note into moves.
    const note = line.notes?.[i];
    if (note) chess.setComment(note.replaceAll('{', '[').replaceAll('}', ']').replace(/[\r\n]+/g, ' '));
  }
  return chess.pgn() + '\n';
}
