import { createReadStream, existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { extname, join, sep } from 'node:path';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

function locate(root, path) {
  if (path.includes('\0') || path.includes('\\') || path.split('/').some((part) => part.startsWith('.'))) return null;
  const wanted = join(root, path);
  if (!existsSync(wanted)) return null;
  const real = realpathSync(wanted);
  if (!real.startsWith(realpathSync(root) + sep) || !statSync(real).isFile() || !TYPES[extname(real)]) return null;
  return real;
}

export function pageFiles(root, name) {
  const page = locate(root, name);
  if (!page) return new Set();
  const files = new Set([name]);
  const linked = [...readFileSync(page, 'utf8').matchAll(/(?:src|href)="(\/[^"]+)"/g)].map((found) => found[1]);
  linked.forEach((path) => {
    files.add(path);
    const file = path.endsWith('.css') && locate(root, path);
    if (file) [...readFileSync(file, 'utf8').matchAll(/url\(["']?(\/[^"')]+)/g)].forEach((found) => files.add(found[1]));
  });
  return files;
}

export const controllerFiles = (root) => pageFiles(root, '/controller.html');
export const buzzerFiles = (root) => pageFiles(root, '/buzzer.html');

function readRange(header, size) {
  const found = /^bytes=(\d*)-(\d*)$/.exec(header ?? '');
  if (!found || (!found[1] && !found[2])) return null;
  const from = found[1] ? Number(found[1]) : Math.max(0, size - Number(found[2]));
  const to = found[1] && found[2] ? Math.min(Number(found[2]), size - 1) : size - 1;
  return from <= to ? { from, to } : null;
}

export function sendFile(root, path, request, response) {
  const file = locate(root, path);
  if (!file) return false;
  const { size } = statSync(file);
  const range = readRange(request.headers.range, size);
  response.setHeader('Content-Type', TYPES[extname(file)]);
  response.setHeader('Accept-Ranges', 'bytes');
  response.setHeader('Content-Length', range ? range.to - range.from + 1 : size);
  if (range) response.setHeader('Content-Range', `bytes ${range.from}-${range.to}/${size}`);
  response.writeHead(range ? 206 : 200);
  if (request.method === 'HEAD') response.end();
  else createReadStream(file, range ? { start: range.from, end: range.to } : {}).on('error', () => response.destroy()).pipe(response);
  return true;
}
