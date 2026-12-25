import { createConfirm, createDesk } from './desk.js';
import { openStream, post, randomId } from './link.js';
import { PAGES, findPage, nextOf, ROUNDS } from './pages.js';
import { leadOf } from './lead.js';
import { AMOUNTS, BIGGEST_AMOUNT, LONGEST_NAME, USUAL_AMOUNT } from '../game/scoreboard-data.js';
import { cleanName, readAmount, sharePoints } from '../game/scoreboard-rules.js';
import { drawCode } from './qr.js';
import { createSetup } from './setup.js';
import { LONGEST, TIMES, clockText } from './timer.js';

const DOOR = {
  scan: ['Scan the code to connect', 'Point the camera of your phone at the code on the big screen.'],
  unknown: ['This code does not work any more', 'Scan the code that is on the big screen now. An old photo of a code never works.'],
  expired: ['This code is too old', 'A code works for less than a minute. Scan the one that is on the big screen now.'],
  used: ['This code was already used', 'Each code connects one phone, once. Scan the code that is on the big screen now.'],
  wait: ['Too many tries', 'Wait one minute, then scan the code that is on the big screen now.'],
  full: ['Four controllers are already connected', 'On the computer, press M to remove one of them. Then you can scan a new code.'],
  removed: ['This controller was removed', 'It cannot control the show any more. To connect again, scan a new code.'],
  ended: ['The show was started again', 'Scan the new code on the big screen to connect.'],
  offline: ['The show cannot be reached', 'Check that this phone is on the same Wi-Fi as the computer with the big screen, and that mobile data is off.'],
};
const NOTES = {
  changed: 'The screen had just changed. Look, then press again.',
  loading: 'The page is still opening. Press again in a moment.',
  nothing: 'There is nothing to do for that button now.',
  missing: 'That page is not in this version of the show yet.',
  offline: 'That may not have arrived. Look at the big screen before you press again.',
  'no-answer': 'The big screen is slow. Look at it before you press again.',
  'no-screen': 'The big screen is not open. Open the show on the computer.',
};

const CHOOSE = /^(open:|show-)/;

const find = (id) => document.getElementById(id);
const isHome = ['127.0.0.1', 'localhost'].includes(location.hostname);
const desk = find('desk');
const live = find('live');

let code = readCode();
const proof = () => { proofs[code] ??= randomId(43); return proofs[code]; };
const proofs = {};
let stream = null;
let state = null;
let isLost = false;
let amount = USUAL_AMOUNT;
let seconds = 30;
let isNaming = false;
let player = 0;
const POINTS_GIVEN = 'Points given. Wrong team? Press Undo on the Scores tab.';
let noteTimer = 0;
let confirmTimer = 0;
let confirmFor = '';
let drawn = {};
const restart = createConfirm();
const removal = createConfirm();
const restartAll = createConfirm();
const sender = createDesk({
  send: (command) => post('/api/controller', command),
  onBusy: (busy) => desk.classList.toggle('busy', busy),
});

function readCode() {
  const found = new URLSearchParams(location.hash.slice(1)).get('k');
  if (location.hash) history.replaceState(null, '', location.pathname);
  return found && /^[\w-]{43}$/.test(found) ? found : found === null ? null : 'x'.repeat(43);
}

function make(tag, name = '', text = '') {
  const node = document.createElement(tag);
  if (name) node.className = name;
  node.textContent = text;
  if (tag === 'button') node.type = 'button';
  return node;
}

function note(text) {
  clearTimeout(noteTimer);
  find('note').textContent = text;
  find('note').classList.toggle('on', text !== '');
  if (text) noteTimer = setTimeout(() => note(''), 5_000);
}

const setup = createSetup({ root: find('setup'), note });

function showDoor(reason, again = false) {
  const [title, text] = DOOR[reason];
  stream?.stop();
  stream = null;
  desk.hidden = true;
  find('door').hidden = false;
  find('door-title').textContent = title;
  find('door-text').textContent = reason === 'removed' && isHome ? 'It cannot control the show any more.' : text;
  find('door-again').hidden = !again;
  find('door-again').textContent = reason === 'removed' ? 'Connect again' : 'Try again';
}

