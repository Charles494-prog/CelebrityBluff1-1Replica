import * as THREE from 'three';
import { createLightning } from './round-lightning.js';
import { createMarks } from './round-marks.js';
import { createReflection, createRoom } from './round-room.js';
import { OVAL, createSign, flash } from './round-sign.js';
import { ROUND, darkAt, flashAt, poseAt } from './round-time.js';
import { withoutDarkStart } from './show-cut.js';

const darkNow = withoutDarkStart(darkAt);

const DISTANCE = 17;

export function createRoundScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor(new THREE.Color(0.1216, 0.1216, 0.1216));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 60);
  camera.position.z = DISTANCE;
  const sign = createSign();
  const room = createRoom(DISTANCE);
  const reflection = createReflection();
  const marks = createMarks();
  const lightning = createLightning();
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthTest: false }));
  veil.position.z = 10;
  veil.renderOrder = 10;
  scene.add(room.mesh, marks.root, reflection.mesh, sign, lightning.root, veil);

  function render(t) {
    const { coming, flip, turn, roll, lift, away } = poseAt(t);
    sign.rotation.set(flip, turn, roll, 'YXZ');
    sign.position.set(OVAL.x, OVAL.y + lift, -away);
    flash.value = flashAt(t);
    marks.update(t, turn);
    lightning.update(t);
    room.mesh.rotation.set(flip, turn, roll, 'YXZ');
    reflection.tall.value = Math.max(OVAL.deep, Math.abs(Math.cos(flip)) * OVAL.b);
    reflection.strength.value = (1 - coming) * Math.abs(Math.cos(flip)) ** 0.5;
    reflection.mesh.position.set(OVAL.x, OVAL.y + lift, -away - 0.75);
    reflection.mesh.rotation.set(0, turn, roll, 'YXZ');
    veil.material.opacity = darkNow(t);
    veil.visible = veil.material.opacity > 0;
    renderer.render(scene, camera);
  }

  return {
    render,
    warm() {
      const gl = renderer.getContext();
      [ROUND.dark, (ROUND.flip.from + ROUND.flip.to) / 2, ROUND.flip.to + 1].forEach(render);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    },
    resize(width, height, ratio) {
      const tall = Math.max(7.2, 12.2 * (height / width));
      room.stretch.value = Math.min(1.7, tall / 7.2);
      marks.fit((tall * width) / height, tall);
      lightning.fit((tall * width) / height, tall);
      renderer.setPixelRatio(Math.min(ratio, 1.75));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(tall / 2 / DISTANCE));
      camera.updateProjectionMatrix();
    },
  };
}
