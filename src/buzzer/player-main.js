import { openStream, post } from '../show/link.js';
import { BUZZES, DOOR, NOTICES, WORDS, cleanCode, isCode, wordsFor } from './words.js';

const URL_POST = '/api/buzzer';
const HEARTBEAT = 3_500;
const find = (id) => document.getElementById(id);
const screens = ['door', 'choose', 'play'].map(find);

let stream = null;
let look = null;
let heardAt = 0;
let isLost = false;
let isSending = false;
let shown = '';
let ticker = 0;
let heart = 0;
let notSent = false;

function show(id) {
  screens.forEach((node) => { node.hidden = node.id !== id; });
}

function readCode() {
  const found = new URLSearchParams(location.hash.slice(1)).get('j');
  if (location.hash) history.replaceState(null, '', location.pathname);
  return found === null ? null : cleanCode(found);
}

function stop() {
  stream?.stop();
  stream = null;
  clearInterval(heart);
  clearTimeout(ticker);
}

function showDoor(reason) {
  stop();
  look = null;
  shown = '';
  [find('door-title').textContent, find('door-text').textContent] = DOOR[reason] ?? DOOR.none;
  find('door-form').hidden = ['off', 'offline'].includes(reason);
  find('door-again').hidden = !['off', 'offline'].includes(reason);
  show('door');
}

async function join(code) {
  if (!isCode(code)) return showDoor('unknown');
  find('door-title').textContent = 'Connecting…';
  find('door-text').textContent = '';
  find('door-form').hidden = true;
  find('door-again').hidden = true;
  show('door');
  const result = await post(URL_POST, { type: 'join', code }, { limit: 4_000 });
  if (result.ok) return follow();
  return showDoor(DOOR[result.reason] ? result.reason : 'unknown');
}

function accept(next) {
  if (look && next.count <= look.count) return;
  look = next;
  heardAt = performance.now();
  notSent = false;
  draw();
}

function follow() {
  stop();
  stream = openStream('/api/buzzer/events', {
    onLost() {
      isLost = true;
      if (look) draw();
      else [find('door-title').textContent, find('door-text').textContent] = ['Connecting…', DOOR.offline[1]];
    },
    onMessage(message) {
      isLost = false;
      if (message.type === 'gone') showDoor(message.reason);
      else accept(message);
    },
  });
  const mine = stream;
  heart = setInterval(async () => {
    if (!look?.team || isLost) return;
    const { reason } = await post(URL_POST, { type: 'here' }, { tries: 1, limit: 3_000 });
    if (reason === 'offline' && stream === mine && !document.hidden) mine.lost();
  }, HEARTBEAT);
}

const secondsLeft = () => Math.ceil(Math.max(0, look.left - (performance.now() - heardAt)) / 1_000);

function tick() {
  clearTimeout(ticker);
  const counts = !isLost && ['first', 'other', 'early'].includes(look?.view);
  const left = counts ? secondsLeft() : 0;
  find('count').textContent = left && look.view !== 'early' ? String(left) : '';
  if (left) ticker = setTimeout(tick, ((look.left - (performance.now() - heardAt)) % 1_000) + 20);
}

function drawTeams() {
  find('choose-text').textContent = isLost ? WORDS.offline.help() : NOTICES[look.notice] ?? NOTICES[''];
  find('teams').replaceChildren(...look.teams.map(({ id, name, taken }) => {
    const node = document.createElement('button');
    node.type = 'button';
    node.disabled = isLost;
    node.append(Object.assign(document.createElement('b'), { textContent: name }));
    if (taken) node.append(Object.assign(document.createElement('span'), { textContent: 'Has a phone' }));
    node.addEventListener('click', () => choose(id));
    return node;
  }));
  show('choose');
}

function draw() {
  const view = isLost ? 'offline' : look.view;
  if (look.view === 'choose') {
    shown = 'choose';
    drawTeams();
    return;
  }
  const { word, mark, help } = wordsFor(view, look.tie);
  find('play').dataset.view = view;
  find('team').textContent = look.team;
  find('leave').hidden = isLost || !look.canLeave;
  find('word').textContent = word;
  find('mark').querySelector('path').setAttribute('d', mark);
  find('mark').toggleAttribute('hidden', !mark);
  find('buzz').setAttribute('aria-disabled', String(!['ready', 'wait'].includes(view)));
  const text = notSent ? 'That did not arrive. Press again.' : help(look);
  if (find('help').textContent !== text) find('help').textContent = text;
  show('play');
  tick();
  if (shown !== view && BUZZES[view]) navigator.vibrate?.(BUZZES[view]);
  shown = view;
}

async function choose(team) {
  const result = await post(URL_POST, { type: 'team', team }, { limit: 3_000 });
  if (result.look) accept(result.look);
  else if (look?.view === 'choose') find('choose-text').textContent = NOTICES[result.reason] ?? 'That did not work. Try again.';
}

async function leave() {
  const result = await post(URL_POST, { type: 'leave' }, { limit: 3_000 });
  if (result.look) accept(result.look);
}

async function buzz() {
  if (isSending || isLost || !['ready', 'wait'].includes(look?.view)) return;
  isSending = true;
  find('play').classList.add('sending');
  const result = await post(URL_POST, { type: 'buzz', turn: look.turn }, { tries: 1, limit: 2_500 });
  isSending = false;
  find('play').classList.remove('sending');
  if (result.look) accept(result.look);
  else if (result.reason === 'offline' && look) {
    notSent = true;
    draw();
  }
}

find('buzz').addEventListener('pointerdown', (event) => {
  if (event.isPrimary && event.button === 0) buzz();
});
find('buzz').addEventListener('keydown', (event) => {
  if (!event.repeat && ['Enter', ' '].includes(event.key)) {
    event.preventDefault();
    buzz();
  }
});
find('buzz').addEventListener('click', (event) => {
  if (event.detail === 0 && event.pointerType !== 'touch' && event.pointerType !== 'mouse') buzz();
});
find('buzz').addEventListener('contextmenu', (event) => event.preventDefault());
find('leave').addEventListener('click', leave);
find('door-again').addEventListener('click', () => (typed ? join(typed) : follow()));
find('door-code').addEventListener('input', ({ target }) => { target.value = cleanCode(target.value); });
find('door-form').addEventListener('submit', (event) => {
  event.preventDefault();
  typed = cleanCode(find('door-code').value);
  join(typed);
});
addEventListener('hashchange', () => {
  const code = readCode();
  if (code === null) return;
  typed = code;
  join(code);
});
addEventListener('online', () => stream?.wake());
document.addEventListener('visibilitychange', () => {
  if (!stream) return;
  if (document.hidden) {
    stream.stop();
    clearInterval(heart);
    isLost = true;
  } else {
    if (look) draw();
    follow();
  }
});

let typed = readCode();
if (typed === null) follow();
else join(typed);
