import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';

export async function openFakeRelease(from) {
  const latest = readFileSync(join(from, 'latest.json'));
  const update = readFileSync(join(from, 'Celebrity-Bluff-update.json.gz'));
  const { version } = JSON.parse(latest);
  const damaged = Buffer.from(update);
  damaged[Math.floor(damaged.length / 2)] ^= 1;
  const release = { version, asked: [], mode: 'none' };
  const server = createServer((request, response) => {
    release.asked.push(`${release.mode} ${request.url}`);
    const pack = release.mode === 'damaged' ? damaged : update;
    const body = release.mode === 'none' ? null : { '/latest/download/latest.json': latest, [`/download/v${version}/Celebrity-Bluff-update.json.gz`]: pack }[request.url];
    response.writeHead(body ? 200 : 404).end(body ?? 'Not Found');
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  release.address = `http://127.0.0.1:${server.address().port}`;
  release.close = () => new Promise((done) => {
    server.close(done);
    server.closeAllConnections();
  });
  return release;
}
