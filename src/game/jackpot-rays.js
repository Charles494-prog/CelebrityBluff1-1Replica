import * as THREE from 'three';

const vertexShader = `
varying vec2 vPlace;
void main() {
  vPlace = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const fragmentShader = `
uniform float clock;
uniform float amount;
uniform float reach;
varying vec2 vPlace;
float beams(float angle, float count, float sharp) {
  return pow(0.5 + 0.5 * cos(angle * count), sharp);
}
void main() {
  float r = length(vPlace);
  float a = atan(vPlace.y, vPlace.x);
  float right = beams(a + clock * 0.32, 9.0, 5.0);
  float left = beams(a - clock * 0.24 + 0.4, 7.0, 7.0);
  float thin = beams(a + clock * 0.11 + 1.1, 23.0, 14.0) * beams(a - clock * 0.4, 4.0, 1.5);
  float out1 = 1.0 - smoothstep(reach - 3.0, reach, r);
  float fade = out1 * exp(-r * 0.05);
  float light = (right * 0.72 + left * 0.62 + thin * 0.8) * fade;
  float glow = exp(-r * r * 0.01) * 0.5 * out1;
  vec3 color = mix(vec3(1.0, 0.72, 0.12), vec3(1.0, 0.97, 0.8), clamp(left + thin + glow * 0.6, 0.0, 1.0));
  gl_FragColor = vec4(color, clamp(light + glow, 0.0, 0.88) * amount);
}`;

export function createRays() {
  const uniforms = { clock: { value: 0 }, amount: { value: 0 }, reach: { value: 0 } };
  const root = new THREE.Mesh(
    new THREE.PlaneGeometry(90, 90),
    new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false }),
  );
  root.position.z = -7;
  root.renderOrder = -10;
  let last = 0;
  return {
    root,
    update(t, isOn, since) {
      const passed = Math.max(0, t - last);
      last = t;
      uniforms.clock.value = t;
      if (isOn) {
        uniforms.reach.value = Math.max(0, Math.min(46, since * 32));
        uniforms.amount.value = since > 0 ? 1 : 0;
      } else uniforms.amount.value = Math.max(0, uniforms.amount.value - (passed || 1) * 2.5);
      root.visible = uniforms.amount.value > 0;
    },
  };
}