async function connect() {
  find('door-again').hidden = true;
  find('door-title').textContent = 'Connecting…';
  find('door-text').textContent = '';
  if (code || isHome) {
    const result = await post('/api/connect', code ? { code, proof: proof() } : { local: true }, { tries: 6, limit: 4_000 });
    if (!result.ok) {
      showDoor(DOOR[result.reason] ? result.reason : 'unknown', result.reason === 'offline');
      if (result.reason !== 'offline') code = null;
      return;
    }
    code = null;
  }
  follow();
}

function follow() {
  stream?.stop();
  stream = openStream('/api/controller/events', {
    onLost() {
      isLost = true;
      if (state) draw();
      else {
        find('door-title').textContent = 'Connecting…';
        find('door-text').textContent = DOOR.offline[1];
      }
    },
    onMessage(message) {
      if (message.type === 'gone') {
        state = null;
        showDoor(message.reason === 'none' ? 'scan' : message.reason, message.reason === 'removed' && isHome);
        return;
      }
      if (message.type !== 'state') return;
      isLost = false;
      state = message;
      setup.newest(message.questions);
      draw();
    },
  });
}

async function press(command, from = null) {
  if (isLost || !state) return;
  from?.classList.add('pressed');
  const result = await sender.press(command, state.stage.rev);
  from?.classList.remove('pressed');
  if (result.reason === 'double') return;
  if (result.ok) {
    navigator.vibrate?.(12);
    note('');
  } else if (command.type === 'undo' && result.reason === 'nothing') note('There is nothing to undo.');
  else note(NOTES[result.reason] ?? NOTES.offline);
  return result.ok;
}

function openTab(name) {
  desk.dataset.tab = name;
  desk.querySelectorAll('[data-open]').forEach((tab) => {
    if (tab.dataset.open === name) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  });
  if (name === 'setup') setup.open();
  scrollTo(0, 0);
}

function askTwice(confirm, name, work) {
  if (confirmFor !== name) confirm.clear();
  confirmFor = name;
  const answer = confirm.press();
  if (answer === 'wait') return;
  clearTimeout(confirmTimer);
  confirmFor = answer === 'ask' ? name : '';
  if (answer === 'ask') confirmTimer = setTimeout(() => { confirmFor = ''; draw(); }, 5_000);
  draw();
  if (answer === 'yes') work();
}

function commandButton(name, label, command) {
  const node = make('button', name);
  node.append(make('span', 'label', label));
  node.addEventListener('click', () => press(command, node));
  return node;
}

function once(name, value, work) {
  const text = JSON.stringify(value);
  if (drawn[name] === text) return;
  drawn[name] = text;
  work();
}

const pointsOf = (points) => `${points < 0 ? '−' : ''}${Math.abs(points).toLocaleString('en')}`;

const act = (action) => ({ type: 'act', action });
const score = (action) => ({ type: 'score', action });

function drawAmount() {
  const box = make('div', 'sizes');
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', 'Points for each press');
  AMOUNTS.forEach((size) => {
    const node = make('button', '', pointsOf(size));
    node.setAttribute('aria-pressed', String(size === amount));
    node.addEventListener('click', () => {
      amount = size;
      draw();
    });
    box.append(node);
  });
  const other = make('input', 'other');
  other.inputMode = 'numeric';
  other.autocomplete = 'off';
  other.maxLength = 9;
  other.placeholder = 'Type another number of points';
  other.setAttribute('aria-label', 'Another number of points');
  if (!AMOUNTS.includes(amount)) other.value = pointsOf(amount);
  other.addEventListener('change', () => {
    if (!other.value.trim()) return;
    const typed = readAmount(other.value);
    if (typed) amount = typed;
    else {
      other.value = '';
      note(`Type a whole number from 1 to ${pointsOf(BIGGEST_AMOUNT)}.`);
    }
    draw();
  });
  other.addEventListener('keydown', (event) => { if (event.key === 'Enter') other.blur(); });
  return [box, other];
}

