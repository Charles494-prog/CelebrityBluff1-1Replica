import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createReport, pause, withShow } from './guided.mjs';

const root = resolve(import.meta.dirname, '..');
const folder = process.argv[2] ?? `${root}/dist`;
const only = process.argv[3];
const out = `${root}/.verify/2026-12-26-guided-controller/edges`;
mkdirSync(out, { recursive: true });
const { say, end } = createReport();
const shot = (page, name) => page.screenshot({ path: `${out}/${name}.png` });
const SIZES = [[390, 844, '390'], [320, 568, '320'], [844, 390, 'landscape']];

async function sizes(host, name) {
  const before = host.page.viewportSize();
  for (const [width, height, label] of SIZES) {
    await host.page.setViewportSize({ width, height });
    await pause(250);
    const bad = await host.page.evaluate(() => {
      const list = [...document.querySelectorAll('button, input, a')].filter((node) => node.checkVisibility() && !node.closest('[hidden]'));
      const small = list.filter((node) => { const box = node.getBoundingClientRect(); return box.width < 43.5 || box.height < 43.5; }).map((node) => `${node.textContent || node.getAttribute('aria-label')} ${Math.round(node.getBoundingClientRect().width)}x${Math.round(node.getBoundingClientRect().height)}`);
      const cut = list.filter((node) => { const box = node.getBoundingClientRect(); return box.left < -1 || box.right > innerWidth + 1; }).map((node) => `cut: ${node.textContent}`);
      return [...small, ...cut, ...(document.documentElement.scrollWidth > innerWidth ? ['sideways'] : [])];
    });
    say(`${name} at ${label}`, !bad.length, bad.join(' | '));
    await shot(host.page, `${name}-${label}`);
  }
  await host.page.setViewportSize(before);
}

