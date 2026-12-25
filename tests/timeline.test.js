import test from 'node:test';
import assert from 'node:assert/strict';
import { BIG, SMALL, driftAt } from '../src/drift.js';
import { PACE } from '../src/pace.js';
import { LETTERS, OVAL } from '../src/shapes.js';
import { toX, toY } from '../src/space.js';
import { LINES, WRITING, penAt } from '../src/strokes.js';
import { FRAME, GLINT, LOOP, PAGES, REST_TIME, SHINE, START_TIME, darkAt, fadeAt, flareAt, flightAt, floatAt, loopAt, pagesAt, poseAt, raysAt, shineAt, sizeAt, streaksAt, wallTimeAt } from '../src/timeline.js';

const starts = LINES.map((line) => line[0].time);
const ends = LINES.map((line) => line.at(-1).time);
const lastLanding = PACE.letters.from + PACE.letters.each + 4 * PACE.letters.apart;
const narrow = (FRAME.width * 0.97) / 2;

test('the oval fades in evenly and is complete before the C is half written', () => {
  assert.equal(fadeAt(START_TIME), 0);
  let before = 0;
  for (let t = START_TIME; t <= 2; t += 1 / 60) {
    assert.ok(fadeAt(t) >= before && fadeAt(t) - before < 0.06, `at ${t}`);
    before = fadeAt(t);
  }
  assert.equal(fadeAt((starts[0] + ends[0]) / 2), 1);
});

test('the view opens on the C and pulls back without stopping until the whole sign shows', () => {
  const c = LINES[0];
  const middle = [(Math.min(...c.map((p) => p.x)) + Math.max(...c.map((p) => p.x))) / 2, (Math.min(...c.map((p) => p.y)) + Math.max(...c.map((p) => p.y))) / 2];
  const first = poseAt(START_TIME);
  assert.ok(first.zoom < 0.6);
  assert.ok(Math.hypot(first.x - toX(middle[0]), first.y - toY(middle[1])) < 0.5);
  c.forEach((p) => assert.ok(Math.abs(toX(p.x) - first.x) < narrow * first.zoom));
  let before = first.zoom;
  for (let t = PACE.pull.from + 0.05; t < PACE.pull.to; t += 1 / 60) {
    const { zoom } = poseAt(t);
    assert.ok(zoom > before && zoom - before < 0.02, `at ${t}`);
    before = zoom;
  }
  const last = poseAt(REST_TIME);
  assert.equal(last.zoom, 1);
  assert.ok(poseAt(WRITING.to).zoom > 0.8 && poseAt(WRITING.to).zoom < 0.95);
  assert.ok(toX(OVAL.x + OVAL.a) - last.x < narrow * 0.98 && toX(OVAL.x - OVAL.a) - last.x > -narrow * 0.98);
});

test('the zoom-out follows the sizes measured in the video of the show', () => {
  const measured = [[0, 1.735], [0.1, 1.655], [0.2, 1.587], [0.3, 1.51], [0.4, 1.445], [0.5, 1.383], [0.6, 1.323], [0.7, 1.268], [0.8, 1.214], [0.9, 1.166], [1, 1.115], [1.1, 1.077], [1.2, 1.04], [1.3, 1.015], [1.4, 1]];
  measured.forEach(([at, size]) => assert.ok(Math.abs(sizeAt(PACE.pull.rush + at) - size) < 0.015, `at ${at}: ${sizeAt(PACE.pull.rush + at)}`));
});

test('the pen never leaves the view, even on a narrow phone', () => {
  for (let t = WRITING.from; t <= WRITING.to; t += 0.01) {
    const [x, y] = penAt(t);
    const pose = poseAt(t);
    assert.ok(Math.abs(toX(x) - pose.x) < narrow * pose.zoom * 0.98, `x at ${t}`);
    assert.ok(Math.abs(toY(y) - pose.y) < (FRAME.height / 2) * pose.zoom * 0.98, `y at ${t}`);
  }
});

test('no step waits for the one before it', () => {
  assert.ok(starts[0] < PACE.fade.to);
  assert.ok(PACE.pull.from < ends[0]);
  assert.ok(PACE.letters.from < WRITING.to && PACE.letters.from < PACE.pull.to);
  assert.ok(lastLanding < WRITING.to && SHINE.from - WRITING.to < 0.01);
  for (let i = 0; i < 4; i++) assert.ok(flightAt(i + 1, PACE.letters.from + i * PACE.letters.apart + PACE.letters.each / 4).visible);
  const mid = PACE.letters.from + 4 * PACE.letters.apart + 0.05;
  assert.ok([0, 1, 2, 3, 4].every((i) => flightAt(i, mid).visible && flightAt(i, mid).away > 0));
});

