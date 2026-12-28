import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createReport, withShow } from './guided.mjs';

const root = resolve(import.meta.dirname, '..');
const out = `${root}/.verify/2026-12-26-guided-controller/next-player`;
mkdirSync(out, { recursive: true });
const { say, end } = createReport();
const only = process.argv[3];
const args = ['--enable-unsafe-swiftshader'];

const parts = {
  async cards({ local }) {
    const phone = await local();
    const { press, at, main, labels, points } = phone;
    await phone.jump('Intro to Round 1');
    await at('fact-or-bluff-intro');
    say('the intro leads to the game or back to the first screen', await labels() === 'Play again|Celebrity Bluff screen|Open Round 1', await labels());
    await phone.page.screenshot({ path: `${out}/4-after-intro.png` });
    await phone.jump('Round 1 game');
    for (let i = 0; i < 3; i += 1) await main();
    await at('squares-shown');
    await main();
    for (const [card, team, mark, words, wanted] of [['SUPER TAGAL!', 'TEAM 1', /^Right/, 'Right TEAM 1 gets 20', '20 0 0'], ['SUPER DAMI!', 'TEAM 2', /^Wrong/, 'Wrong The others get 10 each', '30 0 10']]) {
      await at('who');
      await press(team);
      await at('pick');
      await press(card);
      await at('card');
      await press('Show the question');
      await main();
      await main();
      await press('FACT');
      await at('truth');
      await main();
      await at('judge');
      say(`the button says ${words}`, (await labels()).includes(words), await labels());
      await phone.page.screenshot({ path: `${out}/5-points-${wanted.replaceAll(' ', '-')}.png` });
      await press(mark);
      await at('given');
      say(`points after ${words}`, await points() === wanted, await points());
      say('points cannot be given twice', await phone.page.locator('#act').getByRole('button', { name: /^(Right|Wrong)/ }).count() === 0);
      await press('Skip the Scoreboard');
    }
  },
  async war({ local, show, screen }) {
    const phone = await local();
    const { press, at, main, points } = phone;
    const word = async (winner) => {
      await main();
      await at('clue');
      await main();
      await at('hands');
      await main();
      await at('got');
      if (winner) await press(winner);
    };
    await phone.jump('Intro to Round 2');
    await press('Celebrity Bluff screen');
    await at('home');
    say('the Celebrity Bluff screen goes on to Round 2', await phone.big() === 'Open Word War', await phone.labels());
    await main();
    await at('rules');
    await word();
    await screen.waitForTimeout(5_500);
    say('the answer waits for the host', await phone.page.getByRole('button', { name: 'Nobody got it' }).count() === 1 && /BACHELOR/.test(await show.locator('.war-letters').innerText()));
    await phone.page.screenshot({ path: `${out}/7-who-got-it.png` });
    await screen.screenshot({ path: `${out}/7-answer-stays.png` });
    await press('TEAM 1');
    await at('word-given');
    await press('Skip the Scoreboard');
    await at('next-word');
    await word('TEAM 1');
    await at('word-given');
    await press('Skip the Scoreboard');
    await at('winner');
    say('it ends after word 2 when nobody can catch up', /TEAM 1 wins Word War/.test(await phone.title()), await phone.title());
    await phone.page.screenshot({ path: `${out}/8-ends-early.png` });
    await phone.undo();
    await phone.undo();
    await at('got');
    await press('TEAM 2');
    await at('word-given');
    say('undo lets the host choose again', await points() === '50 70 0', await points());
    await phone.score(async (sheet) => {
      await sheet.getByRole('button', { name: 'Other', exact: true }).click();
      await sheet.getByLabel('Another number of points').fill('20');
      await sheet.getByLabel('Another number of points').press('Enter');
      await sheet.getByRole('button', { name: 'Add 20 to TEAM 1' }).click();
      await screen.waitForTimeout(700);
    });
    await press('Skip the Scoreboard');
    await at('next-word');
    await word('Nobody got it');
    await at('word-given');
    await phone.page.screenshot({ path: `${out}/9-tie.png` });
    await press('Skip the Scoreboard');
    await at('next-word');
    say('a tie after word 3 goes to a backup word', /backup word decides/.test(await phone.title()), await phone.title());
    await word('TEAM 2');
    await at('word-given');
    await press('Skip the Scoreboard');
    await at('winner');
    say('the backup word decides', /TEAM 2 wins Word War/.test(await phone.title()), await phone.title());
    await main();
    await at('choose');
    await press('Final Four');
    await at('final-four-intro');
    say('points go back to 0 for Round 3', await points() === '0 0 0', await points());
  },
  async script({ local, show, screen }) {
    const phone = await local();
    const { press, at, main, pick } = phone;
    await phone.jump('Final Four game');
    await pick('TURUAN');
    await press('Show the question');
    await main();
    await at('four-intro');
    for (let i = 0; i < 6; i += 1) await main();
    await at('four-pick');
    for (const name of ['How to Draw', 'How to lose weight', 'How to tie a tie', 'How to get']) await pick(name);
    await at('four-opinions');
    await main();
    await at('four-last');
    const free = phone.page.locator('#body .pick:enabled:not([aria-pressed="true"])');
    say('no more than 4 picks', await free.count() === 0, String(await free.count()));
    await pick('How to lose weight');
    await pick('How to Kiss');
    await at('four-last');
    await screen.screenshot({ path: `${out}/10-change-with-timer.png` });
    await main();
    await at('four-reveal');
    const reveal = async () => {
      while (await phone.key() === 'four-reveal') {
        await main();
        await screen.waitForTimeout(350);
      }
    };
    await reveal();
    await at('four-end');
    say('4 right', /4 are right|All 4/.test(await phone.title()), await phone.title());
    await main();
    await at('jackpot');
    await main();
    await main();
    await at('ladder');
    await press('Light up all');
    await at('away');
    say('go away, or all the way', /Go away They leave with P800\.\|All the way/.test(await phone.labels()), await phone.labels());
    await phone.page.screenshot({ path: `${out}/12-choice.png` });
    await press(/^All the way/);
    await at('final');
    await main();
    await at('bonus-pick');
    await screen.waitForTimeout(560);
    await phone.page.locator('#body .pick').nth(3).click();
    await press('Start revealing');
    await reveal();
    await at('bonus-end');
    await main();
    await at('final-known');
    say('the Jackpot kept the place', /Show what they won They win P1,500/.test(await phone.labels()), await phone.labels());
    await main();
    await at('won');
    await screen.waitForTimeout(700);
    const face = await show.locator('canvas.jackpot').getAttribute('aria-label');
    say('all the way wins the jackpot', face === 'YOU WON P1,500', face);
  },
  async end({ local }) {
    const phone = await local();
    const { press, at, main } = phone;
    await phone.jump('Round 1 game');
    const squares = async () => {
      await at('squares');
      while (await phone.key() === 'squares') {
        await main();
        await phone.page.waitForTimeout(300);
      }
      await main();
      await at('who');
      while (await phone.key() === 'who') {
        await phone.page.waitForTimeout(560);
        await phone.page.locator('#act .pick:enabled').first().click();
        await at('pick');
        await phone.page.waitForTimeout(560);
        await phone.page.locator('#act .pick:enabled').first().click();
        await at('card');
        await press('Show the question');
        await main();
        await main();
        await press('FACT');
        await at('truth');
        await main();
        await press(/^Right/);
        await at('given');
        await press('Skip the Scoreboard');
        await phone.page.waitForTimeout(500);
      }
    };
    await squares();
    await at('set-over');
    await main();
    await squares();
    await at('out');
    const seen = await phone.labels();
    say('a tie lets the host choose, and Round 2 is next', seen === 'Nobody leaves: go to Word War|Celebrity Bluff screen|Eliminate TEAM 1…|Eliminate TEAM 2…|Eliminate TEAM 3…' || /Eliminate TEAM 1….*Eliminate TEAM 2….*Eliminate TEAM 3….*Word War.*Celebrity Bluff screen/.test(seen), seen);
    await phone.page.screenshot({ path: `${out}/6-end-of-round-1.png` });
    await press('Eliminate TEAM 3');
    await phone.yes();
    await at('round-1-end');
    let names = [];
    await phone.score(async (sheet) => { names = (await sheet.locator('.score > span').allInnerTexts()).map((text) => text.split('\n')[0]); });
    say('the team is gone from the scores', names.join() === 'TEAM 1,TEAM 2', names.join());
    say('nobody else can be eliminated', await phone.page.getByRole('button', { name: /^Eliminate/ }).count() === 0);
  },
  async player({ local, show, screen }) {
    const phone = await local();
    const { press, at, main } = phone;
    const face = async () => {
      await screen.waitForTimeout(700);
      return show.locator('canvas.jackpot').getAttribute('aria-label');
    };
    const answer = async (facts) => {
      await phone.jump('Top 10 game');
      await phone.restart();
      await at('ten-start');
      await press('Start without a timer');
      for (let i = 0; i < 10; i += 1) await press(i < facts ? 'FACT' : 'BLUFF');
      await at('ten-review');
    };
    await answer(10);
    await phone.jump('Jackpot');
    await main();
    await main();
    await at('ladder');
    await main();
    await press(/^Show what they won/);
    await at('won');
    const first = await face();
    say('player 1 sees a prize', /^YOU WON P/.test(first), first);
    await phone.page.screenshot({ path: `${out}/1-phone.png` });
    await answer(0);
    await phone.jump('Jackpot');
    const second = await face();
    say('player 2 starts at the sign', second === 'Celebrity Bluff', second);
    await screen.screenshot({ path: `${out}/2-player-2.png` });
    await phone.jump('Top 10 game');
    await at('ten-review');
    await phone.undo();
    await at('jackpot');
    await phone.undo();
    await at('ten-review');
    await phone.undo();
    await at('ten');
    say('undo works after visiting another scene', /Statement 10 of 10/.test(await phone.text()), await phone.text());
    await phone.page.screenshot({ path: `${out}/3-undo.png` });
  },
};

for (const [name, work] of Object.entries(parts).filter(([part]) => !only || part === only)) {
  try {
    await withShow({ folder: process.argv[2] ?? `${root}/dist`, port: 5227, args }, async (tools) => {
      await work(tools);
      say(`no errors in ${name}`, !tools.problems.length, tools.problems.join(' | '));
    });
  } catch (error) {
    say(`${name}: ${error.message.split('\n')[0]}`, false);
  }
}
end();
