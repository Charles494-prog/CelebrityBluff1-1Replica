import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createReport, withShow } from './guided.mjs';

const root = resolve(import.meta.dirname, '..');
const out = `${root}/.verify/2026-12-26-guided-controller/prize-ladders`;
mkdirSync(out, { recursive: true });
const { say, end } = createReport();
const only = process.argv[3];

async function four({ screen, show, local }) {
  const phone = await local();
  const { press, at, main, pick } = phone;
  const picture = (name) => screen.screenshot({ path: `${out}/${name}.png` });
  await phone.jump('Final Four game');
  await show.getByText('TURUAN MO KO').waitFor();
  await at('topics');
  await pick('TURUAN');
  await press('Show the question');
  await main();
  await at('four-intro');
  for (let i = 0; i < 6; i += 1) await main();
  await at('four-pick');
  for (const name of ['How to Draw', 'How to lose weight', 'How to tie a tie', 'How to find love']) await pick(name);
  await at('four-opinions');
  await press('Start revealing now');
  await at('four-reveal');
  await phone.jump('Jackpot');
  await show.getByRole('img', { name: 'Celebrity Bluff' }).waitFor();
  await phone.sheet('Timer');
  await phone.page.locator('#sheet-body').getByRole('button', { name: /^Start \d+ s/ }).click();
  await screen.locator('#timer:not([hidden])').waitFor();
  await phone.close();
  await phone.page.screenshot({ path: `${out}/20-phone-timer-on-top.png` });
  say('the running timer is on the step', /seconds left/.test(await phone.text()));
  await main();
  await screen.waitForTimeout(1_100);
  await picture('21-rays-a');
  await screen.waitForTimeout(1_500);
  await picture('22-rays-b');
  await press('Show the Final Four prizes');
  await press('Light up P200 (1 correct)');
  await press('Light up P400 (2 correct)');
  await screen.waitForTimeout(1_500);
  await picture('23-final-four-prizes');
  await press('Show what they won: P400 (2 correct)');
  await show.getByRole('img', { name: 'YOU WON P400' }).waitFor();
  say('2 correct in Final Four was counted by itself and shows P400', true);
  await screen.waitForTimeout(2_500);
  await picture('24-you-won-400');
  await phone.sheet('Restart all games');
  await phone.page.screenshot({ path: `${out}/25-phone-restart-all.png` });
  say('restart all asks first', await show.getByRole('img', { name: 'YOU WON P400' }).isVisible());
  await phone.yes();
  await at('welcome');
  say('restart all removes the timer', await screen.locator('#timer').isHidden());
  await phone.jump('Jackpot');
  await show.getByRole('img', { name: 'Celebrity Bluff' }).waitFor();
  say('the Jackpot starts at the sign again', true);
  await phone.jump('Final Four game');
  await show.getByText('TURUAN MO KO').waitFor();
  say('Final Four starts from the topics again', await show.locator('.used, .picked').count() === 0);
}

async function ten({ screen, show, local }) {
  const phone = await local();
  const { press, at, main } = phone;
  const { page } = phone;
  const picture = (name) => screen.screenshot({ path: `${out}/${name}.png` });
  const save = () => page.getByRole('button', { name: 'Save', exact: true }).click();
  await phone.sheet('Questions and prizes');
  await page.locator('#setup').getByRole('button', { name: 'Jackpot', exact: true }).click();
  await page.getByRole('textbox', { name: 'Overall prize' }).fill('');
  await save();
  say('an empty prize is explained', await page.getByText('Write a number from 1 to 999,999.').isVisible());
  await page.screenshot({ path: `${out}/29-phone-empty-prize.png` });
  await page.getByRole('textbox', { name: 'Overall prize' }).fill('3000');
  say('the other amounts follow the prize', await page.getByRole('article', { name: 'Final Four prizes' }).getByLabel('4 correct').inputValue() === '1600');
  await page.screenshot({ path: `${out}/30-phone-prize-editor.png` });
  await save();
  await page.getByText('Everything is saved').waitFor();
  await phone.close();
  await phone.jump('Jackpot');
  await main();
  await at('prize');
  await press('Show the Final Four prizes');
  for (const amount of ['400', '800', '1,200', '1,600']) await press(new RegExp(`^Light up P${amount} `));
  await at('away');
  say('the amounts follow the new prizes', /They leave with P1,600\./.test(await phone.labels()) && /Right: P3,000\. Wrong: only P800\./.test(await phone.labels()), await phone.labels());
  await page.screenshot({ path: `${out}/31-phone-leave-or-try.png` });
  await press(/^All the way/);
  await at('final');
  await screen.waitForTimeout(2_000);
  await picture('32-final-question');
  await press(/^Wrong/);
  await show.getByRole('img', { name: 'YOU WON P800' }).waitFor();
  say('a wrong final answer gives half', true);
  await press('Next player');
  await at('jackpot');
  await main();
  await at('prize');
  await press('Show the Top 10 prizes');
  for (let i = 1; i <= 6; i += 1) await press(new RegExp(`\\(${i} correct\\)$`));
  await screen.waitForTimeout(1_200);
  await picture('33-top-10-prizes');
}

for (const [name, work] of Object.entries({ four, ten }).filter(([part]) => !only || part === only)) {
  await withShow({ folder: process.argv[2] ?? `${root}/dist`, port: 5219, args: ['--enable-unsafe-swiftshader'] }, async (tools) => {
    await work(tools);
    say(`no errors in ${name}`, !tools.problems.length, tools.problems.join(' | '));
  });
}
end();
