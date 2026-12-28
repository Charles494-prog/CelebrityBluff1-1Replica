import { AMOUNTS, BIGGEST_AMOUNT, LONGEST_NAME } from '../game/scoreboard-data.js';
import { pesos } from '../game/jackpot-content.js';
import { cleanName, readAmount } from '../game/scoreboard-rules.js';
import { partOf } from './guide.js';
import { icon } from './icons.js';
import { ROUNDS, findPage } from './pages.js';
import { drawCode } from './qr.js';
import { make } from './setup-parts.js';

const pointsOf = (points) => `${points < 0 ? '−' : ''}${Math.abs(points).toLocaleString('en')}`;
const score = (action) => ({ type: 'score', action });
const inBlur = (input) => input.addEventListener('keydown', (event) => { if (event.key === 'Enter') input.blur(); });

export const TITLES = {
  more: 'Everything else',
  scores: 'Scores',
  teams: 'Edit teams',
  timer: 'Timer',
  jump: 'Scenes',
  questions: 'Questions and prizes',
  phones: 'Connect another phone',
  buzzers: 'Players’ buzzer code',
  group: 'Change the team',
};

export function createNames(tools) {
  const box = make('div', { class: 'choices names' });
  let count = -1;

  function build(stage) {
    count = stage.teams.length;
    box.replaceChildren(...stage.teams.map((_, team) => {
      const input = make('input', { maxlength: LONGEST_NAME, autocomplete: 'off', 'aria-label': `Name of team ${team + 1}` });
      const nameNow = () => tools.stage().teams[team]?.name ?? '';
      input.addEventListener('focus', () => input.select());
      input.addEventListener('change', () => {
        const wanted = cleanName(input.value);
        if (wanted && wanted !== nameNow()) tools.rename(score(`name:${team}:${wanted}`));
        else input.value = nameNow();
      });
      inBlur(input);
      const drop = make('button', { onclick: () => tools.run({ command: score(`drop:${team}`), ask: { title: `Remove ${nameNow()}?`, text: 'The team and its points leave the Scoreboard. Undo brings them back.', yes: 'Remove the team' } }) }, icon('no'));
      return make('div', { class: 'name-row' }, input, drop);
    }), make('button', { class: 'second', onclick: () => tools.run({ command: score('more') }) }, 'Add a team'));
  }

  return (stage) => {
    if (stage.teams.length !== count) build(stage);
    [...box.querySelectorAll('.name-row')].forEach((row, i) => {
      const [input, drop] = row.children;
      if (document.activeElement !== input) input.value = stage.teams[i].name;
      drop.setAttribute('aria-label', `Remove ${stage.teams[i].name}`);
      drop.disabled = !stage.scoring.includes(`drop:${i}`);
    });
    box.lastElementChild.disabled = !stage.scoring.includes('more');
    return box;
  };
}

