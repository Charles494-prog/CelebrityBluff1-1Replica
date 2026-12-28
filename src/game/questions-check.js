export const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
export const isList = (value, size) => Array.isArray(value) && value.length === size;

export function textProblem(text, most, name) {
  if (typeof text !== 'string' || !text.trim()) return `Write ${name}.`;
  return text.length > most ? `Use at most ${most} letters.` : null;
}

export function createContent({ least, most, hasShape, problemsIn, rulesIn = () => [], copy }) {
  const findProblems = (items) => items.flatMap((item, set) => [...problemsIn(item), ...rulesIn(item)].filter(({ text }) => text).map((problem) => ({ set, ...problem })));
  return {
    least,
    most,
    findProblems,
    fits: (items) => Array.isArray(items) && items.every(hasShape),
    clean(items, { isOld = false } = {}) {
      if (!Array.isArray(items) || items.length < least || items.length > most || !items.every(hasShape)) return null;
      const hasProblem = isOld ? items.some((item) => problemsIn(item).some(({ text }) => text)) : findProblems(items).length > 0;
      return hasProblem ? null : items.map(copy);
    },
  };
}
