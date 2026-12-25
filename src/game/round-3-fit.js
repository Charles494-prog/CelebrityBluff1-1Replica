const fitted = new Map();

function size(box, text, most) {
  text.style.fontSize = '6px';
  const style = getComputedStyle(box);
  const high = box.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
  if (high <= 0 || !text.clientWidth) return;
  let low = 6;
  let top = Math.max(low, most());
  const fits = (px) => {
    text.style.fontSize = `${px}px`;
    return text.offsetHeight <= high && text.scrollWidth <= text.clientWidth;
  };
  if (fits(top)) return;
  while (top - low > 0.5) {
    const middle = (low + top) / 2;
    if (fits(middle)) low = middle;
    else top = middle;
  }
  text.style.fontSize = `${low}px`;
}

export function fitAll() {
  fitted.forEach(({ text, most }, box) => {
    if (box.isConnected) size(box, text, most);
    else fitted.delete(box);
  });
}

export function fit(box, text, most) {
  fitted.set(box, { text, most });
  if (box.isConnected) size(box, text, most);
}

export const unit = () => Math.min(innerWidth / 100, innerHeight / 56.25);
export const isTall = () => innerWidth < innerHeight;

addEventListener('resize', fitAll);
document.fonts.ready.then(fitAll);
document.fonts.addEventListener('loadingdone', fitAll);
