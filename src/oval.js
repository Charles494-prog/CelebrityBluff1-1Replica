import * as THREE from 'three';
import { OVAL } from './shapes.js';
import { GLEAM, RELIGHT, gleam, shrink, toX, toY } from './space.js';
import { fadeAt } from './timeline.js';

const SEGMENTS = 160;
const RINGS = [
  [30, -0.62], [6, -0.62], [1, -0.56], [0, -0.48], [0, -0.05], [1.5, 0.01], [5, 0.05], [9, 0.065], [13, 0.045], [14.5, 0.02], [16, 0.05], [20, 0.06],
  [23, 0.03], [26, -0.03], [33, -0.05], [70, -0.01],
];

export function createOval() {
  const position = [];
  const inset = [];
  const index = [];
  const tilt = (OVAL.tilt * Math.PI) / 180;
  const add = (x, y, z, d) => {
    const px = x * Math.cos(tilt) - y * Math.sin(tilt);
    const py = x * Math.sin(tilt) + y * Math.cos(tilt);
    position.push(toX(OVAL.x + px), toY(OVAL.y - py), z);
    inset.push(d);
  };
  RINGS.forEach(([d, z], r) => {
    for (let i = 0; i <= SEGMENTS; i++) {
      const angle = (i / SEGMENTS) * Math.PI * 2;
      const nx = Math.cos(angle) / OVAL.a;
      const ny = Math.sin(angle) / OVAL.b;
      const size = Math.hypot(nx, ny);
      add(OVAL.a * Math.cos(angle) - (nx / size) * d, OVAL.b * Math.sin(angle) - (ny / size) * d, z, z < -0.05 ? -1 : d);
      if (r && i) {
        const a = r * (SEGMENTS + 1) + i;
        const b = a - SEGMENTS - 1;
        index.push(b - 1, b, a, b - 1, a, a - 1);
      }
    }
  });
  const middle = position.length / 3;
  add(0, 0, 0, 300);
  const last = (RINGS.length - 1) * (SEGMENTS + 1);
  for (let i = 0; i < SEGMENTS; i++) index.push(last + i, last + i + 1, middle);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('place', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('inset', new THREE.Float32BufferAttribute(inset, 1));
  geometry.setIndex(index);
  const front = geometry.attributes.position;
  for (let i = 0; i < front.count; i++) {
    const k = shrink(Math.max(front.getZ(i), -0.05));
    front.setX(i, front.getX(i) * k);
    front.setY(i, front.getY(i) * k);
  }
  geometry.computeVertexNormals();

  const fade = { value: 1 };
  const plate = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      uniforms: { ...gleam, fade },
      side: THREE.DoubleSide,
      vertexShader: `
attribute float inset;
attribute vec3 place;
varying float vInset;
varying vec3 vPlace;
varying vec3 vFlat;
varying vec3 vTurned;
void main() {
  vInset = inset;
  vPlace = place;
  vFlat = normal;
  vTurned = normalMatrix * normal;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
      fragmentShader: `
uniform float fade;
varying float vInset;
varying vec3 vPlace;
varying vec3 vFlat;
varying vec3 vTurned;
${RELIGHT}
${GLEAM}
float band(float at, float size, float soft) {
  return 1.0 - smoothstep(size - soft, size + soft, abs(vInset - at));
}
void main() {
  float a = ${tilt.toFixed(5)};
  vec2 c = vPlace.xy - vec2(${toX(OVAL.x).toFixed(4)}, ${toY(OVAL.y).toFixed(4)});
  vec2 e = vec2(c.x * cos(a) + c.y * sin(a), -c.x * sin(a) + c.y * cos(a));
  vec2 n = normalize(vec2(e.x / ${OVAL.a.toFixed(1)}, e.y / ${OVAL.b.toFixed(1)}));
  float up = smoothstep(-0.35, 0.65, n.y);
  float side = abs(n.x);
  float high = smoothstep(-3.4, 1.2, vPlace.y);
  vec3 color = mix(vec3(0.75, 0.095, 0.115), vec3(0.945, 0.175, 0.205), high);
  float dish = smoothstep(36.0, 78.0, vInset) * (1.0 - smoothstep(78.0, 175.0, vInset));
  color *= 1.0 - dish * (0.1 + 0.07 * side);
  color = mix(color, vec3(0.95, 0.19, 0.215), band(43.0, 12.0, 11.0) * (0.35 + 0.4 * up));
  vec2 g = (vPlace.xy - vec2(-0.1, 1.45)) / vec2(2.9, 1.15);
  color = mix(color, vec3(0.965, 0.53, 0.56), 0.95 * exp(-dot(g, g) * 1.15));
  vec3 rim = mix(vec3(0.83, 0.115, 0.145), vec3(0.93, 0.175, 0.225), up);
  rim *= 1.0 - 0.17 * (1.0 - smoothstep(3.0, 9.0, vInset));
  color = mix(rim, color, smoothstep(24.0, 28.0, vInset));
  color = mix(color, vec3(0.56, 0.05, 0.06), band(14.5, 1.6, 1.6) * (0.75 - 0.6 * up));
  float wide = mix(2.4, 5.6, max(up, side * 0.85));
  color = mix(color, mix(vec3(0.42, 0.04, 0.04), vec3(0.11, 0.02, 0.01), up), band(27.5, wide, 1.8) * 0.96);
  color *= 1.0 - 0.3 * (1.0 - smoothstep(0.0, 2.5, vInset));
  vec3 flat3 = normalize(vFlat);
  vec3 turned = normalize(vTurned);
  color *= 1.0 + 0.6 * relight(turned, flat3);
  color = gleam(color, vPlace.xy);
  if (vInset < -0.5) color = vec3(0.5, 0.045, 0.07) * (0.55 + 0.75 * max(0.0, dot(turned, normalize(vec3(-0.4, 0.55, 0.6)))));
  gl_FragColor = vec4(color, fade);
}`,
    }),
  );

  const cover = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
  );
  cover.renderOrder = -11;

  const z = -0.64;
  const size = 1.12;
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: { fade },
      transparent: true,
      depthWrite: false,
      vertexShader: 'varying vec2 vPoint; void main() { vPoint = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
uniform float fade;
varying vec2 vPoint;
void main() {
  float r = length(vPoint) * ${size.toFixed(3)};
  gl_FragColor = vec4(0.09, 0.02, 0.05, 0.72 * fade * (1.0 - smoothstep(0.98, 1.045, r)));
}`,
    }),
  );
  shadow.position.set(toX(OVAL.x + 2) * shrink(z), toY(OVAL.y + 9) * shrink(z), z);
  shadow.rotation.z = tilt;
  shadow.scale.set((OVAL.a / 100) * size * shrink(z), (OVAL.b / 100) * size * shrink(z), 1);
  shadow.renderOrder = -5;

  const root = new THREE.Group();
  root.add(shadow, cover, plate);
  return {
    root,
    update(t) {
      fade.value = fadeAt(t);
      plate.material.transparent = fade.value < 1;
      cover.renderOrder = fade.value < 1 ? -9 : -11;
    },
  };
}