function drawScores(teams) {
  return teams.map(({ name, points }, team) => {
    const row = make('div', 'team');
    const words = make('div', 'who');
    words.append(make('span', 'name', name), make('strong', '', pointsOf(points)));
    row.append(words);
    [['take', '−', 'Take', 'from'], ['add', '+', 'Add', 'to']].forEach(([verb, sign, word, way]) => {
      const node = commandButton(`point ${verb}`, `${sign}${pointsOf(amount)}`, score(`${verb}:${team}:${amount}`));
      node.setAttribute('aria-label', `${word} ${pointsOf(amount)} ${way} ${name}`);
      row.append(node);
    });
    return row;
  });
}

function drawNames({ teams, scoring }) {
  const can = (id) => scoring.includes(id);
  const rows = teams.map(({ name }, team) => {
    const row = make('div', 'rename');
    const input = make('input');
    input.value = name;
    input.maxLength = LONGEST_NAME;
    input.autocomplete = 'off';
    input.setAttribute('aria-label', `Name of team ${team + 1}`);
    input.addEventListener('focus', () => input.select());
    input.addEventListener('change', () => {
      const wanted = cleanName(input.value);
      if (wanted && wanted !== name) press(score(`name:${team}:${wanted}`));
      else input.value = name;
    });
    input.addEventListener('keydown', (event) => { if (event.key === 'Enter') input.blur(); });
    const key = `drop-${team}`;
    const isAsking = confirmFor === key;
    const drop = make('button', isAsking ? 'sure' : '', isAsking ? 'Press again' : 'Remove');
    drop.setAttribute('aria-label', isAsking ? `Press again to remove ${name}` : `Remove ${name}`);
    drop.disabled = !can(`drop:${team}`);
    drop.addEventListener('click', () => askTwice(removal, key, () => press(score(`drop:${team}`))));
    row.append(input, drop);
    return row;
  });
  const more = commandButton('', '+ Add a team', score('more'));
  more.disabled = !can('more');
  const isAsking = confirmFor === 'reset';
  const reset = make('button', isAsking ? 'sure' : '', isAsking ? 'Press again: all points to 0' : 'Set all points to 0');
  reset.disabled = !can('reset');
  reset.addEventListener('click', () => askTwice(restart, 'reset', () => press(score('reset-all'))));
  return [...rows, more, reset];
}

function drawScorer(stage) {
  const swap = make('button', '', isNaming ? 'Done' : 'Edit teams');
  swap.addEventListener('click', () => {
    isNaming = !isNaming;
    draw();
  });
  const teams = make('div', 'teams');
  teams.append(...(isNaming ? drawNames(stage) : [...drawAmount(), ...drawScores(stage.teams)]));
  const undo = commandButton('', 'Undo', score('undo'));
  undo.disabled = !stage.scoring.includes('undo');
  const last = make('div', 'score-tools');
  last.append(undo, swap);
  find('scores').replaceChildren(make('h2', '', 'Scores'), teams, last);
}

function drawAnswer(stage, page) {
  if (stage.note) live.prepend(make('p', 'place', stage.note));
  if (stage.answer) {
    const card = make('div', 'answer');
    card.append(make('span', '', page.id === 'word-war' ? 'Correct word' : 'Correct answer'), make('strong', '', stage.answer));
    live.prepend(card);
  }
}

function addTruth(node, truth) {
  if (truth) node.append(make('i', `truth ${truth.toLowerCase()}`, truth));
  return node;
}

function drawAnswers({ actions, answer }, onward) {
  const list = actions.filter(({ id }) => CHOOSE.test(id));
  const isTopTen = list[0].id.startsWith('open:');
  const reveal = actions.find(({ id }) => id === 'reveal');
  const leave = actions.find(({ id }) => id === 'bonus' || id === 'topics');
  const parts = [];
  if (reveal) parts.push(commandButton('main short', reveal.label, act('reveal')));
  else if (isTopTen && list.every(({ used, mark }) => used || !mark)) parts.push(...onward);
  else if (!answer) parts.push(make('p', 'hint', 'Choose which one to reveal.'));
  const groups = [['right', isTopTen ? 'Got it right' : 'Picked, and right'], ['wrong', isTopTen ? 'Got it wrong' : 'Picked, but wrong'], ['', isTopTen ? 'No right answer was set' : 'Not picked']];
  groups.forEach(([mark, title]) => {
    const group = list.filter((action) => action.mark === mark);
    if (!group.length) return;
    parts.push(make('h3', '', title));
    group.forEach(({ id, label, used, truth }) => {
      const node = addTruth(commandButton(`result ${mark}${used ? ' used' : ''}`, label, act(id)), truth);
      if (used) node.append(make('i', '', 'Shown'));
      parts.push(node);
    });
  });
  if (leave) parts.push(commandButton('', leave.label, act(leave.id)));
  return parts;
}

