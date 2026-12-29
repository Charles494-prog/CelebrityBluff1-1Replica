import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createReport, pause, withShow } from './guided.mjs';

const root = resolve(import.meta.dirname, '..');
const folder = process.argv[2] ?? `${root}/dist`;
const wanted = process.argv[3] ?? 'both';
const { say, end } = createReport();
const squeeze = (text) => text.replace(/\s+/g, ' ').trim();

async function play(isPhones) {
  const shots = `${root}/.verify/2026-12-26-guided-controller/${isPhones ? 'buzzers' : 'hands'}`;
  mkdirSync(shots, { recursive: true });
  await withShow({ folder, port: isPhones ? 4194 : 4195, args: ['--enable-unsafe-swiftshader'] }, async ({ screen, show, phone, player, problems, browser }) => {
    let host = await phone({ shots });
    let count = 0;
    const both = async (name) => {
      count += 1;
      const id = `${String(count).padStart(2, '0')}-${name}`;
      await host.shot(`${id}-phone`);
      await screen.screenshot({ path: `${shots}/${id}-screen.png` });
    };
    const board = async () => squeeze(await show.locator('.teams').innerText());
    const points = async () => {
      await host.sheet('Scores');
      const rows = await host.page.locator('#sheet-body .score > span').allInnerTexts();
      await host.close();
      return squeeze(rows.join(' '));
    };

    await host.at('start');
    say('the first step checks the show', /Big screen is open/.test(await host.text()));
    await both('start');
    await host.main();
    await host.at('teams');
    const names = isPhones ? ['Team Araw', 'Team Buwan', 'Team Bituin'] : ['TEAM 1', 'TEAM 2', 'TEAM 3'];
    if (isPhones) {
      for (const [i, name] of names.entries()) {
        await host.page.getByLabel(`Name of team ${i + 1}`).fill(name);
        await host.page.getByLabel(`Name of team ${i + 1}`).press('Enter');
        await pause(700);
      }
    }
    await both('teams');
    await screen.reload();
    await pause(1_500);
    if (await screen.locator('#gate[open]').count()) await screen.getByRole('button', { name: 'Start the show' }).click();
    await host.at('teams');
    say('a refresh before the show keeps the step', true);
    await host.main();
    await host.at('welcome');
    await both('welcome');
    await host.main();
    await host.at('players');
    say('the players are called by the typed name', (await host.text()).includes(`welcome ${names[0]}!`));

    const second = await phone({ width: 320, height: 568, address: await (async () => {
      await host.sheet('Connect another phone', 'Show a code for another phone');
      await host.page.locator('canvas.code').waitFor();
      const link = await host.page.evaluate(() => new Promise((done) => {
        const source = new EventSource('/api/controller/events');
        source.onmessage = ({ data }) => {
          const message = JSON.parse(data);
          if (message.connect?.link) {
            source.close();
            done(message.connect.link);
          }
        };
      }));
      await host.close();
      return link;
    })() });
    await second.at('players');
    say('a second phone comes in at the same step', true);
    await second.main();
    await host.at('bluffers');
    say('the first phone follows the second one', true);
    await host.undo();
    await second.at('players');
    say('Undo takes back a talk step on both phones', true);
    await host.main();
    await host.at('bluffers');
    await screen.reload();
    await pause(2_500);
    if (await screen.locator('#gate[open]').count()) await screen.getByRole('button', { name: 'Start the show' }).click();
    await host.at('bluffers');
    say('a refresh of the big screen keeps the talk step', true);
    await both('bluffers');
    await host.main();
    await host.at('show-jackpot');
    await both('show-jackpot');
    await host.main();
    await host.at('peek');
    await both('opening-jackpot');
    await host.main();
    await host.at('ready');
    say('after the introductions the jackpot shows, then Round 1', true);
    await host.main();
    await host.at('fact-or-bluff-intro');
    await both('round-1-intro');
    await host.main();
    await host.at('squares');
    for (let i = 0; i < 3; i += 1) await host.main();
    await host.at('squares-shown');
    await host.main();

    let turns = 0;
    const square = async (title, team, verdict) => {
      turns += 1;
      const isFirst = turns === 1;
      await host.at('who');
      if (isFirst) {
        say('no team is chosen for the host', !await host.page.locator('#act .pick[aria-pressed="true"]').count());
        say('the squares wait for a team', !await host.page.locator('#act .go').count() && !/SUPER/.test(await host.text()));
        await screen.locator('#frame').focus();
        await screen.keyboard.press('ArrowRight');
        await pause(400);
        await host.at('who');
        say('the keyboard of the big screen cannot skip the team', true);
        await both('who');
      }
      if (turns === 2) say('the team that played is off', await host.page.locator('#act .pick').filter({ hasText: names[0] }).isDisabled());
      await host.press(names[team]);
      await host.at('pick');
      if (isFirst) await both('pick');
      await host.press(title);
      await host.at('card');
      if (isFirst) await both('card');
      await host.press('Show the question');
      await host.at('question');
      if (isFirst) await both('question');
      await host.main();
      await host.at('answers');
      if (isFirst) await both('answers');
      const told = turns % 2 ? 'FACT' : 'BLUFF';
      const said = verdict === 'right' ? told : { FACT: 'BLUFF', BLUFF: 'FACT' }[told];
      await host.press(told, true);
      await host.at('others');
      if (isFirst) await both('others');
      await host.main();
      await host.at('call');
      if (isFirst) {
        await both('call');
        await second.at('call');
        await second.page.reload();
        await second.page.locator('#desk:not([hidden])').waitFor();
        await second.at('call');
        say('a refreshed phone comes back to the same talk step', true);
        await host.page.context().setOffline(true);
        await host.page.evaluate(() => dispatchEvent(new Event('offline')));
        await host.at('lost');
        say('a lost phone says so', /Not connected/.test(await host.text()));
        await host.shot('00-connection-lost');
        await host.page.context().setOffline(false);
        await host.at('call', 15_000);
        say('and comes back to the same step', true);
      }
      await host.press(said, true);
      await host.at('reveal');
      if (isFirst) await both('reveal');
      await host.main();
      await host.at('truth');
      if (isFirst) await both('truth');
      await host.main();
      await host.at('judge');
      if (isFirst) await both('judge');
      await host.press(verdict === 'right' ? /^Right/ : /^Wrong/);
      await host.at('given');
      if (isFirst) {
        await host.undo();
        await host.at('judge');
        await host.undo();
        await host.at('truth');
        await host.undo();
        await host.at('reveal');
        await host.undo();
        await host.at('call');
        await host.undo();
        await host.at('others');
        await host.undo();
        await host.at('answers');
        say('one Undo walks back over points, game and talk', true);
        await host.press(told, true);
        await host.at('others');
        await host.main();
        await host.at('call');
        await host.press(said, true);
        await host.at('reveal');
        await host.main();
        await host.at('truth');
        await host.main();
        await host.at('judge');
        await host.press(/^Right/);
        await host.at('given');
        await both('given');
      }
      await host.main();
      await host.at('board');
      if (isFirst) {
        await both('board');
        await host.undo();
        await host.at('given');
        say('Undo leads back from the Scoreboard', true);
        await host.main();
        await host.at('board');
      }
      await host.main();
    };
    await square('SUPER TAGAL!', 0, 'right');
    await host.at('who');
    await host.undo();
    await host.at('board');
    say('Undo of the way back opens the Scoreboard again, points kept', /20 POINTS/.test(await board()), await board());
    await host.main();
    await square('SUPER DAMI!', 1, 'right');
    await square('SUPER TAKOT!', 2, 'wrong');
    await host.at('set-over');
    say('the points of set 1', await points() === `${names[0]} 30 ${names[1]} 30 ${names[2]} 0`, await points());
    await host.main();
    for (let i = 0; i < 4; i += 1) await host.main();
    await square('BAKIT KA TUMATAWAG', 0, 'right');
    await square('BAKIT KA PINALITAN', 1, 'right');
    await square('BAKIT KA NAGKASAKIT', 2, 'wrong');
    await host.at('out');
    say('the last team is named', (await host.title()) === `${names[2]} has the least points`);
    await both('out');
    await host.press(/^Eliminate/);
    await host.shot('00-out-sure');
    await host.page.locator('#ask-no').click();
    await host.at('out');
    await host.press(/^Eliminate/);
    await host.yes();
    await host.at('round-1-end');
    await host.undo();
    await host.at('out');
    say('Undo brings the eliminated team back', true);
    await host.press(/^Eliminate/);
    await host.yes();
    await host.at('round-1-end');
    await host.main();
    await host.at('word-war-intro');
    await both('word-war-intro');
    await host.main();
    await host.at('rules');
    say('raised hands is the usual way', await host.page.locator('#body .seg [aria-pressed="true"]').innerText() === 'Raise hands');
    await host.sheet();
    say('no player code with raised hands', !/buzzer code/i.test(await host.page.locator('#sheet-body').innerText()) && !await host.page.locator('canvas').count());
    await host.close();
    await both('rules');

    const players = [];
    let link = null;
    if (isPhones) {
      await host.page.locator('#body .seg').getByText('Phone buzzers').click();
      await host.at('connect');
      await both('connect');
      const read = () => host.page.evaluate(() => new Promise((done) => {
        const source = new EventSource('/api/controller/events');
        source.onmessage = ({ data }) => {
          const message = JSON.parse(data);
          if (message.type !== 'buzzer') return;
          source.close();
          done(message.buzzer);
        };
      }));
      link = (await read()).link;
      say('no code on the big screen', !await screen.locator('#code:visible').count());
      for (const i of [0, 1]) {
        const one = await player({ address: link, width: i ? 320 : 390 });
        await one.locator('#teams').getByText(names[i]).click();
        await one.locator('#play:not([hidden])').waitFor();
        players.push(one);
        if (!i) {
          await pause(400);
          say('the next step waits for the second team', await host.page.locator('#act .go').innerText().then((text) => text.startsWith(`Waiting for ${names[1]}`)));
          await second.at('connect');
          await second.page.screenshot({ path: `${shots}/00-connect-320.png` });
        }
      }
      await host.press('Next: explain the rules');
      await host.at('rules-buzz');
      await both('rules-buzz');
    }
    const word = (page) => page.locator('#word').innerText();
    await host.main();
    await host.at('clue');
    await both('clue');
    await host.main();

    if (!isPhones) {
      await host.at('hands');
      await both('hands');
      await host.press('Pause the letters');
      await host.page.locator('#act').getByText('Move the letters').waitFor();
      await host.main();
      await host.at('got');
      await both('got');
      await host.press(names[0]);
    } else {
      const [one, two] = players;
      await host.at('buzz-open');
      await both('buzz-open');
      await one.locator('#buzz').tap();
      await host.at('buzz');
      await screen.locator('#buzz').getByText('buzzed first').waitFor();
      say('the first buzz is on the big screen with its name', squeeze(await screen.locator('#buzz').innerText()).startsWith(`${names[0]} buzzed first!`), squeeze(await screen.locator('#buzz').innerText()));
      say('the other team was not first', await word(two) === 'NOT FIRST', await word(two));
      await both('buzz');
      await pause(5_300);
      say('time is up on both, and nothing is decided', /Time is up/.test(await host.text()) && /Time is up/.test(await screen.locator('#buzz').innerText()) && await host.key() === 'buzz');
      await both('time-is-up');
      await host.press(/^Wrong/);
      await host.at('buzz-next');
      say('the big screen says who may buzz next', squeeze(await screen.locator('#buzz').innerText()) === `${names[1]} can buzz now!`, squeeze(await screen.locator('#buzz').innerText()));
      await both('buzz-next');
      await host.undo();
      await host.at('buzz');
      say('Undo gives the turn back after a wrong press on Wrong', true);
      await host.press(/^Wrong/);
      await host.at('buzz-next');
      await two.locator('#buzz').tap();
      await host.at('buzz');
      await host.press(/^Wrong/);
      await host.at('buzz-next');
      say('when both were wrong, the first team can buzz again', (await host.title()) === `Now ${names[0]} can buzz`, await host.title());
      await one.locator('#buzz').tap();
      await host.at('buzz');
      await screen.reload();
      await pause(2_500);
      if (await screen.locator('#gate[open]').count()) await screen.getByRole('button', { name: 'Start the show' }).click();
      await host.at('buzz');
      say('a refresh of the big screen keeps the buzz', /buzzed first|Time is up/.test(await screen.locator('#buzz').innerText()));
      await host.press(/^Right/);
    }
    await host.at('word-given');
    say('the right team has the points', await points() === `${names[0]} 125 ${names[1]} 75`, await points());
    await both('word-given');
    if (isPhones) {
      say('the word is on the big screen without another tap', /BACHELOR/.test(await show.locator('.war-letters').getAttribute('aria-label') ?? await show.locator('.war-letters').innerText()));
      say('the players see who was right', await word(players[0]) === 'RIGHT!' && await word(players[1]) === 'WORD OVER', `${await word(players[0])} ${await word(players[1])}`);
      await host.undo();
      await host.at('buzz-open');
      say('one Undo takes back Right, the word and the points together', await points() === `${names[0]} 75 ${names[1]} 75`, await points());
      await players[0].context().setOffline(true);
      await host.page.locator('#act').getByText(`${names[0]} raised a hand`).waitFor({ timeout: 25_000 });
      say('a dropped phone: the team can raise a hand', true);
      await both('phone-dropped');
      await host.press(`${names[0]} raised a hand`);
      await host.at('buzz');
      await host.press(/^Right/);
      await host.at('word-given');
      await players[0].context().setOffline(false);
    } else {
      await host.undo();
      await host.at('got');
      say('Undo takes back the points of a word', await points() === `${names[0]} 75 ${names[1]} 75`, await points());
      await host.press(names[0]);
      await host.at('word-given');
    }
    await host.main();
    await host.at('board');
    await host.main();
    await host.at('next-word');
    await both('next-word');
    if (isPhones) {
      await host.sheet('Players’ buzzer code');
      await host.shot('00-buzzer-code');
      await host.page.locator('.team', { hasText: names[1] }).getByRole('button').click();
      await host.yes();
      await players[1].locator('#choose:not([hidden])').waitFor();
      const other = await player({ address: link, width: 390 });
      await other.locator('#teams').getByText(names[1]).click();
      await other.locator('#play:not([hidden])').waitFor();
      say('a new phone takes a freed place', true);
      await host.close();
      await host.main();
      await host.main();
      await host.at('buzz-open');
      await other.locator('#buzz').tap();
      await host.at('buzz');
      await host.sheet();
      await host.page.locator('#sheet-body .seg').getByText('Raise hands').click();
      await host.close();
      await host.at('hands');
      say('switching to raised hands works in the middle of a word', await word(other) === 'HANDS UP' && !await screen.locator('#buzz:visible').count());
      await host.main();
      await host.at('got');
      await host.press('Nobody got it');
      await host.at('word-given');
      await host.press('A team got it after all');
      await host.at('got');
    } else {
      await host.main();
      await host.main();
      await host.main();
      await host.at('got');
    }
    await host.press(names[0]);
    await host.at('word-given');
    await host.main();
    await host.at('board');
    await host.main();
    await host.at('winner');
    await both('winner');
    await host.main();
    await host.at('choose');
    await both('choose');
    await host.press(isPhones ? 'Final Four' : 'Top 10');
    await host.at(isPhones ? 'final-four-intro' : 'top-10-intro');
    say('all points are 0 for Round 3', await points() === `${names[0]} 0 ${names[1]} 0`, await points());
    await host.undo();
    await host.at('choose');
    say('Undo brings the points back', await points() === `${names[0]} 195 ${names[1]} 75`, await points());
    await host.press(isPhones ? 'Final Four' : 'Top 10');
    await host.main();

    if (!isPhones) {
      await host.at('ten-start');
      await both('ten-start');
      await host.main();
      await host.at('ten');
      await pause(700);
      say('the timer runs on the phone and the big screen', await screen.locator('#timer:visible').count() === 1 && /seconds left/.test(await host.text()));
      await both('ten');
      for (let i = 0; i < 10; i += 1) {
        await host.press(i % 2 === 0 || i === 9 ? 'FACT' : 'BLUFF');
        await host.page.locator('#at').getByText(i < 9 ? `Statement ${i + 2} of 10` : '0 of 10').waitFor();
      }
      await host.at('ten-review');
      await both('ten-review');
      for (let i = 0; i < 10; i += 1) {
        await host.main();
        await host.at('ten-open');
        if (!i) await both('ten-open');
        await host.main();
        await host.at(i < 9 ? 'ten-review' : 'ten-end');
      }
      say('the result names the winning team', (await host.title()) === `${names[0]} got 9 of 10`, await host.title());
      await both('ten-end');
    } else {
      await host.at('topics');
      await host.pick('GUSTO KO DYAN');
      await both('topics');
      await host.press('Show the question');
      await host.main();
      await host.at('four-intro');
      for (let i = 0; i < 6; i += 1) await host.main();
      await host.at('four-pick');
      for (const name of ['Nurse', 'Copywriter', 'Call Center Agent', 'Fastfood Worker']) await host.pick(name);
      await host.at('four-opinions');
      await both('four-opinions');
      await host.main();
      await host.at('four-last');
      await host.pick('Nurse');
      await host.pick('IT Specialist');
      await host.at('four-last');
      say('a changed pick stays in the last chance', true);
      await both('four-last');
      await host.press('Start revealing');
      const order = [];
      for (let i = 0; i < 5; i += 1) {
        await host.at('four-reveal');
        order.push((await host.page.locator('#act .go').innerText()).split('\n')[0].replace(/Reveal “|”/g, ''));
        if (i === 3) await both('four-reveal');
        await host.main();
        await pause(500);
      }
      say('the order of the script: three picks, a bluff, the last pick', order.join() === 'Copywriter,Call Center Agent,Fastfood Worker,Nurse,IT Specialist', order.join());
      await host.at('four-end');
      await both('four-end');
    }
    await host.main();
    await host.at('jackpot');
    await host.main();
    await host.at('prize');
    await host.main();
    await host.at('ladder');
    await host.press('Light up all');
    if (isPhones) {
      await host.at('away');
      await both('away');
      say('the amounts come from the prizes', /P800/.test(await host.text()) && /Right: P1,500\. Wrong: only P400/.test(await host.text()));
      await host.press(/^All the way/);
      await host.at('final');
      await host.main();
      await host.at('bonus-pick');
      await host.pick('Call Center Agent');
      await both('bonus-pick');
      await host.press('Start revealing');
      for (let i = 0; i < 3; i += 1) {
        await host.at('four-reveal');
        await host.main();
        await pause(500);
      }
      await host.at('bonus-end');
      await host.main();
      await host.at('final-known');
      await host.main();
    } else {
      await pause(500);
      await both('ladder');
      await host.main();
    }
    await host.at('won');
    await pause(1_200);
    await both('won');
    say('the prize', (await host.title()) === `${names[0]} wins ${isPhones ? 'P1,500' : 'P900'}`, await host.title());
    await host.main();
    await host.at('end');
    await both('end');
    const local = await browser.contexts()[0].newPage();
    await local.close();
    say('no errors in any page', !problems.length, problems.join(' | '));
    host = null;
  });
}

if (wanted !== 'buzzers') await play(false);
if (wanted !== 'hands') await play(true);
end();
