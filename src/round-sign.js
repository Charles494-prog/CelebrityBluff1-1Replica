import * as THREE from 'three';
import { HEAVY, PLAIN } from './round-letters.js';

export const OVAL = { a: 5.553, b: 2.267, rim: 0.125, deep: 0.3, x: 0, y: 0.225 };

export const vertexShader = `
varying vec3 vPlace;
varying vec3 vTurned;
varying vec3 vEye;
void main() {
  vPlace = position;
  vTurned = normalMatrix * normal;
  vec4 eye = modelViewMatrix * vec4(position, 1.0);
  vEye = -eye.xyz;
  gl_Position = projectionMatrix * eye;
}`;

export const flash = { value: 0 };

export const LIT = `
uniform float flash;
varying vec3 vPlace;
varying vec3 vTurned;
varying vec3 vEye;
vec3 lit(vec3 color, float gloss) {
  vec3 n = normalize(vTurned);
  vec3 lamp = normalize(vec3(-0.35, 0.6, 0.8));
  float s = pow(max(dot(n, normalize(lamp + normalize(vEye))), 0.0), 36.0);
  float rimmed = 1.0 - abs(dot(n, normalize(vEye)));
  vec3 spark = vec3(0.5, 0.65, 1.0) * flash * (0.12 + 0.45 * rimmed);
  return color * (1.0 + 0.8 * (max(dot(n, lamp), 0.0) - lamp.z) + 0.35 * flash) + s * gloss + spark;
}`;

export const skin = (color, gloss) =>
  new THREE.ShaderMaterial({
    uniforms: { flash, color: { value: new THREE.Color().setStyle(color, THREE.LinearSRGBColorSpace) }, gloss: { value: gloss } },
    vertexShader,
    fragmentShader: `${LIT}
uniform vec3 color;
uniform float gloss;
void main() { gl_FragColor = vec4(lit(color, gloss), 1.0); }`,
  });

export function rim(material = skin('#910000', 0.35), wide = OVAL.rim) {
  const { a, b, deep } = OVAL;
  const around = 220;
  const across = 40;
  const place = [];
  const normal = [];
  const index = [];
  const bend = (v) => Math.sign(v) * Math.abs(v) ** 0.55;
  for (let i = 0; i <= around; i++) {
    const at = (i / around) * 2 * Math.PI;
    const [c, s] = [Math.cos(at), Math.sin(at)];
    const long = Math.hypot(c / a, s / b);
    const [nx, ny] = [c / a / long, s / b / long];
    for (let j = 0; j <= across; j++) {
      const turn = (j / across) * 2 * Math.PI;
      const [out, up] = [bend(Math.cos(turn)) * wide, bend(Math.sin(turn)) * (deep + 0.07)];
      const [no, nu] = [Math.abs(Math.cos(turn)) ** 1.6 * Math.sign(Math.cos(turn)), Math.abs(Math.sin(turn)) ** 1.6 * Math.sign(Math.sin(turn))];
      const size = Math.hypot(no, nu);
      place.push(a * c + nx * out, b * s + ny * out, up);
      normal.push((nx * no) / size, (ny * no) / size, nu / size);
      if (i < around && j < across) {
        const k = i * (across + 1) + j;
        index.push(k, k + across + 1, k + 1, k + 1, k + across + 1, k + across + 2);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(place, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setIndex(index);
  return new THREE.Mesh(geometry, material);
}

const blue = new THREE.ShaderMaterial({
  uniforms: { flash },
  vertexShader,
  fragmentShader: `${LIT}
void main() {
  vec2 p = vPlace.xy / vec2(${OVAL.a.toFixed(3)}, ${OVAL.b.toFixed(3)});
  float r = length(p);
  float edge = smoothstep(0.86, 0.985, r);
  vec3 color = lit(vec3(0.004, 0.247, 0.863), 0.05);
  color *= 1.0 + edge * 0.45 * dot(normalize(p + 1e-4), normalize(vec2(-0.3, 1.0)));
  color *= 1.0 - 0.35 * smoothstep(0.965, 0.995, r);
  gl_FragColor = vec4(color, 1.0);
}`,
});

export function face(material = blue) {
  const shape = new THREE.Shape();
  shape.absellipse(0, 0, OVAL.a, OVAL.b, 0, Math.PI * 2);
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape, 160), material);
  mesh.position.z = OVAL.deep;
  return mesh;
}

export function draw(path, commands, map) {
  for (const [kind, ...v] of commands) {
    const n = v.flatMap((_, i) => (i % 2 ? [] : map(v[i], v[i + 1])));
    if (kind === 'M') path.moveTo(...n);
    if (kind === 'L') path.lineTo(...n);
    if (kind === 'Q') path.quadraticCurveTo(...n);
  }
}

function shadowOf(letters) {
  const [wide, tall, scale] = [9.7, 2.2, 80];
  const canvas = document.createElement('canvas');
  canvas.width = wide * scale;
  canvas.height = tall * scale;
  const ctx = canvas.getContext('2d');
  ctx.shadowColor = '#000';
  ctx.shadowBlur = 11;
  ctx.shadowOffsetX = 3000;
  ctx.lineWidth = 8;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (const { path, map } of letters) {
    draw(ctx, path, (x, y) => {
      const [a, b] = map(x, y);
      return [(a + wide / 2) * scale - 3000, (tall / 2 - b) * scale];
    });
  }
  ctx.fill();
  ctx.stroke();
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(wide, tall),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, opacity: 0.76, depthWrite: false }),
  );
  mesh.position.set(-0.02, -0.15, OVAL.deep + 0.012);
  return mesh;
}