export function createSheets(tools, view) {
  const { run, open } = tools;

  function row(name, text, small, work, kind = '') {
    const node = make('button', { class: kind, onclick: work }, icon(name), make('span', {}, text, ...(small ? [make('small', {}, small)] : [])), icon('chev', 'chev'));
    return node;
  }

  function more({ stage, network, guests, buzzer }) {
    const page = findPage(stage.page);
    const canRestart = page?.kind === 'game' && !page.ownRestart;
    const name = canRestart ? (page.id === 'jackpot' ? 'the prize screen' : partOf(page.id)) : '';
    const again = canRestart ? [row('again', `Restart ${name}…`, '', () => run({ command: { type: 'restart' }, ask: { title: `Restart ${name}?`, text: page.id === 'fact-or-bluff' ? 'All squares close again and every team can play again. Points stay the same.' : 'It starts from its beginning. Points stay the same.', yes: `Restart ${name}` }, leave: true }), 'danger')] : [];
    const { timer } = stage;
    return [make(
      'div',
      { class: 'cols' },
      make(
        'div',
        { class: 'menu' },
        row('score', 'Scores', 'Give or take points, change team names', () => open('scores')),
        row('timer', 'Timer', !timer ? 'Off' : timer.left === 0 ? 'Time is up' : `${timer.running ? 'Running' : 'Paused'}, ${timer.total} seconds`, () => open('timer')),
        row('ask', 'Questions and prizes', 'The class never sees this page', () => open('questions')),
        ...(network ? [row('phone', 'Connect another phone', `${guests.length} ${guests.length === 1 ? 'phone' : 'phones'} connected`, () => open('phones'))] : []),
        make('div', { class: 'way' }, make('p', {}, icon('bell'), 'Word War answers'), view.drawWays()),
        ...(buzzer?.mode === 'phones' ? [row('code', 'Players’ buzzer code', 'Show it again, or free a team’s place', () => open('buzzers'))] : []),
      ),
      make('div', { class: 'menu' }, ...again, row('again', 'Restart all games…', '', () => run({ command: { type: 'restart-all' }, ask: { title: 'Restart all games?', text: 'Every round starts again with 3 teams at 0 points. Your questions are kept.', yes: 'Restart all games' }, leave: true, done: 'Everything starts from the beginning. Undo points in Scores brings the points back.' }), 'danger')),
    )];
  }

  function scores({ stage }) {
    const { amount, isOtherAmount } = tools;
    const list = stage.teams.map(({ name, points }, team) => {
      const change = (verb, sign, words) => view.wired({ command: score(`${verb}:${team}:${amount}`) }, '', make('span', { 'aria-hidden': 'true' }, `${sign}${pointsOf(amount)}`), make('span', { class: 'heard' }, `${words} ${name}`));
      return make('div', { class: 'score' }, make('span', {}, name, make('b', {}, pointsOf(points))), change('take', '−', `Take ${pointsOf(amount)} from`), change('add', '+', `Add ${pointsOf(amount)} to`));
    });
    const isOther = isOtherAmount || !AMOUNTS.includes(amount);
    const amounts = make('div', { class: 'amounts', role: 'group', 'aria-label': 'Points for each tap' }, ...AMOUNTS.map((size) => make('button', { 'aria-pressed': String(!isOther && size === amount), onclick: () => tools.setAmount(size) }, pointsOf(size))), make('button', { class: 'wide', 'aria-pressed': String(isOther), onclick: () => tools.setAmount(amount, true) }, 'Other'));
    const parts = [make('h2', {}, 'Points for each tap'), amounts];
    if (isOther) {
      const input = make('input', { inputmode: 'numeric', maxlength: 9, autocomplete: 'off', placeholder: 'Type another number', 'aria-label': 'Another number of points' });
      if (!AMOUNTS.includes(amount)) input.value = pointsOf(amount);
      input.addEventListener('change', () => {
        if (!input.value.trim()) return;
        const typed = readAmount(input.value);
        if (typed) tools.setAmount(typed, true);
        else {
          input.value = '';
          tools.note(`Type a whole number from 1 to ${pointsOf(BIGGEST_AMOUNT)}.`);
        }
      });
      inBlur(input);
      parts.push(input);
    }
    const canReset = stage.scoring.includes('reset');
    return [make(
      'div',
      { class: 'cols' },
      make('div', { class: 'menu' }, ...list),
      make(
        'div',
        { class: 'body' },
        ...parts,
        make('div', { class: 'pair' }, view.wired({ command: score('undo'), off: !stage.scoring.includes('undo') }, 'second', 'Undo points'), view.drawSecond({ label: 'Edit teams', open: 'teams' })),
        ...(canReset ? [make('div', { class: 'menu' }, row('again', 'Set all points to 0…', '', () => run({ command: score('reset-all'), ask: { title: 'Set all points to 0?', text: 'Every team goes back to 0 points. Undo brings the points back.', yes: 'Set all points to 0' } }), 'danger'))] : []),
      ),
    )];
  }

  function timer({ stage }) {
    const { seconds } = tools;
    if (stage.timer) return [make('p', { class: 'hint' }, 'The timer is on the big screen.'), make('div', { class: 'clock-place' }, view.drawClock(stage.timer)), view.drawMain({ label: 'Stop the timer', small: 'It leaves the big screen', command: { type: 'timer', action: 'stop' } })];
    return [
      make('h2', {}, 'Seconds'),
      view.drawBlock({ type: 'seconds' }),
      view.drawMain({ label: `Start ${seconds} seconds`, command: { type: 'timer', action: `start:${seconds}` }, leave: true }),
      make('p', { class: 'hint' }, 'While it runs, the time and a Pause button are on every step. Come back here to stop it.'),
    ];
  }

  function jump({ stage, missing }) {
    return [make('p', { class: 'hint' }, `The big screen changes right away. Points are kept.${stage.page ? ` Now: ${findPage(stage.page).label}.` : ''}`), ...(stage.page && stage.page !== 'jackpot' ? [view.wired({ command: { type: 'guide', action: 'peek' }, off: missing.includes('jackpot'), leave: true }, 'pick', make('span', {}, 'Show the jackpot prize', make('small', {}, `${pesos(stage.prizes.prize)}. Then one tap brings you back.`)), icon('chev', 'chev'))] : []), make('div', { class: 'jump' }, ...ROUNDS.map(({ name, pages }) => make('section', {}, make('h2', {}, name === 'Intro' ? 'Opening' : name), ...pages.map(({ id, label }) => {
      const node = view.wired({ command: { type: 'page', page: id }, off: missing.includes(id), leave: true }, '', label);
      if (id === stage.page) node.setAttribute('aria-current', 'true');
      return node;
    }))))];
  }

  function phones({ connect: pairing, guests }) {
    const isHere = pairing?.place === 'here';
    const swap = make('button', { class: 'second', onclick: () => tools.post({ type: isHere ? 'code-close' : 'code-here' }) }, isHere ? 'Hide the code' : 'Show a code for another phone');
    const list = view.drawBlock({ type: 'rows', rows: guests.map(({ name, you, online }) => ({ icon: 'phone', text: name, small: you ? 'This phone' : online ? 'Connected' : 'Away' })) });
    const parts = [make('p', { class: 'hint' }, 'For a second host. Up to 4 phones can control the show.'), list, swap];
    if (isHere && pairing.link) {
      const canvas = make('canvas', { class: 'code', role: 'img', 'aria-label': 'Code for another phone' });
      drawCode(canvas, pairing.link);
      parts.push(make('section', { class: 'code' }, make('h2', {}, icon('phone'), 'Host’s code'), canvas, make('p', {}, 'Scan this with the other phone. Players must not see it: it controls the show.')));
    }
    return parts;
  }

  function buzzers({ buzzer }) {
    if (buzzer?.mode !== 'phones') return [make('p', { class: 'hint' }, 'The teams raise their hands now. Choose Phone buzzers to get a code.'), view.drawWays()];
    const words = { on: 'Buzzer connected', away: 'Phone lost its connection', none: 'No buzzer connected' };
    const teams = buzzer.teams.map(({ id, name, phone, asked }) => make('div', { class: 'team' }, make('span', {}, name, make('small', {}, asked ? 'A second phone asks for this place. Free it, then they tap their team again.' : words[phone])), ...(phone === 'none' ? [] : [view.wired({ label: '', buzz: `free:${id}`, ask: { title: `Free ${name}’s place?`, text: 'The phone that has it now stops being the buzzer. Another phone can then scan and take its place.', yes: 'Free the place' } }, '', 'Free place…')])));
    const hands = buzzer.up && buzzer.phase === 'open' ? buzzer.teams.map(({ id, name }) => ({ label: `${name} raised a hand`, buzz: `give:${id}`, leave: true })) : [];
    const last = [
      ...hands,
      ...(buzzer.up ? [{ label: 'Open the buzzers for every team', buzz: 'open-all' }] : []),
      { label: 'New code', buzz: 'new-code' },
      { label: 'Remove all phones…', buzz: 'clear', ask: { title: 'Remove all phones?', text: 'Every team must scan the new code again.', yes: 'Remove all phones' } },
    ];
    return [make(
      'div',
      { class: 'cols' },
      view.drawPlayerCode(),
      make(
        'div',
        { class: 'body' },
        make('div', { class: 'menu' }, ...teams),
        make('p', { class: 'hint' }, 'One phone for each team. To change a team’s phone, free its place, then scan with the new one.'),
        view.drawSecond({ label: 'Raise hands instead', buzz: 'mode:hands', leave: true }),
        make('h2', {}, 'Seconds to answer'),
        make('div', { class: 'seg', role: 'group', 'aria-label': 'Seconds to answer' }, ...[3, 5, 7, 10, 15].map((time) => view.wired({ on: time === buzzer.seconds, buzz: `seconds:${time}` }, '', String(time)))),
        make('div', { class: 'pair' }, ...last.map(view.drawSecond)),
      ),
    )];
  }

  function group({ step }) {
    if (!step.group) return [make('p', { class: 'hint' }, 'The team cannot be changed now.')];
    return [make('p', { class: 'hint' }, 'The show stays at the same step.'), make('div', { class: 'choices' }, ...step.group.map((choice) => view.drawPick({ ...choice, leave: true })))];
  }

  const SHEETS = { more, scores, timer, jump, phones, buzzers, group, teams: ({ stage }) => [make('p', { class: 'hint' }, 'Tap a name to change it.'), tools.names(stage)] };
  return (name, state) => SHEETS[name](state);
}

