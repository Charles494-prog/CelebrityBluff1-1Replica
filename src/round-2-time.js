import { flipCurve } from './round-time.js';
import { clamp01, smooth } from './timeline.js';

export const WAR = {
  dark: 0.35,
  fly: { to: 2.7, far: 66 },
  burst: { from: 2.25, to: 3.05 },
  flip: { from: 5, to: 6.1 },
  spots: 6,
  spot: { every: 3, lands: 0.6, wins: 1.4 },
  duels: 5,
  duel: { every: 1.7 },
};

const { fly, burst, flip, spot, duel } = WAR;
const turnOf = 2 * Math.PI;

export const darkAt = (t) => 1 - smooth(0, WAR.dark, t);

export function flightAt(t) {
  const left = (1 - clamp01(t / fly.to)) ** 2.6;
  const calm = smooth(fly.to - 0.8, fly.to + 1, t);
  return {
    ahead: fly.far * left,
    roll: 0.22 * left * Math.sin(t * 2.2 + 0.6),
    x: 1.4 * left * Math.sin(t * 2.6) + 0.35 * calm * Math.sin((t * turnOf) / 9),
    y: 0.9 * left * Math.cos(t * 2.1) + 0.12 * calm * Math.sin((t * turnOf) / 7),
  };
}

export function signAt(t) {
  const p = clamp01((t - burst.from) / (burst.to - burst.from));
  const size = p === 0 ? 0 : 1 + 2.2 * (p - 1) ** 3 + 1.2 * (p - 1) ** 2;
  const calm = smooth(burst.to - 0.2, burst.to + 1, t);
  const turning = Math.sin(Math.PI * clamp01((t - flip.from) / (flip.to - flip.from)));
  const angle = ((t - burst.to) / 5) * turnOf;
  return {
    size,
    flip: flipCurve(flip, t) + calm * 0.04 * Math.sin(angle * 0.8),
    turn: 1.1 * (1 - p) ** 2 + calm * 0.12 * Math.sin(angle),
    roll: -0.35 * (1 - p) ** 2 + calm * 0.012 * Math.sin(angle * 0.7),
    lift: calm * 0.06 * Math.sin(angle * 0.9),
    away: 5 * (1 - p) ** 2 + 1.4 * turning ** 1.5,
  };
}

export function waveAt(t) {
  const start = [burst.from + 0.1, flip.from + 0.45].findLast((from) => t >= from);
  if (start === undefined) return { reach: 0, light: 0 };
  const p = clamp01((t - start) / 1.1);
  return { reach: 1 - (1 - p) ** 2.2, light: smooth(0, 0.08, p) * (1 - p) ** 1.5 };
}

export function spotFightAt(order, t) {
  const time = t + (order * 1.27) % spot.every;
  const round = Math.floor(time / spot.every);
  const u = time - round * spot.every;
  const side = (order + round) % 2 ? 1 : -1;
  const jump = smooth(0, 1, clamp01(u / spot.lands)) ** 1.4;
  const shove = clamp01((u - spot.lands) / (spot.wins - spot.lands));
  const push = u < spot.lands ? 0 : 0.2 * Math.sin(shove * Math.PI * 3) * (1 - shove * 0.4) + 0.32 * shove ** 3;
  const won = Math.max(0, u - spot.wins);
  const settle = 1 - Math.exp(-7 * won) * Math.cos(9 * won);
  const at = 1.12 - Math.min(push, 0.5);
  const start = won > 0 ? 1.12 - 0.32 : at;
  return {
    round,
    comer: {
      x: side * (3 * (1 - jump) + (won > 0 ? start * (1 - settle) : at)),
      y: 5.2 * (1 - jump) + 0.9 * Math.sin(Math.PI * jump) + 0.25 * Math.abs(Math.sin(won * 6)) * Math.exp(-5 * won),
      z: -3 * (1 - jump) + 0.25 * (1 - smooth(0, 0.3, won)),
      lean: side * ((1 - jump) * 2.4 + 0.24 * Math.sin(Math.PI * Math.min(1, shove)) * (won > 0 ? 0 : 1)),
      shown: u > 0,
    },
    holder: {
      x: -side * (Math.max(0, push) * 0.9 + 6.4 * won),
      y: 8.4 * won - 11 * won * won,
      z: -2.4 * won,
      lean: side * (-0.3 * Math.max(0, push) + 7.5 * won),
      shown: won < 1.15,
    },
    hits: [u - spot.lands, won > 0 ? won : -1],
    side,
  };
}

export function duelAt(order, t) {
  const time = t / duel.every + order * 0.37;
  const u = time - Math.floor(time);
  const apart = 0.62 + 1.25 * Math.sin(Math.PI * u) ** 0.8;
  const angle = 0.5 * Math.sin(t * 0.6 + order * 2.1);
  return { apart, angle, hit: u * duel.every, knock: Math.exp(-u * 5) * 0.5, round: Math.floor(time) };
}
