import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createEditorServer } from '../repertoire.mjs';

function book(name = 'Scotch Game', last = 'd4') {
  return { version: 1, openings: [{
    id: 'scotch', name, side: 'white', description: 'Open the center.',
    lines: [{ name: 'Main line', moves: ['e4', 'e5', 'Nf3', 'Nc6', last], notes: { 5: 'Challenge e5.' } }],
  }] };
}

async function setup(t) {
  const dir = await mkdtemp(join(tmpdir(), 'repertoire-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'test.json');
  await writeFile(file, JSON.stringify(book()));
  const { url, close } = await createEditorServer({ file });
  t.after(close);
  const api = url + 'api/repertoire';
  const initial = await fetch(api);
  assert.deepEqual(await initial.json(), book());
  const tag = initial.headers.get('etag');
  assert.ok(tag);
  function put(value, headers = {}, endpoint = api) {
    return fetch(endpoint, {
      method: 'PUT', body: typeof value === 'string' ? value : JSON.stringify(value),
      headers: { Origin: new URL(url).origin, 'Content-Type': 'application/json', 'If-Match': tag, ...headers },
    });
  }
  return { url, api, tag, put, dir, file };
}

test('the editor and preview read the same file and version after a save', async t => {
  const { url, tag, put, dir, file } = await setup(t);
  const edited = book('Scotch variations');
  edited.openings[0].lines[0].source = 'WhiteMood';
  edited.openings[0].lines[0].notes[5] = 'A sample\n  "moves": ["e4", "c5"]\n    Diagonals ↗';
  const saved = await put(edited);
  assert.equal(saved.status, 200);
  assert.deepEqual(await saved.json(), edited);
  assert.notEqual(saved.headers.get('etag'), tag);
  const preview = await fetch(url + 'chess/page/repertoire.json?preview=1');
  assert.equal(preview.headers.get('etag'), saved.headers.get('etag'));
  assert.deepEqual(await preview.json(), edited);
  const contents = await readFile(file, 'utf8');
  assert.ok(contents.includes('"moves": ["e4", "e5", "Nf3", "Nc6", "d4"]'));
  assert.deepEqual(JSON.parse(contents), edited);
  assert.deepEqual(await readdir(dir), ['test.json']);
});

test('the first of two simultaneous saves wins and stale editors cannot clobber external edits', async t => {
  const { put, dir, file } = await setup(t);
  const attempts = await Promise.all([put(book('One')), put(book('Two'))]);
  assert.deepEqual(attempts.map(r => r.status).sort(), [200, 412]);
  const saved = attempts.find(r => r.ok);
  assert.deepEqual(JSON.parse(await readFile(file, 'utf8')), await saved.json());
  await writeFile(file, JSON.stringify(book('External')));
  assert.equal((await put(book(), { 'If-Match': saved.headers.get('etag') })).status, 412);
  assert.deepEqual(JSON.parse(await readFile(file, 'utf8')), book('External'));
  assert.deepEqual(await readdir(dir), ['test.json']);
});

test('a malformed book or an illegal move cannot replace the file', async t => {
  const { put, file } = await setup(t);
  for (const value of ['{', { version: 2, openings: [] }, book('Scotch Game', 'e5')]) {
    const response = await put(value);
    assert.equal(response.status, 400);
    assert.ok((await response.json()).error);
  }
  assert.equal(await readFile(file, 'utf8'), JSON.stringify(book()));
});

test('saves require the editor origin, a JSON body and a current version on the single write endpoint', async t => {
  const { url, api, put, file } = await setup(t);
  const draft = book('Draft');
  assert.equal((await put(draft, { Origin: 'https://example.com' })).status, 403);
  assert.equal((await fetch(api, { method: 'PUT' })).status, 403);
  assert.equal((await put(draft, { 'Content-Type': 'text/plain' })).status, 415);
  assert.equal((await put(draft, { 'If-Match': '' })).status, 428);
  assert.equal((await put(draft, {}, url + 'chess/page/repertoire.json')).status, 405);
  assert.equal((await fetch(url + 'chess/history/games0001.pgn')).status, 404);
  assert.equal((await fetch(url + 'static/%2E%2E%2F.gitignore')).status, 404);
  const hostStatus = await new Promise((resolve, reject) => {
    http.get(api, { headers: { host: 'example.com' } }, res => {
      res.resume();
      resolve(res.statusCode);
    }).on('error', reject);
  });
  assert.equal(hostStatus, 403);
  assert.equal(await readFile(file, 'utf8'), JSON.stringify(book()));
});
