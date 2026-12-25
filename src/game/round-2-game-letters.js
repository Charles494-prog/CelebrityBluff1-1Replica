const LINE = 1.2;
const BLINK = 750;
export const LETTER_TIME = 45;

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const lettersIn = (text) => text.replaceAll(/\s/g, '').length;

export function createLetters(host) {
  const line = document.createElement('div');
  line.className = 'war-text';
  let current = null;
  let timer = 0;
  let blink = null;

  function layout(word, text) {
    const tall = innerHeight > innerWidth;
    const words = text.split(' ');
    return (tall ? words.map(() => 1) : word.rows).map((count) => words.splice(0, count).join(' ')).join('\n');
  }

  function fit(word) {
    const { width, height } = host.getBoundingClientRect();
    const tall = innerHeight > innerWidth;
    const unit = Math.min(innerWidth / 100, innerHeight / 56.25);
    const shown = line.textContent;
    host.style.fontSize = '100px';
    const widest = Math.max(...[word.answer, ...word.scrambles].map((text) => {
      line.textContent = layout(word, text);
      return line.offsetWidth / 100;
    }));
    line.textContent = shown;
    const rows = layout(word, word.answer).split('\n').length;
    const cap = tall ? innerWidth * 0.26 : (word.size / 9.6) * unit;
    host.style.fontSize = `${Math.min(cap, width / widest, height / (rows * LINE))}px`;
  }

  function write(count) {
    let seen = 0;
    const text = layout(current.word, current.text);
    let end = 0;
    while (end < text.length && seen < count) {
      if (/\S/.test(text[end])) seen += 1;
      end += 1;
    }
    line.textContent = text.slice(0, end);
  }

  function clear() {
    cancelAnimationFrame(timer);
    timer = 0;
    blink?.cancel();
    blink = null;
    line.textContent = '';
    line.remove();
    current = null;
  }

  function flash(delay) {
    if (calm.matches) return;
    const frames = [0, 1, 0, 1, 0, 1, 1].map((opacity) => ({ opacity, easing: 'steps(1, end)' }));
    blink = host.animate(frames, { duration: BLINK * 6, delay });
  }

  return {
    clear,
    show(word, text, { typed, flashing }) {
      clear();
      host.append(line);
      current = { word, text };
      fit(word);
      host.setAttribute('aria-label', text);
      const count = lettersIn(text);
      if (!typed || calm.matches) write(count);
      else {
        const start = performance.now();
        const type = (now) => {
          const done = Math.min(count, 1 + Math.floor(Math.max(0, now - start) / LETTER_TIME));
          write(done);
          timer = done < count ? requestAnimationFrame(type) : 0;
        };
        type(start);
      }
      if (flashing) flash(count * LETTER_TIME + word.answerHold);
    },
    resize() {
      if (!current) return;
      const count = lettersIn(line.textContent);
      fit(current.word);
      write(count);
    },
  };
}
