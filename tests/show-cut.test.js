import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withoutDarkStart } from '../src/show-cut.js';

const darkAt = (t) => Math.max(0, 1 - t);

test('a scene that is switched to never opens dark, however slow the computer is, and later loops still do', () => {
  const dark = withoutDarkStart(darkAt, true);
  assert.deepEqual([0, 0, 0.1, 0.9].map(dark), [0, 0, 0, 0]);
  assert.equal(dark(1.2), 0);
  assert.equal(dark(0), 1);
});

test('a scene opened by itself starts dark', () => {
  assert.equal(withoutDarkStart(darkAt, false)(0), 1);
});
