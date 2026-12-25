export const CENTER = [672.5, 496];
export const DISTANCE = 13.6;
export const UNIT = 100;

export const shrink = (z) => 1 - z / DISTANCE;
export const toX = (px) => (px - CENTER[0]) / UNIT;
export const toY = (py) => (CENTER[1] - py) / UNIT;

export function settle(geometry) {
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const k = shrink(position.getZ(i));
    position.setX(i, position.getX(i) * k);
    position.setY(i, position.getY(i) * k);
  }
  return geometry;
}

export const RELIGHT = `
float relight(vec3 turned, vec3 flat3) {
  vec3 lamp = normalize(vec3(-0.55, 0.5, 0.67));
  float gloss = pow(max(dot(turned, lamp), 0.0), 6.0) - pow(max(dot(flat3, lamp), 0.0), 6.0);
  float turnedBy = smoothstep(0.16, 0.6, distance(turned, flat3));
  return max(-0.28, dot(turned, lamp) - dot(flat3, lamp) + gloss * 0.8) * turnedBy;
}`;

export const gleam = { gleamAt: { value: 0 }, gleamLight: { value: 0 } };
export const GLEAM_TILT = 0.32;
export const GLEAM = `
uniform float gleamAt;
uniform float gleamLight;
vec3 gleam(vec3 color, vec2 place) {
  float away = place.x - place.y * ${GLEAM_TILT.toFixed(2)} - gleamAt;
  float wide = exp(-away * away * 0.9);
  float core = exp(-away * away * 9.0) + 0.6 * exp(-pow(abs(away) - 0.85, 2.0) * 60.0);
  color = mix(color, color * vec3(1.02, 0.8, 0.5), wide * 0.6 * gleamLight);
  return mix(color, vec3(1.0, 0.985, 0.88), min(core, 1.0) * 0.72 * gleamLight);
}`;
