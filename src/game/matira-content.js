import { createContent, isList, isObject, textProblem } from './questions-check.js';

export const MATIRA_STATEMENTS = 20;
export const MATIRA_LIMIT = 200;
const first = [
  { text: 'Ang puso ng tao ay may apat na silid.', answer: 'FACT' },
  { text: 'Ang paniki ay isang uri ng ibon.', answer: 'BLUFF' },
  { text: 'Si Lapu-Lapu ang namuno sa Labanan sa Mactan.', answer: 'FACT' },
  { text: 'Mas malapit sa Araw ang Mars kaysa sa Earth.', answer: 'BLUFF' },
  { text: 'Ang Davao City ay nasa Mindanao.', answer: 'FACT' },
  { text: 'Kumukulo ang purong tubig sa 50 degrees Celsius sa tabing-dagat.', answer: 'BLUFF' },
  { text: 'Si Juan Luna ang nagpinta ng Spoliarium.', answer: 'FACT' },
  { text: 'May walong araw ang isang linggo.', answer: 'BLUFF' },
  { text: 'Ang RAM ay pansamantalang memorya ng computer.', answer: 'FACT' },
  { text: 'Ang balyena ay isang isda.', answer: 'BLUFF' },
];

export const MATIRA_SAMPLE = [{ statements: Array.from({ length: MATIRA_STATEMENTS }, (_, i) => first[i] ?? { text: '', answer: 'FACT' }) }];
export const filledMatira = ([{ statements }]) => statements.filter(({ text }) => text.trim());

export const matira = createContent({
  least: 1,
  most: 1,
  hasShape: (set) => isObject(set) && isList(set.statements, MATIRA_STATEMENTS) && set.statements.every((one) => isObject(one) && typeof one.text === 'string' && ['FACT', 'BLUFF'].includes(one.answer)),
  problemsIn: ({ statements }) => (statements.some(({ text }) => text.trim())
    ? statements.map(({ text }, i) => ({ path: `statement.${i}`, text: text.trim() ? textProblem(text, MATIRA_LIMIT, 'a statement') : null }))
    : [{ path: 'statement.0', text: 'Write at least one statement.' }]),
  copy: ({ statements }) => ({ statements: statements.map(({ text, answer }) => ({ text: text.trim(), answer })) }),
});
