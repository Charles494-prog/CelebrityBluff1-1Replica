export const MOST_STEPS = 60;

const isEntry = (entry) => Boolean(entry) && typeof entry === 'object' && typeof entry.place === 'object';

export function createHistory(saved = null) {
  let list = Array.isArray(saved) && saved.every(isEntry) ? saved.slice(-MOST_STEPS) : [];
  return {
    get list() {
      return list;
    },
    get size() {
      return list.length;
    },
    add(entry) {
      list = [...list, entry].slice(-MOST_STEPS);
    },
    take() {
      const last = list.at(-1) ?? null;
      list = list.slice(0, -1);
      return last;
    },
    dropScore() {
      const at = list.findLastIndex(({ score }) => score);
      if (at < 0) return;
      const { score, ...rest } = list[at];
      const next = score > 1 ? { ...rest, score: score - 1 } : rest;
      const isEmpty = !next.score && !next.game && !next.moved && !next.buzz;
      list = isEmpty ? list.toSpliced(at, 1) : list.toSpliced(at, 1, next);
    },
    clear() {
      list = [];
    },
  };
}
