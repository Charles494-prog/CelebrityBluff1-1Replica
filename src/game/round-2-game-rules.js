import { isRun, newRun } from './runs.js';
import { isBackup, pointsFor } from './round-2-game-data.js';

const PHASES = ['ready', 'clue', 'scramble', 'answer', 'over'];
const open = (word, run) => ({ run, word, phase: 'ready', step: 0, paused: false });

export function createWordWar(words) {
  const isLast = ({ word, step }) => step === words()[word].scrambles.length - 1;

  const canShuffle = (state) => state.phase === 'scramble' && !isLast(state);

  function wordOnBoard({ word, phase, step }) {
    if (phase === 'scramble') return words()[word].scrambles[step];
    return phase === 'answer' ? words()[word].answer : '';
  }

  const rules = {
    start: () => open(0, newRun()),

    actions(state) {
      if (state.phase === 'ready') return [{ id: 'clue', label: `Show clue ${state.word + 1} (${pointsFor(words(), state.word).toLocaleString('en')} points${isBackup(state.word) ? ', backup word' : ''})`, main: true }];
      if (state.phase === 'clue') return [{ id: 'scramble', label: 'Show the scrambled letters', main: true }];
      if (state.phase === 'answer') {
        return [{ id: 'next', label: state.word < words().length - 1 ? 'Clear for the next word' : 'Clear the last word', main: true }];
      }
      if (state.phase === 'over') return [];
      const reveal = { id: 'reveal', label: 'Stop and show the answer', main: true };
      if (!canShuffle(state)) return [reveal];
      return [
        reveal,
        state.paused
          ? { id: 'resume', label: 'Resume shuffling', key: 'p' }
          : { id: 'pause', label: 'Pause shuffling', key: 'p' },
        { id: 'shuffle', label: 'Shuffle now', key: 's' },
      ];
    },

    act(state, id) {
      if (id === 'clue') return { ...state, phase: 'clue' };
      if (id === 'scramble') return { ...state, phase: 'scramble' };
      if (id === 'pause') return { ...state, paused: true };
      if (id === 'resume') return { ...state, paused: false };
      if (id === 'reveal') return { ...state, phase: 'answer', paused: false };
      if (id === 'next') return state.word < words().length - 1 ? open(state.word + 1, state.run) : { ...open(state.word, state.run), phase: 'over' };
      if (id === 'shuffle') {
        const next = { ...state, step: state.step + 1 };
        return isLast(next) ? { ...next, paused: false } : next;
      }
      return state;
    },

    isValid(saved) {
      if (!isRun(saved?.run) || !PHASES.includes(saved.phase) || typeof saved.paused !== 'boolean') return false;
      const word = Number.isInteger(saved.word) && words()[saved.word];
      if (!word || !Number.isInteger(saved.step) || !word.scrambles[saved.step]) return false;
      if (saved.paused && !canShuffle(saved)) return false;
      return saved.step === 0 || saved.phase === 'scramble' || saved.phase === 'answer';
    },
  };

  return { rules, canShuffle, wordOnBoard };
}
