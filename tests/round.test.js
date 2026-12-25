import test from 'node:test';
import assert from 'node:assert/strict';
import { ROUND, darkAt, flashAt, flipAt, gustAt, poseAt, strikeAt } from '../src/round-time.js';
import { HEAVY, PLAIN } from '../src/round-letters.js';

const STEP = 1 / 60;

test('Round 1 is readable first, then the oval flips top over bottom exactly once to Fact or Bluff', () => {
  assert.equal(flipAt(0), 0);
  assert.ok(ROUND.flip.from - ROUND.arrive.to >= 1.5);
  for (let t = ROUND.arrive.to; t < ROUND.flip.from - 0.4; t += 0.02) assert.ok(Math.cos(poseAt(t).flip) > 0.95);
  let sides = 0;
  for (let t = 0; t < 120; t += STEP) if (Math.cos(poseAt(t).flip) > 0 !== Math.cos(poseAt(t + STEP).flip) > 0) sides++;
  assert.equal(sides, 1);
  assert.ok(Math.abs(flipAt(60) - Math.PI) < 1e-6);
});

test('the oval fades in big and close, never spins, glides back once and never jumps', () => {
  assert.equal(darkAt(0), 1);
  assert.ok(poseAt(0).away < -5);
  for (let t = 0; t < ROUND.arrive.to; t += STEP) {
    const [a, b] = [poseAt(t), poseAt(t + STEP)];
    assert.ok(b.away >= a.away - 1e-9 && b.away - a.away < 0.2, `away at ${t}`);
    assert.ok(Math.abs(a.turn - b.turn) < 0.02 && Math.abs(a.roll) < 0.02, `turn at ${t}`);
  }
  assert.equal(poseAt(ROUND.arrive.to).away, 0);
  for (let t = ROUND.arrive.to; t < 14; t += STEP) {
    const [a, b] = [poseAt(t), poseAt(t + STEP)];
    for (const [key, limit] of [['flip', 0.12], ['turn', 0.01], ['away', 0.12], ['lift', 0.01]]) assert.ok(Math.abs(a[key] - b[key]) < limit, `${key} at ${t}`);
  }
});

test('it keeps moving gently after the flip, and the opening is dark only for a moment', () => {
  const turns = [0, 1, 2, 3, 4].map((s) => poseAt(20 + s).turn);
  assert.ok(Math.max(...turns) - Math.min(...turns) > 0.15);
  assert.equal(darkAt(0), 1);
  assert.equal(darkAt(ROUND.dark), 0);
});

test('every letter of the words exists', () => {
  for (const letter of 'ROUND1') assert.ok(PLAIN[letter]?.path.length > 3, letter);
  for (const letter of 'FACTORBLUFF!?') assert.ok(HEAVY[letter]?.path.length > 3, letter);
});

test('lightning strikes only around the flip', () => {
  let brightest = 0;
  for (let t = 0; t < 20; t += STEP) {
    const lit = ROUND.strikes.map((_, i) => strikeAt(i, t).light);
    brightest = Math.max(brightest, ...lit);
    if (t < ROUND.flip.from || t > ROUND.flip.to + 0.5) assert.ok(lit.every((v) => v === 0) && flashAt(t) === 0, `at ${t}`);
  }
  assert.ok(brightest > 0.8);
});

test('the whole picture flashes only once, softly, so it is safe to look at', () => {
  let rises = 0;
  for (let t = 0; t < 20; t += STEP) {
    if (flashAt(t) < 0.5 && flashAt(t + STEP) >= 0.5) rises++;
    assert.ok(Math.abs(flashAt(t + STEP) - flashAt(t)) < 0.25);
  }
  assert.equal(rises, 1);
  assert.equal(gustAt(0), 0);
  assert.ok(Math.abs(gustAt(9) - 2 * Math.PI) < 1e-9);
});
