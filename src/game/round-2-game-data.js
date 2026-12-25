export const CLUE_SOUND = '/game/round-2-game/clue.wav';

export const USUAL_POINTS = [50, 70, 100];
const REGULAR = USUAL_POINTS.length;
export const pointsFor = (words, i) => words[i].points ?? USUAL_POINTS[Math.min(i, REGULAR - 1)];
export const pointsLeft = (words, i) => words.slice(0, REGULAR).reduce((sum, _, at) => sum + (at > i ? pointsFor(words, at) : 0), 0);
export const isBackup = (i) => i >= REGULAR;

export const WORDS = [
  {
    clue: 'DEMAND-ING!',
    clueSize: 115,
    clueColour: '#ffff00',
    answer: 'BACHELOR OF INFORMATION TECHNOLOGY',
    rows: [2, 1, 1],
    size: 80,
    scrambles: [
      'HEORCLBA FO OFROMTIANIN OOCTCNYELHG',
      'BAHCEOLR FO IONFAMRTNOI OCTHNGEOLY',
      'BCAHELOR FO IAFNOMRTION LEHCOTGNOY',
      'BHALCEOR FO IMNOFAROTIN YOGETCOHNL',
    ],
    holds: [6000, 5000, 5000],
    answerHold: 1000,
  },
  {
    clue: 'SAYA KA?',
    clueSize: 115,
    clueColour: '#ffff00',
    answer: 'IT WEEK',
    rows: [2],
    size: 88,
    scrambles: ['TI EWKE', 'TI EKEW', 'TI KEEW', 'TI EKWE'],
    holds: [5000, 5000, 5000],
    answerHold: 750,
  },
  {
    clue: 'NAHIHILO, NALILITO',
    clueSize: 96,
    clueColour: '#ffff4f',
    answer: 'CISCO NETWORKING',
    rows: [1, 1],
    size: 80,
    scrambles: ['SICCO KREWNOTNIG', 'COSCI TONEKWRNIG', 'ICCOS WOTKERNING', 'CCISO WRKENOTING'],
    holds: [5000, 5000, 5000],
    answerHold: 750,
  },
  {
    clue: 'SAKIT SA ULO',
    clueSize: 96,
    clueColour: '#ffff4f',
    answer: 'PROGRAMMING',
    rows: [1],
    size: 80,
    scrambles: ['RPOGMRAMNIG', 'MRGAPRNMOGI', 'MRPGAGMIRON', 'APRGMMRINOG'],
    holds: [5000, 5000, 5000],
    answerHold: 750,
  },
  {
    clue: 'ALMA MATTER',
    clueSize: 115,
    clueColour: '#ffff4f',
    answer: 'CLASS REUNION',
    rows: [1, 1],
    size: 80,
    scrambles: ['SALSC NOUINER', 'LACSS UNERION', 'CALSS REUINON', 'CLSAS REUNOIN'],
    holds: [5000, 5000, 5000],
    answerHold: 750,
  },
];

function rowsOf(answer) {
  const rows = [];
  let letters = 0;
  answer.split(' ').forEach((word) => {
    if (rows.length && letters + 1 + word.length <= 12) {
      rows[rows.length - 1] += 1;
      letters += 1 + word.length;
    } else {
      rows.push(1);
      letters = word.length;
    }
  });
  return rows;
}

export function dressWord({ clue, answer, scrambles, points }) {
  const sameAnswer = WORDS.find((word) => word.answer === answer);
  const sameClue = WORDS.find((word) => word.clue === clue);
  return {
    clue,
    clueSize: sameClue?.clueSize ?? (clue.length <= 11 ? 115 : 96),
    clueColour: sameClue?.clueColour ?? '#ffff4f',
    answer,
    rows: sameAnswer?.rows ?? rowsOf(answer),
    size: sameAnswer?.size ?? 80,
    scrambles,
    holds: sameAnswer?.holds ?? [5000, 5000, 5000],
    answerHold: sameAnswer?.answerHold ?? 750,
    ...(points && { points }),
  };
}
