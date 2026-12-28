import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { FACT, TOPICS } from '../src/game/round-3-data.js';
import { finalFour, fixAnswers, isFact } from '../src/game/round-3-content.js';
import { createFinalFour } from '../src/game/round-3-rules.js';
import { createRunner } from '../src/game/runner.js';

const { rules } = createFinalFour(() => TOPICS);
const { start, isValid } = rules;
const ids = (runner) => runner.actions().map(({ id }) => id);
const main = (runner) => runner.actions().find((action) => action.main)?.id;

test('three topics, six choices with four facts, four bonus choices with one fact', () => {
  assert.deepEqual(TOPICS.map(({ name }) => name), ['TURUAN MO KO', 'GUSTO KO DYAN', 'BIBILHIN KO YAN']);
  const facts = (choices) => choices.flatMap(({ answer }, i) => (answer === FACT ? [i] : []));
  assert.deepEqual(TOPICS.map(({ choices }) => facts(choices)), [[0, 2, 4, 5], [1, 3, 4, 5], [0, 2, 4, 5]]);
  assert.deepEqual(TOPICS.map(({ bonus }) => facts(bonus.choices)), [[3], [0], [0]]);
  assert.ok(TOPICS.every(({ choices, bonus }) => choices.length === 6 && bonus.choices.length === 4));
});

test('every topic can be played to the end and is then marked as used', () => {
  const runner = createRunner(rules);
  TOPICS.forEach((topic, t) => {
    assert.equal(main(runner), undefined);
    assert.ok(runner.act(`topic-${t}`));
    assert.ok(runner.act('question'));
    for (let i = 0; i < 7; i++) {
      assert.equal(runner.state.phase, i ? 'intro' : 'question');
      assert.ok(runner.act(main(runner)));
    }
    const facts = topic.choices.flatMap(({ answer }, i) => (answer === 'FACT' ? [i] : []));
    for (const [phase, size, picks] of [['board', 6, facts], ['bonus', 4, [2]]]) {
      assert.equal(runner.state.phase, phase);
      assert.ok(!ids(runner).some((id) => id.startsWith('show')));
      assert.ok(runner.act('pick-1'));
      assert.ok(runner.act('pick-1'));
      picks.forEach((i) => assert.ok(runner.act(`pick-${i}`)));
      assert.deepEqual(runner.state.picks, picks);
      assert.ok(runner.act('open'));
      assert.equal(main(runner), undefined);
      for (let i = size - 1; i >= 0; i--) assert.ok(runner.act(`show-${i}`));
      assert.equal(runner.act('show-0'), false);
      assert.ok(isValid(JSON.parse(JSON.stringify(runner.state))));
      assert.ok(runner.act(main(runner)));
    }
    assert.deepEqual(runner.state.used, [0, 1, 2].slice(0, t + 1));
  });
  assert.equal(runner.actions().filter(({ label }) => label.endsWith('(used)')).length, 3);
  while (runner.undo());
  assert.deepEqual(runner.state, start());
});

test('the host can change topic before the question and leave a board early', () => {
  const runner = createRunner(rules);
  runner.act('topic-0');
  runner.act('topic-2');
  assert.equal(runner.state.topic, 2);
  assert.deepEqual(runner.state.used, []);
  runner.act('question');
  for (let i = 0; i < 7; i++) runner.act('next');
  runner.act('open');
  assert.equal(runner.act('bonus'), false);
  assert.ok(runner.act('topics'));
  assert.deepEqual(runner.state, { ...start(), used: [2] });
});

test('action labels never tell an answer', () => {
  const seen = [];
  const runner = createRunner(rules);
  runner.act('topic-0');
  runner.act('question');
  for (let i = 0; i < 12; i++) {
    seen.push(...runner.actions().map(({ label }) => label));
    const next = main(runner);
    if (next) runner.act(next);
  }
  assert.ok(seen.every((label) => !/fact|bluff/i.test(label)));
});

