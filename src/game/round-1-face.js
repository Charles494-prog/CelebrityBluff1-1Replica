import { element } from './fact-bluff-dom.js';
import './round-1-face.css';

const FACE = '/game/round-1/card-face.webp';
const ROOM = 68;
const BIG = 7;
const SMALL = 5;
const pen = document.createElement('canvas').getContext('2d');

function wide(text) {
  pen.font = "100px 'Anton'";
  return pen.measureText(text).width / 100 + text.length * 0.05;
}

function splitTitle(title) {
  const words = title.trim().split(/\s+/);
  if (words.length < 2 || ROOM / wide(title) >= SMALL) return [title];
  const splits = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')]);
  return splits.reduce((best, pair) => (Math.max(...pair.map(wide)) < Math.max(...best.map(wide)) ? pair : best));
}

export function drawFace({ title, points, picture }) {
  const lines = splitTitle(title);
  const size = Math.min(BIG, ROOM / Math.max(...lines.map(wide), 1), lines.length > 1 ? 6 : BIG);
  const photo = element('img', { src: picture || undefined, alt: '', draggable: 'false', decoding: 'sync' });
  photo.addEventListener('error', () => { photo.hidden = true; });
  photo.hidden = !picture;
  return element(
    'span',
    { class: 'face' },
    element('img', { class: 'face-back', src: FACE, alt: '', draggable: 'false', decoding: 'sync' }),
    element('span', { class: 'face-points' }, element('span', {}, `${points} POINTS`)),
    element('span', { class: 'face-frame' }, photo),
    element('span', { class: 'face-title', style: `--size: ${size.toFixed(2)}` }, ...lines.map((line) => element('span', {}, line))),
  );
}
