import { CONTENTS } from '../game/contents.js';
import { post } from './link.js';
import { FORMS } from './setup-forms.js';
import { make, sureButton } from './setup-parts.js';

const NOTES = {
  offline: 'Not saved: the show cannot be reached. Your changes are still here. Try again.',
  invalid: 'Not saved: something in the questions is not right.',
  none: 'This controller is not connected any more. Scan a new code.',
  'read-only': 'This show cannot save questions.',
};
const copy = (value) => JSON.parse(JSON.stringify(value));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function createEditor({ form, note, root, isShown }) {
  const content = CONTENTS[form.game];
  const store = `celebrity-bluff:draft:${form.game}`;
  let saved = null;
  let draft = null;
  let originals = null;
  let base = '';
  let newest = '';
  let set = 0;
  let problems = [];
  let here = [];
  let busy = false;
  let bar = {};

  const isChanged = () => Boolean(draft && !same(draft, saved));

  function remembered() {
    try {
      return JSON.parse(sessionStorage.getItem(store));
    } catch {
      return null;
    }
  }

  function keep() {
    try {
      if (isChanged()) sessionStorage.setItem(store, JSON.stringify({ base, draft }));
      else sessionStorage.removeItem(store);
    } catch {
      return;
    }
  }

  async function load() {
    let answer = null;
    try {
      answer = await (await fetch(`/api/questions/${form.game}`, { signal: AbortSignal.timeout(6_000) })).json();
    } catch {
      answer = null;
    }
    if (!answer?.originals) {
      if (!draft && isShown()) root.replaceChildren(make('p', { class: 'hint' }, 'The questions could not be opened.'), make('button', { onclick: load }, 'Try again'));
      return;
    }
    const kept = remembered();
    const old = kept && content.fits(kept.draft) ? kept : null;
    saved = answer.items;
    originals = answer.originals;
    newest = answer.version;
    base = old?.base ?? answer.version;
    draft = old?.draft ?? copy(saved);
    problems = [];
    set = Math.min(set, draft.length - 1);
    draw();
  }

  const tabName = (i) => form.nameOf?.(draft[i]) || `${form.noun} ${i + 1}`;

  function drawBar() {
    if (!bar.save) return;
    const changed = isChanged();
    if (form.nameOf) bar.tabs?.forEach((node, i) => { node.textContent = tabName(i); });
    bar.save.disabled = busy || !changed;
    bar.save.textContent = busy ? 'Saving…' : 'Save';
    bar.discard.hidden = !changed;
    bar.text.textContent = changed ? 'Changes are not saved yet' : 'Everything is saved';
  }

  function changed() {
    keep();
    drawBar();
  }

  function go(next) {
    set = next;
    draw();
  }

  async function save() {
    problems = content.findProblems(draft);
    if (problems.length) {
      go(problems[0].set);
      note(`Not saved: ${problems.length === 1 ? 'one thing is' : `${problems.length} things are`} missing or not right.`);
      const wrong = root.querySelector('.wrong');
      wrong?.scrollIntoView({ block: 'center' });
      wrong?.querySelector('input:not([hidden]), textarea, button')?.focus({ preventScroll: true });
      return;
    }
    busy = true;
    drawBar();
    const sent = content.clean(draft);
    const answer = await post(`/api/questions/${form.game}`, { items: sent, base });
    busy = false;
    if (answer.ok) {
      const before = JSON.stringify(sent);
      if (same(content.clean(draft), sent)) draft = JSON.parse(before);
      saved = JSON.parse(before);
      base = answer.version;
      newest = answer.version;
      keep();
      if (isShown()) draw();
      note(`Saved. ${form.title} uses this now.`);
      return;
    }
    if (answer.reason === 'questions-changed') {
      bar.clash.hidden = false;
      bar.clash.scrollIntoView({ block: 'center' });
    } else note(NOTES[answer.reason] ?? NOTES.offline);
    drawBar();
  }

  function discard() {
    draft = null;
    try {
      sessionStorage.removeItem(store);
    } catch {
      return;
    }
    load();
  }

  function settle() {
    problems = problems.filter((problem) => problem.set !== set || here.includes(problem));
  }

  function drawTabs() {
    const tabs = make('div', { class: 'sets', role: 'group', 'aria-label': `${form.noun}s` });
    bar.tabs = draft.map((_, i) => {
      const isWrong = problems.some((problem) => problem.set === i);
      return make('button', { 'aria-pressed': String(i === set), class: isWrong ? 'has-problem' : '', onclick() { settle(); go(i); } }, tabName(i));
    });
    tabs.append(...bar.tabs);
    if (draft.length < content.most) {
      tabs.append(make('button', { class: 'quiet', onclick() {
        settle();
        draft.push(form.blank(draft.at(-1)));
        go(draft.length - 1);
        changed();
      } }, form.add));
    }
    return tabs;
  }

  function drawMore() {
    const more = make('div', { class: 'more' });
    if (draft.length > content.least) {
      const name = `${form.noun.toLowerCase()} ${set + 1}`;
      more.append(sureButton(`Remove ${name}`, `Press again to remove ${name}`, () => {
        draft.splice(set, 1);
        problems = [];
        go(Math.min(set, draft.length - 1));
        changed();
      }));
    }
    if (!same(draft, originals)) {
      more.append(sureButton(form.back ?? form.clear ?? 'Put back the PowerPoint questions', form.clear ? 'Press again to clear all' : 'Press again to put them back', () => {
        draft = copy(originals);
        problems = [];
        go(0);
        changed();
        note(['tie-breaker', 'matira-matibay'].includes(form.game) ? 'The first statements are back. Press Save to use them.' : form.back ? 'The usual numbers are back. Press Save to use them.' : form.clear ? 'Everything is cleared. Press Save to use this.' : 'The PowerPoint questions are back. Press Save to use them.');
      }));
    }
    return more;
  }

  function draw() {
    if (!isShown()) return;
    here = problems.filter((problem) => problem.set === set);
    const redraw = (isSolved) => {
      settle();
      problems = problems.filter((problem) => problem.set !== set || !isSolved(problem.path));
      go(set);
      changed();
    };
    bar = {
      text: make('span'),
      save: make('button', { class: 'save', onclick: save }, 'Save'),
      discard: sureButton('Undo changes', 'Press again to undo all', discard),
      clash: make(
        'div',
        { class: 'alert', hidden: '' },
        make('strong', {}, 'Another controller saved other questions'),
        make('span', {}, 'Your changes are still here, but not saved.'),
        make('button', { onclick() { base = newest; save(); } }, 'Save mine'),
        make('button', { onclick: discard }, 'Use theirs'),
      ),
    };
    root.replaceChildren(...(content.most > 1 ? [drawTabs()] : []), ...form.draw(draft[set], { problems: here, changed, note, redraw, place: set }), drawMore(), bar.clash, make('div', { class: 'save-bar' }, bar.text, bar.discard, bar.save));
    drawBar();
  }

  return {
    open() {
      if (draft) draw();
      else {
        root.replaceChildren(make('p', { class: 'hint' }, 'Opening the questions…'));
        load();
      }
    },
    newest(version) {
      if (!version || version === newest) return;
      newest = version;
      if (draft && !busy && !isChanged()) load();
    },
  };
}

export function createSetup({ root, note }) {
  const body = make('div', { class: 'editor' });
  const games = make('div', { class: 'games', role: 'group', 'aria-label': 'Game' });
  let shown = null;
  const editors = Object.fromEntries(FORMS.map((form) => [form.game, createEditor({ form, note, root: body, isShown: () => shown === form.game })]));

  function choose(game) {
    note('');
    shown = game;
    [...games.children].forEach((node, i) => node.setAttribute('aria-pressed', String(FORMS[i].game === game)));
    editors[game].open();
  }

  games.append(...FORMS.map(({ game, title }) => make('button', { onclick: () => choose(game) }, title)));
  root.append(make('h2', {}, 'Set up questions'), make('p', { class: 'hint' }, 'The audience never sees this page. Save sends your changes to the big screen.'), games, body);

  return {
    open() {
      if (!shown) choose(FORMS[0].game);
    },
    newest(versions) {
      Object.entries(versions ?? {}).forEach(([game, version]) => editors[game]?.newest(version));
    },
  };
}
