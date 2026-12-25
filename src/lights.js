import * as THREE from 'three';
import { random } from './random.js';
import { GLEAM_TILT, gleam, shrink, toX, toY } from './space.js';
import { OVAL } from './shapes.js';
import { WRITING, penAt } from './strokes.js';
import { GLINT, flareAt, shineAt, sparklesAt } from './timeline.js';

export function createFlare(sign) {
  const uniforms = { strength: { value: 1 }, halo: { value: 1 }, flash: { value: 0 } };
  const root = new THREE.Mesh(
    new THREE.PlaneGeometry(11, 11),
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcColorFactor,
      vertexShader:
        'varying vec2 vPoint; void main() { vPoint = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
uniform float strength;
uniform float halo;
uniform float flash;
varying vec2 vPoint;
float spike(vec2 p, float angle, float size, float thin) {
  float c = cos(angle);
  float s = sin(angle);
  vec2 q = vec2(c * p.x + s * p.y, -s * p.x + c * p.y);
  return exp(-abs(q.y) * thin / (0.25 + exp(-abs(q.x) * 1.2))) * exp(-abs(q.x) / size);
}
void main() {
  vec2 p = vPoint;
  float r = length(p);
  float fade = 1.0 - smoothstep(3.4, 5.4, r);
  float core = exp(-r * r * 9.0) * 1.7 + exp(-r * 3.0) * 0.6;
  float star = spike(p, 0.2, 0.8, 6.0) * 1.25 + spike(p, 1.45, 0.5, 7.0) * 0.8 + spike(p, 2.5, 0.65, 7.0) * 1.0 + spike(p, 0.75, 0.55, 7.0) * 0.8;
  vec2 low = p - vec2(0.05, -0.55);
  float haze = exp(-dot(low, low) * 0.3);
  vec3 color = vec3(0.8, 0.88, 1.0) * (core + star) * strength;
  color += vec3(0.62, 0.3, 0.95) * exp(-r * r * 0.6) * 0.5 * halo * strength;
  color += vec3(0.95, 0.24, 0.72) * haze * 0.6 * halo * strength;
  color += vec3(0.24, 0.3, 0.9) * exp(-r * 1.3) * 0.3 * strength;
  float reach = 0.7 + 1.5 * flash;
  float rays = spike(p, 0.12, reach * 1.3, 5.5) + spike(p, 1.69, reach * 1.1, 5.5);
  rays += (spike(p, 0.9, reach * 0.6, 11.0) + spike(p, 2.47, reach * 0.6, 11.0)) * 0.8;
  float ring = exp(-pow((r - 0.5 - flash * 1.1) * 3.2, 2.0));
  color += (vec3(1.0, 0.97, 0.88) * (rays * 1.7 + exp(-r * r * 1.6) * 2.0) + vec3(1.0, 0.66, 0.4) * (exp(-r * 0.95) * 0.75 + ring * 0.22)) * flash;
  gl_FragColor = vec4(1.0 - exp(-color * fade * 1.35), 1.0);
}`,
    }),
  );
  root.renderOrder = 20;
  const z = 0.9;
  return {
    root,
    update(t, pose) {
      const flare = flareAt(t);
      root.position.set(toX(flare.x) * shrink(z), toY(flare.y) * shrink(z), z);
      sign.localToWorld(root.position);
      root.scale.setScalar(0.45 + 0.55 * pose.zoom);
      const shine = shineAt(t);
      gleam.gleamAt.value = toX(shine.x) - toY(shine.y) * GLEAM_TILT;
      gleam.gleamLight.value = shine.light;
      uniforms.strength.value = flare.strength;
      uniforms.halo.value = flare.halo;
      uniforms.flash.value = flare.flash;
    },
  };
}

const sparkVertex = `
attribute vec4 look;
attribute vec3 motion;
attribute vec2 life;
uniform float clock;
uniform float unit;
varying float vGlow;
varying vec2 vLook;
void main() {
  vLook = look.zw;
  float age = clock - life.x;
  float along = age / max(life.y, 0.001);
  float twinkle = 0.5 + 0.5 * sin(clock * (1.4 + look.x * 3.2) + look.x * 97.0);
  vec3 at = position;
  if (life.y > 0.0) {
    vGlow = step(0.0, age) * step(along, 1.0) * (1.0 - along * along) * (0.6 + 0.4 * sin(age * 24.0 + look.x * 40.0));
    float slow = (1.0 - exp(-age * 2.2)) / 2.2;
    at.xy += motion.xy * slow;
    at.y -= motion.z * age * age;
  } else {
    vGlow = 0.25 + 0.75 * twinkle * twinkle;
    at.xy += vec2(sin(clock * 0.5 + look.x * 9.0), cos(clock * 0.4 + look.x * 7.0)) * 0.05;
  }
  vec4 view = modelViewMatrix * vec4(at, 1.0);
  gl_Position = projectionMatrix * view;
  gl_PointSize = vGlow <= 0.0 ? 0.0 : max(3.0, unit * look.y * (0.55 + 0.45 * vGlow) / -view.z);
}`;

const sparkFragment = `
uniform float amount;
varying float vGlow;
varying vec2 vLook;
void main() {
  vec2 p = (gl_PointCoord - 0.5) * 2.0;
  float r = length(p);
  float edge = 1.0 - smoothstep(0.7, 1.0, r);
  float core = exp(-r * r * 60.0);
  float round = core + exp(-r * r * 9.0) * 0.45;
  float star = core * 1.4 + exp(-abs(p.x) * 26.0 - abs(p.y) * 3.2) + exp(-abs(p.y) * 26.0 - abs(p.x) * 3.2) + exp(-r * r * 7.0) * 0.22;
  float shape = mix(round, star, vLook.x) * edge;
  vec3 tint = mix(vec3(1.0, 0.92, 0.95), vec3(1.0, 0.8, 0.22), vLook.y);
  vec3 color = mix(tint, vec3(1.0), clamp(shape - 0.75, 0.0, 1.0));
  gl_FragColor = vec4(color, min(shape, 1.0) * vGlow * amount);
}`;

function sparkCloud(list, unit, order) {
  const geometry = new THREE.BufferGeometry();
  const put = (name, size) => geometry.setAttribute(name, new THREE.Float32BufferAttribute(list.flatMap((s) => s[name]), size));
  put('position', 3);
  put('look', 4);
  put('motion', 3);
  put('life', 2);
  const uniforms = { clock: { value: 0 }, amount: { value: 1 }, unit };
  const root = new THREE.Points(
    geometry,
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: sparkVertex,
      fragmentShader: sparkFragment,
    }),
  );
  root.frustumCulled = false;
  root.renderOrder = order;
  return { root, uniforms };
}

const onSign = (x, y, z) => [toX(x) * shrink(z), toY(y) * shrink(z), z];

export function createSparkles() {
  const next = random(5);
  const unit = { value: 100 };
  const look = (small, large, stars, gold) => [next(), small + next() ** 2.4 * (large - small), next() < stars ? 1 : 0, next() < gold ? 1 : 0];
  const spread = (count, z, reach, small, large) =>
    Array.from({ length: count }, () => {
      const angle = next() * Math.PI * 2;
      const out = Math.sqrt(next()) * reach;
      return {
        position: onSign(OVAL.x + Math.cos(angle) * OVAL.a * out, OVAL.y - Math.sin(angle) * OVAL.b * out, z),
        look: look(small, large, 0.6, 0.68),
        motion: [0, 0, 0],
        life: [0, 0],
      };
    });
  const trail = Array.from({ length: 260 }, (_, i) => {
    const birth = WRITING.from + ((i + next()) / 260) * (WRITING.to - WRITING.from);
    const [x, y] = penAt(birth);
    return {
      position: onSign(x + (next() - 0.5) * 26, y + (next() - 0.5) * 26, 0.95),
      look: look(0.26, 0.85, 0.65, 0.62),
      motion: [(next() - 0.6) * 1.5, (next() - 0.35) * 1.1, 0.7 + next() * 0.9],
      life: [birth, 0.5 + next() * 0.8],
    };
  });
  const burst = Array.from({ length: 110 }, () => {
    const angle = next() * Math.PI * 2;
    const speed = 1.5 + next() ** 1.5 * 8;
    return {
      position: onSign(GLINT[0], GLINT[1], 1),
      look: look(0.32, 1.05, 0.75, 0.75),
      motion: [Math.cos(angle) * speed, Math.sin(angle) * speed * 0.8, 0.25 + next() * 0.4],
      life: [0.12 + next() * 0.16, 0.6 + next() * 1.1],
    };
  });
  const far = sparkCloud(spread(230, 0.1, 0.97, 0.24, 1.0), unit, 4);
  const near = sparkCloud(spread(130, 1, 1.14, 0.22, 0.95), unit, 18);
  const falling = sparkCloud(trail, unit, 19);
  const bursting = sparkCloud(burst, unit, 21);
  const root = new THREE.Group();
  root.add(far.root, near.root, falling.root, bursting.root);
  return {
    root,
    resize(_width, _height, size) {
      unit.value = size;
    },
    update(t) {
      const { burst: phase, power } = shineAt(t);
      for (const cloud of [far, near]) {
        cloud.uniforms.clock.value = t;
        cloud.uniforms.amount.value = sparklesAt(t);
        cloud.root.visible = sparklesAt(t) > 0;
      }
      falling.uniforms.clock.value = t;
      falling.root.visible = t < WRITING.to + 1.5;
      bursting.uniforms.clock.value = phase;
      bursting.uniforms.amount.value = power;
      bursting.root.visible = phase >= 0 && phase < 2.2;
    },
  };
}
