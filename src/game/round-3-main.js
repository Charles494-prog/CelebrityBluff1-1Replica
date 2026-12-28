import { wordShape } from './word-shapes.js';
import { mountGame, playSound } from './kit.js';
import { loadQuestions } from './load-questions.js';
import { fourPlay } from './plays.js';
import { finalFour } from './round-3-content.js';
import { FACT, TOPICS } from './round-3-data.js';
import { fit, fitAll, isTall, unit } from './round-3-fit.js';
import { createFinalFour, resultOf } from './round-3-rules.js';
import { saveResult } from './results.js';

let topics = TOPICS;
const { rules, choicesOf } = createFinalFour(() => topics);

const SOUND = {
  pick: '/game/round-3/pick.wav',
  choice: '/game/round-3/choice.wav',
  FACT: '/game/round-3/fact.wav',
  BLUFF: '/game/round-3/bluff.wav',
};
const MOVE = 760;
const OVERLAP = 170;
const GLIDE = 'cubic-bezier(0.5, 0, 0.16, 1)';
const calm = matchMedia('(prefers-reduced-motion: reduce)');

let scene = null;
let sceneName = '';
let timer = 0;

function make(tag, name, text) {
  const node = document.createElement(tag);
  node.className = name;
  if (text === undefined) return node;
  const words = document.createElement('span');
  words.className = 'words';
  words.textContent = text;
  node.append(words);
  return node;
}

function sized(node, wide, tall) {
  fit(node, node.firstChild, () => (isTall() ? innerWidth / 100 * tall : unit() * wide));
  return node;
}

function buildTopics() {
  const list = make('div', 'scene topics');
  const rows = topics.length > 4 ? Math.ceil(topics.length / 2) : topics.length;
  list.classList.toggle('pairs', topics.length > 4);
  list.style.setProperty('--rows', rows);
  list.style.setProperty('--tall', Math.max(rows, 3));
  topics.forEach(({ name }) => list.append(sized(make('div', 'topic', name), 5, 9.5)));
  return list;
}

function buildQuestion({ topic }) {
  const holder = make('div', 'scene alone');
  holder.append(sized(make('h1', 'question', topics[topic].question), 5.6, 8.8));
  return holder;
}

function buildBoard(state) {
  const bonus = state.phase === 'bonus';
  const holder = make('div', `scene play ${bonus ? 'four' : 'six'}`);
  const topic = topics[state.topic];
  holder.append(sized(make('h1', 'title', bonus ? topic.bonus.question : topic.question), bonus ? 5 : 4.1, 6.4));
  const grid = make('div', 'grid');
  choicesOf(state).forEach(({ text }) => grid.append(sized(make('div', 'choice', text), bonus ? 4.4 : 3.75, 6.2)));
  holder.append(grid);
  return holder;
}

function nameOf({ phase, topic }) {
  if (phase === 'topics') return phase;
  return `${phase === 'intro' ? 'board' : phase}-${topic}`;
}

function change(board, state, moving) {
  const old = scene;
  scene = state.phase === 'topics' ? buildTopics() : state.phase === 'question' ? buildQuestion(state) : buildBoard(state);
  sceneName = nameOf(state);
  board.querySelectorAll('.leaving').forEach((node) => node.remove());
  if (old && moving) {
    old.inert = true;
    old.classList.remove('entering');
    old.classList.add('leaving');
    setTimeout(() => old.remove(), calm.matches ? 0 : 320);
  } else old?.remove();
  if (moving) scene.classList.add('entering');
  board.append(scene);
  fitAll();
}

function homeOf(spot, i) {
  const frame = scene.getBoundingClientRect();
  const from = scene.querySelectorAll(':scope > .grid .choice')[i].getBoundingClientRect();
  const x = from.left + from.width / 2 - frame.left - spot.offsetLeft - spot.offsetWidth / 2;
  const y = from.top + from.height / 2 - frame.top - spot.offsetTop - spot.offsetHeight / 2;
  return `translate(${x}px, ${y}px) scale(${from.width / spot.offsetWidth})`;
}

function addSpot(state, i) {
  const spot = make('div', 'choice spot', choicesOf(state)[i].text);
  scene.append(spot);
  return sized(spot, 5.82, 11);
}

function sendHome(state, i) {
  const spot = scene.querySelector('.spot:not(.homing)') ?? addSpot(state, i);
  const { transform, opacity } = getComputedStyle(spot);
  spot.getAnimations().forEach((animation) => animation.cancel());
  spot.classList.add('homing');
  spot.animate([{ transform }, { transform: homeOf(spot, i) }], { duration: MOVE, easing: GLIDE, fill: 'forwards' });
  spot.animate([{ opacity }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.78 }, { opacity: 0 }], { duration: MOVE * 1.25, fill: 'forwards' }).finished
    .then(() => spot.remove())
    .catch(() => {});
}

