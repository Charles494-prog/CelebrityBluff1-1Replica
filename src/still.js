import { LETTERS, OVAL } from './shapes.js';
import { LINES } from './strokes.js';

const draw = (commands) => `${commands.map(([kind, ...v]) => kind + v.join(' ')).join('')}Z`;

export function stillTitle() {
  const oval = (inset, fill) =>
    `<ellipse cx="${OVAL.x}" cy="${OVAL.y}" rx="${OVAL.a - inset}" ry="${OVAL.b - inset}" fill="${fill}" transform="rotate(${-OVAL.tilt} ${OVAL.x} ${OVAL.y})"/>`;
  const letters = LETTERS.map(({ outline, holes, layers }) => {
    const path = [outline, ...holes].map(draw).join('');
    const layer = ([x, y], fill) =>
      `<path d="${path}" transform="translate(${x} ${y})" fill="${fill}" stroke="${fill}" stroke-width="8" fill-rule="evenodd"/>`;
    const steps = [1, 0.75, 0.5, 0.25, 0].map((s) => layer(layers.body.map((v) => v * s), '#3c070a')).join('');
    return `${layer(layers.red, '#f1080d')}${layer(layers.gray, '#9c9995')}${steps}<path d="${path}" fill="#f8f2ff" fill-rule="evenodd"/>`;
  }).join('');
  const strokes = (extra, color, move) =>
    LINES.map((line) => {
      const points = line.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
      return `<polyline points="${points}" fill="none" stroke="${color}" stroke-width="${line[0].width + extra}" stroke-linecap="round" stroke-linejoin="round" transform="translate(${move})"/>`;
    }).join('');
  return `<svg viewBox="58 0 1321 992" xmlns="http://www.w3.org/2000/svg">${oval(0, '#dc2030')}${oval(23, '#1c0503')}${oval(32, '#e02832')}${letters}${strokes(6, '#2a0604', '-5 9')}${strokes(5, '#4a1005', '0 0')}${strokes(0, '#ffff22', '0 0')}</svg>`;
}
