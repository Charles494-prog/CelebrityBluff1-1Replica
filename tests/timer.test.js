import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkController } from '../server/messages.js';
import { createDesk } from '../src/show/desk.js';
import { clockText, createTimer } from '../src/show/timer.js';

test('the timer counts down, pauses, goes on, ends at 0 and can be removed', () => {
  let now = 1_000;
  const timer = createTimer({ now: () => now });
  assert.equal(timer.state, null);
  assert.equal(timer.run('pause'), false);
  assert.ok(timer.run('start:30'));
  assert.deepEqual(timer.state, { total: 30, left: 30, running: true });
  now += 10_500;
  assert.equal(timer.state.left, 20);
  assert.ok(timer.run('pause'));
  now += 60_000;
  assert.deepEqual(timer.state, { total: 30, left: 20, running: false });
  assert.ok(timer.run('resume'));
  now += 9_750;
  assert.equal(timer.share(), 9_750 / 30_000);
  now += 99_000;
  assert.deepEqual(timer.state, { total: 30, left: 0, running: false });
  assert.equal(timer.run('pause'), false);
  assert.ok(timer.run('stop'));
  assert.equal(timer.state, null);
});

test('a refresh keeps the timer, and damaged data gives none', () => {
  let now = 0;
  const first = createTimer({ now: () => now });
  first.run('start:60');
  const saved = JSON.parse(JSON.stringify(first.saved));
  now = 20_000;
  assert.deepEqual(createTimer({ now: () => now, saved }).state, { total: 60, left: 40, running: true });
  [null, {}, { total: -1, left: 5 }, { total: 9e9, left: 5 }].forEach((bad) => assert.equal(createTimer({ saved: bad }).state, null));
});

test('only sensible timer orders are accepted', () => {
  const order = (action) => checkController({ type: 'timer', id: 'command-1', rev: '', action });
  ['start:1', 'start:3600', 'pause', 'resume', 'stop'].forEach((action) => assert.ok(order(action)));
  ['start:0', 'start:-5', 'start:99999', 'start:', 'start:1.5', 'go', '', 5].forEach((action) => assert.equal(order(action), null));
  assert.equal(createTimer().run('start:9999'), false);
  assert.deepEqual([0, 9, 99, 100, 120, 3600].map(clockText), ['0', '9', '99', '1:40', '2:00', '60:00']);
});

test('starting the timer does not swallow the next press, but a double tap still counts once', async () => {
  let time = 0;
  const sent = [];
  const desk = createDesk({ now: () => time, send: async ({ type }) => { sent.push(type); return { ok: true }; } });
  await desk.press({ type: 'timer', action: 'start:30' }, '');
  time = 100;
  await desk.press({ type: 'act', action: 'begin' }, '');
  time = 200;
  assert.equal((await desk.press({ type: 'act', action: 'fact' }, '')).reason, 'double');
  assert.deepEqual(sent, ['timer', 'act']);
});
