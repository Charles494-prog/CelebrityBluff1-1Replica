import * as THREE from 'three';

export const DISTANCE = 17;

export function createStage(canvas, { clear, warmTo, render: update, dark }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor(new THREE.Color(...clear));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.3, 260);
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthTest: false }));
  veil.position.z = -1;
  veil.renderOrder = 10;
  camera.add(veil);
  scene.add(camera);
  const pixels = { value: 1 };

  function render(t) {
    update(t);
    veil.material.opacity = dark(t);
    veil.visible = veil.material.opacity > 0;
    renderer.render(scene, camera);
  }

  return {
    scene,
    camera,
    pixels,
    controls: {
      render,
      warm() {
        const gl = renderer.getContext();
        for (let t = 0; t < warmTo; t += 0.6) render(t);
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
        pixels.value = (height * sharp * DISTANCE) / tall;
      },
    },
  };
}

export function placeSign(sign, pose, middle, scale = 0.86) {
  sign.visible = pose.size > 0.001;
  sign.scale.setScalar(Math.max(0.001, pose.size * scale));
  sign.rotation.set(pose.flip, pose.turn, pose.roll, 'YXZ');
  sign.position.set(0, middle + pose.lift, -pose.away);
}
