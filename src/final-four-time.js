import { glowAt } from './round-pose.js';
import { clamp01, smooth } from './timeline.js';

export const ARENA = {
  dark: 0.35,
  push: { to: 4.4, far: 9 },
  lights: [0.8, 1.45, 2.1, 2.75],
  meet: { from: 3.55, to: 4.35 },
  burst: { from: 4.2, to: 5 },
  flip: { from: 7, to: 8.1 },
};

const { push, meet, burst, flip } = ARENA;

export const darkAt = (t) => 1 - smooth(0, ARENA.dark, t);

export function cameraAt(t) {
  const left = (1 - clamp01(t / push.to)) ** 2;
  const calm = smooth(push.to - 0.6, push.to + 1, t);
  return {
    ahead: push.far * left,
    x: -2.6 * left + 0.35 * calm * Math.sin((t * 2 * Math.PI) / 9),
    y: 1.6 * left + 0.1 * calm * Math.sin((t * 2 * Math.PI) / 7),
  };
}

export function lightAt(order, t) {
  const on = smooth(0, 0.28, t - ARENA.lights[order]);
  const together = smooth(meet.from, meet.to, t);
  const apart = smooth(burst.to, burst.to + 1.6, t);
  return { on, meet: together * (1 - apart), fan: apart, sway: Math.sin(t * 0.7 + order * 1.7) };
}

export const glow = (t) => glowAt([burst.from + 0.1, flip.from + 0.45], t);
export const confettiAt = (t) => t - flip.from - 0.3;