test('broken saved games are refused', () => {
  const good = { ...start(), phase: 'board', topic: 1 };
  assert.ok(isValid(good) && isValid(start()));
  [null, {}, 'x', { ...good, topic: 3 }, { ...good, topic: null }, { ...good, picks: [6] }, { ...good, shown: [1, 1] },
    { ...good, phase: 'bonus', shown: [5] }, { ...good, step: 9 }, { ...good, phase: 'x' }, { ...good, used: null }]
    .forEach((saved) => assert.equal(isValid(saved), false));
});

test('all sounds are there', () => {
  ['pick', 'choice', 'fact', 'bluff'].forEach((name) =>
    assert.ok(existsSync(new URL(`../public/game/round-3/${name}.wav`, import.meta.url))));
});

test('topics from the controller: finished ones are kept, unfinished ones are refused', () => {
  assert.deepEqual(finalFour.clean(TOPICS), TOPICS);
  assert.deepEqual(finalFour.clean(TOPICS.slice(1)), TOPICS.slice(1));
  assert.deepEqual(finalFour.clean([...TOPICS, ...TOPICS])?.length, 6);
  assert.equal(finalFour.clean([]), null);
  assert.equal(finalFour.clean([...TOPICS, ...TOPICS, TOPICS[0]]), null);
  assert.equal(finalFour.clean([{ ...TOPICS[0], name: ' ' }, ...TOPICS.slice(1)]), null);
});

test('the controller gets the truth of each choice, and which picks are right or wrong', () => {
  const runner = createRunner(rules);
  ['topic-0', 'question', ...Array(7).fill('next')].forEach((id) => runner.act(id));
  const only = (verb) => runner.actions().filter(({ id }) => id.startsWith(verb));
  assert.deepEqual(only('pick').map(({ truth }) => truth), TOPICS[0].choices.map(({ answer }) => answer));
  ['pick-0', 'pick-1', 'open'].forEach((id) => assert.ok(runner.act(id)));
  assert.deepEqual(only('show').map(({ mark }) => mark), ['right', 'wrong', '', '', '', '']);
});

test('a team picks at most 4, and one in the final question', () => {
  const runner = createRunner(rules);
  ['topic-0', 'question', ...Array(7).fill('next'), 'pick-0', 'pick-1', 'pick-2', 'pick-4'].forEach((id) => assert.ok(runner.act(id)));
  assert.equal(runner.act('pick-5'), false);
  assert.ok(runner.act('pick-1') && runner.act('pick-5'));
  assert.deepEqual(runner.state.picks, [0, 2, 4, 5]);
  ['open', 'bonus', 'pick-1', 'pick-3'].forEach((id) => assert.ok(runner.act(id)));
  assert.deepEqual(runner.state.picks, [3]);
});

const topicWith = (change) => {
  const topic = structuredClone(TOPICS[0]);
  change(topic);
  return topic;
};

test('always 4 right and 2 wrong, and one right answer in the final question', () => {
  const odd = [
    topicWith(({ choices }) => { choices[1].answer = 'FACT'; }),
    topicWith(({ choices }) => { choices[0].answer = 'BLUFF'; }),
    topicWith(({ bonus }) => { bonus.choices[0].answer = 'FACT'; }),
    topicWith(({ bonus }) => { bonus.choices[3].answer = 'BLUFF'; }),
    topicWith(({ bonus }) => { bonus.choices[0].text = 'Iba'; }),
  ];
  odd.forEach((topic) => {
    assert.equal(finalFour.clean([topic]), null);
    assert.ok(finalFour.clean([topic], { isOld: true }));
    fixAnswers(topic);
    assert.equal(topic.choices.filter(isFact).length, 4);
    assert.ok(topic.bonus.choices.filter(isFact).length <= 1);
    assert.deepEqual(topic.bonus.choices.map(({ text }) => text).sort(), topic.choices.filter(isFact).map(({ text }) => text).sort());
  });
});

test('the PowerPoint topics need no repair', () => {
  TOPICS.forEach((topic) => {
    const same = structuredClone(topic);
    assert.equal(fixAnswers(same).wasRight, true);
    assert.deepEqual(same, topic);
  });
});
