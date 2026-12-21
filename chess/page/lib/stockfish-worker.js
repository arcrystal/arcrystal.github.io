// The WASM loader rejects a promise on download/compile failure. Worker.onerror
// on the page cannot see those rejections. Let the reader offer a retry now.
self.addEventListener('unhandledrejection', event => {
  event.preventDefault();
  self.postMessage('stockfish-error');
});
importScripts('../../../static/vendor/stockfish/stockfish-19-lite-single.js');
