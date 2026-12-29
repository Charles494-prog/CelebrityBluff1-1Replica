import { glowAt } from './round-pose.js';
import { clamp01, smooth } from './timeline.js';

export const CROWD = {
  dark: 0.35,
  rows: 5,
  across: 9,
  raise: { from: 0.55, to: 1.05 },
  drops: [1.75, 3.05, 4.15],
  turns: [2.35, 3.5],
  burst: { from: 4.95, to: 5.75 },
  flip: { from: 7.75, to: 8.85 },
};

const { rows, across, raise, drops, turns, burst, flip } = CROWD;
const ANSWERS = ['FACT', 'BLUFF', 'FACT'];
const WINNERS = [2, 4, 6];

const chance = (seed) => {
  const v = Math.sin(seed * 91.3 + 4.7) * 43758.5453;
  return v - Math.floor(v);
};

export const PEOPLE = Array.from({ length: rows * across }, (_, i) => {
  const row = Math.floor(i / across);
  const place = i % across;
  const wins = row === 0 && WINNERS.includes(place);
  const out = wins ? -1 : (i * 7 + row) % 20 < 10 ? 0 : (i * 7 + row) % 20 < 16 ? 1 : 2;
  const papers = ANSWERS.map((answer, wave) => (wave === out ? (answer === 'FACT' ? 'BLUFF' : 'FACT') : answer));
  return { x: (place - (across - 1) / 2) * 2.2 + (row % 2) * 1.1, row, wins, out, papers, late: chance(i) };
});

export const darkAt = (t) => 1 - smooth(0, CROWD.dark, t);

export function cameraAt(t) {
  const left = 1 - smooth(0.2, burst.from, t);
  const calm = smooth(burst.from, burst.to + 1, t);
  return {
    ahead: 5 * (1 - clamp01(t / 2)) ** 2,
    x: 1.8 * left * Math.sin(t * 0.7 + 0.4) + 0.3 * calm * Math.sin((t * 2 * Math.PI) / 9),
    y: 0.3 + 3.6 * left,
  };
}

export function personAt({ out, papers, late }, t) {
  const since = out < 0 ? -1 : t - drops[out] - late * 0.32;
  const shown = papers.map((word) => (word === 'FACT' ? 0 : Math.PI));
  const turn = turns.reduce((angle, from, i) => angle + (shown[i + 1] - angle) * smooth(0, 0.4, t - from - late * 0.2), shown[0]);
  return {
    lift: smooth(raise.from, raise.to, t - late * 0.3),
    turn,
    warned: out < 0 ? 0 : smooth(-0.3, -0.05, t - drops[out]),
    fall: since <= 0 ? 0 : Math.max(0, 9 * since ** 2 - 1.6 * since),
    hop: since <= 0 ? 0 : Math.max(0, 1.6 * since - 9 * since ** 2),
    isGone: since > 1.1,
  };
}

export const glow = (t) => glowAt([burst.from + 0.1, flip.from + 0.45], t);
export const confettiAt = (t) => t - flip.from - 0.3;
