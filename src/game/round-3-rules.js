const LAST = 5;
const RIGHT = 4;
const PHASES = ['topics', 'question', 'intro', 'board', 'bonus'];

export function start() {
  return { phase: 'topics', topic: null, used: [], step: 0, open: false, picks: [], shown: [] };
}

function act(state, id) {
  const [verb, number] = id.split('-');
  const i = Number(number);
  const clean = { open: false, picks: [], shown: [] };
  if (verb === 'topic') return { ...state, topic: i };
  if (verb === 'question') return { ...state, phase: 'question', used: [...new Set([...state.used, state.topic])] };
  if (verb === 'next') {
    if (state.phase === 'question') return { ...state, phase: 'intro', step: 0 };
    if (state.step < LAST) return { ...state, step: state.step + 1 };
    return { ...state, ...clean, phase: 'board' };
  }
  if (verb === 'pick') {
    const kept = state.phase === 'bonus' ? [] : state.picks;
    const picks = state.picks.includes(i) ? state.picks.filter((pick) => pick !== i) : [...kept, i];
    return { ...state, picks };
  }
  if (verb === 'open') return { ...state, open: true };
  if (verb === 'show') return { ...state, shown: [...state.shown, i] };
  if (verb === 'bonus') return { ...state, ...clean, phase: 'bonus' };
  if (verb === 'topics') return { ...start(), used: state.used };
  return state;
}

function isList(list, size) {
  return Array.isArray(list) && new Set(list).size === list.length && list.every((i) => Number.isInteger(i) && i >= 0 && i < size);
}

export function resultOf({ phase, topic, open, picks, right }, topics) {
  const good = (choices) => picks.filter((i) => choices[i].answer === 'FACT').length;
  if (phase === 'board' && open) return { right: Math.min(RIGHT, good(topics[topic].choices)), final: null };
  if (phase !== 'bonus') return null;
  const final = open && picks.length === 1 ? (good(topics[topic].bonus.choices) ? 'right' : 'wrong') : null;
  return { right: right ?? 0, final };
}

export function createFinalFour(topics) {
  function step(state, id) {
    const next = act(state, id);
    return id === 'bonus' ? { ...next, right: resultOf(state, topics())?.right ?? 0 } : next;
  }

  function choicesOf({ phase, topic }) {
    return phase === 'bonus' ? topics()[topic].bonus.choices : topics()[topic].choices;
  }

  function actions(state) {
    if (state.phase === 'topics') {
      const list = topics().map(({ name }, i) => ({
        id: `topic-${i}`,
        label: `Topic: ${name}${state.used.includes(i) ? ' (used)' : ''}`,
        key: String(i + 1),
      })).filter((_, i) => i !== state.topic);
      if (state.topic === null) return list;
      return [{ id: 'question', label: 'Show the question', main: true }, ...list];
    }
    if (state.phase === 'question') return [{ id: 'next', label: 'Introduce the choices', main: true }];
    if (state.phase === 'intro') {
      return [{ id: 'next', label: state.step < LAST ? 'Next choice' : 'Show all six choices', main: true }];
    }
    const choices = choicesOf(state);
    if (!state.open) {
      const isFull = state.phase === 'board' && state.picks.length >= RIGHT;
      return [
        { id: 'open', label: 'Done picking, start revealing', main: true },
        ...choices.map(({ text, answer }, i) => ({
          id: `pick-${i}`,
          truth: answer,
          label: `${state.picks.includes(i) ? 'Take back the pick' : 'Pick'}: ${text}`,
          key: String(i + 1),
        })).filter((_, i) => !isFull || state.picks.includes(i)),
      ];
    }
    const leave = state.phase === 'board' && resultOf(state, topics()).right === RIGHT
      ? { id: 'bonus', label: 'All the way: final question', key: 'b' }
      : { id: 'topics', label: 'Back to the topics', key: 't' };
    return [
      { ...leave, main: state.shown.length === choices.length },
      ...choices
        .map(({ text, answer }, i) => ({
          id: `show-${i}`,
          label: `Reveal: ${text}`,
          key: String(i + 1),
          truth: answer,
          mark: !state.picks.includes(i) ? '' : answer === 'FACT' ? 'right' : 'wrong',
        }))
        .filter((_, i) => !state.shown.includes(i)),
    ];
  }

  function isValid(saved) {
    if (!saved || !PHASES.includes(saved.phase) || typeof saved.open !== 'boolean') return false;
    const known = Number.isInteger(saved.topic) && saved.topic >= 0 && saved.topic < topics().length;
    if (!known && !(saved.phase === 'topics' && saved.topic === null)) return false;
    if (!Number.isInteger(saved.step) || saved.step < 0 || saved.step > LAST) return false;
    const size = saved.phase === 'bonus' ? 4 : 6;
    return isList(saved.used, topics().length) && isList(saved.picks, size) && isList(saved.shown, size);
  }

  return { rules: { start, actions, act: step, isValid }, choicesOf };
}
