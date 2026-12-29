import * as THREE from 'three';
import { HEAVY } from './round-letters.js';
import { LIT, OVAL, face, flash, rim, skin, vertexShader, words } from './round-sign.js';

const paint = (body, uniforms = {}) =>
  new THREE.ShaderMaterial({
    uniforms: { flash, ...uniforms },
    vertexShader,
    fragmentShader: `${LIT}
uniform float time;
void main() {
  vec2 p = vPlace.xy / vec2(${OVAL.a.toFixed(3)}, ${OVAL.b.toFixed(3)});
  float r = length(p);
${body}
}`,
  });

function twoSided(rimMesh, frontParts, backParts) {
  const front = new THREE.Group();
  front.add(...frontParts);
  const back = new THREE.Group();
  back.add(...backParts);
  back.rotation.x = Math.PI;
  const root = new THREE.Group();
  root.add(rimMesh, front, back);
  return root;
}

export function createTowerSign() {
  const time = { value: 0 };
  const rings = (dark, bright, line) => `
  float wave = abs(fract(r * 7.0) - 0.5) * 2.0;
  float soft = fwidth(r * 7.0) * 2.0;
  vec3 color = mix(${dark}, ${bright}, smoothstep(0.62 - soft, 0.62 + soft, wave) * 0.4 + 0.25 * (1.0 - r));
  float ring = exp(-pow((r - 0.91) * 55.0, 2.0)) + 0.35 * exp(-abs(r - 0.91) * 22.0);
  color = mix(color, ${line}, min(ring, 1.0));
  gl_FragColor = vec4(lit(color, 0.05), 1.0);`;
  const neon = paint(`
  float turn = atan(p.y, p.x);
  float mixer = 0.5 + 0.5 * sin(turn * 2.0 + time * 0.9);
  vec3 tube = mix(vec3(0.1, 0.9, 1.0), vec3(1.0, 0.2, 0.85), mixer);
  float line = exp(-pow(vPlace.z / 0.1, 2.0)) + exp(-pow((abs(vPlace.z) - 0.36) / 0.035, 2.0));
  vec3 color = lit(vec3(0.16, 0.08, 0.36), 0.4);
  color = mix(color, tube + 0.25, min(line, 1.0));
  color += tube * 0.3;
  gl_FragColor = vec4(color, 1.0);`, { time });
  const root = twoSided(
    rim(neon, 0.17),
    [
      face(paint(rings('vec3(0.09, 0.03, 0.24)', 'vec3(0.25, 0.09, 0.52)', 'vec3(0.2, 0.9, 1.0)'), { time })),
      words('ROUND 3', { set: HEAVY, size: 1.42, wide: 7.9, narrow: 0.84, space: 0.4, fill: '#ffffff', line: '#e0289f' }),
    ],
    [
      face(paint(rings('vec3(0.05, 0.62, 0.8)', 'vec3(0.25, 0.88, 0.97)', 'vec3(1.0, 1.0, 1.0)'), { time })),
      words('TOP 10', { set: HEAVY, size: 1.75, wide: 7.7, narrow: 0.88, space: 0.4, fill: '#4b11a8', line: '#ffffff' }),
    ],
  );
  return { root, update(t) { time.value = t; } };
}

function star(size) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const far = i % 2 ? size * 0.45 : size;
    const angle = Math.PI / 2 + (i * Math.PI) / 5;
    shape[i ? 'lineTo' : 'moveTo'](Math.cos(angle) * far, Math.sin(angle) * far);
  }
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 3 });
  return geometry.translate(0, 0, 0.36);
}

export function createArenaSign() {
  const time = { value: 0 };
  const gold = paint(`
  float brushed = sin(vPlace.x * 60.0 + sin(vPlace.y * 7.0) * 2.0) * 0.012;
  float sheen = exp(-pow(vPlace.x - vPlace.y * 0.6 - sin(time * 0.55) * 7.0, 2.0) * 0.45);
  vec3 color = mix(vec3(0.72, 0.45, 0.07), vec3(0.98, 0.76, 0.25), smoothstep(-1.0, 1.0, p.y + p.x * 0.35)) + brushed;
  color += vec3(0.25, 0.22, 0.13) * sheen;
  float ring = 1.0 - smoothstep(0.009, 0.014, abs(r - 0.91));
  color = mix(color, vec3(0.28, 0.15, 0.02), ring);
  gl_FragColor = vec4(lit(color, 0.12), 1.0);`, { time });
  const midnight = paint(`
  vec3 color = mix(vec3(0.1, 0.16, 0.5), vec3(0.015, 0.03, 0.15), smoothstep(0.0, 0.95, r));
  float ring = 1.0 - smoothstep(0.009, 0.014, abs(r - 0.91));
  color = mix(color, vec3(0.95, 0.74, 0.28), ring);
  gl_FragColor = vec4(lit(color, 0.08), 1.0);`, { time });
  const root = twoSided(
    rim(skin('#14193a', 0.6), 0.2),
    [face(gold), words('ROUND 3', { set: HEAVY, size: 1.42, wide: 7.9, narrow: 0.84, space: 0.4, fill: '#17152a', line: '#fff6df' })],
    [face(midnight), words('FINAL FOUR', { set: HEAVY, size: 1.24, wide: 8.9, narrow: 0.82, space: 0.36, fill: '#ffc53a', line: '#7a4300' })],
  );
  const shape = star(0.36);
  const paintStar = skin('#ffd766', 0.5);
  for (const angle of [0.62, Math.PI - 0.62, Math.PI + 0.62, -0.62]) {
    for (const side of [0, 1]) {
      const one = new THREE.Mesh(shape, paintStar);
      one.position.set(OVAL.a * Math.cos(angle), OVAL.b * Math.sin(angle), 0);
      one.rotation.x = side ? Math.PI : 0;
      root.add(one);
    }
  }
  return { root, update(t) { time.value = t; } };
}

export function createCrowdSign() {
  const time = { value: 0 };
  const burst = (dark, bright, line) => paint(`
  float turn = atan(vPlace.y * 1.6, vPlace.x) / 6.2831853 * 18.0 + time * 0.25;
  float edge = fwidth(turn) * 0.8;
  float ray = smoothstep(0.25 - edge, 0.25 + edge, abs(fract(turn) - 0.5)) * smoothstep(0.1, 0.6, r);
  vec3 color = mix(${dark}, ${bright}, ray * 0.45 + 0.3 * (1.0 - r));
  color = mix(color, ${line}, 1.0 - smoothstep(0.009, 0.014, abs(r - 0.91)));
  gl_FragColor = vec4(lit(color, 0.08), 1.0);`, { time });
  const root = twoSided(
    rim(skin('#e9b21c', 0.55), 0.2),
    [face(burst('vec3(0.0, 0.1, 0.42)', 'vec3(0.03, 0.27, 0.86)', 'vec3(1.0, 0.82, 0.25)')), words('PRELIMINARY', { set: HEAVY, size: 1.24, wide: 9.2, narrow: 0.66, fill: '#ffffff', line: '#c00000' })],
    [face(burst('vec3(0.56, 0.0, 0.03)', 'vec3(0.9, 0.1, 0.1)', 'vec3(1.0, 1.0, 1.0)')), words('MATIRA MATIBAY', { set: HEAVY, size: 1.08, wide: 9.1, narrow: 0.59, space: 0.36, fill: '#ffd91f', line: '#3d0206' })],
  );
  return { root, update(t) { time.value = t; } };
}
