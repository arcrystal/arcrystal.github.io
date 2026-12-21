// The lightweight reader never preloads the engine. Its only connection to
// Stockfish is an opt-in UCI conversation with the single-threaded worker.
import { Chess } from '../../../static/vendor/chess/chess.js';

const DEPTH = 30;

// A UCI score belongs to the player to move. Keep the display in White's
// perspective, independent of both the turn and the orientation of the board.
export function readAnalysis(fen, message) {
  const depth = /^info depth (\d+)\b/.exec(message);
  const score = /\bscore (cp|mate) (-?\d+)\b/.exec(message);
  const pv = /\bpv (.+)$/.exec(message);
  if (!depth || !score || !pv || /\b(?:lowerbound|upperbound)\b/.test(message)) return null;
  const game = new Chess(fen);
  const value = Number(score[2]) * (game.turn() === 'w' ? 1 : -1);
  const sign = value < 0 ? '−' : value > 0 ? '+' : '';
  const evaluation = sign + (score[1] === 'mate' ? 'M' + Math.abs(value) : (Math.abs(value) / 100).toFixed(2));
  const moves = [];
  for (const uci of pv[1].split(' ').slice(0, 6)) {
    const number = game.moveNumber();
    const prefix = game.turn() === 'w' ? number + '.' : moves.length === 0 ? number + '…' : '';
    try {
      const move = game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      moves.push(prefix + move.san);
    } catch { break; }
  }
  return moves.length ? { depth: Number(depth[1]), evaluation, line: moves.join(' ') } : null;
}

export function analysis(root) {
  root.classList.add('book-engine');
  root.innerHTML = `
    <div class="engine-head">
      <button type="button" class="engine-toggle">Load Stockfish</button>
      <a class="engine-source" href="/static/vendor/stockfish/README.txt" target="_blank" rel="noopener"
        title="Stockfish source and license" hidden>Stockfish 19 Lite ↗</a>
      <span class="engine-status" role="status"></span>
    </div>
    <div class="engine-output" hidden>
      <strong title="Score in pawns from White’s perspective. M indicates forced mate."></strong>
      <span></span>
    </div>`;
  const toggle = root.querySelector('button');
  const source = root.querySelector('a');
  const status = root.querySelector('.engine-status');
  const output = root.querySelector('.engine-output');
  const score = output.querySelector('strong'), line = output.querySelector('span');
  let worker, timeout, fen, phase;

  function close(error = false) {
    clearTimeout(timeout);
    worker?.terminate();
    worker = null;
    phase = 'off';
    source.hidden = output.hidden = true;
    root.classList.remove('engine-on');
    toggle.textContent = 'Load Stockfish';
    status.textContent = error ? 'Couldn’t load. Try again.' : '1 thread · Depth ' + DEPTH;
  }

  function search() {
    if (!worker || phase === 'loading') return;
    output.hidden = true;
    // UCI has no request IDs. The old search must send its final bestmove
    // before we can attribute any new evaluations to the latest FEN.
    if (phase === 'thinking') {
      phase = 'stopping';
      worker.postMessage('stop');
    }
    if (document.hidden || !fen || phase === 'stopping') {
      status.textContent = document.hidden ? 'Paused' : 'Waiting…';
      return;
    }
    const game = new Chess(fen);
    if (game.isGameOver()) {
      phase = 'done';
      status.textContent = game.isCheckmate() ? 'Checkmate' : game.isStalemate() ? 'Stalemate' : 'Draw';
      return;
    }
    phase = 'thinking';
    status.textContent = 'Analyzing…';
    worker.postMessage('position fen ' + fen);
    worker.postMessage('go depth ' + DEPTH);
  }

  function onMessage({ data }) {
    if (data === 'uciok') {
      worker.postMessage('setoption name Threads value 1');
      worker.postMessage('isready');
    } else if (data === 'readyok') {
      clearTimeout(timeout);
      phase = 'idle';
      toggle.textContent = 'Unload';
      search();
    } else if (data.startsWith('bestmove ')) {
      if (phase === 'stopping') {
        phase = 'idle';
        search();
      } else {
        phase = 'done';
        if (output.hidden) status.textContent = 'No evaluation';
      }
    } else if (phase === 'thinking' && data.startsWith('info depth ')) {
      const result = readAnalysis(fen, data);
      if (!result) return;
      status.textContent = 'Depth ' + result.depth + ' / ' + DEPTH;
      score.textContent = 'White ' + result.evaluation;
      line.textContent = result.line;
      output.hidden = false;
    }
  }

  function load() {
    if (worker) return close();
    try {
      // Stockfish.js reads its WASM path from the worker URL's fragment.
      const url = new URL('./stockfish-worker.js', import.meta.url);
      url.hash = encodeURIComponent(new URL('../../../static/vendor/stockfish/stockfish-19-lite-single.wasm', import.meta.url).href);
      const active = new Worker(url);
      worker = active;
      phase = 'loading';
      root.classList.add('engine-on');
      toggle.textContent = 'Cancel';
      source.hidden = false;
      status.textContent = 'Loading…';
      const fail = () => { if (worker === active) close(true); };
      timeout = setTimeout(fail, 30000);
      worker.onerror = worker.onmessageerror = fail;
      worker.onmessage = event => {
        if (worker !== active) return;
        if (event.data === 'stockfish-error') fail();
        else onMessage(event);
      };
      worker.postMessage('uci');
    } catch { close(true); }
  }

  function visibility() {
    if (phase !== 'done') search();
  }
  close();
  toggle.onclick = load;
  document.addEventListener('visibilitychange', visibility);
  return {
    position(next) {
      if (next === fen) return;
      fen = next;
      search();
    },
    destroy() {
      document.removeEventListener('visibilitychange', visibility);
      close();
      toggle.onclick = null;
      root.replaceChildren();
    },
  };
}
