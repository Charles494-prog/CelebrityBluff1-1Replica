import { isValid, start } from './scoreboard-rules.js';

export const SAVED = 'celebrity-bluff:scoreboard:saved';

export function readScores(text) {
  try {
    const saved = JSON.parse(text);
    if (!isValid(saved)) return start();
    if (saved.teams.every(({ id }) => Number.isInteger(id)) && Array.isArray(saved.awards)) return { ...saved, asking: false };
    return { teams: saved.teams.map((team, i) => ({ ...team, id: i + 1 })), awards: [], past: [], asking: false };
  } catch {
    return start();
  }
}

export function createReader(storage) {
  let text = null;
  let scores = start();
  return () => {
    let now = text;
    try {
      now = storage.getItem(SAVED);
    } catch {
      return scores;
    }
    if (now !== text) {
      text = now;
      scores = readScores(now);
    }
    return scores;
  };
}
