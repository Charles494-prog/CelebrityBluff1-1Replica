import { USUAL_POINTS } from '../game/round-2-game-data.js';
import { readAmount, sharesOf } from '../game/jackpot-content.js';
import { CARDS, LIMITS as ROUND_1 } from '../game/round-1-content.js';
import { drawFace } from '../game/round-1-face.js';
import { LEVELS, LIMITS as WORD_WAR, MIXES, USUAL_LEVELS, hasSameLetters, letterTip, mixLetters } from '../game/round-2-content.js';
import { LIMITS as FINAL, fixAnswers, isFact } from '../game/round-3-content.js';
import { MATIRA_LIMIT } from '../game/matira-content.js';
import { TIE_LIMIT } from '../game/round-1-tie.js';
import { LIMITS as TOP_10 } from '../game/top-10-content.js';
import { wordShape } from '../game/word-shapes.js';
import { createFields, make } from './setup-parts.js';

const SIDE = 1_000;
const PICTURE_NOTES = {
  offline: 'The picture was not added: the show cannot be reached.',
  'too-large': 'That picture is too big. Choose another one.',
  'too-many-pictures': 'There is no room for more pictures.',
};

async function shrink(file) {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, SIDE / Math.max(image.width, image.height));
  const canvas = make('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const pen = canvas.getContext('2d');
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(image, 0, 0, canvas.width, canvas.height);
  const save = (type) => new Promise((done) => canvas.toBlob(done, type, 0.88));
  const small = await save('image/webp');
  return small?.type === 'image/webp' ? small : save('image/jpeg');
}

async function upload(blob) {
  try {
    const answer = await fetch('/api/pictures', { method: 'POST', headers: { 'Content-Type': blob.type }, body: blob, signal: AbortSignal.timeout(20_000) });
    return await answer.json();
  } catch {
    return { ok: false, reason: 'offline' };
  }
}

function drawCard(card, i, { fields, note }) {
  card.fact ??= '';
  const face = make('div', { class: 'preview' });
  const show = () => face.replaceChildren(drawFace({ ...card, title: card.title || ' ' }));
  const file = make('input', { type: 'file', accept: 'image/*', hidden: '' });
  const nameChoose = () => { choose.textContent = card.picture ? 'Change picture' : 'Choose a picture'; };
  const choose = make('button', { class: 'choose', onclick: () => file.click() });
  nameChoose();
  file.addEventListener('change', async () => {
    const [picked] = file.files;
    file.value = '';
    if (!picked) return;
    choose.disabled = true;
    choose.textContent = 'Adding the picture…';
    let answer;
    try {
      answer = await upload(await shrink(picked));
    } catch {
      answer = { ok: false, reason: 'not-a-picture' };
    }
    choose.disabled = false;
    if (answer.ok) {
      card.picture = answer.picture;
      show();
      fields.solved(`${i}.picture`, choose);
    } else note(PICTURE_NOTES[answer.reason] ?? 'That file is not a picture. Choose a JPG, PNG or WebP.');
    nameChoose();
  });
  show();
  const look = fields.box(`${i}.picture`, '', face, { tag: 'div', name: 'look' });
  face.after(choose, file);
  return make(
    'article',
    { class: 'form with-look', 'aria-label': `Card ${i + 1}` },
    make('h3', {}, `Card ${i + 1}`),
    look,
    make(
      'div',
      { class: 'fields' },
      fields.text(`${i}.title`, 'Title', card, 'title', { most: ROUND_1.title, done: show }),
      fields.text(`${i}.points`, 'Points', card, 'points', { most: 6, done: show, read: (value) => (value.replace(/\D/g, '') === '' ? '' : Number(value.replace(/\D/g, ''))) }),
      fields.text(`${i}.question`, 'Question', card, 'question', { most: ROUND_1.question, long: true, name: 'full' }),
      fields.text(`${i}.fact`, 'Fact sentence for the reveal. Stop before the answer (you may leave it empty)', card, 'fact', { most: ROUND_1.fact, long: true, name: 'full' }),
      fields.text(`${i}.answer`, 'Right answer (Tamang Sagot)', card, 'answer', { most: ROUND_1.answer, name: 'full' }),
    ),
  );
}

