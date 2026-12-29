import { randomId } from './link.js';
import { createScores } from './scores.js';
import { forgetGames } from './forget-games.js';
import { PAGES, findPage } from './pages.js';
import { isOver, talkAfter } from './guide.js';
import { createHistory } from './history.js';
import { leadOf } from './lead.js';
import { fromAfter, isAfterWar, returnTo } from './route.js';
import { USUAL, jackpot } from '../game/jackpot-content.js';
import { loadQuestions } from '../game/load-questions.js';

const FADE = 500;
const STOPS = ['main-intro', 'scoreboard'];
const UNNOTED = ['pause', 'resume'];
const pause = (time) => new Promise((done) => setTimeout(done, time));
const painted = (view) => new Promise((done) => view.requestAnimationFrame(() => view.requestAnimationFrame(done)));
const fadeOut = (node) => node.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE, easing: 'ease-in-out', fill: 'forwards' }).finished;

export function createPlayer({ frame: first, cover, idle, timer, tellBuzzer = async () => ({ ok: false }), isReady = () => true, onChange, onKey, onMove }) {
  const boot = randomId(10);
  let frame = first;
  let coming = null;
  let changes = 0;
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

  let nobody = null;
  let from = null;
  let turn = null;
  let talk = null;
  let over = false;
  let finalist = null;
  let peek = null;
  let history = createHistory();
  let engine = null;
  let prizes = USUAL[0];
  let buzzer = null;
  let settled = -1;
  let isQuiet = false;
  let clocked = null;
  let isClockOn = false;

  const placeNow = () => ({ from, turn, nobody, talk, over, finalist, peek });

  function putPlace(place) {
    from = findPage(place?.from)?.id ?? null;
    turn = place?.turn ?? null;
    nobody = place?.nobody ?? null;
    talk = typeof place?.talk === 'string' ? place.talk : null;
    over = place?.over === true;
    finalist = place?.finalist ?? null;
    peek = findPage(place?.peek?.page) ? place.peek : null;
  }

  async function loadPrizes() {
    [prizes] = await loadQuestions('jackpot', jackpot, [prizes]);
    look();
  }

  const givenFor = (key) => (scores.awardOf(key) ? 'points' : key === nobody ? 'nobody' : '');
  const goingBack = () => (page === 'scoreboard' && turn ? returnTo(turn, { teams: scores.state.teams, given: givenFor(turn.key) }) : null);

  function tellClock(now) {
    const isOn = Boolean(timer.state);
    if (!now || (now === clocked && isOn === isClockOn)) return;
    clocked = now;
    isClockOn = isOn;
    now.clock?.(isOn);
  }

  function stopClock() {
    if (timer.state) timer.run('stop');
  }

  function look(bump = false) {
    const now = game();
    tellClock(now);
    const actions = (now?.actions() ?? []).map(({ id, label, main, key, mark, used, truth }) => ({
      id: String(id),
      label: String(label).slice(0, 300),
      main: Boolean(main),
      key: key ? String(key) : null,
      mark: mark ?? '',
      used: Boolean(used),
      truth: truth ?? '',
    }));
    const list = JSON.stringify([actions, scores.state.teams.map(({ name }) => name)]);
    if (bump || list !== seenActions) changes += 1;
    seenActions = list;
    const answer = String(now?.answer?.() ?? '').slice(0, 200);
    const note = String(now?.note?.() ?? goingBack()?.label ?? '').slice(0, 300);
    const card = now?.worth?.() ?? null;
    const award = card && scores.awardOf(card.key);
    const worth = card && { amount: card.amount, given: givenFor(card.key), left: card.left, team: award ? scores.placeOf(award.team) : card.team ?? null, right: award?.right ?? null };
    const stage = { page, from, talk, over, peek: peek?.page ?? null, finalist: finalist === null ? null : scores.placeOf(finalist), undo: history.size > 0, play: now?.play?.() ?? null, race: now?.race?.() ?? null, prizes, answer, note, worth, group: now?.group?.() ?? null, timer: timer.state, black, loading, sound: isReady() && (navigator.userActivation?.hasBeenActive ?? true), rev: `${boot}-${changes}`, actions, ...scores.state };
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
    engine = null;
    if (!view.game) return;
    const { act } = view.game;
    engine = { act };
    if (page !== 'scoreboard') view.game.act = (id, { auto = false } = {}) => (auto ? act(id) : playGame(id));
    view.game.undo = undo;
  }

  function visit(id, wanted = null) {
    const entry = { page, place: placeNow() };
    const before = look();
    const origin = peek?.page ?? page;
    if (peek) putPlace(peek.place);
    const step = wanted ?? (page === 'scoreboard' && id === turn?.page ? goingBack()?.act : null);
    if (id === 'scoreboard' && page) {
      const card = game()?.worth?.();
      turn = card ? { page, key: card.key, left: card.left, next: card.next } : null;
    }
    if (page && page === origin && !STOPS.includes(page)) over = isOver(before);
    if (isAfterWar({ page: origin, from }) && findPage(id).isFinal) {
      const { first, isTied } = leadOf(before.teams, 0);
      finalist = isTied ? null : scores.idOf(before.teams.findIndex(({ name }) => name === first[0]));
      if (scores.run('reset-all')) entry.score = 1;
    }
    from = fromAfter({ page: origin, from }, id);
    talk = null;
    stopClock();
    history.add(entry);
    open(id, step && { step, entry });
  }

  async function open(id, after = null) {
    const { file, kind } = findPage(id);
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
    if (after) {
      const { game: opened } = next.contentWindow;
      if (after.isFresh) opened?.restart();
      const old = opened?.state;
      if (opened && opened.act(after.step) !== false) after.entry.then = old;
    }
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

  function closePage() {
    loads += 1;
    coming?.remove();
    coming = null;
    page = null;
    engine = null;
    loading = false;
    frame.hidden = true;
    frame.src = 'about:blank';
    idle.getAnimations().forEach((animation) => animation.cancel());
    idle.hidden = false;
    look(true);
  }

  function refresh(name) {
    if (name === 'jackpot') loadPrizes();
    if (loading) isOld.add(name);
    else if (game()?.name === (name === 'tie-breaker' ? 'round-1' : name)) game().refresh?.();
  }

  function setBlack(on) {
    if (on === black) return;
    black = on;
    dress();
    look(true);
  }

  function moveOn() {
    if (from === page) from = null;
  }

  function playGame(action, more = {}) {
    const playing = game();
    if (!playing || !engine) return false;
    const entry = { page, place: placeNow(), game: playing.state, ...more };
    if (engine.act(action) === false) return false;
    const isLastCall = page === 'top-10' && ['fact', 'bluff'].includes(action) && playing.play?.().step === 'review';
    if ((isLastCall || (action.startsWith('open') && page !== 'fact-or-bluff') || page === 'matira-matibay')) stopClock();
    if (!UNNOTED.includes(action)) {
      history.add(entry);
      talk = talkAfter(talk, action);
    }
    moveOn();
    look(true);
    return true;
  }

  function giveScore(action, rev) {
    if (loading && page === 'scoreboard') return { ok: false, reason: 'loading' };
    if (action === 'undo') {
      if (!scores.run('undo')) return { ok: false, reason: 'nothing' };
      history.dropScore();
      moveOn();
      look(true);
      return { ok: true };
    }
    if (action.startsWith('drop:') && rev !== look().rev) return { ok: false, reason: 'changed' };
    const entry = { page, place: placeNow() };
    const isAward = /^(win|lose):/.test(action);
    const card = loading ? null : game()?.worth?.();
    const given = card ? givenFor(card.key) : '';
    if (action === 'nobody') {
      if (!card || page !== 'word-war' || given === 'points') return { ok: false, reason: 'nothing' };
      nobody = given ? null : card.key;
    } else {
      if (isAward && (!card || given)) return { ok: false, reason: 'nothing' };
      if (isAward && page === 'fact-or-bluff' && String(card.team) !== action.split(':')[1]) return { ok: false, reason: 'changed' };
      if (!scores.run(isAward ? `${action}:${card.key}` : action)) return { ok: false, reason: 'nothing' };
      entry.score = 1;
    }
    history.add(entry);
    moveOn();
    look(true);
    return { ok: true };
  }

  function guide(action) {
    const [verb, value] = action.split(':');
    const entry = { page, place: placeNow() };
    if (verb === 'talk') {
      if (talk === value) return { ok: false, reason: 'nothing' };
      talk = value;
      history.add(entry);
    } else if (verb === 'begin') {
      if (page !== 'top-10' || !playGame('begin', { timer: true })) return { ok: false, reason: 'nothing' };
      timer.run(`start:${value}`);
    } else if (verb === 'chance') {
      if (page !== 'final-four' || !timer.run(`start:${value}`)) return { ok: false, reason: 'nothing' };
      talk = 'last';
      history.add({ ...entry, timer: true });
    } else if (verb === 'peek') {
      if (!page || page === 'jackpot') return { ok: false, reason: 'nothing' };
      const origin = { page, place: { ...placeNow(), talk: talk === 'jackpot' ? 'ready' : talk, peek: null } };
      stopClock();
      history.add(entry);
      peek = origin;
      open('jackpot', { step: 'prize', entry: {}, isFresh: true });
    } else if (verb === 'return') {
      if (!peek || page !== 'jackpot') return { ok: false, reason: 'nothing' };
      const { page: back, place } = peek;
      history.add(entry);
      putPlace(place);
      open(back);
    } else if (page === 'final-four') {
      if (!playGame('bonus')) return { ok: false, reason: 'nothing' };
    } else visit('final-four', 'bonus');
    look(true);
    return { ok: true };
  }

  function undoBuzz(action) {
    if (page !== 'word-war' || buzzer?.mode !== 'phones' || !buzzer.up) return false;
    isQuiet = true;
    tellBuzzer(action).then(({ ok }) => { if (!ok) isQuiet = false; });
    return true;
  }

  function undo() {
    if (loading) return false;
    for (let entry = history.take(); entry; entry = history.take()) {
      if (entry.buzz) {
        if (!undoBuzz(entry.buzz)) continue;
        look(true);
        return true;
      }
      const { place } = entry;
      let isDone = JSON.stringify(place) !== JSON.stringify(placeNow());
      if (entry.then && engine) isDone = game().back(entry.then) || isDone;
      if (entry.game) {
        if (entry.page !== page || !game()?.back(entry.game)) continue;
        isDone = true;
      }
      for (let i = 0; i < (entry.score ?? 0); i += 1) isDone = scores.run('undo') || isDone;
      if (entry.timer) timer.run('stop');
      putPlace(place);
      if (entry.page !== page) {
        isDone = true;
        stopClock();
        if (entry.page) open(entry.page);
        else closePage();
      }
      if (!isDone) continue;
      look(true);
      return true;
    }
    look(true);
    return false;
  }

  function settleBuzz() {
    const now = game();
    if (page !== 'word-war' || !now || !engine || !buzzer?.winner || !buzzer.up || buzzer.turn <= settled) return;
    const { state } = now;
    if (state.phase !== 'scramble' || state.word !== buzzer.word) return;
    settled = buzzer.turn;
    const { teams } = scores.state;
    const at = buzzer.teams.findIndex(({ id }) => id === buzzer.winner);
    const { name } = buzzer.teams[at];
    const team = teams[at]?.name === name ? at : teams.findIndex((one) => one.name === name);
    const entry = { page, place: placeNow(), game: state };
    if (engine.act('reveal') === false) return;
    const card = now.worth();
    if (team >= 0 && !givenFor(card.key) && scores.run(`win:${team}:${card.amount}:${card.key}`)) entry.score = 1;
    history.add(entry);
    talk = null;
    moveOn();
    look(true);
  }

  function hear(next) {
    const before = buzzer;
    buzzer = next;
    settleBuzz();
    if (!before || before.turn === next.turn) return;
    if (isQuiet) {
      isQuiet = false;
      return;
    }
    const isPlaying = page === 'word-war' && before.mode === 'phones' && next.mode === 'phones' && next.up;
    if (!isPlaying) return;
    const isWrong = before.phase === 'answer' && next.phase === 'open' && next.teams.some(({ id, locked }) => locked && id === before.first);
    if (before.phase === 'open' && next.phase === 'answer') history.add({ page, place: placeNow(), buzz: 'open-all' });
    if (isWrong) history.add({ page, place: placeNow(), buzz: `give:${before.first}` });
    look();
  }

  function restartAll() {
    forgetGames(sessionStorage);
    timer.run('stop');
    putPlace(null);
    history.clear();
    scores.run('fresh');
    if (page && page !== PAGES[0].id) open(PAGES[0].id);
    look(true);
    return { ok: true };
  }

  function run({ name, page: wanted, on, action, rev }) {
    if (name === 'black') {
      setBlack(on);
      return { ok: true };
    }
    if (name === 'score') return giveScore(action, rev);
    if (name === 'restart-all') return loading ? { ok: false, reason: 'loading' } : restartAll();
    if (name === 'timer') return timer.run(action) ? { ok: true } : { ok: false, reason: 'nothing' };
    const now = look();
    const isStale = rev !== now.rev;
    if (name === 'page') {
      if (isStale && wanted === page) return { ok: false, reason: 'changed' };
      if (wanted === page) setBlack(false);
      else visit(wanted);
      return { ok: true };
    }
    if (loading) return { ok: false, reason: 'loading' };
    if (isStale) return { ok: false, reason: 'changed' };
    if (name === 'guide') return guide(action);
    if (name === 'undo') return undo() ? { ok: true } : { ok: false, reason: 'nothing' };
    if (name === 'replay') {
      if (!page || findPage(page).kind !== 'intro') return { ok: false, reason: 'nothing' };
      open(page);
      return { ok: true };
    }
    if (page === 'scoreboard' && name === 'act') return giveScore(action, rev);
    if (name === 'act') return playGame(action) ? { ok: true } : { ok: false, reason: 'nothing' };
    const playing = game();
    if (!playing || name !== 'restart' || playing.restart() === false) return { ok: false, reason: 'nothing' };
    if (!findPage(page).ownRestart) history.clear();
    talk = null;
    moveOn();
    look(true);
    return { ok: true };
  }

  loadPrizes();
  setInterval(() => {
    settleBuzz();
    look();
  }, 120);
  dress();
  return {
    run,
    open,
    undo,
    setBlack,
    refresh,
    focus,
    look,
    stop: () => [frame, coming].forEach((one) => one?.remove()),
    get place() {
      return { ...placeNow(), history: history.list };
    },
    recall(place) {
      putPlace(place);
      history = createHistory(place?.history);
    },
    hear,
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
