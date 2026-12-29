const PHASES = ['title', 'statement', 'truth', 'done'];

export function createMatira(statements) {
  const count = () => statements().length;
  return {
    start: () => ({ phase: 'title', at: 0 }),
    actions({ phase, at }) {
      const finish = { id: 'finish', label: 'Enough students: finish', key: 'e' };
      if (phase === 'title') return [{ id: 'show', label: 'Show statement 1', main: true }, finish];
      if (phase === 'statement') return [{ id: 'reveal', label: 'Reveal FACT or BLUFF', main: true }, finish];
      if (phase === 'done') return [{ id: 'again', label: 'Play Matira Matibay again', key: 'r' }];
      return at < count() - 1 ? [{ id: 'next', label: `Show statement ${at + 2}`, main: true }, finish] : [{ ...finish, main: true }];
    },
    act(state, id) {
      if (id === 'show') return { phase: 'statement', at: 0 };
      if (id === 'next') return { phase: 'statement', at: state.at + 1 };
      if (id === 'reveal') return { ...state, phase: 'truth' };
      if (id === 'finish') return { ...state, phase: 'done' };
      return { phase: 'title', at: 0 };
    },
    isValid: (saved) => Boolean(saved) && PHASES.includes(saved.phase) && Number.isInteger(saved.at) && saved.at >= 0 && saved.at < count(),
  };
}

export function matiraPlay({ phase, at }, statements) {
  const { text, answer } = statements[at];
  return { step: phase, at, count: statements.length, text, truth: answer };
}
