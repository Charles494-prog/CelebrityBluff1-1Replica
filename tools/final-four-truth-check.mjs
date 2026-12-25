import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { openScene, withBrowser } from './browser.mjs';

const root = resolve(import.meta.dirname, '..');
const out = `${root}/.verify/2026-12-25-simple-controller`;
const data = mkdtempSync(join(tmpdir(), 'final-'));
const site = 'http://127.0.0.1:5215';
const server = spawn('node', [`${root}/server/show.js`, '--port', '5215', '--no-open', '--questions', data, '--folder', resolve(process.argv[2] ?? `${root}/dist`)], { stdio: 'ignore' });
let failed = 0;
const say = (name, good, more = '') => { failed += good ? 0 : 1; console.log(good ? 'ok  ' : 'FAIL', name, more); };

try {
  await new Promise((done) => setTimeout(done, 900));
  await withBrowser(async (browser) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    context.setDefaultTimeout(6_000);
    const screen = await context.newPage();
    const phone = await context.newPage();
    [screen, phone].forEach((page) => page.on('pageerror', (error) => say(error.message, false)));
    await screen.goto(`${site}/show.html`);
    await screen.getByRole('button', { name: 'Start the show' }).click();
    await phone.setViewportSize({ width: 390, height: 844 });
    await phone.goto(`${site}/controller.html`);
    const press = async (name) => { await phone.locator('#live, #pages').getByRole('button', { name }).first().click(); await phone.waitForTimeout(650); await phone.locator('#desk:not(.busy)').waitFor(); };
    await openScene(phone, 'Final Four game'); await phone.waitForTimeout(650);
    await screen.locator('#frame[src^="/game-round-3"]').waitFor();
    await screen.waitForTimeout(700);
    await press('Topic: TURUAN MO KO');
    await press('Show the question');
    await press('Introduce the choices');
    say('the answer of the choice on screen', await phone.locator('.answer strong').textContent() === 'FACT');
    for (let i = 0; i < 5; i += 1) await press('Next choice');
    await press('Show all six choices');
    say('every choice has its truth', (await phone.locator('.truth').allTextContents()).join(' ') === 'FACT BLUFF FACT BLUFF FACT FACT');
    await phone.screenshot({ path: `${out}/final-four-pick.png`, fullPage: true });
    for (const name of ['How to Draw', 'How to lose weight', 'How to Kiss', 'How to tie a tie']) await press(`Pick: ${name}`);
    await press('Done picking');
    say('three picks right, one wrong, two not picked', await phone.locator('.result.right').count() === 3 && await phone.locator('.result.wrong').count() === 1 && await phone.locator('.result').count() === 6);
    await phone.screenshot({ path: `${out}/final-four-reveal.png`, fullPage: true });
    const words = await screen.frameLocator('#frame').locator('body').innerText();
    say('the audience does not see the answers', !/FACT|BLUFF/.test(words));
    while (await phone.locator('.result').count()) { await phone.locator('.result').first().click(); await phone.waitForTimeout(600); }
    say('then the Jackpot, and no final question with 3 right', await phone.getByRole('button', { name: 'Next: Jackpot' }).count() === 1 && await phone.getByRole('button', { name: /final question/ }).count() === 0);
  }, ['--enable-unsafe-swiftshader']);
} finally {
  server.kill();
  rmSync(data, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
