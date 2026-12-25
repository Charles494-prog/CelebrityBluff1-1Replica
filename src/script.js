import * as THREE from 'three';
import { LINES, WRITING, liftAt, pointOn } from './strokes.js';
import { GLEAM, RELIGHT, gleam, settle, shrink, toX, toY } from './space.js';

const ACROSS = 12;
const LIFT = 0.84;
const INK = { from: WRITING.from - 0.02, span: WRITING.to - WRITING.from + 0.1 };
const FACE = { grow: 0, base: 0.19, height: 0.13 };
const EDGE = { grow: 3, base: 0.12, height: 0.06 };
const DEEP = { grow: 1.5, base: 0.075, height: 0.03, shift: [-3, 6] };

function withCaps(line) {
  const cap = (point, side) =>
    [0.98, 0.9, 0.75, 0.55, 0.3].map((s) => {
      const y = point.y + (point.dy * side * s * point.width) / 2;
      return {
        ...point,
        x: point.x + (point.dx * side * s * point.width) / 2,
        y,
        lift: point.tail ? liftAt(y) : 0,
        size: Math.sqrt(1 - s * s),
      };
    });
  const body = line.map((point) => ({ ...point, size: 1 }));
  return [...cap(line[0], -1), ...body, ...cap(line[line.length - 1], 1).reverse()];
}

