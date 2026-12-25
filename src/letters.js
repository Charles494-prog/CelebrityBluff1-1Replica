import * as THREE from 'three';
import { LETTERS } from './shapes.js';
import { flightAt } from './timeline.js';
import { GLEAM, RELIGHT, gleam, settle, shrink, toX, toY } from './space.js';

function trace(path, commands, mapX, mapY) {
  for (const [kind, ...v] of commands) {
    const n = v.map((value, i) => (i % 2 ? mapY(value) : mapX(value)));
    if (kind === 'M') path.moveTo(...n);
    if (kind === 'L') path.lineTo(...n);
    if (kind === 'C') path.bezierCurveTo(...n);
  }
  path.closePath();
}

function toShape(letter) {
  const shape = new THREE.Shape();
  trace(shape, letter.outline, toX, toY);
  for (const hole of letter.holes) {
    const path = new THREE.Path();
    trace(path, hole, toX, toY);
    shape.holes.push(path);
  }
  return shape;
}

function solid(shape, step, { back, depth, grow, near = [0, 0], far = near }) {
  const bevel = 0.015;
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth, curveSegments: 18, bevelEnabled: true, bevelThickness: bevel, bevelSize: grow, bevelSegments: 2,
  });
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const p = Math.min(1, Math.max(0, position.getZ(i) / depth));
    position.setX(i, position.getX(i) + (far[0] + (near[0] - far[0]) * p) / 100);
    position.setY(i, position.getY(i) - (far[1] + (near[1] - far[1]) * p) / 100);
    position.setZ(i, position.getZ(i) + back + step);
  }
  geometry.computeVertexNormals();
  geometry.setAttribute('place', new THREE.BufferAttribute(position.array.slice(), 3));
  return settle(geometry);
}

const vertexShader = `
attribute vec3 place;
varying vec3 vPlace;
varying vec3 vFlat;
varying vec3 vTurned;
void main() {
  vPlace = place;
  vFlat = normal;
  vTurned = normalMatrix * normal;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const plain = (color, shade) =>
  new THREE.ShaderMaterial({
    uniforms: { ...gleam, color: { value: new THREE.Vector3(...color) }, shade: { value: shade } },
    vertexShader,
    fragmentShader: `
uniform vec3 color;
uniform float shade;
varying vec3 vPlace;
varying vec3 vFlat;
varying vec3 vTurned;
${RELIGHT}
${GLEAM}
void main() {
  vec3 n = normalize(vFlat);
  float lit = relight(normalize(vTurned), n);
  gl_FragColor = vec4(gleam(color * (1.0 + shade * (dot(n, vec3(0.45, 0.35, 0.3)) - 0.1) + 0.6 * lit), vPlace.xy), 1.0);
}`,
  });

function faceMaterial(box) {
  return new THREE.ShaderMaterial({
    uniforms: { ...gleam, box: { value: new THREE.Vector4(box.min.x, box.min.y, box.max.x - box.min.x, box.max.y - box.min.y) } },
    vertexShader,
    fragmentShader: `
