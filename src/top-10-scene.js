import * as THREE from 'three';
import { HEAVY } from './round-letters.js';
import { burstPose } from './round-pose.js';
import { createTowerSign } from './round-3-signs.js';
import { draw, flash } from './round-sign.js';
import { createStage, placeSign } from './round-stage.js';
import { TOWER, darkAt, fireworkAt, glow, heightAt, heightOf, numberAt } from './top-10-time.js';
import { withoutDarkStart } from './show-cut.js';

const darkNow = withoutDarkStart(darkAt);

const FRONT = -7;
const ROOF = heightOf(1) + 5.5;
const COLORS = [[1, 0.35, 0.75], [0.3, 0.9, 1], [1, 0.8, 0.3], [0.65, 0.5, 1]];
const PLACES = [[-6.5, 4, -10], [7, 3.4, -12], [0.5, 6, -13], [-9.5, -0.5, -12], [9.6, 0.3, -11], [-3.6, 5.2, -14], [4.4, 5.4, -10], [-8, 1.8, -15]];

const chance = (seed) => {
  const v = Math.sin(seed * 78.23 + 5.7) * 43758.5453;
  return v - Math.floor(v);
};

const HASH = 'float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }';

function createSky() {
  const geometry = new THREE.SphereGeometry(180, 40, 30);
  return new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: 'varying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
varying vec3 vAt;
${HASH}
void main() {
  vec3 d = normalize(vAt);
  float up = d.y;
  vec3 color = mix(vec3(0.42, 0.12, 0.55), vec3(0.09, 0.03, 0.26), smoothstep(-0.25, 0.3, up));
  color = mix(color, vec3(0.03, 0.015, 0.12), smoothstep(0.25, 0.8, up));
  vec2 g = vec2(atan(d.x, -d.z) * 34.0, up * 34.0);
  vec2 cell = floor(g);
  vec2 spot = fract(g) - 0.5 - 0.35 * (vec2(hash(cell), hash(cell + 7.0)) - 0.5);
  float star = smoothstep(0.09, 0.02, length(spot)) * step(0.72, hash(cell + 3.0)) * smoothstep(-0.05, 0.12, up);
  color += star * (0.35 + 0.6 * hash(cell + 11.0));
  gl_FragColor = vec4(color + (hash(gl_FragCoord.xy) - 0.5) / 200.0, 1.0);
}`,
    }),
  );
}

function createCity() {
  const count = 110;
  const box = new THREE.BoxGeometry(1, 1, 1);
  const city = new THREE.InstancedMesh(
    box,
    new THREE.ShaderMaterial({
      vertexShader: `
varying vec3 vWorld;
varying vec3 vSide;
varying float vSeed;
varying float vTop;
void main() {
  vec4 world = instanceMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vSide = normal;
  vSeed = instanceMatrix[3][0] * 1.7 + instanceMatrix[3][2];
  vTop = instanceMatrix[3][1] + instanceMatrix[1][1] * 0.5 - world.y;
  gl_Position = projectionMatrix * modelViewMatrix * world;
}`,
      fragmentShader: `
varying vec3 vWorld;
varying vec3 vSide;
varying float vSeed;
varying float vTop;
${HASH}
void main() {
  float far = smoothstep(-15.0, -75.0, vWorld.z);
  vec2 g = vec2((abs(vSide.x) > 0.5 ? vWorld.z : vWorld.x) / 0.9, vWorld.y / 1.3);
  vec2 cell = floor(g);
  vec2 q = fract(g);
  float pane = step(0.22, q.x) * step(q.x, 0.78) * step(0.25, q.y) * step(q.y, 0.75);
  float on = step(0.6, hash(cell + floor(vSeed)));
  float blur = clamp(fwidth(g.x) * 1.6, 0.0, 1.0);
  vec3 lamp = mix(vec3(1.0, 0.72, 0.4), vec3(0.45, 0.8, 1.0), step(0.5, hash(vec2(floor(vSeed), 2.0))));
  vec3 color = mix(vec3(0.055, 0.03, 0.15), vec3(0.09, 0.045, 0.22), abs(vSide.x));
  if (abs(vSide.y) < 0.5) color += lamp * mix(pane * on, 0.12, blur) * 0.65;
  color += vec3(0.75, 0.2, 0.95) * exp(-vTop * 3.0) * 0.7;
  color = mix(color, vec3(0.28, 0.09, 0.42), far * 0.8);
  gl_FragColor = vec4(color, 1.0);
}`,
    }),
    count,
  );
  const place = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const deep = -13 - 62 * chance(i);
    const side = i % 2 ? 1 : -1;
    const near = 10 + (i % 5 === 0 ? 0 : 3);
    const x = i > 85 ? (chance(i + 40) - 0.5) * 70 : side * (near + chance(i + 40) * (14 - deep * 0.6));
    const z = i > 85 ? -48 - 30 * chance(i) : deep;
    const high = 18 + 50 * chance(i + 80) ** 0.8 + (z < -40 ? 6 : 0);
    const wide = 4 + 4 * chance(i + 120);
    place.makeScale(wide, high + 20, 4 + 4 * chance(i + 160));
    place.setPosition(x, (high - 20) / 2, z);
    city.setMatrixAt(i, place);
  }
  city.frustumCulled = false;
  return city;
}

function createTower() {
  const root = new THREE.Group();
  const walls = new THREE.ShaderMaterial({
    vertexShader: 'varying vec3 vWorld; varying vec3 vSide; varying vec3 vIn; void main() { vIn = position; vSide = normal; vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `
varying vec3 vWorld;
varying vec3 vSide;
varying vec3 vIn;
${HASH}
void main() {
  float storey = vWorld.y / ${TOWER.floor.toFixed(1)} + 0.5;
  float near = min(fract(storey), 1.0 - fract(storey)) * ${TOWER.floor.toFixed(1)};
  vec3 color = mix(vec3(0.1, 0.045, 0.26), vec3(0.16, 0.07, 0.38), fract(storey));
  float ribs = smoothstep(0.42, 0.46, abs(fract(vWorld.x / 1.4 + 0.5) - 0.5));
  color *= 1.0 - 0.3 * ribs;
  vec3 neon = mix(vec3(0.15, 0.85, 1.0), vec3(1.0, 0.25, 0.8), step(0.5, fract(floor(storey) * 0.5)));
  color += neon * (exp(-near * 9.0) * 1.0 + exp(-near * 1.6) * 0.2);
  float edge = 5.0 - abs(vWorld.x);
  if (abs(vSide.z) > 0.5 && vWorld.y < ${ROOF.toFixed(1)}) color += vec3(0.6, 0.3, 1.0) * exp(-max(edge, 0.0) * 5.0);
  if (abs(vSide.y) > 0.5) color = vec3(0.2, 0.08, 0.42);
  gl_FragColor = vec4(color, 1.0);
}`,
  });
  const block = (wide, low, high) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(wide, high - low, wide), walls);
    mesh.position.set(0, (low + high) / 2, FRONT - 5);
    root.add(mesh);
  };
  block(10, -30, ROOF);
  block(6.5, ROOF, ROOF + 1.6);
  block(3, ROOF + 1.6, ROOF + 2.8);
  return root;
}

function createNumbers() {
  return Array.from({ length: 10 }, (_, i) => {
    const number = 10 - i;
    const on = { value: 0 };
    const root = new THREE.Group();
    const layer = (front, depth, grow, z) => {
      const text = String(number);
      const gap = 0.02;
      const total = [...text].reduce((sum, c) => sum + HEAVY[c].wide + gap, 0);
      let pen = -total / 2;
      for (const c of text) {
        const from = pen;
        pen += HEAVY[c].wide + gap;
        const path = new THREE.ShapePath();
        draw(path, HEAVY[c].path, (x, y) => [(from + x) * 4.3, (y - 0.5) * 4.3]);
        const geometry = new THREE.ExtrudeGeometry(path.toShapes(), { depth, curveSegments: 10, bevelEnabled: true, bevelThickness: 0.05, bevelSize: grow, bevelSegments: 2 });
        geometry.translate(0, 0, z);
        root.add(new THREE.Mesh(geometry, new THREE.ShaderMaterial({
          uniforms: { on },
          vertexShader: 'varying vec3 vSide; varying vec3 vAt; void main() { vSide = normal; vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader: `
uniform float on;
varying vec3 vSide;
varying vec3 vAt;
void main() {
  float face = smoothstep(0.4, 0.9, vSide.z);
  vec3 lit = ${front ? 'mix(vec3(1.0, 0.62, 0.9), vec3(1.0), smoothstep(-2.2, 0.6, vAt.y))' : 'mix(vec3(0.62, 0.05, 0.5), vec3(1.0, 0.18, 0.72), face)'};
  vec3 off = ${front ? 'vec3(0.17, 0.09, 0.34)' : 'vec3(0.09, 0.04, 0.2)'} * (0.7 + 0.3 * face);
  gl_FragColor = vec4(mix(off, lit * (0.72 + 0.28 * face), on), 1.0);
}`,
        })));
      }
    };
    layer(false, 0.5, 0.16, 0.05);
    layer(true, 0.08, 0.02, 0.62);
    const halo = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 9),
      new THREE.ShaderMaterial({
        uniforms: { on },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: 'varying vec2 vAt; void main() { vAt = uv - 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform float on; varying vec2 vAt; void main() { float r = length(vAt) * 2.0; gl_FragColor = vec4(vec3(1.0, 0.2, 0.75) * pow(max(0.0, 1.0 - r), 2.0) * 0.75 * on, 0.0); }',
      }),
    );
    halo.position.z = 0.04;
    root.add(halo);
    root.position.set(0, heightOf(number), FRONT);
    return { number, root, on };
  });
}

export function createFirework(pixels, seed, count = 90) {
  const since = { value: -1 };
  const color = { value: new THREE.Vector3(1, 1, 1) };
  const place = [];
  for (let i = 0; i < count; i++) {
    const up = 1 - (2 * (i + 0.5)) / count;
    const around = i * 2.39996 + seed;
    const flat = Math.sqrt(1 - up * up);
    const far = 2.6 * (0.75 + 0.35 * chance(i + seed * 50));
    place.push(Math.cos(around) * flat * far, up * far, Math.sin(around) * flat * far);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(place, 3));
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms: { since, color, pixels },
    transparent: true,
    depthWrite: false,
    vertexShader: `
uniform float since;
uniform float pixels;
varying float vLeft;
void main() {
  float go = 1.0 - exp(-since * 2.4);
  vec3 p = position * go - vec3(0.0, 0.5 * since * since, 0.0);
  vLeft = smoothstep(0.0, 0.12, since) * (1.0 - smoothstep(0.5, 1.9, since));
  vec4 eye = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * eye;
  gl_PointSize = pixels * 0.24 / -eye.z;
}`,
    fragmentShader: `
uniform vec3 color;
varying float vLeft;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  if (r > 1.0) discard;
  gl_FragColor = vec4(mix(color, vec3(1.0), 0.75 * (1.0 - smoothstep(0.0, 0.5, r))), (1.0 - r * r) * vLeft);
}`,
  }));
  points.frustumCulled = false;
  return { points, since, color };
}

export function createTowerScene(canvas) {
  const sky = createSky();
  const numbers = createNumbers();
  const sign = createTowerSign();
  const middle = TOWER.climb.high + 0.25;
  let fires = [];

  const stage = createStage(canvas, {
    clear: [0.09, 0.03, 0.24],
    warmTo: TOWER.flip.to + 1,
    dark: darkNow,
    render(t) {
      const y = heightAt(t);
      const rising = 1 - Math.min(1, Math.max(0, (t - TOWER.climb.to + 1.6) / 1.6));
      const way = rising * rising * (3 - 2 * rising);
      const calm = 1 - way;
      stage.camera.position.set(way * 5.2 * Math.sin(t * 0.95 - 0.4) + calm * 0.35 * Math.sin(t * 0.7), y, 17);
      stage.camera.rotation.set(way * 0.07, stage.camera.position.x * 0.04, way * 0.05 * Math.sin(t * 1.3), 'YXZ');
      sky.position.copy(stage.camera.position);
      for (const { number, root, on } of numbers) {
        const now = numberAt(number, t);
        on.value = now.on;
        root.scale.setScalar(now.size);
        root.visible = Math.abs(root.position.y - y) < 40;
      }
      flash.value = glow(t) * 0.3;
      placeSign(sign.root, burstPose(TOWER, t), middle);
      sign.update(t);
      fires.forEach((fire, i) => {
        const { since, round } = fireworkAt(i, t);
        fire.points.visible = since >= 0 && since < 1.9;
        fire.since.value = since;
        const [x, up, z] = PLACES[(i + round * 3) % PLACES.length];
        fire.points.position.set(x, middle + up, z);
        fire.color.value.set(...COLORS[(i + round) % COLORS.length]);
      });
    },
  });
  fires = Array.from({ length: TOWER.shows - 1 }, (_, i) => createFirework(stage.pixels, i + 1));
  stage.scene.add(sky, createCity(), createTower(), ...numbers.map((n) => n.root), ...fires.map((f) => f.points), sign.root);
  sky.renderOrder = -10;
  return stage.controls;
}
