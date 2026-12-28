import { createContent, isList, isObject, textProblem } from './questions-check.js';

export const RIGHT = 4;
export const MOST_TOPICS = 6;
export const LIMITS = { name: 30, question: 250, choice: 60 };

const hasChoices = (value, size) => isList(value, size) && value.every(isObject);
const choiceProblems = (choices, group) => choices.flatMap(({ text, answer }, i) => [
  { path: `${group}.${i}`, text: textProblem(text, LIMITS.choice, 'a choice') },
  { path: `${group}.${i}`, text: ['FACT', 'BLUFF'].includes(answer) ? null : 'Choose FACT or BLUFF.' },
]);
const plainText = (text) => String(text).toLowerCase().replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const isFact = ({ answer }) => answer === 'FACT';
const textsOf = (choices) => choices.map(({ text }) => String(text).trim()).sort().join('|');

export function fixAnswers(topic) {
  const { choices, bonus } = topic;
  const facts = choices.filter(isFact);
  const others = choices.filter((choice) => !isFact(choice));
  const wasRight = facts.length === RIGHT;
  facts.slice(RIGHT).forEach((choice) => { choice.answer = 'BLUFF'; });
  others.forEach((choice, i) => { choice.answer = i < RIGHT - facts.length ? 'FACT' : 'BLUFF'; });
  const left = choices.filter(isFact);
  const links = bonus.choices.map(({ text }) => {
    const at = left.findIndex((choice) => choice.text.trim() && plainText(choice.text) === plainText(text));
    return at < 0 ? null : left.splice(at, 1)[0];
  });
  let hasPick = false;
  bonus.choices.forEach((choice, i) => {
    if (!links[i]) {
      links[i] = left.shift();
      if (choice.text.trim()) choice.answer = 'BLUFF';
    }
    choice.text = links[i].text;
    if (isFact(choice) && !hasPick) hasPick = true;
    else choice.answer = 'BLUFF';
  });
  return { wasRight, links };
}

const copyChoices = (choices) => choices.map(({ text, answer }) => ({ text, answer }));

export const finalFour = createContent({
  least: 1,
  most: MOST_TOPICS,
  hasShape: (topic) => isObject(topic) && hasChoices(topic.choices, 6) && isObject(topic.bonus) && hasChoices(topic.bonus.choices, 4),
  problemsIn: ({ name, question, choices, bonus }) => [
    { path: 'name', text: textProblem(name, LIMITS.name, 'a name') },
    { path: 'question', text: textProblem(question, LIMITS.question, 'a question') },
    ...choiceProblems(choices, 'choice'),
    { path: 'bonus', text: textProblem(bonus.question, LIMITS.question, 'the final question') },
    ...choiceProblems(bonus.choices, 'bonus'),
  ],
  rulesIn: ({ choices, bonus }) => [
    { path: 'choice', text: choices.filter(isFact).length === RIGHT ? null : 'Write 4 right answers and 2 wrong answers.' },
    { path: 'pick', text: bonus.choices.filter(isFact).length === 1 ? null : 'Tap the one right answer.' },
    { path: 'pick', text: textsOf(bonus.choices) === textsOf(choices.filter(isFact)) ? null : 'The choices must be the 4 right answers of the main question.' },
  ],
  copy: ({ name, question, choices, bonus }) => ({
    name,
    question,
    choices: copyChoices(choices),
    bonus: { question: bonus.question, choices: copyChoices(bonus.choices) },
  }),
});
