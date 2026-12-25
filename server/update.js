import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

const MOST = 60_000_000;
const VERSION = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
const REPO = /^[\w-]+\/[\w.-]+$/;
const OURS = /^(?:(?:dist|server|src|launch)\/(?:[\w-][\w.-]*\/)*[\w-][\w.-]*|package\.json|version\.json|START-HERE\.txt|LICENSE)$/;

export function isNewer(next, now) {
  const [a, b] = [next, now].map((version) => version.split('.').map(Number));
  const i = a.findIndex((part, at) => part !== b[at]);
  return i >= 0 && a[i] > b[i];
}

export function openPack(bytes, { size, sha256, version }) {
  if (bytes.length !== size || createHash('sha256').update(bytes).digest('hex') !== sha256) throw new Error('the download was damaged');
  const files = Object.entries(JSON.parse(gunzipSync(bytes, { maxOutputLength: MOST * 4 }).toString('utf8')));
  if (!files.every(([name, body]) => OURS.test(name) && typeof body === 'string')) throw new Error('the download has a file that does not belong');
  const pack = new Map(files.map(([name, body]) => [name, Buffer.from(body, 'base64')]));
  const isWhole = ['dist/show.html', 'server/show.js', 'server/update.js', 'version.json'].every((name) => pack.has(name));
  if (!isWhole || JSON.parse(pack.get('version.json')).version !== version) throw new Error('the download is not complete');
  return pack;
}

export function putIn(folder, pack) {
  const work = join(folder, '.update');
  rmSync(work, { recursive: true, force: true });
  const names = [...pack.keys()].filter((name) => name !== 'version.json').concat('version.json');
  const place = (part, name) => {
    const path = join(work, part, name);
    mkdirSync(dirname(path), { recursive: true });
    return path;
  };
  names.forEach((name) => {
    writeFileSync(place('new', name), pack.get(name), { mode: name.endsWith('.sh') ? 0o755 : 0o644 });
    if (existsSync(join(folder, name))) copyFileSync(join(folder, name), place('old', name));
  });
  const done = [];
  try {
    names.forEach((name) => {
      mkdirSync(dirname(join(folder, name)), { recursive: true });
      done.push(name);
      renameSync(join(work, 'new', name), join(folder, name));
    });
  } catch (error) {
    done.forEach((name) => {
      const old = join(work, 'old', name);
      if (existsSync(old)) copyFileSync(old, join(folder, name));
      else rmSync(join(folder, name), { force: true });
    });
    throw error;
  }
  const assets = join(folder, 'dist/assets');
  if (existsSync(assets)) readdirSync(assets).filter((name) => !pack.has(`dist/assets/${name}`)).forEach((name) => rmSync(join(assets, name), { force: true, recursive: true }));
  rmSync(work, { recursive: true, force: true });
}

export async function update({ folder, get = fetch, say = console.log, wait = 5_000, isBusy = async () => false }) {
  let now;
  try {
    now = JSON.parse(readFileSync(join(folder, 'version.json'), 'utf8'));
  } catch {
    return 'not-installed';
  }
  if (!VERSION.test(now.version) || !REPO.test(now.repo)) return 'not-installed';
  if (await isBusy()) return 'running';
  const home = `https://github.com/${now.repo}/releases`;
  let latest;
  try {
    const answer = await get(`${home}/latest/download/latest.json`, { signal: AbortSignal.timeout(wait) });
    if (!answer.ok) return 'offline';
    latest = await answer.json();
  } catch {
    return 'offline';
  }
  const isGood = VERSION.test(latest?.version) && Number.isInteger(latest.size) && latest.size > 0 && latest.size <= MOST && /^[a-f0-9]{64}$/.test(latest.sha256);
  if (!isGood || !isNewer(latest.version, now.version)) return 'newest';
  say(`Updating Celebrity Bluff from ${now.version} to ${latest.version}. Your questions stay as they are...`);
  try {
    const answer = await get(`${home}/download/v${latest.version}/Celebrity-Bluff-update.json.gz`, { signal: AbortSignal.timeout(wait * 24) });
    if (!answer.ok) throw new Error('the download did not start');
    putIn(folder, openPack(Buffer.from(await answer.arrayBuffer()), latest));
  } catch (error) {
    say(`The update did not work (${error.message}). The game starts with version ${now.version}.`);
    return 'failed';
  }
  say('The update is done.');
  return 'updated';
}

const isShowOn = () => fetch('http://127.0.0.1:4180/show.html', { signal: AbortSignal.timeout(800) }).then(() => true, () => false);

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url) && !process.env.CELEBRITY_BLUFF_NO_UPDATE) {
  await update({ folder: resolve(import.meta.dirname, '..'), isBusy: isShowOn });
}
