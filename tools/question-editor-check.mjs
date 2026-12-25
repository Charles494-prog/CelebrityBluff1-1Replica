import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { openScene, withBrowser } from './browser.mjs';

const root = resolve(import.meta.dirname, '..');
const out = `${root}/.verify/2026-12-25-simple-controller/editor`;
const data = mkdtempSync(join(tmpdir(), 'questions-'));
const site = 'http://127.0.0.1:5212';
const server = spawn('node', [`${root}/server/show.js`, '--port', '5212', '--no-open', '--questions', data, '--folder', resolve(process.argv[2] ?? `${root}/dist`)], { stdio: 'inherit' });
const say = (name, good, more = '') => console.log(good ? 'ok  ' : 'FAIL', name, more);

try {
  await new Promise((done) => setTimeout(done, 900));
  await withBrowser(async (browser) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const watch = (page, name) => {
      page.on('pageerror', (error) => console.log('ERROR', name, error.message));
      page.on('console', (line) => line.type() === 'error' && console.log('ERROR', name, line.text()));
    };
    const screen = await context.newPage();
    watch(screen, 'screen');
    await screen.goto(`${site}/show.html`);
    await screen.getByRole('button', { name: 'Start the show' }).click();
    const desk = await context.newPage();
    context.setDefaultTimeout(15000);
    watch(desk, 'controller');
    await desk.setViewportSize({ width: 1280, height: 900 });
    await desk.goto(`${site}/controller.html`);
    const press = async (name) => { await desk.getByRole('button', { name }).first().click(); await desk.waitForTimeout(700); await desk.locator('#desk:not(.busy)').waitFor(); };
    const shot = (page, name) => page.screenshot({ path: `${out}/${name}.png` });
    const show = screen.frameLocator('#frame');

    await openScene(desk, 'Celebrity Bluff screen');
    await screen.waitForTimeout(3500);
    await shot(screen, '01-screen-celebrity-bluff');
    await openScene(desk, 'Intro to Round 1');
    await screen.waitForTimeout(2500);
    await shot(desk, '02-controller-screens');
    await openScene(desk, 'Round 1 game'); await desk.waitForTimeout(650);
    await screen.waitForTimeout(2500);

    await press('Questions');
    await desk.getByLabel('Title').first().waitFor();
    await shot(desk, '03-controller-questions');
    await desk.getByLabel('Title').first().fill('SUPER BAGAL NA TRAFFIC SA EDSA!');
    await desk.getByLabel('Points').first().fill('50');
    await desk.locator('.form textarea').first().fill('Fact o bluff: ito ay isang <b>bagong</b> tanong?');
    const [chooser] = await Promise.all([desk.waitForEvent('filechooser'), desk.getByRole('button', { name: 'Change picture' }).first().click()]);
    await chooser.setFiles(`${root}/reference/pptx/media/image27.jpeg`);
    await desk.waitForTimeout(900);
    await shot(desk, '04-controller-changed');
    await press('Save');
    say('saved', (await desk.locator('#note').textContent()).startsWith('Saved'));

    await press('Show');
    await press(/Show SUPER BAGAL/);
    await screen.waitForTimeout(700);
    await shot(screen, '05-screen-new-card');
    for (const name of [/Show SUPER DAMI/, /Show SUPER TAKOT/, /Let the players/]) await press(name);
    await shot(desk, '06-controller-cards');
    await press(/Open SUPER BAGAL/);
    await screen.waitForTimeout(900);
    await shot(screen, '07-screen-new-wide-card');
    await press('Show the question');
    await shot(screen, '08-screen-question');
    say('question is plain text', (await show.locator('.question').textContent()).includes('<b>bagong</b>'));
    say('no FACT or BLUFF on the audience screen', await show.locator('button').count() === 0);
    await shot(desk, '09-controller-fact-bluff');
    await press('Show BLUFF');
    await shot(screen, '10-screen-bluff');
    await press('Show the correct answer');
    await screen.waitForTimeout(2500);
    await shot(screen, '11-screen-answer');

    await press('Questions');
    await press('+ Add a set');
    await press('Save');
    await desk.waitForTimeout(300);
    await shot(desk, '12-controller-missing');
    say('unfinished questions are not saved', (await desk.locator('#note').textContent()).startsWith('Not saved'));
    await desk.reload();
    await desk.waitForTimeout(900);
    await press('Questions');
    say('unsaved work is still there after a refresh', await desk.getByRole('button', { name: 'Set 3', exact: true }).count() === 1);
    await press('Set 3');
    await press('Remove set 3');
    await press('Press again to remove set 3');
    await press('Put back the PowerPoint');
    await press('Press again to put them back');
    await press('Save');
    say('PowerPoint questions are back', await desk.getByLabel('Title').first().inputValue() === 'SUPER TAGAL!');

    await press('Word War');
    await shot(desk, '15-controller-word-war');
    await desk.getByLabel('Clue', { exact: true }).fill('MAHABANG CLUE NA MAY MARAMING LETRA TALAGA');
    await desk.getByLabel('Correct word', { exact: true }).fill('bagong salita ng laro');
    await desk.getByLabel('Mix 1', { exact: true }).click();
    await desk.waitForTimeout(200);
    say('letters are mixed by themselves', /^[A-Z ]{21}$/.test(await desk.getByLabel('Mix 1', { exact: true }).inputValue()), await desk.getByLabel('Mix 1', { exact: true }).inputValue());
    await shot(desk, '16-controller-new-word');
    await press('+ Add a word');
    await press('Save');
    await shot(desk, '17-controller-word-missing');
    await press('Remove word 6');
    await press('Press again to remove word 6');
    await press('Save');
    await openScene(desk, 'Round 2 game'); await desk.waitForTimeout(650);
    await screen.waitForTimeout(2500);
    await press('Show clue 1');
    await screen.waitForTimeout(600);
    await shot(screen, '18-screen-new-clue');
    await press('Show the scrambled letters');
    await press('Pause shuffling');
    await screen.waitForTimeout(1200);
    await shot(screen, '19-screen-new-letters');
    await press('Stop and show the answer');
    await screen.waitForTimeout(700);
    say('Word War shows the new answer', await show.locator('.war-letters').getAttribute('aria-label') === 'BAGONG SALITA NG LARO');
    await shot(screen, '20-screen-new-answer');

    await openScene(desk, 'Final Four game'); await desk.waitForTimeout(650);
    await screen.waitForTimeout(2500);
    await press('Questions');
    await press(/^Final Four$/);
    await desk.getByLabel('Name of the topic').fill('BAGONG TOPIC');
    await desk.locator('.form textarea').first().fill('Alin sa mga ito ang tama?');
    await desk.getByLabel('Choice 1', { exact: true }).first().fill('Bagong sagot');
    await desk.getByRole('button', { name: 'BLUFF', exact: true }).first().click();
    await shot(desk, '21-controller-final-four');
    await press('Save');
    await screen.waitForTimeout(500);
    say('Final Four changes while it is open', await show.locator('.topic').first().textContent() === 'BAGONG TOPIC');
    await press('Show');
    await press('Topic: BAGONG TOPIC');
    await press('Show the question');
    await press('Introduce the choices');
    for (let i = 0; i < 5; i += 1) await press('Next choice');
    await press('Show all six choices');
    await press('Done picking');
    await press('Reveal: Bagong sagot');
    await screen.waitForTimeout(700);
    say('the new choice is a BLUFF', await show.locator('.stamp').textContent() === 'BLUFF');
    await shot(screen, '22-screen-final-four');
    await press('Questions');

    await desk.setViewportSize({ width: 390, height: 844 });
    await desk.evaluate(() => scrollTo(0, 0));
    await desk.waitForTimeout(300);
    await shot(desk, '13-phone-questions');
    say('phone: nothing is wider than the screen', await desk.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await desk.getByRole('button', { name: 'Show' }).click();
    await shot(desk, '14-phone-screens');
    await desk.locator('#tabs').getByRole('button', { name: 'Questions' }).click();
    for (const [game, name] of [['Word War', '23-phone-word-war'], ['Final Four', '24-phone-final-four']]) {
      await desk.getByRole('button', { name: game, exact: true }).click();
      await desk.waitForTimeout(400);
      await desk.evaluate(() => scrollTo(0, 260));
      await shot(desk, name);
      say(`phone: ${game} fits`, await desk.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
  }, ['--enable-gpu', '--use-angle=gl-egl', '--ignore-gpu-blocklist']);
} finally {
  server.kill();
  rmSync(data, { recursive: true, force: true });
}
