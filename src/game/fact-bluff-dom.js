export function element(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  Object.entries(props).forEach(([key, value]) => {
    if (value !== undefined && value !== false) node.setAttribute(key, value === true ? '' : value);
  });
  node.append(...children);
  return node;
}

const inWords = (text) => text.split(/(\s+)/).map((part) => (part.trim() ? element('span', { class: 'word' }, part) : part));

export function textBox(className, text, size, parts = inWords(text)) {
  return element('div', { class: `fit ${className}`, 'data-fit': size }, element('span', {}, ...parts));
}

function fitBox(box) {
  const text = box.firstElementChild;
  const style = getComputedStyle(box);
  const room = box.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
  const unit = Math.min(innerWidth / 100, (innerHeight * 16) / 900);
  const upright = innerHeight > innerWidth ? 2.4 : 1;
  const fits = (size) => {
    text.style.fontSize = `${size}px`;
    return text.offsetHeight <= room && text.scrollWidth <= text.clientWidth;
  };
  let low = 8;
  let high = Number(box.dataset.fit) * unit * upright;
  if (fits(high)) return;
  while (high - low > 0.5) {
    const middle = (low + high) / 2;
    if (fits(middle)) low = middle;
    else high = middle;
  }
  fits(low);
}

export function fitAll(root = document) {
  root.querySelectorAll('.fit').forEach(fitBox);
}

addEventListener('resize', () => fitAll());
['Anton', 'Gill Sans Ultra Bold', 'Montserrat Black', 'Mr Dafoe'].forEach((family) => document.fonts.load(`1em "${family}"`).catch(() => {}));
document.fonts.ready.then(() => fitAll());
document.fonts.addEventListener('loadingdone', () => fitAll());