function drawWord(word, { fields, place }) {
  const loud = (value) => value.toUpperCase();
  word.levels ??= [...USUAL_LEVELS];
  word.points ??= USUAL_POINTS[Math.min(place, USUAL_POINTS.length - 1)];
  const rows = word.scrambles.map((_, i) => {
    const tip = make('small');
    const box = fields.text(`mix.${i}`, `Mix ${i + 1}`, word.scrambles, i, { most: WORD_WAR.answer, read: loud, done() {
      word.levels[i] = 'own';
      show();
      fields.solved(`mix.${i}`, input);
    } });
    const input = box.querySelector('input');
    const levels = make('div', { class: 'levels', role: 'group', 'aria-label': `Difficulty of mix ${i + 1}` });
    const show = () => {
      input.value = word.scrambles[i];
      const [mixed, answer] = [word.scrambles[i].trim(), word.answer.trim()];
      tip.textContent = !mixed || !answer ? '' : letterTip(mixed, answer);
      [...levels.children].forEach((node, at) => {
        node.setAttribute('aria-pressed', String(LEVELS[at] === word.levels[i]));
        node.disabled = !answer;
      });
    };
    const mix = (level = word.levels[i]) => {
      word.levels[i] = level === 'own' ? USUAL_LEVELS[i] : level;
      word.scrambles[i] = word.answer.trim() ? mixLetters(word.answer, word.levels[i], word.scrambles.filter((_, other) => other !== i)) : '';
      show();
      fields.solved(`mix.${i}`, input);
    };
    LEVELS.forEach((level) => levels.append(make('button', { onclick: () => mix(level) }, level[0].toUpperCase() + level.slice(1))));
    box.append(tip);
    show();
    return { node: make('div', { class: 'mix' }, box, levels), mix, show };
  });
  return [make(
    'article',
    { class: 'form', 'aria-label': 'Word' },
    fields.text('clue', 'Clue', word, 'clue', { most: WORD_WAR.clue }),
    fields.text('answer', 'Correct word', word, 'answer', { most: WORD_WAR.answer, read: loud, done() {
      rows.forEach((row, i) => (hasSameLetters(word.scrambles[i], word.answer) && word.scrambles[i] ? row.show() : row.mix()));
    } }),
    fields.text('points', 'Points', word, 'points', { most: 7, read: readAmount }),
    make('p', { class: 'hint' }, 'Words 1 to 3 are the game. Later words are backups, used only when teams tie.'),
    make('p', { class: 'hint' }, 'The letters mix by themselves. Press a level to mix again, or type the letters yourself.'),
    ...rows.map(({ node }) => node),
  )];
}

function drawStatements({ statements }, { fields }) {
  return [make(
    'article',
    { class: 'form', 'aria-label': 'Statements' },
    make('p', { class: 'hint' }, 'Empty statements are skipped. FACT or BLUFF here is only shown to you.'),
    ...drawChoices(statements, 'statement', fields, { most: TOP_10.statement, noun: 'Statement', long: true }),
  )];
}

function drawMatira({ statements }, { fields }) {
  return [make(
    'article',
    { class: 'form', 'aria-label': 'Matira Matibay' },
    make('p', { class: 'hint' }, 'The optional round that chooses the players. Empty statements are skipped. Start easy, and make them harder.'),
    ...drawChoices(statements, 'statement', fields, { most: MATIRA_LIMIT, noun: 'Statement', long: true }),
  )];
}

function drawTie({ statements }, { fields }) {
  return [make(
    'article',
    { class: 'form', 'aria-label': 'Tie-breaker' },
    make('p', { class: 'hint' }, 'For teams with the same lowest points after Round 1. The first team to buzz or raise a hand says FACT or BLUFF. Right: they stay. Wrong: they are out.'),
    ...drawChoices(statements, 'statement', fields, { most: TIE_LIMIT, noun: 'Statement', long: true }),
  )];
}

function drawChoices(choices, group, fields, { most = FINAL.choice, noun = 'Choice', long = false } = {}) {
  const count = make('p', { class: 'hint' });
  const tell = () => {
    const facts = choices.filter(({ answer }) => answer === 'FACT').length;
    count.textContent = `${facts} FACT, ${choices.length - facts} BLUFF`;
  };
  const rows = choices.map((choice, i) => {
    const row = make('div', { class: 'choice-row' }, fields.text(`${group}.${i}`, '', choice, 'text', { most, long, about: `${noun} ${i + 1}` }));
    const calls = make('div', { class: 'calls', role: 'group', 'aria-label': `${noun} ${i + 1} is` });
    ['FACT', 'BLUFF'].forEach((answer) => {
      const node = make('button', { class: `call-${answer.toLowerCase()}`, onclick() {
        choice.answer = answer;
        mark();
        tell();
        fields.solved('', node);
      } }, wordShape(answer));
      node.dataset.answer = answer;
      node.setAttribute('aria-label', answer);
      calls.append(node);
    });
    const mark = () => [...calls.children].forEach((node) => node.setAttribute('aria-pressed', String(node.dataset.answer === choice.answer)));
    mark();
    row.append(calls);
    return row;
  });
  tell();
  return [...rows, count];
}

