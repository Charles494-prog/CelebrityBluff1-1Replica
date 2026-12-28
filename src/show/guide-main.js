import { createBuzzerHost } from '../buzzer/host.js';
import { USUAL_AMOUNT } from '../game/scoreboard-data.js';
import { createCalls, createDesk, isCall } from './desk.js';
import { USUAL_SECONDS, guideStep, lostStep } from './guide.js';
import { TITLES, createNames, createSheets } from './guide-sheets.js';
import { createView, patchCount } from './guide-view.js';
import { openStream, post, randomId } from './link.js';
import { findPage } from './pages.js';
import { createSetup } from './setup.js';
import { clockText } from './timer.js';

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
const SETTLE = 350;
const QUESTIONS = 'questions';
const AFTER_TAP = 300;
const AFTER_PRESS = 150;
const pause = (time) => new Promise((done) => { setTimeout(done, time); });

const find = (id) => document.getElementById(id);
const isHome = ['127.0.0.1', 'localhost'].includes(location.hostname);
const [desk, stepNode, sheetNode, setupNode, askNode, noteNode] = ['desk', 'step', 'sheet', 'setup', 'ask', 'note'].map(find);

const proofs = {};
const proof = () => { proofs[code] ??= randomId(43); return proofs[code]; };
let code = readCode();
let stream = null;
let state = null;
let isLost = false;
let sheet = null;
let step = null;
let drawn = {};
let noteTimer = 0;
let settleTimer = 0;
let agreed = null;
let askedAt = '';
let opener = null;
let names = [];
let nameTimer = 0;
let naming = null;

function readCode() {
  const found = new URLSearchParams(location.hash.slice(1)).get('k');
  if (location.hash) history.replaceState(null, '', location.pathname);
  return found && /^[\w-]{43}$/.test(found) ? found : found === null ? null : 'x'.repeat(43);
}

function note(text) {
  clearTimeout(noteTimer);
  noteNode.textContent = text;
  noteNode.classList.toggle('on', text !== '');
  if (text) noteTimer = setTimeout(() => note(''), 5_000);
}

const buzzer = createBuzzerHost({ send: (body) => post('/api/controller', body), onChange: () => draw() });
const sender = createDesk({ send: (command) => post('/api/controller', command), onBusy: (busy) => desk.classList.toggle('busy', busy) });
const answers = createCalls({
  stage: () => (isLost || !state?.screen ? null : state.stage),
  async send(command, rev) {
    while (sender.busy) await pause(20);
    return sender.press(command, rev, { isSure: true });
  },
  onChange: () => draw(),
  onFail: (reason) => note(NOTES[reason] ?? NOTES.offline),
});

const tools = {
  run,
  rename,
  open: openSheet,
  note,
  post: (body) => post('/api/controller', body),
  stage: () => state.stage,
  seconds: USUAL_SECONDS,
  isTyping: false,
  amount: USUAL_AMOUNT,
  isOtherAmount: false,
  get buzzer() {
    return buzzer.state;
  },
  setSeconds(seconds, isTyping = false) {
    Object.assign(tools, { seconds, isTyping });
    draw();
  },
  setAmount(amount, isOtherAmount = false) {
    Object.assign(tools, { amount, isOtherAmount });
    draw();
  },
};
const stepNames = createNames(tools);
const sheetNames = createNames(tools);
const view = createView({ __proto__: tools, names: () => stepNames(state.stage) });
const drawSheet = createSheets({ __proto__: tools, names: sheetNames }, view);
const setup = createSetup({ root: setupNode, note });

function showDoor(reason, again = false) {
  const [title, text] = DOOR[reason];
  stream?.stop();
  stream = null;
  desk.hidden = true;
  if (askNode.open) askNode.close();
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
      if (buzzer.receive(message) || message.type !== 'state') return;
      isLost = false;
      state = message;
      setup.newest(message.questions);
      draw();
    },
  });
}

const placeNow = () => JSON.stringify([step?.key, state?.stage.teams.map(({ name }) => name)]);

function confirm({ title, text, yes }, work) {
  find('ask-title').textContent = title;
  find('ask-text').textContent = text;
  find('ask-yes').textContent = yes;
  agreed = work;
  askedAt = placeNow();
  if (!askNode.open) askNode.showModal();
  find('ask-no').focus();
}

async function send(button, isSure = false) {
  const { command, buzz } = button;
  if (buzz) return buzzer.press(buzz);
  return sender.press(command, state.stage.rev, { isSure });
}

function rename(command) {
  names.push(command);
  clearTimeout(nameTimer);
  nameTimer = setTimeout(sendNames, AFTER_TAP);
}

function sendNames() {
  clearTimeout(nameTimer);
  naming ??= (async () => {
    while (names.length) {
      const command = names.shift();
      while (sender.busy) await pause(20);
      if (isLost || !state?.screen) {
        note(NOTES.offline);
        continue;
      }
      const { rev } = state.stage;
      const result = await sender.press(command, rev, { isSure: true });
      if (!result.ok) note(NOTES[result.reason] ?? NOTES.offline);
      for (let i = 0; result.ok && i < 75 && state?.stage.rev === rev; i += 1) await pause(20);
    }
  })().finally(() => { naming = null; });
  return naming;
}

