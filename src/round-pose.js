import { flipCurve } from './round-time.js';
import { clamp01, smooth } from './timeline.js';

export function burstPose({ burst, flip }, t) {
  const p = clamp01((t - burst.from) / (burst.to - burst.from));
  const size = p === 0 ? 0 : 1 + 2.2 * (p - 1) ** 3 + 1.2 * (p - 1) ** 2;
  const calm = smooth(burst.to - 0.2, burst.to + 1, t);
  const turning = Math.sin(Math.PI * clamp01((t - flip.from) / (flip.to - flip.from)));
  const angle = ((t - burst.to) / 5) * 2 * Math.PI;
  return {
    size,
    flip: flipCurve(flip, t) + calm * 0.04 * Math.sin(angle * 0.8),
    turn: 1.1 * (1 - p) ** 2 + calm * 0.12 * Math.sin(angle),
    roll: -0.35 * (1 - p) ** 2 + calm * 0.012 * Math.sin(angle * 0.7),
    lift: calm * 0.06 * Math.sin(angle * 0.9),
    away: 5 * (1 - p) ** 2 + 1.4 * turning ** 1.5,
  };
}

export function glowAt(starts, t) {
  const start = starts.findLast((from) => t >= from);
  if (start === undefined) return 0;
  const p = clamp01((t - start) / 1.1);
  return smooth(0, 0.1, p) * (1 - p) ** 1.5;
}
