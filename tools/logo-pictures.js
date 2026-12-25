import * as THREE from 'three';
import { createOval } from '../src/oval.js';
import { FRAME } from '../src/timeline.js';
import { createTitleScene } from '../src/title-scene.js';

export function cover(width, height, time) {
  FRAME.width *= 1.07;
  const canvas = document.createElement('canvas');
  const title = createTitleScene(canvas);
  title.resize(width, height, 1);
  title.warm();
  title.render(time);
  return canvas.toDataURL('image/png');
}

export function oval(width, height) {
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, premultipliedAlpha: false });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor(0, 0);
  renderer.setSize(width, height, false);
  const scene = new THREE.Scene();
  const layer = createOval();
  layer.update(3.3);
  scene.add(layer.root);
  const box = new THREE.Box3().setFromObject(layer.root);
  const middle = box.getCenter(new THREE.Vector3());
  const camera = new THREE.PerspectiveCamera(40, width / height, 0.3, 60);
  camera.position.set(0, 0, FRAME.distance);
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(((box.max.x - box.min.x) * 1.02 * height) / width / 2 / FRAME.distance));
  camera.setViewOffset(width, height, 0, 0, width, height);
  camera.position.x = middle.x;
  camera.position.y = middle.y;
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  return canvas.toDataURL('image/png');
}
