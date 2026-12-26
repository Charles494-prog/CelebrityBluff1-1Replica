import assert from 'node:assert/strict';
import { test } from 'node:test';
import { USUAL, jackpot, readAmount, sharesOf } from '../src/game/jackpot-content.js';
import { amountWon, createJackpot } from '../src/game/jackpot-rules.js';
import { createFinalFour, resultOf } from '../src/game/round-3-rules.js';
import { TOPICS } from '../src/game/round-3-data.js';
import { restore } from '../src/game/kit.js';
import { lastGame, playerNow, readResult, saveResult } from '../src/game/results.js';
import { createRunner } from '../src/game/runner.js';
import { createTopTen } from '../src/game/top-10-rules.js';

const play = (result = {}, last = null) => createRunner(createJackpot(() => USUAL[0], { resultOf: (game) => result[game] ?? null, last: () => last }));
const labels = (runner) => runner.actions().map(({ label }) => label);
const main = (runner) => runner.actions().find((action) => action.main)?.id;
const press = (runner, ...ids) => ids.forEach((id) => assert.ok(runner.act(id), id));

test('Final Four pays 200, 400, 600, 800 and 2 correct shows P400', () => {
  const runner = play({ four: { right: 2, final: null } }, 'four');
  assert.deepEqual([1, 2, 3, 4].map((right) => amountWon(USUAL[0], { game: 'four', right, final: null })), [200, 400, 600, 800]);
  for (const id of ['prize', 'game:four', 'up', 'up', 'won']) {
    assert.equal(main(runner), id);
    press(runner, id);
  }
  assert.equal(amountWon(USUAL[0], runner.state), 400);
});

test('all 4 correct: leave with 800, or try for 1,500 and get half when wrong', () => {
  const ready = () => {
    const runner = play();
    press(runner, 'prize', 'game:four', 'up', 'up', 'up', 'up');
    return runner;
  };
  const leaves = ready();
  assert.deepEqual(labels(leaves), ['Go away: leaves with P800', 'All the way: final question for P1,500']);
  assert.equal(main(leaves), undefined);
  press(leaves, 'won');
  assert.equal(amountWon(USUAL[0], leaves.state), 800);
  for (const [id, amount] of [['right', 1500], ['wrong', 400]]) {
    const runner = ready();
    press(runner, 'try', id);
    assert.equal(amountWon(USUAL[0], runner.state), amount);
  }
});

test('Top 10 pays 100 to 900, and all 10 pays 1,500, with no final question', () => {
  const amounts = Array.from({ length: 11 }, (_, right) => amountWon(USUAL[0], { game: 'ten', right, final: null }));
  assert.deepEqual(amounts, [0, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1500]);
  const runner = play({ ten: { right: 10, final: null } }, 'ten');
  press(runner, 'prize', 'game:ten', 'set:10');
  assert.deepEqual(labels(runner), ['Show what they won: P1,500 (10 correct)']);
});

test('none correct shows P0', () => {
  const runner = play({ ten: { right: 0, final: null } });
  press(runner, 'prize', 'game:ten');
  assert.equal(main(runner), 'won');
  press(runner, 'won');
  assert.equal(amountWon(USUAL[0], runner.state), 0);
});

test('the games count the right answers themselves', () => {
  const { rules } = createFinalFour(() => TOPICS);
  const four = createRunner(rules);
  press(four, 'topic-0', 'question', ...Array(7).fill('next'));
  assert.equal(resultOf(four.state, TOPICS), null);
  press(four, 'pick-0', 'pick-1', 'pick-2', 'pick-3', 'open');
  assert.deepEqual(resultOf(four.state, TOPICS), { right: 2, final: null });
  assert.equal(four.act('bonus'), false);
  press(four, 'topics', 'topic-0', 'question', ...Array(7).fill('next'), 'pick-0', 'pick-2', 'pick-4', 'pick-5', 'open', 'bonus', 'pick-3', 'open');
  assert.deepEqual(resultOf(four.state, TOPICS), { right: 4, final: 'right' });
  assert.deepEqual(resultOf({ ...four.state, picks: [] }, TOPICS), { right: 4, final: 'wrong' });
  assert.deepEqual(resultOf({ ...four.state, picks: [], open: false }, TOPICS), { right: 4, final: null });
  assert.ok(rules.isValid(four.state));
  const ten = createTopTen(() => [{ text: 'a', answer: 'FACT' }, { text: 'b', answer: 'BLUFF' }]);
  const runner = createRunner(ten);
  press(runner, 'begin', 'fact');
  assert.equal(ten.resultOf(runner.state), null);
  press(runner, 'fact');
  assert.equal(ten.resultOf(runner.state).right, 1);
});

