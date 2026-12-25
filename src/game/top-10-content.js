import { createContent, isList, isObject, textProblem } from './questions-check.js';

export const STATEMENTS = 10;
export const LIMITS = { statement: 200 };
export const SAMPLE = [{
  statements: [
    { text: 'Ang Mount Apo ang pinakamataas na bundok sa Pilipinas.', answer: 'FACT' },
    { text: 'Si Andres Bonifacio ang sumulat ng Noli Me Tangere.', answer: 'BLUFF' },
    { text: 'Tatlo ang puso ng octopus.', answer: 'FACT' },
    { text: 'Mas malaki ang buwan kaysa sa araw.', answer: 'BLUFF' },
    { text: 'Ang giraffe ang pinakamatangkad na hayop sa mundo.', answer: 'FACT' },
    { text: 'Cebu ang pinakamalaking isla sa Pilipinas.', answer: 'BLUFF' },
    { text: 'Mahigit 7,000 ang mga isla ng Pilipinas.', answer: 'FACT' },
    { text: 'Anim ang paa ng gagamba.', answer: 'BLUFF' },
    { text: 'Si Emilio Aguinaldo ang unang pangulo ng Pilipinas.', answer: 'FACT' },
    { text: 'Ang ibig sabihin ng CPU ay Computer Personal Unit.', answer: 'BLUFF' },
  ],
}];

export const filled = ([{ statements }]) => statements.filter(({ text }) => text.trim());

export const top10 = createContent({
  least: 1,
  most: 1,
  hasShape: (set) => isObject(set) && isList(set.statements, STATEMENTS) && set.statements.every((one) =>
    isObject(one) && typeof one.text === 'string' && ['', 'FACT', 'BLUFF'].includes(one.answer)),
  problemsIn: ({ statements }) => (statements.some(({ text }) => text.trim())
    ? statements.map(({ text }, i) => ({ path: `statement.${i}`, text: text.trim() ? textProblem(text, LIMITS.statement, 'a statement') : null }))
    : [{ path: 'statement.0', text: 'Write at least one statement.' }]),
  copy: ({ statements }) => ({ statements: statements.map(({ text, answer }) => ({ text: text.trim(), answer })) }),
});