function drawWorth({ worth, teams }) {
  const box = make('div', 'worth');
  if (worth.given) {
    box.append(make('p', 'hint', POINTS_GIVEN));
    return box;
  }
  if (player >= teams.length) player = 0;
  const { name } = teams[player];
  const choice = make('div', 'sizes');
  teams.forEach((team, i) => {
    const node = make('button', '', team.name);
    node.setAttribute('aria-pressed', String(i === player));
    node.addEventListener('click', () => {
      player = i;
      draw();
    });
    choice.append(node);
  });
  const share = Math.max(...sharePoints(teams.length, player, false, worth.amount));
  const right = commandButton('point add', `Right: ${name} gets ${pointsOf(worth.amount)}`, score(`win:${player}:${worth.amount}`));
  const wrong = commandButton('point take', `Wrong: ${teams.length === 2 ? 'the other team gets' : 'the other teams get'} ${pointsOf(share)}${teams.length === 2 ? '' : ' each'}`, score(`lose:${player}:${worth.amount}`));
  box.append(make('h3', '', `Who played this ${pointsOf(worth.amount)}-point card?`), choice, right, wrong);
  return box;
}

function drawWordEnd({ worth, teams, actions }, onward) {
  const box = make('div', 'worth');
  const next = actions[0];
  const isBackup = worth.left === 0;
  if (!worth.given) {
    box.append(make('h3', '', `Who got the word? ${pointsOf(worth.amount)} points`));
    box.append(...teams.map(({ name }, i) => commandButton('point add', name, score(`win:${i}:${worth.amount}`))));
    box.append(commandButton('quiet', 'Nobody got it', score('nobody')));
    return box;
  }
  const { first, lead, isTied, isDecided } = leadOf(teams, worth.left);
  const again = next.label.startsWith('Clear the last') ? next.label : `Play the next word${isBackup ? ' (backup)' : ''}`;
  if (isDecided) {
    box.append(make('h3', '', `${first[0]} wins Word War, ahead by ${pointsOf(lead)}`));
    if (worth.left) box.append(make('p', 'hint', `Only ${pointsOf(worth.left)} points are left, so nobody can catch up.`));
    box.append(make('p', 'hint', 'Points go back to 0 when Round 3 opens.'));
    box.append(...onward, commandButton('quiet', again, act(next.id)));
  } else {
    box.append(make('h3', '', isTied ? `It is a tie between ${first.join(' and ')}` : `${first[0]} leads by ${pointsOf(lead)}`));
    box.append(commandButton('main', again, act(next.id)));
  }
  if (worth.given === 'nobody') box.append(make('p', 'hint', 'Nobody got this word.'), commandButton('quiet', 'Choose a team after all', score('nobody')));
  else box.append(make('p', 'hint', POINTS_GIVEN));
  return box;
}

function drawEnd({ actions, teams }, onward) {
  const box = make('div', 'worth');
  if (teams.length > 2) {
    const least = Math.min(...teams.map(({ points }) => points));
    const last = teams.map((team, i) => ({ ...team, i })).filter(({ points }) => points === least);
    box.append(make('h3', '', last.length > 1 ? `${last.length} teams are last with ${pointsOf(least)} points. Choose who is out.` : `${last[0].name} has the least points: ${pointsOf(least)}`));
    box.append(...last.map(({ name, i }) => commandButton('point take', `Eliminate ${name}`, score(`drop:${i}`))));
    box.append(make('p', 'hint', 'This removes the team from the Scoreboard. Undo is on the Scores tab.'));
  }
  box.append(...onward, ...actions.map(({ id, label }) => commandButton('quiet', label, act(id))));
  return box;
}

