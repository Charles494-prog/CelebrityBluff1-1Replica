import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { createClock } from '../src/game/round-2-game-clock.js';
import { USUAL_LEVELS, hasSameLetters, letterTip, levelOf, mixLetters, wordWar } from '../src/game/round-2-content.js';
import { WORDS, dressWord, pointsFor, pointsLeft } from '../src/game/round-2-game-data.js';
import { createWordWar } from '../src/game/round-2-game-rules.js';
import { leadOf } from '../src/show/lead.js';
import { PAGES, nextOf } from '../src/show/pages.js';
import { createRunner } from '../src/game/runner.js';

const { rules, wordOnBoard } = createWordWar(() => WORDS);
const sorted = (text) => [...text].sort().join('');
const ids = (runner) => runner.actions().map(({ id }) => id);
const mainId = (runner) => runner.actions().find(({ main }) => main)?.id;
const playTo = (...steps) => {
  const runner = createRunner(rules);
  steps.forEach((step) => assert.equal(runner.act(step), true, step));
  return runner;
};

test('five words in the PowerPoint order with four scrambles each', () => {
  assert.deepEqual(WORDS.map(({ clue }) => clue), ['DEMAND-ING!', 'SAYA KA?', 'NAHIHILO, NALILITO', 'SAKIT SA ULO', 'ALMA MATTER']);
  assert.deepEqual(WORDS.map(({ answer }) => answer), [
    'BACHELOR OF INFORMATION TECHNOLOGY', 'IT WEEK', 'CISCO NETWORKING', 'PROGRAMMING', 'CLASS REUNION',
  ]);
  WORDS.forEach(({ scrambles, holds, answer, rows }) => {
    assert.equal(scrambles.length, 4);
    assert.equal(holds.length, 3);
    assert.equal(rows.reduce((a, b) => a + b), answer.split(' ').length);
  });
  assert.deepEqual(WORDS.map(({ holds }) => holds[0]), [6000, 5000, 5000, 5000, 5000]);
});

test('only the first scramble of the first word has other letters than its answer', () => {
  const wrong = WORDS.flatMap(({ answer, scrambles }) => scrambles.filter((text) =>
    text.split(' ').some((part, index) => sorted(part) !== sorted(answer.split(' ')[index]))));
  assert.deepEqual(wrong, ['HEORCLBA FO OFROMTIANIN OOCTCNYELHG']);
  assert.equal(sorted(wrong[0]), sorted(`${WORDS[0].answer}C`));
});

test('no scramble shows its answer and the leftover template text is nowhere', () => {
  WORDS.forEach(({ answer, scrambles }) => assert.ok(!scrambles.includes(answer)));
  assert.doesNotMatch(JSON.stringify(WORDS), /LOCALE|CONGREGATION|CHRONICLER/);
});

test('main actions play every word to the end', () => {
  const runner = createRunner(rules);
  const seen = [];
  while (mainId(runner)) {
    const id = mainId(runner);
    runner.act(id);
    seen.push(id);
  }
  assert.equal(seen.length, 20);
  assert.deepEqual(runner.state, { run: runner.state.run, word: 4, phase: 'over', step: 0, paused: false });
  assert.ok(rules.isValid(runner.state));
  assert.deepEqual(runner.actions(), []);
});

test('shuffling keeps the order and stops at the fourth scramble', () => {
  WORDS.forEach((word, index) => {
    const runner = createRunner(rules, { word: index, phase: 'scramble', step: 0, paused: false });
    const shown = [wordOnBoard(runner.state)];
    while (runner.act('shuffle')) shown.push(wordOnBoard(runner.state));
    assert.deepEqual(shown, word.scrambles);
    assert.deepEqual(ids(runner), ['reveal']);
  });
});

