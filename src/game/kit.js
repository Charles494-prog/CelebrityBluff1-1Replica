import { playBurst } from '../blur-burst.js';
import { createRunner } from './runner.js';

const sounds = new Map();

export function playSound(url) {
  if (!url) return;
  if (!sounds.has(url)) sounds.set(url, new Audio(url));
  const sound = sounds.get(url);
  sound.currentTime = 0;
  sound.play().catch(() => {});
}

export function stopSounds() {
  sounds.forEach((sound) => sound.pause());
}

function load(name) {
  try {
    return JSON.parse(sessionStorage.getItem(name));
  } catch {
    return null;
  }
}

const STEPS_BACK = 40;

export function restore(rules, saved, past) {
  const isGood = (state) => Boolean(rules.isValid?.(state));
  if (!isGood(saved)) return createRunner(rules);
  return createRunner(rules, saved, Array.isArray(past) ? past.slice(past.findLastIndex((state) => !isGood(state)) + 1) : []);
}

export function mountGame({ name, rules, view, sound }) {
  const board = document.getElementById('board');
  const burst = document.getElementById('burst');
  if (burst) playBurst(burst);
  const store = `celebrity-bluff:${name}`;
  const runner = restore(rules, load(store), load(`${store}:past`));

  function show(before = null, cause = 'open') {
    view(board, runner.state, { before, cause });
    try {
      sessionStorage.setItem(store, JSON.stringify(runner.state));
      sessionStorage.setItem(`${store}:past`, JSON.stringify(runner.past.slice(-STEPS_BACK)));
    } catch {
      return;
    }
  }

  function change(cause, work) {
    const before = runner.state;
    if (work() === false) return false;
    stopSounds();
    show(before, cause);
    if (cause !== 'undo' && cause !== 'restart') playSound(sound?.(before, runner.state));
    return true;
  }

  const game = {
    name,
    get state() {
      return runner.state;
    },
    actions: () => runner.actions(),
    act: (id) => change(id, () => runner.act(id)),
    undo: () => change('undo', () => runner.undo()),
    back: (state) => change('undo', () => runner.back(state)),
    restart: () => change('restart', () => runner.restart()),
  };
  const forward = () => {
    const main = runner.actions().find((action) => action.main);
    if (main) game.act(main.id);
  };

  board.classList.add('screen');
  board.addEventListener('click', forward);
  addEventListener('keydown', (event) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'ArrowLeft' || event.key === 'Backspace') {
      event.preventDefault();
      game.undo();
      return;
    }
    const onButton = event.target.closest?.('[data-act]');
    if (event.key === 'ArrowRight' || ((event.key === ' ' || event.key === 'Enter') && !onButton)) {
      event.preventDefault();
      forward();
      return;
    }
    const chosen = runner.actions().find((action) => action.key && action.key.toLowerCase() === event.key.toLowerCase());
    if (chosen) game.act(chosen.id);
  });

  show();
  window.game = game;
  return game;
}
