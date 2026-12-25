import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { openScene, withBrowser } from './browser.mjs';
import { WORDS } from '../src/game/round-2-game-data.js';
import { PAGES } from '../src/show/pages.js';

const root = resolve(import.meta.dirname, '..');
const folder = resolve(process.argv[2] ?? `${root}/dist`);
const out = `${root}/.verify/2026-12-25-simple-controller`;
mkdirSync(out, { recursive: true });
const data = mkdtempSync(join(tmpdir(), 'switch-'));
const site = 'http://127.0.0.1:5213';
const server = spawn('node', [`${root}/server/show.js`, '--port', '5213', '--no-open', '--questions', data, '--folder', folder], { stdio: 'ignore' });
let failed = 0;
const say = (name, good, more = '') => { failed += good ? 0 : 1; console.log(good ? 'ok  ' : 'FAIL', name, more); };

try {
  await new Promise((done) => setTimeout(done, 900));
  await withBrowser(async (browser) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const watch = (page) => page.on('pageerror', (error) => say(`error: ${error.message}`, false));
    const screen = await context.newPage();
    watch(screen);
    await screen.goto(`${site}/show.html`);
    await screen.getByRole('button', { name: 'Start the show' }).click();
    const phone = await context.newPage();
    watch(phone);
    await phone.setViewportSize({ width: 390, height: 844 });
    await phone.goto(`${site}/controller.html`);
    const button = (name) => phone.getByRole('button', { name, exact: true });
    const meter = await context.newPage();
    const light = (pictures) => meter.evaluate(async (list) => {
      const pen = new OffscreenCanvas(64, 36).getContext('2d', { willReadFrequently: true });
      const answers = [];
      for (const picture of list) {
        const image = await createImageBitmap(await (await fetch(`data:image/jpeg;base64,${picture}`)).blob());
        pen.drawImage(image, 0, 0, 64, 36);
        const { data: dots } = pen.getImageData(0, 0, 64, 36);
        let sum = 0;
        for (let i = 0; i < dots.length; i += 4) sum += dots[i] + dots[i + 1] + dots[i + 2];
        answers.push(Math.round(sum / (64 * 36 * 3)));
      }
      return answers;
    }, pictures);
    const client = await context.newCDPSession(screen);
    let film = [];
    client.on('Page.screencastFrame', ({ data: picture, sessionId }) => {
      film.push(picture);
      client.send('Page.screencastFrameAck', { sessionId });
    });
    for (const { id, label, file } of PAGES) {
      film = [];
      await client.send('Page.startScreencast', { format: 'jpeg', quality: 60, maxWidth: 640 });
      await openScene(phone, label);
      await phone.locator('#pages [aria-current]', { hasText: label }).waitFor({ state: 'attached' });
      await screen.locator(`#frame[src^="/${file}"]`).waitFor({ timeout: 15000 });
      await screen.waitForTimeout(1500);
      await client.send('Page.stopScreencast');
      const levels = await light(film);
      const darkest = Math.min(...levels);
      writeFileSync(`${out}/darkest-${id}.jpg`, Buffer.from(film[levels.indexOf(darkest)], 'base64'));
      say(label, darkest >= 8, `darkest frame ${darkest}/255, all ${levels.filter((_, i) => i % Math.ceil(levels.length / 14) === 0).join(' ')}`);
      await phone.screenshot({ path: `${out}/phone-${id}.png` });
    }
    await screen.waitForTimeout(700);
    await phone.locator('#tabs').getByRole('button', { name: 'Scores' }).click();
    await phone.screenshot({ path: `${out}/phone-scorer.png` });
    await button('2,000').click();
    await button('Add 2,000 to TEAM 1').click();
    await phone.waitForTimeout(600);
    await phone.getByLabel('Another number of points').fill('12,500');
    await phone.getByLabel('Another number of points').press('Enter');
    await button('Add 12,500 to TEAM 2').click();
    await phone.waitForTimeout(600);
    await button('Edit teams').click();
    await button('+ Add a team').click();
    await phone.waitForTimeout(700);
    await phone.getByLabel('Name of team 3').fill('BIDA');
    await phone.getByLabel('Name of team 3').press('Enter');
    await phone.waitForTimeout(700);
    await phone.screenshot({ path: `${out}/phone-edit-teams.png` });
    const words = await screen.frameLocator('#frame').locator('.teams').innerText();
    say('points and teams come from the controller', ['2,000 POINTS', '12,500 POINTS', 'BIDA'].every((text) => words.replace(/\s+/g, ' ').includes(text)), words.replace(/\s+/g, ' '));
    say('no buttons on the scorer', await screen.frameLocator('#frame').locator('button, input').count() === 0);
    await screen.screenshot({ path: `${out}/screen-scorer.png` });
    await phone.getByRole('button', { name: 'Remove BIDA' }).click();
    await phone.waitForTimeout(700);
    await phone.getByRole('button', { name: 'Press again to remove BIDA' }).click();
    await phone.waitForTimeout(700);
    say('a team can be removed', await screen.frameLocator('#frame').locator('.team').count() === 2);
    await button('Done').click();
    say('one frame left', await screen.locator('iframe').count() === 1);
    for (const name of ['Round 1 game', 'Jackpot', 'Round 2 game']) { await openScene(phone, name); await phone.waitForTimeout(550); }
    await screen.locator('#frame[src^="/round-2-game"]').waitFor({ timeout: 20000 });
    await screen.waitForTimeout(800);
    say('three quick presses end on the last one', (await screen.locator('iframe').count()) === 1 && (await screen.locator('#frame').getAttribute('src')).startsWith('/round-2-game'));
    say('the controller shows the correct word', await phone.locator('.answer strong').textContent() === WORDS[0].answer);
    await button('Show clue 1').click();
    await button('Show the scrambled letters').click();
    await phone.waitForTimeout(700);
    await phone.screenshot({ path: `${out}/phone-correct-word.png` });
    say('the audience does not see it yet', !(await screen.frameLocator('#frame').locator('body').innerText()).includes(WORDS[0].answer));
    await button('Questions').first().waitFor({ state: 'attached' });
    await phone.locator('#tabs').getByRole('button', { name: 'Questions' }).click();
    await phone.waitForTimeout(600);
    await phone.screenshot({ path: `${out}/phone-questions.png` });
    await phone.locator('#tabs').getByRole('button', { name: 'Show' }).click();
    await phone.setViewportSize({ width: 1280, height: 900 });
    await openScene(phone, 'Round 1 game');
    await phone.waitForTimeout(1200);
    await phone.screenshot({ path: `${out}/computer-round-1.png` });
  }, ['--enable-unsafe-swiftshader']);
} finally {
  server.kill();
  rmSync(data, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
