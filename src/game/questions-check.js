export const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
export const isList = (value, size) => Array.isArray(value) && value.length === size;

export function textProblem(text, most, name) {
  if (typeof text !== 'string' || !text.trim()) return `Write ${name}.`;
  return text.length > most ? `Use at most ${most} letters.` : null;
}

export function createContent({ least, most, hasShape, problemsIn, copy }) {
  const findProblems = (items) => items.flatMap((item, set) => problemsIn(item).filter(({ text }) => text).map((problem) => ({ set, ...problem })));
  return {
    least,
    most,
    findProblems,
    fits: (items) => Array.isArray(items) && items.every(hasShape),
    clean(items) {
      if (!Array.isArray(items) || items.length < least || items.length > most || !items.every(hasShape)) return null;
      return findProblems(items).length ? null : items.map(copy);
    },
  };
}
