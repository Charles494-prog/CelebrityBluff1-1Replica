import * as THREE from 'three';
import { HEAVY } from './round-letters.js';
import { draw, skin } from './round-sign.js';
import { gustAt } from './round-time.js';

const DISTANCE = 17;
const COLORS = ['#3f63c9', '#a83636', '#b8902c', '#8d8d92'];
const COUNT = 18;

const chance = (seed) => {
  const v = Math.sin(seed * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};

const spread = (v) => (Math.sign(v - 0.5) * Math.abs(2 * v - 1) ** 0.6) / 2;

function solid(letter) {
  const path = new THREE.ShapePath();
  const { wide, path: commands } = HEAVY[letter];
  draw(path, commands, (x, y) => [x - wide / 2, y - 0.5]);
  const geometry = new THREE.ExtrudeGeometry(path.toShapes(), { depth: 0.2, curveSegments: 10, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.025, bevelSegments: 3 });
  return geometry.translate(0, 0, -0.1);
}

export function createMarks() {
  const root = new THREE.Group();
  const shapes = [solid('!'), solid('?')];
  const skins = COLORS.map((color) => skin(color, 0.12));
  const area = { wide: 12.8, tall: 7.2 };
  const items = Array.from({ length: COUNT }, (_, i) => {
    const mesh = new THREE.Mesh(shapes[i % 2], skins[(i + (i >> 2)) % COLORS.length]);
    mesh.renderOrder = -7;
    root.add(mesh);
    return {
      mesh,
      side: spread((0.5 + i * 0.7549) % 1),
      from: (0.5 + i * 0.5698) % 1,
      z: -4 - 4.5 * chance(i + 40),
      size: 0.95 + 0.75 * chance(i + 80),
      speed: 0.3 + 0.22 * chance(i + 120),
      phase: chance(i + 160) * 6.28,
    };
  });
  return {
    root,
    fit(wide, tall) {
      Object.assign(area, { wide, tall });
    },
    update(t, turn) {
      const gust = gustAt(t);
      for (const { mesh, side, from, z, size, speed, phase } of items) {
        const deep = (DISTANCE - z) / DISTANCE;
        const span = area.tall * deep + 3;
        const up = (from + (speed * t + gust * 0.12) / span) % 1;
        mesh.position.set(side * area.wide * deep + 0.25 * Math.sin(t * 0.7 + phase) + z * turn * 0.5, (up - 0.5) * span, z);
        mesh.rotation.set(gust + 0.16 * Math.sin(t * 0.8 + phase), 0.5 * Math.sin(t * 0.55 + phase * 2), 0.2 * Math.sin(t * 0.6 + phase), 'YXZ');
        mesh.scale.setScalar(size);
      }
    },
  };
}
