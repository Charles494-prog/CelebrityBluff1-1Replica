import assert from 'node:assert/strict';
import { test } from 'node:test';
import { forgetGames } from '../src/show/forget-games.js';

test('restarting all games keeps the screen, the points and unsaved questions', () => {
  const keys = ['show', 'scoreboard', 'draft:round-1', 'round-1', 'round-2-game', 'round-2-game:held', 'top-10', 'round-3', 'jackpot', 'result:four', 'result:last'].map((key) => `celebrity-bluff:${key}`);
  const kept = new Map([...keys, 'other'].map((key) => [key, '1']));
  forgetGames({ get length() { return kept.size; }, key: (i) => [...kept.keys()][i], removeItem: (key) => kept.delete(key) });
  assert.deepEqual([...kept.keys()], ['celebrity-bluff:show', 'celebrity-bluff:scoreboard', 'celebrity-bluff:draft:round-1', 'other']);
});
