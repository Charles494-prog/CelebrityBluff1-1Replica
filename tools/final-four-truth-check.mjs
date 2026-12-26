import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createReport, withShow } from './guided.mjs';

const root = resolve(import.meta.dirname, '..');
const out = `${root}/.verify/2026-12-26-guided-controller/final-four`;
mkdirSync(out, { recursive: true });
const { say, end } = createReport();

await withShow({ folder: process.argv[2] ?? `${root}/dist`, port: 5215, args: ['--enable-unsafe-swiftshader'] }, async ({ screen, show, local, problems }) => {
  const phone = await local();
  const { press, at, main, pick, page } = phone;
  const truths = (place) => page.locator(`${place} svg[aria-label="FACT"], ${place} svg[aria-label="BLUFF"]`).evaluateAll((list) => list.map((node) => node.getAttribute('aria-label')).join(' '));
  await phone.jump('Final Four game');
  await pick('TURUAN MO KO');
  await press('Show the question');
  await main();
  await at('four-intro');
  say('the answer of the choice on screen', await truths('.secret') === 'FACT', await truths('.secret'));
  for (let i = 0; i < 6; i += 1) await main();
  await at('four-pick');
  say('every choice has its truth', await truths('#body') === 'FACT BLUFF FACT BLUFF FACT FACT', await truths('#body'));
  await page.screenshot({ path: `${out}/pick.png` });
  for (const name of ['How to Draw', 'How to lose weight', 'How to Kiss', 'How to tie a tie']) await pick(name);
  await at('four-opinions');
  await press('Start revealing now');
  await at('four-reveal');
  const rows = (await page.locator('#body .reveal button').allInnerTexts()).map((text) => text.replace(/\s+/g, ' '));
  say('four picked, two not picked', rows.length === 6 && rows.filter((text) => / Picked/.test(text)).length === 4 && rows.filter((text) => /Not picked/.test(text)).length === 2, rows.join('|'));
  await page.screenshot({ path: `${out}/reveal.png` });
  const audience = await show.locator('svg[aria-label="FACT"], svg[aria-label="BLUFF"]').count();
  say('the audience does not see the answers', audience === 0 && !/FACT|BLUFF/.test(await show.locator('body').innerText()));
  while (await phone.key() === 'four-reveal') {
    await main();
    await screen.waitForTimeout(350);
  }
  await at('four-end');
  say('three picks were right', /3/.test(await phone.title()), await phone.title());
  say('then the Jackpot, and no final question with 3 right', await phone.big() === 'Show the prize ladder' && !/final question/i.test(await phone.labels()), await phone.labels());
  say('no errors in any page', !problems.length, problems.join(' | '));
});
end();