function drawLive({ stage }, page) {
  if (!page) {
    live.replaceChildren(make('p', 'hint', 'Nothing is on the big screen yet.'), commandButton('main', `Open ${PAGES[0].label}`, { type: 'page', page: PAGES[0].id }));
    return;
  }
  if (stage.loading) {
    live.replaceChildren(make('p', 'hint', 'Opening on the big screen…'));
    return;
  }
  const onward = nextOf(page, stage.from).map(findPage).filter((next) => next && !state.missing.includes(next.id))
    .map((next) => commandButton('main', `${next.id === PAGES[0].id ? 'Back to' : page.id === 'jackpot' ? 'Go to' : 'Next'}: ${next.label}`, { type: 'page', page: next.id }));
  if (page.kind === 'intro') {
    live.replaceChildren(...onward);
    return;
  }
  if (page.id === 'scoreboard') {
    const go = make('button', 'main', 'Give points');
    go.addEventListener('click', () => openTab('scores'));
    live.replaceChildren(go);
    return;
  }
  if (stage.actions.some(({ id }) => CHOOSE.test(id))) {
    live.replaceChildren(...drawAnswers(stage, onward));
    drawAnswer(stage, page);
    return;
  }
  if (page.id === 'fact-or-bluff' && stage.actions.length === 1 && stage.actions[0].id === 'again') {
    live.replaceChildren(drawEnd(stage, onward));
    return;
  }
  if (page.id === 'final-four' && stage.actions.length === 1 && ['bonus', 'topics'].includes(stage.actions[0].id)) {
    const [{ id, label }] = stage.actions;
    const box = make('div', 'worth');
    if (id === 'bonus') box.append(make('h3', '', 'All 4 correct! Go away, or all the way? Open the Jackpot to choose.'));
    box.append(...onward, commandButton('quiet', label, act(id)));
    live.replaceChildren(box);
    return;
  }
  if (page.id === 'word-war' && stage.worth) {
    live.replaceChildren(drawWordEnd(stage, onward));
    drawAnswer(stage, page);
    return;
  }
  const plain = stage.actions;
  const main = plain.find((action) => action.main);
  const others = plain.filter((action) => action !== main);
  const build = (name) => ({ id, label, truth }) => addTruth(commandButton(`${name} act-${id.split(/[:-]/)[0]}${truth ? ' result' : ''}`, label, act(id)), truth);
  const list = make('div', others.length === 2 && !main ? 'list pair' : 'list');
  list.append(...others.map(build('')));
  live.replaceChildren(...(main ? [build(others.length > 2 ? 'main short' : 'main')(main)] : []), list);
  if (stage.worth) live.append(drawWorth(stage));
  drawAnswer(stage, page);
  if (page.id === 'jackpot') live.append(...onward.map((node) => {
    node.className = 'quiet';
    return node;
  }));
  else if (!stage.actions.length) live.prepend(...onward);
}

function drawTools({ stage }, page) {
  const list = [];
  if (page?.kind === 'game' && !page.ownRestart) {
    const undo = commandButton('', 'Undo', { type: 'undo' });
    undo.disabled = stage.loading;
    list.push(undo);
    const isAsking = confirmFor === 'restart';
    const node = make('button', isAsking ? 'sure' : '');
    node.append(make('span', 'label', isAsking ? 'Press again to restart' : 'Restart'));
    node.disabled = stage.loading;
    node.addEventListener('click', () => askTwice(restart, 'restart', () => press({ type: 'restart' })));
    list.push(node);
  }
  if (page?.kind === 'intro') {
    const again = commandButton('', 'Play again', { type: 'replay' });
    again.disabled = stage.loading;
    list.push(again);
  }
  if (stage.black) list.push(commandButton('lit', 'Show the screen', { type: 'black', on: false }));
  find('tools').replaceChildren(...list);
}

