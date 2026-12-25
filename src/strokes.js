import { PACE } from './pace.js';
import { STROKES } from './shapes.js';

const STEP = 2.5;

export function liftAt(y) {
  const climb = Math.min(1, Math.max(0, (y - 385) / 50));
  return climb * climb * (3 - 2 * climb);
}

function curve(a, b, c, d, p) {
  const p2 = p * p;
  const p3 = p2 * p;
  return 0.5 * (2 * b + (c - a) * p + (2 * a - 5 * b + 4 * c - d) * p2 + (3 * b - a - 3 * c + d) * p3);
}

function samplePath({ path, width, from, to, tail }) {
  const points = [];
  const at = (i) => path[Math.min(path.length - 1, Math.max(0, i))];
  for (let i = 0; i < path.length - 1; i++) {
    const near = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const steps = Math.max(2, Math.ceil(Math.hypot(near[2][0] - near[1][0], near[2][1] - near[1][1]) / STEP));
    for (let s = i ? 1 : 0; s <= steps; s++) {
      const p = s / steps;
      const w1 = near[1][2] ?? width;
      const w2 = near[2][2] ?? width;
      points.push({
        x: curve(near[0][0], near[1][0], near[2][0], near[3][0], p),
        y: curve(near[0][1], near[1][1], near[2][1], near[3][1], p),
        width: w1 + (w2 - w1) * p,
      });
    }
  }
  let length = 0;
  points.forEach((point, i) => {
    if (i) length += Math.hypot(point.x - points[i - 1].x, point.y - points[i - 1].y);
    point.length = length;
  });
  points.forEach((point, i) => {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    const size = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    point.dx = (b.x - a.x) / size;
    point.dy = (b.y - a.y) / size;
    point.time = from + (to - from) * (point.length / length);
    point.tail = tail;
    point.lift = tail ? liftAt(point.y) : 0;
  });
  return points;
}

function timed(stroke, order) {
  const { from, to } = order ? PACE.writeRest : PACE.writeC;
  return { ...stroke, from: from + stroke.from * (to - from), to: from + stroke.to * (to - from) };
}

export const LINES = STROKES.map(timed).map(samplePath);
export const WRITING = { from: PACE.writeC.from, to: PACE.writeRest.to };

const mix = (a, b, p) => a + (b - a) * p;

export function pointOn(line, t) {
  const end = line.length - 1;
  if (t <= line[0].time) return line[0];
  if (t >= line[end].time) return line[end];
  let low = 0;
  let high = end;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (line[middle].time <= t) low = middle;
    else high = middle;
  }
  const a = line[low];
  const b = line[high];
  const p = (t - a.time) / (b.time - a.time || 1);
  return { x: mix(a.x, b.x, p), y: mix(a.y, b.y, p), width: mix(a.width, b.width, p), lift: mix(a.lift, b.lift, p) };
}

export function penAt(t) {
  let i = LINES.length - 1;
  while (i > 0 && LINES[i][0].time > t) i--;
  const here = pointOn(LINES[i], t);
  const line = LINES[i];
  const next = LINES[i + 1];
  const done = line[line.length - 1].time;
  if (!next || t <= done) return [here.x, here.y];
  const p = (t - done) / (next[0].time - done || 1);
  return [mix(here.x, next[0].x, p), mix(here.y, next[0].y, p)];
}
