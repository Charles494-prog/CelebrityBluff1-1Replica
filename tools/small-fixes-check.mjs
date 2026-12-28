import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { withBrowser } from './browser.mjs';
import { createReport, pause, withShow } from './guided.mjs';

const root = resolve(import.meta.dirname, '..');
const folder = resolve(process.argv[2] ?? `${root}/dist`);
const parts = (process.argv[3] ?? 'sound,taps,clock').split(',');
const port = 5242;
const shots = process.argv[4] ? resolve(process.argv[4]) : `${root}/.verify/2026-12-29-0.1.1/show`;
mkdirSync(shots, { recursive: true });
const { say, end } = createReport();
const args = ['--enable-unsafe-swiftshader'];

async function soundPart() {
  const data = mkdtempSync(join(tmpdir(), 'sound-'));
  const server = spawn('node', [`${root}/server/show.js`, '--port', String(port), '--no-open', '--questions', data, '--folder', folder], { stdio: 'ignore' });
  try {
    await pause(900);
    await withBrowser(async (browser) => {
      const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      const screen = await context.newPage();
      const site = `http://127.0.0.1:${port}`;
      await screen.goto(`${site}/show.html`);
      await pause(2_500);
      const other = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const phone = await other.newPage();
      await phone.goto(`${site}/controller.html`);
      await phone.locator('#step[data-step="start"]').waitFor();
      const reads = async () => (await phone.locator('#body').innerText()).match(/Sound is (on|off)/)?.[1];
      say('untouched big screen: sound off', await reads() === 'off', await reads());
      await screen.keyboard.press('Shift');
      await screen.mouse.click(200, 600);
      await pause(900);
      say('a click beside the button, Start not pressed: sound off', await reads() === 'off', await reads());
      await phone.screenshot({ path: `${shots}/sound-before-start.png` });
      await screen.screenshot({ path: `${shots}/sound-before-start-screen.png` });
      await screen.getByRole('button', { name: 'Start the show' }).click();
      await pause(900);
      say('after Start: sound on', await reads() === 'on', await reads());
      await phone.screenshot({ path: `${shots}/sound-after-start.png` });
      await screen.reload();
      await pause(2_500);
      say('after a reload without a click: sound off', await reads() === 'off', await reads());
      await phone.screenshot({ path: `${shots}/sound-after-reload.png` });
    }, args);
  } finally {
    server.kill();
    rmSync(data, { recursive: true, force: true });
  }
}

async function startTen(host) {
  await host.jump('Top 10 game');
  await host.at('ten-start');
  await host.main();
  await host.at('ten');
  await pause(900);
}

async function answer(page, i) {
  const box = await page.locator('#act').getByRole('button', { name: i % 2 ? 'BLUFF' : 'FACT' }).first().boundingBox();
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
}

const wanted = Array.from({ length: 10 }, (_, i) => (i % 2 ? 'BLUFF' : 'FACT')).join();

async function tapsPart(slow) {
  await withShow({ folder, port, args }, async ({ phone, state, screen, problems }) => {
    const host = await phone({ shots });
    const { page } = host;
    const name = slow ? `answer ${slow} ms late` : 'usual speed';
    if (slow) {
      await page.route('**/api/controller', async (route) => {
        await pause(slow);
        await route.continue().catch(() => {});
      });
    }
    await startTen(host);
    const seen = [];
    let next = performance.now();
    for (let i = 0; i < 10; i += 1) {
      await pause(Math.max(0, next - performance.now()));
      next = performance.now() + 700;
      await answer(page, i);
      if (i === 3) await host.shot(`taps-${slow}-phone`);
      seen.push(await page.locator('#at').textContent());
    }
    await page.locator('#step[data-step="ten-review"]').waitFor({ timeout: 25_000 });
    say(`${name}: 10 taps 0.7 s apart all count, in order`, (await state()).calls.join() === wanted, (await state()).calls.join());
    say(`${name}: the phone moves on after each tap`, seen.slice(0, 8).every((text, i) => text.includes(`Statement ${i + 2} `)), seen.join(' | '));
    await host.shot(`taps-${slow}-review`);
    await host.undo();
    await host.at('ten');
    await pause(600);
    say(`${name}: Undo takes back the last answer only`, (await state()).calls.length === 9);
    await host.undo();
    await pause(slow + 900);
    const before = (await state()).calls.length;
    await answer(page, 0);
    await pause(150);
    await answer(page, 0);
    await pause(slow * 2 + 1_500);
    say(`${name}: a double tap counts once`, (await state()).calls.length === before + 1, `${before} -> ${(await state()).calls.length}`);
    await screen.screenshot({ path: `${shots}/taps-${slow}-screen.png` });
    say(`${name}: no errors`, !problems.length, problems.join());
  });
}

async function clockPart() {
  await withShow({ folder, port, args }, async ({ phone, screen, problems }) => {
    const host = await phone({ shots });
    const clock = screen.locator('#timer');
    const spy = () => screen.evaluate(() => {
      const { game } = document.getElementById('frame').contentWindow;
      const { clock: old } = game;
      window.told = [];
      game.clock = (on) => { window.told.push(on); old?.(on); };
    });
    await startTen(host);
    say('Start the timer shows the clock', await clock.isVisible());
    await screen.screenshot({ path: `${shots}/clock-top-10.png` });
    await screen.reload();
    await pause(3_000);
    say('a reload on the same page keeps the clock', await clock.isVisible());
    await host.jump('Final Four game');
    await host.at('topics');
    await pause(1_200);
    say('the clock does not follow to Final Four', !await clock.isVisible());
    await screen.screenshot({ path: `${shots}/clock-after-jump.png` });
    await host.shot('clock-after-jump-phone');
    await host.undo();
    await host.at('ten');
    await pause(1_200);
    say('Undo goes back to Top 10 without a ghost clock', !await clock.isVisible(), await host.title());
    await host.jump('Final Four game');
    await host.at('topics');
    await pause(900);
    await spy();
    await host.page.locator('#more:enabled').click();
    await host.page.locator('#sheet-body').getByRole('button', { name: /^Timer/ }).click();
    await host.page.locator('#sheet-body').getByRole('button', { name: /^Start \d+ seconds/ }).click();
    await pause(900);
    await host.close();
    say('a clock started on Final Four shows there', await clock.isVisible());
    await host.page.locator('#body .pick').first().click();
    await host.main();
    await host.at('four-question');
    await pause(600);
    say('it stays while the same game goes on', await clock.isVisible());
    await host.page.locator('#more:enabled').click();
    await host.page.locator('#sheet-body').getByRole('button', { name: /^Timer/ }).click();
    await host.page.locator('#sheet-body').getByRole('button', { name: 'Stop the timer' }).click();
    await pause(900);
    const told = await screen.evaluate(() => window.told.join());
    say('the game is told once when the clock comes and once when it goes', told === 'true,false', told);
    say('no errors', !problems.length, problems.join());
  });
}

if (parts.includes('sound')) await soundPart();
if (parts.includes('taps')) {
  await tapsPart(0);
  await tapsPart(900);
}
if (parts.includes('clock')) await clockPart();
end();
