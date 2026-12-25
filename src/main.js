import { startOpening } from './show-cut.js';
import { stillTitle } from './still.js';
import { REST_TIME, START_TIME } from './timeline.js';
import { createTitleScene } from './title-scene.js';

const find = (id) => document.getElementById(id);
const stage = find('stage');
const canvas = find('scene');
const still = find('still');
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const asked = new URLSearchParams(location.search).get('t');
const frozen = asked?.trim() && Number.isFinite(Number(asked)) ? Math.max(START_TIME, Number(asked)) : null;

let title = null;
let time = START_TIME;
let last = null;
let request = 0;
const frames = [];

function halt() {
  cancelAnimationFrame(request);
  request = 0;
  last = null;
}

function showStill() {
  halt();
  if (!still.firstChild) still.innerHTML = stillTitle();
  canvas.hidden = true;
  still.hidden = false;
}

function draw() {
  title.render(time);
}

function tick(now) {
  if (last !== null) {
    const step = now - last;
    frames.push(step);
    if (frames.length > 600) frames.shift();
    time += Math.min(step / 1000, 0.05);
  }
  last = now;
  draw();
  request = requestAnimationFrame(tick);
}

function run() {
  halt();
  if (canvas.hidden) return;
  const fixed = frozen ?? (calm.matches ? REST_TIME : null);
  if (fixed !== null) {
    time = fixed;
    draw();
  } else if (!document.hidden) {
    request = requestAnimationFrame(tick);
  }
}

function fit() {
  if (canvas.hidden) return;
  title.resize(stage.clientWidth, stage.clientHeight, devicePixelRatio);
  draw();
}

function start() {
  try {
    title = createTitleScene(canvas);
  } catch (error) {
    console.warn('Showing the still title:', error);
    showStill();
    return;
  }
  fit();
  title.warm();
  startOpening();
  new ResizeObserver(fit).observe(stage);
  canvas.addEventListener('webglcontextlost', showStill);
  canvas.addEventListener('webglcontextrestored', () => {
    canvas.hidden = false;
    still.hidden = true;
    fit();
    title.warm();
    startOpening();
    time = REST_TIME;
    run();
  });
  document.addEventListener('visibilitychange', run);
  calm.addEventListener('change', run);
  run();
  window.titleIntro = {
    get time() {
      return time;
    },
    get frames() {
      return [...frames];
    },
    renderAt(value) {
      halt();
      time = value;
      draw();
    },
    resume: run,
  };
}

start();
