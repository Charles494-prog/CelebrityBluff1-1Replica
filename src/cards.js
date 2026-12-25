import * as THREE from 'three';
import { random } from './random.js';

const REGIONS = [
  '2b2a3a 6b5a2e 3a3440 55505f 8a3438 a84038 9a4c60 74488e a04c64 c25a54 d84a58 c85a70',
  'b08a3a 8a8370 6a6478 4a4552 943438 b04040 a04858 804488 b84c58 d05c50 f0583c f06070',
  'a07a50 8a86a0 a9a7b4 6b6480 903040 c03838 b83a48 903a78 d04858 e05868 d86aa0 c060a0',
  '7a5a78 8a6a90 7a6070 705868 903840 b04040 a04050 904070 c05070 c05888 b05a9a 9a4aa0',
  'd88a30 c87a50 9a7060 906050 a05040 b05040 a05060 905078 b05870 a85080 a05090 b06080',
  'f07a20 e89030 b08050 b07848 c07040 c06040 a05868 805080 c05848 c86050 c06a60 e08040',
  'e86a28 f0a040 d8a050 c09860 d89040 d88038 a86058 7a5090 c85840 e05830 d88040 f09030',
  'd8702a c8a860 d8d0a8 c8c090 e0a040 f09a30 c07040 7a50a0 d05030 f05020 f07020 f8a030',
  'e08030 a89850 d0c890 b0a040 f0a030 f08a28 8a5090 6a48a0 9a70a0 f04a20 e84020 f0a040',
].map((row) => row.split(' ').map((c) => `#${c}`));

const FACES = {
  red: ['#fd3118', '#642414', '?'],
  clay: ['#c97548', '#bf5923', '?'],
  peach: ['#d18761', '#c56938', '?'],
  steel: ['#5a879c', '#306883', '?'],
  purple: ['#9a5690', '#ca8fbe', '!'],
  sky: ['#68aecd', '#9ecbdf', '!'],
  pink: ['#ff95e2', '#ffe0ff', '!'],
  scarlet: ['#ff3333', '#f2cfee', '!'],
  orange: ['#f69008', '#f3a03d', '!'],
  olive: ['#a9740f', '#a77b48', '!'],
  amber: ['#f79a1b', null, null],
  brick: ['#a44644', null, null],
  green: ['#6fa465', null, null],
  ghost: ['#d8dcea', '#ffffff', '!'],
};

const CARDS = [
  ['olive', 20, -40, 130, 0.5], ['steel', 150, -60, 170, 0.15], ['ghost', 45, 115, 215, 0.2], ['ghost', 186, 205, 78, 0.4],
  ['red', 400, -70, 200, 0.4], ['purple', 620, -40, 150, 0.6], ['sky', 560, 40, 70, 0.25], ['ghost', 790, -20, 80, 0.32], ['clay', 880, -70, 220, 0.5],
  ['clay', 1010, 60, 190, 0.5], ['pink', 1130, 150, 210, 0.25], ['purple', 1230, 260, 190, 0.6], ['purple', -40, 250, 160, 0.3],
  ['amber', 45, 440, 90, 0.7], ['red', -30, 480, 100, 0.55], ['peach', 20, 560, 150, 0.4], ['orange', 1240, 640, 190, 0.7],
  ['red', 1130, 720, 200, 0.55], ['scarlet', 930, 840, 190, 0.6], ['purple', 660, 820, 170, 0.6], ['ghost', 740, 850, 56, 0.5],
  ['orange', 360, 800, 230, 0.6], ['ghost', 80, 700, 180, 0.35], ['olive', 230, 790, 130, 0.4], ['ghost', 190, 880, 70, 0.4],
  ['amber', -10, 760, 90, 0.5], ['clay', 1040, 820, 230, 0.55], ['steel', 850, 900, 70, 0.4], ['amber', 1280, 800, 90, 0.7],
];

function mark(ctx, kind, x, y, size, color) {
  ctx.fillStyle = ctx.strokeStyle = color;
  ctx.beginPath();
  if (kind === '!') {
    ctx.moveTo(x + size * 0.41, y + size * 0.18);
    ctx.lineTo(x + size * 0.59, y + size * 0.18);
    ctx.lineTo(x + size * 0.57, y + size * 0.62);
    ctx.lineTo(x + size * 0.43, y + size * 0.62);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + size / 2, y + size * 0.77, size * 0.09, 0, 7);
    ctx.fill();
    return;
  }
  ctx.lineWidth = size * 0.125;
  ctx.moveTo(x + size * 0.32, y + size * 0.37);
  ctx.bezierCurveTo(x + size * 0.34, y + size * 0.16, x + size * 0.7, y + size * 0.18, x + size * 0.68, y + size * 0.37);
  ctx.bezierCurveTo(x + size * 0.67, y + size * 0.49, x + size * 0.5, y + size * 0.48, x + size * 0.5, y + size * 0.66);
  ctx.stroke();
  ctx.fillRect(x + size * 0.435, y + size * 0.71, size * 0.13, size * 0.12);
}