const oddTopics = new WeakSet();
const seenProblems = new WeakSet();
let part = 'main';

function mixPlaces(list) {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const other = Math.floor(Math.random() * (i + 1));
    [list[i], list[other]] = [list[other], list[i]];
  }
}

function drawTopic(topic, { fields, problems: all, redraw }) {
  const problems = all.filter(({ path }) => !path.startsWith('bonus.'));
  const isNew = problems.some((problem) => !seenProblems.has(problem));
  problems.forEach((problem) => seenProblems.add(problem));
  const { wasRight, links } = fixAnswers(topic);
  if (!wasRight) oddTopics.add(topic);
  const isFinalPath = (path) => /^(bonus|pick)/.test(path);
  if (isNew && problems.every(({ path }) => isFinalPath(path) === (part === 'main'))) part = part === 'main' ? 'final' : 'main';
  const isMain = part === 'main';
  const warn = (path) => problems.filter((problem) => problem.path === path).map(({ text }) => make('p', { class: 'warn' }, text));

  const tab = (name, label) => {
    const hasProblem = problems.some(({ path }) => isFinalPath(path) === (name === 'final'));
    return make('button', { 'aria-pressed': String(part === name), class: hasProblem ? 'has-problem' : '', onclick() {
      part = name;
      redraw(() => false);
    } }, label);
  };
  const tabs = make('div', { class: 'parts', role: 'group', 'aria-label': 'Part of the topic' }, tab('main', 'Main question'), tab('final', 'Final question'));

  const board = make('div', { class: `board ${isMain ? 'six' : 'two'}`, 'aria-hidden': 'true' });
  const drawBoard = () => board.replaceChildren(...(isMain ? topic.choices : topic.bonus.choices).map((choice) => make('span', { class: isFact(choice) ? 'right' : '' }, choice.text.trim() || '…')));
  drawBoard();
  const places = make(
    'section',
    { class: 'form', 'aria-label': 'On the big screen' },
    make('div', { class: 'line' }, make('h3', {}, 'On the big screen'), make('button', { class: 'quiet', onclick() {
      mixPlaces(isMain ? topic.choices : topic.bonus.choices);
      redraw(() => false);
    } }, 'Mix the places')),
    board,
    make('p', { class: 'hint' }, 'Only you see the blue ones: they are right.'),
  );

  if (!isMain) {
    const rows = topic.bonus.choices.map((choice, i) => make('button', { class: 'one', 'aria-pressed': String(isFact(choice)), onclick() {
      topic.bonus.choices.forEach((other, at) => { other.answer = at === i ? 'FACT' : 'BLUFF'; });
      redraw((path) => path === 'pick');
    } }, make('span', {}, choice.text.trim() || 'Empty: write it in Main question'), ...(isFact(choice) ? [make('i', { class: 'tag fact' }, 'Right')] : [])));
    return [
      tabs,
      make(
        'article',
        { class: 'form', 'aria-label': 'Final question' },
        make('p', { class: 'hint' }, 'For the team that got 4 of 4 and goes all the way.'),
        fields.text('bonus', 'Final question', topic.bonus, 'question', { most: FINAL.question, long: true }),
        make('h3', {}, 'Tap the one right answer'),
        make('p', { class: 'hint' }, 'The choices are the 4 right answers of the main question. To change a word, go to Main question.'),
        ...warn('pick'),
        make('div', { class: 'ones', role: 'group', 'aria-label': 'The one right answer' }, ...rows),
      ),
      places,
    ];
  }

  const answers = (wanted, about) => topic.choices.flatMap((choice, i) => (isFact(choice) === wanted ? [[choice, i]] : [])).map(([choice, i], n) => fields.text(`choice.${i}`, '', choice, 'text', { most: FINAL.choice, about: `${about} ${n + 1}`, done() {
    const at = links.indexOf(choice);
    if (at >= 0) topic.bonus.choices[at].text = choice.text;
    drawBoard();
  } }));
  const group = (word, title, nodes) => make('div', { class: `answers ${word}` }, make('h3', {}, title), ...nodes);
  return [
    tabs,
    make(
      'article',
      { class: 'form', 'aria-label': 'Topic' },
      ...(oddTopics.has(topic) ? [make('p', { class: 'warn' }, 'This topic did not have 4 right and 2 wrong answers. Check the boxes before you save.')] : []),
      fields.text('name', 'Name of the topic', topic, 'name', { most: FINAL.name }),
      fields.text('question', 'Main question', topic, 'question', { most: FINAL.question, long: true }),
      ...warn('choice'),
      group('right', '4 right answers', answers(true, 'Right answer')),
      group('wrong', '2 wrong answers', answers(false, 'Wrong answer')),
    ),
    places,
  ];
}

