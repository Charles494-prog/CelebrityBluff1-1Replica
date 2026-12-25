export const TIMES = [10, 30, 60, 120];
export const LONGEST = 3_600;

export const clockText = (seconds) => (seconds < 100 ? String(seconds) : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`);

export function createTimer({ now = Date.now, saved = null } = {}) {
  let timer = null;
  if (Number.isInteger(saved?.total) && saved.total > 0 && saved.total <= LONGEST && Number.isFinite(saved.left)) {
    timer = { total: saved.total, left: Math.min(saved.left, saved.total * 1_000), until: Number.isFinite(saved.until) ? saved.until : null };
  }

  const remaining = () => (timer.until === null ? timer.left : Math.max(0, timer.until - now()));

  return {
    run(action) {
      const [name, seconds] = action.split(':');
      if (name === 'start') {
        const total = Number(seconds);
        if (!Number.isInteger(total) || total < 1 || total > LONGEST) return false;
        timer = { total, left: total * 1_000, until: now() + total * 1_000 };
        return true;
      }
      if (!timer) return false;
      if (name === 'stop') timer = null;
      else if (name === 'pause' && timer.until !== null && remaining() > 0) timer = { ...timer, left: remaining(), until: null };
      else if (name === 'resume' && timer.until === null) timer = { ...timer, until: now() + timer.left };
      else return false;
      return true;
    },
    share: () => (timer ? remaining() / (timer.total * 1_000) : 0),
    get state() {
      return timer && { total: timer.total, left: Math.ceil(remaining() / 1_000), running: timer.until !== null && remaining() > 0 };
    },
    get saved() {
      return timer;
    },
  };
}

export function drawTimer(node, timer) {
  const [pie, number] = [node.querySelector('.pie'), node.querySelector('b')];
  let was = '';
  function draw() {
    const { state } = timer;
    node.hidden = !state;
    if (state) {
      pie.style.strokeDashoffset = String(1 - timer.share());
      const text = clockText(state.left);
      if (text !== was) number.textContent = text;
      was = text;
      node.classList.toggle('over', state.left === 0);
      node.classList.toggle('long', text.length > 2);
    }
    requestAnimationFrame(draw);
  }
  draw();
}
