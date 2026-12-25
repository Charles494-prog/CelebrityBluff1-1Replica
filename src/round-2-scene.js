import * as THREE from 'three';
import { createFighters } from './round-2-letters.js';
import { createRoom, createWave } from './round-2-room.js';
import { createWarSign } from './round-2-sign.js';
import { WAR, darkAt, flightAt, signAt, waveAt } from './round-2-time.js';
import { flash } from './round-sign.js';
import { withoutDarkStart } from './show-cut.js';

const darkNow = withoutDarkStart(darkAt);

const DISTANCE = 17;
const MIDDLE = 0.62;

export function createWarScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor(new THREE.Color(0.16, 0.01, 0.02));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.3, 140);
  const room = createRoom();
  const wave = createWave();
  const fighters = createFighters();
  const sign = createWarSign();
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthTest: false }));
  veil.position.z = -1;
  veil.renderOrder = 10;
  camera.add(veil);
  wave.mesh.position.set(0, MIDDLE, -3.4);
  scene.add(camera, room.root, wave.mesh, fighters.root, sign.root);

  function render(t) {
    const { ahead, roll, x, y } = flightAt(t);
    camera.position.set(x, y, DISTANCE + ahead);
    camera.rotation.set(-y * 0.05, x * 0.055, roll, 'YXZ');
    const pose = signAt(t);
    sign.root.visible = pose.size > 0.001;
    sign.root.scale.setScalar(Math.max(0.001, pose.size * 0.86));
    sign.root.rotation.set(pose.flip, pose.turn, pose.roll, 'YXZ');
    sign.root.position.set(0, MIDDLE + pose.lift, -pose.away);
    sign.update(t);
    const { reach, light } = waveAt(t);
    wave.mesh.visible = light > 0;
    wave.reach.value = reach;
    wave.light.value = light;
    room.shine.value = light;
    flash.value = light * 0.3;
    fighters.update(t, light);
    veil.material.opacity = darkNow(t);
    veil.visible = veil.material.opacity > 0;
    renderer.render(scene, camera);
  }

  return {
    render,
    warm() {
      const gl = renderer.getContext();
      for (let t = 0; t < WAR.flip.to + 1; t += 0.6) render(t);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    },
    resize(width, height, ratio) {
      const tall = Math.max(7.2, 11.4 * (height / width));
      const sharp = Math.min(ratio, 1.75);
      renderer.setPixelRatio(sharp);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(tall / 2 / DISTANCE));
      camera.updateProjectionMatrix();
      fighters.fit((height * sharp * DISTANCE) / tall);
    },
  };
}
