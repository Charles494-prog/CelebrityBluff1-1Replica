import { clamp01, smooth } from './timeline.js';

export const ROUND = {
  dark: 0.9,
  arrive: { from: 0, to: 1.7, near: 6.5, turn: 0.42, tilt: 0.16 },
  flip: { from: 3.2, to: 4.3 },
  strikes: [0.08, 0.2, 0.34, 0.46, 0.5, 0.62, 0.78, 0.92],
  strike: { grows: 0.07, lasts: 0.42 },
  float: { turn: 0.13, tilt: 0.045, roll: 0.012, lift: 0.07, every: 5 },
};

const { arrive, flip, float } = ROUND;

const between = flip.to - flip.from;

export function strikeAt(order, t) {
  const since = t - flip.from - ROUND.strikes[order] * between;
  if (since <= 0 || since >= ROUND.strike.lasts) return { reach: 0, light: 0 };
  return { reach: clamp01(since / ROUND.strike.grows), light: (1 - since / ROUND.strike.lasts) ** 1.6 };
}

export function flashAt(t) {
  const since = (t - flip.from) / between - 0.38;
  return smooth(0, 0.12, since) * (1 - smooth(0.12, 0.9, since));
}

export const gustAt = (t) => 2 * Math.PI * smooth(0, 1, (t - flip.from - 0.1) / (between + 0.5));

export const darkAt = (t) => 1 - smooth(0, ROUND.dark, t);

export function flipCurve(flip, t) {
  const p = clamp01((t - flip.from) / (flip.to - flip.from));
  const half = Math.PI * p ** 3 * (p * (p * 6 - 15) + 10);
  const ready = -0.12 * Math.sin(Math.PI * clamp01((t - flip.from + 0.4) / 0.6)) ** 2;
  const since = Math.max(0, t - flip.to + 0.15);
  return half + ready + 4 * since ** 2 * Math.exp(-6 * since);
}

export const flipAt = (t) => flipCurve(flip, t);

export function poseAt(t) {
  const left = (1 - clamp01((t - arrive.from) / (arrive.to - arrive.from))) ** 3;
  const calm = smooth(arrive.to - 0.3, arrive.to + 1.2, t);
  const angle = ((t - arrive.to) / float.every) * 2 * Math.PI;
  const turning = Math.sin(Math.PI * clamp01((t - flip.from) / (flip.to - flip.from)));
  return {
    coming: left,
    flip: flipAt(t) - arrive.tilt * left + calm * float.tilt * Math.sin(angle * 0.8),
    turn: arrive.turn * left + calm * float.turn * Math.sin(angle),
    roll: calm * float.roll * Math.sin(angle * 0.7),
    lift: calm * float.lift * Math.sin(angle * 0.9),
    away: 1.6 * turning ** 1.5 - arrive.near * left,
  };
}