test('letters land in the order B L U F F and stay', () => {
  const landed = [0, 1, 2, 3, 4].map((i) => {
    let t = 0;
    while (flightAt(i, t).away > 0) t += 0.01;
    return t;
  });
  landed.slice(1).forEach((t, i) => assert.ok(t > landed[i]));
  assert.ok(landed[4] < lastLanding + 0.02);
  assert.equal(flightAt(0, PACE.letters.from - 0.01).visible, false);
  assert.equal(flightAt(4, 1000).away, 0);
});

test('strokes are written one after another and finish before the title rests', () => {
  starts.slice(1).forEach((from, i) => assert.ok(from >= ends[i] - 1e-9));
  assert.ok(ends.at(-1) < REST_TIME);
  assert.ok(Math.abs(ends.at(-1) - WRITING.to) < 1e-9);
  LINES.flat().forEach((p) => assert.ok(Number.isFinite(p.x + p.y + p.time + p.width + p.lift)));
});

test('the flare follows the pen while it writes', () => {
  for (let t = WRITING.from; t < WRITING.to; t += 0.05) {
    const [x, y] = penAt(t);
    const flare = flareAt(t);
    assert.ok(Math.hypot(flare.x - x, flare.y - y) < 1e-6);
  }
  assert.equal(streaksAt(REST_TIME), 1);
  assert.ok(Number.isFinite(flareAt(1000).strength));
});

test('the pen light goes out where the writing ends, then the shine sweeps from left to right', () => {
  const at = flareAt(WRITING.to - 1e-9);
  assert.ok(Math.hypot(at.x - GLINT[0], at.y - GLINT[1]) < 1e-3);
  assert.ok(flareAt(WRITING.to - 0.001).strength < 0.01 && flareAt(SHINE.from).strength < 0.01);
  let before = shineAt(SHINE.from);
  assert.ok(before.x < 100);
  for (let t = SHINE.from + 0.01; t < SHINE.from + SHINE.lasts; t += 0.01) {
    const now = shineAt(t);
    assert.ok(now.x >= before.x && now.x - before.x < 30, `at ${t}`);
    assert.ok(Math.abs(now.flash - before.flash) < 0.08, `at ${t}`);
    before = now;
  }
  assert.ok(before.x > 1300 && before.light < 0.01);
});

test('every shine crosses the sign, never parks while lit, and only jumps while dark', () => {
  for (let turn = 0; turn < 6; turn++) {
    const from = SHINE.from + turn * SHINE.every;
    const lit = [];
    for (let t = from; t < from + SHINE.lasts; t += 0.01) if (shineAt(t).light > 0.05) lit.push(shineAt(t).x);
    assert.ok(Math.max(...lit) - Math.min(...lit) > 1.5 * OVAL.a, `pass ${turn}`);
    for (let t = from + SHINE.lasts; t < from + SHINE.every - 0.01; t += 0.05) assert.equal(flareAt(t).strength, 0);
  }
  let before = shineAt(SHINE.from);
  for (let t = SHINE.from + 0.01; t < 30; t += 0.01) {
    const now = shineAt(t);
    if (Math.abs(now.x - before.x) > 30) assert.ok(now.light < 0.05 && before.light < 0.05, `at ${t}`);
    before = now;
  }
});

test('the shine repeats calmer and never flashes faster than once a second', () => {
  const peaks = [];
  for (let t = START_TIME; t < 30; t += 0.01) {
    const [a, b, c] = [shineAt(t - 0.01), shineAt(t), shineAt(t + 0.01)];
    if (b.flash > 0.3 && b.flash > a.flash && b.flash >= c.flash) peaks.push([t, b.flash]);
  }
  assert.ok(peaks.length > 4);
  assert.ok(peaks[0][0] > WRITING.to);
  peaks.slice(1).forEach(([t, size], i) => {
    assert.ok(t - peaks[i][0] > 1);
    assert.ok(size < peaks[0][1]);
  });
});