function ribbon(line, { grow, base, height, shift = [0, 0] }) {
  const rows = withCaps(line.map((point) => ({ ...point, width: point.width + grow * 2 })));
  const position = [];
  const normal = [];
  const index = [];
  rows.forEach((row, r) => {
    for (let i = 0; i <= ACROSS; i++) {
      const s = -Math.cos((i / ACROSS) * Math.PI);
      const reach = (s * row.width * row.size) / 2;
      const rise = Math.sqrt(Math.max(0, 1 - s * s));
      position.push(
        toX(row.x - row.dy * reach + shift[0]),
        toY(row.y + row.dx * reach + shift[1]),
        base + row.lift * LIFT + height * rise * row.size,
      );
      normal.push(-row.dy * s, -row.dx * s, rise);
      if (r && i) {
        const a = r * (ACROSS + 1) + i;
        const b = a - ACROSS - 1;
        index.push(a, b, b - 1, a, b - 1, a - 1);
      }
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setIndex(index);
  geometry.userData.times = rows.map((row) => row.time);
  return settle(geometry);
}

function grow(mesh, t) {
  const { times } = mesh.geometry.userData;
  let low = 0;
  let high = times.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (times[middle] <= t) low = middle + 1;
    else high = middle;
  }
  mesh.visible = low > 1;
  mesh.geometry.setDrawRange(0, Math.max(0, low - 1) * ACROSS * 6);
}

function paint(body) {
  return new THREE.ShaderMaterial({
    uniforms: { ...gleam },
    side: THREE.DoubleSide,
    vertexShader: `
varying vec3 vPlace;
varying vec3 vFlat;
varying vec3 vTurned;
void main() {
  vPlace = (modelMatrix * vec4(position, 1.0)).xyz;
  vFlat = normal;
  vTurned = normalMatrix * normal;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
    fragmentShader: `
varying vec3 vPlace;
varying vec3 vFlat;
varying vec3 vTurned;
${RELIGHT}
${GLEAM}
void main() {
  vec3 n = normalize(vFlat);
  float lit = relight(normalize(vTurned), n);
  ${body}
  gl_FragColor.rgb = gleam(gl_FragColor.rgb, vPlace.xy);
}`,
  });
}

function createShadow() {
  const scale = 0.75;
  const area = { x: 270, y: 180, w: 1000, h: 420 };
  const cut = { x: 985, y: 437 };
  const layer = () => {
    const canvas = document.createElement('canvas');
    canvas.width = area.w * scale;
    canvas.height = area.h * scale;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.lineCap = ctx.lineJoin = 'round';
    return ctx;
  };
  const shade = layer();
  shade.shadowOffsetX = 3000;
  shade.shadowBlur = 7;
  shade.shadowColor = 'rgba(0,0,0,1)';
  const written = layer();
  for (const line of LINES) {
    line.forEach((point, i) => {
      if (!i) return;
      const before = line[i - 1];
      const passes = [
        [shade, -3000 - 6 * scale, 13 * scale, 3],
        [written, -7 * scale, 12 * scale, 44],
      ];
      for (const [ctx, x, y, extra] of passes) {
        const level = Math.round(THREE.MathUtils.clamp((point.time - INK.from) / INK.span, 0, 1) * 255);
        ctx.strokeStyle = ctx === written ? `rgb(${level},${level},${level})` : '#000';
        ctx.lineWidth = (point.width + extra) * scale;
        ctx.beginPath();
        ctx.moveTo((before.x - area.x) * scale + x, (before.y - area.y) * scale + y);
        ctx.lineTo((point.x - area.x) * scale + x, (point.y - area.y) * scale + y);
        ctx.stroke();
      }
    });
  }
  const { width, height } = shade.canvas;
  const alpha = shade.getImageData(0, 0, width, height).data;
  const times = written.getImageData(0, 0, width, height).data;
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = alpha[i * 4 + 3];
    data[i * 4 + 1] = times[i * 4 + 3] > 200 ? times[i * 4] : 255;
    data[i * 4 + 3] = 255;
  }
  const map = new THREE.DataTexture(data, width, height);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const now = { value: 0 };
  const root = new THREE.Group();
  for (const [z, onTail] of [[0.05, 0], [0.9, 1]]) {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry((area.w / 100) * shrink(z), (area.h / 100) * shrink(z)),
      new THREE.ShaderMaterial({
        uniforms: { now, map: { value: map }, onTail: { value: onTail } },
        transparent: true,
        depthWrite: false,
        vertexShader:
          'varying vec2 vUv; void main() { vUv = vec2(uv.x, 1.0 - uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `
uniform sampler2D map;
uniform float now;
uniform float onTail;
varying vec2 vUv;
void main() {
  vec2 px = vUv * vec2(${area.w.toFixed(1)}, ${area.h.toFixed(1)}) + vec2(${area.x.toFixed(1)}, ${area.y.toFixed(1)});
  float tail = step(${cut.x.toFixed(1)}, px.x) * step(${cut.y.toFixed(1)}, px.y);
  if (abs(tail - onTail) > 0.5) discard;
  vec4 data = texture2D(map, vUv);
  float shown = smoothstep(0.0, 0.05, now + 0.03 - (data.g * ${INK.span.toFixed(4)} + ${INK.from.toFixed(4)}));
  gl_FragColor = vec4(vec3(0.24, 0.0, 0.03), data.r * 0.66 * shown);
}`,
      }),
    );
    mesh.position.set(toX(area.x + area.w / 2) * shrink(z), toY(area.y + area.h / 2) * shrink(z), z);
    mesh.renderOrder = 5;
    root.add(mesh);
  }
  return { root, now };
}

export function createScript() {
  const root = new THREE.Group();
  const face = paint(`
  float pale = 0.7 * smoothstep(0.72, 1.0, dot(n.xy, normalize(vec2(0.8, -0.5))));
  float dusk = smoothstep(0.75, 1.0, dot(n.xy, normalize(vec2(-0.7, 0.7))));
  vec3 color = mix(vec3(1.0, 1.0, 0.13), vec3(1.0, 0.98, 0.55), pale);
  color = mix(color, vec3(0.97, 0.83, 0.06), dusk * 0.4);
  gl_FragColor = vec4(color * (1.0 + 0.55 * lit), 1.0);`);
  const edge = paint(`
  float warm = smoothstep(-0.2, 0.7, dot(n.xy, normalize(vec2(-0.5, 0.8))));
  gl_FragColor = vec4(mix(vec3(0.13, 0.02, 0.0), vec3(0.5, 0.12, 0.02), warm) * (1.0 + 0.4 * lit), 1.0);`);
  const deep = paint('gl_FragColor = vec4(vec3(0.1, 0.01, 0.01) * (1.0 + 0.2 * lit), 1.0);');

  const parts = [];
  for (const line of LINES) {
    for (const [material, shape] of [[deep, DEEP], [edge, EDGE], [face, FACE]]) {
      const mesh = new THREE.Mesh(ribbon(line, shape), material);
      mesh.renderOrder = 6;
      mesh.frustumCulled = false;
      parts.push(mesh);
      root.add(mesh);
    }
  }
  const ball = new THREE.SphereGeometry(1, 20, 12);
  const tips = [[face, FACE], [edge, EDGE], [deep, DEEP]].map(([material, shape]) => {
    const mesh = new THREE.Mesh(ball, material);
    mesh.renderOrder = 6;
    root.add(mesh);
    return { mesh, shape };
  });
  const shadow = createShadow();
  root.add(shadow.root);

  return {
    root,
    update(t) {
      shadow.now.value = t;
      parts.forEach((mesh) => grow(mesh, t));
      const line = LINES.find((l) => t >= l[0].time && t < l[l.length - 1].time);
      tips.forEach(({ mesh, shape }) => {
        mesh.visible = Boolean(line);
        if (!line) return;
        const pen = pointOn(line, t);
        const [sx, sy] = shape.shift ?? [0, 0];
        const z = shape.base + pen.lift * LIFT;
        const radius = (pen.width / 2 + shape.grow) / 100;
        mesh.position.set(toX(pen.x + sx) * shrink(z), toY(pen.y + sy) * shrink(z), z);
        mesh.scale.set(radius, radius, shape.height);
      });
    },
  };
}
