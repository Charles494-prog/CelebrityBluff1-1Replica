import { SHAPES, TALL } from './word-shapes-data.js';

const NS = 'http://www.w3.org/2000/svg';

export function wordShape(word) {
  const { wide, path } = SHAPES[word];
  const node = document.createElementNS(NS, 'svg');
  const line = document.createElementNS(NS, 'path');
  node.setAttribute('class', 'shape');
  node.setAttribute('viewBox', `0 ${-(TALL + 1000) / 2} ${wide} 1000`);
  node.setAttribute('role', 'img');
  node.setAttribute('aria-label', word);
  node.style.width = `${wide / 1000}em`;
  line.setAttribute('d', path);
  node.append(line);
  return node;
}
