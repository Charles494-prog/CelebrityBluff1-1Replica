import { mountGame } from './kit.js';
import { fit, isTall, unit } from './round-3-fit.js';
import { createRules, isValid } from './scoreboard-rules.js';

const KEEP = 'celebrity-bluff:scoreboard:saved';
const TAB = 'celebrity-bluff:scoreboard';
const rules = createRules();
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const teams = part('div', 'teams');
let columns = [];
let written = null;

function part(tag, name) {
  return Object.assign(document.createElement(tag), { className: name });
}

function restore() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEEP));
    if (isValid(saved)) sessionStorage.setItem(TAB, JSON.stringify({ ...saved, asking: false }));
    else sessionStorage.removeItem(TAB);
  } catch {
    return;
  }
}

function save(state) {
  written = JSON.stringify({ ...state, asking: false });
  try {
    localStorage.setItem(KEEP, written);
  } catch {
    return;
  }
}

function build(state) {
  columns = state.teams.map(() => {
    const root = part('section', 'team');
    const head = part('div', 'head');
    const name = part('span', 'name');
    const main = part('div', 'main');
    const score = part('span', 'score');
    head.append(name);
    main.append(score);
    root.append(head, part('div', 'band'), main);
    return { root, head, name, main, score };
  });
  teams.replaceChildren(...columns.map(({ root }) => root));
  teams.style.setProperty('--count', state.teams.length);
}

function view(board, state, { before }) {
  if (!teams.isConnected) board.append(teams);
  if (columns.length !== state.teams.length) build(state);
  state.teams.forEach(({ name, points }, i) => {
    const column = columns[i];
    column.name.textContent = name;
    column.name.classList.toggle('break', name.split(/\s/).some((word) => word.length > 12));
    column.score.textContent = `${points < 0 ? '−' : ''}${Math.abs(points).toLocaleString('en')} ${Math.abs(points) === 1 ? 'POINT' : 'POINTS'}`;
    fit(column.head, column.name, () => (isTall() ? innerHeight * 0.034 : unit() * 5.2));
    fit(column.main, column.score, () => (isTall() ? innerHeight * 0.036 : unit() * 7));
    const old = before?.teams[i];
    if (old && old.points !== points && before.teams.length === state.teams.length && !calm.matches) {
      column.score.animate([{ transform: 'scale(1.22)' }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' });
    }
  });
  save(state);
}

restore();

const game = mountGame({ name: 'scoreboard', rules, view });
const act = game.act;
game.act = (id) => {
  rules.offer(id);
  try {
    return act(id);
  } finally {
    rules.offer(null);
  }
};
game.undo = () => game.act(game.state.asking ? 'reset-no' : 'undo');
game.restart = () => game.act('reset');

addEventListener('storage', (event) => {
  if (event.key === KEEP && event.newValue && event.newValue !== written) location.reload();
});