function drawRestartAll({ stage }) {
  const isAsking = confirmFor === 'restart-all';
  const node = make('button', isAsking ? 'sure' : 'quiet', isAsking ? 'Press again to restart all games' : 'Restart all games');
  node.disabled = stage.loading;
  node.addEventListener('click', () => askTwice(restartAll, 'restart-all', async () => {
    if (await press({ type: 'restart-all' })) note('Everything starts from the beginning. Undo on the Scores tab brings the points back.');
  }));
  find('all').replaceChildren(node, make('p', 'hint', 'All rounds, the Jackpot and the Scoreboard start again with 3 teams at 0. Questions are kept.'));
}

function drawPages({ stage, missing }) {
  const button = ({ id, label }) => {
    const node = make('button', '', label);
    if (id === stage.page) node.setAttribute('aria-current', 'true');
    node.disabled = missing.includes(id);
    node.addEventListener('click', () => {
      openTab('live');
      press({ type: 'page', page: id }, node);
    });
    return node;
  };
  find('pages').replaceChildren(...ROUNDS.map(({ name, pages }) => {
    const part = make('section', 'round');
    part.setAttribute('aria-label', name);
    part.append(make('h3', '', name), ...pages.map(button));
    return part;
  }));
}

function drawMore({ connect: pairing, network, guests }) {
  if (!network) {
    find('more').replaceChildren();
    return;
  }
  const isHere = pairing?.place === 'here';
  const swap = make('button', 'quiet', isHere ? 'Hide the code' : 'Connect another phone');
  swap.addEventListener('click', () => post('/api/controller', { type: isHere ? 'code-close' : 'code-here' }));
  const parts = [make('p', 'hint', `Connected: ${guests.map(({ name, you }) => (you ? `${name} (this one)` : name)).join(', ')}`), swap];
  if (isHere) {
    const canvas = make('canvas', 'code');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Code for another phone');
    drawCode(canvas, pairing.link);
    parts.push(make('p', 'hint', 'Scan this with the other phone. The audience does not see it.'), canvas);
  }
  find('more').replaceChildren(...parts);
}

function drawTimer({ stage: { timer } }) {
  const title = make('h3', '', 'Timer');
  if (timer) {
    const row = make('div', 'timer-run');
    const middle = timer.left === 0
      ? commandButton('', 'Again', { type: 'timer', action: `start:${timer.total}` })
      : commandButton('', timer.running ? 'Pause' : 'Go on', { type: 'timer', action: timer.running ? 'pause' : 'resume' });
    const clock = make('strong', 'clock', clockText(timer.left));
    row.append(clock, middle, commandButton('', 'Remove', { type: 'timer', action: 'stop' }));
    find('timer').replaceChildren(title, row);
    return;
  }
  const row = make('div', 'sizes');
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', 'Seconds');
  TIMES.forEach((time) => {
    const node = make('button', '', `${time} s`);
    node.setAttribute('aria-pressed', String(time === seconds));
    node.addEventListener('click', () => {
      seconds = time;
      draw();
    });
    row.append(node);
  });
  const other = make('input', 'other');
  other.inputMode = 'numeric';
  other.autocomplete = 'off';
  other.maxLength = 4;
  other.placeholder = 'Other seconds';
  other.setAttribute('aria-label', 'Other number of seconds');
  if (!TIMES.includes(seconds)) other.value = String(seconds);
  let refused = 0;
  other.addEventListener('change', () => {
    const typed = Number(other.value.trim());
    if (Number.isInteger(typed) && typed >= 1 && typed <= LONGEST) seconds = typed;
    else {
      other.value = TIMES.includes(seconds) ? '' : String(seconds);
      refused = Date.now();
      note(`Type a whole number of seconds from 1 to ${LONGEST}.`);
      return;
    }
    find('timer').querySelector('.go .label').textContent = `Start ${seconds} s`;
    row.querySelectorAll('button').forEach((node, i) => node.setAttribute('aria-pressed', String(TIMES[i] === seconds)));
  });
  other.addEventListener('keydown', (event) => { if (event.key === 'Enter') other.blur(); });
  const start = make('button', 'go');
  start.append(make('span', 'label', `Start ${seconds} s`));
  start.addEventListener('click', () => {
    if (Date.now() - refused > 800) press({ type: 'timer', action: `start:${seconds}` }, start);
  });
  const last = make('div', 'timer-start');
  last.append(other, start);
  find('timer').replaceChildren(title, row, last);
}