const blankTopic = () => {
  const choices = Array.from({ length: 6 }, (_, i) => ({ text: '', answer: i < 4 ? 'FACT' : 'BLUFF' }));
  mixPlaces(choices);
  return { name: '', question: '', choices, bonus: { question: '', choices: Array.from({ length: 4 }, () => ({ text: '', answer: 'BLUFF' })) } };
};

const followed = new WeakMap();

function drawJackpot(set, { fields }) {
  const row = (group, i, label) => fields.text(`${group}.${i}`, label, set[group], i, { most: 7, read: readAmount });
  const four = set.four.map((_, i) => row('four', i, `${i + 1} correct`));
  const ten = set.ten.map((_, i) => row('ten', i, `${i + 1} correct`));
  if (!followed.has(set)) followed.set(set, sharesOf(Number(set.prize)));
  const isUsual = () => JSON.stringify([set.four, set.ten]) === JSON.stringify([followed.get(set).four, followed.get(set).ten]);
  const put = (group, nodes, amounts) => amounts.forEach((amount, i) => {
    set[group][i] = amount;
    const input = nodes[i].querySelector('input');
    input.value = amount;
    fields.solved(`${group}.${i}`, input);
  });
  const prize = fields.text('prize', 'Overall prize', set, 'prize', { most: 7, read: readAmount, done() {
    if (set.prize === '' || !isUsual()) return;
    const shares = sharesOf(set.prize);
    followed.set(set, shares);
    put('four', four, shares.four);
    put('ten', ten, shares.ten);
  } });
  return [
    make('article', { class: 'form', 'aria-label': 'Overall prize' }, prize, make('p', { class: 'hint' }, 'The amounts below follow the overall prize until you change one of them.')),
    make('article', { class: 'form', 'aria-label': 'Final Four prizes' }, make('h3', {}, 'Final Four'), ...four, make('p', { class: 'hint' }, 'Final question: right wins the overall prize, wrong gets half of the last amount.')),
    make('article', { class: 'form', 'aria-label': 'Top 10 prizes' }, make('h3', {}, 'Top 10'), ...ten, make('p', { class: 'hint' }, 'All 10 correct wins the overall prize.')),
  ];
}

const blankCard = (points) => ({ title: '', points, picture: '', question: '', fact: '', answer: '' });

export const FORMS = [
  { game: 'matira-matibay', title: 'Matira Matibay', noun: 'Set', back: 'Put back the first statements', draw: drawMatira },
  {
    game: 'round-1',
    title: 'Fact or Bluff',
    noun: 'Set',
    add: '+ Add a set',
    blank: (last) => ({ cards: Array.from({ length: CARDS }, () => blankCard(last.cards[0].points)) }),
    draw: (set, tools) => set.cards.map((card, i) => drawCard(card, i, tools)),
  },
  { game: 'tie-breaker', title: 'Round 1 tie-breaker', noun: 'Set', back: 'Put back the first two statements', draw: drawTie },
  {
    game: 'round-2-game',
    title: 'Word War',
    noun: 'Word',
    add: '+ Add a word',
    blank: () => ({ clue: '', answer: '', scrambles: Array(MIXES).fill(''), levels: [...USUAL_LEVELS], points: USUAL_POINTS.at(-1) }),
    draw: drawWord,
  },
  { game: 'top-10', title: 'Top 10', noun: 'Set', clear: 'Clear all statements', draw: drawStatements },
  { game: 'round-3', title: 'Final Four', noun: 'Topic', add: '+ Add a topic', nameOf: ({ name }) => name.trim(), blank: blankTopic, draw: drawTopic },
  { game: 'jackpot', title: 'Jackpot', noun: 'Set', back: 'Put back the usual numbers', draw: drawJackpot },
].map((form) => ({ ...form, draw: (item, { problems, changed, ...tools }) => form.draw(item, { ...tools, problems, fields: createFields({ problems, changed }) }) }));