async function run(button, node = null, isSure = false) {
  if (names.length || naming) {
    await sendNames();
    isSure = true;
  }
  if (isLost || !state?.screen) return;
  if (isCall(state.stage, button.command)) {
    if (!answers.press(button.command)) return;
    navigator.vibrate?.(12);
    note('');
    node?.classList.add('pressed');
    await pause(AFTER_PRESS);
    node?.classList.remove('pressed');
    return;
  }
  if (answers.work) {
    await answers.work;
    isSure = true;
    if (isLost || !state?.screen) return;
  }
  if (button.ask) {
    confirm(button.ask, () => run({ ...button, ask: null }));
    return;
  }
  node?.classList.add('pressed');
  const result = await send(button, isSure);
  node?.classList.remove('pressed');
  if (result.reason === 'double') return;
  if (result.ok) {
    navigator.vibrate?.(12);
    note(button.done ?? '');
    if (button.leave) closeSheets();
  } else if (button.command?.type === 'undo' && result.reason === 'nothing') note('There is nothing to undo.');
  else note(NOTES[result.reason] ?? NOTES.offline);
}

function openSheet(name) {
  opener = document.activeElement?.textContent ?? null;
  history.pushState({ sheet: name, depth: (history.state?.depth ?? 0) + 1 }, '');
  showSheet(name);
}

function showSheet(name) {
  sheet = Object.hasOwn(TITLES, name ?? '') ? name : null;
  drawn = {};
  if (!sheet) find('sheet-body').replaceChildren();
  note('');
  if (sheet === QUESTIONS) setup.open();
  draw();
  scrollTo(0, 0);
  if (sheet) find('sheet-title').focus({ preventScroll: true });
  else [...stepNode.querySelectorAll('button')].find((node) => node.textContent === opener)?.focus({ preventScroll: true });
}

function closeSheets() {
  const depth = history.state?.depth ?? 0;
  if (depth) history.go(-depth);
  else if (sheet) showSheet(null);
}

function once(name, value, work) {
  const text = JSON.stringify(value);
  if (drawn[name] === text) return false;
  drawn[name] = text;
  work();
  return true;
}

function replace(node, ...children) {
  const isStill = children.length === node.childNodes.length && children.every((child, i) => child === node.childNodes[i]);
  if (isStill) return;
  const at = [...node.querySelectorAll('button')].indexOf(document.activeElement);
  node.replaceChildren(...children);
  if (at >= 0) node.querySelectorAll('button')[at]?.focus({ preventScroll: true });
}

function settle() {
  clearTimeout(settleTimer);
  find('act').inert = true;
  settleTimer = setTimeout(() => { find('act').inert = false; }, SETTLE);
}

function drawAlerts({ stage, screen }) {
  const alerts = [];
  const isOff = isLost || !screen;
  if (stage.black && !isOff) alerts.push(['The screen is black', 'The class sees nothing now.', { label: 'Show the screen', command: { type: 'black', on: false } }]);
  if (!stage.sound && !isOff && step.key !== 'start') alerts.push(['The sound is off', 'Click once on the big screen with the computer’s mouse.']);
  find('alerts').replaceChildren(...alerts.map(([title, text, button]) => {
    const box = document.createElement('div');
    box.className = 'alert';
    const words = document.createElement('p');
    words.append(Object.assign(document.createElement('strong'), { textContent: title }), text);
    box.append(words, ...(button ? [view.drawSecond(button)] : []));
    return box;
  }));
}

function drawTimer(place, name, timer) {
  once(name, timer && [timer.total, timer.running, timer.left === 0], () => place.replaceChildren(...(timer ? [view.drawClock(timer)] : [])));
  const number = place.querySelector('.clock b');
  if (number && timer) number.textContent = clockText(timer.left);
}

const keepNames = (text) => state.stage.teams.filter(({ name }) => name.length < 12).reduce((words, { name }) => words.replaceAll(name, name.replaceAll(' ', '\u00a0')), text.replace(/\b(Round|Top|Word) (\d+)/g, '$1\u00a0$2'));

