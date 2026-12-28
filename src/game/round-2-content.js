import { createContent, isList, isObject, textProblem } from './questions-check.js';

export const MIXES = 4;
export const LEVELS = ['easy', 'medium', 'hard'];
export const USUAL_LEVELS = ['hard', 'hard', 'medium', 'easy'];
const isLevel = (value) => value === 'own' || LEVELS.includes(value);
export const LIMITS = { clue: 45, answer: 45 };

export const MOST_POINTS = 999_999;
const isPoints = (value) => Number.isInteger(value) && value >= 1 && value <= MOST_POINTS;

const wordsOf = (text) => text.trim().split(/\s+/);
const sorted = (text) => [...text].sort().join('');
export const hasSameLetters = (mixed, answer) => sorted(mixed.replace(/\s/g, '')) === sorted(answer.replace(/\s/g, ''));

export function letterChanges(mixed, answer) {
  const count = (text) => [...text.toUpperCase().replace(/\s/g, '')].reduce((all, letter) => all.set(letter, (all.get(letter) ?? 0) + 1), new Map());
  const [have, need] = [count(mixed), count(answer)];
  const beyond = (one, other, sign) => [...one].filter(([letter, times]) => times > (other.get(letter) ?? 0)).map(([letter, times]) => `${sign}${letter.repeat(times - (other.get(letter) ?? 0))}`).sort();
  return { extra: beyond(have, need, '+'), missing: beyond(need, have, '−') };
}

export function letterTip(mixed, answer) {
  const { extra, missing } = letterChanges(mixed, answer);
  const say = (list, words) => (list.length ? [`${list.join(' ')} (${words})`] : []);
  return [...say(extra, 'extra, take out'), ...say(missing, 'missing, add')].join('   ');
}

function mixProblem(mixed, answer) {
  const missing = textProblem(mixed, LIMITS.answer, 'the mixed letters');
  if (missing || typeof answer !== 'string' || !answer.trim()) return missing;
  if (wordsOf(mixed).length !== wordsOf(answer).length) return 'Use as many words as the answer has.';
  return wordsOf(mixed).join(' ').toUpperCase() === wordsOf(answer).join(' ').toUpperCase() ? 'This shows the answer. Mix the letters.' : null;
}

function moveLetters(word, count) {
  const letters = [...word];
  const places = letters.map((_, i) => i);
  for (let i = places.length - 1; i > 0; i -= 1) {
    const other = Math.floor(Math.random() * (i + 1));
    [places[i], places[other]] = [places[other], places[i]];
  }
  const moving = places.slice(0, Math.min(count, letters.length));
  const mixed = [...letters];
  moving.forEach((place, i) => { mixed[place] = letters[moving[(i + 1) % moving.length]]; });
  return mixed.join('');
}

const movedShare = (mixed, word) => [...word].filter((letter, i) => letter !== mixed[i]).length / Math.max(1, word.length);

function movesFor(word, level) {
  if (level === 'hard') return word.length;
  return level === 'medium' ? Math.max(2, Math.round(word.length / 2)) : 2;
}

export function mixLetters(answer, level = 'hard', others = []) {
  const words = wordsOf(answer);
  const longest = Math.max(...words.map((word) => word.length));
  const whole = words.join(' ');
  let best = whole;
  for (let tries = 0; tries < 80; tries += 1) {
    const mixed = words.map((word) => {
      if (word.length < 2 || (level === 'easy' && word.length < 4 && longest >= 4)) return word;
      let found = word;
      const wanted = movesFor(word, level) / word.length;
      for (let again = 0; again < 30; again += 1) {
        const next = moveLetters(word, movesFor(word, level));
        if (movedShare(next, word) > movedShare(found, word)) found = next;
        if (movedShare(found, word) >= wanted) break;
      }
      return found;
    }).join(' ');
    if (mixed !== whole) best = mixed;
    if (mixed !== whole && !others.includes(mixed)) return mixed;
  }
  return best;
}

export function levelOf(mixed, answer) {
  const share = movedShare(wordsOf(mixed).join(''), wordsOf(answer).join(''));
  if (share > 0.7) return 'hard';
  return share > 0.35 ? 'medium' : 'easy';
}

export const wordWar = createContent({
  least: 1,
  most: 10,
  hasShape: (word) => isObject(word) && isList(word.scrambles, MIXES)
    && (word.points === undefined || word.points === '' || typeof word.points === 'number')
    && (word.levels === undefined || (isList(word.levels, MIXES) && word.levels.every(isLevel))),
  problemsIn: ({ clue, answer, scrambles, points }) => [
    { path: 'points', text: points === undefined || isPoints(points) ? null : `Write a number from 1 to ${MOST_POINTS.toLocaleString('en')}.` },
    { path: 'clue', text: textProblem(clue, LIMITS.clue, 'a clue') },
    { path: 'answer', text: textProblem(answer, LIMITS.answer, 'the answer') },
    ...scrambles.map((mixed, i) => ({ path: `mix.${i}`, text: mixProblem(mixed, answer) })),
  ],
  copy: ({ clue, answer, scrambles, levels, points }) => ({ clue, answer: wordsOf(answer).join(' '), scrambles: scrambles.map((mixed) => wordsOf(mixed).join(' ')), ...(levels && { levels: [...levels] }), ...(points && { points }) }),
});
