import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { preview } from 'vite';
import { withBrowser } from './browser.mjs';

const [outDir = 'dist', file = '.tmp/frames.json'] = process.argv.slice(2);
const root = resolve(import.meta.dirname, '..');
const server = await preview({ root, build: { outDir }, preview: { port: 5197, strictPort: true }, logLevel: 'error' });
const round = (value) => Math.round(value * 10) / 10;
const summary = (steps) => {
  const sorted = [...steps].sort((a, b) => a - b);
  return {
    frames: steps.length,
    average: round(steps.reduce((a, b) => a + b, 0) / steps.length),
    p95: round(sorted[Math.floor(sorted.length * 0.95)]),
    longest: round(sorted.at(-1)),
    over20ms: steps.filter((step) => step > 20).length,
    slowFrames: steps.flatMap((step, i) => (step > 20 ? [`${i}: ${round(step)}`] : [])).slice(0, 12),
  };
};
const report = {};
try {
  await withBrowser(
    async (browser) => {
      for (const [name, width, height, scale] of [['desktop', 1280, 720, 1], ['phone', 390, 844, 2]]) {
        const runs = [];
        for (let i = 0; i < 3; i++) {
          const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
          await page.goto('http://localhost:5197/');
          await page.waitForFunction(() => window.titleIntro?.frames.length > 5);
          const start = await page.evaluate(() => window.titleIntro.time - window.titleIntro.frames.reduce((a, b) => a + b, 0) / 1000);
          await page.waitForFunction(() => window.titleIntro.frames.length >= 480, null, { timeout: 60000 });
          const steps = await page.evaluate(() => window.titleIntro.frames);
          const cost = await page.evaluate(() => {
            const gl = document.querySelector('canvas').getContext('webgl2');
            const pixel = new Uint8Array(4);
            const costs = [];
            for (let t = -0.3; t < 6; t += 0.05) {
              const from = performance.now();
              window.titleIntro.renderAt(t);
              gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
              costs.push(performance.now() - from);
            }
            return costs;
          });
          runs.push({ start: round(start), entrance: summary(steps.slice(0, 240)), loop: summary(steps.slice(240)), drawCost: summary(cost) });
          await page.close();
        }
        report[name] = runs;
        console.log(name, JSON.stringify(runs, null, 1));
      }
    },
    ['--enable-gpu', '--use-angle=gl-egl', '--ignore-gpu-blocklist'],
  );
} finally {
  await new Promise((done) => server.httpServer.close(done));
}
mkdirSync(dirname(resolve(root, file)), { recursive: true });
writeFileSync(resolve(root, file), JSON.stringify(report, null, 2));
