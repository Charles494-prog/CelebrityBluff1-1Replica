import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRunner } from '../src/game/runner.js';
import { bannerFor } from '../src/show/buzz-banner.js';
import { MOST_STEPS, createHistory } from '../src/show/history.js';

const place = { talk: null };

test('the shared history gives back the last thing first', () => {
  const history = createHistory();
  assert.equal(history.take(), null);
  history.add({ page: 'word-war', place });
  history.add({ page: 'word-war', place, score: 1 });
  assert.equal(history.take().score, 1);
  assert.equal(history.size, 1);
  history.clear();
  assert.equal(history.size, 0);
});

test('Undo points in Scores also leaves the shared history', () => {
  const history = createHistory([{ page: 'a', place, game: { step: 1 }, score: 2 }, { page: 'a', place, score: 1 }]);
  history.dropScore();
  assert.equal(history.size, 1);
  history.dropScore();
  assert.equal(history.list[0].score, 1);
  history.dropScore();
  assert.deepEqual(history.list, [{ page: 'a', place, game: { step: 1 } }]);
  history.dropScore();
  assert.equal(history.size, 1);
});

test('a broken saved history is not used, and a long one is cut', () => {
  assert.equal(createHistory([{ page: 'a' }]).size, 0);
  assert.equal(createHistory('no').size, 0);
  const history = createHistory();
  for (let i = 0; i < MOST_STEPS + 5; i += 1) history.add({ page: String(i), place });
  assert.equal(history.size, MOST_STEPS);
  assert.equal(history.list[0].page, '5');
});

test('a game goes back to a wanted state, and refuses one it never had', () => {
  const game = createRunner({ start: () => ({ n: 0 }), actions: () => [{ id: 'more' }], act: ({ n }) => ({ n: n + 1 }) });
  for (let i = 0; i < 3; i += 1) game.act('more');
  assert.equal(game.back({ n: 9 }), false);
  assert.equal(game.back({ n: 1 }), true);
  assert.deepEqual(game.state, { n: 1 });
  assert.equal(game.undo(), true);
  assert.deepEqual(game.state, { n: 0 });
});

test('the big screen says who buzzed and who may buzz next', () => {
  const teams = [{ id: 'team-1', name: 'Araw', locked: false }, { id: 'team-2', name: 'Buwan', locked: false }];
  const buzzer = { mode: 'phones', up: true, phase: 'open', first: null, teams };
  assert.equal(bannerFor(buzzer, false), null);
  assert.equal(bannerFor({ ...buzzer, mode: 'hands' }, true), null);
  assert.equal(bannerFor({ ...buzzer, up: false }, true), null);
  assert.equal(bannerFor({ ...buzzer, phase: 'done' }, true), null);
  assert.deepEqual(bannerFor(buzzer, true), { kind: 'open', name: '', text: 'Buzz now!' });
  assert.deepEqual(bannerFor({ ...buzzer, phase: 'answer', first: 'team-2' }, true), { kind: 'first', name: 'Buwan', text: 'buzzed first!' });
  assert.deepEqual(bannerFor({ ...buzzer, teams: [{ ...teams[0], locked: true }, teams[1]] }, true), { kind: 'next', name: 'Buwan', text: 'can buzz now!' });
});