test('the answer can be shown from every scramble, paused or not, and only then', () => {
  WORDS.forEach((word, index) => word.scrambles.forEach((_, step) => [false, true].forEach((paused) => {
    if (paused && step === 3) return;
    const runner = createRunner(rules, { word: index, phase: 'scramble', step, paused });
    assert.notEqual(wordOnBoard(runner.state), word.answer);
    runner.act('reveal');
    assert.equal(wordOnBoard(runner.state), word.answer);
    assert.equal(runner.act('shuffle'), false);
    assert.equal(runner.act('pause'), false);
  })));
  assert.equal(wordOnBoard(playTo('clue').state), '');
});

test('pause and resume, with a shuffle by hand while paused', () => {
  const runner = playTo('clue', 'scramble', 'pause');
  assert.deepEqual(ids(runner), ['reveal', 'resume', 'shuffle']);
  runner.act('shuffle');
  assert.deepEqual([runner.state.step, runner.state.paused], [1, true]);
  runner.act('resume');
  assert.deepEqual(ids(runner), ['reveal', 'pause', 'shuffle']);
  runner.act('pause');
  runner.act('shuffle');
  runner.act('shuffle');
  assert.deepEqual([runner.state.step, runner.state.paused], [3, false]);
});

test('undo walks back through every state', () => {
  const runner = createRunner(rules);
  const states = [runner.state];
  ['clue', 'scramble', 'shuffle', 'pause', 'resume', 'shuffle', 'reveal', 'next', 'clue'].forEach((id) => {
    runner.act(id);
    states.push(runner.state);
  });
  while (states.length > 1) {
    states.pop();
    runner.undo();
    assert.deepEqual(runner.state, states.at(-1));
  }
  assert.equal(runner.undo(), false);
});

test('only sound saved states are taken after a refresh', () => {
  const runner = playTo('clue', 'scramble', 'shuffle', 'pause');
  assert.ok(rules.isValid(JSON.parse(JSON.stringify(runner.state))));
  const good = { word: 0, phase: 'scramble', step: 0, paused: false };
  [null, {}, 7, 'x', { ...good, word: 5 }, { ...good, word: '0' }, { ...good, step: 4 }, { ...good, step: -1 },
    { ...good, phase: 'end' }, { ...good, paused: 1 }, { ...good, step: 3, paused: true }, { ...good, phase: 'clue', step: 2 }]
    .forEach((saved) => assert.equal(rules.isValid(saved), false, JSON.stringify(saved)));
});

test('the clock keeps the time left, rings once and can be cleared', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  let rings = 0;
  const clock = createClock(() => { rings += 1; }, () => Date.now());
  clock.set(5000);
  clock.go();
  clock.go();
  mock.timers.tick(3000);
  clock.hold();
  mock.timers.tick(9000);
  assert.deepEqual([rings, clock.left, clock.running], [0, 2000, false]);
  clock.go();
  mock.timers.tick(1999);
  assert.equal(rings, 0);
  mock.timers.tick(1);
  assert.equal(rings, 1);
  clock.go();
  mock.timers.tick(9000);
  assert.equal(rings, 1);
  clock.set(1000);
  clock.go();
  clock.clear();
  clock.go();
  mock.timers.tick(9000);
  assert.equal(rings, 1);
  mock.timers.reset();
});

test('words from the controller: the originals keep their look, new ones are mixed, unfinished ones are refused', () => {
  const plain = wordWar.clean(WORDS);
  assert.deepEqual(plain.map(dressWord), WORDS);
  const answer = 'BAGONG SALITA';
  const scrambles = USUAL_LEVELS.map((level) => mixLetters(answer, level));
  assert.ok(scrambles.every((mixed) => hasSameLetters(mixed, answer) && mixed !== answer));
  assert.deepEqual(wordWar.clean([{ clue: 'BAGO', answer, scrambles }]), [{ clue: 'BAGO', answer, scrambles }]);
  assert.equal(wordWar.clean([{ clue: 'BAGO', answer, scrambles: [answer, ...scrambles.slice(1)] }]), null);
  assert.equal(wordWar.clean([{ clue: '', answer, scrambles }]), null);
});

