import * as THREE from 'three';
import { OVAL } from './round-sign.js';
import { ROUND, strikeAt } from './round-time.js';

const DEEP = -2.6;
const AIMS = [
  [[-0.46, 0.58], [-0.42, 0.04]], [[0.4, 0.58], [0.44, 0.03]], [[0.55, -0.4], [0.36, 0]], [[-0.2, 0.6], [-0.16, 0.02]],
  [[-0.56, -0.3], [-0.4, 0]], [[0.16, 0.6], [0.2, 0.02]], [[0.3, -0.6], [0.26, -0.02]], [[-0.32, -0.6], [-0.28, -0.02]],
];

function randomFrom(seed) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

function jagged(from, to, rough, random) {
  let points = [from, to];
  for (let level = 0; level < 5; level++) {
    points = points.flatMap((a, i) => {
      const b = points[i + 1];
      if (!b) return [a];
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const push = (random() - 0.5) * rough;
      return [a, [(a[0] + b[0]) / 2 - dy * push, (a[1] + b[1]) / 2 + dx * push]];
    });
  }
  return points;
}

function ribbon(points, wide, start, end, out) {
  const first = out.place.length / 3;
  points.forEach(([x, y], i) => {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [nx, ny] = [-(b[1] - a[1]) / long, (b[0] - a[0]) / long];
    const along = start + ((end - start) * i) / (points.length - 1);
    for (const side of [-1, 1]) {
      out.place.push(x + nx * wide * side, y + ny * wide * side, 0);
      out.at.push(side, along, wide);
    }
    if (i) out.index.push(first + 2 * i - 2, first + 2 * i - 1, first + 2 * i, first + 2 * i, first + 2 * i - 1, first + 2 * i + 1);
  });
}

function bolt([from, to], wide, tall, order) {
  const random = randomFrom(9001 + order * 7919);
  const out = { place: [], at: [], index: [] };
  const deep = 1 - DEEP / 17;
  const start = [from[0] * wide * deep, from[1] * tall * deep];
  const end = [to[0] * Math.min(wide, 12.8) * deep, OVAL.y + to[1]];
  const main = jagged(start, end, 0.55, random);
  ribbon(main, 0.42, 0, 1, out);
  for (const at of [9, 15, 21]) {
    const [x, y] = main[at];
    const long = Math.hypot(end[0] - start[0], end[1] - start[1]) * (0.22 + 0.2 * random());
    const angle = Math.atan2(end[1] - start[1], end[0] - start[0]) + (random() > 0.5 ? 1 : -1) * (0.45 + 0.5 * random());
    ribbon(jagged([x, y], [x + Math.cos(angle) * long, y + Math.sin(angle) * long], 0.6, random), 0.2, at / 32, Math.min(1, at / 32 + 0.35), out);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(out.place, 3));
  geometry.setAttribute('at', new THREE.Float32BufferAttribute(out.at, 3));
  geometry.setIndex(out.index);
  return geometry;
}

export function createLightning() {
  const root = new THREE.Group();
  root.position.z = DEEP;
  const bolts = ROUND.strikes.map(() => {
    const mesh = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.ShaderMaterial({
        uniforms: { reach: { value: 0 }, light: { value: 0 } },
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        blendSrcAlpha: THREE.ZeroFactor,
        blendDstAlpha: THREE.OneFactor,
        vertexShader: 'attribute vec3 at; varying vec3 vAt; void main() { vAt = at; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `
uniform float reach;
uniform float light;
varying vec3 vAt;
void main() {
  float away = abs(vAt.x) * vAt.z;
  float shown = (1.0 - smoothstep(reach - 0.04, reach + 0.01, vAt.y));
  float thin = vAt.z > 0.3 ? 1.0 : 0.6;
  float core = 1.0 - smoothstep(0.018 * thin, 0.05 * thin, away);
  float glow = pow(1.0 - abs(vAt.x), 2.5) * 0.5 * thin;
  gl_FragColor = vec4((vec3(0.92, 0.96, 1.0) * core + vec3(0.2, 0.42, 1.0) * glow) * shown * light, 1.0);
}`,
      }),
    );
    mesh.frustumCulled = false;
    root.add(mesh);
    return mesh;
  });
  return {
    root,
    fit(wide, tall) {
      bolts.forEach((mesh, i) => {
        mesh.geometry.dispose();
        mesh.geometry = bolt(AIMS[i], wide, tall, i);
      });
    },
    update(t) {
      bolts.forEach(({ material }, i) => {
        const { reach, light } = strikeAt(i, t);
        bolts[i].visible = light > 0;
        material.uniforms.reach.value = reach;
        material.uniforms.light.value = light;
      });
    },
  };
}
