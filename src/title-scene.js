import * as THREE from 'three';
import { createBackdrop } from './backdrop.js';
import { createLetters } from './letters.js';
import { createFlare, createSparkles } from './lights.js';
import { createOval } from './oval.js';
import { createScript } from './script.js';
import { PACE } from './pace.js';
import { createPages } from './pages.js';
import { FRAME, SHINE, loopAt, pagesAt, poseAt } from './timeline.js';

export function createTitleScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 4 / 3, 0.3, 60);
  const sign = new THREE.Group();
  const backdrop = createBackdrop();
  const solid = [createOval(), createLetters(), createScript(), createSparkles()];
  const flare = createFlare(sign);
  const pages = createPages();
  const layers = [backdrop, ...solid, flare];
  solid.forEach((layer) => sign.add(layer.root));
  scene.add(backdrop.root, sign, flare.root);

  function render(now) {
    const t = loopAt(now);
    const pose = poseAt(t);
    sign.rotation.set(pose.tilt, pose.turn, 0);
    sign.position.y = pose.lift;
    camera.position.set(pose.x, pose.y, pose.zoom * FRAME.distance);
    layers.forEach((layer) => layer.update(t, pose));
    const { title } = pagesAt(t);
    sign.visible = title;
    flare.root.visible = title;
    renderer.render(scene, camera);
    pages.render(renderer, t);
  }

  return {
    render,
    warm() {
      const gl = renderer.getContext();
      pages.textures.forEach((texture) => renderer.initTexture(texture));
      [PACE.fade.to / 2, PACE.writeRest.from, PACE.letters.from + PACE.letters.each / 2, SHINE.from + 0.3, SHINE.from + 1, PACE.pages.from + 2 * PACE.pages.each].forEach(render);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    },
    resize(width, height, ratio) {
      const aspect = width / height;
      const frameHeight = Math.max(FRAME.height * FRAME.room, (FRAME.width * 0.97) / aspect);
      renderer.setPixelRatio(Math.min(ratio, 1.75));
      renderer.setSize(width, height, false);
      camera.aspect = aspect;
      camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(frameHeight / 2 / FRAME.distance));
      camera.updateProjectionMatrix();
      const unit = (canvas.height * FRAME.distance) / frameHeight;
      pages.resize(width, height);
      layers.forEach((layer) => layer.resize?.(frameHeight * aspect, frameHeight, unit));
    },
  };
}
