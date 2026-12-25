import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRunner } from '../src/game/runner.js';
import { SAMPLE, filled, top10 } from '../src/game/top-10-content.js';
import { createTopTen } from '../src/game/top-10-rules.js';

const ids = (runner) => runner.actions().map(({ id }) => id);

test('it opens on a landing page, and a choice goes straight to the next statement', () => {
  const runner = createRunner(createTopTen(() => filled(SAMPLE)));
  assert.deepEqual(ids(runner), ['begin']);
  assert.equal(runner.act('fact'), false);
  assert.ok(runner.act('begin'));
  assert.deepEqual(ids(runner), ['fact', 'bluff']);
  assert.ok(runner.act('fact'));
  assert.deepEqual([runner.state.at, runner.state.calls], [1, ['FACT']]);
  runner.undo();
  assert.deepEqual([runner.state.at, runner.state.calls], [0, []]);
  assert.ok(runner.act('bluff'));
  assert.deepEqual(runner.state.calls, ['BLUFF']);
});

test('after all ten, the host sees right and wrong and reveals in any order', () => {
  const rules = createTopTen(() => filled(SAMPLE));
  const runner = createRunner(rules);
  const isKept = () => rules.isValid(JSON.parse(JSON.stringify(runner.state)));
  assert.ok(isKept());
  runner.act('begin');
  for (let i = 0; i < 10; i += 1) assert.ok(isKept() && runner.act('fact'));
  assert.ok(isKept());
  const list = runner.actions();
  assert.equal(list.length, 10);
  list.forEach(({ mark }, i) => assert.equal(mark, SAMPLE[0].statements[i].answer === 'FACT' ? 'right' : 'wrong'));
  assert.equal(runner.act('reveal'), false);
  [4, 0, 9, 1].forEach((i) => {
    assert.ok(runner.act(`open:${i}`));
    assert.equal(runner.state.at, i);
    assert.ok(runner.act('reveal'));
    assert.equal(runner.act('reveal'), false);
    assert.ok(isKept());
  });
  assert.deepEqual(runner.actions().filter(({ used }) => used).map(({ id }) => id), ['open:0', 'open:4', 'open:9']);
  assert.equal(rules.isValid({ at: 0, calls: ['FACT'], opened: false, shown: [] }), false);
});

test('empty statements are skipped, and at least one is needed', () => {
  const some = [{ statements: SAMPLE[0].statements.map((one, i) => ({ text: i === 3 ? 'Totoo ito' : '', answer: i === 3 ? 'FACT' : '' })) }];
  assert.deepEqual(filled(top10.clean(some)), [{ text: 'Totoo ito', answer: 'FACT' }]);
  assert.equal(top10.clean([{ statements: some[0].statements.map(() => ({ text: ' ', answer: '' })) }]), null);
  assert.equal(top10.clean([{ statements: [] }]), null);
});
