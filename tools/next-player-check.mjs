import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { openScene, withBrowser } from './browser.mjs';

const root = resolve(import.meta.dirname, '..');
const out = `${root}/.verify/2026-12-26-next-player`;
mkdirSync(out, { recursive: true });
const data = mkdtempSync(join(tmpdir(), 'next-player-'));
const port = { cards: '5228', end: '5229', war: '5230', script: '5231' }[process.argv[3]] ?? '5227';
const site = 'http://127.0.0.1:' + port;
const server = spawn('node', [`${root}/server/show.js`, '--port', port, '--no-open', '--questions', data, '--folder', resolve(process.argv[2] ?? `${root}/dist`)], { stdio: 'ignore' });
let failed = 0;
const say = (name, good, more = '') => { failed += good ? 0 : 1; console.log(good ? 'ok  ' : 'FAIL', name, more); };

try {
  await new Promise((done) => setTimeout(done, 900));
  await withBrowser(async (browser) => {
    const context = await browser.newContext({ viewport: { width: 960, height: 540 } });
    context.setDefaultTimeout(12_000);
    const screen = await context.newPage();
    const phone = await context.newPage();
    [screen, phone].forEach((page) => page.on('pageerror', (error) => say(error.message, false)));
    await screen.goto(`${site}/show.html`);
    await screen.getByRole('button', { name: 'Start the show' }).click();
    await phone.setViewportSize({ width: 390, height: 844 });
    await phone.goto(`${site}/controller.html`);
    const show = screen.frameLocator('#frame');
    const press = async (name) => {
      await phone.locator('#desk:not(.busy)').waitFor();
      await phone.locator('#live').getByRole('button', { name }).first().click();
      await phone.waitForTimeout(620);
    };
    const face = async () => {
      await screen.waitForTimeout(700);
      return show.locator('canvas.jackpot').getAttribute('aria-label');
    };
    if (process.argv[3] === 'cards') {
      await openScene(phone, 'Intro to Round 1');
      await phone.waitForTimeout(1_200);
      await phone.locator('#live button').nth(1).waitFor();
      say('the intro leads to the game or back to the first screen', (await phone.locator('#live button').allTextContents()).join('|') === 'Next: Round 1 game|Back to: Celebrity Bluff screen', (await phone.locator('#live button').allTextContents()).join('|'));
      await phone.screenshot({ path: `${out}/4-after-intro.png` });
      await openScene(phone, 'Round 1 game');
      await phone.waitForTimeout(900);
      for (let i = 0; i < 3; i += 1) await press(/^Show /);
      const teams = async () => (await phone.locator('#scores .who strong').allTextContents()).join(' ');
      await press('Let the players choose a card');
      for (const [card, mark, wanted] of [[0, /^Right: TEAM 1 gets 20$/, '20 0 0'], [0, /^Wrong: the other teams get 10 each$/, '20 10 10']]) {
        await press(/^Open /);
        await press('Show the question');
        await press('Show FACT');
        await phone.screenshot({ path: `${out}/5-points-${card}-${wanted.replaceAll(' ', '-')}.png`, fullPage: true });
        await press(mark);
        say(`points after ${mark}`, await teams() === wanted, await teams());
        say('points cannot be given twice', await phone.locator('#live').getByRole('button', { name: /^Right:/ }).count() === 0);
        await press('Show the correct answer');
        await press('Back to the cards');
      }
      return;
    }
    if (process.argv[3] === 'war') {
      const words = async () => (await phone.locator('#live').innerText()).replace(/\s+/g, ' ');
      const word = async (winner) => {
        await press(/^Show clue/);
        await press('Show the scrambled letters');
        await press('Stop and show the answer');
        if (winner) await press(winner);
      };
      await openScene(phone, 'Intro to Round 2');
      await phone.locator('#live button').nth(1).waitFor();
      await press('Back to: Celebrity Bluff screen');
      await phone.getByRole('button', { name: 'Next: Round 2 game' }).waitFor();
      say('the Celebrity Bluff screen goes on to Round 2', true);
      await press('Next: Round 2 game');
      await phone.getByRole('button', { name: 'Show clue 1 (50 points)' }).waitFor();
      await word();
      await phone.waitForTimeout(5_500);
      say('the answer waits for the host', await phone.locator('#live').getByRole('button', { name: 'Nobody got it' }).count() === 1 && /BACHELOR/.test(await show.locator('.war-letters').innerText()));
      await phone.screenshot({ path: `${out}/7-who-got-it.png` });
      await screen.screenshot({ path: `${out}/7-answer-stays.png` });
      await press('TEAM 1');
      say('one team leads', /TEAM 1 leads by 50/.test(await words()), await words());
      await press('Play the next word');
      await word('TEAM 1');
      say('it ends after word 2 when nobody can catch up', /TEAM 1 wins Word War, ahead by 120/.test(await words()), await words());
      await phone.screenshot({ path: `${out}/8-ends-early.png` });
      await phone.locator('#tabs').getByRole('button', { name: 'Scores' }).click();
      await phone.locator('#scores').getByRole('button', { name: 'Undo' }).click();
      await phone.waitForTimeout(620);
      await phone.locator('#tabs').getByRole('button', { name: 'Show' }).click();
      await press('TEAM 2');
      say('undo lets the host choose again', /TEAM 2 leads by 20/.test(await words()), await words());
      await phone.locator('#tabs').getByRole('button', { name: 'Scores' }).click();
      await phone.getByLabel('Another number of points').fill('20');
      await phone.getByLabel('Another number of points').press('Enter');
      await phone.getByRole('button', { name: 'Add 20 to TEAM 1' }).click();
      await phone.waitForTimeout(620);
      await phone.locator('#tabs').getByRole('button', { name: 'Show' }).click();
      await press('Play the next word');
      await word('Nobody got it');
      say('a tie after word 3 goes to a backup word', /It is a tie between TEAM 1 and TEAM 2 Play the next word \(backup\)/.test(await words()), await words());
      await phone.screenshot({ path: `${out}/9-tie.png` });
      await press('Play the next word (backup)');
      await word('TEAM 2');
      say('the backup word decides', /TEAM 2 wins Word War, ahead by 100/.test(await words()), await words());
      await press('Next: Intro to Final Four');
      await phone.waitForTimeout(700);
      say('points go back to 0 for Round 3', (await phone.locator('#scores .who strong').allTextContents()).join(' ') === '0 0 0');
      return;
    }
    if (process.argv[3] === 'script') {
      await openScene(phone, 'Final Four game');
      await phone.waitForTimeout(900);
      for (const id of [/^Topic: TURUAN/, 'Show the question', 'Introduce the choices', ...Array(5).fill('Next choice'), 'Show all six choices']) await press(id);
      const picks = phone.locator('#live').getByRole('button', { name: /^Pick: / });
      for (const name of ['How to Draw', 'How to lose weight', 'How to tie a tie', 'How to get']) await press(new RegExp(`^Pick: ${name}`));
      say('no more than 4 picks', await picks.count() === 0);
      await phone.getByRole('button', { name: 'Start 30 s' }).click();
      await press(/^Take back the pick: How to lose weight/);
      await picks.filter({ hasText: 'How to Kiss' }).click();
      await phone.waitForTimeout(620);
      await screen.screenshot({ path: `${out}/10-change-with-timer.png` });
      await press('Done picking, start revealing');
      say('4 right are marked for the host', await phone.locator('.result.right').count() === 4, String(await phone.locator('.result.right').count()));
      while (await phone.locator('.result').count()) { await phone.locator('.result').first().click(); await phone.waitForTimeout(600); }
      await phone.getByText('Go away, or all the way?').waitFor();
      await phone.screenshot({ path: `${out}/11-go-away-or-all-the-way.png` });
      await press('Next: Jackpot');
      await phone.waitForTimeout(700);
      for (const id of [/^Show Jackpot/, 'Show the Final Four prizes', 'Light up all 4 correct at once']) await press(id);
      await phone.screenshot({ path: `${out}/12-choice.png` });
      await press('All the way: final question for P1,500');
      await press('Go to: Final Four game');
      await phone.waitForTimeout(700);
      await press('All the way: final question');
      await phone.locator('#live').getByRole('button', { name: /^Pick: / }).nth(3).click();
      await phone.waitForTimeout(620);
      await press('Done picking, start revealing');
      while (await phone.locator('.result').count()) { await phone.locator('.result').first().click(); await phone.waitForTimeout(600); }
      await press('Next: Jackpot');
      await phone.waitForTimeout(700);
      say('the Jackpot kept the place', await phone.locator('#live .main').first().textContent() === 'Right: wins P1,500', await phone.locator('#live .main').first().textContent());
      await press('Right: wins P1,500');
      say('all the way wins the jackpot', await face() === 'YOU WON P1,500');
      return;
    }
    if (process.argv[3] === 'end') {
      await openScene(phone, 'Round 1 game');
      await phone.waitForTimeout(900);
      const steps = async () => {
        for (let i = 0; i < 40; i += 1) {
          await phone.locator('#desk:not(.busy)').waitFor();
          if (await phone.getByRole('button', { name: 'Start Round 1 again' }).count()) return;
          const right = phone.locator('#live').getByRole('button', { name: /^Right:/ });
          if (i < 9 && await right.count()) { await right.click(); await phone.waitForTimeout(560); }
          await phone.locator('#live button').first().click();
          await phone.waitForTimeout(560);
        }
      };
      await steps();
      const seen = async () => (await phone.locator('#live button').allTextContents()).join('|');
      say('a tie lets the host choose, and Round 2 is next', await seen() === 'Eliminate TEAM 2|Eliminate TEAM 3|Next: Intro to Round 2|Back to: Celebrity Bluff screen|Start Round 1 again', await seen());
      await phone.screenshot({ path: `${out}/6-end-of-round-1.png`, fullPage: true });
      await press('Eliminate TEAM 3');
      say('the team is gone from the scores', (await phone.locator('#scores .who .name').allTextContents()).join() === 'TEAM 1,TEAM 2');
      say('nobody else can be eliminated', await phone.locator('#live').getByRole('button', { name: /^Eliminate/ }).count() === 0);
      return;
    }
    const answer = async (facts) => {
      await openScene(phone, 'Top 10 game');
      await phone.waitForTimeout(900);
      await phone.locator('#live').getByRole('button', { name: 'Restart', exact: true }).or(phone.getByRole('button', { name: 'Restart', exact: true })).first().click();
      await phone.waitForTimeout(700);
      await phone.getByRole('button', { name: 'Press again to restart', exact: true }).click();
      await phone.waitForTimeout(700);
      await press('Show statement 1');
      for (let i = 0; i < 10; i += 1) await press(i < facts ? /^FACT/ : /^BLUFF/);
    };
    await answer(10);
    await openScene(phone, 'Jackpot');
    await press(/^Show Jackpot/);
    await press('Show the Top 10 prizes');
    await press(/^Light up P100 /);
    await press(/^Show what they won/);
    const first = await face();
    say('player 1 sees a prize', /^YOU WON P/.test(first), first);
    await phone.screenshot({ path: `${out}/1-phone.png` });
    await answer(0);
    await openScene(phone, 'Jackpot');
    const second = await face();
    say('player 2 starts at the sign', second === 'Celebrity Bluff', second);
    await screen.screenshot({ path: `${out}/2-player-2.png` });
    await openScene(phone, 'Top 10 game');
    await phone.waitForTimeout(900);
    await phone.getByRole('button', { name: 'Undo', exact: true }).click();
    await phone.waitForTimeout(700);
    say('undo works after visiting another scene', await phone.locator('#live').getByRole('button', { name: /^BLUFF/ }).count() === 1);
    await phone.screenshot({ path: `${out}/3-undo.png` });
  });
} catch (error) {
  say(error.message.split('\n')[0], false);
} finally {
  server.kill();
  rmSync(data, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
