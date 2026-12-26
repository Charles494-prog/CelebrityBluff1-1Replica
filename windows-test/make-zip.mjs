import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const here = import.meta.dirname;
const game = resolve(process.argv[3] ?? join(here, '..'));
const to = resolve(process.argv[2] ?? 'download');
const ready = join(here, 'download');
const ZIP = 'Celebrity-Bluff.zip';
const UPDATE = 'Celebrity-Bluff-update.json.gz';
const LATEST = 'latest.json';
const BATS = ['Install Celebrity Bluff.bat', 'Start Celebrity Bluff.bat'];
const WINDOWS = [...BATS, 'launch/get-node.cmd'];
const REPO = 'Charles494-prog/CelebrityBluff1-1Replica';
const SERVER = ['server/show.js', 'server/update.js'];

function importsFrom(entry, seen = new Set()) {
  if (seen.has(entry)) return seen;
  seen.add(entry);
  for (const [, from] of readFileSync(join(game, entry), 'utf8').matchAll(/(?:from\s*|import\s*\(?\s*)['"](\.[^'"]+)['"]/g)) importsFrom(join(dirname(entry), from), seen);
  return seen;
}

const sumOf = (bytes) => createHash('sha256').update(bytes).digest('hex');

rmSync(to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });

if (existsSync(ready)) {
  [ZIP, UPDATE, LATEST].forEach((name) => cpSync(join(ready, name), join(to, name)));
  console.log('Testing the finished files from windows-test/download');
} else {
  const { version } = JSON.parse(readFileSync(join(game, 'package.json'), 'utf8'));
  const out = mkdtempSync(join(tmpdir(), 'windows-zip-'));
  try {
    execFileSync(process.execPath, [join(game, 'node_modules/vite/bin/vite.js'), 'build', '--configLoader', 'native', '--logLevel', 'warn'], { cwd: game, stdio: 'inherit' });
    ['dist', 'launch', 'LICENSE', ...BATS, ...SERVER.flatMap((name) => [...importsFrom(name)])].forEach((name) => cpSync(join(game, name), join(out, name), { recursive: true }));
    cpSync(join(game, 'docs/Celebrity-Bluff-Program-Rundown.pdf'), join(out, 'Program-Rundown.pdf'));
    WINDOWS.map((name) => join(out, name)).forEach((file) => writeFileSync(file, readFileSync(file, 'utf8').replace(/\r?\n/g, '\r\n')));
    writeFileSync(join(out, 'START-HERE.txt'), 'Test build of Celebrity Bluff\r\n');
    writeFileSync(join(out, 'package.json'), `${JSON.stringify({ name: 'celebrity-bluff', version, private: true, type: 'module' })}\n`);
    writeFileSync(join(out, 'version.json'), `${JSON.stringify({ version, repo: REPO })}\n`);
    const names = readdirSync(out, { recursive: true }).filter((name) => statSync(join(out, name)).isFile());
    const updated = names.filter((name) => !BATS.includes(name) && name !== 'Program-Rundown.pdf');
    const update = gzipSync(JSON.stringify(Object.fromEntries(updated.map((name) => [name, readFileSync(join(out, name)).toString('base64')]))));
    mkdirSync(dirname(join(to, ZIP)), { recursive: true });
    execFileSync('zip', ['-X', '-q', '-r', join(to, ZIP), '.'], { cwd: out });
    writeFileSync(join(to, UPDATE), update);
    writeFileSync(join(to, LATEST), JSON.stringify({ version, size: update.length, sha256: sumOf(update) }));
    console.log('Testing a zip made from this repository');
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}
[ZIP, UPDATE, LATEST].forEach((name) => console.log(name, statSync(join(to, name)).size, 'bytes, sha256', sumOf(readFileSync(join(to, name)))));
