import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createScores } from '../src/show/scores.js';

function memory(first) {
  const kept = new Map(first ? [['celebrity-bluff:scoreboard:saved', first]] : []);
  return { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) };
}

test('points can be given while another scene is on the screen, and are kept', () => {
  const storage = memory();
  const scores = createScores({ storage, onScreen: () => null });
  assert.ok(scores.run('add:0:2000') && scores.run('add:1:500') && scores.run('name:1:BIDA'));
  assert.deepEqual(scores.state.teams, [{ name: 'TEAM 1', points: 2000 }, { name: 'BIDA', points: 500 }, { name: 'TEAM 3', points: 0 }]);
  assert.ok(scores.run('undo'));
  const later = createScores({ storage, onScreen: () => null });
  assert.deepEqual(later.state.teams.map(({ name }) => name), ['TEAM 1', 'TEAM 2', 'TEAM 3']);
  assert.ok(later.state.scoring.includes('undo'));
  ['add:9:10', 'add:0:-5', 'add:0:1e9', 'nothing'].forEach((bad) => assert.equal(later.run(bad), false));
});

test('with the scoreboard on the screen, the points go to it', () => {
  const asked = [];
  const game = { state: { teams: [{ name: 'A', points: 1 }, { name: 'B', points: 2 }], past: [], asking: false }, act: (id) => asked.push(id) };
  const scores = createScores({ storage: memory(), onScreen: () => game });
  assert.equal(scores.state.teams[1].points, 2);
  assert.ok(scores.run('add:0:10'));
  assert.deepEqual(asked, ['add:0:10']);
});

test('damaged saved points start again from 0', () => {
  assert.equal(createScores({ storage: memory('{"teams":3}'), onScreen: () => null }).state.teams[0].points, 0);
});

test('restarting all games gives 3 teams at 0, and undo brings the points back', () => {
  const scores = createScores({ storage: memory(), onScreen: () => null });
  ['more', 'add:0:500', 'name:1:BIDA', 'fresh'].forEach((id) => assert.ok(scores.run(id)));
  assert.deepEqual(scores.state.teams, [1, 2, 3].map((number) => ({ name: `TEAM ${number}`, points: 0 })));
  assert.ok(scores.run('undo'));
  assert.deepEqual([scores.state.teams.length, scores.state.teams[0].points, scores.state.teams[1].name], [4, 500, 'BIDA']);
});

test('points saved by the version before are kept', () => {
  const old = JSON.stringify({ teams: [{ name: 'A', points: 5 }, { name: 'B', points: 7 }], past: [], asking: false });
  const scores = createScores({ storage: memory(old), onScreen: () => null });
  assert.deepEqual(scores.state.teams, [{ name: 'A', points: 5 }, { name: 'B', points: 7 }]);
  assert.ok(scores.run('win:1:10:card') && scores.run('more'));
  assert.deepEqual([scores.awardOf('card'), scores.idOf(2)], [{ key: 'card', team: 2, right: true }, 3]);
  assert.ok(scores.run('undo') && scores.run('undo'));
  assert.equal(scores.awardOf('card'), null);
});
