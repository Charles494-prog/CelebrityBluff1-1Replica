export function createClock(ring, now = () => performance.now()) {
  let timer = null;
  let left = 0;
  let since = 0;

  const stop = () => {
    clearTimeout(timer);
    timer = null;
  };

  const clock = {
    get left() {
      return left;
    },
    get running() {
      return timer !== null;
    },
    go() {
      if (timer !== null || left <= 0) return;
      since = now();
      timer = setTimeout(() => {
        timer = null;
        left = 0;
        ring();
      }, left);
    },
    hold() {
      if (timer === null) return;
      left = Math.max(1, left - (now() - since));
      stop();
    },
    set(ms) {
      stop();
      left = ms;
    },
    clear() {
      clock.set(0);
    },
  };
  return clock;
}
