import * as THREE from 'three';
import { ARENA, cameraAt, confettiAt, darkAt, glow, lightAt } from './final-four-time.js';
import { burstPose } from './round-pose.js';
import { createArenaSign } from './round-3-signs.js';
import { flash } from './round-sign.js';
import { DISTANCE, createStage, placeSign } from './round-stage.js';
import { withoutDarkStart } from './show-cut.js';

const darkNow = withoutDarkStart(darkAt);

const FLOOR = -4.4;
const DEEP = -6;
const SPOTS = [-6.3, -2.15, 2.15, 6.3];
const MIDDLE = 0.62;

const chance = (seed) => {
  const v = Math.sin(seed * 63.7 + 9.1) * 43758.5453;
  return v - Math.floor(v);
};

const mix = (a, b, k) => a + (b - a) * k;

function createHall(on) {
  const root = new THREE.Group();
  const shared = 'float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }';
  const vertexShader = 'varying vec3 vAt; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 70).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { on },
    vertexShader,
    fragmentShader: `
varying vec3 vAt;
uniform vec4 on;
${shared}
void main() {
  vec2 p = vAt.xz - vec2(0.0, ${DEEP.toFixed(1)});
  float r = length(p);
  vec3 color = vec3(0.035, 0.026, 0.018) + vec3(0.1, 0.07, 0.025) * exp(-r * 0.09);
  float ring = 0.0;
  for (int i = 1; i < 5; i++) {
    float d = abs(r - float(i) * 4.6);
    ring += exp(-d * 9.0) * 0.4 + (1.0 - smoothstep(0.03, 0.05 + fwidth(r), d)) * 0.5;
  }
  color += vec3(0.75, 0.5, 0.16) * ring * exp(-r * 0.05);
  float at[4] = float[4](${SPOTS.map((x) => x.toFixed(2)).join(', ')});
  for (int i = 0; i < 4; i++) {
    vec2 q = (p - vec2(at[i], 0.0)) / vec2(1.0, 0.75);
    float d = length(q);
    color += vec3(1.0, 0.85, 0.55) * on[i] * (exp(-d * d * 0.32) * 0.5);
  }
  gl_FragColor = vec4(color + (hash(gl_FragCoord.xy) - 0.5) / 200.0, 1.0);
}`,
  }));
  floor.position.set(0, FLOOR, -10);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(130, 50), new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader: `
varying vec3 vAt;
${shared}
void main() {
  float up = (vAt.y - ${FLOOR.toFixed(1)}) / 24.0;
  vec3 color = mix(vec3(0.17, 0.115, 0.04), vec3(0.02, 0.016, 0.03), smoothstep(0.0, 0.7, up));
  float bow = vAt.y - vAt.x * vAt.x * 0.006;
  vec2 g = vec2(vAt.x / 1.5, bow / 1.7);
  vec2 cell = floor(g);
  vec2 q = fract(g) - 0.5 - 0.3 * (vec2(hash(cell), hash(cell + 5.0)) - 0.5);
  float dot2 = smoothstep(0.24, 0.12, length(q * vec2(1.5, 1.7) * 0.62)) * step(0.35, hash(cell + 9.0));
  color += vec3(0.95, 0.68, 0.28) * dot2 * (0.05 + 0.26 * hash(cell + 13.0)) * smoothstep(0.02, 0.1, up) * (1.0 - smoothstep(0.35, 0.85, up));
  gl_FragColor = vec4(color + (hash(gl_FragCoord.xy) - 0.5) / 200.0, 1.0);
}`,
  }));
  wall.position.set(0, FLOOR + 25, -32);
  root.add(wall, floor);
  return root;
}

function createPerson(on, order) {
  const root = new THREE.Group();
  const shade = (body) => new THREE.ShaderMaterial({
    uniforms: { on },
    vertexShader: 'varying vec3 vSide; varying vec3 vEye; varying vec3 vAt; void main() { vAt = position; vSide = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vEye = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform vec4 on; varying vec3 vSide; varying vec3 vEye; varying vec3 vAt; void main() { float light = on[${order}]; vec3 n = normalize(vSide); float edge = 1.0 - max(dot(n, normalize(vEye)), 0.0); ${body} }`,
  });
  const figure = shade('vec3 color = vec3(0.012, 0.01, 0.014) + vec3(1.0, 0.8, 0.45) * light * (pow(edge, 2.6) * 0.9 + 0.55 * pow(max(n.y, 0.0), 3.0)); gl_FragColor = vec4(color, 1.0);');
  const stand = shade('vec3 color = mix(vec3(0.1, 0.07, 0.03), vec3(0.85, 0.6, 0.2), light * (0.35 + 0.65 * max(n.y, 0.0))) * (0.5 + 0.5 * max(dot(n, normalize(vEye)), 0.0)); gl_FragColor = vec4(color, 1.0);');
  const body = new THREE.Mesh(
    new THREE.LatheGeometry([[0, 0], [0.56, 0], [0.6, 0.35], [0.66, 0.85], [0.72, 1.15], [0.66, 1.36], [0.42, 1.52], [0.2, 1.6], [0.18, 1.74], [0, 1.76]].map(([x, y]) => new THREE.Vector2(x, y)), 36),
    figure,
  );
  body.scale.z = 0.62;
  body.position.y = 0.95;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.4, 32, 24), figure);
  head.scale.set(0.9, 1.12, 0.95);
  head.position.y = 3.02;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.15, 0.95, 48), stand);
  base.position.y = 0.475;
  root.add(base, body, head);
  root.position.set(SPOTS[order], FLOOR, DEEP);
  return root;
}

