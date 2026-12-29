import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createReport, pause, withShow } from './guided.mjs';

const root = resolve(import.meta.dirname, '..');
const out = `${root}/.verify/2026-12-29-hands-only`;
mkdirSync(out, { recursive: true });
const { say, end } = createReport();

await withShow({ folder: process.argv[2] ?? `${root}/dist`, port: 5298 }, async ({ local, problems }) => {
  const host = await local();
  const { page, at, main, press } = host;
  const shot = async (name) => { await pause(400); await page.screenshot({ path: `${out}/${name}.png` }); };
  const canGoOn = () => page.locator('#act .go:enabled').count();
  const asksToScan = async () => /scan|connect the buzzers|waiting for/i.test(await host.text());

  const playWord = async (word) => {
    await main();
    await at('clue');
    say(`word ${word}: the clue asks for no scan`, !await asksToScan());
    await main();
    await at('hands');
    say(`word ${word}: raised hands, no scan asked`, !await asksToScan() && await canGoOn() === 1);
    if (word === 1) await shot('2-raise-hands');
    await main();
    await at('got');
    await press(/^TEAM 1/);
    await at('word-given');
    say(`word ${word}: the points are given`, /TEAM 1 gets/.test(await host.title()), await host.title());
  };

  await host.jump('Round 2 game');
  await at('rules');
  say('raise hands is on from the start', await page.locator('#body').getByRole('button', { name: 'Raise hands' }).getAttribute('aria-pressed') === 'true');
  say('the first step can go on without any student phone', await canGoOn() === 1 && !await asksToScan());
  await shot('1-rules');
  await playWord(1);
  await press('Skip the Scoreboard');
  await at('next-word');
  await playWord(2);

  await host.restartAll();
  await host.jump('Round 2 game');
  await at('rules');
  await page.locator('#body').getByRole('button', { name: 'Phone buzzers' }).click();
  await at('connect');
  await shot('3-phone-buzzers-by-mistake');
  await press('Raise hands instead');
  await at('rules');
  say('from phone buzzers, one tap goes back to raised hands without a scan', await canGoOn() === 1 && !await asksToScan());
  await playWord(1);
  say('no errors in any page', !problems.length, problems.join(' | '));
});
end();
