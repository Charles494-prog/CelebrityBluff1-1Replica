import { element, fitAll, textBox } from './fact-bluff-dom.js';
import { mountGame } from './kit.js';
import { inTime, loadQuestions } from './load-questions.js';
import { round1 } from './round-1-content.js';
import { BOARDS, CARD_BACK, CARD_FACE, OVAL, SOUNDS } from './round-1-data.js';
import { drawFace } from './round-1-face.js';
import { squarePlay } from './plays.js';
import { chosenTeam, groupOf, keyOf } from './round-1-groups.js';
import { createRules } from './round-1-rules.js';
import { TIE_SAMPLE, tieBreaker, tieRace } from './round-1-tie.js';
import { createReader } from './scoreboard-saved.js';
import { wordShape } from './word-shapes.js';

let boards = BOARDS;
let ties = TIE_SAMPLE;

function loadPictures() {
  [CARD_BACK, CARD_FACE, OVAL, ...boards.flatMap(({ cards }) => cards.map(({ picture }) => picture))].forEach((src) => {
    const image = new Image();
    image.src = src;
    image.decode().catch(() => {});
  });
}

let table = null;
let tableBoard = null;

function drawTable(board) {
  const cards = boards[board].cards.map((card, i) =>
    element(
      'button',
      { class: 'card', type: 'button', style: `--place: ${i - 1}` },
      element(
        'span',
        { class: 'turner' },
        element('span', { class: 'front' }, drawFace(card)),
        element('img', { class: 'back', src: CARD_BACK, alt: '', draggable: 'false' }),
      ),
    ),
  );
  return element('div', { class: 'table' }, ...cards);
}

function showTable(board, state, before, moving) {
  const kept = table?.isConnected && tableBoard === state.board;
  if (!kept) {
    table = drawTable(state.board);
    tableBoard = state.board;
    if (moving && before?.step === 'board') table.classList.add('deal');
    board.replaceChildren(table);
  }
  const { cards } = boards[state.board];
  const hasTeam = chosenTeam(state, scores()) !== null;
  table.classList.toggle('passing', state.step === 'show' && state.shown > 0);
  [...table.children].forEach((node, i) => {
    const used = state.used.includes(i);
    const open = state.step === 'board' && hasTeam && !used;
    node.classList.toggle('big', state.step === 'show' && state.shown === i);
    node.classList.toggle('used', used);
    node.classList.toggle('turning', moving && used && before?.card === i);
    node.toggleAttribute('data-act', open);
    if (open) node.dataset.act = `open-${i + 1}`;
    node.tabIndex = open ? 0 : -1;
    node.setAttribute('aria-disabled', String(!open));
    node.setAttribute('aria-label', `${cards[i].title} ${cards[i].points} POINTS${used ? ', used' : ''}`);
  });
  if (moving && before?.step === 'answer') {
    const oval = element('div', { class: 'oval leaving', 'aria-hidden': 'true' });
    oval.addEventListener('animationend', () => oval.remove());
    board.append(oval);
  }
}

function letters(text) {
  let count = 0;
  return text.split(/(\s+)/).map((part) => {
    if (!part.trim()) return part;
    const word = element('span', { class: 'word' });
    [...part].forEach((letter) => word.append(element('i', { style: `--n: ${count++}` }, letter)));
    return word;
  });
}

function drawAnswer(answer) {
  return element('div', { class: 'answer' }, element('div', { class: 'oval' }, element('div', { class: 'gleam' })), textBox('heading', 'Tamang Sagot', 9.4), textBox('right-answer', answer, 6.4, letters(answer)));
}

function drawChosen(card) {
  return element('div', { class: 'chosen', role: 'img', 'aria-label': `${card.title} ${card.points} POINTS` }, drawFace(card));
}

const drawCall = (word) => element('div', { class: `call ${word.toLowerCase()}` }, textBox('', word, 20.7, [wordShape(word)]));

function drawTie({ at, phase }) {
  const { text, answer } = ties[0].statements[at];
  if (phase === 'shown') return drawCall(answer);
  return textBox(`panel question${phase === 'ready' ? ' tie' : ''}`, phase === 'open' ? text : 'TIE BREAKER', phase === 'open' ? 6.6 : 12);
}

function view(board, state, { before, cause }) {
  const moving = Boolean(before) && cause !== 'undo' && cause !== 'restart';
  board.classList.toggle('still', !moving);
  if (state.step === 'show' || state.step === 'board') {
    showTable(board, state, before, moving);
    return;
  }
  if (before?.step === 'question' && state.step === 'question' && cause !== 'restart') return;
  if (state.step === 'tie') {
    if (before?.step === 'tie' && before.tie.phase === state.tie.phase && before.tie.at === state.tie.at) return;
    board.replaceChildren(drawTie(state.tie));
    fitAll(board);
    return;
  }
  const card = boards[state.board].cards[state.card];
  const screens = {
    card: () => drawChosen(card),
    question: () => textBox('panel question', card.question, 6.6),
    call: () => drawCall(state.call),
    answer: () => drawAnswer(card.answer),
  };
  board.replaceChildren(screens[state.step]());
  fitAll(board);
}

function sound(before, after) {
  if (after.step === 'show' && after.shown >= 0) return SOUNDS.reveal;
  if (after.step === 'card') return SOUNDS.card;
  if (after.step === 'call') return SOUNDS[after.call];
  if (after.step === 'tie') return { ready: SOUNDS.card, open: SOUNDS.reveal, shown: SOUNDS[ties[0].statements[after.tie.at].answer] }[after.tie.phase];
  return null;
}

[boards, ties] = await Promise.all([loadQuestions('round-1', round1, boards), loadQuestions('tie-breaker', tieBreaker, ties)]);
loadPictures();
await inTime(document.fonts.load("1em 'Anton'"));

const scores = createReader(localStorage);
const rules = createRules(() => boards, scores, () => ties[0].statements);
const game = mountGame({ name: 'round-1', rules, view, sound });

game.worth = () => {
  const { board, card, step, used } = game.state;
  if (!['call', 'answer'].includes(step)) return null;
  const { cards } = boards[board];
  const isSetOver = used.length === cards.length - 1;
  const next = !isSetOver ? 'square' : board < boards.length - 1 ? 'set' : 'end';
  return { key: keyOf(game.state), amount: cards[card].points, left: 0, next, team: groupOf(game.state, scores()).team };
};
game.play = () => squarePlay(game.state, boards, { statements: ties[0].statements, teams: scores().teams });
game.race = () => tieRace(game.play().tie, scores().teams);
game.group = () => groupOf(game.state, scores());
game.refresh = async () => {
  const sets = boards.length;
  [boards, ties] = await Promise.all([loadQuestions('round-1', round1, boards), loadQuestions('tie-breaker', tieBreaker, ties)]);
  loadPictures();
  table = null;
  if (boards.length < sets) game.restart();
  else view(document.getElementById('board'), game.state, { before: null, cause: 'open' });
};

document.fonts.ready.then(() => {
  const warm = element('div', { class: 'warm', 'aria-hidden': 'true' }, drawAnswer('0123456789'), textBox('panel question', '0123456789', 6.6), ...boards.flatMap(({ cards }) => cards.map(drawChosen)));
  warm.inert = true;
  document.body.append(warm);
  fitAll(warm);
  setTimeout(() => warm.remove(), 900);
});
