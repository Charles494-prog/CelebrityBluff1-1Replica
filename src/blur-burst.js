import { BURST } from './blur-burst-colours.js';

const LOOP = 24;
const COUNT = BURST.innerRadius.length;
const SOFTNESS = Array.from({ length: 11 }, (_, i) => 2 * (2 ** (i / 2) - 1));
const LONGEST_SIDE = 1920;
const TOP_RATIO = 1;

const VERTEX = `#version 300 es
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  gl_Position = vec4(p, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;

uniform sampler2D uColours;
uniform vec2 uView;
uniform vec2 uScale;
uniform vec2 uCentre;
uniform float uBend[6];
uniform float uPhase;
out vec4 outColour;

const float TAU = 6.283185307179586;
const int COUNT = ${COUNT};
const int LAST = ${SOFTNESS.length - 1};

float hash(ivec2 c, int seed) {
  uint h = uint(c.x) * 374761393u + uint(c.y) * 668265263u + uint(seed) * 2246822519u;
  h = (h ^ (h >> 13)) * 1274126177u;
  h = (h ^ (h >> 16)) * 2654435769u;
  return float(h >> 8) / 16777215.0;
}

float noise(vec2 p, ivec2 period, int seed) {
  vec2 cell = floor(p);
  vec2 f = p - cell;
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  ivec2 a = ivec2(mod(cell, vec2(period)) + 0.5) % period;
  ivec2 b = (a + 1) % period;
  float top = mix(hash(a, seed), hash(ivec2(b.x, a.y), seed), f.x);
  float low = mix(hash(ivec2(a.x, b.y), seed), hash(b, seed), f.x);
  return mix(top, low, f.y) * 2.0 - 1.0;
}

vec4 row(float turn, int y) {
  float x = turn * float(COUNT) - 0.5;
  float cell = floor(x);
  float f = x - cell;
  float g = 1.0 - f;
  vec4 w = vec4(g * g * g, 3.0 * f * f * f - 6.0 * f * f + 4.0, 3.0 * g * g * g - 6.0 * g * g + 4.0, f * f * f) / 6.0;
  int i = int(cell) + COUNT * 2;
  return texelFetch(uColours, ivec2((i - 1) % COUNT, y), 0) * w.x
    + texelFetch(uColours, ivec2(i % COUNT, y), 0) * w.y
    + texelFetch(uColours, ivec2((i + 1) % COUNT, y), 0) * w.z
    + texelFetch(uColours, ivec2((i + 2) % COUNT, y), 0) * w.w;
}

void main() {
  vec2 p = (vec2(gl_FragCoord.x, uView.y - gl_FragCoord.y) - uCentre * uView) * uScale;
  float r = length(p);
  float angle = r > 0.0 ? atan(p.y, p.x) : 0.0;
  float bend = 0.0;
  for (int k = 0; k < 3; k++) {
    float a = angle * float(k + 1);
    bend += uBend[k * 2] * cos(a) + uBend[k * 2 + 1] * sin(a);
  }
  float turn = (angle + bend * clamp(r / 500.0 - 1.0, -1.0, 0.8)) / TAU;

  float depth = log(r + 60.0);
  float away = smoothstep(30.0, 260.0, r);
  float wave = noise(vec2(turn * 9.0, depth * 1.3 - uPhase * 6.0), ivec2(9, 6), 1);
  float streak = noise(vec2(turn * 26.0, depth * 1.5 - uPhase * 8.0), ivec2(26, 8), 2);
  float fine = noise(vec2(turn * 61.0, depth * 1.3 - uPhase * 9.0), ivec2(61, 9), 3);
  float sway = 0.006 * sin(uPhase * TAU) + 0.003 * sin(uPhase * TAU * 2.0 + 1.0);
  float shifted = fract(turn + sway + away * 0.004 * wave);

  float spread = 40.7 * 38.0 * max(1.0 / max(r, 1.0) - 1.0 / 600.0, 0.0);
  float level = min(2.0 * log2(spread / 2.0 + 1.0), float(LAST));
  int low = min(int(level), LAST - 1);
  vec4 inner = mix(row(shifted, low), row(shifted, low + 1), level - float(low));
  vec4 outer = row(shifted, LAST + 1);
  vec3 colour = mix(inner.rgb, outer.rgb, clamp((r - inner.a) / (outer.a - inner.a), 0.0, 1.0));
  colour = mix(row(0.0, LAST + 2).rgb, colour, smoothstep(0.0, 170.0, r));
  colour *= 1.0 + away * (0.05 * wave + 0.09 * streak + 0.035 * fine);

  ivec2 pixel = ivec2(gl_FragCoord.xy);
  vec3 grain = vec3(
    hash(pixel, 11) + hash(pixel, 12),
    hash(pixel, 13) + hash(pixel, 14),
    hash(pixel, 15) + hash(pixel, 16)
  ) - 1.0;
  outColour = vec4(colour + grain / 255.0, 1.0);
}`;

