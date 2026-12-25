export function createRunner({ start, actions, act }, saved = null, before = []) {
  let state = saved ?? start();
  const past = [...before];
  return {
    get state() {
      return state;
    },
    actions: () => actions(state),
    get past() {
      return past;
    },
    canUndo: () => past.length > 0,
    act(id) {
      if (!actions(state).some((action) => action.id === id)) return false;
      const next = act(state, id);
      if (next === state) return false;
      past.push(state);
      state = next;
      return true;
    },
    undo() {
      if (!past.length) return false;
      state = past.pop();
      return true;
    },
    restart() {
      past.length = 0;
      state = start();
    },
  };
}
