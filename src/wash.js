import * as THREE from 'three';

const BASE = ['#a596bd', '#8a78ba', '#5a4590'];
const GLOWS = [
  [0.02, 0.1, 0.34, '146, 142, 122', 0.95],
  [0.04, 0.55, 0.3, '118, 120, 138', 0.9],
  [0.1, 0.98, 0.34, '92, 74, 128', 0.85],
  [0.24, 0.02, 0.26, '178, 150, 214', 0.8],
  [0.4, 0.5, 0.3, '118, 70, 206', 0.85],
  [0.68, 0.5, 0.34, '62, 36, 216', 0.95],
  [0.97, 0.12, 0.32, '150, 92, 214', 0.8],
  [0.98, 0.6, 0.26, '134, 62, 196', 0.8],
  [0.66, 1.04, 0.4, '62, 40, 132', 0.8],
];

export function createWash() {
  const canvas = document.createElement('canvas');
  const [width, height] = [canvas.width, canvas.height] = [1024, 576];
  const ctx = canvas.getContext('2d');
  const base = ctx.createLinearGradient(0, 0, 0, height);
  BASE.forEach((color, i) => base.addColorStop(i / 2, color));
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);
  GLOWS.forEach(([x, y, size, color, power]) => {
    const glow = ctx.createRadialGradient(x * width, y * height, 0, x * width, y * height, size * width);
    for (let i = 0; i <= 8; i++) glow.addColorStop(i / 8, `rgba(${color}, ${(power * (0.5 + 0.5 * Math.cos((Math.PI * i) / 8))).toFixed(3)})`);
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  return texture;
}
