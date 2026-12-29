import { element, fitAll, textBox } from './fact-bluff-dom.js';
import { mountGame } from './kit.js';
import { inTime, loadQuestions } from './load-questions.js';
import { MATIRA_SAMPLE, filledMatira, matira } from './matira-content.js';
import { createMatira, matiraPlay } from './matira-rules.js';
import { SOUNDS } from './round-1-data.js';
import { wordShape } from './word-shapes.js';

let statements = filledMatira(MATIRA_SAMPLE);

async function load() {
  statements = filledMatira(await loadQuestions('matira-matibay', matira, MATIRA_SAMPLE));
}

function view(board, { phase, at }, { before, cause }) {
  const { text, answer } = statements[at];
  board.classList.toggle('still', !before || ['undo', 'restart'].includes(cause));
  const screens = {
    title: () => element('div', { class: 'raise' }, textBox('heading', 'ITAAS ANG PAPEL!', 11), element('div', { class: 'papers' }, ...['FACT', 'BLUFF'].map((word) => element('div', { class: `paper ${word.toLowerCase()}` }, wordShape(word))))),
    statement: () => textBox('panel question', text, 6.6),
    truth: () => element('div', { class: `call ${answer.toLowerCase()}` }, textBox('', answer, 20.7, [wordShape(answer)])),
    done: () => textBox('panel question blue tie', 'SILA ANG MATIBAY!', 12),
  };
  board.replaceChildren(screens[phase]());
  fitAll(board);
}

await load();
await inTime(document.fonts.load("1em 'Anton'"));

const game = mountGame({
  name: 'matira-matibay',
  rules: createMatira(() => statements),
  view,
  sound: (_, { phase, at }) => ({ title: null, statement: SOUNDS.reveal, truth: SOUNDS[statements[at].answer], done: SOUNDS.card })[phase],
});
game.play = () => matiraPlay(game.state, statements);
game.answer = () => (game.state.phase === 'statement' ? statements[game.state.at].answer : '');
game.refresh = async () => {
  const count = statements.length;
  await load();
  if (statements.length < count) game.restart();
  else view(document.getElementById('board'), game.state, { before: null, cause: 'open' });
};
