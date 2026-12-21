// Only the loopback launcher provides the file API. Authoring never writes
// to a public endpoint, and nothing is published by Save.
import { arrowKind, choices, readLine, validateRepertoire } from '../../../chess/page/lib/repertoire-model.js';
import { study, notation, downloadLine, lineOptions } from '../../../chess/page/lib/study.js';
import { moveLabel } from '../../../chess/page/lib/pgn.js';

const $ = selector => document.querySelector(selector);
const api = '/api/repertoire';
const message = text => {
  $('#error').textContent = text;
  $('#error').hidden = !text;
  if (text) $('#error').scrollIntoView({block:'nearest'});
};

async function boot() {
  if (location.hostname !== '127.0.0.1') throw new Error();
  const res = await fetch(api);
  if (!res.ok || !res.headers.has('ETag')) throw new Error();
  start(validateRepertoire(await res.json()), res.headers.get('ETag'));
}
boot().catch(() => message('Could not open the local book. Run node tools/site/repertoire.mjs --open in the site folder and check chess/page/repertoire.json.'));

function start(book, version) {
  let saved = JSON.stringify(book), saving = false, dirty = false;
  let oi = 0, li = 0, ply = 0, editingNote = false;
  const opening = () => book.openings[oi];
  const line = () => opening().lines[li];
  const history = [], future = [];
  const board = study($('.book-stage'), { onMove: play, onSeek: seek });
  const editor = $('#editor'), note = $('#note'), save = $('#save');
  editor.hidden = false;
  function state() {
    dirty = saved !== JSON.stringify(book);
    $('#state').textContent = saving ? 'Saving…' : dirty ? 'Unsaved changes' : 'Saved locally';
    $('#state').classList.toggle('dirty', dirty);
    save.disabled = saving || !dirty;
    $('#undo').disabled = !history.length;
    $('#redo').disabled = !future.length;
  }
  function seek(position, resetSide = false) {
    ply = position;
    editingNote = false;
    const current = line();
    const paths = choices(opening().lines, ply, li);
    board.show(current, ply, {side: resetSide ? opening().side : undefined, arrows: (fen, last) => {
      const ours = fen.split(' ')[1] === opening().side[0];
      const options = paths.map(({san, index}) =>
        ({san, kind: arrowKind(ours, opening().lines[index], ply)}));
      if (ours && last && current.mistakes?.includes(ply)) {
        options.unshift({san: last.san, kind: 'mistake', played: last});
      }
      return options;
    }});
    notation($('.book-moves'), current.moves, ply);
    $('#where').textContent = ply ? 'After ' + moveLabel(ply, current.moves[ply - 1]) : 'Starting position';
    $('.mistake').hidden = !ply;
    $('#mistake').checked = !!current.mistakes?.includes(ply);
    if (ply) $('.mistake span').textContent = 'Mark ' + moveLabel(ply, current.moves[ply - 1]) + ' as a mistake in this opening';
    note.value = current.notes?.[ply] || '';
    const next = $('#next');
    next.replaceChildren();
    if (!paths.length) return;
    const label = document.createElement('span');
    label.className = 'book-label';
    label.textContent = 'Next';
    next.append(label);
    for (const {san, index, count} of paths) {
      const b = document.createElement('button');
      b.textContent = moveLabel(ply + 1, san);
      b.title = count > 1 ? count + ' lines' : opening().lines[index].name;
      b.onclick = () => play(san);
      b.onpointerenter = () => board.point(san);
      b.onpointerleave = () => board.point();
      next.append(b);
    }
  }
  function render(msg = '', resetSide = false) {
    board.pause();
    $('#heading').textContent = opening().name;
    $('#opening').replaceChildren(...book.openings.map((o, i) => new Option(o.name + ' · ' + o.side, i)));
    $('#opening').selectedIndex = oi;
    $('#line').replaceChildren(lineOptions(opening().lines));
    $('#line').selectedIndex = li;
    $('#action').textContent = msg;
    $('#export').disabled = !line().moves.length;
    seek(ply, resetSide);
    state();
  }
  const snapshot = () => ({ data: JSON.stringify(book), oi, li, ply });
  function checkpoint() {
    history.push(snapshot());
    if (history.length > 70) history.shift();
    future.length = 0;
    message('');
  }
  function restore(source, dest) {
    if (!source.length) return;
    dest.push(snapshot());
    const entry = source.pop();
    const previous = opening();
    book = JSON.parse(entry.data);
    ({oi, li, ply} = entry);
    message('');
    render('', previous.id !== opening().id || previous.side !== opening().side);
  }
  $('#undo').onclick = () => restore(history, future);
  $('#redo').onclick = () => restore(future, history);
  $('#opening').onchange = e => { oi = e.target.selectedIndex; li = ply = 0; render('', true); };
  $('#line').onchange = e => { li = e.target.selectedIndex; ply = line().moves.length; render(); };
  $('.book-moves').onclick = e => {
    const b = e.target.closest('[data-ply]');
    if (b) { board.pause(); seek(+b.dataset.ply); }
  };
  note.oninput = () => {
    if (!editingNote) checkpoint();
    editingNote = true;
    line().notes ??= {};
    if (note.value.trim()) line().notes[ply] = note.value;
    else delete line().notes[ply];
    state();
  };
  note.onfocus = board.pause;
  note.onblur = () => { editingNote = false; };
  $('#mistake').onchange = () => {
    if (!ply) return;
    board.pause();
    checkpoint();
    const prefix = line().moves.slice(0, ply);
    for (const l of opening().lines) {
      if (!prefix.every((san, i) => l.moves[i] === san)) continue;
      const marks = new Set(l.mistakes);
      if ($('#mistake').checked) marks.add(ply);
      else marks.delete(ply);
      if (marks.size) l.mistakes = [...marks].sort((a, b) => a - b);
      else delete l.mistakes;
    }
    render();
  };

  const nameForNewLine = () => {
    const names = opening().lines.map(l => l.name);
    let n = names.length + 1;
    while (names.includes('Line ' + n)) n++;
    return 'Line ' + n;
  };
  const through = (l, end) => ({
    moves: l.moves.slice(0, end),
    notes: Object.fromEntries(Object.entries(l.notes ?? {}).filter(([p]) => +p <= end)),
    ...(l.mistakes && {mistakes: l.mistakes.filter(p => p <= end)}),
  });
  function play(san) {
    const path = choices(opening().lines, ply, li).find(o => o.san === san);
    if (path) {
      li = path.index;
      ply++;
      render();
      return;
    }
    if (ply >= 200) return message('A line can contain at most 200 half-moves.');
    const fork = ply < line().moves.length;
    if (fork && opening().lines.length >= 100) return message('This opening already has 100 lines.');
    checkpoint();
    if (fork) {
      const variation = {name: nameForNewLine(), ...through(line(), ply)};
      li = opening().lines.push(variation) - 1;
    }
    delete line().source;
    delete line().recommended;
    line().moves.push(san);
    ply++;
    render(fork ? 'Branched into ' + line().name + '. Use Edit line to name it.' : '');
  }
  // A form is applied as one undoable change.
  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.querySelector('[data-cancel]').onclick = () => dialog.close();
    const title = dialog.querySelector('input[name=title]');
    title.oninput = () => title.setCustomValidity(title.value.trim() ? '' : 'Enter a name.');
  }
  function formFor(id, title) {
    board.pause();
    const dialog = $(id);
    const form = dialog.querySelector('form');
    form.reset();
    form.elements.title.setCustomValidity('');
    dialog.querySelector('h2').textContent = title;
    return {dialog, form, fields: form.elements};
  }
  function openingForm(add) {
    if (add && book.openings.length >= 100) return message('The repertoire already has 100 openings.');
    const {dialog, form, fields} = formFor('#opening-dialog', add ? 'New opening' : 'Edit opening');
    const original = opening();
    if (!add) {
      fields.title.value = original.name;
      fields.side.value = original.side;
      fields.description.value = original.description;
    }
    $('#delete-opening').hidden = add || book.openings.length === 1;
    fields.first.parentElement.hidden = !add && !oi;
    form.onsubmit = event => {
      event.preventDefault();
      const name = fields.title.value.trim();
      const info = {name, side: fields.side.value, description: fields.description.value.trim()};
      checkpoint();
      if (add) {
        const slug = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().slice(0, 65).replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'') || 'opening';
        let id = slug, n = 2;
        while (book.openings.some(o => o.id === id)) id = slug + '-' + n++;
        oi = book.openings.push({ id, ...info, lines: [{ name: 'Main line', moves: [], notes: {} }] }) - 1;
        li = ply = 0;
      } else Object.assign(original, info);
      if (fields.first.checked) {
        book.openings.unshift(...book.openings.splice(oi, 1));
        oi = 0;
      }
      dialog.close();
      render('', true);
    };
    dialog.showModal();
  }
  $('#new-opening').onclick = () => openingForm(true);
  $('#edit-opening').onclick = () => openingForm(false);
  $('#delete-opening').onclick = () => {
    if (book.openings.length <= 1 || !confirm('Remove “' + opening().name + '” and all its lines?')) return;
    checkpoint();
    book.openings.splice(oi, 1);
    oi = Math.max(0, oi-1);
    li = ply = 0;
    $('#opening-dialog').close();
    render('Opening removed. Undo will restore it.', true);
  };
  $('#edit-line').onclick = () => {
    const {dialog, form, fields} = formFor('#line-dialog', 'Edit line');
    fields.title.value = line().name;
    fields.first.parentElement.hidden = !li;
    fields.trim.parentElement.hidden = !ply || ply === line().moves.length;
    if (ply) $('#trim-label').textContent = 'Remove all moves after ' + moveLabel(ply, line().moves[ply-1]);
    $('#delete-line').textContent = opening().lines.length === 1 ? 'Clear moves' : 'Delete line';
    $('#delete-line').hidden = !line().moves.length && opening().lines.length === 1;
    form.onsubmit = event => {
      event.preventDefault();
      checkpoint();
      line().name = fields.title.value.trim();
      if (fields.trim.checked) {
        delete line().source;
        delete line().recommended;
        Object.assign(line(), through(line(), ply));
      }
      if (fields.first.checked) {
        opening().lines.unshift(...opening().lines.splice(li, 1));
        li = 0;
      }
      dialog.close();
      render();
    };
    dialog.showModal();
  };
  $('#delete-line').onclick = () => {
    const clear = opening().lines.length === 1;
    if (!confirm(clear ? 'Clear all moves and notes in this line?' : 'Remove “' + line().name + '” from this opening?')) return;
    checkpoint();
    if (clear) opening().lines[li] = {name: line().name, moves: [], notes: {}};
    else opening().lines.splice(li, 1);
    li = Math.max(0, li-1);
    ply = Math.min(ply, line().moves.length);
    $('#line-dialog').close();
    render(clear ? 'Play or import new moves, or undo to restore the line.' : 'Line removed. Undo will restore it.');
  };
  $('#import').onclick = () => {
    if (line().moves.length && opening().lines.length >= 100) return message('This opening already has 100 lines.');
    const {dialog, form, fields} = formFor('#import-dialog', 'Import a line');
    const error = form.querySelector('[role=alert]');
    error.textContent = '';
    fields.title.value = line().moves.length ? nameForNewLine() : line().name;
    form.onsubmit = event => {
      event.preventDefault();
      try {
        const imported = { name: fields.title.value.trim(), ...readLine(fields.moves.value) };
        const found = opening().lines.find(l => l.moves.join(' ') === imported.moves.join(' '));
        if (found) throw new Error('This line already exists as “' + found.name + '”.');
        checkpoint();
        if (line().moves.length) li = opening().lines.push(imported) - 1;
        else opening().lines[li] = imported;
        ply = line().moves.length;
        dialog.close();
        render('Line imported.');
      } catch (e) { error.textContent = e.message; }
    };
    dialog.showModal();
  };
  $('#export').onclick = () => downloadLine(opening(), line());
  $('#backup').onclick = () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(book, null, 2)], {type:'application/json'}));
    link.download = 'repertoire.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  save.onclick = async () => {
    if (saving || !dirty) return;
    message('');
    saving = true;
    state();
    board.pause();
    editingNote = false;
    try {
      const empty = book.openings.find(o => o.lines.some(l => !l.moves.length));
      if (empty) throw new Error('Play or import a move in “' + empty.name + '” before saving.');
      const body = JSON.stringify(validateRepertoire(book));
      const result = await fetch(api, { method: 'PUT', headers: {'Content-Type':'application/json','If-Match':version}, body });
      const reply = await result.json();
      if (!result.ok) throw new Error(reply.error);
      version = result.headers.get('ETag');
      saved = body;
      $('#action').textContent = 'Saved to chess/page/repertoire.json.';
    } catch (e) { message(e.message + ' Your edits are still in this tab.'); }
    finally { saving = false; state(); }
  };
  document.addEventListener('keydown', e => {
    board.keyboard(e, editor);
    if (document.querySelector('dialog[open]') || !(e.ctrlKey || e.metaKey)) return;
    if (e.key.toLowerCase() === 's') { e.preventDefault(); save.click(); }
    if (e.key.toLowerCase() === 'z' && e.target !== note) {
      e.preventDefault();
      $(e.shiftKey ? '#redo' : '#undo').click();
    }
  });
  window.addEventListener('beforeunload', e => {
    if (dirty || saving) { e.preventDefault(); e.returnValue = true; }
  });
  render('', true);
}