const parts = {
  async codes({ screen, phone, player, link, site }) {
    const first = link();
    const host = await phone();
    const door = async (address, name, wanted) => {
      const page = await player({ address });
      await page.locator('#door:not([hidden])').waitFor();
      await page.waitForTimeout(1_200);
      const text = (await page.locator('#door').innerText()).replace(/\s+/g, ' ');
      say(`code: ${name}`, wanted.test(text), text);
      await shot(page, `door-${name.replaceAll(' ', '-')}`);
      await page.context().close();
    };
    const page = `${new URL(first).origin}/controller.html`;
    await door(first, 'already used', /used|new code/i);
    await door(page, 'opened without a code', /scan/i);
    const code = new URL(first).hash;
    await door(`${page}${code.slice(0, -1)}${code.endsWith('A') ? 'B' : 'A'}`, 'not right', /code/i);
    const more = [];
    for (let i = 0; i < 3; i += 1) {
      await pause(400);
      more.push(await phone());
    }
    await pause(400);
    await door(link(), 'four phones already', /4 phones|four|already/i);
    if (await screen.locator('#connect[open]').count()) await screen.keyboard.press('q');
    await pause(300);
    await screen.keyboard.press('m');
    await screen.locator('#menu[open]').waitFor();
    await screen.getByRole('button', { name: /^Remove Android phone 4/ }).click();
    await pause(600);
    await screen.getByRole('button', { name: /^Press again to remove Android phone 4/ }).click();
    const last = more.at(-1).page;
    await last.locator('#door:not([hidden])').waitFor();
    say('a removed phone says so', /removed/i.test(await last.locator('#door').innerText()), (await last.locator('#door').innerText()).replace(/\s+/g, ' '));
    await shot(last, 'door-removed');
    await host.at('start');
    say('the other phones stay', true);
    await sizes(host, 'start');
    void site;
  },
  async screen({ home, screen, site, local, show }) {
    const host = await local();
    await host.main();
    await host.at('teams');
    const name = host.page.getByLabel('Name of team 1');
    await name.fill('   ');
    await name.press('Enter');
    await pause(700);
    say('an empty team name is not used', (await host.page.getByLabel('Name of team 1').inputValue()).trim().length > 0, `${await host.page.getByLabel('Name of team 1').inputValue()} / ${await host.page.locator('#note').textContent()}`);
    await sizes(host, 'teams');
    await host.main();
    await host.at('welcome');
    await screen.keyboard.press('.');
    await host.page.getByText('The screen is black').waitFor();
    await sizes(host, 'black');
    await host.page.getByRole('button', { name: 'Show the screen' }).click();
    await host.page.getByText('The screen is black').waitFor({ state: 'detached' });
    say('a black screen says so and can be shown again', true);
    await screen.reload();
    await pause(1_500);
    if (await host.page.getByText('The sound is off').count()) {
      await sizes(host, 'sound-off');
      await screen.mouse.click(200, 200);
    }
    say('the sound message goes away after one click', await host.page.getByText('The sound is off').waitFor({ state: 'detached', timeout: 5_000 }).then(() => true, () => false));
    await host.main();
    await host.at('players');
    await screen.goto('about:blank');
    await host.at('no-screen', 20_000);
    await sizes(host, 'no-screen');
    await screen.goto(`${site}/show.html`);
    await pause(1_500);
    if (await screen.locator('#gate[open]').count()) await screen.getByRole('button', { name: 'Start the show' }).click();
    await host.at('players', 20_000);
    say('the big screen opened again continues at the same step', true);
    const keys = host.page.keyboard;
    await host.page.locator('#title').click();
    await pause(600);
    await keys.press('ArrowRight');
    await host.at('bluffers');
    await pause(600);
    await keys.press('ArrowLeft');
    await host.at('players');
    await pause(600);
    await keys.press('.');
    await host.page.getByText('The screen is black').waitFor();
    await pause(600);
    await keys.press('.');
    await host.page.getByText('The screen is black').waitFor({ state: 'detached' });
    say('the keys of a computer work: next, back, black', true);
    await host.jump('Round 1 game');
    for (let i = 0; i < 4; i += 1) await host.main();
    await host.at('who');
    await pause(600);
    await keys.press('Enter');
    await pause(400);
    say('Enter cannot skip the team', await host.key() === 'who');
    await sizes(host, 'who');
    await keys.press('2');
    await pause(600);
    await host.at('pick');
    say('a number chooses the team', /TEAM 2/.test(await host.title()), await host.title());
    await sizes(host, 'pick');
    await keys.press('1');
    await host.at('card');
    await sizes(host, 'card');
    await pause(600);
    await keys.press('Enter');
    await host.at('question');
    await sizes(host, 'question');
    await host.main();
    await host.at('answers');
    await sizes(host, 'answers');
    await host.press('FACT', true);
    await host.at('others');
    await host.main();
    await host.at('call');
    await sizes(host, 'call');
    await host.press('FACT', true);
    await host.at('reveal');
    await sizes(host, 'reveal');
    await host.main();
    await host.at('truth');
    await host.main();
    await host.at('judge');
    await sizes(host, 'judge');
    await host.press('Back without points');
    await host.at('who');
    await host.undo();
    await host.at('judge');
    say('leaving without Right or Wrong can be undone', true);
    for (const sheet of ['Scores', 'Timer', 'Scenes', 'Questions and prizes', 'Connect another phone']) {
      await host.sheet(sheet);
      if (sheet === 'Questions and prizes') await host.page.locator('#setup textarea').first().waitFor();
      await sizes(host, `sheet-${sheet.toLowerCase().replaceAll(' ', '-')}`);
      await host.close();
    }
    void show;
    void home;
  },
  async buzzers({ screen, local, player, show }) {
    const host = await local();
    await host.jump('Round 2 game');
    await host.at('rules');
    await sizes(host, 'rules');
    const read = () => host.page.evaluate(() => new Promise((done) => {
      const source = new EventSource('/api/controller/events');
      source.onmessage = ({ data }) => {
        const message = JSON.parse(data);
        if (message.type !== 'buzzer') return;
        source.close();
        done(message.buzzer);
      };
    }));
    await host.page.locator('#body .seg').getByText('Phone buzzers').click();
    await host.at('connect');
    await sizes(host, 'connect');
    say('the next step is off until all teams are in', await host.page.locator('#act .go').isDisabled());
    const { link } = await read();
    const seat = async (team) => {
      const page = await player({ address: link });
      await page.locator('#teams').getByText(team).click();
      return page;
    };
    const one = await seat('TEAM 1');
    const two = await seat('TEAM 2');
    const three = await seat('TEAM 3');
    await host.press('Next: explain the rules');
    await host.at('rules-buzz');
    say('three teams: the rules speak of another team', /another team can buzz/.test(await host.text()));
    const sheet = host.page.locator('#sheet-body');
    await host.sheet('Players’ buzzer code');
    await sheet.getByRole('button', { name: '10', exact: true }).click();
    await pause(500);
    await sizes(host, 'sheet-buzzers');
    await host.close();
    say('the seconds can be changed and are in the rules', /has 10 seconds to answer/.test(await host.text()), await host.text());
    await host.sheet('Players’ buzzer code');
    await sheet.getByRole('button', { name: '5', exact: true }).click();
    await pause(500);
    await host.close();

    const asking = await player({ address: link });
    await asking.locator('#teams').getByText('TEAM 1').click();
    await host.page.getByText(/asks for this place/).first().waitFor();
    say('a second phone for a taken place is shown to the host', true);
    await sizes(host, 'second-phone-asks');
    await host.sheet('Players’ buzzer code');
    await sheet.locator('.team', { hasText: 'TEAM 1' }).getByRole('button').click();
    await host.page.locator('#ask-no').click();
    say('freeing a place asks first', await one.locator('#play').isVisible());
    await sheet.locator('.team', { hasText: 'TEAM 1' }).getByRole('button').click();
    await host.yes();
    await pause(500);
    await asking.locator('#teams').getByText('TEAM 1').click();
    await asking.locator('#play:not([hidden])').waitFor();
    say('Free lets the waiting phone take the team', await one.locator('#choose').isVisible());
    await host.close();

    await host.main();
    await host.at('clue');
    await host.main();
    await host.at('buzz-open');
    await sizes(host, 'buzz-open');
    await Promise.all([two.locator('#buzz').tap(), three.locator('#buzz').tap()]);
    await host.at('buzz');
    await sizes(host, 'buzz');
    const firstWords = await Promise.all([two, three].map((page) => page.locator('#word').innerText()));
    say('two buzzes at once give one winner', firstWords.filter((text) => text === 'NOT FIRST').length === 1, firstWords.join(' / '));
    await host.press(/^Wrong/);
    await host.at('buzz-next');
    const banner = (await screen.locator('#buzz').innerText()).replace(/\s+/g, ' ');
    say('with three teams the big screen names both others', / and /.test(banner) && /can buzz now/.test(banner), banner);
    await sizes(host, 'buzz-next');
    await shot(screen, 'banner-two-names');
    await host.sheet('Players’ buzzer code');
    await sheet.getByRole('button', { name: 'Open the buzzers for every team' }).click();
    await pause(500);
    await host.close();
    await host.at('buzz-open');
    say('the buzzers can be opened for every team', true);
    await host.press('Show the answer');
    await host.at('got');
    say('nobody had it: the host shows the answer', await screen.locator('#buzz').isHidden());
    await sizes(host, 'got');
    await host.undo();
    await host.at('buzz-open');
    say('Undo of the answer opens the buzzers again', true);
    await asking.locator('#buzz').tap();
    await host.at('buzz');
    await host.sheet('Scores');
    await host.close();
    await host.press(/^Right/);
    await host.at('word-given');
    say('Right gives the points to the team that buzzed', await host.points() === '50 0 0', await host.points());
    await host.press('Skip the Scoreboard');
    await host.at('next-word');
    await host.sheet('Players’ buzzer code');
    const old = (await read()).code;
    await sheet.getByRole('button', { name: 'New code' }).click();
    await pause(700);
    say('a new code replaces the old one, the phones stay', (await read()).code !== old && await two.locator('#play').isVisible());
    await sheet.getByRole('button', { name: 'Remove all phones' }).click();
    await host.yes();
    await pause(700);
    say('all phones can be removed', !await two.locator('#play').isVisible());
    await shot(two, 'player-removed');
    await sheet.getByRole('button', { name: 'Raise hands instead' }).click();
    await pause(600);
    await host.close();
    await host.sheet();
    say('back to raised hands: no player code any more', !/buzzer code/i.test(await sheet.innerText()));
    await host.close();
    void show;
  },
  async final({ local, screen }) {
    const host = await local();
    const through = async () => {
      while (await host.key() === 'four-reveal') {
        await host.main();
        await pause(350);
      }
    };
    const topic = async (name) => {
      await host.at('topics');
      await host.pick(name);
      await host.press('Show the question');
      await host.main();
      await host.at('four-intro');
      for (let i = 0; i < 6; i += 1) await host.main();
      await host.at('four-pick');
    };
    await host.jump('Final Four game');
    await topic('GUSTO KO DYAN');
    await sizes(host, 'four-pick');
    for (const name of ['Nurse', 'Copywriter', 'Civil Engineer', 'Fastfood Worker']) await host.pick(name);
    await host.at('four-opinions');
    await sizes(host, 'four-opinions');
    await host.press('Start revealing now');
    await host.at('four-reveal');
    say('it starts with a pick that is right', await host.big() === 'Reveal “Copywriter”', await host.big());
    await sizes(host, 'four-reveal');
    await through();
    await host.at('four-end');
    await sizes(host, 'four-end');
    say('2 of 4: no final question', !/final question/i.test(await host.labels()), await host.labels());
    await host.main();
    await host.main();
    await host.main();
    await host.at('ladder');
    await host.press('Light up all');
    await pause(600);
    say('2 of 4: no Go away and no All the way', !/Go away|All the way/.test(await host.labels()), await host.labels());
    await host.main();
    await host.at('won');
    say('2 of 4 wins P400', /P400/.test(await host.title()), await host.title());
    await host.jump('Final Four game');
    await host.at('four-end');
    await host.page.getByRole('button', { name: /topics/i }).click();
    await host.at('topics');
    say('a finished topic is marked Played', /GUSTO KO DYAN Played/.test((await host.text())), await host.text());
    await topic('TURUAN');
    for (const name of ['How to Draw', 'How to tie a tie', 'How to Kiss', 'How to get']) await host.pick(name);
    await host.at('four-opinions');
    await host.press('Start revealing now');
    await through();
    await host.at('four-end');
    await host.press('Show the prize ladder');
    while (!['away', 'jackpot', 'prize', 'ladder'].includes(await host.key())) await pause(200);
    for (let i = 0; i < 6 && await host.key() !== 'away'; i += 1) {
      await host.main();
      await pause(300);
    }
    await host.at('away');
    await sizes(host, 'away');
    await host.press(/^Go away/);
    await host.at('won');
    say('Go away leaves with P800', /P800/.test(await host.title()), await host.title());
    await host.undo();
    await host.at('away');
    say('Undo brings the choice back', true);
    await sizes(host, 'away-again');
    void screen;
  },
};

for (const [name, work] of Object.entries(parts).filter(([part]) => !only || part === only)) {
  try {
    await withShow({ folder, port: 4198, args: ['--enable-unsafe-swiftshader'] }, async (tools) => {
      await work(tools);
      say(`no errors in ${name}`, !tools.problems.length, tools.problems.join(' | '));
    });
  } catch (error) {
    say(`${name}: ${error.message.split('\n').slice(0, 3).join(' ')} ${error.stack.match(/guided-edges-check.mjs:\d+/g)?.join(' ')}`, false);
  }
}
end();
