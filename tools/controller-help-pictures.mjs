import { mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import qrcode from 'qrcode-generator';
import { asHost, pause, withShow } from './guided.mjs';

const root = resolve(import.meta.dirname, '..');
const folder = process.argv[2];
if (!folder) {
  console.error('Use: node tools/controller-help-pictures.mjs <build of the public copy>');
  process.exit(2);
}
const out = `${root}/docs/controller-help`;
const NAMES = ['Team Araw', 'Team Buwan', 'Team Bituin'];
const PHONE = { viewport: { width: 390, height: 760 }, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel) AppleWebKit/537.36 Chrome/140 Mobile Safari/537.36' };

const example = qrcode(0, 'M');
example.addData('This is only a picture. Scan the code on your own screen.');
example.make();
const dots = Array.from({ length: example.getModuleCount() }, (_, row) => Array.from({ length: example.getModuleCount() }, (_, column) => example.isDark(row, column)));

const hideCodes = (page) => page.evaluate((modules) => {
  document.querySelectorAll('canvas').forEach((canvas) => {
    const size = 12;
    const edge = 4;
    canvas.width = (modules.length + edge * 2) * size;
    canvas.height = canvas.width;
    const pen = canvas.getContext('2d');
    pen.fillStyle = '#fff';
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.fillStyle = '#000';
    modules.forEach((line, row) => line.forEach((dark, column) => { if (dark) pen.fillRect((column + edge) * size, (row + edge) * size, size, size); }));
  });
  const words = [...document.querySelectorAll('section.code p')].find((line) => line.querySelector('b') && line.querySelector('strong'));
  if (words) {
    words.querySelector('b').textContent = '(the address on your phone)';
    words.querySelector('strong').textContent = 'ABCDEF';
  }
  const where = document.getElementById('where');
  if (where) where.textContent = '';
}, dots);

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

await withShow({ folder, port: 5243, args: ['--enable-unsafe-swiftshader'] }, async ({ browser, screen, link, player, problems }) => {
  const save = async (page, name) => {
    await hideCodes(page);
    const seen = await page.evaluate(() => document.body.innerText);
    if (/\b\d{1,3}(\.\d{1,3}){3}\b/.test(seen)) throw new Error(`The picture ${name} shows a network address`);
    await page.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 82 });
    console.log(name);
  };
  await save(screen, 'connect-screen');

  const context = await browser.newContext(PHONE);
  context.setDefaultTimeout(30_000);
  const page = await context.newPage();
  await page.goto(link());
  await page.locator('#desk:not([hidden])').waitFor();
  const host = asHost(page);
  const { at, main, press, pick, sheet, close } = host;
  const shot = async (name) => {
    await pause(500);
    await page.locator('#desk:not(.busy)').waitFor({ state: 'attached' });
    await page.evaluate(() => scrollTo(0, 0));
    await save(page, name);
  };
  const stepShot = async (key, name = key) => {
    await at(key, 30_000);
    await shot(name);
  };

  await stepShot('start');
  await main();
  await at('teams');
  for (const [i, name] of NAMES.entries()) {
    await page.getByLabel(`Name of team ${i + 1}`).fill(name);
    await page.getByLabel(`Name of team ${i + 1}`).press('Enter');
    await pause(800);
  }
  await stepShot('teams');
  await host.jump('Intro to Matira Matibay');
  await stepShot('matira-intro');
  await main();
  await stepShot('matira');
  await main();
  await stepShot('matira-read');
  await main();
  await stepShot('matira-out');
  await press('Enough students');
  await stepShot('matira-end');
  await main();
  await at('matira-teams');
  await main();
  await stepShot('welcome');
  await main();
  await stepShot('players');
  await main();
  await stepShot('bluffers');
  await main();
  await stepShot('show-jackpot');
  await main();
  await at('peek');
  await main();
  await at('ready');
  await main();
  await stepShot('fact-or-bluff-intro', 'round-1-intro');
  await main();
  await stepShot('squares');
  for (let i = 0; i < 3; i += 1) await main();
  await at('squares-shown');
  await main();

  const square = async (title, team, call, verdict, isShown) => {
    const see = async (key, name) => (isShown ? stepShot(key, name) : at(key, 30_000));
    await see('who');
    await press(NAMES[team]);
    await see('pick');
    await press(title);
    await at('card', 30_000);
    await press('Show the question');
    await see('question');
    await main();
    await see('answers');
    await press(verdict.test('Right') ? call : { FACT: 'BLUFF', BLUFF: 'FACT' }[call], true);
    await see('others');
    await main();
    await see('call');
    await press(call, true);
    await see('reveal');
    await main();
    await see('truth');
    await main();
    await see('judge');
    await press(verdict);
    await see('given');
    await main();
    await see('board');
    await main();
  };
  await square('SUPER TAGAL!', 0, 'FACT', /^Right/, true);
  await square('SUPER DAMI!', 1, 'BLUFF', /^Right/);
  await square('SUPER TAKOT!', 2, 'FACT', /^Wrong/);
  await stepShot('set-over');
  await main();
  for (let i = 0; i < 4; i += 1) await main();
  await square('BAKIT KA TUMATAWAG', 0, 'FACT', /^Right/);
  await square('BAKIT KA PINALITAN', 1, 'BLUFF', /^Right/);
  await square('BAKIT KA NAGKASAKIT', 2, 'FACT', /^Wrong/);
  await stepShot('out');
  await press(/^Eliminate/);
  await shot('out-sure');
  await host.yes();
  await at('round-1-end');
  await main();
  await at('word-war-intro', 30_000);
  await main();
  await stepShot('rules');
  await main();
  await at('clue');
  if (!/Kamay sa dibdib!/.test(await page.locator('#step').innerText())) throw new Error('The clue picture must show raised hands');
  await stepShot('clue');
  await main();
  await stepShot('hands');
  await main();
  await at('got', 30_000);
  await stepShot('got');
  await press(NAMES[0]);
  await stepShot('word-given');
  await main();
  await at('board', 30_000);
  await main();
  await stepShot('next-word');
  await host.undoPoints();
  await host.close();
  await host.restart();
  await at('rules');

  await page.locator('#body .seg').getByText('Phone buzzers').click();
  await at('connect');
  await shot('buzzers-connect');
  const address = await page.evaluate(() => new Promise((done) => {
    const source = new EventSource('/api/controller/events');
    source.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      if (message.type !== 'buzzer') return;
      source.close();
      done(message.buzzer.link);
    };
  }));
  const players = [];
  for (const name of NAMES.slice(0, 2)) {
    const one = await player({ address, height: 700 });
    if (!players.length) {
      await one.locator('#teams').getByText(name).waitFor();
      await save(one, 'player-choose');
    }
    await one.locator('#teams').getByText(name).click();
    await one.locator('#play:not([hidden])').waitFor();
    players.push(one);
  }
  await press('Next: explain the rules');
  await at('rules-buzz');
  await main();
  await at('clue');
  await main();
  await stepShot('buzz-open');
  await pause(1_500);
  await save(players[0], 'player-buzz');
  await players[0].locator('#buzz').tap();
  await at('buzz');
  await pause(700);
  await save(page, 'buzz');
  await press(/^Wrong/);
  await stepShot('buzz-next');
  await players[1].locator('#buzz').tap();
  await at('buzz');
  await press(/^Right/);
  await at('word-given');
  await main();
  await at('board', 30_000);
  await main();
  await at('next-word', 30_000);

  await sheet('Players’ buzzer code');
  await shot('buzzer-code');
  await page.locator('#sheet-body').getByRole('button', { name: 'Raise hands instead' }).click();
  await page.locator('#step:not([hidden])').waitFor();
  await at('next-word');
  for (let i = 0; i < 3 && await host.key() !== 'winner'; i += 1) {
    await main();
    await at('clue');
    await main();
    await at('hands');
    await main();
    await at('got', 30_000);
    await press(NAMES[0]);
    await at('word-given');
    await main();
    await at('board', 30_000);
    await main();
    await page.locator('#step[data-step="next-word"], #step[data-step="winner"]').waitFor({ state: 'attached', timeout: 30_000 });
  }
  await stepShot('winner');
  await main();
  await stepShot('choose');

  await press('Final Four');
  await at('final-four-intro', 30_000);
  await main();
  await at('topics', 30_000);
  await pick('GUSTO KO DYAN');
  await page.locator('#act').getByText('Show the question').waitFor();
  await stepShot('topics');
  await main();
  await at('four-question');
  await main();
  await stepShot('four-intro');
  for (let i = 0; i < 6; i += 1) await main();
  await stepShot('four-pick');
  for (const name of ['IT Specialist', 'Copywriter', 'Call Center Agent', 'Fastfood Worker']) await pick(name);
  await stepShot('four-opinions');
  await main();
  await stepShot('four-last');
  await press('Start revealing');
  for (let i = 0; i < 5; i += 1) {
    await at('four-reveal');
    if (i === 3) await shot('four-reveal');
    await main();
    await pause(700);
  }
  await at('four-end', 30_000);
  await main();
  await stepShot('jackpot');
  await main();
  await at('prize');
  await main();
  await stepShot('ladder');
  await press('Light up all');
  await stepShot('away');
  await press(/^All the way/);
  await stepShot('final');
  await main();
  await at('bonus-pick', 30_000);
  await pick('Call Center Agent');
  await stepShot('bonus-pick');
  await press('Start revealing');
  while (await host.key() !== 'bonus-end') {
    await at('four-reveal');
    await main();
    await pause(900);
  }
  await stepShot('bonus-end');
  await main();
  await at('final-known', 30_000);
  await main();
  await stepShot('won');
  await main();
  await stepShot('end');

  await press('Top 10 again');
  await stepShot('ten-start');
  await main();
  await stepShot('ten');
  for (let i = 0; i < 10; i += 1) {
    await press(i % 2 === 0 || i === 9 ? 'FACT' : 'BLUFF');
    await page.locator('#at').getByText(i < 9 ? `Statement ${i + 2} of 10` : '0 of 10').waitFor();
  }
  await stepShot('ten-review');
  await main();
  await stepShot('ten-open');
  for (let i = 0; i < 9; i += 1) {
    await main();
    await at('ten-review');
    await main();
    await at('ten-open');
  }
  await main();
  await stepShot('ten-end');

  await sheet();
  await shot('more');
  await close();
  for (const [name, label] of [['scores', 'Scores'], ['timer', 'Timer'], ['jump', 'Scenes'], ['questions', 'Questions and prizes']]) {
    await sheet(label);
    await pause(name === 'questions' ? 1_500 : 0);
    await shot(`sheet-${name}`);
    await close();
  }
  await sheet('Connect another phone', 'Show a code for another phone');
  await page.locator('canvas.code').waitFor();
  await shot('sheet-phones');
  await close();
  await sheet('Restart all games');
  await shot('restart-all');
  await page.locator('#ask-no').click();
  await close();
  await context.setOffline(true);
  await page.evaluate(() => dispatchEvent(new Event('offline')));
  await at('lost');
  await shot('lost');
  await context.setOffline(false);
  if (problems.length) throw new Error(problems.join(' | '));
});
