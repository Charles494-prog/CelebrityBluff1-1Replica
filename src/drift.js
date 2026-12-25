import { REST_TIME } from './timeline.js';

export const WALL_SPEED = 0.15;

export const SMALL = {
  size: 2.15,
  rows: [
    { speed: -0.45, from: 0 },
    { speed: 0.7, from: 2.63 },
    { speed: -0.95, from: 5.26 },
    { speed: 0.35, from: 7.89 },
    { speed: -0.6, from: 2.52 },
    { speed: 1.05, from: 5.15 },
    { speed: -0.3, from: 7.78 },
    { speed: 0.8, from: 2.41 },
  ],
  columns: [
    { speed: 0.5, from: 0.4 },
    { speed: 0, from: 0 },
    { speed: 0.75, from: 3.7 },
    { speed: -0.55, from: 6.2 },
    { speed: 0, from: 0 },
    { speed: -0.85, from: 1.3 },
    { speed: 0, from: 0 },
    { speed: 0, from: 0 },
  ],
};

export const BIG = {
  width: 7.4,
  height: 9.92,
  everyX: 16,
  everyY: 18,
  boxes: [
    { at: [-9, -9], move: [-0.9, 0] },
    { at: [1, 0.5], move: [0.65, 0] },
    { at: [-8.5, -4], move: [0, 0.5] },
    { at: [2.5, -6], move: [0, -0.75] },
  ],
};

const wrap = (value, size) => ((value % size) + size) % size;

export function driftAt(t) {
  const since = t - REST_TIME;
  const lanes = (list) => list.map(({ speed, from }) => wrap(from + (since * speed) / SMALL.size, list.length));
  return {
    rows: lanes(SMALL.rows),
    columns: lanes(SMALL.columns),
    boxes: BIG.boxes.map(({ at, move }) => [wrap(at[0] + since * move[0], BIG.everyX), wrap(at[1] + since * move[1], BIG.everyY)]),
  };
}
