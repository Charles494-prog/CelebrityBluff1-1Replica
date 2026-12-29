import { openStream, post } from './link.js';
import { PAGES, findPage } from './pages.js';
import { createPlayer } from './player.js';
import { createBuzzerHost } from '../buzzer/host.js';
import { createBanner } from './buzz-banner.js';
import { drawCode } from './qr.js';
import { createTimer, drawTimer } from './timer.js';

const STORE = 'celebrity-bluff:show';
const HELP_AFTER = 25_000;
const find = (id) => document.getElementById(id);
const [gate, connect, menu, toast] = ['gate', 'connect', 'menu', 'toast'].map(find);

let server = null;
let me = null;
let run = null;
let isFirst = true;
let link = null;
let helpTimer = 0;
let toastTimer = 0;
let stillTimer = 0;
let stage = null;
let done = [];
let sending = false;
let waiting = false;

function say(text, time = 3_500) {
  clearTimeout(toastTimer);
  toast.textContent = text;
  toast.classList.add('on');
  toastTimer = setTimeout(() => toast.classList.remove('on'), time);
}

const tell = (type, more = {}) => (me ? post('/api/screen', { type, screen: me, ...more }) : Promise.resolve({ ok: false }));

async function report() {
  waiting = true;
  if (sending || !me || !stage) return;
  sending = true;
  while (waiting && me) {
    waiting = false;
    const now = done;
    done = [];
    const { status } = await tell('report', { stage, done: now });
    if (status === 0) {
      done = [...now, ...done];
      waiting = true;
      await new Promise((next) => setTimeout(next, 500));
    }
  }
  sending = false;
}

function keep() {
  if (!run) return;
  try {
    sessionStorage.setItem(STORE, JSON.stringify({ run, page: player.page, black: player.black, timer: timer.saved, place: player.place }));
  } catch {
    return;
  }
}

function remembered() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORE));
    return saved && (saved.page === null || findPage(saved.page)) ? { run: saved.run, page: saved.page, black: saved.black === true, timer: saved.timer, place: saved.place } : null;
  } catch {
    return null;
  }
}

function moved() {
  clearTimeout(stillTimer);
  document.documentElement.classList.remove('show-still');
  player.still(false);
  stillTimer = setTimeout(() => {
    document.documentElement.classList.add('show-still');
    player.still(true);
  }, 2_500);
}

let timer = createTimer();
const buzzer = createBuzzerHost({ send: ({ type, ...more }) => tell(type, more), onChange: (next) => player.hear(next) });
const player = createPlayer({
  timer: {
    get state() {
      return timer.state;
    },
    run: (action) => timer.run(action),
  },
  frame: find('frame'),
  cover: find('cover'),
  idle: find('idle'),
  tellBuzzer: (action) => buzzer.press(action),
  isReady: () => !gate.open,
  onKey: pressed,
  onMove: moved,
  onChange(next) {
    stage = next;
    keep();
    report();
  },
});

async function resume({ page, black, timer: saved, place }) {
  player.recall(place);
  if (saved) timer = createTimer({ saved });
  if (!page) return;
  await player.open(page);
  if (black && player.page === page) player.setBlack(true);
}

const isFull = () => Boolean(document.fullscreenElement) || matchMedia('(display-mode: fullscreen)').matches;

function fullScreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.().catch(() => say('Press F11 for the full screen.'));
}

function openControls() {
  if (!window.open('/controller.html', 'celebrity-bluff-controls', 'popup,width=1120,height=760')) {
    say(`Open ${location.origin}/controller.html in a new window.`, 9_000);
  }
}

function close(dialog) {
  if (dialog.open) dialog.close();
  player.focus();
}

function nextNetwork() {
  const list = server?.networks ?? [];
  if (list.length < 2) return;
  const at = list.findIndex(({ address }) => address === server.network?.address);
  tell('network', { address: list[(at + 1) % list.length].address });
}

