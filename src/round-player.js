import { startOpening } from './show-cut.js';

export function play(createScene, { front: FRONT, back: BACK, flip: FLIP }) {
  const stage = document.getElementById('stage');
  const canvas = document.getElementById('scene');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  let scene = null;
  let time = 0;
  let last = null;
  let request = 0;
  let timer = 0;
  const frames = [];

  function halt() {
    cancelAnimationFrame(request);
    clearTimeout(timer);
    last = null;
  }

  function draw() {
    scene.render(time);
  }

  function tick(now) {
    if (last !== null) {
      frames.push(now - last);
      if (frames.length > 600) frames.shift();
      time += Math.min((now - last) / 1000, 0.05);
    }
    last = now;
    draw();
    request = requestAnimationFrame(tick);
  }

  function run() {
    halt();
    if (canvas.hidden || document.hidden) return;
    if (!calm.matches) {
      request = requestAnimationFrame(tick);
      return;
    }
    time = time < FLIP ? FRONT : BACK;
    draw();
    if (time === FRONT) timer = setTimeout(() => { time = BACK; draw(); }, 3000);
  }

  function replay() {
    time = 0;
    run();
  }

  function fit() {
    if (canvas.hidden) return;
    scene.resize(stage.clientWidth, stage.clientHeight, devicePixelRatio);
    draw();
  }

  try {
    scene = createScene(canvas);
    fit();
    scene.warm();
    startOpening();
    new ResizeObserver(fit).observe(stage);
    canvas.addEventListener('webglcontextlost', () => { halt(); canvas.hidden = true; });
    document.addEventListener('visibilitychange', run);
    calm.addEventListener('change', run);
    stage.addEventListener('click', replay);
    addEventListener('keydown', (event) => {
      if (event.repeat || (event.key !== ' ' && event.key !== 'Enter')) return;
      event.preventDefault();
      replay();
    });
    run();
    window.titleIntro = { get time() { return time; }, get frames() { return [...frames]; }, renderAt(value) { halt(); time = value; draw(); }, resume: run };
  } catch (error) {
    console.warn('Showing the words only:', error);
    canvas.hidden = true;
  }
}