export function createCards() {
  const small = document.createElement('canvas');
  small.width = 12;
  small.height = 9;
  const dots = small.getContext('2d');
  REGIONS.forEach((row, y) =>
    row.forEach((color, x) => {
      dots.fillStyle = color;
      dots.fillRect(x, y, 1, 1);
    }),
  );
  const canvas = document.createElement('canvas');
  canvas.width = 560;
  canvas.height = 420;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(small, 0, 0, canvas.width, canvas.height);
  const next = random(11);
  const pick = (at, size, count) => Math.min(count - 1, Math.max(0, Math.floor((at / size) * count + (next() - 0.5) * 2.2)));
  for (let i = 0; i < 150; i++) {
    const w = 14 + next() * 44;
    const h = 14 + next() * 44;
    const x = next() * 590 - 28;
    const y = next() * 446 - 26;
    ctx.globalAlpha = 0.25 + next() * 0.35;
    ctx.fillStyle = next() > 0.94 ? '#5a45b0' : REGIONS[pick(y + h / 2, 420, 9)][pick(x + w / 2, 560, 12)];
    ctx.fillRect(x, y, w, h);
  }
  const k = canvas.width / 1321;
  for (const [name, x, y, size, alpha] of CARDS) {
    const [face, ink, kind] = FACES[name];
    const box = [(x - 12) * k, y * k, size * k];
    ctx.globalAlpha = alpha;
    ctx.fillStyle = face;
    ctx.beginPath();
    ctx.roundRect(box[0], box[1], box[2], box[2], box[2] * 0.06);
    ctx.fill();
    ctx.globalAlpha = Math.min(1, alpha * 1.2);
    if (kind) mark(ctx, kind, ...box, ink);
  }
  const soft = document.createElement('canvas');
  soft.width = canvas.width / 7;
  soft.height = canvas.height / 7;
  soft.getContext('2d').drawImage(canvas, 0, 0, soft.width, soft.height);
  ctx.globalAlpha = 0.75;
  ctx.drawImage(soft, 0, 0, canvas.width, canvas.height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.MirroredRepeatWrapping;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  return texture;
}

function strip(cellWidth, cellHeight, cards) {
  const canvas = document.createElement('canvas');
  canvas.width = cellWidth * cards.length;
  canvas.height = cellHeight;
  const ctx = canvas.getContext('2d');
  cards.forEach(([name, scale, alpha], i) => {
    const [face, ink, kind] = FACES[name];
    const height = cellHeight * 0.965 * scale;
    const width = cellWidth * 0.955 * scale;
    const x = i * cellWidth + (cellWidth - width) / 2;
    const y = (cellHeight - height) / 2;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = face;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, height * 0.075);
    ctx.fill();
    ctx.globalAlpha = Math.min(1, alpha * 1.5);
    mark(ctx, kind, x + (width - height) / 2, y, height, ink);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.premultiplyAlpha = true;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  return texture;
}

const WALL = {
  ask: { box: ['#e8b80c', '#e59a0c', '#e0700f', '#b04c26', '#6b3a3a'], ink: ['#a98a1c', '#9a7a1e', '#7d5426', '#5b3a34'] },
  red: { box: ['#f0644a', '#ea4a38', '#e04a22', '#a8402a', '#6b3a3a'], ink: ['#8a3026', '#7a2a22', '#6b2a24', '#5b3a34'] },
  bang: { ink: ['#7da2f4', '#6f8cf0', '#8d7fe8', '#8a5fd6'] },
};

function shade(ctx, colors, height) {
  const fill = ctx.createLinearGradient(0, 0, 0, height);
  colors.forEach((color, i) => fill.addColorStop(i / (colors.length - 1), color));
  return fill;
}

export function createPage(name) {
  const { box, ink } = WALL[name];
  const canvas = document.createElement('canvas');
  const [width, height] = [canvas.width, canvas.height] = [1360, 1040];
  const ctx = canvas.getContext('2d');
  if (box) {
    ctx.fillStyle = shade(ctx, box, height);
    ctx.beginPath();
    ctx.roundRect(3, 3, width - 6, height - 6, 150);
    ctx.fill();
    ctx.translate(width / 2, 0);
    ctx.scale(1.2, 1);
    mark(ctx, '?', -height / 2, 0, height, shade(ctx, ink, height));
  } else {
    ctx.fillStyle = shade(ctx, ink, height * 0.9);
    ctx.translate(width / 2, 0);
    for (const [top, bottom, wide, narrow] of [[0.13, 0.66, 200, 152], [0.71, 0.86, 150, 143]]) {
      ctx.beginPath();
      ctx.moveTo(-wide, top * height);
      ctx.lineTo(wide, top * height);
      ctx.lineTo(narrow, bottom * height);
      ctx.lineTo(-narrow, bottom * height);
      ctx.fill();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.premultiplyAlpha = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.anisotropy = 4;
  return texture;
}

export const createBigCards = () => strip(512, 512, ['purple', 'orange', 'red', 'steel'].map((name) => [name, 1, 0.5]));

export const createSmallCards = () =>
  strip(128, 128, [
    ['red', 0.97, 0.85], ['ghost', 0.8, 0.45], ['orange', 1, 0.85], ['purple', 0.95, 0.9],
    ['clay', 1, 0.8], ['sky', 0.8, 0.6], ['scarlet', 0.97, 0.8], ['orange', 0.85, 0.85],
  ]);