function drawHelp() {
  const { network, firewall, allow } = server;
  find('help-wifi').textContent = 'Check that the phone and this computer use the same Wi-Fi, and that mobile data is off. Some public Wi-Fi keeps devices apart: then use a phone hotspot for both.';
  find('help-firewall').textContent = firewall === 'off'
    ? 'The firewall of this computer (ufw) is off, so it is probably the Wi-Fi.'
    : `${firewall === 'on' ? 'The firewall of this computer is on and probably blocks the phone.' : 'The firewall of this computer may block the phone.'} Open a terminal and run this once:`;
  find('allow').textContent = network && firewall !== 'off' ? allow : '';
}

function drawConnect() {
  const isOpen = Boolean(server?.connect);
  if (!isOpen) {
    clearTimeout(helpTimer);
    helpTimer = 0;
    link = null;
    close(connect);
    return;
  }
  const { network, networks, networkProblem, reached } = server;
  find('code').hidden = !server.connect.link;
  if (server.connect.link && server.connect.link !== link) drawCode(find('code'), server.connect.link);
  link = server.connect.link;
  find('where').textContent = network
    ? `This computer: ${network.address}${network.kind ? ` (${network.kind})` : ''}`
    : networkProblem || 'This computer is not on a network. Connect it to the Wi-Fi, or control the show from this computer.';
  find('switch').hidden = networks.length < 2;
  const hosts = server.guests.filter(({ online }) => online).map(({ name }) => name);
  find('joined').textContent = hosts.length ? `Connected: ${hosts.join(', ')}. Another phone can scan now, or open a scene to begin.` : '';
  drawHelp();
  if (reached) find('help').hidden = true;
  if (!connect.open) {
    if (menu.open) menu.close();
    find('help').hidden = true;
    connect.showModal();
    find('laptop').blur();
    helpTimer = setTimeout(() => { find('help').hidden = server.reached; }, HELP_AFTER);
  }
}

function button(label, work, { disabled = false, on = false, sure = '' } = {}) {
  const node = document.createElement('button');
  node.type = 'button';
  node.textContent = label;
  node.disabled = disabled;
  if (on) node.setAttribute('aria-current', 'true');
  let asked = 0;
  node.addEventListener('click', () => {
    if (sure && (!asked || performance.now() - asked < 500)) {
      asked ||= performance.now();
      node.textContent = sure;
      node.classList.add('sure');
      return;
    }
    close(menu);
    work();
  });
  return node;
}

function openMenu() {
  const page = findPage(player.page);
  const missing = server?.missing ?? [];
  const run = (name) => player.run({ name, rev: player.rev });
  find('menu-pages').replaceChildren(...PAGES.map(({ id, label }) => button(label, () => player.run({ name: 'page', page: id, rev: player.rev }), { on: id === player.page, disabled: missing.includes(id) })));
  const tools = [button(player.black ? 'Show the screen again' : 'Black screen', () => player.setBlack(!player.black))];
  if (page?.kind === 'intro') tools.push(button('Replay this intro', () => run('replay')));
  if (player.place.history.length) tools.push(button('Undo', () => run('undo')));
  if (page?.kind === 'game' && !page.ownRestart) tools.push(button('Restart this game', () => run('restart'), { sure: 'Press again to restart' }));
  tools.push(
    button('Connect a phone (show the code)', () => tell('code-screen'), { disabled: !me }),
    button('Control from this computer', openControls, { disabled: !me }),
  );
  (server?.guests ?? []).forEach(({ id, name, online }) => {
    tools.push(button(`Remove ${name}${online ? '' : ' (away)'}`, () => tell('remove', { guest: id }), { sure: `Press again to remove ${name}` }));
  });
  if (server?.guests.length > 1) tools.push(button('Remove all controllers', () => tell('remove-all'), { sure: 'Press again to remove all' }));
  tools.push(button(document.fullscreenElement ? 'Leave the full screen' : 'Full screen', fullScreen), button('Close', () => {}));
  find('menu-tools').replaceChildren(...tools);
  menu.showModal();
  (menu.querySelector('[aria-current]') ?? menu.querySelector('button:enabled')).focus();
}