function createBeam() {
  const from = { value: new THREE.Vector3() };
  const to = { value: new THREE.Vector3() };
  const wide = { value: 1.4 };
  const light = { value: 0 };
  const geometry = new THREE.PlaneGeometry(2, 1, 1, 12).translate(0, 0.5, 0);
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms: { from, to, wide, light },
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    vertexShader: `
uniform vec3 from;
uniform vec3 to;
uniform float wide;
varying vec2 vAt;
void main() {
  vAt = position.xy;
  vec3 along = to - from;
  vec3 across = normalize(vec3(-along.y, along.x, 0.0));
  vec3 p = mix(from, to, position.y) + across * position.x * mix(0.25, wide, position.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`,
    fragmentShader: `
uniform float light;
varying vec2 vAt;
void main() {
  float soft = pow(max(0.0, 1.0 - vAt.x * vAt.x), 1.8);
  float end = 1.0 - smoothstep(0.82, 1.0, vAt.y);
  gl_FragColor = vec4(vec3(1.0, 0.86, 0.6) * soft * end * mix(0.8, 0.42, vAt.y) * light, 1.0);
}`,
  }));
  mesh.frustumCulled = false;
  return { mesh, from: from.value, to: to.value, wide, light };
}

function createConfetti(count = 190) {
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.2, 0.32), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), count);
  const colors = ['#ffcf4a', '#fff2c9', '#3f63e0', '#d89a1c'].map((c) => new THREE.Color().setStyle(c, THREE.LinearSRGBColorSpace));
  for (let i = 0; i < count; i++) mesh.setColorAt(i, colors[i % colors.length]);
  mesh.frustumCulled = false;
  const at = new THREE.Object3D();
  return {
    mesh,
    update(since) {
      mesh.visible = since > 0;
      if (!mesh.visible) return;
      for (let i = 0; i < count; i++) {
        const speed = 1.5 + 1.3 * chance(i + 200);
        const span = 24;
        const fallen = since * speed - chance(i + 300) * 5;
        const down = fallen < 0 ? 0 : fallen % span;
        at.position.set((chance(i) - 0.5) * 24 + 0.5 * Math.sin(since * 1.3 + i), 9 - down, -2.8 - 7 * chance(i + 100));
        at.rotation.set(since * (1 + 2 * chance(i + 400)) + i, since * 1.4 + i * 2, i);
        at.scale.setScalar(fallen < 0 ? 0.0001 : 1);
        at.updateMatrix();
        mesh.setMatrixAt(i, at.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

export function createArenaScene(canvas) {
  const on = { value: new THREE.Vector4() };
  const sign = createArenaSign();
  const beams = SPOTS.map(createBeam);
  const confetti = createConfetti();

  const stage = createStage(canvas, {
    clear: [0.03, 0.024, 0.03],
    warmTo: ARENA.flip.to + 2,
    dark: darkNow,
    render(t) {
      const { ahead, x, y } = cameraAt(t);
      stage.camera.position.set(x, y, DISTANCE + ahead);
      stage.camera.rotation.set(-y * 0.05, x * 0.055, 0, 'YXZ');
      const lamp = glow(t);
      beams.forEach((beam, i) => {
        const now = lightAt(i, t);
        const spread = SPOTS[i];
        beam.from.set(spread * 1.25, 13, DEEP - 0.6);
        const fanX = spread * 1.55 + now.sway * 1.1;
        beam.to.set(mix(mix(spread, 0, now.meet), fanX, now.fan), mix(mix(FLOOR + 0.4, MIDDLE - 1.6, now.meet), FLOOR - 0.5, now.fan), DEEP - 0.6);
        beam.wide.value = mix(1.7, 2.6, now.meet);
        beam.light.value = now.on * (1 + 0.5 * lamp) * mix(1, 0.75, now.fan);
        on.value.setComponent(i, now.on * mix(1, 0.6, Math.max(now.meet, now.fan)));
      });
      flash.value = lamp * 0.3;
      placeSign(sign.root, burstPose(ARENA, t), MIDDLE);
      sign.update(t);
      confetti.update(confettiAt(t));
    },
  });
  stage.scene.add(createHall(on), ...SPOTS.map((_, i) => createPerson(on, i)), ...beams.map((b) => b.mesh), confetti.mesh, sign.root);
  return stage.controls;
}
