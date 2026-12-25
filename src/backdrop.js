import * as THREE from 'three';
import { createBigCards, createCards, createSmallCards } from './cards.js';
import { BIG, SMALL, WALL_SPEED, driftAt } from './drift.js';
import { FRAME, REST_TIME, raysAt, streaksAt, wallTimeAt } from './timeline.js';

const BEAMS = [
  [15, 1.6, 0.6], [20, 2.2, 0.95], [28, 1.5, 0.45], [35, 3, 0.6], [43, 2, 0.6], [50, 4, 1], [58, 2.6, 0.95], [76, 3, 0.25], [101, 2, 0.2],
  [117.5, 2.6, 1], [131, 3, 0.35], [145, 2.5, 0.35], [153, 3.5, 0.8], [161, 2.2, 0.75], [168, 2.4, 0.85], [175, 1.6, 1], [187, 1.6, 0.9],
  [194, 1.4, 0.75], [203, 4, 0.95], [213, 3.2, 0.9], [220, 3, 1], [228, 3, 0.7], [239, 1.8, 0.6], [247, 3, 0.95], [254, 4.5, 1], [261, 2.4, 0.9], [270, 1.8, 0.6],
  [282, 1.8, 0.6], [301, 1.6, 0.8], [312, 2.4, 0.5], [322, 1.5, 0.45], [332, 1.5, 1], [345, 1.6, 0.45], [356, 1.5, 0.35],
];
const SHADES = [[141, 7, 0.95], [150, 4, 0.6], [164, 3, 0.55], [180, 3.5, 0.55], [125, 4, 0.6], [68, 5, 0.3], [8, 4, 0.35], [290, 5, 0.2]];

