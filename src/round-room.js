import * as THREE from 'three';
import { OVAL, flash } from './round-sign.js';

export const RADIUS = 14;

export function createRoom(distance) {
  const stretch = { value: 1 };
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(RADIUS, RADIUS, 90, 200, 1, true).rotateZ(Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: { stretch, flash },
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: 'varying vec2 vAround; void main() { vAround = position.yz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
uniform float stretch;
uniform float flash;
varying vec2 vAround;
float grain(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 p = normalize(vAround) * ${RADIUS.toFixed(1)};
  p = abs(p.x) > abs(p.y) ? vec2(-p.y, p.x) * sign(p.x) * -1.0 : p * -sign(p.y);
  float y = p.x * ${distance.toFixed(2)} / (${distance.toFixed(2)} - p.y) / stretch;
  float down = 0.5 - y / 7.2;
  float light = down < 0.6582 ? clamp((down / 0.6582 - 0.06) / 0.94, 0.0, 1.0) : clamp((1.0 - down) / 0.3418, 0.0, 1.0);
  float gray = mix(0.1216, 0.4510, light) + (grain(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(vec3(gray) + vec3(0.13, 0.17, 0.3) * flash * (0.5 + gray), 1.0);
}`,
    }),
  );
  mesh.renderOrder = -10;
  return { mesh, stretch };
}

export function createReflection() {
  const tall = { value: OVAL.b };
  const strength = { value: 1 };
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 7),
    new THREE.ShaderMaterial({
      uniforms: { tall, strength },
      blending: THREE.CustomBlending,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      depthWrite: false,
      depthTest: false,
      vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
uniform float tall;
uniform float strength;
varying vec2 vAt;
float inside(vec2 p, vec2 size, float soft) {
  float r = length(p / size);
  return 1.0 - smoothstep(-soft, soft, (r - 1.0) * r / length(p / (size * size) + 1e-4));
}
void main() {
  vec2 size = vec2(${(OVAL.a + OVAL.rim).toFixed(3)}, tall + ${OVAL.rim.toFixed(3)});
  vec2 mirrored = vec2(vAt.x, -vAt.y - 2.0 * size.y - 0.17);
  float whole = inside(mirrored, size, 0.3);
  float middle = inside(mirrored, size - 0.25, 0.3);
  float below = -vAt.y - size.y - 0.08;
  float glow = whole * 0.23 * smoothstep(-0.1, 0.2, below) * (1.0 - smoothstep(0.0, 1.0, below));
  float shade = 0.4 * inside(vAt + vec2(0.0, 0.1), size, 0.16);
  vec3 color = mix(vec3(0.57, 0.0, 0.0), vec3(0.004, 0.247, 0.863), middle);
  float all = max(glow, shade);
  gl_FragColor = vec4(mix(color, vec3(0.0), shade / (shade + glow + 1e-4)), all * strength);
}`,
    }),
  );
  mesh.renderOrder = -5;
  return { mesh, tall, strength };
}
