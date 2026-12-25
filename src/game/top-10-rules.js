const CALLS = { fact: 'FACT', bluff: 'BLUFF' };
const isCall = (value) => Object.values(CALLS).includes(value);

export function createTopTen(statements) {
  const count = () => statements().length;
  const isReview = ({ calls }) => calls.length === count();

  function markOf(i, calls) {
    const { answer } = statements()[i];
    if (!answer) return '';
    return calls[i] === answer ? 'right' : 'wrong';
  }

  return {
    isReview,
    resultOf: (state) => (isReview(state) ? { right: state.calls.filter((_, i) => markOf(i, state.calls) === 'right').length, final: null } : null),
    start: () => ({ begun: false, at: 0, calls: [], opened: false, shown: [] }),
    actions(state) {
      const { begun, at, calls, opened, shown } = state;
      if (!begun) return [{ id: 'begin', label: 'Show statement 1', main: true }];
      if (!isReview(state)) {
        return [
          { id: 'fact', label: 'FACT', key: 'f' },
          { id: 'bluff', label: 'BLUFF', key: 'b' },
        ];
      }
      const list = statements().flatMap(({ text }, i) => (opened && i === at ? [] : [{
        id: `open:${i}`,
        label: `${i + 1}. ${text} (said ${calls[i]})`,
        mark: markOf(i, calls),
        used: shown.includes(i),
      }]));
      const canReveal = opened && !shown.includes(at) && statements()[at].answer;
      return canReveal ? [{ id: 'reveal', label: 'Show the right answer', main: true }, ...list] : list;
    },
    act(state, id) {
      if (id === 'begin') return { ...state, begun: true };
      if (id === 'reveal') return { ...state, shown: [...state.shown, state.at] };
      if (id.startsWith('open:')) return { ...state, at: Number(id.slice(5)), opened: true };
      const calls = [...state.calls, CALLS[id]];
      return { ...state, calls, at: Math.min(calls.length, count() - 1) };
    },
    isValid(saved) {
      const isPlace = (value) => Number.isInteger(value) && value >= 0 && value < count();
      if (!saved || !isPlace(saved.at) || typeof saved.opened !== 'boolean' || typeof saved.begun !== 'boolean') return false;
      if (!Array.isArray(saved.calls) || !saved.calls.every(isCall) || !Array.isArray(saved.shown) || !saved.shown.every(isPlace)) return false;
      if (saved.calls.length === count()) return saved.begun;
      return saved.at === saved.calls.length && (saved.begun || !saved.calls.length) && !saved.opened && !saved.shown.length;
    },
  };
}
