import { wordShape } from './word-shapes.js';
import { mountGame } from './kit.js';
import { inTime, loadQuestions } from './load-questions.js';
import { fit, fitAll, isTall, unit } from './round-3-fit.js';
import { tenPlay } from './plays.js';
import { saveResult } from './results.js';
import { SAMPLE, filled, top10 } from './top-10-content.js';
import { createTopTen } from './top-10-rules.js';

const LOCK_SOUND = '/game/round-3/pick.wav';
const FADE = 350;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let statements = filled(SAMPLE);
let scene = null;
let shown = '';
const rules = createTopTen(() => statements);

function part(tag, name, text = '') {
  return Object.assign(document.createElement(tag), { className: name, textContent: text });
}

async function load() {
  statements = filled(await loadQuestions('top-10', top10, SAMPLE));
}

function buildStatement({ text }, calls) {
  const next = part('div', 'top-ten');
  const box = part('h1', 'statement');
  const words = part('span', 'words', text);
  const row = part('div', calls.length === 1 ? 'calls one' : 'calls');
  box.append(words);
  row.append(...calls.map((call) => {
    const node = part('strong', 'call');
    node.append(wordShape(call));
    return node;
  }));
  next.append(box, row);
  fit(box, words, () => (isTall() ? innerWidth * 0.08 : unit() * 7.2));
  return next;
}

function view(board, state, { before, cause }) {
  const { begun, at, calls, opened } = state;
  saveResult('ten', rules.resultOf(state), { isPlaying: begun });
  const isLanding = !begun || (rules.isReview(state) && !opened);
  const statement = statements[at];
  const options = opened ? [calls[at]] : ['FACT', 'BLUFF'];
  const name = isLanding ? 'landing' : `${at} ${options} ${statement.text}`;
  const moving = Boolean(before) && !['undo', 'restart'].includes(cause) && !calm.matches;
  if (shown !== name) {
    const old = scene;
    scene = isLanding ? part('div', 'landing') : buildStatement(statement, options);
    shown = name;
    board.querySelectorAll('.leaving').forEach((node) => node.remove());
    board.append(scene);
    fitAll();
    if (old && moving && !['fact', 'bluff'].includes(cause)) {
      old.classList.add('leaving');
      old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE, fill: 'forwards' }).finished.then(() => old.remove()).catch(() => {});
      scene.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE });
    } else old?.remove();
  }
  const stamp = scene.querySelector('.stamp');
  if (isLanding || !state.shown.includes(at)) stamp?.remove();
  else if (!stamp) {
    const mark = part('strong', `stamp ${statement.answer.toLowerCase()}`);
    mark.append(wordShape(statement.answer));
    scene.querySelector('.call').append(mark);
    if (moving) mark.animate([{ opacity: 0, scale: 1.8 }, { opacity: 1, scale: 1 }], { duration: 320, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.15)' });
  }
}

await load();
await inTime(Promise.allSettled([document.fonts.load("10px 'Gill Sans Ultra Bold'"), document.fonts.load("10px 'Anton'"), document.fonts.load("10px 'Montserrat Black'")]));

const game = mountGame({
  name: 'top-10',
  rules,
  view,
  sound(before, after) {
    if (after.calls.length > before.calls.length) return LOCK_SOUND;
    return after.shown.length > before.shown.length ? `/game/round-3/${statements[after.at].answer.toLowerCase()}.wav` : undefined;
  },
});
const isOnStatement = () => game.state.begun && (!rules.isReview(game.state) || game.state.opened);
game.answer = () => (isOnStatement() ? statements[game.state.at].answer : '');
game.note = () => (isOnStatement() ? `Statement ${game.state.at + 1} of ${statements.length}: ${statements[game.state.at].text}` : '');
game.play = () => tenPlay(game.state, statements);
game.refresh = async () => {
  const count = statements.length;
  await load();
  if (statements.length !== count) game.restart();
  else view(document.getElementById('board'), game.state, { before: null, cause: 'open' });
};