export function words(text, { set, size, wide, narrow = 1, space = 0.3, fill, line }) {
  const step = (letter) => (letter === ' ' ? space : set[letter].wide * narrow) * size;
  const natural = [...text].reduce((sum, letter) => sum + step(letter), 0);
  const gap = (wide - natural) / (text.length - 1);
  const letters = [];
  let pen = -wide / 2;
  for (const letter of text) {
    const from = pen;
    pen += step(letter) + gap;
    if (letter !== ' ') letters.push({ path: set[letter].path, map: (x, y) => [from + x * narrow * size, (y - 0.5) * size] });
  }
  const root = new THREE.Group();
  const [outside, inside] = [skin(line, 0.25), skin(fill, 0.22)];
  for (const { path, map } of letters) {
    const shapePath = new THREE.ShapePath();
    draw(shapePath, path, map);
    const shapes = shapePath.toShapes();
    const layer = (material, from, depth, grow, bevel) => {
      const geometry = new THREE.ExtrudeGeometry(shapes, { depth, curveSegments: 12, bevelEnabled: true, bevelThickness: bevel, bevelSize: grow, bevelOffset: 0, bevelSegments: 4 });
      geometry.translate(0, 0, OVAL.deep + from);
      root.add(new THREE.Mesh(geometry, material));
    };
    layer(outside, 0.04, 0.2, 0.055, 0.035);
    layer(inside, 0.25, 0.035, 0.004, 0.025);
  }
  root.add(shadowOf(letters));
  return root;
}

export function createSign() {
  const front = new THREE.Group();
  front.add(face(), words('ROUND 1', { set: PLAIN, size: 1.28, wide: 7, narrow: 1, space: 0.5, fill: '#f2f2f2', line: '#c00000' }));
  const back = new THREE.Group();
  back.add(face(), words('FACT OR BLUFF', { set: HEAVY, size: 1.02, wide: 9.3, narrow: 0.8, space: 0.42, fill: '#ffc000', line: '#ffffff' }));
  back.rotation.x = Math.PI;
  const root = new THREE.Group();
  root.add(rim(), front, back);
  return root;
}
