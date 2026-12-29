import * as THREE from 'three';

const chance = (seed) => {
  const v = Math.sin(seed * 63.7 + 9.1) * 43758.5453;
  return v - Math.floor(v);
};

export function createConfetti(named = ['#ffcf4a', '#fff2c9', '#3f63e0', '#d89a1c'], count = 190) {
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.2, 0.32), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), count);
  const colors = named.map((c) => new THREE.Color().setStyle(c, THREE.LinearSRGBColorSpace));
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
