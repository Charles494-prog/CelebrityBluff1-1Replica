import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MATIRA_SAMPLE, filledMatira, matira } from '../src/game/matira-content.js';
import { createMatira } from '../src/game/matira-rules.js';
import { createRunner } from '../src/game/runner.js';
import { createShow } from './guide-show.js';

const pressIn = (show, label) => show.press(show.step().more.find((one) => one.label.startsWith(label)));

test('Matira Matibay is optional: the main button still names the teams', () => {
  const show = createShow();
  assert.equal(show.step().main.label, 'Next: name the teams');
  pressIn(show, 'Choose the players first');
  assert.equal(show.step().key, 'matira-intro');
  show.main();
  assert.equal(show.step().key, 'matira');
  pressIn(show, 'Skip: roll call');
  assert.equal(show.step().key, 'welcome');
});

test('statements go on until there are enough students, then the teams are named', () => {
  const show = createShow();
  pressIn(show, 'Choose the players first');
  assert.equal(show.step().key, 'matira-intro');
  show.main();
  show.main();
  assert.equal(show.step().key, 'matira-read');
  assert.equal(show.step().secret.text, 'FACT');
  show.main();
  assert.match(show.step().say, /paper says BLUFF, you are eliminated/);
  show.main();
  assert.equal(show.step().at, '2 of 10');
  show.main();
  pressIn(show, 'Enough students');
  assert.equal(show.step().key, 'matira-end');
  show.main();
  assert.equal(show.step().body[0].type, 'names');
  show.main();
  assert.equal(show.step().key, 'welcome');
  assert.equal(show.step().at, 'Step 1 of 5');
});

test('after the last statement only Finish is left', () => {
  const list = filledMatira(MATIRA_SAMPLE);
  const rules = createMatira(() => list);
  const runner = createRunner(rules);
  for (let i = 0; i < list.length * 2; i += 1) {
    runner.act(runner.actions().find(({ main }) => main).id);
    assert.ok(rules.isValid(runner.state));
  }
  assert.deepEqual(runner.actions().map(({ id }) => id), ['finish']);
  assert.ok(!rules.isValid({ phase: 'truth', at: list.length }));
});

test('empty statements are skipped, but one is needed', () => {
  assert.deepEqual(matira.clean(MATIRA_SAMPLE), MATIRA_SAMPLE);
  assert.equal(filledMatira(MATIRA_SAMPLE).length, 10);
  assert.equal(matira.clean([{ statements: MATIRA_SAMPLE[0].statements.map((one) => ({ ...one, text: '' })) }]), null);
});
