import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { withBrowser } from './browser.mjs';

const root = resolve(import.meta.dirname, '..');
const out = `${root}/.verify/2026-12-26-timer-top-10`;
mkdirSync(out, { recursive: true });
const data = mkdtempSync(join(tmpdir(), 'top-10-'));
const site = 'http://127.0.0.1:5214';
const server = spawn('node', [`${root}/server/show.js`, '--port', '5214', '--no-open', '--questions', data, '--folder', resolve(process.argv[2] ?? `${root}/dist`)], { stdio: 'ignore' });
let failed = 0;
const say = (name, good, more = '') => { failed += good ? 0 : 1; console.log(good ? 'ok  ' : 'FAIL', name, more); };

try {
  await new Promise((done) => setTimeout(done, 900));
  await withBrowser(async (browser) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    context.setDefaultTimeout(12_000);
    const screen = await context.newPage();
    const phone = await context.newPage();
    [screen, phone].forEach((page) => page.on('pageerror', (error) => say(error.message, false)));
    const shot = (page, name, more) => page.screenshot({ path: `${out}/${name}.png`, ...more });
    await screen.goto(`${site}/show.html`);
    await screen.getByRole('button', { name: 'Start the show' }).click();
    await screen.locator('#connect[open]').waitFor();
    const words = await screen.locator('#connect').innerText();
    say('the code screen explains the network and F11', /same Wi-Fi or a phone hotspot/.test(words) && /Internet is not needed/.test(words) && /Press F11 for full screen/.test(words));
    await shot(screen, '01-code-screen');
    await phone.setViewportSize({ width: 390, height: 844 });
    await phone.goto(`${site}/controller.html`);
    const tab = (name) => phone.locator('#tabs').getByRole('button', { name }).click();
    const press = async (name) => { await phone.getByRole('button', { name, exact: true }).locator('visible=true').first().click(); await phone.waitForTimeout(650); await phone.locator('#desk:not(.busy)').waitFor(); };
    const show = screen.frameLocator('#frame');
    const calls = () => show.locator('.top-ten:not(.leaving) .call').allInnerTexts();
    const text = () => show.locator('.top-ten:not(.leaving) .statement').innerText();

    say('tabs are Show, Scenes, Scores, Questions', (await phone.locator('#tabs button').allInnerTexts()).join() === 'Show,Scenes,Scores,Questions');
    say('no scene list on the Show tab', !await phone.locator('#pages').isVisible());
    await shot(phone, '02-phone-show');
    await tab('Scenes');
    await shot(phone, '03-phone-scenes');

    await press('Celebrity Bluff screen');
    await screen.locator('#frame[src^="/index"]').waitFor();
    await screen.waitForTimeout(800);
    await tab('Scenes');
    const watching = screen.evaluate(() => new Promise((done) => {
      const sizes = new Set();
      const until = performance.now() + 4_000;
      const look = () => {
        document.querySelectorAll('iframe:not([hidden])').forEach((frame) => sizes.add(`${frame.offsetWidth}x${frame.offsetHeight}`));
        if (performance.now() < until) requestAnimationFrame(look);
        else done([...sizes]);
      };
      look();
    }));
    await phone.getByRole('button', { name: 'Top 10 game', exact: true }).click();
    const sizes = await watching;
    say('every scene keeps the full size while switching', sizes.join() === '1280x720', sizes.join());

    await show.locator('.landing').waitFor();
    say('Top 10 opens on a landing page', await show.locator('.landing').isVisible() && await show.locator('.statement').count() === 0);
    await shot(screen, '04-screen-landing');
    await shot(phone, '05-phone-landing');
    await tab('Questions');
    await press('Top 10');
    await phone.getByLabel('Statement 1', { exact: true }).fill('Mas mabigat ang isang kilong bakal kaysa sa isang kilong bulak.');
    await phone.getByRole('group', { name: 'Statement 1 is' }).getByRole('button', { name: 'BLUFF' }).click();
    await press('Save');
    await tab('Show');
    await press('Show statement 1');
    say('statement 1 with both rectangles', (await text()).startsWith('Mas mabigat') && (await calls()).join() === 'FACT,BLUFF');
    say('the controller shows the place and the answer', (await phone.locator('.place').textContent()).startsWith('Statement 1 of 10') && await phone.locator('.answer strong').textContent() === 'BLUFF');
    await shot(screen, '06-screen-statement');
    await shot(phone, '07-phone-statement', { fullPage: true });

    await press('10 s');
    await press('Start 10 s');
    say('the timer is on the screen', await screen.locator('#timer').isVisible());
    await screen.waitForTimeout(1_500);
    await shot(screen, '08-screen-timer');
    await shot(phone, '09-phone-timer', { fullPage: true });
    await press('Pause');
    const held = await screen.locator('#timer b').textContent();
    await screen.waitForTimeout(1_600);
    say('pause holds the number', await screen.locator('#timer b').textContent() === held, held);
    await screen.reload();
    await screen.locator('#frame[src^="/game-top-10"]').waitFor();
    say('a refresh keeps the timer', await screen.locator('#timer b').textContent() === held);
    await phone.waitForTimeout(800);
    await press('Go on');
    await phone.getByRole('button', { name: 'Again', exact: true }).waitFor({ timeout: 12_000 });
    say('the timer ends at 0', await screen.locator('#timer b').textContent() === '0');
    await shot(screen, '10-screen-timer-over');
    await press('Remove');
    say('the timer can be removed', !await screen.locator('#timer').isVisible());
    await phone.getByLabel('Other number of seconds').fill('abc');
    await phone.getByLabel('Other number of seconds').press('Enter');
    say('a wrong time is explained', (await phone.locator('#note').textContent()).includes('from 1 to 3600'));
    await phone.getByLabel('Other number of seconds').fill('150');
    await phone.getByLabel('Other number of seconds').press('Enter');
    await press('Start 150 s');
    await shot(screen, '11-screen-timer-minutes');

    await show.locator('body').evaluate(() => {
      window.moves = 0;
      const plain = Element.prototype.animate;
      Element.prototype.animate = function animate(...more) { window.moves += 1; return plain.apply(this, more); };
    });
    await press('FACT');
    say('a choice goes straight to statement 2, no animation', (await text()).includes('Bonifacio') && (await calls()).join() === 'FACT,BLUFF' && await show.locator('body').evaluate(() => window.moves) === 0);
    await press('Undo');
    say('undo goes back to statement 1', (await text()).startsWith('Mas mabigat'));
    await press('FACT');
    const place = await show.locator('body').evaluate(() => JSON.stringify(window.game.state));
    await screen.mouse.click(400, 300);
    for (const key of ['f', 'b', 'Space', 'ArrowRight', 'ArrowLeft', 'Enter']) await screen.keyboard.press(key);
    say('clicks and keys on the big screen do nothing', await show.locator('body').evaluate(() => JSON.stringify(window.game.state)) === place);
    for (let i = 2; i <= 10; i += 1) await press(i % 2 ? 'BLUFF' : 'FACT');
    const [right, wrong] = [await phone.locator('.result.right').count(), await phone.locator('.result.wrong').count()];
    say('the controller lists right and wrong', right + wrong === 10, `${right} right, ${wrong} wrong`);
    say('the landing page is back while the host chooses', await show.locator('.landing').isVisible());
    await shot(phone, '12-phone-right-and-wrong', { fullPage: true });
    await phone.locator('.result', { hasText: '1. Mas mabigat' }).click();
    await phone.waitForTimeout(800);
    const middle = await show.locator('.top-ten:not(.leaving) .call').boundingBox();
    say('checking shows one rectangle in the middle', (await calls()).join() === 'FACT' && Math.abs(middle.x + middle.width / 2 - 640) < 2);
    await shot(screen, '13-screen-checking');
    await press('Show the right answer');
    say('the right answer is stamped on that rectangle', await show.locator('.call .stamp svg').getAttribute('aria-label') === 'BLUFF' && await show.locator('.statement .stamp').count() === 0);
    await shot(screen, '14-screen-stamped');
    while (await phone.locator('.result:not(.used)').count()) {
      await phone.locator('.result:not(.used)').first().click();
      await phone.waitForTimeout(600);
      await press('Show the right answer');
    }
    await shot(screen, '15-screen-stamped-again');
    say('after all answers comes the Jackpot', await phone.getByRole('button', { name: 'Next: Jackpot' }).count() === 1);
    await screen.setViewportSize({ width: 1024, height: 768 });
    await shot(screen, '16-screen-4-by-3');
    await screen.setViewportSize({ width: 1280, height: 720 });
    await phone.setViewportSize({ width: 1120, height: 760 });
    await shot(phone, '17-computer-show');
    await phone.locator('#modes').getByRole('button', { name: 'Scenes' }).click();
    await shot(phone, '18-computer-scenes');
    for (const [name, file] of [['Round 2 game', 'round-2-game'], ['Final Four game', 'game-round-3'], ['Scoreboard', 'game-scoreboard'], ['Round 1 game', 'game-round-1']]) {
      await phone.locator('#modes').getByRole('button', { name: 'Scenes' }).click();
      await press(name);
      await screen.locator(`#frame[src^="/${file}"]`).waitFor();
      await screen.waitForTimeout(900);
      if (file === 'round-2-game') { await press('Show clue 1'); await press('Show the scrambled letters'); await screen.waitForTimeout(1_200); }
      say(`the timer stays on ${name}`, await screen.locator('#timer').isVisible());
      await shot(screen, `20-timer-${file}`);
    }
  }, ['--enable-unsafe-swiftshader']);
} finally {
  server.kill();
  rmSync(data, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
