import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { PAGES } from '../src/show/pages.js';
import { createBuzzer } from './buzzer.js';
import { PICTURE_SIZE, createStore } from './content.js';
import { LIFE, RENEW, createCodes } from './codes.js';
import { buzzerFiles, controllerFiles, sendFile } from './files.js';
import { MOST, createGuests, createTries, deviceName } from './guests.js';
import { COMMANDS, checkConnect, checkController, checkPlayer, checkScreen } from './messages.js';
import { allowCommand, firewallState, listNetworks } from './network.js';

const COOKIE = 'celebrity_bluff_host';
const HOME = '127.0.0.1';
const TINY = 256;
const SMALL = 2_048;
const LARGE = 65_536;
const RESULTS = 300;
const SOCKETS_EACH = 40;
const QUESTIONS = '/api/questions/';
const CARD_PART = /^\/game\/round-1\/(?:card-face|picture-[a-z]+)\.webp$/;
const TIMING = { life: LIFE, renew: RENEW, answer: 4_000, ping: 3_000, watch: 4_000 };
const EMPTY = { page: null, answer: '', note: '', timer: null, black: false, loading: false, sound: false, rev: 'no-screen', actions: [], teams: [], scoring: [] };
const POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' data: blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'self'",
].join('; ');

function readCookie(request) {
  const part = (request.headers.cookie ?? '').split(';').map((text) => text.trim()).find((text) => text.startsWith(`${COOKIE}=`));
  return part ? part.slice(COOKIE.length + 1) : '';
}

function reply(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify(body));
}

function readBytes(request, most) {
  return new Promise((done) => {
    const parts = [];
    let size = 0;
    let settled = false;
    const finish = (value) => {
      if (!settled) done(value);
      settled = true;
    };
    request.on('data', (part) => {
      size += part.length;
      if (size > most) {
        parts.length = 0;
        finish({ status: 413 });
      } else if (!settled) parts.push(part);
    });
    request.on('end', () => {
      finish({ bytes: Buffer.concat(parts) });
    });
    request.on('error', () => finish({ status: 400 }));
    request.on('close', () => finish({ status: 400 }));
  });
}

async function readBody(request, most) {
  const { status, bytes } = await readBytes(request, most);
  if (status) return { status };
  try {
    return { body: JSON.parse(bytes.toString('utf8')) };
  } catch {
    return { status: 400 };
  }
}

function openStream(request, response) {
  response.writeHead(200, { 'Content-Type': 'text/event-stream', 'X-Accel-Buffering': 'no' });
  const stream = {
    send(message) {
      if (response.writableLength > 1_000_000) response.destroy();
      else if (!response.writableEnded) response.write(`data: ${JSON.stringify(message)}\n\n`);
    },
    end: () => response.end(),
    onClose: (work) => response.on('close', work),
  };
  return stream;
}