function drawAlerts({ stage, screen }) {
  const alerts = [];
  if (isLost) alerts.push(['bad', 'Connection lost. Trying again…', 'If this stays, use the keyboard of the computer: M opens its menu.']);
  else if (!screen) alerts.push(['bad', 'The big screen is not open', 'Open the show on the computer. This continues by itself.']);
  if (stage.black) alerts.push(['', 'The screen is black', 'The audience sees nothing until you press Show the screen.']);
  if (!isLost && screen && !stage.sound) alerts.push(['', 'The sound is off', 'Click once on the big screen with the computer’s mouse.']);
  find('alerts').replaceChildren(...alerts.map(([name, title, text]) => {
    const box = make('div', `alert ${name}`);
    box.append(make('strong', '', title), make('span', '', text));
    return box;
  }));
}

function draw() {
  if (!state) return;
  const { stage, missing, screen, guests, connect: pairing } = state;
  const page = findPage(stage.page);
  find('door').hidden = true;
  desk.hidden = false;
  const isOff = isLost || !screen;
  desk.classList.toggle('off', isOff);
  [live, find('timer'), find('tools'), find('pages'), find('all'), find('scores')].forEach((part) => { part.inert = isOff; });
  find('status').className = isOff ? 'bad' : '';
  find('status-text').textContent = isLost ? 'Lost' : screen ? 'Connected' : 'No screen';
  find('playing').textContent = page ? page.label : 'Nothing yet';
  once('alerts', [isLost, screen, stage.black, stage.sound], () => drawAlerts(state));
  once('live', [stage.page, stage.from, stage.loading, stage.actions, stage.answer, stage.note, stage.worth, (stage.worth || stage.actions.some(({ id }) => id === 'again')) && [stage.teams, player], missing], () => drawLive(state, page));
  once('scores', [stage.teams, stage.scoring, amount, isNaming, confirmFor], () => drawScorer(stage));
  once('more', [pairing?.place, pairing?.link, guests, state.network], () => drawMore(state));
  once('tools', [stage.page, stage.loading, stage.black, confirmFor === 'restart'], () => drawTools(state, page));
  once('all', [stage.loading, confirmFor === 'restart-all'], () => drawRestartAll(state));
  once('pages', [stage.page, missing], () => drawPages(state));
  once('timer', [stage.timer && [stage.timer.total, stage.timer.running, stage.timer.left === 0], seconds], () => drawTimer(state));
  const clock = find('timer').querySelector('.clock');
  if (clock) clock.textContent = clockText(stage.timer.left);
}

addEventListener('keydown', (event) => {
  if (desk.dataset.tab !== 'live' || event.target.closest?.('input, textarea')) return;
  if (!state || isLost || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
  const isPress = event.key === ' ' || event.key === 'Enter';
  if (isPress && event.target.closest?.('button')) return;
  const { stage } = state;
  const page = findPage(stage.page);
  let command = null;
  if (event.key === '.') command = { type: 'black', on: !stage.black };
  else if (page?.kind === 'game' && event.key === 'ArrowLeft') command = { type: 'undo' };
  else {
    const wanted = isPress || event.key === 'ArrowRight'
      ? stage.actions.find(({ main }) => main)
      : stage.actions.find(({ key }) => key?.toLowerCase() === event.key.toLowerCase());
    if (wanted) command = { type: 'act', action: wanted.id };
  }
  if (!command) return;
  event.preventDefault();
  press(command);
});
desk.querySelectorAll('[data-open]').forEach((tab) => tab.addEventListener('click', () => openTab(tab.dataset.open)));
find('door-again').addEventListener('click', connect);
addEventListener('online', () => stream?.wake());
addEventListener('offline', () => stream?.lost());
addEventListener('pageshow', () => stream?.wake());
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) stream?.wake();
});
addEventListener('hashchange', () => {
  const next = readCode();
  if (!next) return;
  code = next;
  state = null;
  drawn = {};
  stream?.stop();
  connect();
});

openTab('live');
connect();
