import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { isNewer, update } from '../server/update.js';

const folders = [];
after(() => folders.forEach((folder) => rmSync(folder, { recursive: true, force: true })));

function install(version = '1.0.0') {
  const folder = mkdtempSync(join(tmpdir(), 'update-'));
  folders.push(folder);
  const put = (name, text) => {
    mkdirSync(join(folder, name, '..'), { recursive: true });
    writeFileSync(join(folder, name), text);
  };
  put('version.json', JSON.stringify({ version, repo: 'someone/game' }));
  put('dist/show.html', 'old');
  put('dist/assets/old-1.js', 'old');
  put('server/show.js', 'old');
  put('show-data/round-1.json', 'my questions');
  put('node/node.exe', 'node');
  return { folder, read: (name) => readFileSync(join(folder, name), 'utf8') };
}

function release(version, extra = {}, change = {}) {
  const files = { 'dist/show.html': 'new', 'dist/assets/new-2.js': 'new', 'server/show.js': 'new', 'server/update.js': 'new', 'version.json': JSON.stringify({ version, repo: 'someone/game' }), ...extra };
  const bytes = gzipSync(JSON.stringify(Object.fromEntries(Object.entries(files).map(([name, text]) => [name, Buffer.from(text).toString('base64')]))));
  const latest = { version, size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), ...change };
  const asked = [];
  return { asked, get: async (address) => { asked.push(address); return new Response(address.endsWith('latest.json') ? JSON.stringify(latest) : bytes); } };
}
const quiet = () => {};

test('versions are compared as numbers', () => {
  assert.ok(isNewer('1.10.0', '1.9.9') && isNewer('2.0.0', '1.9.9'));
  assert.ok(!isNewer('1.0.0', '1.0.0') && !isNewer('0.9.9', '1.0.0'));
});

test('a newer version is put in, and questions and Node.js stay', async () => {
  const { folder, read } = install();
  const { get, asked } = release('1.1.0');
  assert.equal(await update({ folder, get, say: quiet }), 'updated');
  assert.deepEqual(asked, ['https://github.com/someone/game/releases/latest/download/latest.json', 'https://github.com/someone/game/releases/download/v1.1.0/Celebrity-Bluff-update.json.gz']);
  assert.deepEqual([read('dist/show.html'), read('server/show.js'), read('show-data/round-1.json'), read('node/node.exe')], ['new', 'new', 'my questions', 'node']);
  assert.ok(!existsSync(join(folder, 'dist/assets/old-1.js')) && !existsSync(join(folder, '.update')));
  assert.equal(await update({ folder, get, say: quiet }), 'newest');
});

test('no internet, the same or an older version, or a running show changes nothing', async () => {
  const { folder, read } = install();
  assert.equal(await update({ folder, get: async () => { throw new Error('no network'); }, say: quiet }), 'offline');
  assert.equal(await update({ folder, get: async () => new Response('', { status: 404 }), say: quiet }), 'offline');
  assert.equal(await update({ folder, get: release('1.0.0').get, say: quiet }), 'newest');
  assert.equal(await update({ folder, get: release('0.9.0').get, say: quiet }), 'newest');
  assert.equal(await update({ folder, get: release('2.0.0').get, say: quiet, isBusy: async () => true }), 'running');
  assert.equal(read('dist/show.html'), 'old');
});

test('a damaged, wrong or unsafe download is refused and the old game stays', async () => {
  for (const bad of [release('1.1.0', {}, { sha256: 'a'.repeat(64) }), release('1.1.0', { 'show-data/round-1.json': 'x' }), release('1.1.0', { 'dist/../../evil.js': 'x' }), release('1.1.0', { '/etc/evil': 'x' }), release('1.1.0', { 'version.json': '{"version":"9.9.9"}' })]) {
    const { folder, read } = install();
    assert.equal(await update({ folder, get: bad.get, say: quiet }), 'failed');
    assert.deepEqual([read('dist/show.html'), read('show-data/round-1.json')], ['old', 'my questions']);
  }
});

test('when a file cannot be replaced, the old files are put back', async () => {
  const { folder, read } = install();
  mkdirSync(join(folder, 'server/update.js/blocked'), { recursive: true });
  assert.equal(await update({ folder, get: release('1.1.0').get, say: quiet }), 'failed');
  assert.deepEqual([read('dist/show.html'), read('server/show.js'), JSON.parse(read('version.json')).version], ['old', 'old', '1.0.0']);
});

test('the project folder itself is never updated', async () => {
  assert.equal(await update({ folder: join(import.meta.dirname, '..'), get: () => assert.fail('asked the internet'), say: quiet }), 'not-installed');
});
