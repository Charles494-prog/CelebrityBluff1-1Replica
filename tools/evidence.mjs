import { mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { preview } from 'vite';
import { withBrowser } from './browser.mjs';
import { PACE } from '../src/pace.js';
import { REST_TIME } from '../src/timeline.js';

const root = resolve(import.meta.dirname, '..');
const out = resolve(root, '.verify/2026-12-25-smooth-motion');
mkdirSync(out, { recursive: true });
const gpu = ['--enable-gpu', '--use-angle=gl-egl', '--ignore-gpu-blocklist'];
const server = await preview({ root, build: { outDir: process.env.OUT_DIR ?? 'dist' }, preview: { port: 5195 } });
const url = 'http://localhost:5195/';
const results = [];
const note = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(ok ? 'PASS' : 'FAIL', name, detail);
};

async function open(browser, options = {}, query = '', setup) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...options });
  const page = await context.newPage();
  page.problems = [];
  page.on('pageerror', (e) => page.problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && page.problems.push(m.text()));
  if (setup) await page.addInitScript(setup);
  await page.goto(url + query);
  return { context, page };
}

const speed = (steps) => {
  const sorted = [...steps].sort((a, b) => a - b);
  const mean = steps.reduce((a, b) => a + b, 0) / steps.length;
  return `${(1000 / mean).toFixed(1)} fps average, slowest 5% ${(1000 / sorted[Math.floor(sorted.length * 0.95)]).toFixed(1)} fps, ${steps.length} frames`;
};

