import { mountGame } from './kit.js';
import { inTime, loadQuestions } from './load-questions.js';
import { raceOf } from '../buzzer/host.js';
import { wordPlay } from './plays.js';
import { wordWar } from './round-2-content.js';
import { createClock } from './round-2-game-clock.js';
import { CLUE_SOUND, WORDS, dressWord, pointsFor, pointsLeft } from './round-2-game-data.js';
import { createLetters } from './round-2-game-letters.js';
import { createWordWar } from './round-2-game-rules.js';

let words = WORDS;
const { rules, canShuffle, wordOnBoard } = createWordWar(() => words);

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const HELD = 'celebrity-bluff:round-2-game:held';
const part = (tag, name) => Object.assign(document.createElement(tag), { className: name });

const panel = part('div', 'war-panel');
const clue = part('div', 'war-clue');
const host = part('div', 'war-letters');
host.setAttribute('role', 'img');
panel.append(clue, host);

const REST = 400;
const ENTER = 450;
const letters = createLetters(host);
let clearedAt = -REST;
const clock = createClock(() => game.act('shuffle', { auto: true }));
let held = readHeld();
let running = false;

function readHeld() {
  try {
    return sessionStorage.getItem(HELD) === 'yes';
  } catch {
    return false;
  }
}

function keepHeld(value) {
  held = value;
  try {
    sessionStorage.setItem(HELD, value ? 'yes' : 'no');
  } catch {
    return;
  }
}

const seen = (state) => (held && canShuffle(state) ? { ...state, paused: true } : state);
const sameLetters = (a, b) => a.phase === 'scramble' && b.phase === 'scramble' && a.word === b.word && a.step === b.step;

function setClock(state, cause) {
  running = canShuffle(state) && !state.paused;
  if (!canShuffle(state)) clock.clear();
  else if (cause === 'pause') clock.hold();
  else if (!(cause === 'resume' && clock.left)) clock.set(words[state.word].holds[state.step]);
  if (running && !document.hidden) clock.go();
}

function drawClue(word, visible) {
  clue.hidden = !visible;
  clue.textContent = visible ? word.clue : '';
  if (!visible) return;
  clue.style.setProperty('--size', word.clueSize / 9.6);
  clue.style.color = word.clueColour;
  fitClue();
}

function fitClue() {
  if (panel.hidden || clue.hidden) return;
  clue.style.fontSize = '';
  let size = parseFloat(getComputedStyle(clue).fontSize);
  while (size > 12 && (clue.scrollWidth > clue.clientWidth || clue.offsetWidth > panel.clientWidth || clue.offsetHeight > panel.clientHeight)) {
    size *= 0.94;
    clue.style.fontSize = `${size}px`;
  }
}

function drawPanel(word, state, empty, cause) {
  panel.hidden = empty;
  drawClue(word, state.phase === 'clue');
  if (cause === 'clue') {
    panel.animate([{ transform: 'translateX(-105vw)' }, { transform: 'none' }], { duration: calm.matches ? 1 : ENTER, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
  }
}

function view(board, saved, { before, cause }) {
  if (!panel.isConnected) board.append(panel);
  if (cause === 'undo') keepHeld(canShuffle(saved));
  else if (cause !== 'open') keepHeld(false);
  const state = seen(saved);
  const word = words[state.word];
  const onlyPause = before && sameLetters(before, saved);

  const empty = state.phase === 'ready' || state.phase === 'over';
  drawPanel(word, state, empty, cause);
  if (cause === 'next') clearedAt = performance.now();
  const text = wordOnBoard(state);
  if (!text) letters.clear();
  else if (!onlyPause) {
    const typed = cause === 'scramble' || cause === 'shuffle' || cause === 'reveal';
    letters.show(word, text, { typed, flashing: cause === 'reveal' });
  }

  setClock(state, cause);
  if (cause === 'undo' && onlyPause) queueMicrotask(() => game.undo());
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) clock.hold();
  else if (running) clock.go();
});
addEventListener('resize', () => {
  letters.resize();
  fitClue();
});

async function loadWords() {
  words = (await loadQuestions('round-2-game', wordWar, words)).map(dressWord);
}

await loadWords();
await inTime(Promise.allSettled([document.fonts.load("10px 'Gill Sans Ultra Bold'"), document.fonts.load("10px 'Montserrat Black'"), document.fonts.load("10px 'Anton'")]));

const game = mountGame({
  name: 'round-2-game',
  rules: {
    ...rules,
    actions: (state) => rules.actions(seen(state)),
    act: (state, id) => (id === 'clue' && performance.now() - clearedAt < REST ? state : rules.act(seen(state), id)),
  },
  view,
  sound: (before, after) => (before.phase === 'ready' && after.phase === 'clue' ? CLUE_SOUND : undefined),
});

game.answer = () => (game.state.phase === 'over' ? '' : words[game.state.word].answer);

game.play = () => wordPlay(seen(game.state), words);
game.race = () => raceOf(game.state);

game.worth = () => {
  const { run, word, phase } = game.state;
  return phase === 'answer' ? { key: `${run}:word-${word}`, amount: pointsFor(words, word), left: pointsLeft(words, word), next: word < words.length - 1 ? 'word' : 'end' } : null;
};

game.refresh = async () => {
  const count = words.length;
  await loadWords();
  if (words.length < count) game.restart();
  else view(document.getElementById('board'), game.state, { before: null, cause: 'open' });
};