function drawStep() {
  const { stage, screen } = state;
  const before = step?.key;
  const now = guideStep({ stage: answers.seen(stage), missing: state.missing, buzzer: buzzer.state, seconds: tools.seconds });
  step = isLost || !screen ? lostStep(now, isLost) : now;
  if (step.say) step = { ...step, say: keepNames(step.say) };
  const isOff = isLost || !screen;
  stepNode.dataset.step = step.key;
  once('place', [step.part, step.at], () => {
    find('part').textContent = step.part;
    find('at').textContent = step.at;
  });
  const title = keepNames(step.title);
  if (find('title').textContent !== title) find('title').textContent = title;
  find('hint').textContent = step.hint;
  find('hint').hidden = !step.hint;
  once('alerts', [stage.black, stage.sound, isOff, step.key === 'start'], () => drawAlerts(state));
  drawTimer(find('clock'), 'clock', isOff ? null : stage.timer);
  const extra = [step.body, step.after].flat().map(({ type }) => type);
  const more = [
    extra.includes('names') && [stage.teams, stage.scoring],
    extra.includes('seconds') && [tools.seconds, tools.isTyping],
    extra.some((type) => ['ways', 'code', 'phones'].includes(type)) && [buzzer.state?.mode, buzzer.state?.link, buzzer.state?.code],
  ];
  const { body, say, secret, after, main, more: seconds, calls, judges, choices } = step;
  const isNew = before !== step.key;
  once('body', [step.key, step.first, body, say, secret, after, more], () => {
    find('body').className = `body has-${step.key}`;
    replace(find('body'), ...view.body(step));
  });
  if (once('act', [step.key, main, seconds, calls, judges, choices], () => find('act').replaceChildren(...view.act(step))) && before) settle();
  if (isNew && before) scrollTo(0, 0);
  find('undo').disabled = isOff || !step.undo;
  find('scenes').disabled = isOff;
  find('more').disabled = isOff;
}

function draw() {
  if (!state) return;
  find('door').hidden = true;
  desk.hidden = false;
  const isOff = isLost || !state.screen;
  if (isOff && sheet && sheet !== QUESTIONS) closeSheets();
  drawStep();
  if (askNode.open && (isOff || askedAt !== placeNow())) askNode.close();
  stepNode.hidden = sheet !== null;
  sheetNode.hidden = sheet === null;
  document.querySelectorAll('.net').forEach((node) => {
    node.classList.toggle('bad', isOff);
    node.textContent = isLost ? 'Not connected' : state.screen ? 'Connected' : 'No screen';
  });
  (sheet ? sheetNode : find('dock')).prepend(noteNode);
  if (!sheet) return;
  find('sheet-title').textContent = TITLES[sheet];
  find('sheet-back').textContent = ['more', 'jump'].includes(sheet) ? 'Close' : 'Back';
  sheetNode.dataset.sheet = sheet;
  setupNode.hidden = sheet !== QUESTIONS;
  find('sheet-body').hidden = sheet === QUESTIONS;
  if (sheet === QUESTIONS) return;
  const { stage, guests, network, missing, connect: pairing } = state;
  const calm = { ...buzzer.state, left: 0, turn: 0 };
  const needs = {
    more: [stage.page, stage.timer && [stage.timer.total, stage.timer.running, stage.timer.left === 0], guests, network, calm],
    scores: [stage.teams, stage.scoring, tools.amount, tools.isOtherAmount],
    teams: [stage.teams, stage.scoring],
    timer: [stage.timer && [stage.timer.total, stage.timer.running, stage.timer.left === 0], tools.seconds, tools.isTyping],
    jump: [stage.page, missing, stage.prizes],
    phones: [guests, pairing],
    buzzers: [calm],
    group: [step.group],
  }[sheet];
  once('sheet', [sheet, needs], () => replace(find('sheet-body'), ...drawSheet(sheet, { ...state, buzzer: buzzer.state, step })));
  const clock = find('sheet-body').querySelector('.clock b');
  if (clock && stage.timer) clock.textContent = clockText(stage.timer.left);
}

setInterval(() => patchCount(stepNode.querySelector('.count'), buzzer.state, buzzer.left), 100);

addEventListener('keydown', (event) => {
  if (sheet || askNode.open || event.target.closest?.('input, textarea')) return;
  if (!state || !step || isLost || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
  const isPress = event.key === ' ' || event.key === 'Enter';
  if (isPress && event.target.closest?.('button')) return;
  const { stage } = state;
  const isGame = findPage(stage.page)?.kind === 'game';
  let button = null;
  if (event.key === '.') button = { command: { type: 'black', on: !stage.black } };
  else if (event.key === 'ArrowLeft') button = { command: { type: 'undo' } };
  else if (isPress || event.key === 'ArrowRight') button = step.main?.off ? null : step.main;
  else if (isGame) {
    const wanted = stage.actions.find(({ key }) => key?.toLowerCase() === event.key.toLowerCase());
    if (wanted) button = { command: { type: 'act', action: wanted.id } };
  }
  if (!button) return;
  event.preventDefault();
  run(button);
});

find('undo').addEventListener('click', () => run({ command: { type: 'undo' } }, find('undo')));
find('scenes').addEventListener('click', () => openSheet('jump'));
find('more').addEventListener('click', () => openSheet('more'));
find('sheet-back').addEventListener('click', () => ((history.state?.depth ?? 0) ? history.back() : showSheet(null)));
find('ask-no').addEventListener('click', () => askNode.close());
find('ask-yes').addEventListener('click', () => {
  const work = agreed;
  askNode.close();
  work?.();
});
askNode.addEventListener('close', () => { agreed = null; });
askNode.addEventListener('click', (event) => { if (event.target === askNode) askNode.close(); });
addEventListener('popstate', () => { if (state) showSheet(history.state?.sheet ?? null); });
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
  step = null;
  drawn = {};
  stream?.stop();
  connect();
});

if (history.state?.sheet) history.replaceState(null, '');
connect();
