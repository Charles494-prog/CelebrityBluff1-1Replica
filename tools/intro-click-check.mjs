import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { PAGES } from '../src/show/pages.js';
import { openScene, withBrowser } from './browser.mjs';

const root = resolve(import.meta.dirname, '..');
const data = mkdtempSync(join(tmpdir(), 'intro-'));
const site = 'http://127.0.0.1:5216';
const server = spawn('node', [`${root}/server/show.js`, '--port', '5216', '--no-open', '--questions', data, '--folder', resolve(process.argv[2] ?? `${root}/dist`)], { stdio: 'ignore' });
let failed = 0;
const say = (name, good, more = '') => { failed += good ? 0 : 1; console.log(good ? 'ok  ' : 'FAIL', name, more); };

try {
  await new Promise((done) => setTimeout(done, 900));
  await withBrowser(async (browser) => {
    const context = await browser.newContext({ viewport: { width: 640, height: 360 } });
    context.setDefaultTimeout(12_000);
    const screen = await context.newPage();
    await screen.goto(`${site}/show.html`);
    await screen.getByRole('button', { name: 'Start the show' }).click();
    const desk = await context.newPage();
    await desk.goto(`${site}/controller.html`);
    const time = () => screen.evaluate(() => document.getElementById('frame').contentWindow.titleIntro.time);
    for (const { label, file } of PAGES.filter(({ kind }) => kind === 'intro')) {
      await openScene(desk, label);
      await screen.locator(`#frame[src^="/${file}"]`).waitFor();
      await screen.waitForTimeout(1200);
      const first = await time();
      await screen.mouse.click(300, 150);
      await screen.keyboard.press('Space');
      await screen.keyboard.press('Enter');
      await screen.waitForTimeout(300);
      const second = await time();
      await openScene(desk, label);
      await screen.waitForTimeout(1200);
      const third = await time();
      say(label, first > 0 && second > first && third > second, [first, second, third].map((value) => value.toFixed(2)).join(' -> '));
    }
    const before = await time();
    await desk.getByRole('button', { name: 'Play again' }).click();
    await screen.waitForFunction((old) => (document.getElementById('frame').contentWindow.titleIntro?.time ?? old) < old, before);
    say('Play again still starts it over', true);
  }, ['--enable-unsafe-swiftshader']);
} finally {
  server.kill();
  rmSync(data, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
