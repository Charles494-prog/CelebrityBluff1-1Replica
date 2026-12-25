import * as THREE from 'three';
import { createLetters } from '../letters.js';
import { createSparkles } from '../lights.js';
import { createOval } from '../oval.js';
import { PACE } from '../pace.js';
import { HEAVY } from '../round-letters.js';
import { OVAL as PLATE, words } from '../round-sign.js';
import { createScript } from '../script.js';
import { OVAL } from '../shapes.js';
import { DISTANCE, GLEAM_TILT, gleam, toX, toY } from '../space.js';
import { createRays } from './jackpot-rays.js';

const SET = {
  ...HEAVY,
  ' ': { wide: 0.3, path: [] },
  ',': { wide: 0.3, path: [['M', -0.03, 0.27], ['L', 0.3, 0.27], ['L', 0.3, 0.03], ['Q', 0.29, -0.2, 0.02, -0.27], ['L', -0.05, -0.17], ['Q', 0.11, -0.1, 0.12, -0.02], ['L', -0.03, -0.02]] },
};
const FLIP = 1.25;
const SWEEP = { every: 6, lasts: 1.7 };
const MIDDLE = [toX(OVAL.x), toY(OVAL.y)];
const HALF = 0.62;
const ease = (x) => x ** 3 * (x * (x * 6 - 15) + 10);
const wideOf = (text, narrow) => [...text].reduce((sum, letter) => sum + SET[letter].wide * narrow, 0);

function text(value, { size, x = 0, y, most = 11, fill, line, narrow = 0.9, tilt = 0 }) {
  const inner = 1.5;
  const wide = wideOf(value, narrow) * inner + 0.12 * (value.length - 1);
  const mesh = words(value, { set: SET, size: inner, wide, narrow, fill, line });
  const root = new THREE.Group();
  const scale = Math.min(size, (most * inner) / wide) / inner;
  mesh.position.z = -PLATE.deep;
  root.add(mesh);
  root.scale.set(scale, scale, 1.6);
  root.position.set(x, y, 0.03);
  root.rotation.z = tilt;
  return root;
}

function plate() {
  const oval = createOval();
  oval.update(PACE.rest);
  oval.root.children[0].visible = false;
  return oval.root;
}

function side(...parts) {
  const holder = new THREE.Group();
  holder.position.set(-MIDDLE[0], -MIDDLE[1], HALF);
  holder.add(...parts);
  const root = new THREE.Group();
  root.add(holder);
  return root;
}

function onPlate(...parts) {
  const root = new THREE.Group();
  root.position.set(MIDDLE[0], MIDDLE[1], 0);
  root.add(...parts);
  return root;
}

