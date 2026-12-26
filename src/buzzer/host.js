import { randomId } from '../show/link.js';

const PHASES = { ready: 'locked', clue: 'locked', scramble: 'open', answer: 'done' };

export function raceOf({ word, phase }) {
  return Object.hasOwn(PHASES, phase) ? { word, phase: PHASES[phase] } : null;
}

const nameOf = (buzzer, id) => buzzer.teams.find((team) => team.id === id)?.name ?? '';

export function hostText(buzzer) {
  if (buzzer.mode !== 'phones') return 'Teams raise their hands.';
  if (buzzer.away) return 'The buzzers wait until Word War is on the big screen.';
  if (buzzer.phase === 'locked') return 'The buzzers are locked. They open with the letters.';
  if (buzzer.phase === 'open') return buzzer.teams.some(({ locked }) => locked) ? 'The other team may buzz now.' : 'The buzzers are open.';
  if (buzzer.phase === 'answer') return `${nameOf(buzzer, buzzer.first)} was first.${buzzer.late ? ' Time is up. You decide.' : ''}`;
  return buzzer.winner ? `${nameOf(buzzer, buzzer.winner)} was right.` : 'Nobody had it right.';
}

export function hostSteps(buzzer) {
  if (buzzer.mode !== 'phones' || !buzzer.up) return [];
  const again = { action: 'open-all', label: 'Open the buzzers for every team' };
  const nobody = { action: 'nobody', label: 'Nobody had it right' };
  if (buzzer.phase === 'answer') {
    return [
      { action: 'right', label: 'Right' },
      { action: 'wrong', label: buzzer.late ? 'Too slow: the other team may buzz' : 'Wrong: the other team may buzz' },
      nobody,
      again,
    ];
  }
  if (buzzer.phase === 'open') {
    const hands = buzzer.teams.map(({ id, name }) => ({ action: `give:${id}`, label: `${name} raised a hand` }));
    return buzzer.teams.some(({ locked }) => locked) ? [...hands, nobody, again] : [...hands, nobody];
  }
  return [again];
}

export function createBuzzerHost({ send, onChange = () => {}, now = () => performance.now(), newId = randomId }) {
  let state = null;
  let heardAt = 0;
  return {
    get state() {
      return state;
    },
    get left() {
      return state?.phase === 'answer' ? Math.max(0, state.left - (now() - heardAt)) : 0;
    },
    receive(message) {
      if (message.type !== 'buzzer') return false;
      state = message.buzzer;
      heardAt = now();
      onChange(state);
      return true;
    },
    press(action) {
      if (!state) return Promise.resolve({ ok: false, reason: 'offline' });
      return send({ type: 'buzzer', id: newId(), action, turn: state.turn });
    },
  };
}
