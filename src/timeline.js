import { PACE } from './pace.js';
import { OVAL } from './shapes.js';
import { toX } from './space.js';
import { WRITING, penAt } from './strokes.js';

export const START_TIME = 0;
export const REST_TIME = PACE.rest;
export const FRAME = { width: 13.2, height: 9.92, room: 1.2, distance: 13.6 };

const CLOSE = { x: -1.62, y: 1.6 };
const WHOLE = { x: toX(OVAL.x), y: 0 };

const START_X = [3.1, 2.2, 1.4, 0.5, 1];

export const GLINT = penAt(WRITING.to);
export const SHINE = { ...PACE.shine, left: 90, right: 1350, line: 445 };

export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const smooth = (a, b, x) => {
  const p = clamp01((x - a) / (b - a));
  return p * p * (3 - 2 * p);
};
const mix = (a, b, p) => a + (b - a) * p;

export const darkAt = (t) => Math.max(1 - smooth(PACE.dark.from, PACE.dark.to, t), smooth(LOOP - PACE.pages.blend, LOOP, t));
export const fadeAt = (t) => smooth(PACE.fade.from, PACE.fade.to, t);

export function floatAt(t) {
  const { from, to, turn, tilt, lift, every } = PACE.float;
  const on = smooth(from, to, t);
  const angle = ((t - from) / every) * 2 * Math.PI;
  return { turn: on * turn * Math.sin(angle), tilt: on * tilt * Math.sin(angle * 0.8 + 1.1), lift: on * lift * Math.sin(angle * 0.9 + 0.5) };
}

export function sizeAt(t) {
  const { from, wake, rush, to, size, curve, creep } = PACE.pull;
  if (t >= rush) return 1 + size * clamp01((to - t) / (to - rush)) ** curve;
  const speed = (size * curve) / (to - rush);
  const at = Math.max(from, t);
  const p = clamp01((at - wake) / (rush - wake));
  return 1 + size + creep * (rush - at) + (speed - creep) * (rush - wake) * (0.5 - p ** 3 + p ** 4 / 2);
}

export function poseAt(t) {
  const near = (sizeAt(t) - 1) / (sizeAt(PACE.pull.from) - 1);
  const float = floatAt(t);
  return {
    turn: -0.16 * near + float.turn,
    tilt: float.tilt,
    lift: float.lift,
    zoom: 1 / sizeAt(t),
    x: mix(WHOLE.x, CLOSE.x, near ** 2.3) + PACE.pull.follow * smooth(2.2, 2.75, t) * (1 - smooth(3.1, 4, t)),
    y: mix(WHOLE.y, CLOSE.y, near ** 2),
  };
}

export const PAGES = ['bang', 'ask', 'bang', 'red'];
export const LOOP = PACE.pages.from + PACE.pages.shots * PACE.pages.each;
export const loopAt = (t) => t % LOOP;

export function pagesAt(t) {
  const { from, each, blend, shots, drift } = PACE.pages;
  const since = t - from;
  if (since < 0) return { title: true, cover: 0, shot: -1, views: [] };
  const shot = Math.min(shots - 1, Math.floor(since / each));
  const mixed = smooth(0, blend, since - shot * each);
  const view = (index, light) => ({ center: 1 + (index % 2), place: ((since - index * each) / each - 0.5) * drift, light });
  const views = [view(shot, mixed)];
  if (shot > 0 && mixed < 1) views.unshift(view(shot - 1, 1 - smooth(0.4, 1, mixed)));
  return { title: shot === 0 && mixed < 1, cover: shot === 0 ? mixed : 1, shot, views };
}

export const wallTimeAt = (t) => Math.min(t, PACE.pages.from);

export function flareAt(t) {
  const shine = shineAt(t);
  const [x, y] = shine.phase < 0 ? penAt(t) : [shine.x, shine.y];
  return {
    x,
    y,
    strength: shine.phase < 0 ? smooth(WRITING.from - 0.3, WRITING.from + 0.05, t) * (1 - smooth(WRITING.to - 0.2, WRITING.to, t)) : 0.95 * shine.light,
    halo: 1 - 0.6 * smooth(PACE.writeRest.from, WRITING.to, t),
    flash: shine.flash,
  };
}

export function flightAt(index, t) {
  const { from, each, apart } = PACE.letters;
  const p = clamp01((t - from - index * apart) / each);
  return { visible: p > 0, size: smooth(0, 0.35, p), away: (1 - p) ** 2.6, landed: smooth(0.62, 1, p), start: [START_X[index], -3, 7.2] };
}

export const streaksAt = (t) => smooth(PACE.beams.from, PACE.beams.to, t) * (1 - pagesAt(t).cover);
export function raysAt(t) {
  const since = wallTimeAt(t) - REST_TIME;
  return { turn: since * PACE.beams.turn, back: -since * PACE.beams.back, out: since * PACE.beams.rush };
}
export const sparklesAt = (t) => smooth(PACE.sparkles.from, PACE.sparkles.to, t);

export function shineAt(t) {
  const since = t - SHINE.from;
  if (since < 0) return { phase: -1, flash: 0, light: 0, x: GLINT[0], y: GLINT[1], burst: -1, power: 0 };
  const first = since < SHINE.every;
  const phase = since % SHINE.every;
  const p = clamp01(phase / SHINE.lasts);
  return {
    phase,
    flash: (first ? 0.8 : 0.5) * smooth(0.1, 0.5, p) * (1 - smooth(0.5, 0.95, p)),
    light: smooth(0, 0.16, p) * (1 - smooth(0.84, 1, p)),
    x: mix(SHINE.left, SHINE.right, smooth(0, 1, p)),
    y: SHINE.line,
    burst: phase - SHINE.lasts * 0.72,
    power: first ? 1 : 0.6,
  };
}
