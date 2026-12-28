import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createReport, withShow } from './guided.mjs';

const root = resolve(import.meta.dirname, '..');
const out = `${root}/.verify/2026-12-29-0.1.1/topics`;
mkdirSync(out, { recursive: true });
const { say, end } = createReport();

await withShow({ folder: process.argv[2] ?? `${root}/dist`, port: 5214 }, async ({ screen, show, local, problems }) => {
  const host = await local({ width: 390, height: 844 });
  const { page } = host;
  const sheet = page.locator('#setup');
  const tabs = sheet.locator('.sets button');
  const press = async (name, exact = false) => {
    await sheet.getByRole('button', { name, exact }).first().click();
    await page.waitForTimeout(350);
  };
  const shot = (one, name, fullPage = false) => one.screenshot({ path: `${out}/${name}.png`, fullPage });
  const inside = () => show.locator('.topics').evaluate((list) => {
    const boxes = [...list.querySelectorAll('.topic')].map((node) => node.getBoundingClientRect());
    const words = [...list.querySelectorAll('.topic')].every((node) => node.scrollWidth <= node.clientWidth + 1);
    const apart = boxes.every((a, i) => boxes.every((b, j) => i >= j || a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1));
    return words && apart && boxes.every(({ top, left, right, bottom }) => top >= 0 && left >= 0 && right <= innerWidth && bottom <= innerHeight);
  });
  const fill = async (name) => {
    await sheet.getByLabel('Name of the topic').fill(name);
    await sheet.getByLabel('Main question').fill(`Tanong ng ${name}?`);
    for (let i = 0; i < 4; i += 1) await sheet.locator('.answers.right input').nth(i).fill(`Tama ${i + 1}`);
    for (let i = 0; i < 2; i += 1) await sheet.locator('.answers.wrong input').nth(i).fill(`Mali ${i + 1}`);
    await press('Final question', true);
    await sheet.locator('.form textarea').first().fill('Huling tanong?');
    await sheet.locator('.one').nth(1).click();
    await press('Main question', true);
  };

  await host.jump('Final Four game');
  await host.sheet('Questions and prizes');
  await sheet.locator('textarea:visible').first().waitFor();
  await press('Final Four', true);
  say('the tabs show the topic names', (await tabs.first().textContent()) === 'TURUAN MO KO');
  await shot(page, '01-main', true);
  await press('Final question', true);
  await shot(page, '02-final', true);
  await press('Main question', true);

  await press('+ Add a topic');
  await press('Save', true);
  say('an empty topic is not saved, and it says why', /Not saved/.test(await page.locator('#note').textContent()), await page.locator('#note').textContent());
  await shot(page, '03-empty', true);
  await fill('IKAAPAT NA TOPIC');
  say('the tab follows the name', (await tabs.nth(3).textContent()) === 'IKAAPAT NA TOPIC');
  await press('Save', true);
  await page.waitForTimeout(500);
  say('4 topics on the big screen, all inside', await show.locator('.topic').count() === 4 && await inside());
  await shot(screen, '04-screen-4');
  for (const name of ['IKALIMANG TOPIC', 'MAHABANG PANGALAN NG TOPIC']) {
    await press('+ Add a topic');
    await fill(name);
  }
  say('6 topics is the most', await sheet.getByRole('button', { name: '+ Add a topic' }).count() === 0);
  await press('Save', true);
  await page.waitForTimeout(500);
  say('6 topics on the big screen, all inside', await show.locator('.topic').count() === 6 && await inside());
  await shot(screen, '05-screen-6');

  for (let left = 6; left > 1; left -= 1) {
    await tabs.first().click();
    await press('Remove topic 1');
    await page.waitForTimeout(250);
    await press('Press again to remove topic 1');
    if (left === 6 || left === 2) {
      await press('Save', true);
      await page.waitForTimeout(600);
      say(`${left - 1} topics on the big screen, all inside`, await show.locator('.topic').count() === left - 1 && await inside());
      await shot(screen, `06-screen-${left - 1}`);
    }
  }
  say('the last topic cannot be removed', await sheet.getByRole('button', { name: /^Remove topic/ }).count() === 0);
  await press('Put back the PowerPoint');
  await page.waitForTimeout(250);
  await press('Press again to put them back');
  await press('Save', true);
  await page.waitForTimeout(500);
  say('the PowerPoint topics can come back', await show.locator('.topic').count() === 3);

  await press('Word War', true);
  const mix = sheet.getByLabel(/^Mix 1/).first();
  const word = await mix.inputValue();
  await mix.fill(`${word}N`);
  say('an extra N says +N', (await sheet.textContent()).includes('+N (extra, take out)'));
  await mix.fill(word.slice(0, -1));
  say('a missing letter is named', (await sheet.textContent()).includes(`−${word.at(-1)} (missing, add)`), word.at(-1));
  await mix.scrollIntoViewIfNeeded();
  await shot(page, '07-letters');
  say('no errors in any page', !problems.length, problems.join(' | '));
});
end();
