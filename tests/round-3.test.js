import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENA, cameraAt, confettiAt, glow as arenaGlow, lightAt } from '../src/final-four-time.js';
import { HEAVY } from '../src/round-letters.js';
import { burstPose } from '../src/round-pose.js';
import { TOWER, fireworkAt, glow as towerGlow, heightAt, heightOf, numberAt } from '../src/top-10-time.js';

const STEP = 1 / 60;

for (const [name, plan, glow] of [['Top 10', TOWER, towerGlow], ['Final Four', ARENA, arenaGlow]]) {
  test(`${name}: Round 3 can be read, then the oval flips exactly once and never jumps`, () => {
    assert.equal(burstPose(plan, 1).size, 0);
    assert.equal(burstPose(plan, plan.burst.to).size, 1);
    assert.ok(plan.flip.from - plan.burst.to >= 1.5);
    let sides = 0;
    let glows = 0;
    for (let t = 0; t < 90; t += STEP) {
      const [a, b] = [burstPose(plan, t), burstPose(plan, t + STEP)];
      if (Math.cos(a.flip) > 0 !== Math.cos(b.flip) > 0) sides++;
      assert.ok(Math.abs(a.flip - b.flip) < 0.12, `flip at ${t}`);
      if (glow(t) < 0.4 && glow(t + STEP) >= 0.4) glows++;
    }
    assert.equal(sides, 1);
    assert.equal(glows, 2);
  });
}

test('the climb counts 10 down to 1, lighting one number after another', () => {
  for (let t = 0; t < 8; t += STEP) assert.ok(heightAt(t + STEP) >= heightAt(t));
  const lit = [];
  for (let n = 10; n >= 1; n--) for (let t = 0; t < 8; t += STEP) if (numberAt(n, t).on > 0.5) { lit.push(t); break; }
  assert.equal(lit.length, 10);
  for (let i = 1; i < lit.length; i++) assert.ok(lit[i] - lit[i - 1] > 0.2, `number ${10 - i} comes too fast`);
  assert.ok(lit[9] < TOWER.burst.from);
  assert.ok(heightAt(9) > heightOf(1) + 5);
  assert.equal(fireworkAt(0, 2).since, -1);
});

test('four spotlights come on one by one, then meet before the oval arrives', () => {
  assert.equal(ARENA.lights.length, 4);
  for (let i = 0; i < 4; i++) {
    assert.equal(lightAt(i, ARENA.lights[i]).on, 0);
    assert.equal(lightAt(i, ARENA.lights[i] + 0.3).on, 1);
    if (i) assert.ok(ARENA.lights[i] - ARENA.lights[i - 1] >= 0.5);
  }
  assert.ok(lightAt(0, ARENA.burst.from + 0.15).meet > 0.99);
  assert.equal(cameraAt(ARENA.push.to).ahead, 0);
  assert.ok(confettiAt(ARENA.flip.from) < 0);
});

test('every letter of the words exists', () => {
  for (const letter of 'ROUND3TOP10FINALFOUR0123456789') assert.ok(HEAVY[letter]?.path.length > 3, letter);
});
