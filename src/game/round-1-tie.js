import { createContent, isList, isObject, textProblem } from './questions-check.js';

export const TIE_STATEMENTS = 2;
export const TIE_LIMIT = 200;
export const TIE_WORD = 90;
export const TIE_SAMPLE = [{
  statements: [
    { text: 'Mas mainit ang planetang Venus kaysa sa Mercury.', answer: 'FACT' },
    { text: 'May mga buto ang katawan ng pating.', answer: 'BLUFF' },
  ],
}];

export const tieBreaker = createContent({
  least: 1,
  most: 1,
  hasShape: (set) => isObject(set) && isList(set.statements, TIE_STATEMENTS) && set.statements.every((one) => isObject(one) && typeof one.text === 'string' && ['FACT', 'BLUFF'].includes(one.answer)),
  problemsIn: ({ statements }) => statements.map(({ text }, i) => ({ path: `statement.${i}`, text: textProblem(text, TIE_LIMIT, 'a statement') })),
  copy: ({ statements }) => ({ statements: statements.map(({ text, answer }) => ({ text: text.trim(), answer })) }),
});

const PHASES = ['ready', 'open', 'shown', 'over'];

export function lastTeams(teams) {
  if (teams.length < 3) return [];
  const least = Math.min(...teams.map(({ points }) => points));
  return teams.filter(({ points }) => points === least).map(({ id }) => id);
}

export const beginTie = (teams) => ({ at: 0, phase: 'ready', teams, safe: [], out: null, by: null, word: null });
export const leftIn = ({ teams, safe, out }) => teams.filter((id) => !safe.includes(id) && id !== out);

export function sayTie(tie, team, word, truth) {
  const more = { phase: 'shown', by: team, word };
  return word === truth ? { ...tie, ...more, safe: [...tie.safe, team] } : { ...tie, ...more, out: team };
}

export const isLastTie = (tie) => tie.out !== null || leftIn(tie).length < 2 || tie.at === TIE_STATEMENTS - 1;

export function nextTie(tie) {
  const more = { by: null, word: null };
  if (!isLastTie(tie)) return { ...tie, ...more, at: tie.at + 1, phase: 'ready' };
  const left = leftIn(tie);
  return { ...tie, ...more, phase: 'over', out: tie.out ?? (left.length === 1 ? left[0] : null) };
}

export function isTie(tie) {
  const isIds = (list) => Array.isArray(list) && list.every(Number.isInteger);
  if (!isObject(tie) || !PHASES.includes(tie.phase) || !isIds(tie.teams) || !isIds(tie.safe)) return false;
  return Number.isInteger(tie.at) && tie.at >= 0 && tie.at < TIE_STATEMENTS && [tie.out, tie.by].every((id) => id === null || Number.isInteger(id));
}

export function tiePlay(tie, statements, teams) {
  if (!tie) return null;
  const placeOf = (id) => teams.findIndex((team) => team.id === id);
  const places = (ids) => ids.map(placeOf).filter((at) => at >= 0);
  const one = (id) => (id === null || placeOf(id) < 0 ? null : placeOf(id));
  const { text, answer } = statements[tie.at];
  return { at: tie.at, count: TIE_STATEMENTS, phase: tie.phase, text, truth: answer, teams: places(tie.teams), left: places(leftIn(tie)), out: one(tie.out), by: one(tie.by), word: tie.word, isLast: isLastTie(tie) };
}

export function tieRace(play, teams) {
  if (!play || play.phase === 'over') return null;
  const phase = { ready: 'locked', open: 'open', shown: 'done' }[play.phase];
  const waiting = play.phase === 'shown' ? [] : teams.map((_, i) => i).filter((i) => !play.left.includes(i));
  return { word: TIE_WORD + play.at, phase, sit: waiting };
}