export function createJackpotScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.3, 60);
  camera.position.z = DISTANCE + HALF;

  const letters = createLetters();
  const script = createScript();
  const sparkles = createSparkles();
  letters.update(PACE.rest);
  script.update(PACE.rest);
  const logo = new THREE.Group();
  logo.add(letters.root, script.root);

  logo.userData.isKept = true;

  const slots = [new THREE.Group(), new THREE.Group()];
  const front = side(plate(), slots[0]);
  const back = side(plate(), slots[1]);
  back.rotation.x = Math.PI;
  const spot = new THREE.Group();
  spot.add(front, back);
  sparkles.root.position.set(-MIDDLE[0], -MIDDLE[1], HALF);
  const root = new THREE.Group();
  root.add(spot, sparkles.root);
  const rays = createRays();
  scene.add(rays.root, root);

  const made = new Map([['logo', { root: logo, rungs: [] }]]);
  let shown = null;
  let rungs = [];
  let at = 0;
  let from = 0;
  let to = 0;
  let began = -Infinity;
  let angle = 0;
  let hasRays = false;

  function ladder(amounts) {
    const isLong = amounts.length > 5;
    const rows = isLong ? Math.ceil(amounts.length / 2) : amounts.length;
    const [size, gap, most] = isLong ? [0.92, 1.12, 3.3] : [1.16, 1.56, 7];
    const list = amounts.map((amount, i) => {
      const y = ((i % rows) - (rows - 1) / 2) * gap;
      const x = isLong ? (i < rows ? -1.95 : 1.95) : 0;
      const off = text(amount, { size, x, y, most, fill: '#ffffff', line: '#4c0710' });
      const on = text(amount, { size, x, y, most, fill: '#ffd400', line: '#7a2c00' });
      return { off, on, base: on.scale.clone(), since: -1 };
    });
    return { root: onPlate(...list.flatMap(({ on, off }) => [on, off])), rungs: list };
  }

  const lines = ([top, bottom]) => ({
    root: onPlate(
      text(top, { size: 1.5, y: 1.35, fill: '#ffee2e', line: '#4c0710', narrow: 0.92 }),
      text(bottom, { size: 2.15, y: -0.95, fill: '#ffffff', line: '#4c0710' }),
    ),
    rungs: [],
  });

  function build(face) {
    if (!made.has(face.key)) made.set(face.key, face.amounts ? ladder(face.amounts) : lines(face.lines));
    return made.get(face.key);
  }

  function sweep(t) {
    const x = (t % SWEEP.every) / SWEEP.lasts;
    const lights = x < 1 ? Math.sin(Math.PI * x) : 0;
    gleam.gleamLight.value = lights;
    gleam.gleamAt.value = -9 + 18 * x - MIDDLE[1] * GLEAM_TILT;
  }

  function render(t, isCalm = false) {
    const x = isCalm ? 1 : Math.max(0, Math.min(1, (t - began) / FLIP));
    angle = from + (to - from) * ease(x);
    const turning = x < 1 ? Math.sin(Math.PI * x) : 0;
    const float = isCalm ? 0 : 1;
    spot.rotation.x = -angle;
    root.rotation.set(float * 0.06 * Math.sin(t * 1.3), float * 0.17 * Math.sin(t * 0.95), 0);
    root.position.set(0, float * 0.1 * Math.sin(t * 1.65), -2.2 * turning);
    front.visible = Math.cos(angle) > -0.35;
    back.visible = Math.cos(angle) < 0.35;
    rungs.forEach(({ on, off, base, since }) => {
      on.visible = since >= 0;
      off.visible = since < 0;
      const grown = isCalm ? 1 : Math.min(1, (t - since) / 0.5);
      on.scale.copy(base).multiplyScalar(1 + 0.32 * Math.sin(Math.PI * grown) * (grown < 1 ? 1 : 0));
    });
    if (isCalm) gleam.gleamLight.value = 0;
    else sweep(t);
    rays.update(isCalm ? 0 : t, hasRays, isCalm ? 9 : t - began - FLIP * 0.45);
    sparkles.update(PACE.rest + (isCalm ? 0 : t));
    sparkles.root.visible = turning < 0.02;
    renderer.render(scene, camera);
  }

  function show(face, t, moving) {
    if (face.key !== shown) {
      const next = build(face);
      if (moving && shown) {
        at = 1 - at;
        from = angle;
        to += Math.PI;
        began = t;
      } else {
        from = to;
        began = -Infinity;
      }
      slots[at].clear();
      slots[at].add(next.root);
      rungs = next.rungs;
      if (!moving) rungs.forEach((rung) => { rung.since = -1; });
      shown = face.key;
      hasRays = Boolean(face.rays);
    }
    rungs.forEach((rung, i) => {
      if (i >= face.lit) rung.since = -1;
      else if (rung.since < 0) rung.since = moving ? Math.max(0, t) : 0;
    });
  }

  return {
    render,
    show,
    forget() {
      slots.forEach((slot) => slot.clear());
      made.forEach(({ root: old }, key) => {
        if (old.userData.isKept) return;
        old.traverse((node) => {
          node.geometry?.dispose();
          node.material?.map?.dispose();
          node.material?.dispose();
        });
        made.delete(key);
      });
      shown = null;
      rungs = [];
    },
    warm(faces) {
      faces.forEach((face) => {
        show({ lit: 0, ...face }, 0, false);
        render(0, true);
      });
    },
    resize(width, height, ratio) {
      const aspect = width / height;
      const frame = Math.max(10.4, 14.2 / aspect);
      renderer.setPixelRatio(Math.min(ratio, 1.75));
      renderer.setSize(width, height, false);
      camera.aspect = aspect;
      camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(frame / 2 / DISTANCE));
      camera.updateProjectionMatrix();
      sparkles.resize(width, height, (canvas.height * DISTANCE) / frame);
    },
  };
}