function bringOut(state, i, delay) {
  const spot = addSpot(state, i);
  spot.animate([{ transform: homeOf(spot, i) }, { transform: 'none' }], { duration: MOVE, delay, easing: GLIDE, fill: 'backwards' });
  spot.animate([{ opacity: 0 }, { opacity: 1 }], { duration: MOVE * 0.3, delay, fill: 'backwards' });
}

function drawTopics(state) {
  scene.querySelectorAll('.topic').forEach((node, i) => {
    node.classList.toggle('picked', state.topic === i);
    const used = state.used.includes(i);
    node.classList.toggle('used', used && state.topic !== i);
  });
}

function drawIntro(state, before, moving) {
  scene.classList.add('blurred');
  if (!moving) {
    addSpot(state, state.step);
    return;
  }
  const following = before.phase === 'intro';
  const delay = following ? OVERLAP : 200;
  if (following) sendHome(state, before.step);
  bringOut(state, state.step, delay);
  timer = setTimeout(playSound, delay, SOUND.choice);
}

function clearUp() {
  const veil = scene.cloneNode(true);
  veil.querySelectorAll('.spot').forEach((spot) => spot.remove());
  veil.classList.remove('entering');
  veil.classList.add('veil');
  veil.inert = true;
  scene.append(veil);
  scene.classList.remove('blurred');
  veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: MOVE * 0.8, delay: 60, easing: 'ease-in-out', fill: 'both' }).finished
    .then(() => veil.remove())
    .catch(() => {});
}

function drawPlay(state, before, moving) {
  if (moving && before.phase === 'intro') {
    clearUp();
    sendHome({ ...state, phase: 'board' }, before.step);
  }
  scene.classList.remove('blurred');
  const choices = choicesOf(state);
  scene.querySelectorAll(':scope > .grid .choice').forEach((node, i) => {
    const shown = state.shown.includes(i);
    node.classList.toggle('picked', state.picks.includes(i));
    node.classList.toggle('shown', shown);
    const stamp = node.querySelector('.stamp');
    if (!shown) stamp?.remove();
    else if (!stamp) {
      const mark = make('strong', `stamp ${choices[i].answer === FACT ? 'fact' : 'bluff'}`);
      mark.append(wordShape(choices[i].answer));
      if (moving) mark.classList.add('landing');
      node.append(mark);
    }
  });
}

function view(board, state, { before, cause }) {
  if (state.phase !== 'topics' || cause === 'restart') saveResult('four', resultOf(state, topics));
  clearTimeout(timer);
  const moving = Boolean(before) && cause !== 'undo' && cause !== 'restart' && !calm.matches;
  if (!moving || state.phase === 'topics') board.querySelectorAll('.spot, .veil').forEach((node) => node.remove());
  if (nameOf(state) !== sceneName) change(board, state, moving);
  if (state.phase === 'topics') drawTopics(state);
  else if (state.phase === 'intro') {
    drawIntro(state, before, moving);
    if (calm.matches && before && cause !== 'undo' && cause !== 'restart') timer = setTimeout(playSound, 0, SOUND.choice);
  } else if (state.phase !== 'question') drawPlay(state, before, moving);
}

function sound(before, after) {
  if (after.phase === 'topics' && after.topic !== null) return SOUND.pick;
  if (after.phase !== 'board') return null;
  if (after.picks.length > before.picks.length) return SOUND.pick;
  if (after.shown.length > before.shown.length) return SOUND[choicesOf(after)[after.shown.at(-1)].answer];
  return null;
}

topics = await loadQuestions('round-3', finalFour, topics);
const game = mountGame({ name: 'round-3', rules, view, sound });

game.answer = () => (game.state.phase === 'intro' ? choicesOf(game.state)[game.state.step].answer : '');

game.play = () => fourPlay(game.state, topics);

game.clock = (on) => {
  const { classList } = document.documentElement;
  if (classList.contains('with-clock') === Boolean(on)) return;
  classList.toggle('with-clock', Boolean(on));
  fitAll();
};

game.refresh = async () => {
  const count = topics.length;
  topics = await loadQuestions('round-3', finalFour, topics);
  sceneName = '';
  if (topics.length < count) {
    game.restart();
    return;
  }
  view(document.getElementById('board'), game.state, { before: null, cause: 'open' });
};
