import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as messages from '../server/messages.js';

test('only known guide steps are accepted from a controller', () => {
  const base = { type: 'guide', id: 'abcdefgh12', rev: 'x-1' };
  const read = messages.checkController;
  for (const action of ['talk:players', 'begin:60', 'chance:30', 'final', 'peek', 'return']) assert.ok(read({ ...base, action }), action);
  for (const action of ['talk:', 'talk:<b>', `talk:${'a'.repeat(21)}`, 'begin:0', 'begin:99999', 'chance:x', 'finale', '', null, 7]) assert.equal(read({ ...base, action }), null, String(action));
  assert.equal(read({ ...base, action: 'final', more: 1 }), null);
});
