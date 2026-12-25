const switched = () => typeof location !== 'undefined' && new URLSearchParams(location.search).has('cut');
let started = 0;

export function startOpening() {
  started += 1;
}

export function withoutDarkStart(darkAt, isSwitched = switched()) {
  let isOpening = isSwitched;
  let seen = started;
  return (t) => {
    if (seen !== started) {
      seen = started;
      isOpening = isSwitched;
    }
    const dark = darkAt(t);
    if (dark === 0) isOpening = false;
    return isOpening ? 0 : dark;
  };
}