function moveInMenu(event) {
  const columns = ['menu-pages', 'menu-tools'].map((id) => [...find(id).querySelectorAll('button:enabled')]);
  const side = columns.findIndex((list) => list.includes(document.activeElement));
  if (side < 0) return;
  event.preventDefault();
  const at = columns[side].indexOf(document.activeElement);
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    const other = columns[1 - side];
    other[Math.min(at, other.length - 1)].focus();
    return;
  }
  const step = event.key === 'ArrowDown' ? 1 : -1;
  columns[side][(at + step + columns[side].length) % columns[side].length].focus();
}

function pressed(event) {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || gate.open) return false;
  const key = event.key.toLowerCase();
  const inConnect = { l: openControls, n: nextNetwork, q: () => tell('code-close') };
  const anywhere = {
    m: () => {
      if (menu.open) close(menu);
      else if (!connect.open) openMenu();
    },
    q: () => {
      if (menu.open) menu.close();
      if (me) tell('code-screen');
      else say('The show program is not running. Start it again with: npm run show');
    },
    '.': () => player.setBlack(!player.black),
  };
  const work = connect.open ? inConnect[key] : anywhere[key];
  if (!work) return false;
  event.preventDefault();
  event.stopImmediatePropagation();
  work();
  return true;
}

addEventListener('keydown', (event) => {
  if (menu.open && event.key.startsWith('Arrow')) {
    moveInMenu(event);
    return;
  }
  pressed(event);
});
addEventListener('pointermove', moved);

find('start').addEventListener('click', () => {
  gate.close();
  if (!isFull()) fullScreen();
  player.look();
  if (!player.page) tell('code-screen');
});
find('laptop').addEventListener('click', openControls);
find('switch').addEventListener('click', nextNetwork);
find('hide').addEventListener('click', () => tell('code-close'));
gate.addEventListener('cancel', (event) => event.preventDefault());
connect.addEventListener('cancel', (event) => {
  event.preventDefault();
  tell('code-close');
});
menu.addEventListener('close', () => player.focus());

drawTimer(find('timer'), {
  get state() {
    return timer.state;
  },
  share: () => timer.share(),
});

createBanner({ node: find('buzz'), buzzer, isShown: () => ['word-war', 'fact-or-bluff'].includes(player.page) && !player.black });

const stream = openStream('/api/screen/events', {
  onLost() {
    me = null;
    server = server && { ...server, connect: null };
    drawConnect();
  },
  onMessage(message) {
    if (message.type === 'hello') {
      if (run && run !== message.run) {
        sessionStorage.removeItem(STORE);
        location.reload();
        return;
      }
      if (!run) {
        run = message.run;
        const saved = remembered();
        if (saved?.run === run) resume(saved);
      }
      me = message.screen;
      stage = player.look();
      report();
    }
    if (buzzer.receive(message)) return;
    if (message.type === 'command') {
      const result = player.run(message);
      done.push({ id: message.id, ...result });
      stage = player.look();
      report();
    }
    if (message.type === 'questions') player.refresh(message.game);
    if (message.type === 'joined') say(`${message.name} now controls the show`);
    if (message.type === 'replaced') {
      stream.stop();
      me = null;
      player.stop();
      document.body.replaceChildren(Object.assign(document.createElement('p'), { className: 'replaced', textContent: 'The show is open in another window. You can close this one.' }));
    }
    if (message.type === 'state') {
      server = message;
      if (isFirst) {
        isFirst = false;
        if (!player.page && message.stage.page) resume({ ...message.stage, place: message.stage });
        if (!player.page && !message.connect) gate.showModal();
      }
      drawConnect();
    }
  },
});
moved();
