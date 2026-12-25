import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import { withBrowser } from './browser.mjs';

const root = resolve(import.meta.dirname, '..');
const server = await createServer({ root, cacheDir: resolve(root, '.tmp/logo-cache'), server: { port: 5197 }, logLevel: 'error' });
try {
  await server.listen();
  await withBrowser(async (browser) => {
    const page = await browser.newPage();
    page.on('pageerror', (e) => console.log('pageerror', e.message));
    await page.goto('http://localhost:5197/background.html');
    for (const [name, args] of [['cover', [1000, 1232, 6]], ['oval', [1600, 1000]]]) {
      const url = await page.evaluate(async ([n, a]) => (await import('/tools/logo-pictures.js'))[n](...a), [name, args]);
      writeFileSync(`${root}/.tmp/${name}.png`, Buffer.from(url.split(',')[1], 'base64'));
    }
  }, ['--enable-gpu', '--use-angle=gl-egl', '--ignore-gpu-blocklist']);
} finally {
  await server.close();
}