test('the still picture for reduced motion is complete, with no flash and no shine', () => {
  assert.equal(shineAt(REST_TIME).flash, 0);
  assert.equal(shineAt(REST_TIME).light, 0);
  assert.equal(fadeAt(REST_TIME), 1);
  assert.ok([0, 1, 2, 3, 4].every((i) => flightAt(i, REST_TIME).away === 0 && flightAt(i, REST_TIME).landed === 1));
});

test('background boxes move left, right, up and down at different speeds', () => {
  const rows = SMALL.rows.map(({ speed }) => speed);
  const columns = SMALL.columns.map(({ speed }) => speed).filter(Boolean);
  for (const list of [rows, columns, BIG.boxes.map(({ move }) => move[0]), BIG.boxes.map(({ move }) => move[1])]) {
    assert.ok(list.some((v) => v > 0) && list.some((v) => v < 0));
  }
  assert.equal(new Set(rows.map(Math.abs)).size, rows.length);
  assert.equal(new Set(columns.map(Math.abs)).size, columns.length);
});

test('background boxes loop without a jump, also after an hour', () => {
  const near = (a, b, size) => Math.min(Math.abs(a - b), size - Math.abs(a - b));
  for (const start of [0, 3600]) {
    let before = driftAt(start);
    for (let t = start + 1 / 60; t < start + 60; t += 1 / 60) {
      const now = driftAt(t);
      now.rows.forEach((v, i) => assert.ok(near(v, before.rows[i], SMALL.rows.length) < 0.02));
      now.columns.forEach((v, i) => assert.ok(near(v, before.columns[i], SMALL.columns.length) < 0.02));
      now.boxes.forEach(([x, y], i) => {
        assert.ok(near(x, before.boxes[i][0], BIG.everyX) < 0.03);
        assert.ok(near(y, before.boxes[i][1], BIG.everyY) < 0.03);
      });
      before = now;
    }
  }
});

test('the tops of BLUFF share one line and so do the baselines', () => {
  const corners = LETTERS.map(({ outline }) => ({ first: outline[0].slice(-2), second: outline[1].slice(-2), end: outline.at(-1).slice(-2) }));
  const off = ([x, y], [ax, ay], [bx, by]) => Math.abs(y - (ay + ((by - ay) * (x - ax)) / (bx - ax)));
  const tops = corners.flatMap(({ first, second }) => [first, second]);
  tops.push(LETTERS[2].outline[6].slice(-2));
  tops.forEach((p) => assert.ok(off(p, tops[0], corners[4].second) < 1, `top ${p}`));
  const feet = [0, 1, 3, 4].flatMap((i) => [LETTERS[i].outline.at(-1).slice(-2), LETTERS[i].outline.at(-2).slice(-2)]);
  feet.forEach((p) => assert.ok(off(p, corners[0].end, LETTERS[4].outline.at(-2).slice(-2)) < 1, `foot ${p}`));
  const bowl = LETTERS[2].outline[8].slice(-2);
  const dip = bowl[1] - (feet[0][1] + ((feet.at(-1)[1] - feet[0][1]) * (bowl[0] - feet[0][0])) / (feet.at(-1)[0] - feet[0][0]));
  assert.ok(dip > 0 && dip < 8, `dip ${dip}`);
});

test('BLUFF leans, grows and gets its depth gradually', () => {
  const lean = [0, 1, 3, 4].map((i) => {
    const { outline } = LETTERS[i];
    const [top, foot] = [outline[0].slice(-2), outline.at(-1).slice(-2)];
    return (top[0] - foot[0]) / (foot[1] - top[1]);
  });
  lean.slice(1).forEach((v, i) => assert.ok(v < lean[i] && lean[i] - v < 0.2));
  for (const name of ['body', 'gray', 'red', 'shadow']) {
    for (const axis of [0, 1]) {
      const steps = LETTERS.slice(1).map(({ layers }, i) => layers[name][axis] - LETTERS[i].layers[name][axis]);
      steps.forEach((step) => assert.ok(Math.abs(step - steps[0]) < 0.01));
    }
  }
  const width = ({ outline }) => outline[1].at(-2) - outline[0].at(-2);
  assert.ok(width(LETTERS[4]) > width(LETTERS[3]) && width(LETTERS[4]) < width(LETTERS[3]) * 1.12);
});

