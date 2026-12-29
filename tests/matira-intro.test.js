import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CROWD, PEOPLE, glow, personAt } from '../src/matira-time.js';
import { burstPose } from '../src/round-pose.js';

const STEP = 1 / 60;
const left = (t) => PEOPLE.filter((person) => !personAt(person, t).isGone).length;

test('the crowd gets smaller in three waves until three students are left', () => {
  const counts = [1, 2.9, 4.1, CROWD.burst.to].map(left);
  assert.equal(counts[0], 45);
  assert.ok(counts[0] > counts[1] && counts[1] > counts[2] && counts[2] > counts[3], counts.join());
  assert.equal(counts[3], 3);
  assert.equal(left(90), 3);
});

test('only a wrong paper sends a student out', () => {
  for (const { out, papers } of PEOPLE) {
    ['FACT', 'BLUFF', 'FACT'].forEach((truth, wave) => {
      if (wave === out) assert.notEqual(papers[wave], truth);
      else if (out < 0 || wave < out) assert.equal(papers[wave], truth);
    });
  }
});

test('Preliminary can be read, then the sign flips exactly once', () => {
  assert.ok(CROWD.flip.from - CROWD.burst.to >= 1.5);
  let sides = 0;
  let glows = 0;
  for (let t = 0; t < 60; t += STEP) {
    if (Math.cos(burstPose(CROWD, t).flip) > 0 !== Math.cos(burstPose(CROWD, t + STEP).flip) > 0) sides += 1;
    if (glow(t) < 0.4 && glow(t + STEP) >= 0.4) glows += 1;
  }
  assert.deepEqual([sides, glows], [1, 2]);
});
