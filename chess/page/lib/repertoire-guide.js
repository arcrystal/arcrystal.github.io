import { arrowKind, validateRepertoire } from './repertoire-model.js';

// The same position can arise in different openings. Include castling and
// en passant rights in the key, but ignore the two move counters.
const key = fen => fen.split(' ', 4).join(' ');

export function guide(data) {
  const positions = new Map();
  const { openings } = validateRepertoire(data, (opening, line, ply, fen) => {
    const id = key(fen);
    if (!positions.has(id)) positions.set(id, []);
    positions.get(id).push({opening, line, ply});
  });

  function replies(fen, side, courseOnly, selected) {
    const ours = fen.split(' ')[1] === side[0];
    const moves = new Map();
    for (const item of positions.get(key(fen)) ?? []) {
      const {opening, line, ply} = item;
      if (opening.side !== side || (courseOnly && !line.source)) continue;
      const san = line.moves[ply];
      if (!moves.has(san)) moves.set(san, {san, count: 0, openings: new Set()});
      const option = moves.get(san);
      option.count++;
      option.openings.add(opening.name);
      // Keep the selected variation, then favor course continuations. When
      // an exercise and its solution share a move, preview the solution.
      const priority = (line === selected ? 4 : 0) + (line.source ? 2 : 0) + (line.moves[ply + 1] ? 1 : 0);
      if (!option.entry || priority > option.priority) {
        option.entry = item;
        option.priority = priority;
      }
      option.kind = arrowKind(ours, line, ply, option.kind);
    }
    const rank = {course: 0, recommended: 0, reply: 1, personal: 2, mistake: 3, warning: 4};
    return [...moves.values()].sort((a, b) => rank[a.kind] - rank[b.kind] ||
      Number(b.entry.line === selected) - Number(a.entry.line === selected) || b.count - a.count);
  }
  return { openings, replies };
}

// Enter a lesson on a decision for the repertoire player. The opening moves
// before that decision are still playable from the first-position control.
export function lessonStart(lines, side) {
  let shared = lines[0].moves.length;
  for (const {moves} of lines.slice(1)) {
    let i = 0;
    while (i < shared && moves[i] === lines[0].moves[i]) i++;
    shared = i;
  }
  const first = side === 'white' ? 0 : 1;
  if (lines.length === 1) return Math.min(first, shared);
  for (let ply = shared; ply >= 0; ply--) {
    if (ply % 2 === first && ply < lines[0].moves.length) return ply;
  }
  return 0;
}

export function truncate(path, ply) {
  const notes = Object.fromEntries(Object.entries(path.notes ?? {}).filter(([n]) => +n <= ply));
  const mistakes = path.mistakes?.filter(n => n <= ply);
  return { moves: path.moves.slice(0, ply), notes, ...(mistakes?.length && { mistakes }) };
}

// Splice a transposed line onto the moves actually played. Keep the user's
// history for stepping back, and keep annotations attached to their positions.
export function follow(path, ply, entry) {
  const {line, ply: start} = entry;
  if (start === ply && line.moves.slice(0, start).every((san, i) => path.moves[i] === san)) return line;
  const result = truncate(path, ply);
  result.name = line.name + ' (transposition)';
  result.moves.push(...line.moves.slice(start));
  for (const [n, text] of Object.entries(line.notes ?? {})) {
    // At the join the previous move may have been different. Keep its
    // explanation and source, just as we keep its mistake mark.
    if (+n > start) result.notes[ply + Number(n) - start] = text;
  }
  for (const n of line.mistakes ?? []) if (n > start) (result.mistakes ??= []).push(ply + n - start);
  return result;
}
