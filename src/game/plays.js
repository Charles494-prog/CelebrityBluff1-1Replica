import { tiePlay } from './round-1-tie.js';
import { isBackup, pointsFor } from './round-2-game-data.js';

export function squarePlay({ step, board, shown, used, card, call, said, marks, tie }, boards, { statements = [], teams = [] } = {}) {
  const { cards } = boards[board];
  const now = card === null ? null : cards[card];
  return {
    step,
    set: board,
    sets: boards.length,
    shown,
    card,
    call,
    cards: cards.map(({ title, points }, i) => ({ title, points, used: used.includes(i) })),
    question: now?.question ?? '',
    fact: now?.fact ?? '',
    answer: now?.answer ?? '',
    said,
    marks,
    tie: tiePlay(tie, statements, teams),
  };
}

export function wordPlay({ phase, word, paused }, words) {
  return {
    step: phase,
    word,
    words: words.length,
    points: pointsFor(words, word),
    backup: isBackup(word),
    paused,
    clue: words[word].clue,
    answer: words[word].answer,
  };
}

export function tenPlay({ begun, at, calls, opened, shown }, statements) {
  const isReview = calls.length === statements.length;
  const markOf = (i) => (!statements[i].answer || !calls[i] ? '' : calls[i] === statements[i].answer ? 'right' : 'wrong');
  return {
    step: !begun ? 'start' : isReview ? 'review' : 'play',
    at,
    opened,
    list: statements.map(({ text, answer }, i) => ({ text, truth: answer, said: calls[i] ?? '', mark: markOf(i), shown: shown.includes(i) })),
    right: calls.filter((_, i) => markOf(i) === 'right').length,
  };
}

export function fourPlay({ phase, topic, used, step, open, picks, shown }, topics) {
  const now = topic === null ? null : topics[topic];
  const isBonus = phase === 'bonus';
  const choices = !now || phase === 'topics' ? [] : isBonus ? now.bonus.choices : now.choices;
  return {
    step: ['board', 'bonus'].includes(phase) ? (open ? 'reveal' : 'pick') : phase,
    bonus: isBonus,
    at: step,
    topics: topics.map(({ name }, i) => ({ name, used: used.includes(i), chosen: i === topic })),
    question: !now ? '' : isBonus ? now.bonus.question : now.question,
    choices: choices.map(({ text, answer }, i) => ({ text, truth: answer, picked: picks.includes(i), shown: shown.includes(i) })),
  };
}

export const jackpotPlay = ({ view, game, right, final }, known) => ({ step: view, game, right, final, known });
