import { createContent, isList, isObject, textProblem } from './questions-check.js';

export const CARDS = 3;
export const LIMITS = { title: 40, question: 300, answer: 80, fact: 200, points: 999_999 };

const OURS = /^\/game\/round-1\/picture-[a-z]+\.webp$/;
const THEIRS = /^\/pictures\/[a-f0-9]{40}\.(webp|png|jpg)$/;
const isPicture = (value) => typeof value === 'string' && (OURS.test(value) || THEIRS.test(value));
const isPoints = (value) => Number.isInteger(value) && value >= 0 && value <= LIMITS.points;

export const round1 = createContent({
  least: 1,
  most: 8,
  hasShape: (set) => isObject(set) && isList(set.cards, CARDS) && set.cards.every(isObject),
  problemsIn: ({ cards }) => cards.flatMap((card, i) => [
    { path: `${i}.title`, text: textProblem(card.title, LIMITS.title, 'a title') },
    { path: `${i}.points`, text: isPoints(card.points) ? null : 'Write a whole number.' },
    { path: `${i}.picture`, text: isPicture(card.picture) ? null : 'Choose a picture.' },
    { path: `${i}.question`, text: textProblem(card.question, LIMITS.question, 'a question') },
    { path: `${i}.fact`, text: (card.fact ?? '').length > LIMITS.fact ? `Use at most ${LIMITS.fact} letters.` : null },
    { path: `${i}.answer`, text: textProblem(card.answer, LIMITS.answer, 'the right answer') },
  ]),
  copy: ({ cards }) => ({ cards: cards.map(({ title, points, picture, question, fact, answer }) => ({ title, points, picture, question, fact: typeof fact === 'string' ? fact.trim() : '', answer })) }),
});
