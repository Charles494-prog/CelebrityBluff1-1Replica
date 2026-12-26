import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createReport, pause, withShow } from './guided.mjs';

const root = resolve(import.meta.dirname, '..');
const part = process.argv[3] ?? 'names';
const { say, end } = createReport();
const shots = `${root}/.verify/2026-12-26-publish-check/fixed`;
mkdirSync(shots, { recursive: true });

await withShow({ folder: process.argv[2] ?? `${root}/dist`, port: part === 'names' ? 5231 : 5232, args: ['--enable-unsafe-swiftshader'] }, async ({ phone, problems }) => {
  const host = await phone({ shots });
  const { page } = host;
  if (part === 'names') {
  await host.at('start');
  await host.main();
  await page.locator('.names input').first().waitFor();
  const names = () => page.locator('.names input').evaluateAll((all) => all.map(({ value }) => value).join('|'));
  const count = await page.locator('.names input').count();
  await page.locator('.names input').first().fill('Agila');
  await page.getByRole('button', { name: 'Add a team' }).tap();
  await pause(1_500);
  say('one tap after typing adds a team and keeps the name', (await names()).startsWith('Agila|') && await page.locator('.names input').count() === count + 1, await names());
  await page.locator('.names input').nth(0).fill('Lawin');
  await page.locator('.names input').nth(1).fill('Tigre');
  await host.shot('names');
  await page.locator('#act .go').tap();
  await page.locator('.names input').first().waitFor({ state: 'detached' });
  await pause(1_500);
  say('one tap after typing two names goes on', !(await page.locator('.names input').count()), await host.title());
  await host.sheet('Scores');
  const kept = (await page.locator('#sheet-body').innerText()).replace(/\s+/g, ' ');
  say('both names are kept', /Lawin.*Tigre/i.test(kept), kept.slice(0, 120));
  } else {
  await host.jump('Final Four game');
  await host.at('topics');
  await page.locator('#body .pick').first().click();
  await host.main();
  await host.at('four-question');
  await host.main();
  await host.at('four-intro');
  while (await host.key() === 'four-intro') { await host.main(); await pause(900); }
  await host.at('four-pick');
  const rows = page.locator('#body .pick');
  for (let i = 0; i < await rows.count(); i += 1) {
    if (await rows.nth(i).locator('[aria-label="FACT"]').count()) { await pause(900); await rows.nth(i).click(); await pause(900); }
  }
  await host.press('Start revealing now');
  await host.at('four-reveal');
  while (await host.key() === 'four-reveal') { await host.main(); await pause(900); }
  await host.at('four-end');
  await host.press('Final question right away');
  await host.at('bonus-pick');
  await host.press('Reveal without an answer');
  await host.at('four-reveal');
  while (await host.key() === 'four-reveal') { await host.main(); await pause(900); }
  await host.at('bonus-end');
  say('no answer is called no answer', await host.title() === 'They gave no final answer', await host.title());
  await host.main();
  for (let i = 0; i < 14 && await host.key() !== 'won'; i += 1) { await pause(700); if (await host.key() === 'won') break; await host.main(); }
  await host.at('won');
  await host.shot('prize-without-answer');
  say('the prize appears, half', /400/.test(await host.title()), await host.title());
  }
  say('no errors', !problems.length, problems.join());
});
end();
