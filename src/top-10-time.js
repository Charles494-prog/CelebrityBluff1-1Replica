import { glowAt } from './round-pose.js';
import { clamp01, smooth } from './timeline.js';

export const TOWER = {
  dark: 0.35,
  climb: { from: 0.1, to: 5.7, low: -5, high: 77 },
  floor: 7,
  burst: { from: 5.2, to: 6 },
  flip: { from: 7.9, to: 9 },
  shows: 9,
};

const { climb, burst, flip } = TOWER;

export const darkAt = (t) => 1 - smooth(0, TOWER.dark, t);
export const heightOf = (number) => (10 - number) * TOWER.floor;

export function heightAt(t) {
  const p = clamp01((t - climb.from) / (climb.to - climb.from));
  const even = p * p * (3 - 2 * p);
  return climb.low + (climb.high - climb.low) * (0.55 * even + 0.45 * (1 - (1 - p) ** 2) * smooth(0, 0.15, p));
}

export function numberAt(number, t) {
  const passed = heightAt(t) - heightOf(number) + 4;
  const on = smooth(0, 2.2, passed);
  return { on, size: 1 + 0.18 * Math.sin(Math.PI * clamp01(passed / 4.5)) };
}

export const glow = (t) => glowAt([burst.from + 0.1, flip.from + 0.45], t);

export function fireworkAt(order, t) {
  const every = 3.4;
  const time = t - burst.from - 0.1 - order * 0.41;
  if (time < 0) return { since: -1, round: 0 };
  const round = Math.floor(time / every);
  return { since: time - round * every, round };
}
