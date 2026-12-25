import { createRules, isValid } from '../game/scoreboard-rules.js';

const KEEP = 'celebrity-bluff:scoreboard:saved';

export function createScores({ storage, onScreen }) {
  const rules = createRules();
  let kept = null;

  function read() {
    if (kept) return kept;
    try {
      const saved = JSON.parse(storage.getItem(KEEP));
      kept = isValid(saved) ? { ...saved, asking: false } : rules.start();
    } catch {
      kept = rules.start();
    }
    return kept;
  }

  return {
    get state() {
      const game = onScreen();
      if (game) kept = null;
      const state = game?.state ?? read();
      return {
        teams: state.teams.map(({ name, points }) => ({ name, points })),
        scoring: rules.actions({ ...state, asking: false }).map(({ id }) => id),
      };
    },
    run(id) {
      const game = onScreen();
      if (game) {
        kept = null;
        return game.act(id) !== false;
      }
      const state = read();
      rules.offer(id);
      try {
        if (!rules.actions(state).some((action) => action.id === id)) return false;
        kept = rules.act(state, id);
      } finally {
        rules.offer(null);
      }
      try {
        storage.setItem(KEEP, JSON.stringify(kept));
      } catch {
        return true;
      }
      return true;
    },
  };
}
