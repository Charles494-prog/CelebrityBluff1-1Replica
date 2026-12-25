import * as THREE from 'three';
import { HEAVY } from './round-letters.js';
import { LIT, OVAL, face, flash, rim, skin, vertexShader, words } from './round-sign.js';

const BULBS = 44;

const rays = (dark, bright, line) =>
  new THREE.ShaderMaterial({
    uniforms: { flash },
    vertexShader,
    fragmentShader: `${LIT}
void main() {
  vec2 p = vPlace.xy / vec2(${OVAL.a.toFixed(3)}, ${OVAL.b.toFixed(3)});
  float r = length(p);
  float turn = atan(vPlace.y * 1.6, vPlace.x) / 6.2831853 * 22.0;
  float edge = fwidth(turn) * 0.8;
  float ray = smoothstep(0.25 - edge, 0.25 + edge, abs(fract(turn) - 0.5));
  ray *= smoothstep(0.08, 0.5, r);
  vec3 color = mix(${dark}, ${bright}, ray * 0.55 + 0.3 * (1.0 - r));
  float ring = 1.0 - smoothstep(0.009, 0.014, abs(r - 0.9));
  color = mix(color, ${line}, ring);
  color *= 1.0 - 0.4 * smoothstep(0.93, 0.99, r);
  gl_FragColor = vec4(lit(color, 0.06), 1.0);
}`,
  });

export function createWarSign() {
  const front = new THREE.Group();
  front.add(
    face(rays('vec3(0.045, 0.035, 0.055)', 'vec3(0.2, 0.13, 0.17)', 'vec3(0.95, 0.68, 0.16)')),
    words('ROUND 2', { set: HEAVY, size: 1.42, wide: 7.9, narrow: 0.84, space: 0.4, fill: '#ffffff', line: '#d8930c' }),
  );
  const back = new THREE.Group();
  back.add(
    face(rays('vec3(0.96, 0.6, 0.04)', 'vec3(1.0, 0.84, 0.25)', 'vec3(0.62, 0.05, 0.05)')),
    words('WORD WAR!', { set: HEAVY, size: 1.36, wide: 8.7, narrow: 0.76, space: 0.34, fill: '#c40f1e', line: '#ffffff' }),
  );
  back.rotation.x = Math.PI;

  const lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.085, 12, 8), new THREE.MeshBasicMaterial(), BULBS * 2);
  const place = new THREE.Matrix4();
  for (let i = 0; i < BULBS; i++) {
    const at = (i / BULBS) * 2 * Math.PI;
    for (const side of [0, 1]) {
      place.makeTranslation(OVAL.a * Math.cos(at), OVAL.b * Math.sin(at), (side ? -1 : 1) * (OVAL.deep + 0.08));
      lamps.setMatrixAt(i + side * BULBS, place);
    }
  }
  const root = new THREE.Group();
  root.add(rim(skin('#c98a12', 0.5), 0.2), front, back, lamps);
  const color = new THREE.Color();
  return {
    root,
    update(t) {
      for (let i = 0; i < BULBS; i++) {
        const on = 0.5 + 0.5 * Math.sin((i / BULBS) * 2 * Math.PI * 4 - t * 2.4);
        color.setRGB(1, 0.72 + 0.26 * on, 0.28 + 0.6 * on);
        lamps.setColorAt(i, color);
        lamps.setColorAt(i + BULBS, color);
      }
      lamps.instanceColor.needsUpdate = true;
    },
  };
}