test('each difficulty moves more letters, and never shows the answer', () => {
  const answer = 'BACHELOR OF INFORMATION TECHNOLOGY';
  ['easy', 'medium', 'hard'].forEach((level) => {
    for (let i = 0; i < 50; i += 1) assert.equal(levelOf(mixLetters(answer, level), answer), level);
  });
  ['IT', 'IT WEEK', 'NO', 'AB CD', 'CLASS REUNION'].forEach((word) => ['easy', 'medium', 'hard'].forEach((level) => {
    const mixed = mixLetters(word, level);
    assert.ok(mixed !== word && hasSameLetters(mixed, word), `${word} ${level} ${mixed}`);
  }));
});

test('the difficulty of each mix is kept, and a wrong one is refused', () => {
  const word = { clue: 'A', answer: 'BAGO', scrambles: ['GABO', 'OGAB', 'ABGO', 'BAOG'], levels: ['hard', 'hard', 'own', 'easy'] };
  assert.deepEqual(wordWar.clean([word]), [word]);
  assert.equal(wordWar.clean([{ ...word, levels: ['hard', 'hard', 'x', 'easy'] }]), null);
});

test('words are worth 50, 70 and 100, and later words are backups', () => {
  assert.deepEqual(WORDS.map((_, i) => pointsFor(WORDS, i)), [50, 70, 100, 100, 100]);
  assert.deepEqual(WORDS.map((_, i) => pointsLeft(WORDS, i)), [170, 100, 0, 0, 0]);
  const own = WORDS.map((word, i) => ({ ...word, points: i + 1 }));
  assert.deepEqual([pointsFor(own, 4), pointsLeft(own, 0), pointsLeft(own.slice(0, 2), 0)], [5, 5, 2]);
  assert.match(createRunner(rules, { word: 3, phase: 'ready', step: 0, paused: false }).actions()[0].label, /100 points, backup word/);
  const word = { clue: 'A', answer: 'BAGO', scrambles: ['GABO', 'OGAB', 'ABGO', 'BAOG'] };
  assert.deepEqual(wordWar.clean([{ ...word, points: 300 }]), [{ ...word, points: 300 }]);
  ['', 0, 1.5, 1e7].forEach((points) => assert.equal(wordWar.clean([{ ...word, points }]), null));
});

test('the game ends early only when nobody can catch up, and a tie goes on', () => {
  const after = (left, ...points) => leadOf(points.map((amount, i) => ({ name: `T${i}`, points: amount })), left);
  assert.ok(after(10000, 12000, 0).isDecided);
  assert.ok(!after(10000, 7000, 5000).isDecided);
  assert.ok(!after(10000, 10000, 0).isDecided);
  assert.deepEqual(after(0, 12000, 12000), { first: ['T0', 'T1'], lead: 0, isTied: true, isDecided: false });
  assert.deepEqual(after(0, 10000, 12000).first, ['T1']);
  assert.ok(after(0, -5, -10).isDecided);
});

test('the Celebrity Bluff screen leads on from the round that was open before it', () => {
  const next = (from) => nextOf(PAGES[0], from);
  assert.deepEqual(next(null), ['fact-or-bluff-intro']);
  assert.deepEqual(next('fact-or-bluff-intro'), ['fact-or-bluff']);
  assert.deepEqual(next('fact-or-bluff'), ['word-war-intro']);
  assert.deepEqual(next('word-war-intro'), ['word-war']);
  assert.deepEqual(next('word-war'), ['top-10-intro', 'final-four-intro']);
});

test('the tip names the extra and the missing letters', () => {
  assert.equal(letterTip('GNITN', 'NGITI'), '+N (extra, take out)   −I (missing, add)');
  assert.equal(letterTip('NGITIN', 'NGITI'), '+N (extra, take out)');
  assert.equal(letterTip('GITI', 'NGITI'), '−N (missing, add)');
  assert.equal(letterTip('ngitiaa', 'NGITI'), '+AA (extra, take out)');
  assert.equal(letterTip('IT GIN', 'NGITI'), '');
});
