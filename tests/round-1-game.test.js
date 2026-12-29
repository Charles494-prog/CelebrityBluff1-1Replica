import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { BOARDS, CARD_BACK, SOUNDS } from '../src/game/round-1-data.js';
import { round1 } from '../src/game/round-1-content.js';
import { createRules } from '../src/game/round-1-rules.js';
import { createRunner } from '../src/game/runner.js';
import { groupOf, keyOf } from '../src/game/round-1-groups.js';
import { createRules as createScoreRules } from '../src/game/scoreboard-rules.js';

const rules = createRules(() => BOARDS);

const ids = (runner) => runner.actions().map(({ id }) => id).filter((id) => !id.startsWith('team:'));
const picks = (runner) => runner.actions().map(({ id }) => id).filter((id) => id.startsWith('team:')).join(' ');
const plain = ({ run, ...state }) => state;
const main = (runner) => runner.act(runner.actions().find((action) => action.main).id);

function toBoard(runner) {
  for (let i = 0; i < 4; i += 1) main(runner);
  assert.equal(runner.state.step, 'board');
}

function play(runner, card, call) {
  assert.ok(runner.act('team:0'));
  assert.ok(runner.act(`open-${card}`));
  main(runner);
  assert.deepEqual(ids(runner).filter((id) => !/^(mark|said):/.test(id)), ['fact', 'bluff']);
  assert.ok(runner.act(call));
  assert.equal(runner.state.call, call.toUpperCase());
  main(runner);
  assert.equal(runner.state.step, 'answer');
  main(runner);
}

test('two boards of three cards with the answers of the slides', () => {
  assert.deepEqual(BOARDS.map(({ cards }) => cards.map(({ points }) => points)), [[20, 20, 20], [30, 30, 30]]);
  assert.deepEqual(BOARDS.map(({ cards }) => cards.map(({ answer }) => answer)), [
    ['1 KILOMETRO KADA ISANG ARAW', 'NGIPIN', 'MASAYA'],
    ['AHOY', 'BASTOS / PALAMURA', 'NAGLILIHI'],
  ]);
});

test('every picture and sound exists', () => {
  const files = [CARD_BACK, ...Object.values(SOUNDS), ...BOARDS.flatMap(({ cards }) => cards.map(({ picture }) => picture))];
  files.forEach((file) => assert.ok(existsSync(resolve(import.meta.dirname, `../public${file}`)), file));
});

test('each category is shown in turn before a card can be opened', () => {
  const runner = createRunner(rules);
  assert.equal(runner.act('open-1'), false);
  [-1, 0, 1, 2].forEach((shown) => {
    assert.equal(runner.state.step, 'show');
    assert.equal(runner.state.shown, shown);
    main(runner);
  });
  assert.deepEqual(ids(runner), ['next-board']);
  assert.equal(runner.act('open-1'), false);
  assert.ok(runner.act('team:0'));
  assert.deepEqual(ids(runner), ['open-1', 'open-2', 'open-3', 'next-board']);
  assert.ok(runner.actions().every((action) => !action.main));
});

test('every order of cards and both calls play through both boards', () => {
  const orders = [[1, 2, 3], [1, 3, 2], [2, 1, 3], [2, 3, 1], [3, 1, 2], [3, 2, 1]];
  for (const order of orders) {
    for (const call of ['fact', 'bluff']) {
      const runner = createRunner(rules);
      for (const board of [0, 1]) {
        assert.equal(runner.state.board, board);
        toBoard(runner);
        order.forEach((card) => {
          play(runner, card, call);
          assert.ok(!ids(runner).includes(`open-${card}`));
          assert.ok(rules.isValid(runner.state));
        });
        if (board === 0) main(runner);
      }
      assert.deepEqual(ids(runner), ['tie', 'again']);
      runner.act('again');
      assert.deepEqual(plain(runner.state), plain(rules.start()));
    }
  }
});

test('undo reopens a used card and walks back to the start', () => {
  const runner = createRunner(rules);
  toBoard(runner);
  play(runner, 2, 'bluff');
  assert.deepEqual(runner.state.used, [1]);
  runner.undo();
  assert.equal(runner.state.step, 'answer');
  assert.deepEqual(runner.state.used, []);
  while (runner.undo());
  assert.deepEqual(plain(runner.state), plain(rules.start()));
});

test('the 30 point cards can be reached early', () => {
  const runner = createRunner(rules);
  toBoard(runner);
  assert.ok(runner.act('next-board'));
  assert.deepEqual(plain(runner.state), { ...plain(rules.start()), board: 1 });
});

test('broken saved states are refused', () => {
  const start = rules.start();
  const bad = [null, {}, { ...start, board: 2 }, { ...start, step: 'x' }, { ...start, run: undefined }, { ...start, team: 'TEAM 1' }, { ...start, step: 'card' }, { ...start, step: 'call', card: 0 }, { ...start, step: 'board', used: [5] }, { ...start, step: 'question', card: 1, used: [1] }];
  bad.forEach((saved) => assert.ok(!rules.isValid(saved)));
  assert.ok(rules.isValid(start));
});

