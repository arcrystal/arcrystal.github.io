#!/usr/bin/env node
// Run locally with node tools/site/repertoire.mjs --open. The static site has no write API.
import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { validateRepertoire } from '../../chess/page/lib/repertoire-model.js';
import { REPO_ROOT, mimeOf } from './serve.mjs';

const EDITOR = '/tools/site/repertoire/';
const BOOK = '/chess/page/repertoire.json';
const MAX_BYTES = 2 * 1024 * 1024;
const etag = data => '"' + createHash('sha256').update(data).digest('hex') + '"';

function error(res, code, message) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ error: message }));
}

function sendBook(res, data) {
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', ETag: etag(data) });
  res.end(data);
}

async function save(req, res, file) {
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return error(res, 415, 'Send the repertoire as JSON.');
  }
  const expected = req.headers['if-match'];
  if (!expected) return error(res, 428, 'Load the repertoire before saving it.');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BYTES) return error(res, 413, 'This repertoire exceeds 2 MB.');
    chunks.push(chunk);
  }

  let data;
  try {
    const book = validateRepertoire(JSON.parse(Buffer.concat(chunks).toString('utf8')));
    // Keep one move list per line. Only trim indentation inside a validated
    // SAN array. Newlines inside notes are already escaped by JSON.stringify.
    data = JSON.stringify(book, null, 2).replace(/^ +"moves": \[[^\]]+\]/gm,
      field => field.replace(/,\n +/g, ', ').replace(/\n +/g, '')) + '\n';
  } catch (e) {
    return error(res, 400, e.message);
  }

  // A temporary sibling keeps the replacement atomic. Compare immediately before
  // the rename, with no await between them, so two tabs cannot overwrite each other.
  const tmp = path.join(path.dirname(file), '.repertoire-' + randomUUID() + '.tmp');
  try {
    fs.writeFileSync(tmp, data, { flag: 'wx', flush: true });
    if (etag(fs.readFileSync(file)) !== expected) {
      return error(res, 412, 'The repertoire changed on disk. Reload the latest version before saving.');
    }
    fs.renameSync(tmp, file);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
  sendBook(res, data);
}

export async function createEditorServer({ port = 0, file = path.join(REPO_ROOT, BOOK) } = {}) {
  const host = '127.0.0.1';
  async function handle(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    const authority = host + ':' + req.socket.localPort;
    const origin = req.headers.origin;
    if (req.headers.host !== authority || ((origin !== undefined || req.method === 'PUT') && origin !== 'http://' + authority)) {
      return error(res, 403, 'Use the local editor URL.');
    }
    let route;
    try { route = decodeURIComponent(req.url.split('?')[0]); }
    catch { return error(res, 400, 'Invalid path.'); }
    if (req.method === 'PUT' && route === '/api/repertoire') return save(req, res, file);
    if (req.method !== 'GET' && req.method !== 'HEAD') return error(res, 405, 'Method not allowed.');
    if (route === '/api/repertoire' || route === BOOK) return sendBook(res, fs.readFileSync(file));
    if (route === '/' || route === EDITOR.slice(0, -1)) {
      res.writeHead(302, { Location: EDITOR });
      return res.end();
    }

    // Only serve assets used by the editor and the Chess page preview.
    if (route === EDITOR) route += 'index.html';
    const allowed = route.startsWith(EDITOR) || route.startsWith('/static/') ||
      route.startsWith('/chess/page/') || route === '/chess/chess.html' ||
      /^\/image portfolio\/page\/lightbox(?:-core\.js|\.js|\.css)$/.test(route);
    if (!allowed || route.includes('/.') || /[\\\0]/.test(route)) return error(res, 404, 'Not found.');
    const asset = path.join(REPO_ROOT, route);
    if (await fs.promises.realpath(asset) !== asset) return error(res, 404, 'Not found.');
    const body = await fs.promises.readFile(asset);
    res.writeHead(200, { 'Content-Type': mimeOf(asset) });
    res.end(body);
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch(e => {
      if (res.destroyed || res.writableEnded) return;
      if (e.code === 'ENOENT' || e.code === 'EISDIR') return error(res, 404, 'File not found.');
      console.error(e);
      error(res, 500, 'Could not access the repertoire file. Check the terminal for details.');
    });
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, resolve);
  });
  return {
    url: 'http://' + host + ':' + server.address().port + '/',
    close: () => new Promise(resolve => server.close(resolve)),
  };
}

async function main() {
  const { values } = parseArgs({ options: {
    port: { type: 'string', short: 'p', default: '0' },
    open: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
  } });
  if (values.help) return console.log('Usage: node tools/site/repertoire.mjs [--open] [--port N]');
  const editor = await createEditorServer({ port: Number(values.port) });
  const address = new URL(EDITOR, editor.url).href;
  console.log(address);
  if (values.open) {
    const command = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'rundll32.exe' : 'xdg-open';
    execFile(command, process.platform === 'win32' ? ['url.dll,FileProtocolHandler', address] : [address], e => {
      if (e) console.error('Open the URL above in your browser.');
    });
  }
  process.once('SIGINT', editor.close);
  process.once('SIGTERM', editor.close);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(e => { console.error(e.message); process.exitCode = 1; });
}