uniform vec4 box;
varying vec3 vPlace;
varying vec3 vFlat;
varying vec3 vTurned;
${RELIGHT}
${GLEAM}
void main() {
  vec2 p = (vPlace.xy - box.xy) / box.zw;
  float slant = p.x - (p.y - 0.5) * 0.28;
  float left = 1.0 - smoothstep(0.02, 0.42, slant);
  float low = 1.0 - smoothstep(0.02, 0.45, p.y);
  float right = smoothstep(0.7, 1.05, slant) * 0.35;
  vec3 color = vec3(1.0, 0.996, 1.0);
  color = mix(color, vec3(0.905, 0.86, 0.985), left * 0.75 * (1.0 - 0.6 * smoothstep(0.75, 1.0, p.y)));
  color = mix(color, vec3(0.938, 0.835, 0.982), low * 0.92);
  color = mix(color, vec3(0.94, 0.9, 0.99), right * (1.0 - low));
  vec3 n = normalize(vFlat);
  float rim = 1.0 - smoothstep(0.75, 0.98, n.z);
  color = mix(color, vec3(1.0, 0.95, 1.0), rim * 0.85);
  gl_FragColor = vec4(gleam(color * (1.0 + 0.4 * relight(normalize(vTurned), n)), vPlace.xy), 1.0);
}`,
  });
}

function shadowOf(letter) {
  const values = letter.outline.flatMap((c) => c.slice(1));
  const xs = values.filter((_, i) => i % 2 === 0);
  const ys = values.filter((_, i) => i % 2 === 1);
  const pad = 40;
  const area = { x: Math.min(...xs) - pad, y: Math.min(...ys) - pad };
  area.w = Math.max(...xs) + pad - area.x;
  area.h = Math.max(...ys) + pad - area.y;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(area.w / 2);
  canvas.height = Math.ceil(area.h / 2);
  const ctx = canvas.getContext('2d');
  ctx.shadowColor = 'rgba(50,8,10,0.97)';
  ctx.shadowBlur = 5;
  ctx.shadowOffsetX = 2000;
  ctx.beginPath();
  trace(ctx, letter.outline, (x) => (x - area.x) / 2 - 2000, (y) => (y - area.y) / 2);
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.stroke();
  const z = 0.085;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry((area.w / 100) * shrink(z), (area.h / 100) * shrink(z)),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false }),
  );
  const [dx, dy] = letter.layers.shadow;
  mesh.position.set(toX(area.x + area.w / 2 + dx) * shrink(z), toY(area.y + area.h / 2 + dy) * shrink(z), z);
  mesh.renderOrder = 2;
  return mesh;
}

export function createLetters() {
  const root = new THREE.Group();
  const maroon = plain([0.225, 0.026, 0.036], 0.55);
  const gray = plain([0.61, 0.6, 0.585], 0.25);
  const reds = LETTERS.map(() => plain([0.945, 0.03, 0.05], 0.1));

  const items = LETTERS.map((letter, order) => {
    const shape = toShape(letter);
    const step = order * 0.07;
    const { body, gray: grayShift, red: redShift } = letter.layers;
    const front = new THREE.Group();
    const face = solid(shape, step, { back: 0.565, depth: 0.02, grow: 0.012 });
    face.computeBoundingBox();
    front.add(
      new THREE.Mesh(face, faceMaterial(face.boundingBox)),
      new THREE.Mesh(solid(shape, step, { back: 0.29, depth: 0.24, grow: 0.055, far: body }), maroon),
      new THREE.Mesh(solid(shape, 0, { back: 0.21, depth: 0.05, grow: 0.045, near: body, far: grayShift }), gray),
    );
    const back = new THREE.Mesh(solid(shape, 0, { back: 0.12, depth: 0.05, grow: 0.045, near: grayShift, far: redShift }), reds[order]);
    back.renderOrder = -1;
    const shadow = shadowOf(letter);
    root.add(front, back, shadow);
    return { front, back, shadow, center: face.boundingBox.getCenter(new THREE.Vector3()) };
  });

  return {
    root,
    update(t) {
      items.forEach(({ front, back, shadow, center }, i) => {
        const { size, away, landed, start } = flightAt(i, t);
        const ahead = flightAt(i, t + 0.04).away;
        const fly = (part, side, far) =>
          part.position
            .set(start[0] - side - center.x, start[1] - side - center.y, start[2] - center.z)
            .multiplyScalar(far)
            .addScaledVector(center, 1 - size);
        front.visible = back.visible = size > 0;
        front.scale.setScalar(size || 1);
        back.scale.setScalar(size || 1);
        shadow.visible = landed > 0;
        shadow.material.opacity = landed;
        fly(front, 0, away);
        fly(back, 0.6, Math.max(ahead, away * 0.62));
        back.material.depthWrite = ahead === 0;
      });
    },
  };
}