test('questions from the controller: good ones are kept, unfinished ones are refused', () => {
  assert.deepEqual(round1.clean(BOARDS), BOARDS);
  const change = (field, value) => round1.clean([{ cards: BOARDS[0].cards.map((card, i) => (i ? card : { ...card, [field]: value })) }]);
  assert.equal(change('title', 'BAGO')[0].cards[0].title, 'BAGO');
  assert.equal(change('title', ' '), null);
  assert.equal(change('points', '20'), null);
  assert.equal(change('picture', 'https://example.com/a.png'), null);
  assert.equal(round1.clean([]), null);
});

function show(count = 3) {
  const board = createScoreRules();
  const scores = createRunner(board);
  if (count === 2) scores.act('drop:2');
  for (let i = 3; i < count; i += 1) scores.act('more');
  const runner = createRunner(createRules(() => BOARDS, () => scores.state));
  const award = (verb, team) => {
    const id = `${verb}:${team}:20:${keyOf(runner.state)}`;
    board.offer(id);
    assert.ok(scores.act(id));
    board.offer(null);
  };
  const turn = (card, team, verb = 'win') => {
    for (const id of [`team:${team}`, `open-${card}`, 'question', 'fact', 'answer']) assert.ok(runner.act(id), id);
    award(verb, team);
    assert.ok(runner.act('back'));
  };
  return { runner, scores, award, turn, group: () => groupOf(runner.state, scores.state) };
}

test('no group is ever chosen for the host, and nothing goes on without one', () => {
  const { runner, turn, group } = show();
  toBoard(runner);
  for (const [card, team] of [[1, 1], [2, 0]]) {
    assert.equal(group().team, null);
    assert.ok(ids(runner).every((id) => id === 'next-board'));
    assert.ok(runner.actions().every((action) => !action.main));
    ['open-1', 'open-2', 'open-3', 'question', 'fact', 'bluff', 'answer', 'back'].forEach((id) => assert.equal(runner.act(id), false, id));
    turn(card, team);
  }
});

test('the group can change until Right or Wrong, then it is off for the set', () => {
  const { runner, scores, award, group } = show();
  toBoard(runner);
  assert.equal(picks(runner), 'team:0 team:1 team:2');
  runner.act('team:0');
  assert.equal(picks(runner), 'team:1 team:2');
  runner.act('open-1');
  assert.equal(group().team, 0);
  assert.equal(picks(runner), 'team:1 team:2');
  runner.act('question');
  runner.act('team:2');
  runner.act('bluff');
  runner.act('team:1');
  assert.equal(group().team, 1);
  award('lose', 1);
  assert.equal(picks(runner), '');
  assert.equal(runner.act('team:0'), false);
  assert.deepEqual(group(), { team: 1, played: [1] });
  runner.act('answer');
  runner.act('back');
  assert.equal(runner.act('open-2'), false);
  assert.equal(runner.act('team:1'), false);
  assert.equal(picks(runner), 'team:0 team:2');
  scores.act('undo');
  assert.equal(picks(runner), 'team:0 team:1 team:2');
});

test('undo on Scores of something else keeps the group off', () => {
  const { runner, scores, turn, group } = show();
  toBoard(runner);
  turn(1, 0);
  scores.act('more');
  scores.act('undo');
  assert.deepEqual(group().played, [0]);
  scores.act('undo');
  assert.deepEqual(group().played, []);
});

test('the second set and a restart begin with every group on', () => {
  const { runner, scores, turn, group } = show();
  toBoard(runner);
  [1, 2, 3].forEach((card) => turn(card, card - 1));
  assert.deepEqual(group().played, [0, 1, 2]);
  runner.act('next-board');
  assert.deepEqual(group().played, []);
  toBoard(runner);
  turn(1, 2);
  assert.deepEqual(group().played, [2]);
  runner.restart();
  assert.deepEqual(group().played, []);
  toBoard(runner);
  scores.act('undo');
  assert.deepEqual(group().played, []);
});

test('two groups are both free again once both have played', () => {
  const { runner, turn, group } = show(2);
  toBoard(runner);
  turn(1, 1);
  assert.equal(picks(runner), 'team:0');
  turn(2, 0);
  assert.deepEqual(group().played, []);
  assert.equal(picks(runner), 'team:0 team:1');
});

test('removing another team keeps the chosen group, removing the chosen one asks again', () => {
  const { runner, scores, group } = show(4);
  toBoard(runner);
  runner.act('team:2');
  runner.act('open-1');
  runner.act('question');
  scores.act('drop:0');
  assert.equal(group().team, 1);
  scores.act('drop:1');
  assert.equal(group().team, null);
  assert.equal(runner.act('fact'), false);
});