function colours(hex) {
  return Array.from({ length: COUNT }, (_, i) =>
    [0, 2, 4].map((at) => parseInt(hex.slice(i * 6 + at, i * 6 + at + 2), 16) / 255));
}

function soften(list, spread) {
  if (!spread) return list;
  const reach = Math.ceil(spread * 3);
  return list.map((_, i) => {
    const sum = [0, 0, 0];
    let total = 0;
    for (let d = -reach; d <= reach; d++) {
      const weight = Math.exp(-0.5 * (d / spread) ** 2);
      const colour = list[(((i + d) % COUNT) + COUNT) % COUNT];
      total += weight;
      colour.forEach((v, c) => { sum[c] += v * weight; });
    }
    return sum.map((v) => v / total);
  });
}

function table() {
  const inner = colours(BURST.inner);
  const outer = colours(BURST.outer);
  const mean = [0, 1, 2].map((c) => inner.reduce((sum, v) => sum + v[c], 0) / COUNT);
  const rows = [...SOFTNESS.map((spread) => soften(inner, spread)), outer, inner.map(() => mean)];
  return new Float32Array(rows.flatMap((list, y) => list.flatMap((colour, i) =>
    [...colour, (y === SOFTNESS.length ? BURST.outerRadius : BURST.innerRadius)[i]])));
}

function build(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindVertexArray(gl.createVertexArray());
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, COUNT, SOFTNESS.length + 2, 0, gl.RGBA, gl.FLOAT, table());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  const at = (name) => gl.getUniformLocation(program, name);
  gl.uniform2f(at('uCentre'), BURST.centre[0] / BURST.size[0], BURST.centre[1] / BURST.size[1]);
  gl.uniform1fv(at('uBend'), BURST.bend);
  return { view: at('uView'), scale: at('uScale'), phase: at('uPhase') };
}

export function playBurst(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false });
  let places = gl && build(gl);
  if (!places) return null;

  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let time = 0;
  let last = null;
  let request = 0;
  let held = false;
  let lost = false;

  function draw() {
    if (lost) return;
    gl.uniform1f(places.phase, (((time % LOOP) + LOOP) % LOOP) / LOOP);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function fit() {
    const wide = canvas.clientWidth;
    const high = canvas.clientHeight;
    if (!wide || !high || lost) return;
    const ratio = Math.min(devicePixelRatio || 1, TOP_RATIO, LONGEST_SIDE / Math.max(wide, high));
    const width = Math.max(1, Math.round(wide * ratio));
    const height = Math.max(1, Math.round(high * ratio));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const x = BURST.size[0] / width;
    const y = BURST.size[1] / height;
    const even = Math.sqrt(x * y);
    gl.viewport(0, 0, width, height);
    gl.uniform2f(places.view, width, height);
    gl.uniform2f(places.scale, Math.sqrt(x * even), Math.sqrt(y * even));
    draw();
  }

  function tick(now) {
    if (last !== null) time += Math.min((now - last) / 1000, 0.05);
    last = now;
    draw();
    request = requestAnimationFrame(tick);
  }

  function run() {
    cancelAnimationFrame(request);
    last = null;
    if (held || lost || document.hidden || calm.matches) return;
    request = requestAnimationFrame(tick);
  }

  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    lost = true;
    run();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    places = build(gl);
    lost = !places;
    fit();
    run();
  });
  document.addEventListener('visibilitychange', run);
  calm.addEventListener('change', run);
  new ResizeObserver(fit).observe(canvas);
  fit();
  run();

  return {
    renderAt(t) {
      held = true;
      run();
      time = t;
      draw();
    },
  };
}
