import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findPage, nextOf } from '../src/show/pages.js';
import { fromAfter, isAfterWar, returnTo } from '../src/show/route.js';
import { backStep, groupStep, scoresStep } from '../src/show/turn-steps.js';

const teams = (...points) => points.map((number, i) => ({ name: `TEAM ${i + 1}`, points: number }));

function visit(...pages) {
  return pages.reduce((place, page) => ({ page, from: fromAfter(place, page) }), { page: null, from: null });
}

test('the Scoreboard leads back to the game it was opened from', () => {
  assert.deepEqual(visit('word-war', 'scoreboard'), { page: 'scoreboard', from: 'word-war' });
  assert.deepEqual(visit('fact-or-bluff', 'main-intro', 'scoreboard').from, 'fact-or-bluff');
  assert.deepEqual(nextOf(findPage('scoreboard'), 'word-war'), ['word-war']);
  assert.deepEqual(nextOf(findPage('scoreboard')), ['main-intro']);
});

test('the prize ladder leads back to its own game first, and never to the Scoreboard', () => {
  assert.deepEqual(nextOf(findPage('jackpot'), visit('top-10', 'jackpot').from), ['top-10', 'final-four']);
  assert.deepEqual(nextOf(findPage('jackpot'), visit('final-four', 'jackpot').from), ['final-four', 'top-10']);
  ['top-10', 'final-four'].forEach((id) => assert.deepEqual(nextOf(findPage(id)), ['jackpot']));
});

test('points go to 0 for Round 3 also when the Scoreboard was shown in between', () => {
  assert.ok(isAfterWar(visit('word-war')) && isAfterWar(visit('word-war', 'scoreboard')) && isAfterWar(visit('word-war', 'scoreboard', 'main-intro')));
  assert.ok(!isAfterWar(visit('top-10', 'scoreboard')) && !isAfterWar(visit('fact-or-bluff', 'scoreboard')));
});

test('after the Scoreboard the game is at the next square or word', () => {
  const square = { page: 'fact-or-bluff', key: 'k', left: 0, next: 'square' };
  const word = { page: 'word-war', key: 'k', left: 100, next: 'word' };
  assert.deepEqual(returnTo(square, { teams: teams(20, 0, 0), given: 'points' }), { label: 'Next square', act: 'back' });
  assert.deepEqual(returnTo({ ...square, next: 'end' }, { teams: teams(20, 0, 0), given: 'points' }), { label: 'See who is out', act: 'back' });
  assert.deepEqual(returnTo({ ...square, next: 'end' }, { teams: teams(20, 0), given: 'points' }), { label: 'Finish Round 1', act: 'back' });
  assert.deepEqual(returnTo(square, { teams: teams(0, 0, 0), given: '' }), { label: 'Back to this square', act: null });
  assert.deepEqual(returnTo(word, { teams: teams(50, 0), given: 'nobody' }), { label: 'Next word', act: 'next' });
  assert.deepEqual(returnTo(word, { teams: teams(120, 0), given: 'points' }), { label: 'See the winner', act: null });
  assert.equal(returnTo(null, { teams: teams(0, 0), given: '' }), null);
});

test('the controller offers the Scoreboard only when the turn is over', () => {
  const back = [{ id: 'back' }];
  const worth = { amount: 20, given: 'points', left: 0 };
  assert.equal(scoresStep({ page: 'fact-or-bluff', from: null, worth, actions: back }), 'now');
  assert.equal(scoresStep({ page: 'fact-or-bluff', from: null, worth, actions: [{ id: 'answer' }] }), null);
  assert.equal(scoresStep({ page: 'fact-or-bluff', from: null, worth: { ...worth, given: '' }, actions: back }), null);
  assert.equal(scoresStep({ page: 'word-war', from: 'word-war', worth, actions: [] }), 'later');
  assert.equal(backStep({ page: 'scoreboard', from: 'word-war', note: 'Next word' }, String), 'Next word');
  assert.equal(backStep({ page: 'scoreboard', from: 'word-war', note: '' }, String), 'Back to: word-war');
});

test('the controller asks for a group and marks the ones that played', () => {
  const stage = { teams: teams(0, 0, 0), group: { team: null, played: [1] }, actions: [{ id: 'team:0' }, { id: 'team:2' }] };
  const step = groupStep(stage);
  assert.ok(step.isNeeded);
  assert.deepEqual(step.choices.map(({ played, canPick, chosen }) => [played, canPick, chosen]), [[false, true, false], [true, false, false], [false, true, false]]);
  assert.equal(groupStep({ ...stage, actions: [{ id: 'open-1' }] }), null);
  assert.equal(groupStep({ ...stage, group: null }), null);
});
