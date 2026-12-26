import { USUAL, amountsOf, jackpot, pesos } from './jackpot-content.js';
import { amountWon, createJackpot } from './jackpot-rules.js';
import { createJackpotScene } from './jackpot-scene.js';
import { mountGame } from './kit.js';
import { loadQuestions } from './load-questions.js';
import { jackpotPlay } from './plays.js';
import { lastGame, playerNow, readResult } from './results.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const canvas = document.createElement('canvas');
canvas.className = 'jackpot';
canvas.setAttribute('role', 'img');
const plain = document.createElement('p');
plain.className = 'plain';
let [content] = USUAL;
let scene = null;
let time = 0;
let last = null;

function faceOf(state) {
  if (state.view === 'logo') return { key: 'logo', lit: 0 };
  if (state.view === 'ladder') return { key: state.game, amounts: amountsOf(content, state.game).map((amount) => amount.toLocaleString('en')), lit: state.right };
  const won = amountWon(content, state);
  const lines = {
    prize: ['JACKPOT', pesos(content.prize)],
    final: ['FINAL QUESTION', pesos(content.prize)],
    won: ['YOU WON', pesos(won)],
  }[state.view];
  return { key: lines.join(' '), lines, lit: 0, rays: state.view !== 'won' || won > 0 };
}

function label(state) {
  const { lines, amounts, lit } = faceOf(state);
  if (lines) return lines.join(' ');
  return amounts ? amounts.map((amount, i) => (i < lit ? `★ ${amount}` : amount)).reverse().join('\n') : 'Celebrity Bluff';
}

function fit() {
  scene?.resize(innerWidth, innerHeight, devicePixelRatio);
  scene?.render(time, calm.matches);
}

function giveUp() {
  scene = null;
  canvas.remove();
  plain.hidden = false;
}

async function load() {
  [content] = await loadQuestions('jackpot', jackpot, [content]);
  scene?.forget();
}

function view(board, state, { before, cause }) {
  if (!plain.isConnected) board.append(...(scene ? [canvas] : []), plain);
  canvas.setAttribute('aria-label', label(state));
  plain.textContent = label(state);
  scene?.show(faceOf(state), time, Boolean(before) && !['undo', 'restart'].includes(cause) && !calm.matches);
}

function tick(now) {
  if (!scene) return;
  if (last !== null) time += Math.min((now - last) / 1000, 0.05);
  last = now;
  scene.render(time, calm.matches);
  requestAnimationFrame(tick);
}

try {
  scene = createJackpotScene(canvas);
  plain.hidden = true;
  canvas.addEventListener('webglcontextlost', giveUp);
  addEventListener('resize', fit);
} catch (error) {
  console.warn('Showing the words only:', error);
  giveUp();
}
await load();
scene?.resize(innerWidth, innerHeight, devicePixelRatio);
scene?.warm([{ view: 'won', game: 'four', right: 1, final: null }, { view: 'ladder', game: 'ten', right: 1 }, { view: 'logo' }].map(faceOf));
const game = mountGame({ name: 'jackpot', rules: createJackpot(() => content, { resultOf: readResult, last: lastGame, player: playerNow }), view });
game.play = () => jackpotPlay(game.state, readResult(game.state.game ?? lastGame() ?? 'four'));
game.refresh = async () => {
  await load();
  view(document.getElementById('board'), game.state, { before: null, cause: 'open' });
};
requestAnimationFrame(tick);
