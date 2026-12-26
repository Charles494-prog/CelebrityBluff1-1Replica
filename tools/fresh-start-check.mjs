import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { openScene, withBrowser } from './browser.mjs';

const root = resolve(import.meta.dirname, '..');
const data = mkdtempSync(join(tmpdir(), 'fresh-'));
const site = 'http://127.0.0.1:5217';
const folder = resolve(process.argv[2] ?? `${root}/dist`);
let server = null;
const open = async () => {
  server = spawn('node', [`${root}/server/show.js`, '--port', '5217', '--no-open', '--questions', data, '--folder', folder], { stdio: 'ignore' });
  await new Promise((done) => setTimeout(done, 1200));
};
const shut = () => new Promise((done) => { server.on('exit', done); server.kill(); });
let failed = 0;
const say = (name, good, more = '') => { failed += good ? 0 : 1; console.log(good ? 'ok  ' : 'FAIL', name, more); };

try {
  await open();
  await withBrowser(async (browser) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    context.setDefaultTimeout(15_000);
    const screen = await context.newPage();
    const start = screen.getByRole('button', { name: 'Start the show' });
    const code = screen.locator('#connect[open] #code');
    const begin = async (name) => {
      await start.click();
      await code.waitFor();
      say(name, true);
    };
    await screen.goto(`${site}/show.html`);
    await begin('first start: start page, then the code');
    const desk = await context.newPage();
    await desk.goto(`${site}/controller.html`);
    await openScene(desk, 'Round 1 game');
    await screen.locator('#frame[src^="/game-round-1"]').waitFor();
    await screen.reload();
    await screen.locator('#frame[src^="/game-round-1"]').waitFor();
    say('a refresh during the show continues', await screen.locator('#gate[open]').count() === 0);
    await shut();
    await open();
    await start.waitFor();
    say('the open tab goes back to the start page after a restart', await screen.locator('#frame[src]').count() === 0);
    await desk.reload();
    await desk.waitForTimeout(800);
    await begin('restart with a controller open on this computer: new code');
    await screen.screenshot({ path: `${root}/.verify/2026-12-26-guided-controller/fresh-code.png` });
    await openScene(desk, 'Jackpot');
    await screen.locator('#frame[src^="/game-jackpot"]').waitFor();
    await screen.goto('about:blank');
    await shut();
    await open();
    await screen.goto(`${site}/`);
    await screen.goto(`${site}/show.html`);
    await begin('same tab opened again after a restart: new code');
  }, ['--enable-unsafe-swiftshader']);
} finally {
  server.kill();
  rmSync(data, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
