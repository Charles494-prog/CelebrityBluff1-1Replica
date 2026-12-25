import * as THREE from 'three';

export const ROOM = { wide: 27, low: -4.4, high: 8.6, back: -17, front: 21 };
const HALL = { wide: 13, low: -4.4, high: 5.2, end: 100 };

const SHARED = `
varying vec3 vSpot;
varying vec3 vSide;
uniform float shine;
float grain(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float seam(float v, float every, float wide) {
  float d = abs(fract(v / every + 0.5) - 0.5) * every;
  float soft = fwidth(v) * 1.2;
  return 1.0 - smoothstep(wide, wide + soft + 0.02, d);
}`;

const vertexShader = `
varying vec3 vSpot;
varying vec3 vSide;
void main() {
  vSpot = position;
  vSide = normal;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

function inside(wide, low, high, back, front, body, shine) {
  const geometry = new THREE.BoxGeometry(wide, high - low, front - back);
  geometry.translate(0, (high + low) / 2, (front + back) / 2);
  return new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({ uniforms: { shine }, side: THREE.BackSide, vertexShader, fragmentShader: `${SHARED}\n${body}` }),
  );
}

export function createRoom() {
  const shine = { value: 0 };
  const root = new THREE.Group();
  const room = inside(ROOM.wide, ROOM.low, ROOM.high, ROOM.back, ROOM.front, `
void main() {
  vec3 n = abs(vSide);
  vec2 p = n.z > 0.5 ? vSpot.xy : n.x > 0.5 ? vSpot.zy : vSpot.xz;
  float deep = smoothstep(18.0, ${ROOM.back.toFixed(1)}, vSpot.z);
  vec3 color = mix(vec3(0.3, 0.012, 0.025), vec3(0.62, 0.035, 0.055), deep);
  float cell = grain(floor(p / vec2(3.0, 2.6) + 0.5) + n.xy * 7.0);
  color *= 0.9 + 0.16 * cell;
  float lines = n.y > 0.5 ? seam(p.x + 1.5, 3.0, 0.03) + seam(p.y + 1.3, 2.6, 0.03) : seam(p.x + 1.5, 3.0, 0.03) + seam(p.y + 1.3, 2.6, 0.03);
  color *= 1.0 - 0.45 * min(lines, 1.0);
  if (n.z > 0.5) {
    vec2 c = (vSpot.xy - vec2(0.0, 1.4)) / vec2(12.0, 6.5);
    color += vec3(0.26, 0.06, 0.045) * exp(-dot(c, c) * 1.6);
  }
  if (n.y > 0.5 && vSpot.y < 0.0) {
    vec2 c = (vSpot.xz - vec2(0.0, -8.0)) / vec2(9.0, 6.0);
    color = color * 0.72 + vec3(0.42, 0.1, 0.07) * exp(-dot(c, c) * 1.4);
  }
  float corner = min(${(ROOM.wide / 2).toFixed(2)} - abs(vSpot.x) + (n.x > 0.5 ? 100.0 : 0.0), min(vSpot.y - ${ROOM.low.toFixed(2)}, ${ROOM.high.toFixed(2)} - vSpot.y) + (n.y > 0.5 ? 100.0 : 0.0));
  corner = min(corner, vSpot.z - ${ROOM.back.toFixed(2)} + (n.z > 0.5 ? 100.0 : 0.0));
  float strip = exp(-corner * 1.6);
  color *= 1.0 - 0.35 * exp(-corner * 0.5);
  color += vec3(1.0, 0.32, 0.2) * strip * strip * 0.75 + vec3(1.0, 0.75, 0.6) * (1.0 - smoothstep(0.05, 0.12, corner)) * 0.6;
  color *= 1.0 + 0.3 * shine;
  gl_FragColor = vec4(color + (grain(gl_FragCoord.xy) - 0.5) / 200.0, 1.0);
}`, shine);
  const hall = inside(HALL.wide, HALL.low, HALL.high, ROOM.front, HALL.end, `
void main() {
  if (vSide.z > 0.5) discard;
  if (vSide.z < -0.5) discard;
  float near = fract(vSpot.z / 7.0);
  float arch = exp(-min(near, 1.0 - near) * 7.0 * 1.4);
  float line = 1.0 - smoothstep(0.1, 0.22, min(near, 1.0 - near) * 7.0);
  vec3 color = vec3(0.2, 0.008, 0.02) + vec3(0.62, 0.05, 0.05) * arch + vec3(1.0, 0.55, 0.4) * line * 0.7;
  gl_FragColor = vec4(color + (grain(gl_FragCoord.xy) - 0.5) / 200.0, 1.0);
}`, shine);
  root.add(room, hall);
  return { root, shine };
}

export function createSpot() {
  const glow = { value: 0 };
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 3.4),
    new THREE.ShaderMaterial({
      uniforms: { glow },
      transparent: true,
      depthWrite: false,
      vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
uniform float glow;
varying vec2 vAt;
void main() {
  float r = length(vAt);
  float ring = 1.0 - smoothstep(0.05, 0.12, abs(r - 1.05));
  float halo = exp(-abs(r - 1.05) * 5.0) * 0.55;
  float fill = (1.0 - smoothstep(0.9, 1.05, r)) * 0.3;
  vec3 color = mix(vec3(1.0, 0.7, 0.2), vec3(1.0, 0.95, 0.8), ring * 0.7);
  float edge = 1.0 - smoothstep(1.4, 1.7, r);
  gl_FragColor = vec4(color, (ring + halo + fill) * edge * (0.65 + 0.35 * glow));
}`,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  return { mesh, glow };
}

export function createWave() {
  const reach = { value: 0 };
  const light = { value: 0 };
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 40),
    new THREE.ShaderMaterial({
      uniforms: { reach, light },
      transparent: true,
      depthWrite: false,
      vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
uniform float reach;
uniform float light;
varying vec2 vAt;
void main() {
  float r = length(vAt * vec2(0.62, 1.0));
  float at = reach * 13.0;
  float ring = exp(-pow((r - at) / (0.25 + reach * 0.9), 2.0));
  gl_FragColor = vec4(1.0, 0.82, 0.5, ring * light * 0.7);
}`,
    }),
  );
  return { mesh, reach, light };
}
