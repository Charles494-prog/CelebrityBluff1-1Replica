import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { WORDS } from '../src/game/round-2-game-data.js';
import { PAGES } from '../src/show/pages.js';
import { createReport, withShow } from './guided.mjs';

const root = resolve(import.meta.dirname, '..');
const out = `${root}/.verify/2026-12-26-guided-controller/show-switch`;
mkdirSync(out, { recursive: true });
const { say, end } = createReport();

await withShow({ folder: process.argv[2] ?? `${root}/dist`, port: 5213, args: ['--enable-unsafe-swiftshader'] }, async ({ home, screen, show, local, problems }) => {
  const host = await local();
  const phone = host.page;
  const sheet = phone.locator('#sheet-body');
  const button = (name) => sheet.getByRole('button', { name, exact: true });
  const meter = await home.newPage();
  const light = (pictures) => meter.evaluate(async (list) => {
    const pen = new OffscreenCanvas(64, 36).getContext('2d', { willReadFrequently: true });
    const answers = [];
    for (const picture of list) {
      const image = await createImageBitmap(await (await fetch(`data:image/jpeg;base64,${picture}`)).blob());
      pen.drawImage(image, 0, 0, 64, 36);
      const { data: dots } = pen.getImageData(0, 0, 64, 36);
      let sum = 0;
      for (let i = 0; i < dots.length; i += 4) sum += dots[i] + dots[i + 1] + dots[i + 2];
      answers.push(Math.round(sum / (64 * 36 * 3)));
    }
    return answers;
  }, pictures);
  const client = await home.newCDPSession(screen);
  let film = [];
  client.on('Page.screencastFrame', ({ data: picture, sessionId }) => {
    film.push(picture);
    client.send('Page.screencastFrameAck', { sessionId });
  });
  for (const { id, label, file } of PAGES) {
    film = [];
    await client.send('Page.startScreencast', { format: 'jpeg', quality: 60, maxWidth: 640 });
    await host.jump(label);
    await screen.locator(`#frame[src^="/${file}"]`).waitFor({ timeout: 15_000 });
    await screen.waitForTimeout(1_500);
    await client.send('Page.stopScreencast');
    await host.sheet('Go to another part');
    say(`${label} is marked as the part that is open`, await sheet.locator('[aria-current]').innerText() === label);
    await host.close();
    const levels = await light(film);
    const darkest = Math.min(...levels);
    writeFileSync(`${out}/darkest-${id}.jpg`, Buffer.from(film[levels.indexOf(darkest)], 'base64'));
    say(label, darkest >= 8, `darkest frame ${darkest}/255, all ${levels.filter((_, i) => i % Math.ceil(levels.length / 14) === 0).join(' ')}`);
    await phone.screenshot({ path: `${out}/phone-${id}.png` });
  }
  await screen.waitForTimeout(700);
  await host.sheet('Scores');
  await phone.screenshot({ path: `${out}/phone-scorer.png` });
  await button('2,000').click();
  await button('Add 2,000 to TEAM 1').click();
  await phone.waitForTimeout(600);
  await button('Other').click();
  await phone.getByLabel('Another number of points').fill('abc');
  await phone.getByLabel('Another number of points').press('Enter');
  say('a wrong number of points is explained', /whole number from 1 to 1,000,000/.test(await phone.locator('#note').textContent()), await phone.locator('#note').textContent());
  await phone.getByLabel('Another number of points').fill('12,500');
  await phone.getByLabel('Another number of points').press('Enter');
  await button('Add 12,500 to TEAM 2').click();
  await phone.waitForTimeout(600);
  await button('Edit teams').click();
  await button('Add a team').click();
  await phone.waitForTimeout(700);
  const last = sheet.locator('input').last();
  await last.fill('BIDA');
  await last.press('Enter');
  await phone.waitForTimeout(700);
  await phone.screenshot({ path: `${out}/phone-edit-teams.png` });
  const words = (await show.locator('.teams').innerText()).replace(/\s+/g, ' ');
  say('points and teams come from the controller', ['2,000 POINTS', '12,500 POINTS', 'BIDA'].every((text) => words.includes(text)), words);
  say('no buttons on the scorer', await show.locator('button, input').count() === 0);
  await screen.screenshot({ path: `${out}/screen-scorer.png` });
  const teams = await show.locator('.team').count();
  await sheet.getByRole('button', { name: 'Remove BIDA' }).click();
  await phone.locator('#ask-no').click();
  say('removing a team asks first', await show.locator('.team').count() === teams);
  await sheet.getByRole('button', { name: 'Remove BIDA' }).click();
  await host.yes();
  await phone.waitForTimeout(700);
  say('a team can be removed', await show.locator('.team').count() === teams - 1);
  await host.close();
  say('one frame left', await screen.locator('iframe').count() === 1);
  for (const name of ['Round 1 game', 'Jackpot', 'Round 2 game']) {
    await host.sheet('Go to another part');
    await phone.locator('#sheet-body .jump').getByRole('button', { name, exact: true }).click();
    await phone.waitForTimeout(550);
  }
  await screen.locator('#frame[src^="/round-2-game"]').waitFor({ timeout: 20_000 });
  await screen.waitForTimeout(800);
  say('three quick presses end on the last one', (await screen.locator('iframe').count()) === 1 && (await screen.locator('#frame').getAttribute('src')).startsWith('/round-2-game'));
  await host.at('rules');
  await host.main();
  await host.at('clue');
  say('the controller shows the correct word', await phone.locator('.secret strong').textContent() === WORDS[0].answer);
  await host.main();
  await host.at('hands');
  await phone.waitForTimeout(700);
  await phone.screenshot({ path: `${out}/phone-correct-word.png` });
  say('the audience does not see it yet', !(await show.locator('body').innerText()).includes(WORDS[0].answer));
  await host.sheet('Questions and prizes');
  await phone.locator('#setup').getByLabel('Title').first().waitFor();
  await phone.screenshot({ path: `${out}/phone-questions.png` });
  await host.close();
  await phone.setViewportSize({ width: 1280, height: 900 });
  await host.jump('Round 1 game');
  await phone.waitForTimeout(1_200);
  await phone.screenshot({ path: `${out}/computer-round-1.png` });
  say('no errors in any page', !problems.length, problems.join(' | '));
});
end();
