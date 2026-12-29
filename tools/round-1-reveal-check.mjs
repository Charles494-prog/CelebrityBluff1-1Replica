import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createReport, pause, withShow } from './guided.mjs';

const root = resolve(import.meta.dirname, '..');
const out = `${root}/.verify/2026-12-29-round-1`;
mkdirSync(out, { recursive: true });
const { say, end } = createReport();

await withShow({ folder: process.argv[2] ?? `${root}/dist`, port: 5321 }, async ({ local, screen, problems, state, player }) => {
  const host = await local();
  const { page, at, main, press } = host;
  let n = 0;
  const shot = async (name, both = false) => {
    await pause(both ? 1_600 : 350);
    n += 1;
    const file = `${out}/${String(n).padStart(2, '0')}-${name}`;
    await page.screenshot({ path: `${file}.png` });
    if (both) await screen.screenshot({ path: `${file}-screen.png` });
  };
  const call = (word) => page.locator(`#act .call.${word.toLowerCase()}`).click();
  const mark = (row, word) => page.getByRole('button', { name: `${row}: ${word}`, exact: true }).click();

  const square = async (title, team, first, said, isShown) => {
    await at('who');
    await press(`TEAM ${team}`);
    await at('pick');
    await press(title);
    await at('card');
    await main();
    await at('question');
    await main();
    await at('answers');
    if (isShown) await shot('answers');
    await call(first);
    await at('others');
    if (isShown) {
      say('marking the chosen Bluffer keeps the question on the big screen', (await state()).step === 'question');
      await mark('Second Bluffer', first === 'FACT' ? 'BLUFF' : 'FACT');
      await mark('Third Bluffer', 'BLUFF');
      await shot('others', true);
    }
    await main();
    await at('call');
    if (isShown) await shot('call');
    await call(said);
    await at('reveal');
    if (isShown) {
      say('the word of the team is not on the big screen yet', (await state()).step === 'question');
      await shot('reveal', true);
    }
    await main();
    await at('truth');
    if (isShown) {
      say('the board shows what the Bluffer told', (await state()).call === first);
      await shot('truth', true);
    }
    await main();
    await at('judge');
    if (isShown) await shot('judge', true);
    await main();
    await at('given');
    await press('Skip the Scoreboard');
  };

  await host.jump('Round 1 game');
  await at('squares');
  for (const [set, titles] of [['SUPER TAGAL!', 'SUPER DAMI!', 'SUPER TAKOT!'], ['BAKIT KA TUMATAWAG', 'BAKIT KA PINALITAN', 'BAKIT KA NAGKASAKIT']].entries()) {
    for (let i = 0; i < 4; i += 1) await main();
    for (const [i, title] of [...titles.entries()].reverse()) await square(title, i + 1, 'BLUFF', 'BLUFF', !set && i === 2);
    if (!set) {
      await at('set-over');
      await main();
      await at('squares');
    }
  }
  await at('out');
  await shot('tied');
  await main();
  await at('tie-ready');
  await shot('tie-ready', true);
  await main();
  await at('tie-open');
  await shot('tie-open', true);
  await page.getByRole('button', { name: 'TEAM 2 says: FACT', exact: true }).click();
  await at('tie-shown');
  say('a right answer stays', /TEAM 2 is right and stays/.test(await host.title()), await host.title());
  await shot('tie-right', true);
  await main();
  await at('tie-ready');

  await page.locator('#body').getByRole('button', { name: 'Phone buzzers' }).click();
  await page.locator('#body canvas').waitFor();
  await shot('tie-phones');
  const address = await page.evaluate(() => new Promise((done) => {
    const source = new EventSource('/api/controller/events');
    source.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      if (message.type !== 'buzzer' || !message.buzzer.link) return;
      source.close();
      done(message.buzzer.link);
    };
  }));
  const phones = [];
  for (const i of [0, 1, 2]) {
    const one = await player({ address });
    await one.locator('#teams button').nth(i).click();
    await one.locator('#play:not([hidden])').waitFor();
    phones.push(one);
  }
  const viewIs = (one, view) => one.locator(`#play[data-view="${view}"]`).waitFor();
  await page.locator('#act .go:enabled').waitFor();
  await main();
  await at('tie-open');
  await viewIs(phones[0], 'ready');
  await viewIs(phones[1], 'locked');
  say('the team that is safe cannot buzz', true);
  await pause(300);
  await phones[1].screenshot({ path: `${out}/buzzer-safe-team.png` });
  await phones[2].locator('#buzz').tap();
  await at('tie-buzz');
  await viewIs(phones[2], 'first');
  await shot('tie-buzz', true);
  await phones[2].screenshot({ path: `${out}/buzzer-first.png` });
  await call('FACT');
  await at('tie-shown');
  say('a wrong answer is out at once', /TEAM 3 is wrong and is out/.test(await host.title()), await host.title());
  await viewIs(phones[0], 'done');
  await phones[0].screenshot({ path: `${out}/buzzer-done.png` });
  await main();
  await at('out');
  say('the tie-breaker names the team that leaves', /TEAM 3 leaves/.test(await host.title()), await host.title());
  await shot('tie-out');
  await main();
  await host.yes();
  await at('round-1-end');
  say('two teams go on', /TEAM 1 and TEAM 2 go on/.test(await host.title()), await host.title());
  say('no errors in any page', !problems.length, problems.join(' | '));
});
end();