test('the amounts follow the overall prize', () => {
  assert.deepEqual(sharesOf(1500), { four: USUAL[0].four, ten: USUAL[0].ten });
  assert.deepEqual(sharesOf(3000).four, [400, 800, 1200, 1600]);
  assert.ok(sharesOf(1).ten.every((amount) => amount >= 1));
  assert.deepEqual(['P1,250', 'x', '12.5', '-5'].map(readAmount), [1250, '', 0, 0]);
});

test('wrong amounts are refused', () => {
  const [good] = USUAL;
  assert.ok(jackpot.clean([good]));
  [{ prize: '' }, { prize: 0 }, { prize: 1e7 }, { prize: 'P1' }, { four: [1, 2, 3] }, { four: [1, 2, 3, ''] }, { ten: [1.5, ...good.ten.slice(1)] }]
    .forEach((bad) => assert.equal(jackpot.clean([{ ...good, ...bad }]), null));
});

test('only real states are restored', () => {
  const { isValid, start } = createJackpot(() => USUAL[0]);
  assert.ok(isValid(start()));
  assert.ok(isValid({ view: 'won', game: 'four', right: 4, final: 'wrong', player: '' }));
  [null, {}, { step: 2 }, { view: 'final', game: 'ten', right: 4, final: null, player: '' }, { view: 'won', game: 'four', right: 3, final: 'right', player: '' }, { view: 'ladder', game: 'four', right: 5, final: null, player: '' }]
    .forEach((saved) => assert.equal(isValid(saved), false));
});

function visits() {
  const kept = new Map();
  const storage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value), removeItem: (key) => kept.delete(key) };
  const rules = createJackpot(() => USUAL[0], { resultOf: (game) => readResult(game, storage), last: () => lastGame(storage), player: () => playerNow(storage) });
  let saved = null;
  return {
    save: (...args) => saveResult(...args, { storage }),
    open() {
      const runner = restore(rules, saved, []);
      return { runner, leave: () => { saved = JSON.parse(JSON.stringify(runner.state)); } };
    },
  };
}

test('the next player never sees the prize of the player before, even with the same count', () => {
  for (const [game, right] of [['four', 2], ['four', 3], ['ten', 5]]) {
    const { save, open } = visits();
    save('four', { right: 2, final: null });
    const first = open();
    press(first.runner, 'prize', 'game:four', 'up', 'up', 'won');
    first.leave();
    assert.equal(open().runner.state.view, 'won');
    save(game, null);
    assert.equal(open().runner.state.view, 'logo');
    save(game, { right, final: null });
    assert.equal(open().runner.state.view, 'logo');
  }
});

test('the same player keeps the place while playing the final question', () => {
  const { save, open } = visits();
  save('four', { right: 4, final: null });
  const visit = open();
  press(visit.runner, 'prize', 'game:four', 'set:4', 'try');
  visit.leave();
  save('four', { right: 4, final: null });
  save('four', { right: 4, final: 'right' });
  const back = open().runner;
  assert.deepEqual([back.state.view, main(back)], ['final', 'right']);
});

test('P0 is not offered while the player has right answers to light up', () => {
  const runner = play({ four: { right: 4, final: null } }, 'four');
  press(runner, 'prize', 'game:four');
  assert.deepEqual(runner.actions().map(({ id }) => id), ['up', 'set:4']);
});
