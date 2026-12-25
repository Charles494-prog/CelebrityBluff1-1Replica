export function make(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  Object.entries(props).forEach(([key, value]) => {
    if (key === 'onclick') node.addEventListener('click', value);
    else node.setAttribute(key, value);
  });
  if (tag === 'button') node.type = 'button';
  node.append(...children);
  return node;
}

export function sureButton(label, question, work) {
  let asked = -Infinity;
  let timer = 0;
  const node = make('button', { class: 'quiet', onclick() {
    const since = performance.now() - asked;
    if (since < 500) return;
    clearTimeout(timer);
    if (since < 5_000) {
      work();
      return;
    }
    asked = performance.now();
    node.textContent = question;
    node.classList.add('sure');
    timer = setTimeout(() => {
      asked = -Infinity;
      node.textContent = label;
      node.classList.remove('sure');
    }, 5_000);
  } }, label);
  return node;
}

export function createFields({ problems, changed }) {
  const problemAt = (path) => problems.find((problem) => problem.path === path);

  function box(path, label, control, { tag = 'label', name = '' } = {}) {
    const problem = problemAt(path);
    const node = make(tag, { class: `field ${name}${problem ? ' wrong' : ''}` }, ...(label ? [make('span', {}, label)] : []), control);
    if (problem) node.append(make('em', {}, problem.text));
    return node;
  }

  function solved(path, node) {
    const at = problems.indexOf(problemAt(path));
    if (at >= 0) problems.splice(at, 1);
    const holder = node.closest('.field');
    holder?.classList.remove('wrong');
    holder?.querySelector('em')?.remove();
    changed();
  }

  function text(path, label, item, key, { most, name = '', long = false, about = '', read = (value) => value, done = () => {} }) {
    const control = make(long ? 'textarea' : 'input', { maxlength: most, autocomplete: 'off', ...(long ? { rows: 3 } : { type: 'text' }), ...(about ? { 'aria-label': about } : {}) });
    control.value = item[key];
    control.addEventListener('input', () => {
      const value = read(control.value);
      if (String(value) !== control.value) {
        const at = control.selectionStart;
        control.value = value;
        control.setSelectionRange(at, at);
      }
      item[key] = value;
      solved(path, control);
      done(control);
    });
    return box(path, label, control, { name });
  }

  return { box, text, solved };
}
