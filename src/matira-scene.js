import * as THREE from 'three';
import { createConfetti } from './confetti.js';
import { CROWD, PEOPLE, cameraAt, confettiAt, darkAt, glow, personAt } from './matira-time.js';
import { createCrowdSign } from './round-3-signs.js';
import { HEAVY } from './round-letters.js';
import { burstPose } from './round-pose.js';
import { draw, flash } from './round-sign.js';
import { DISTANCE, createStage, placeSign } from './round-stage.js';
import { withoutDarkStart } from './show-cut.js';
import { smooth } from './timeline.js';

const darkNow = withoutDarkStart(darkAt);
const FLOOR = -4.4;
const FRONT = -5;
const APART = 2.5;
const SIZE = 0.92;
const MIDDLE = 1.2;
const SHIRTS = ['#f3b51d', '#e86a2c', '#e9e4d4', '#35b6c9', '#e0569a', '#8f7be8'];
const SKINS = ['#8a5433', '#a86c43', '#c08657', '#6f4229'];
const plain = (color) => new THREE.Color().setStyle(color, THREE.LinearSRGBColorSpace);

function createHall() {
  const root = new THREE.Group();
  const vertexShader = 'varying vec3 vAt; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 70).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader: `
varying vec3 vAt;
void main() {
  vec2 p = vAt.xz - vec2(0.0, -8.0);
  float r = length(p * vec2(0.8, 1.0));
  vec2 tile = abs(fract(vAt.xz / 2.2) - 0.5);
  float line = smoothstep(0.47 - fwidth(vAt.z) * 0.5, 0.49, max(tile.x, tile.y));
  vec3 color = mix(vec3(0.02, 0.2, 0.62), vec3(0.0, 0.03, 0.16), smoothstep(2.0, 24.0, r));
  gl_FragColor = vec4(color + vec3(0.08, 0.28, 0.6) * line * exp(-r * 0.09), 1.0);
}`,
  }));
  floor.position.set(0, FLOOR, -10);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(130, 50), new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader: `
varying vec3 vAt;
void main() {
  float up = (vAt.y - ${FLOOR.toFixed(1)}) / 22.0;
  vec3 color = mix(vec3(0.02, 0.27, 0.86), vec3(0.0, 0.04, 0.24), smoothstep(0.0, 0.9, up));
  float turn = atan(vAt.x, vAt.y + 8.0) * 7.0;
  float ray = smoothstep(0.2, 0.3, abs(fract(turn) - 0.5));
  color += vec3(0.04, 0.14, 0.24) * ray * (1.0 - smoothstep(0.1, 1.0, up));
  gl_FragColor = vec4(color, 1.0);
}`,
  }));
  wall.position.set(0, FLOOR + 25, -32);
  root.add(wall, floor);
  return root;
}

const solid = () => new THREE.ShaderMaterial({
  vertexShader: 'varying vec3 vSide; varying vec3 vEye; varying vec3 vColor; void main() { vColor = instanceColor; vSide = normalize(mat3(modelMatrix * instanceMatrix) * normal); vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vEye = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: 'varying vec3 vSide; varying vec3 vEye; varying vec3 vColor; void main() { vec3 n = normalize(vSide); float lamp = max(dot(n, normalize(vec3(-0.35, 0.75, 0.6))), 0.0); float edge = pow(1.0 - max(dot(n, normalize(vEye)), 0.0), 3.0); gl_FragColor = vec4(vColor * (0.42 + 0.72 * lamp) + vec3(0.55, 0.7, 1.0) * edge * 0.3, 1.0); }',
});

function paperFace(word, color) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [512, 360];
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 512, 360);
  ctx.strokeStyle = color;
  ctx.lineWidth = 34;
  ctx.strokeRect(17, 17, 478, 326);
  ctx.fillStyle = color;
  const natural = [...word].reduce((sum, letter) => sum + HEAVY[letter].wide, 0);
  const wide = 400 / natural;
  let pen = 56;
  for (const letter of word) {
    ctx.beginPath();
    draw(ctx, HEAVY[letter].path, (x, y) => [pen + x * wide, 180 - (y - 0.5) * 165]);
    ctx.fill('evenodd');
    pen += HEAVY[letter].wide * wide;
  }
  const map = new THREE.CanvasTexture(canvas);
  map.anisotropy = 8;
  return new THREE.MeshBasicMaterial({ map });
}

function createCrowd() {
  const count = PEOPLE.length;
  const many = (geometry, material) => {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.frustumCulled = false;
    return mesh;
  };
  const shape = [[0, 0], [0.5, 0], [0.54, 0.35], [0.6, 0.95], [0.66, 1.3], [0.58, 1.55], [0.36, 1.72], [0.19, 1.8], [0.18, 1.95], [0, 1.96]].map(([x, y]) => new THREE.Vector2(x, y));
  const material = solid();
  const bodies = many(new THREE.LatheGeometry(shape, 28).scale(1, 1, 0.62), material);
  const heads = many(new THREE.SphereGeometry(0.42, 24, 18).scale(0.92, 1.1, 0.95).translate(0, 2.32, 0), material);
  const arms = many(new THREE.CapsuleGeometry(0.13, 1.15, 6, 12).translate(0, 0.62, 0), material);
  const paper = new THREE.PlaneGeometry(1.5, 1.05);
  const facts = many(paper, paperFace('FACT', '#0070c0'));
  const bluffs = many(paper.clone().rotateY(Math.PI), paperFace('BLUFF', '#c00000'));
  const doors = many(new THREE.CircleGeometry(0.95, 36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
  PEOPLE.forEach((_, i) => {
    bodies.setColorAt(i, plain(SHIRTS[(i * 5 + (i >> 2)) % SHIRTS.length]));
    const tone = plain(SKINS[(i * 3 + (i >> 3)) % SKINS.length]);
    heads.setColorAt(i, tone);
    arms.setColorAt(i, tone);
    doors.setColorAt(i, plain('#000000'));
  });
  const [root, shoulder, hand] = [new THREE.Object3D(), new THREE.Object3D(), new THREE.Object3D()];
  root.add(shoulder);
  shoulder.add(hand);
  const [red, dark, hole] = [plain('#ff2b2b'), plain('#041a52'), new THREE.Color()];
  const meshes = [doors, bodies, heads, arms, facts, bluffs];
  return {
    meshes,
    update(t) {
      const aside = 0.95 * smooth(CROWD.burst.from - 0.4, CROWD.burst.from + 0.2, t);
      const party = Math.max(0, t - CROWD.flip.from);
      PEOPLE.forEach((person, i) => {
        const now = personAt(person, t);
        const { x, row, late, wins } = person;
        const z = FRONT - row * APART;
        const jump = wins ? 0.28 * Math.abs(Math.sin(party * 4 + late * 3)) * Math.min(1, party) : 0;
        root.position.set(x, FLOOR + now.hop + jump - now.fall, z);
        root.rotation.set(0, 0.05 * Math.sin(t * 2 + late * 9), 0.035 * Math.sin(t * 2.6 + late * 12));
        root.scale.setScalar(now.isGone ? 0.0001 : SIZE);
        shoulder.position.set(0.56, 1.42, 0.05);
        shoulder.rotation.set((1 - now.lift) * Math.PI * 0.93, 0, -0.16 - (wins ? aside : 0) + 0.07 * Math.sin(t * 5 + late * 20) * now.lift);
        hand.position.set(-0.1, 1.72, 0.17);
        hand.rotation.set(0, now.turn, wins ? aside : 0);
        root.updateMatrixWorld(true);
        [bodies, heads].forEach((mesh) => mesh.setMatrixAt(i, root.matrixWorld));
        arms.setMatrixAt(i, shoulder.matrixWorld);
        [facts, bluffs].forEach((mesh) => mesh.setMatrixAt(i, hand.matrixWorld));
        root.position.y = FLOOR + 0.02 + row * 0.001;
        root.rotation.set(0, 0, 0);
        root.scale.setScalar(1);
        root.updateMatrixWorld(true);
        doors.setMatrixAt(i, root.matrixWorld);
        const since = person.out < 0 ? 0 : Math.min(1, Math.max(0, t - CROWD.drops[person.out] - 0.7));
        doors.setColorAt(i, hole.copy(dark).lerp(red, now.warned * (1 - since)));
      });
      meshes.forEach((mesh) => { mesh.instanceMatrix.needsUpdate = true; });
      doors.instanceColor.needsUpdate = true;
    },
  };
}

export function createCrowdScene(canvas) {
  const sign = createCrowdSign();
  const crowd = createCrowd();
  const confetti = createConfetti(['#ffd91f', '#ffffff', '#2f6bff', '#e0202a']);
  const stage = createStage(canvas, {
    clear: [0, 0.04, 0.2],
    warmTo: CROWD.flip.to + 2,
    dark: darkNow,
    render(t) {
      const { ahead, x, y } = cameraAt(t);
      stage.camera.position.set(x, y, DISTANCE + ahead);
      stage.camera.rotation.set(-y * 0.05, x * 0.055, 0, 'YXZ');
      flash.value = glow(t) * 0.3;
      placeSign(sign.root, burstPose(CROWD, t), MIDDLE);
      sign.update(t);
      crowd.update(t);
      confetti.update(confettiAt(t));
    },
  });
  stage.scene.add(createHall(), ...crowd.meshes, confetti.mesh, sign.root);
  return stage.controls;
}
