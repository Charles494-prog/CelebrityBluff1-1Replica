import assert from 'node:assert/strict';
import { test } from 'node:test';
import { restore } from '../src/game/kit.js';
import { createRunner } from '../src/game/runner.js';

const rules = { start: () => ({ n: 0 }), actions: (s) => (s.n < 2 ? [{ id: 'next', main: true }] : []), act: (s) => ({ n: s.n + 1 }) };

test('only offered actions run, undo walks back, restart begins again', () => {
  const runner = createRunner(rules);
  assert.equal(runner.act('nope'), false);
  assert.ok(runner.act('next') && runner.act('next'));
  assert.equal(runner.act('next'), false);
  assert.deepEqual(runner.state, { n: 2 });
  assert.ok(runner.undo());
  assert.deepEqual(runner.state, { n: 1 });
  runner.restart();
  assert.deepEqual(runner.state, { n: 0 });
  assert.equal(runner.undo(), false);
  assert.deepEqual(createRunner(rules, { n: 1 }).state, { n: 1 });
});

test('undo still works after another scene was open, and skips steps that no longer fit', () => {
  const checked = { ...rules, isValid: (state) => Number.isInteger(state?.n) && state.n <= 2 };
  const runner = restore(checked, { n: 2 }, [{ n: 0 }, { n: 9 }, { n: 1 }]);
  assert.ok(runner.undo());
  assert.deepEqual(runner.state, { n: 1 });
  assert.equal(runner.undo(), false);
  assert.equal(restore(checked, { n: 9 }, [{ n: 1 }]).undo(), false);
  assert.equal(restore(rules, { n: 1 }, [{ n: 0 }]).undo(), false);
});