test('it opens dark, fades in while the oval already moves slowly, and only then writes the C', () => {
  assert.equal(darkAt(0), 1);
  assert.equal(darkAt(PACE.dark.to), 0);
  const speed = (t) => (Math.log(poseAt(t + 0.01).zoom) - Math.log(poseAt(t).zoom)) / 0.01;
  assert.ok(speed(0) > 0.04 && speed(WRITING.from / 2) > 0.02);
  assert.ok(speed(WRITING.from / 2) < speed((PACE.pull.from + PACE.pull.to) / 2) / 3);
  assert.ok(WRITING.from >= PACE.dark.to);
  let before = speed(0);
  for (let t = 1 / 60; t < REST_TIME; t += 1 / 60) {
    assert.ok(Math.abs(speed(t) - before) < 0.08, `at ${t}`);
    before = speed(t);
  }
});

test('after the title come five quick box scenes, ! ? ! then ? ! ?, each blending softly into the next', () => {
  const mark = { bang: '!', ask: '?', red: '?' };
  const { from, each, blend, shots } = PACE.pages;
  assert.ok(from > REST_TIME && pagesAt(from - 0.001).title);
  const settled = Array.from({ length: shots }, (_, i) => pagesAt(from + i * each + blend + 0.05));
  settled.forEach(({ title, views }) => assert.ok(!title && views.length === 1 && views[0].light === 1));
  const seen = settled.map(({ views: [{ center }] }) => [-1, 0, 1].map((k) => mark[PAGES[(center + k + PAGES.length) % PAGES.length]]).join(' '));
  assert.deepEqual(seen, ['! ? !', '? ! ?', '! ? !', '? ! ?', '! ? !']);
  let before = pagesAt(from);
  for (let t = from + 1 / 120; t < LOOP; t += 1 / 120) {
    const now = pagesAt(t);
    now.views.forEach((view) => {
      const same = before.views.find(({ center }) => center === view.center);
      if (same) assert.ok(view.place > same.place && Math.abs(view.light - same.light) < 0.2, `at ${t}`);
      else assert.ok(view.light < 0.05, `at ${t}`);
    });
    before = now;
  }
  assert.ok(darkAt(LOOP - 0.001) > 0.99 && darkAt(LOOP - blend - 0.01) === 0);
});

test('it loops forever and starts again with the whole intro', () => {
  assert.equal(loopAt(LOOP), 0);
  assert.ok(Math.abs(loopAt(LOOP * 500 + 1.3) - 1.3) < 1e-6);
  assert.equal(darkAt(loopAt(LOOP)), 1);
  assert.ok(pagesAt(loopAt(LOOP + 1)).title);
  assert.equal(loopAt(REST_TIME), REST_TIME);
});

test('the background moves behind the title and stands still behind the boxes', () => {
  const { from, blend } = PACE.pages;
  assert.equal(wallTimeAt(3), 3);
  for (let t = from; t < LOOP; t += 0.05) assert.equal(wallTimeAt(t), from);
  assert.equal(streaksAt(from - 0.01), 1);
  assert.equal(streaksAt(from + blend + 0.01), 0);
});

test('the finished sign keeps floating in 3D until the cut, gently and without a jerk', () => {
  const poses = [];
  for (let t = PACE.float.to; t < PACE.pages.from; t += 1 / 60) poses.push(floatAt(t));
  for (const key of ['turn', 'tilt', 'lift']) {
    const all = poses.map((pose) => pose[key]);
    assert.ok(Math.max(...all) - Math.min(...all) > 0.05, key);
    assert.ok(Math.max(...all.map(Math.abs)) < 0.15, key);
  }
  for (let t = 0; t < PACE.pages.from; t += 1 / 60) {
    const [a, b, c] = [t, t + 1 / 60, t + 2 / 60].map((at) => poseAt(at).turn);
    assert.ok(Math.abs(c - 2 * b + a) < 0.0006, `jerk at ${t}`);
  }
});

test('the rays turn both ways and travel outward the whole time the title shows, and stand still behind the boxes', () => {
  for (let t = PACE.beams.from; t < PACE.pages.from - 0.1; t += 0.1) {
    const [a, b] = [raysAt(t), raysAt(t + 0.1)];
    assert.ok(b.turn > a.turn && b.back < a.back && b.out > a.out, `at ${t}`);
  }
  const degrees = (raysAt(PACE.pages.from).turn - raysAt(PACE.beams.from).turn) * 360;
  assert.ok(degrees > 45, `${degrees}`);
  assert.deepEqual(raysAt(PACE.pages.from), raysAt(PACE.pages.from + 1));
});