export function createShow({ root, port, store = null, networks = listNetworks, now = Date.now, timing = {}, say = () => {} }) {
  const folder = resolve(root);
  const time = { ...TIMING, ...timing };
  const codes = createCodes({ now, life: time.life });
  const guests = createGuests({ now });
  const tries = createTries({ now });
  const content = createStore(store);
  const waiting = new Map();
  const results = new Map();
  let home = null;
  let door = null;
  let network = null;
  let networkProblem = '';
  let screen = null;
  let stage = EMPTY;
  let pairing = null;
  let renewal = 0;
  let reached = false;
  const timers = [];
  const showId = randomBytes(12).toString('base64url');

  const buzzer = createBuzzer({
    now,
    address: () => (network ? `${network.address}:${port}` : null),
    openStream,
    reply,
    tellHosts: tellBuzzer,
  });

  const missing = () => PAGES.filter(({ file }) => !existsSync(resolve(folder, file))).map(({ id }) => id);
  const isOnline = (guest) => guest.streams.size > 0;
  const describe = (guest) => ({ id: guest.id, name: guest.name, online: isOnline(guest) });
  const link = () => (pairing?.secret && network ? `http://${network.address}:${port}/controller.html#k=${pairing.secret}` : null);

  function tellScreen() {
    screen?.stream.send({
      type: 'state',
      stage: { page: stage.page, black: stage.black, from: stage.from ?? null, talk: stage.talk ?? null, over: stage.over ?? false },
      connect: pairing?.place === 'screen' ? { link: link() } : null,
      guests: guests.all().map(describe),
      network,
      networks: networks(),
      networkProblem,
      reached,
      firewall: firewallState(),
      allow: network ? allowCommand(network, port) : null,
      missing: missing(),
    });
  }

  function tellGuests() {
    const list = guests.all();
    const gone = missing();
    list.forEach((guest) => {
      const message = {
        type: 'state',
        stage,
        screen: Boolean(screen),
        guests: list.map((other) => ({ ...describe(other), you: other === guest })),
        connect: pairing && { place: pairing.place === 'screen' ? 'screen' : pairing.place === guest.id ? 'here' : 'other', link: pairing.place === guest.id ? link() : null },
        missing: gone,
        network: Boolean(network),
        questions: content.versions(),
      };
      guest.streams.forEach((stream) => stream.send(message));
    });
  }

  function tellBuzzer() {
    const message = buzzer.message();
    screen?.stream.send(message);
    guests.all().forEach(({ streams }) => streams.forEach((stream) => stream.send(message)));
  }

  function tellAll() {
    tellScreen();
    tellGuests();
  }

  function closeCode() {
    clearInterval(renewal);
    pairing = null;
  }

  function openCode(place) {
    codes.cancel();
    closeCode();
    const renew = () => {
      pairing = { place, secret: codes.issue(), renew };
      if (place === 'screen') tellScreen();
      else tellGuests();
    };
    renew();
    renewal = setInterval(renew, time.renew);
    tellAll();
  }

  function cancelCode() {
    codes.cancel();
    closeCode();
    tellAll();
  }

  function removeGuest(guest) {
    guests.drop(guest);
    guest.streams.forEach((stream) => {
      stream.send({ type: 'gone', reason: 'removed' });
      stream.end();
    });
    if (pairing?.place === guest.id) cancelCode();
    else tellAll();
  }

  function giveCookie(response, secret) {
    response.setHeader('Set-Cookie', `${COOKIE}=${secret}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200`);
  }

  function freeName(name) {
    const taken = guests.all().map((guest) => guest.name);
    let number = 1;
    while (taken.includes(number === 1 ? name : `${name} ${number}`)) number += 1;
    return number === 1 ? name : `${name} ${number}`;
  }

  function connect(request, response, body, isHome) {
    const known = guests.find(readCookie(request));
    if (body.local) {
      if (!isHome) return reply(response, 403, { ok: false, reason: 'scan' });
      if (known) return reply(response, 200, { ok: true });
    } else {
      const from = request.socket.remoteAddress;
      if (tries.isBlocked(from)) return reply(response, 429, { ok: false, reason: 'wait' });
      const found = codes.check(body.code, body.proof);
      if (!found.ok) {
        tries.add(from);
        return reply(response, 403, { ok: false, reason: found.reason });
      }
      if (found.again) {
        if (!guests.has(found.again)) return reply(response, 403, { ok: false, reason: 'removed' });
        giveCookie(response, guests.renew(found.again));
        return reply(response, 200, { ok: true });
      }
    }
    if (!known && !guests.hasRoom()) return reply(response, 409, { ok: false, reason: 'full' });
    let guest = known;
    if (!known) {
      const added = guests.add(freeName(deviceName(request.headers['user-agent'])), isHome);
      guest = added.guest;
      giveCookie(response, added.secret);
      say(`Connected: ${guest.name}`);
    }
    if (body.code) codes.use(body.code, body.proof, guest);
    if (pairing?.place === 'screen' && guests.count() < MOST) pairing.renew();
    else {
      codes.cancel();
      closeCode();
    }
    screen?.stream.send({ type: 'joined', name: guest.name });
    tellAll();
    return reply(response, 200, { ok: true });
  }

  function follow(request, response) {
    const secret = readCookie(request);
    const guest = guests.find(secret);
    const stream = openStream(request, response);
    if (!guest) {
      stream.send({ type: 'gone', reason: guests.wasRemoved(secret) ? 'removed' : secret ? 'ended' : 'none' });
      stream.end();
      return;
    }
    if (guest.streams.size >= 3) guest.streams.values().next().value.end();
    guest.streams.add(stream);
    stream.onClose(() => {
      guest.streams.delete(stream);
      guest.seen = now();
      if (!isOnline(guest) && pairing?.place === guest.id) cancelCode();
      else tellAll();
    });
    tellAll();
    stream.send(buzzer.message());
  }

  function finish(id, result) {
    waiting.get(id)?.(result);
    waiting.delete(id);
  }

  function run(guest, command) {
    const key = `${guest.id}:${command.id}`;
    if (results.has(key)) return results.get(key);
    const { type, page, on, action, rev } = command;
    const answer = new Promise((done) => {
      if (!screen) return done({ ok: false, reason: 'no-screen' });
      if (type === 'page' && missing().includes(page)) return done({ ok: false, reason: 'missing' });
      const limit = setTimeout(() => finish(key, { ok: false, reason: 'no-answer' }), time.answer);
      waiting.set(key, (result) => {
        clearTimeout(limit);
        done(result);
      });
      const id = randomBytes(12).toString('base64url');
      screen.asked.set(id, key);
      return screen.stream.send({ type: 'command', id, name: type, page, on, action, rev });
    });
    results.set(key, answer);
    if (results.size > RESULTS) results.delete(results.keys().next().value);
    return answer;
  }

  async function control(request, response, body) {
    const secret = readCookie(request);
    const guest = guests.find(secret);
    if (!guest) return reply(response, 401, { ok: false, reason: guests.wasRemoved(secret) ? 'removed' : 'none' });
    if (COMMANDS.includes(body.type) && body.type !== 'score' && pairing?.place === 'screen') cancelCode();
    if (COMMANDS.includes(body.type)) return reply(response, 200, await run(guest, body));
    if (body.type === 'buzzer') return reply(response, 200, buzzer.run(guest.id, body));
    if (body.type === 'code-here' || body.type === 'code-screen') {
      if (!network) return reply(response, 200, { ok: false, reason: 'no-network' });
      if (body.type === 'code-screen' && !screen) return reply(response, 200, { ok: false, reason: 'no-screen' });
      openCode(body.type === 'code-here' ? guest.id : 'screen');
    }
    if (body.type === 'code-close' && pairing) cancelCode();
    if (body.type === 'remove') {
      const other = guests.byId(body.guest);
      if (other) removeGuest(other);
    }
    return reply(response, 200, { ok: true });
  }

  function watch(request, response) {
    const stream = openStream(request, response);
    screen?.stream.send({ type: 'replaced' });
    screen?.stream.end();
    const mine = { id: randomBytes(12).toString('base64url'), stream, asked: new Map() };
    screen = mine;
    stream.send({ type: 'hello', screen: mine.id, run: showId });
    stream.onClose(() => {
      mine.asked.forEach((key) => finish(key, { ok: false, reason: 'no-answer' }));
      if (screen !== mine) return;
      screen = null;
      tellGuests();
    });
    tellAll();
    stream.send(buzzer.message());
  }

  async function direct(response, body) {
    if (body.screen !== screen?.id) return reply(response, 409, { ok: false, reason: 'replaced' });
    if (body.type === 'report') {
      stage = body.stage;
      buzzer.update(stage);
      body.done.forEach(({ id, ok, reason }) => {
        const key = screen.asked.get(id);
        screen.asked.delete(id);
        if (key) finish(key, reason ? { ok, reason } : { ok });
      });
      tellGuests();
    }
    if (body.type === 'buzzer') return reply(response, 200, buzzer.run('screen', body));
    if (body.type === 'code-screen') openCode('screen');
    if (body.type === 'code-close') cancelCode();
    if (body.type === 'network') await chooseNetwork(body.address);
    if (body.type === 'remove-all') guests.all().forEach(removeGuest);
    if (body.type === 'remove') {
      const guest = guests.byId(body.guest);
      if (guest) removeGuest(guest);
    }
    return reply(response, 200, { ok: true });
  }

  function refuse(response, status) {
    response.setHeader('Connection', 'close');
    return reply(response, status, { ok: false, reason: status === 413 ? 'too-large' : 'invalid' });
  }

  async function saveQuestions(request, response, game) {
    const { status, body } = await readBody(request, LARGE);
    if (status) return refuse(response, status);
    const result = content.save(game, body?.items, body?.base);
    if (result.ok) {
      screen?.stream.send({ type: 'questions', game });
      tellGuests();
    }
    return reply(response, 200, result);
  }

  async function addPicture(request, response) {
    const { status, bytes } = await readBytes(request, PICTURE_SIZE);
    if (status) return refuse(response, status);
    return reply(response, 200, content.addPicture(bytes));
  }

  async function api(request, response, path, isHome) {
    const origin = `http://${request.headers.host}`;
    const site = request.headers['sec-fetch-site'];
    if ((site && site !== 'same-origin') || (request.headers.origin && request.headers.origin !== origin)) {
      return reply(response, 403, { ok: false, reason: 'origin' });
    }
    const isBuzzer = path === '/api/buzzer' || path === '/api/buzzer/events';
    if (isBuzzer && !buzzer.allows(request)) return reply(response, 429, { ok: false, reason: 'slow' });
    const guest = guests.find(readCookie(request));
    const asked = path.startsWith(QUESTIONS) ? path.slice(QUESTIONS.length) : '';
    const game = content.has(asked) ? asked : null;
    if (request.method === 'GET') {
      if (path === '/api/buzzer/events') return buzzer.follow(request, response);
      if (path === '/api/controller/events') return follow(request, response);
      if (path === '/api/screen/events' && isHome) return watch(request, response);
      if (game && guest) return reply(response, 200, { ok: true, ...content.read(game), originals: content.original(game) });
      if (game && isHome) return reply(response, 200, { ok: true, ...content.read(game) });
      return reply(response, 404, { ok: false, reason: 'not-found' });
    }
    if (request.method !== 'POST') return reply(response, 405, { ok: false, reason: 'method' });
    if (request.headers.origin !== origin) return reply(response, 403, { ok: false, reason: 'origin' });
    if (path === '/api/pictures' || game) {
      if (!guest) return reply(response, 401, { ok: false, reason: 'none' });
      if (path === '/api/pictures') return addPicture(request, response);
    }
    if (!/^application\/json(;|$)/.test(request.headers['content-type'] ?? '')) return reply(response, 415, { ok: false, reason: 'type' });
    if (game) return saveQuestions(request, response, game);
    const isScreen = path === '/api/screen';
    const check = { '/api/connect': checkConnect, '/api/controller': checkController, '/api/buzzer': checkPlayer, '/api/screen': isHome ? checkScreen : null }[path];
    if (!check) return reply(response, 404, { ok: false, reason: 'not-found' });
    const { status, body } = await readBody(request, isScreen ? LARGE : isBuzzer ? TINY : SMALL);
    if (status) return refuse(response, status);
    const message = check(body);
    if (!message) return reply(response, 400, { ok: false, reason: 'invalid' });
    if (isBuzzer) return buzzer.post(request, response, message);
    if (isScreen) return direct(response, message);
    if (path === '/api/connect') return connect(request, response, message, isHome);
    return control(request, response, message);
  }

  async function handle(request, response, isHome) {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'same-origin');
    response.setHeader('Content-Security-Policy', POLICY);
    response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    response.setHeader('Cache-Control', request.url.startsWith('/api/') ? 'no-store' : 'no-cache');
    const hosts = isHome ? [`${HOME}:${port}`, `localhost:${port}`] : [`${network?.address}:${port}`];
    if (!hosts.includes(request.headers.host)) return reply(response, 421, { ok: false, reason: 'host' });
    if (!isHome && !reached && !networks().some(({ address }) => address === request.socket.remoteAddress)) {
      reached = true;
      tellScreen();
    }
    let path;
    try {
      path = decodeURIComponent(request.url.split(/[?#]/)[0]);
    } catch {
      return reply(response, 400, { ok: false, reason: 'invalid' });
    }
    if (path.startsWith('/api/')) return api(request, response, path, isHome);
    if (request.method !== 'GET' && request.method !== 'HEAD') return reply(response, 405, { ok: false, reason: 'method' });
    if (path === '/') {
      response.writeHead(302, { Location: isHome ? '/show.html' : '/controller.html' });
      return response.end();
    }
    if (path === '/buzz' || path === '/buzz/') {
      response.writeHead(302, { Location: '/buzzer.html' });
      return response.end();
    }
    const mayLook = isHome || Boolean(guests.find(readCookie(request)));
    const picture = content.pictureFile(path);
    if (picture && mayLook && sendFile(content.pictures, `/${picture}`, request, response)) return undefined;
    const isCardPart = mayLook && CARD_PART.test(path);
    if ((!isHome && !isCardPart && !controllerFiles(folder).has(path) && !buzzerFiles(folder).has(path)) || !sendFile(folder, path, request, response)) {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return response.end('This page is not here. To control the show, scan the code on the big screen.');
    }
    return undefined;
  }

  function listen(address, isHome) {
    const server = createServer({ headersTimeout: 8_000, requestTimeout: 10_000, maxHeaderSize: 8_192 }, (request, response) => {
      handle(request, response, isHome).catch(() => {
        if (response.headersSent) response.destroy();
        else reply(response, 500, { ok: false, reason: 'server' });
      });
    });
    server.maxConnections = 200;
    const open = new Map();
    if (!isHome) {
      server.on('connection', (socket) => {
        const from = socket.remoteAddress;
        const count = (open.get(from) ?? 0) + 1;
        open.set(from, count);
        socket.once('close', () => {
          if (open.get(from) > 1) open.set(from, open.get(from) - 1);
          else open.delete(from);
        });
        if (count > SOCKETS_EACH) socket.destroy();
      });
    }
    return new Promise((done, fail) => {
      server.once('error', fail);
      server.listen(port, address, () => done(server));
    });
  }

  function stop(server) {
    if (!server) return null;
    return new Promise((done) => {
      server.close(done);
      server.closeAllConnections();
    });
  }

  async function chooseNetwork(address) {
    const next = networks().find((option) => option.address === address) ?? null;
    if (next && next.address === network?.address) return;
    const old = door;
    door = null;
    network = null;
    await stop(old);
    networkProblem = '';
    if (next) {
      try {
        door = await listen(next.address, false);
        network = next;
        reached = false;
        say(`Controllers use ${next.address}`);
      } catch {
        networkProblem = `The address ${next.address} cannot be used right now.`;
      }
    }
    tellBuzzer();
    if (pairing) openCode(pairing.place);
    else tellAll();
  }

  let checking = false;
  async function checkNetwork() {
    if (checking) return;
    checking = true;
    const options = networks().filter(({ place }) => place < 3);
    const still = network && networks().some(({ address }) => address === network.address);
    if (!still && (network || options.length)) await chooseNetwork(options[0]?.address);
    checking = false;
  }

  return {
    async open() {
      home = await listen(HOME, true);
      await chooseNetwork((networks().find(({ place }) => place < 3) ?? networks()[0])?.address);
      timers.push(setInterval(() => {
        screen?.stream.send({ type: 'ping' });
        guests.all().forEach(({ streams }) => streams.forEach((stream) => stream.send({ type: 'ping' })));
        buzzer.ping();
      }, time.ping));
      timers.push(setInterval(checkNetwork, time.watch));
      return { address: `http://${HOME}:${port}/show.html` };
    },
    async close() {
      timers.forEach(clearInterval);
      clearInterval(renewal);
      buzzer.close();
      await Promise.all([stop(home), stop(door)]);
    },
    get network() {
      return network;
    },
    get allow() {
      return network ? allowCommand(network, port) : null;
    },
  };
}
