import { isList } from './questions-check.js';
import { awardOf, chosenTeam, freeTeams } from './round-1-groups.js';
import { TIE_SAMPLE, beginTie, isTie, lastTeams, leftIn, nextTie, sayTie } from './round-1-tie.js';
import { isRun, newRun } from './runs.js';
import { start as noScores } from './scoreboard-rules.js';

const STEPS = ['show', 'board', 'card', 'question', 'call', 'answer', 'tie'];
const WORDS = ['FACT', 'BLUFF'];
const BLUFFERS = ['Their Bluffer', 'The second Bluffer', 'The third Bluffer'];
const noMarks = () => BLUFFERS.map(() => null);
const TURN = ['card', 'question', 'call', 'answer'];
const ALWAYS = ['next-board', 'again', 'tie'];
const opening = (board, run) => ({ run, board, step: 'show', shown: -1, used: [], card: null, call: null, team: null, said: null, marks: noMarks(), tie: null });

const nameOf = ({ cards }) => (cards.every(({ points }) => points === cards[0].points) ? `the ${cards[0].points} point cards` : 'the next cards');

export function createRules(boards, scores = noScores, statements = () => TIE_SAMPLE[0].statements) {
  function teamActions(state) {
    const now = scores();
    if (awardOf(state, now)) return [];
    const free = freeTeams(state, now);
    const chosen = chosenTeam(state, now);
    const hasKeys = state.step !== 'board' || chosen === null;
    return now.teams.flatMap(({ id, name }, i) =>
      free.includes(id) && id !== chosen ? [{ id: `team:${i}`, label: `${name} plays`, ...(hasKeys ? { key: String(i + 1) } : {}) }] : [],
    );
  }

  function boardActions(state) {
    const { board, used } = state;
    const { cards } = boards()[board];
    const open = cards.flatMap(({ title, points }, i) =>
      used.includes(i) ? [] : [{ id: `open-${i + 1}`, label: `Open ${title} (${points} points)`, key: String(i + 1) }],
    );
    if (board < boards().length - 1) {
      const next = nameOf(boards()[board + 1]);
      open.push({ id: 'next-board', label: open.length ? `Skip to ${next}` : `Go on to ${next}`, key: 'n', main: !open.length });
    } else if (!open.length) {
      if (canTie(state)) open.push({ id: 'tie', label: 'Play the tie-breaker', key: 't' });
      open.push({ id: 'again', label: 'Start Round 1 again', key: 'r' });
    }
    return open;
  }

  function canTie({ tie }) {
    const { teams } = scores();
    const isGone = tie?.out && !teams.some(({ id }) => id === tie.out);
    return lastTeams(teams).length > 1 && (!tie || isGone);
  }

  function tieActions({ tie }) {
    if (tie.phase === 'ready') return [{ id: 'tie-show', label: 'Show the statement', main: true }];
    if (tie.phase === 'shown') return [{ id: 'tie-next', label: 'Go on', main: true }];
    const left = leftIn(tie);
    const says = scores().teams.flatMap(({ id, name }, i) => (left.includes(id) ? WORDS.map((word) => ({ id: `tie-say:${i}:${word}`, label: `${name} says ${word}` })) : []));
    return [...says, { id: 'tie-nobody', label: 'Nobody answers' }];
  }

  function actTie(state, id) {
    const { tie } = state;
    const put = (next) => ({ ...state, step: next.phase === 'over' ? 'board' : 'tie', tie: next });
    if (id === 'tie') return put(beginTie(lastTeams(scores().teams)));
    if (id === 'tie-show') return put({ ...tie, phase: 'open' });
    if (id === 'tie-nobody') return put({ ...tie, phase: 'shown' });
    if (id === 'tie-next') return put(nextTie(tie));
    const [, team, word] = id.split(':');
    return put(sayTie(tie, scores().teams[Number(team)].id, word, statements()[tie.at].answer));
  }

  function steps(state) {
    const { board, step, shown } = state;
    const { cards } = boards()[board];
    const main = (id, label) => [{ id, label, main: true }];
    if (step === 'show') {
      if (shown === cards.length - 1) return main('ready', 'Let the players choose a card');
      return main('show-next', `Show ${cards[shown + 1].title}`);
    }
    if (step === 'board') return boardActions(state);
    if (step === 'card') return main('question', 'Show the question');
    if (step === 'question') {
      return [
        { id: 'fact', label: 'Show FACT', key: 'f' },
        { id: 'bluff', label: 'Show BLUFF', key: 'b' },
        ...BLUFFERS.flatMap((name, i) => WORDS.map((word) => ({ id: `mark:${i}:${word}`, label: `${name}: ${word}` }))),
        ...WORDS.map((word) => ({ id: `said:${word}`, label: `The team says ${word}` })),
        ...(state.marks[0] ? [{ id: 'reveal', label: 'Reveal' }] : []),
      ];
    }
    if (step === 'tie') return tieActions(state);
    if (step === 'call') return main('answer', 'Show the correct answer');
    return main('back', 'Back to the cards');
  }

  return {
    start: () => opening(0, newRun()),
    actions(state) {
      const isChoosing = state.step === 'board' && state.used.length < boards()[state.board].cards.length;
      if (!isChoosing && !TURN.includes(state.step)) return steps(state);
      const hasTeam = chosenTeam(state, scores()) !== null;
      return [...steps(state).filter(({ id }) => hasTeam || ALWAYS.includes(id)), ...teamActions(state)];
    },
    act(state, id) {
      if (id.startsWith('tie')) return actTie(state, id);
      if (id.startsWith('mark:')) {
        const [, i, word] = id.split(':');
        return state.marks[i] === word ? state : { ...state, marks: state.marks.with(Number(i), word) };
      }
      if (id.startsWith('said:')) return state.said === id.slice(5) ? state : { ...state, said: id.slice(5) };
      if (id === 'reveal') return { ...state, step: 'call', call: state.marks[0] };
      if (id.startsWith('team:')) return { ...state, said: null, team: scores().teams[Number(id.slice(5))].id };
      if (id === 'show-next') return { ...state, shown: state.shown + 1 };
      if (id === 'ready') return { ...state, step: 'board' };
      if (id.startsWith('open-')) return { ...state, step: 'card', card: Number(id.slice(5)) - 1 };
      if (id === 'question' || id === 'answer') return { ...state, step: id };
      if (id === 'fact' || id === 'bluff') return { ...state, step: 'call', call: id.toUpperCase() };
      if (id === 'back') return { ...state, step: 'board', used: [...state.used, state.card], card: null, call: null, team: null, said: null, marks: noMarks() };
      if (id === 'next-board') return opening(state.board + 1, state.run);
      if (id === 'again') return opening(0, newRun());
      return state;
    },
    isValid(saved) {
      const cards = boards()[saved?.board]?.cards;
      if (!cards || !STEPS.includes(saved.step) || !Array.isArray(saved.used)) return false;
      if (!isRun(saved.run) || !(saved.team === null || Number.isInteger(saved.team))) return false;
      if (!isList(saved.marks, BLUFFERS.length) || ![saved.said, ...saved.marks].every((word) => word === null || WORDS.includes(word))) return false;
      if (saved.tie === undefined || (saved.tie !== null && !isTie(saved.tie))) return false;
      const isCard = (i) => Number.isInteger(i) && i >= 0 && i < cards.length;
      if (!saved.used.every(isCard) || new Set(saved.used).size !== saved.used.length) return false;
      if (!Number.isInteger(saved.shown) || saved.shown < -1 || saved.shown >= cards.length) return false;
      if (saved.step === 'show') return saved.used.length === 0;
      if (saved.step === 'board') return true;
      if (saved.step === 'tie') return saved.tie !== null && saved.tie.phase !== 'over';
      if (!isCard(saved.card) || saved.used.includes(saved.card)) return false;
      return !['call', 'answer'].includes(saved.step) || WORDS.includes(saved.call);
    },
  };
}
