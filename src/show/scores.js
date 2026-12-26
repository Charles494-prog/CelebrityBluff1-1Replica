import { createRules } from '../game/scoreboard-rules.js';
import { SAVED, readScores } from '../game/scoreboard-saved.js';

export function createScores({ storage, onScreen }) {
  const rules = createRules();
  let kept = null;

  function read() {
    if (kept) return kept;
    try {
      kept = readScores(storage.getItem(SAVED));
    } catch {
      kept = rules.start();
    }
    return kept;
  }

  return {
    awardOf: (key) => (onScreen()?.state ?? read()).awards?.find((award) => award.key === key) ?? null,
    idOf: (place) => (onScreen()?.state ?? read()).teams[place]?.id ?? null,
    placeOf(id) {
      const at = (onScreen()?.state ?? read()).teams.findIndex((team) => team.id === id);
      return at < 0 ? null : at;
    },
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
        storage.setItem(SAVED, JSON.stringify(kept));
      } catch {
        return true;
      }
      return true;
    },
  };
}
