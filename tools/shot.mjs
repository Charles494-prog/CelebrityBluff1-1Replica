import { createServer } from 'vite';
import { resolve } from 'node:path';
import { withBrowser } from './browser.mjs';

const [out = '.tmp/shot', size = '1321x992', ...times] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number);
const server = await createServer({ root: resolve(import.meta.dirname, '..'), server: { port: 5196 }, logLevel: 'error' });
try {
  await server.listen();
  await withBrowser(async (browser) => {
    const page = await browser.newPage({ viewport: { width, height } });
    page.on('console', (m) => m.type() !== 'debug' && console.log(m.type(), m.text().slice(0, 600)));
    page.on('pageerror', (e) => console.log('pageerror', e.message));
    await page.goto(`http://localhost:5196/${process.env.PAGE ?? ''}?t=${times[0] ?? 3}`);
    await page.waitForFunction(() => window.titleIntro);
    for (const t of times.length ? times : ['3']) {
      await page.evaluate((v) => window.titleIntro.renderAt(v), Number(t));
      await page.screenshot({ path: `${out}-${t}.png` });
    }
    console.log(await page.evaluate(() => {
      const gl = document.querySelector('canvas').getContext('webgl2');
      const info = gl?.getExtension('WEBGL_debug_renderer_info');
      return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'no renderer info';
    }));
  }, process.env.GPU ? ['--enable-gpu', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] : []);
} finally {
  await server.close();
}
