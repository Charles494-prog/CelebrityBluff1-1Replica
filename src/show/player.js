import { randomId } from './link.js';
import { createScores } from './scores.js';
import { forgetGames } from './forget-games.js';
import { PAGES, findPage } from './pages.js';

const FADE = 500;
const pause = (time) => new Promise((done) => setTimeout(done, time));
const painted = (view) => new Promise((done) => view.requestAnimationFrame(() => view.requestAnimationFrame(done)));
const fadeOut = (node) => node.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE, easing: 'ease-in-out', fill: 'forwards' }).finished;

export function createPlayer({ frame: first, cover, idle, timer, onChange, onKey, onMove }) {
  const boot = randomId(10);
  let frame = first;
  let coming = null;
  let turn = 0;
  let loads = 0;
  let page = null;
  let black = false;
  let loading = false;
  let seenActions = '[]';
  let sent = '';
  const isOld = new Set();

  const inside = () => frame.contentWindow;
  const game = () => (loading || !page ? null : inside().game ?? null);

  const scores = createScores({ storage: localStorage, onScreen: () => (game()?.name === 'scoreboard' ? game() : null) });

  let given = null;
  let from = null;

  function look(bump = false) {
    const now = game();
    const actions = (now?.actions() ?? []).map(({ id, label, main, key, mark, used, truth }) => ({
      id: String(id),
      label: String(label).slice(0, 300),
      main: Boolean(main),
      key: key ? String(key) : null,
      mark: mark ?? '',
      used: Boolean(used),
      truth: truth ?? '',
    }));
    const list = JSON.stringify(actions);
    if (bump || list !== seenActions) turn += 1;
    seenActions = list;
    const answer = String(now?.answer?.() ?? '').slice(0, 200);
    const note = String(now?.note?.() ?? '').slice(0, 300);
    const card = now?.worth?.() ?? null;
    const worth = card && { amount: card.amount, given: card.key === given?.key ? given.by : '', left: card.left };
    const stage = { page, from, answer, note, worth, timer: timer.state, black, loading, sound: navigator.userActivation?.hasBeenActive ?? true, rev: `${boot}-${turn}`, actions, ...scores.state };
    const text = JSON.stringify(stage);
    if (text === sent) return stage;
    sent = text;
    onChange(stage);
    return stage;
  }

  function dress() {
    cover.classList.toggle('on', black);
  }

  function focus() {
    if (page && !loading && !document.querySelector('dialog[open]')) inside().focus();
  }

  function attach() {
    const view = inside();
    const style = view.document.createElement('style');
    style.textContent = '.show-still, .show-still * { cursor: none !important; }';
    view.document.head.append(style);
    view.addEventListener('keydown', (event) => {
      if (!onKey(event)) event.stopImmediatePropagation();
    }, true);
    view.addEventListener('click', (event) => event.stopImmediatePropagation(), true);
    view.addEventListener('pointermove', onMove);
  }

  async function open(id) {
    const { file, kind } = findPage(id);
    if (id === PAGES[0].id && page && page !== id) from = page;
    loads += 1;
    const mine = loads;
    page = id;
    black = false;
    loading = true;
    dress();
    look(true);
    coming?.remove();
    const next = frame.cloneNode(false);
    coming = next;
    next.removeAttribute('id');
    next.hidden = false;
    next.inert = false;
    frame.inert = true;
    const loaded = new Promise((done) => next.addEventListener('load', done, { once: true }));
    next.src = `/${file}?cut`;
    document.body.prepend(next);
    await Promise.race([loaded, pause(10_000)]);
    if (mine !== loads) return;
    const isReady = () => (kind === 'game' ? next.contentWindow?.game : next.contentWindow?.titleIntro);
    for (let tries = 0; tries < 200 && mine === loads && !isReady(); tries += 1) await pause(20);
    if (mine !== loads) return;
    await Promise.race([painted(next.contentWindow), pause(500)]);
    if (mine !== loads) return;
    const old = frame;
    old.removeAttribute('id');
    next.id = 'frame';
    frame = next;
    coming = null;
    fadeOut(old).then(() => old.remove());
    fadeOut(idle).then(() => { idle.hidden = true; });
    attach();
    loading = false;
    dress();
    focus();
    look(true);
    isOld.forEach(refresh);
    isOld.clear();
  }

  function refresh(name) {
    if (loading) isOld.add(name);
    else if (game()?.name === name) game().refresh?.();
  }

  function setBlack(on) {
    if (on === black) return;
    black = on;
    dress();
    look(true);
  }

  function run({ name, page: wanted, on, action, rev }) {
    if (name === 'black') {
      setBlack(on);
      return { ok: true };
    }
    if (name === 'score') {
      if (loading && page === 'scoreboard') return { ok: false, reason: 'loading' };
      const isAward = /^(win|lose):/.test(action);
      const card = loading ? null : game()?.worth?.();
      const isGiven = Boolean(card) && card.key === given?.key;
      if (action === 'nobody') {
        if (!card || (isGiven && given.by === 'points')) return { ok: false, reason: 'nothing' };
        given = isGiven ? null : { key: card.key, by: 'nobody' };
        return { ok: true };
      }
      if (isAward && (!card || isGiven)) return { ok: false, reason: 'nothing' };
      if (!scores.run(action)) return { ok: false, reason: 'nothing' };
      if (isAward) given = { key: card.key, by: 'points' };
      else if (action === 'undo') given = null;
      return { ok: true };
    }
    if (name === 'restart-all') {
      if (loading) return { ok: false, reason: 'loading' };
      forgetGames(sessionStorage);
      timer.run('stop');
      given = null;
      from = null;
      scores.run('fresh');
      if (page && findPage(page).kind === 'game' && !findPage(page).ownRestart) game()?.restart();
      look(true);
      return { ok: true };
    }
    if (name === 'timer') return timer.run(action) ? { ok: true } : { ok: false, reason: 'nothing' };
    const now = look();
    const isStale = rev !== now.rev;
    if (name === 'page') {
      if (isStale && wanted === page) return { ok: false, reason: 'changed' };
      if (wanted === page) setBlack(false);
      else {
        if (timer.state?.left === 0) timer.run('stop');
        const isAfterWar = page === 'word-war' || (page === PAGES[0].id && from === 'word-war');
        if (isAfterWar && findPage(wanted).isFinal) scores.run('reset-all');
        open(wanted);
      }
      return { ok: true };
    }
    if (loading) return { ok: false, reason: 'loading' };
    if (isStale) return { ok: false, reason: 'changed' };
    if (name === 'replay') {
      if (!page || findPage(page).kind !== 'intro') return { ok: false, reason: 'nothing' };
      open(page);
      return { ok: true };
    }
    const playing = game();
    if (!playing || !['act', 'undo', 'restart'].includes(name)) return { ok: false, reason: 'nothing' };
    if (name === 'act' ? playing.act(action) === false : playing[name]() === false) return { ok: false, reason: 'nothing' };
    if (name === 'restart' || action === 'again') given = null;
    look(true);
    return { ok: true };
  }

  setInterval(look, 120);
  dress();
  return {
    run,
    open,
    setBlack,
    refresh,
    focus,
    look,
    stop: () => [frame, coming].forEach((one) => one?.remove()),
    get page() {
      return page;
    },
    get black() {
      return black;
    },
    get rev() {
      return look().rev;
    },
    still: (on) => {
      if (page && !loading) inside().document?.documentElement?.classList.toggle('show-still', on);
    },
  };
}
