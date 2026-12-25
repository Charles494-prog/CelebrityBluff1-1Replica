import * as THREE from 'three';
import { createPage } from './cards.js';
import { createWash } from './wash.js';
import { PAGES, darkAt, pagesAt } from './timeline.js';
import { withoutDarkStart } from './show-cut.js';

const darkNow = withoutDarkStart(darkAt);

export function createPages() {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
  const plane = new THREE.PlaneGeometry(1, 1);
  const textures = Object.fromEntries([...new Set(PAGES)].map((name) => [name, createPage(name)]));
  const size = { width: 1, height: 1, card: 1, tall: 1, step: 1 };
  const flat = (options) => new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, ...options });
  const layers = [0, 1].map((layer) =>
    [-2, -1, 0, 1, 2].map((slot) => {
      const mesh = new THREE.Mesh(plane, flat({ map: textures[PAGES[0]], blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
      mesh.material.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', 'gl_FragColor = vec4(outgoingLight * opacity, diffuseColor.a);');
      };
      mesh.renderOrder = layer;
      mesh.frustumCulled = false;
      scene.add(mesh);
      return { mesh, slot };
    }),
  );
  const wash = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), flat({ map: createWash() }));
  wash.renderOrder = -1;
  wash.frustumCulled = false;
  scene.add(wash);
  const dark = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), flat({ color: new THREE.Color().setHex(0x2a1420, THREE.LinearSRGBColorSpace) }));
  dark.renderOrder = 10;
  dark.frustumCulled = false;
  scene.add(dark);

  return {
    textures: [...Object.values(textures), wash.material.map],
    resize(width, height) {
      Object.assign(size, { width, height });
      size.card = width * 0.7;
      size.tall = Math.min(height * 0.94, size.card * 1.35);
      size.step = width * 0.72;
    },
    render(renderer, t) {
      const { views, cover } = pagesAt(t);
      wash.material.opacity = cover;
      wash.visible = cover > 0;
      layers.forEach((cards, layer) => {
        const view = views[layer];
        cards.forEach(({ mesh, slot }) => {
          mesh.visible = Boolean(view);
          if (!view) return;
          mesh.material.map = textures[PAGES[(view.center + slot + PAGES.length) % PAGES.length]];
          mesh.material.opacity = view.light;
          mesh.position.set((((slot - view.place) * size.step) / size.width) * 2, 0, 0);
          mesh.scale.set((size.card / size.width) * 2, (size.tall / size.height) * 2, 1);
        });
      });
      dark.material.opacity = darkNow(t);
      dark.visible = dark.material.opacity > 0;
      if (!dark.visible && !views.length) return;
      renderer.autoClear = false;
      renderer.render(scene, camera);
      renderer.autoClear = true;
    },
  };
}
