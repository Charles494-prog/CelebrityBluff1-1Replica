import test from 'node:test';
import assert from 'node:assert/strict';
import { WAR, darkAt, duelAt, flightAt, signAt, spotFightAt, waveAt } from '../src/round-2-time.js';
import { HEAVY } from '../src/round-letters.js';

const STEP = 1 / 60;

test('the camera flies in from far away and stops in the room', () => {
  assert.equal(darkAt(0), 1);
  assert.ok(flightAt(0).ahead > 60);
  for (let t = 0; t < 4; t += STEP) assert.ok(flightAt(t + STEP).ahead <= flightAt(t).ahead);
  assert.equal(flightAt(WAR.fly.to).ahead, 0);
});

test('Round 2 can be read before one single flip to Word War', () => {
  assert.equal(signAt(1).size, 0);
  assert.equal(signAt(WAR.burst.to).size, 1);
  assert.ok(WAR.flip.from - WAR.burst.to >= 1.5);
  let sides = 0;
  for (let t = 0; t < 120; t += STEP) if (Math.cos(signAt(t).flip) > 0 !== Math.cos(signAt(t + STEP).flip) > 0) sides++;
  assert.equal(sides, 1);
  assert.ok(Math.cos(signAt(60).flip) < -0.99);
});

test('nothing jumps while the letters fight', () => {
  for (let i = 0; i < WAR.spots; i++) {
    for (let t = 0; t < 12; t += STEP) {
      const [a, b] = [spotFightAt(i, t), spotFightAt(i, t + STEP)];
      if (a.round === b.round) for (const key of ['x', 'y', 'z']) {
        assert.ok(Math.abs(a.comer[key] - b.comer[key]) < 0.4, `comer ${key} of ${i} at ${t}`);
        if (a.holder.shown) assert.ok(Math.abs(a.holder[key] - b.holder[key]) < 0.4, `holder ${key} of ${i} at ${t}`);
      } else {
        assert.ok(Math.abs(a.comer.x) < 0.02 && Math.abs(b.holder.x) < 0.02, `winner of ${i} keeps its spot at ${t}`);
      }
    }
  }
  for (let i = 0; i < WAR.duels; i++) for (let t = 0; t < 10; t += STEP) assert.ok(Math.abs(duelAt(i, t).apart - duelAt(i, t + STEP).apart) < 0.3);
});

test('the room lights up softly, once for the oval and once for the flip', () => {
  let rises = 0;
  for (let t = 0; t < 30; t += STEP) if (waveAt(t).light < 0.4 && waveAt(t + STEP).light >= 0.4) rises++;
  assert.equal(rises, 2);
});

test('every letter of the words exists', () => {
  for (const letter of 'ROUND2WORDWAR!BCDGHJKLMNPQRSTVWXYZ') assert.ok(HEAVY[letter]?.path.length > 3, letter);
});
