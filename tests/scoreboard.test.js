import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AMOUNTS } from '../src/game/scoreboard-data.js';
import { cleanName, createRules, isValid, readAmount, start } from '../src/game/scoreboard-rules.js';
import { createRunner } from '../src/game/runner.js';

function play() {
  const rules = createRules();
  const runner = createRunner(rules);
  return {
    runner,
    act: (id) => runner.act(id),
    type(id) {
      rules.offer(id);
      const done = runner.act(id);
      rules.offer(null);
      return done;
    },
    points: () => runner.state.teams.map(({ points }) => points),
    names: () => runner.state.teams.map(({ name }) => name),
  };
}

test('starts with 3 teams at 0', () => {
  assert.deepEqual(start().teams, [1, 2, 3].map((number) => ({ id: number, name: `TEAM ${number}`, points: 0 })));
});

test('every amount can be added and taken away, below zero too', () => {
  const { type, points } = play();
  const all = AMOUNTS.reduce((sum, amount) => sum + amount, 0);
  AMOUNTS.forEach((amount) => assert.ok(type(`add:0:${amount}`)));
  assert.deepEqual(points(), [all, 0, 0]);
  AMOUNTS.forEach((amount) => assert.ok(type(`take:1:${amount}`)));
  assert.deepEqual(points(), [all, -all, 0]);
  assert.ok(AMOUNTS.includes(2000));
});

test('typed amounts work and silly ones are refused', () => {
  const { act, type, points } = play();
  assert.equal(act('add:0:7'), false);
  assert.ok(type('add:0:7'));
  assert.ok(type('take:0:1000'));
  ['add:0:0', 'add:0:-5', 'add:0:1.5', 'add:0:1e3', 'add:0:1000001', 'add:0:', 'add:9:5', 'add::5', 'add:0:abc'].forEach((id) => assert.equal(type(id), false, id));
  assert.deepEqual(points(), [-993, 0, 0]);
  assert.deepEqual(['5', ' 25 ', '+9', '2,000', '٣', '9'.repeat(400), '', ' ', '0'].map(readAmount), [5, 25, 9, 2000, null, null, null, null, null]);
});

test('a score never passes 9,999,999', () => {
  const { type, points } = play();
  for (let i = 0; i < 12; i++) type('add:0:1000000');
  assert.equal(points()[0], 9000000);
  assert.ok(type('add:0:999999'));
  assert.equal(type('add:0:1'), false);
});

test('names are trimmed, shortened and never empty', () => {
  const { type, names } = play();
  assert.ok(type('name:0:  Ana:  Bea '));
  assert.equal(names()[0], 'Ana: Bea');
  assert.equal(type('name:0:   '), false);
  assert.equal(type('name:0:Ana: Bea'), false);
  assert.ok(type(`name:1:${'W'.repeat(400)}`));
  assert.equal(names()[1].length, 30);
  assert.equal(Array.from(cleanName('😀'.repeat(40))).length, 30);
  assert.equal(cleanName('👩‍🚀'), '👩‍🚀');
});

test('two to six players', () => {
  const { act, names } = play();
  assert.ok(act('drop:2'));
  assert.equal(act('drop:0'), false);
  for (let i = 0; i < 4; i++) assert.ok(act('more'));
  assert.equal(act('more'), false);
  assert.ok(act('drop:1'));
  assert.ok(act('more'));
  assert.deepEqual(names(), ['TEAM 1', 'TEAM 3', 'TEAM 4', 'TEAM 5', 'TEAM 6', 'TEAM 7']);
});

test('reset needs a second press and can be undone', () => {
  const { act, type, points, runner } = play();
  assert.equal(act('reset'), false);
  type('add:0:45');
  assert.equal(act('reset-yes'), false);
  assert.ok(act('reset'));
  assert.deepEqual(points(), [45, 0, 0]);
  assert.ok(act('reset-no'));
  act('reset');
  assert.ok(act('reset-yes'));
  assert.deepEqual(points(), [0, 0, 0]);
  assert.ok(act('undo'));
  assert.ok(act('reset-all'));
  assert.deepEqual(points(), [0, 0, 0]);
  assert.ok(act('undo'));
  assert.deepEqual(points(), [45, 0, 0]);
  assert.equal(runner.actions().find(({ id }) => id === 'undo').label, 'Undo: TEAM 1 +45');
  act('undo');
  assert.equal(act('undo'), false);
});

test('undo survives a saved game and broken saves are refused', () => {
  const { type, runner } = play();
  for (let i = 0; i < 60; i++) type('add:1:5');
  const saved = JSON.parse(JSON.stringify(runner.state));
  assert.ok(isValid(saved));
  assert.equal(saved.past.length, 40);
  const again = createRunner(createRules(), saved);
  again.act('undo');
  assert.equal(again.state.teams[1].points, 295);
  [null, {}, { ...saved, teams: [] }, { ...saved, teams: [{ name: '', points: 0 }, { name: 'b', points: 0 }] },
    { ...saved, teams: [{ name: 'a', points: 1e9 }, { name: 'b', points: 0 }] }, { ...saved, past: [{}] }, { ...saved, asking: 1 }]
    .forEach((bad) => assert.equal(isValid(bad), false));
});

test('a Round 1 card: right gets all of it, wrong shares it with the other teams, one undo', () => {
  const { type, act, points } = play();
  assert.ok(type('win:0:2000'));
  assert.deepEqual(points(), [2000, 0, 0]);
  assert.ok(type('lose:0:2000'));
  assert.deepEqual(points(), [2000, 1000, 1000]);
  assert.ok(act('undo'));
  assert.deepEqual(points(), [2000, 0, 0]);
  assert.ok(act('more') && type('lose:3:500'));
  assert.deepEqual(points(), [2166, 166, 166, 0]);
  ['win:9:5', 'lose:0:0', 'win:0:x'].forEach((id) => assert.equal(type(id), false, id));
});