try {
  await withBrowser(async (browser) => {
    let { context, page } = await open(browser, { viewport: { width: 1321, height: 992 } }, `?t=${REST_TIME}`);
    await page.waitForFunction(() => window.titleIntro);
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${out}/desktop-4x3-rest.png` });
    await page.screenshot({ path: `${out}/rest.png` });
    const times = [0.2, 0.4, 0.7, 1, 1.4, 1.8, 2.2, 2.7, 3.2, 3.7, 4, 4.2, 4.4, 4.7, 5.1];
    for (const t of times) {
      await page.evaluate((v) => window.titleIntro.renderAt(v), t);
      await page.screenshot({ path: `${out}/frame_${t.toFixed(2)}.png` });
    }
    const extra = {
      boxes: [8, 11, 14, 17],
      shine: [4.95, 5.3, 5.7, 6.1, 6.5],
      repeat: [9.8, 10.2, 10.5, 10.9],
    };
    for (const [name, moments] of Object.entries(extra)) {
      for (const [i, t] of moments.entries()) {
        await page.evaluate((v) => window.titleIntro.renderAt(v), t);
        await page.screenshot({ path: `${out}/${name}_${i + 1}_${t.toFixed(2)}.png` });
      }
    }
    note('exact time frames render without errors', page.problems.length === 0, page.problems.join(' | '));
    await context.close();

    for (const [name, width, height, scale] of [['desktop', 1280, 720, 1], ['phone', 390, 844, 2], ['phone-landscape', 844, 390, 2], ['tablet', 768, 1024, 1]]) {
      ({ context, page } = await open(browser, { viewport: { width, height }, deviceScaleFactor: scale }));
      await page.waitForFunction(() => window.titleIntro?.time > 14, null, { timeout: 60000 });
      await page.screenshot({ path: `${out}/${name}-after-intro.png` });
      const info = await page.evaluate(() => ({
        frames: window.titleIntro.frames,
        scroll: document.documentElement.scrollWidth <= innerWidth,
        ratio: document.querySelector('canvas').width / innerWidth,
      }));
      note(`${name} ${width}x${height} plays to the end`, page.problems.length === 0 && info.scroll, `${speed(info.frames)}, pixel ratio ${info.ratio.toFixed(2)}`);
      await context.close();
    }

    ({ context, page } = await open(browser));
    await page.waitForFunction((after) => window.titleIntro?.time > after, PACE.rest, { timeout: 20000 });
    const extras = () => page.evaluate(() => {
      const stage = document.getElementById('stage');
      return {
        controls: document.querySelectorAll('button, a[href], input, [tabindex]').length,
        text: stage.innerText.trim(),
        full: stage.clientHeight === innerHeight && document.documentElement.scrollHeight <= innerHeight,
      };
    });
    const clean = (now) => now.controls === 0 && now.full && now.text === 'Celebrity Bluff';
    note('only the title and background are on the page', clean(await extras()), JSON.stringify(await extras()));
    const earlier = await page.evaluate(() => window.titleIntro.time);
    for (const key of ['Tab', 'Enter', 'Space']) await page.keyboard.press(key);
    const focused = await page.evaluate(() => document.activeElement === document.body);
    const after = await page.evaluate(() => window.titleIntro.time);
    note('keys reach nothing and the title keeps moving', focused && after > earlier, `${earlier.toFixed(2)} -> ${after.toFixed(2)}`);
    await page.reload();
    await page.waitForFunction(() => window.titleIntro);
    const again = await page.evaluate(() => window.titleIntro.time);
    note('reloading plays the entrance again', again < 0.6, `time after reload ${again.toFixed(2)}`);
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    const paused = await page.evaluate(() => window.titleIntro.time);
    await page.waitForTimeout(500);
    const still = await page.evaluate(() => window.titleIntro.time);
    await page.evaluate(() => {
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForTimeout(300);
    const resumed = await page.evaluate(() => window.titleIntro.time);
    note('hidden tab pauses, visible tab goes on', still === paused && resumed > still && resumed - still < 0.5, `${paused.toFixed(2)} -> ${still.toFixed(2)} -> ${resumed.toFixed(2)}`);
    await context.close();

    ({ context, page } = await open(browser, { reducedMotion: 'reduce' }));
    await page.waitForFunction(() => window.titleIntro);
    const first = await page.evaluate(() => window.titleIntro.time);
    const before = await page.screenshot();
    await page.waitForTimeout(1500);
    const same = before.equals(await page.screenshot());
    const later = await page.evaluate(() => window.titleIntro.time);
    await page.screenshot({ path: `${out}/reduced-motion.png` });
    note('reduced motion shows the finished title at once and stays still', first === REST_TIME && later === REST_TIME && same && (await page.locator('button').count()) === 0);
    await context.close();

    ({ context, page } = await open(browser, {}, '?t=abc'));
    await page.waitForFunction(() => window.titleIntro?.time > 0.3);
    note('a bad ?t value just plays the entrance', page.problems.length === 0);
    await context.close();

    const block = () => {
      HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
        apply: (target, self, args) => (/webgl/.test(args[0]) ? null : Reflect.apply(target, self, args)),
      });
    };
    for (const [name, viewport] of [['no-webgl', { width: 1280, height: 720 }], ['no-webgl-phone', { width: 390, height: 844 }]]) {
      ({ context, page } = await open(browser, { viewport }, '', block));
      await page.locator('#still svg').waitFor();
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${out}/${name}.png` });
      note(`${name} shows the still title without buttons`, (await page.locator('button').count()) === 0);
      await context.close();
    }

    ({ context, page } = await open(browser));
    await page.waitForFunction((after) => window.titleIntro?.time > after, PACE.shine.from, { timeout: 20000 });
    await page.evaluate(() => {
      const lost = document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context');
      window.lost = lost;
      lost.loseContext();
    });
    await page.locator('#still svg').waitFor();
    await page.evaluate(() => window.lost.restoreContext());
    await page.locator('canvas').waitFor({ timeout: 5000 });
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${out}/after-graphics-reset.png` });
    note('graphics reset shows the still title, then recovers', await page.locator('#still').isHidden());
    await context.close();

    for (const [name, width, height] of [['desktop', 1280, 720], ['phone', 390, 844]]) {
      const recording = await browser.newContext({ viewport: { width, height }, recordVideo: { dir: `${out}/tmp`, size: { width, height } } });
      const film = await recording.newPage();
      await film.goto(url);
      await film.waitForFunction(() => window.titleIntro?.time > 16, null, { timeout: 60000 });
      await recording.close();
      renameSync(await film.video().path(), `${out}/motion-${name}.webm`);
      note(`${name} video recorded`, true);
    }
  }, gpu);
} finally {
  await new Promise((done) => server.httpServer.close(done));
  rmSync(`${out}/tmp`, { recursive: true, force: true });
  writeFileSync(`${out}/checks.json`, JSON.stringify(results, null, 2));
}
process.exit(results.every((r) => r.ok) ? 0 : 1);
