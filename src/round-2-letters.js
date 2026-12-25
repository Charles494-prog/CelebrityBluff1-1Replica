import * as THREE from 'three';
import { HEAVY } from './round-letters.js';
import { ROOM, createSpot } from './round-2-room.js';
import { WAR, duelAt, spotFightAt } from './round-2-time.js';
import { draw, skin } from './round-sign.js';

const NAMES = 'BCDGHJKLMNPQRSTVWXYZ';
const PAINT = [['#ffffff', '#a9a3ad'], ['#ffc21a', '#a86400'], ['#26262e', '#0c0c12'], ['#ff8a1f', '#9c3a06']];
const PLACES = [[-6.5, 3.5, -7], [6.7, 3.3, -7.5], [-8.7, -0.4, -9.5], [8.7, -0.3, -9], [0.4, 4.9, -10]];
const SPOT = { z: -6, apart: 2.6, size: 1.45 };

const pick = (seed) => {
  const v = Math.sin(seed * 91.7 + 3.1) * 43758.5453;
  return v - Math.floor(v);
};

const cache = new Map();
function shapeOf(name) {
  if (!cache.has(name)) {
    const path = new THREE.ShapePath();
    const { wide, path: commands } = HEAVY[name];
    draw(path, commands, (x, y) => [(x - wide / 2) * 0.92, y]);
    const geometry = new THREE.ExtrudeGeometry(path.toShapes(), { depth: 0.3, curveSegments: 8, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.02, bevelSegments: 2 });
    cache.set(name, geometry.translate(0, 0.02, -0.15));
  }
  return cache.get(name);
}

const paints = PAINT.map(([face, side]) => [skin(face, 0.12), skin(side, 0.25)]);

function fighter() {
  const mesh = new THREE.Mesh(shapeOf('A'), paints[0]);
  const root = new THREE.Group();
  root.add(mesh);
  return {
    root,
    wear(seed) {
      mesh.geometry = shapeOf(NAMES[Math.floor(pick(seed) * NAMES.length)]);
      mesh.material = paints[Math.floor(pick(seed + 500) * PAINT.length)];
    },
    middle(on) {
      mesh.position.y = on ? -0.5 : 0;
    },
  };
}

function sparks(count = 22) {
  const since = { value: -1 };
  const scale = { value: 1 };
  const place = [];
  for (let i = 0; i < count; i++) {
    const angle = pick(i + 900) * 2 * Math.PI;
    const fast = 1.4 + 3.2 * pick(i + 950);
    place.push(Math.cos(angle) * fast, Math.sin(angle) * fast, (pick(i + 990) - 0.3) * 2.4);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(place, 3));
  const points = new THREE.Points(
    geometry,
    new THREE.ShaderMaterial({
      uniforms: { since, scale },
      transparent: true,
      depthWrite: false,
      vertexShader: `
uniform float since;
uniform float scale;
varying float vLeft;
void main() {
  float go = 1.0 - exp(-since * 5.0);
  vec3 p = position * go * 0.55 - vec3(0.0, 3.0 * since * since, 0.0);
  vLeft = 1.0 - since / 0.55;
  vec4 eye = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * eye;
  gl_PointSize = max(0.0, vLeft) * scale * 0.2 / -eye.z;
}`,
      fragmentShader: `
varying float vLeft;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  if (r > 1.0 || vLeft <= 0.0) discard;
  gl_FragColor = vec4(mix(vec3(1.0, 0.75, 0.25), vec3(1.0, 1.0, 0.92), 1.0 - r), (1.0 - r * r) * min(1.0, vLeft * 2.0));
}`,
    }),
  );
  points.frustumCulled = false;
  return {
    points,
    scale,
    at(time) {
      points.visible = time >= 0 && time < 0.55;
      since.value = time;
    },
  };
}

export function createFighters() {
  const root = new THREE.Group();
  const spots = Array.from({ length: WAR.spots }, (_, i) => {
    const place = new THREE.Group();
    place.position.set((i - (WAR.spots - 1) / 2) * SPOT.apart, ROOM.low, SPOT.z);
    const floor = createSpot();
    floor.mesh.position.y = 0.02;
    const parts = { floor, comer: fighter(), holder: fighter(), clash: sparks(), win: sparks(30) };
    place.add(floor.mesh, parts.comer.root, parts.holder.root, parts.clash.points, parts.win.points);
    root.add(place);
    return { ...parts, seen: null };
  });
  const duels = Array.from({ length: WAR.duels }, (_, i) => {
    const place = new THREE.Group();
    place.position.set(...PLACES[i]);
    const pair = [fighter(), fighter()];
    pair.forEach((one, side) => {
      one.wear(i * 17 + side * 5 + 40);
      one.middle(true);
      place.add(one.root);
    });
    const clash = sparks();
    place.add(clash.points);
    root.add(place);
    return { place, pair, clash };
  });
  const all = [...spots.flatMap((s) => [s.clash, s.win]), ...duels.map((d) => d.clash)];

  return {
    root,
    fit(pixels) {
      all.forEach((one) => { one.scale.value = pixels; });
    },
    update(t, shake) {
      spots.forEach((s, i) => {
        const fight = spotFightAt(i, t);
        if (s.seen !== fight.round) {
          s.seen = fight.round;
          s.holder.wear(i * 31 + fight.round);
          s.comer.wear(i * 31 + fight.round + 1);
        }
        for (const [one, { x, y, z, lean, shown }] of [[s.comer, fight.comer], [s.holder, fight.holder]]) {
          one.root.visible = shown;
          one.root.position.set(x, y + 0.05, z);
          one.root.rotation.set(0, 0.18 * fight.side, lean);
          one.root.scale.setScalar(SPOT.size);
        }
        const middle = fight.side * 0.55;
        s.clash.points.position.set(middle, 0.9, 0.5);
        s.win.points.position.set(middle * 0.4, 0.9, 0.5);
        s.clash.at(fight.hits[0]);
        s.win.at(fight.hits[1]);
        s.floor.glow.value = Math.max(0, Math.exp(-3 * Math.max(0, fight.hits[1])) * (fight.hits[1] >= 0 ? 1 : 0));
      });
      duels.forEach(({ place, pair, clash }, i) => {
        const { apart, angle, hit, knock } = duelAt(i, t);
        const out = 1 + 0.5 * shake;
        place.position.set(PLACES[i][0] * out, PLACES[i][1] * out + 0.2 * Math.sin(t * 0.9 + i), PLACES[i][2]);
        place.rotation.z = angle;
        pair.forEach(({ root: one }, side) => {
          const way = side ? 1 : -1;
          one.position.x = way * apart;
          one.rotation.set(0, -way * 0.35, -way * (0.28 - knock) - angle * 0.5);
          one.scale.setScalar(1.55);
        });
        clash.at(hit);
      });
    },
  };
}
