import { createContent, isList, isObject, textProblem } from './questions-check.js';

export const LIMITS = { name: 30, question: 250, choice: 60 };

const hasChoices = (value, size) => isList(value, size) && value.every(isObject);
const choiceProblems = (choices, group) => choices.flatMap(({ text, answer }, i) => [
  { path: `${group}.${i}`, text: textProblem(text, LIMITS.choice, 'a choice') },
  { path: `${group}.${i}`, text: ['FACT', 'BLUFF'].includes(answer) ? null : 'Choose FACT or BLUFF.' },
]);
const copyChoices = (choices) => choices.map(({ text, answer }) => ({ text, answer }));

export const finalFour = createContent({
  least: 3,
  most: 3,
  hasShape: (topic) => isObject(topic) && hasChoices(topic.choices, 6) && isObject(topic.bonus) && hasChoices(topic.bonus.choices, 4),
  problemsIn: ({ name, question, choices, bonus }) => [
    { path: 'name', text: textProblem(name, LIMITS.name, 'a name') },
    { path: 'question', text: textProblem(question, LIMITS.question, 'a question') },
    ...choiceProblems(choices, 'choice'),
    { path: 'bonus', text: textProblem(bonus.question, LIMITS.question, 'the final question') },
    ...choiceProblems(bonus.choices, 'bonus'),
  ],
  copy: ({ name, question, choices, bonus }) => ({
    name,
    question,
    choices: copyChoices(choices),
    bonus: { question: bonus.question, choices: copyChoices(bonus.choices) },
  }),
});
