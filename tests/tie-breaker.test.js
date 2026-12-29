import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buzz, lookOf, setMode, setRace, setTeams, start } from '../src/buzzer/turns.js';
import { wordsFor } from '../src/buzzer/words.js';
import { BOARDS } from '../src/game/round-1-data.js';
import { round1 } from '../src/game/round-1-content.js';
import { TIE_SAMPLE, tieBreaker, tieRace } from '../src/game/round-1-tie.js';
import { createRules } from '../src/game/round-1-rules.js';
import { createRunner } from '../src/game/runner.js';

const phones = () => setMode(setTeams(start(), ['A', 'B', 'C'], 0), 'phones', 0);
const teams = [{ id: 1 }, { id: 2 }, { id: 3 }];

test('only teams that still need an answer can buzz', () => {
  const race = tieRace({ at: 1, phase: 'open', left: [0, 2] }, teams);
  const state = setRace(phones(), race, 10);
  assert.equal(lookOf(state, 'team-2', 20).view, 'locked');
  assert.equal(lookOf(state, 'team-1', 20).view, 'ready');
  assert.equal(buzz(state, { team: 'team-2', turn: state.turn }, 20).result, 'locked');
  assert.equal(buzz(state, { team: 'team-3', turn: state.turn }, 20).result, 'first');
  assert.match(wordsFor('locked', true).help({}), /other teams/);
});

test('after the tie-breaker, Word War opens the buzzers of every team again', () => {
  const tie = setRace(phones(), { word: 90, phase: 'open', sit: [1] }, 10);
  const war = setRace(setRace(tie, null, 20), { word: 0, phase: 'open' }, 30);
  ['team-1', 'team-2', 'team-3'].forEach((id) => {
    const look = lookOf(war, id, 40);
    assert.equal(look.view, 'ready');
    assert.equal(look.tie, false);
  });
});

test('the two statements: both are needed', () => {
  assert.deepEqual(tieBreaker.clean(TIE_SAMPLE), TIE_SAMPLE);
  const [one, two] = TIE_SAMPLE[0].statements;
  assert.equal(tieBreaker.clean([{ statements: [one, { ...two, text: ' ' }] }]), null);
  assert.equal(tieBreaker.clean([{ statements: [one] }]), null);
  assert.equal(tieBreaker.clean([{ statements: [one, { ...two, answer: '' }] }]), null);
});

test('questions saved by an older version still open, without a fact sentence', () => {
  const old = BOARDS.map(({ cards }) => ({ cards: cards.map(({ fact, ...card }) => card) }));
  assert.equal(round1.clean(old, { isOld: true })[0].cards[0].fact, '');
});

test('marks can change until the reveal, and another team clears only the word of the team', () => {
  const rules = createRules(() => BOARDS);
  const runner = createRunner(rules);
  for (let i = 0; i < 4; i += 1) runner.act(runner.actions().find(({ main }) => main).id);
  ['team:0', 'open-3', 'question'].forEach((id) => assert.ok(runner.act(id)));
  assert.equal(runner.act('reveal'), false);
  ['mark:0:FACT', 'mark:0:BLUFF', 'mark:1:FACT', 'said:BLUFF'].forEach((id) => assert.ok(runner.act(id)));
  assert.equal(runner.act('said:BLUFF'), false);
  assert.ok(rules.isValid(runner.state));
  runner.act('team:1');
  assert.equal(runner.state.said, null);
  assert.deepEqual(runner.state.marks, ['BLUFF', 'FACT', null]);
  runner.act('reveal');
  assert.equal(runner.state.call, 'BLUFF');
  assert.ok(rules.isValid(runner.state));
});