function createBeamMap() {
  const size = 1440;
  const data = new Uint8Array(size * 4);
  const add = (list, channel) => {
    for (let i = 0; i < size; i++) {
      const level = list.reduce((sum, [angle, width, power]) => {
        const away = Math.abs(((i / size) * 360 - angle + 540) % 360 - 180);
        return Math.max(sum, power * Math.exp(-((away / width) ** 2)));
      }, 0);
      data[i * 4 + channel] = Math.round(level * 255);
    }
  };
  add(BEAMS, 0);
  add(SHADES, 1);
  const map = new THREE.DataTexture(data, size, 1);
  map.wrapS = THREE.RepeatWrapping;
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

const fragmentShader = `
uniform sampler2D cards;
uniform sampler2D beams;
uniform sampler2D big;
uniform sampler2D small;
uniform float wall;
uniform float rows[LANES];
uniform float columns[LANES];
uniform float shown[LANES];
uniform vec2 places[BIG_COUNT];
uniform vec2 frame;
uniform vec2 cover;
uniform float zoom;
uniform vec2 shift;
uniform vec3 spin;
uniform float burst;
varying vec2 vUv;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float wave(float x, float seed) {
  float i = floor(x);
  float f = fract(x);
  return mix(hash(vec2(i, seed)), hash(vec2(i + 1.0, seed)), f * f * (3.0 - 2.0 * f));
}

float rays(float turn, float radius, float count, float seed, float keep, float speed) {
  float x = turn * count;
  float cell = mod(floor(x), count);
  float pick = hash(vec2(cell, seed));
  float center = 0.5 + 0.4 * (hash(vec2(cell, seed + 1.0)) - 0.5);
  float width = mix(0.16, 0.5, pow(hash(vec2(cell, seed + 2.0)), 2.0));
  float across = abs(fract(x) - center);
  float soft = fwidth(radius) * count / (6.2831 * max(radius, 0.5));
  float line = 1.0 - smoothstep(width * 0.25, width * 1.1 + soft, across);
  float flow = 0.35 + 0.9 * wave(radius * 0.42 - spin.z * speed + pick * 60.0, seed + cell);
  return line * step(1.0 - keep, pick) * flow;
}

vec3 over(vec3 under, vec4 card) {
  return under * (1.0 - card.a) + card.rgb;
}

void main() {
  vec2 p = (vUv - 0.5) * frame;
  vec2 q = (p + shift) * zoom / cover + 0.5;
  q.x += wall / cover.x;
  vec3 color = texture2D(cards, q).rgb;
  vec2 w = (p + shift) * zoom;
  vec2 s = w / SMALL_SIZE + vec2(0.0, 0.19);
  int row = int(mod(floor(s.y), float(LANES)));
  color = over(color, textureLod(small, vec2((s.x - rows[row]) / float(LANES), s.y), 0.7));
  int column = int(mod(floor(s.x), float(LANES)));
  float along = s.y - columns[column];
  vec2 face = vec2((mod(floor(along), float(LANES)) + fract(s.x)) / float(LANES), fract(along));
  color = over(color, textureLod(small, face, 0.7) * shown[column]);
  for (int i = 0; i < BIG_COUNT; i++) {
    vec2 b = mod(w - places[i], BIG_EVERY) / BIG_SIZE;
    if (max(b.x, b.y) < 1.0) color = over(color, textureLod(big, vec2((float(i) + b.x) / float(BIG_COUNT), b.y), 2.4));
  }
  color = max(vec3(0.0), mix(vec3(dot(color, vec3(0.3, 0.55, 0.15))), color, 1.3) * 0.94);
  vec2 d = p - vec2(-0.21, 0.1);
  float radius = length(d);
  float angle = atan(d.y, d.x) / 6.2831853 + 1.0;
  float turn = fract(angle - spin.x);
  float back = fract(angle - spin.y);
  vec2 map = textureLod(beams, vec2(turn, 0.5), 0.0).rg;
  float bundle = map.r;
  float other = textureLod(beams, vec2(fract(back + 0.31), 0.5), 0.0).r;
  float reach = smoothstep(1.5, 5.0, radius);
  color *= 1.0 - 0.78 * map.g * burst * reach;
  float light = rays(turn, radius, 66.0, 20.0, 0.75, 1.0) * 0.95;
  light += rays(turn, radius, 130.0, 30.0, 0.6, 1.3) * 0.7;
  light += rays(turn, radius, 250.0, 40.0, 0.5, 1.6) * 0.4;
  float wash = 0.75 + 0.5 * wave(radius * 0.5 - spin.z * 0.5, 7.0);
  light = (light * 1.15 + 0.34) * bundle * wash;
  light += rays(back, radius, 90.0, 50.0, 0.5, 1.2) * other * 0.5;
  light *= reach * burst;
  vec3 tint = mix(vec3(1.0, 0.68, 0.72), vec3(1.0, 0.95, 0.94), smoothstep(0.25, 1.0, light));
  color = mix(color, tint, clamp(light * 0.95, 0.0, 0.96));
  color += vec3(0.1, 0.05, 0.05) * burst * bundle * reach;
  gl_FragColor = vec4(color, 1.0);
}`;

export function createBackdrop() {
  const uniforms = {
    big: { value: createBigCards() },
    small: { value: createSmallCards() },
    wall: { value: 0 },
    rows: { value: SMALL.rows.map(() => 0) },
    columns: { value: SMALL.columns.map(() => 0) },
    shown: { value: SMALL.columns.map(({ speed }) => (speed ? 1 : 0)) },
    places: { value: BIG.boxes.map(() => new THREE.Vector2()) },
    cards: { value: createCards() },
    beams: { value: createBeamMap() },
    frame: { value: new THREE.Vector2(FRAME.width, FRAME.height) },
    cover: { value: new THREE.Vector2(FRAME.width, FRAME.height) },
    zoom: { value: 1 },
    shift: { value: new THREE.Vector2() },
    spin: { value: new THREE.Vector3() },
    burst: { value: 1 },
  };
  const root = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms,
      defines: {
        BIG_SIZE: `vec2(${BIG.width.toFixed(3)}, ${BIG.height.toFixed(3)})`,
        BIG_EVERY: `vec2(${BIG.everyX.toFixed(3)}, ${BIG.everyY.toFixed(3)})`,
        BIG_COUNT: BIG.boxes.length,
        SMALL_SIZE: SMALL.size.toFixed(3),
        LANES: SMALL.rows.length,
      },
      depthTest: true,
      depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }',
      fragmentShader,
    }),
  );
  root.frustumCulled = false;
  root.renderOrder = -10;
  return {
    root,
    resize(width, height) {
      uniforms.frame.value.set(width, height);
      const scale = Math.max(width / FRAME.width, height / FRAME.height);
      uniforms.cover.value.set(FRAME.width * scale, FRAME.height * scale);
    },
    update(now, pose) {
      const t = wallTimeAt(now);
      const spin = raysAt(now);
      uniforms.spin.value.set(spin.turn, spin.back, spin.out);
      const { rows, columns, boxes } = driftAt(t);
      uniforms.wall.value = ((t - REST_TIME) * WALL_SPEED) % (uniforms.cover.value.x * 2);
      uniforms.rows.value = rows;
      uniforms.columns.value = columns;
      boxes.forEach(([x, y], i) => uniforms.places.value[i].set(x, y));
      uniforms.zoom.value = 0.34 + 0.65 * Math.min(1, pose.zoom) + 0.01 * Math.sin((t - REST_TIME) * 0.4);
      uniforms.shift.value.set(pose.x * 0.5, pose.y * 0.5);
      uniforms.burst.value = streaksAt(now);
    },
  };
}
