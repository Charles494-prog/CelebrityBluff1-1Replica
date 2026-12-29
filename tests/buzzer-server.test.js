import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { connect as openSocket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { setTimeout as pause } from 'node:timers/promises';
import { createShow } from '../server/app.js';
import { LOCKOUT } from '../src/buzzer/turns.js';

const PORT = 5231;
const HOME = '127.0.0.1';
const WIFI = '127.0.0.2';
const SECRET_WORD = 'GUANGZHOU';
let folder;
let show;
let opened;
let ids = 0;

const settled = async (value) => {
  const result = await value;
  await pause(20);
  return result;
};
const nextId = () => `command-${String(ids += 1).padStart(4, '0')}`;
const cookieOf = ({ headers }) => headers['set-cookie']?.[0].split(';')[0];

function call({ to = WIFI, from = HOME, method = 'POST', path = '/api/buzzer', body, cookie, headers = {}, raw }) {
  return new Promise((done, fail) => {
    const sent = { Host: `${to}:${PORT}`, ...(method === 'POST' ? { Origin: `http://${to}:${PORT}`, 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}), ...headers };
    const asked = request({ host: to, port: PORT, localAddress: from, method, path, headers: sent, agent: false }, (response) => {
      let text = '';
      response.on('data', (part) => { text += part; });
      response.on('end', () => done({ status: response.statusCode, headers: response.headers, text, json: text.startsWith('{') ? JSON.parse(text) : null }));
      response.on('error', fail);
    });
    asked.on('error', fail);
    asked.end(raw ?? (body === undefined ? '' : JSON.stringify(body)));
  });
}

function stream(path, { to = WIFI, from = HOME, cookie } = {}) {
  const messages = [];
  const checks = new Set();
  let ended = false;
  const asked = request({ host: to, port: PORT, localAddress: from, path, headers: { Host: `${to}:${PORT}`, ...(cookie ? { Cookie: cookie } : {}) }, agent: false }, (response) => {
    let rest = '';
    response.on('data', (part) => {
      rest += part;
      const lines = rest.split('\n\n');
      rest = lines.pop();
      lines.forEach((line) => messages.push(JSON.parse(line.slice(6))));
      checks.forEach((check) => check());
    });
    response.on('close', () => { ended = true; });
    response.on('error', () => {});
  });
  asked.on('error', () => {});
  asked.end();
  const made = {
    messages,
    close: () => asked.destroy(),
    get ended() { return ended; },
    until: (isGood, start = 0) => new Promise((done, fail) => {
      const check = () => {
        const found = messages.slice(start).find(isGood);
        if (!found) return;
        clearTimeout(limit);
        checks.delete(check);
        done(found);
      };
      const limit = setTimeout(() => {
        checks.delete(check);
        fail(new Error(`nothing came: ${JSON.stringify(messages.at(-1))}`));
      }, 4_000);
      checks.add(check);
      check();
    }),
  };
  opened.push(made);
  return made;
}

async function openScreen(names = ['RED', 'BLUE']) {
  const events = stream('/api/screen/events', { to: HOME });
  const { screen } = await events.until(({ type }) => type === 'hello');
  const tell = (type, more = {}) => call({ to: HOME, path: '/api/screen', body: { type, screen, ...more } });
  const stage = { worth: null, page: 'word-war', from: null, answer: SECRET_WORD, note: '', timer: null, black: false, loading: false, sound: true, rev: 'rev-00001', actions: [], scoring: [] };
  let teams = names;
  let race = { word: 0, phase: 'locked' };
  const report = async () => assert.equal((await settled(tell('report', { stage: { ...stage, race, teams: teams.map((name) => ({ name, points: 0 })) }, done: [] }))).status, 200);
  const now = () => events.messages.findLast(({ type }) => type === 'buzzer').buzzer;
  const until = (isGood) => events.until(({ type, buzzer }) => type === 'buzzer' && isGood(buzzer)).then(({ buzzer }) => buzzer);
  const press = async (action, more = {}) => (await settled(tell('buzzer', { id: nextId(), action, turn: now().turn, ...more }))).json;
  await report();
  return {
    events, tell, press, now, until,
    race: (phase, word = 0) => { race = phase && { word, phase }; return report(); },
    teams: (list) => { teams = list; return report(); },
    async phones() {
      assert.deepEqual(await press('mode:phones'), { ok: true });
      return (await until(({ code }) => code)).code;
    },
  };
}

async function joinPlayer(code, from = HOME) {
  const answer = await call({ from, body: { type: 'join', code } });
  assert.equal(answer.status, 200, answer.text);
  const cookie = cookieOf(answer);
  const send = async (body) => (await call({ from, cookie, body }));
  const events = stream('/api/buzzer/events', { from, cookie });
  await events.until(({ type }) => type === 'player');
  return {
    cookie, events, send,
    look: () => events.messages.findLast(({ type }) => type === 'player'),
    until: (view, start) => events.until((message) => message.view === view, start),
    pick: async (team) => (await settled(send({ type: 'team', team }))).json,
    buzz: async (turn) => (await settled(send({ type: 'buzz', turn }))).json.result,
  };
}

async function twoTeams() {
  const screen = await openScreen();
  const code = await screen.phones();
  const red = await joinPlayer(code, '127.0.1.1');
  const blue = await joinPlayer(code, '127.0.1.2');
  assert.equal((await red.pick('team-1')).ok, true);
  assert.equal((await blue.pick('team-2')).ok, true);
  return { screen, code, red, blue };
}

async function connectController(screen) {
  await screen.tell('code-screen');
  const { connect } = await screen.events.until((message) => message.connect?.link);
  const answer = await call({ path: '/api/connect', body: { code: new URL(connect.link).hash.slice(3), proof: 'p'.repeat(43) } });
  return cookieOf(answer);
}

beforeEach(async () => {
  opened = [];
  folder = mkdtempSync(join(tmpdir(), 'buzzer-'));
  mkdirSync(join(folder, 'assets'));
  writeFileSync(join(folder, 'show.html'), 'show');
  writeFileSync(join(folder, 'round-2-game.html'), 'game');
  writeFileSync(join(folder, 'controller.html'), '<script src="/assets/a.js"></script>');
  writeFileSync(join(folder, 'buzzer.html'), '<script src="/assets/b.js"></script>');
  ['a', 'b', 'answers'].forEach((name) => writeFileSync(join(folder, `assets/${name}.js`), name));
  const networks = () => [{ name: 'wlan0', address: WIFI, cidr: `${WIFI}/24`, place: 0, kind: 'Wi-Fi' }];
  show = createShow({ root: folder, port: PORT, networks, timing: { answer: 400, ping: 100 } });
  await show.open();
});

afterEach(async () => {
  opened.forEach((one) => one.close());
  await show.close();
  rmSync(folder, { recursive: true, force: true });
});

test('raising hands is the usual way: no player code, and no phone can join', async () => {
  const screen = await openScreen();
  const { mode, code, link, address } = screen.now();
  assert.deepEqual([mode, code, link, address], ['hands', null, null, null]);
  assert.deepEqual([(await call({ body: { type: 'join', code: 'ABCDEF' } })).json.reason], ['off']);
});

test('the player code is not the controller code, and gives no way to control', async () => {
  const { screen, code, red } = await twoTeams();
  assert.equal(screen.now().link, `http://${WIFI}:${PORT}/buzzer.html#j=${code}`);
  assert.equal((await call({ path: '/api/connect', body: { code, proof: 'p'.repeat(43) } })).status, 400);
  assert.equal((await call({ path: '/api/connect', body: { code: code.padEnd(43, 'x'), proof: 'p'.repeat(43) } })).status, 403);
  const secret = red.cookie.split('=')[1];
  const before = screen.events.messages.filter(({ type }) => type === 'command').length;
  const orders = [
    { type: 'black', on: true, id: 'command-x1', rev: '' },
    { type: 'act', action: 'reveal', id: 'command-x2', rev: '' },
    { type: 'score', action: 'add:0:100', id: 'command-x3', rev: '' },
    { type: 'buzzer', action: 'right', id: 'command-x4', turn: 0 },
    { type: 'code-here' },
  ];
  for (const body of orders) {
    for (const cookie of [red.cookie, `celebrity_bluff_host=${secret}`, `${red.cookie}; celebrity_bluff_host=${secret}`]) {
      assert.equal((await call({ path: '/api/controller', cookie, body })).status, 401);
      assert.equal((await call({ path: '/api/screen', cookie, body: { ...body, screen: 'abcdefgh' } })).status, 404);
    }
    assert.equal((await red.send(body)).status, 400);
  }
  assert.equal((await call({ method: 'GET', path: '/api/questions/round-2-game', cookie: red.cookie })).status, 404);
  assert.equal((await call({ path: '/api/questions/round-2-game', cookie: red.cookie, body: { items: [] } })).status, 401);
  const host = stream('/api/controller/events', { cookie: `celebrity_bluff_host=${secret}` });
  assert.equal((await host.until(() => true)).type, 'gone');
  assert.equal(screen.events.messages.filter(({ type }) => type === 'command').length, before);
  assert.equal(screen.now().phase, 'locked');
});

test('a player never receives the answer, the stage or the other codes', async () => {
  const { screen, code, red, blue } = await twoTeams();
  await screen.race('open');
  await red.until('ready');
  await blue.buzz(red.look().turn);
  await screen.press('right');
  await screen.race('done');
  await red.until('lost');
  const known = ['type', 'count', 'turn', 'seconds', 'notice', 'teams', 'canLeave', 'view', 'team', 'other', 'left', 'late', 'tie'];
  red.events.messages.filter(({ type }) => type !== 'ping').forEach((message) => assert.deepEqual(Object.keys(message).sort(), [...known].sort()));
  const all = JSON.stringify([red.events.messages, blue.events.messages]);
  for (const text of [SECRET_WORD, code, 'actions', 'points']) assert.equal(all.includes(text), false, text);
});

test('two buzzes at the same moment have one winner, every time', async () => {
  const { screen, red, blue } = await twoTeams();
  for (let word = 0; word < 12; word += 1) {
    await screen.race('locked', word);
    await screen.race('open', word);
    const { turn } = screen.now();
    const order = word % 2 ? [red, blue] : [blue, red];
    const results = await Promise.all(order.map((player) => player.buzz(turn)));
    assert.deepEqual([...results].sort(), ['first', 'other']);
    const winner = order[results.indexOf('first')] === red ? 'team-1' : 'team-2';
    assert.equal((await screen.until((state) => state.word === word && state.first)).first, winner);
    await pause(250);
  }
});

test('the server decides by arrival: a slow message loses, whenever it was started', async () => {
  const { screen, red, blue } = await twoTeams();
  await screen.race('open');
  const { turn } = screen.now();
  const body = JSON.stringify({ type: 'buzz', turn });
  const socket = openSocket({ port: PORT, host: WIFI, localAddress: '127.0.1.1' });
  opened.push({ close: () => socket.destroy() });
  await new Promise((done) => socket.on('connect', done));
  socket.write(`POST /api/buzzer HTTP/1.1\r\nHost: ${WIFI}:${PORT}\r\nOrigin: http://${WIFI}:${PORT}\r\nContent-Type: application/json\r\nCookie: ${red.cookie}\r\nContent-Length: ${body.length}\r\n\r\n${body.slice(0, 5)}`);
  await pause(50);
  assert.equal(await blue.buzz(turn), 'first');
  const answer = new Promise((done) => socket.once('data', (part) => done(String(part))));
  socket.write(body.slice(5));
  assert.match(await answer, /"result":"other"/);
  assert.equal(screen.now().first, 'team-2');
});

test('pressing early gives a short lockout, then the phone works again by itself', async () => {
  const { screen, red, blue } = await twoTeams();
  assert.equal(await red.buzz(red.look().turn), 'early');
  const began = Date.now();
  await red.until('early');
  await screen.race('open');
  await blue.until('ready');
  assert.equal(await red.buzz(screen.now().turn), 'early');
  await red.until('ready');
  const waited = Date.now() - began;
  assert.ok(waited > LOCKOUT - 250 && waited < LOCKOUT + 1_000, String(waited));
  assert.equal(await red.buzz(red.look().turn), 'first');
});

test('wrong, wrong, again: each team gets its turn back after the other', async () => {
  const { screen, red, blue } = await twoTeams();
  await screen.race('open');
  await red.until('ready');
  assert.equal(await red.buzz(red.look().turn), 'first');
  assert.deepEqual(await screen.press('wrong'), { ok: true });
  await red.until('locked');
  assert.equal(await red.buzz(red.look().turn), 'locked');
  assert.equal(await blue.buzz(screen.now().turn), 'first');
  let from = red.events.messages.length;
  assert.deepEqual(await screen.press('wrong'), { ok: true });
  await red.until('ready', from);
  assert.equal(await blue.buzz(screen.now().turn), 'locked');
  assert.equal(await red.buzz(screen.now().turn), 'first');
  from = blue.events.messages.length;
  assert.deepEqual(await screen.press('right'), { ok: true });
  assert.equal((await blue.until('lost', from)).other, 'RED');
  assert.equal(screen.now().winner, 'team-1');
});

test('time that runs out is shown, but the host decides', async () => {
  const { screen, red, blue } = await twoTeams();
  assert.deepEqual(await screen.press('seconds:2'), { ok: true });
  assert.deepEqual(await screen.press('seconds:1'), { ok: false, reason: 'nothing' });
  await screen.race('open');
  await red.until('ready');
  await red.buzz(red.look().turn);
  assert.ok((await red.until('first')).left > 1_500);
  const late = await screen.until((state) => state.late);
  assert.deepEqual([late.phase, late.first, late.left], ['answer', 'team-1', 0]);
  await red.events.until((message) => message.view === 'first' && message.late);
  assert.equal(await blue.buzz(screen.now().turn), 'other');
  assert.deepEqual(await screen.press('wrong'), { ok: true });
  assert.equal(await blue.buzz(screen.now().turn), 'first');
});

test('a host message sent twice counts once, and an old one is refused', async () => {
  const { screen, red, blue } = await twoTeams();
  const cookie = await connectController(screen);
  const host = stream('/api/controller/events', { cookie });
  await host.until(({ type }) => type === 'buzzer');
  await screen.race('open');
  await red.buzz(screen.now().turn);
  const { turn } = screen.now();
  const body = { type: 'buzzer', id: nextId(), action: 'wrong', turn };
  const wrong = (more) => settled(call({ path: '/api/controller', cookie, body: { ...body, ...more } }));
  assert.equal((await wrong()).json.ok, true);
  await blue.buzz(screen.now().turn);
  assert.equal((await wrong()).json.ok, true);
  assert.equal((await wrong({ id: nextId() })).json.reason, 'changed');
  assert.equal(screen.now().first, 'team-2');
  await host.until(({ type, buzzer }) => type === 'buzzer' && buzzer.first === 'team-2');
});

test('a phone that drops keeps its team and its turn, and nobody takes it meanwhile', async () => {
  const { screen, code, red } = await twoTeams();
  await screen.race('open');
  await red.buzz(screen.now().turn);
  red.events.close();
  await screen.until(({ teams }) => teams[0]?.phone === 'away');
  const other = await joinPlayer(code, '127.0.1.3');
  assert.equal(other.look().teams[0].taken, true);
  assert.equal((await other.pick('team-1')).reason, 'taken');
  await screen.until(({ teams }) => teams[0]?.asked);
  const back = stream('/api/buzzer/events', { cookie: red.cookie });
  const look = await back.until(({ type }) => type === 'player');
  assert.deepEqual([look.view, look.team], ['first', 'RED']);
  await screen.until(({ teams }) => teams[0]?.phone === 'on');
});

test('the host frees a place: the waiting phone gets it, the old one cannot take it back at once', async () => {
  const { screen, code, red } = await twoTeams();
  const other = await joinPlayer(code, '127.0.1.3');
  assert.equal((await other.pick('team-1')).reason, 'taken');
  assert.equal((await other.pick('team-9')).reason, 'no-team');
  assert.deepEqual(await screen.press('free:team-1'), { ok: true });
  assert.equal((await red.events.until(({ notice }) => notice === 'freed')).view, 'choose');
  assert.equal((await red.pick('team-1')).reason, 'freed');
  assert.equal((await other.pick('team-1')).ok, true);
  assert.deepEqual([screen.now().teams[0].phone, screen.now().teams[0].asked], ['on', false]);
  await screen.race('open');
  assert.equal(await red.buzz(screen.now().turn), 'no-team');
  assert.equal(await other.buzz(screen.now().turn), 'first');
});

test('an eliminated team loses its buzzer, the others keep theirs', async () => {
  const screen = await openScreen(['RED', 'BLUE', 'GREEN']);
  const code = await screen.phones();
  const [red, blue, green] = [await joinPlayer(code, '127.0.1.1'), await joinPlayer(code, '127.0.1.2'), await joinPlayer(code, '127.0.1.3')];
  await red.pick('team-1');
  await blue.pick('team-2');
  await green.pick('team-3');
  await screen.teams(['RED', 'GREEN']);
  const out = await blue.events.until(({ notice }) => notice === 'out');
  assert.deepEqual(out.teams.map(({ name }) => name), ['RED', 'GREEN']);
  assert.equal((await blue.pick('team-2')).reason, 'no-team');
  await screen.race('open');
  assert.equal(await blue.buzz(screen.now().turn), 'no-team');
  assert.equal(await green.buzz(screen.now().turn), 'first');
});

test('hands and phones can be switched in the middle of a word', async () => {
  const { screen, red } = await twoTeams();
  await screen.race('open');
  await screen.press('mode:hands');
  await red.until('hands');
  assert.equal(await red.buzz(screen.now().turn), 'off');
  assert.equal(screen.now().link, null);
  const from = red.events.messages.length;
  await screen.press('mode:phones');
  assert.equal((await red.until('ready', from)).team, 'RED');
  assert.equal(await red.buzz(screen.now().turn), 'first');
});

test('players do not use the places of the controllers', async () => {
  const { screen, code } = await twoTeams();
  for (let i = 3; i <= 12; i += 1) await joinPlayer(code, `127.0.1.${i}`);
  assert.equal((await call({ from: '127.0.1.13', body: { type: 'join', code } })).json.reason, 'full');
  const cookie = await connectController(screen);
  assert.match(cookie, /^celebrity_bluff_host=/);
  const { guests } = await screen.events.until((message) => message.guests?.length);
  assert.equal(guests.length, 1);
});

test('wrong codes are limited for each phone, and do not stop the others', async () => {
  const screen = await openScreen();
  const code = await screen.phones();
  const bad = code === 'ABCDEF' ? 'ABCDEG' : 'ABCDEF';
  for (let i = 0; i < 6; i += 1) assert.equal((await call({ from: '127.0.1.9', body: { type: 'join', code: bad } })).json.reason, 'unknown');
  assert.equal((await call({ from: '127.0.1.9', body: { type: 'join', code } })).status, 429);
  await joinPlayer(code, '127.0.1.1');
});

test('a new code stops the old one, and all phones can be disconnected', async () => {
  const { screen, code, red } = await twoTeams();
  await screen.press('new-code');
  const next = screen.now().code;
  assert.notEqual(next, code);
  assert.equal((await call({ from: '127.0.1.3', body: { type: 'join', code } })).json.reason, 'unknown');
  assert.equal(screen.now().teams[0].phone, 'on');
  await screen.press('clear');
  assert.equal((await red.events.until(({ type }) => type === 'gone')).reason, 'removed');
  assert.equal((await red.send({ type: 'buzz', turn: 0 })).status, 401);
  assert.deepEqual(screen.now().teams.map(({ phone }) => phone), ['none', 'none']);
});

test('a phone that sends too much is slowed down, the other team is not', async () => {
  const { screen, red, blue } = await twoTeams();
  const flood = await Promise.all(Array.from({ length: 40 }, () => red.send({ type: 'buzz', turn: 0 })));
  assert.ok(flood.filter(({ status }) => status === 429).length >= 25);
  await screen.race('open');
  assert.equal(await blue.buzz(screen.now().turn), 'first');
});

test('wrong shapes, big messages, other sites and old turns are refused', async () => {
  const { screen, red } = await twoTeams();
  for (const body of [{ type: 'buzz' }, { type: 'buzz', turn: '1' }, { type: 'buzz', turn: 1, team: 'team-2' }, { type: 'team', team: '__proto__' }, { type: 'constructor' }, { type: 'join', code: ['ABCDEF'] }, []]) {
    assert.equal((await red.send(body)).status, 400, JSON.stringify(body));
  }
  assert.equal((await call({ from: '127.0.1.1', cookie: red.cookie, raw: `"${'x'.repeat(400)}"` })).status, 413);
  assert.equal((await call({ from: '127.0.1.1', cookie: red.cookie, body: { type: 'buzz', turn: 0 }, headers: { Origin: 'http://evil.example' } })).status, 403);
  await screen.race('open');
  await pause(1_100);
  assert.equal(await red.buzz(screen.now().turn - 1), 'stale');
  assert.equal((await screen.tell('buzzer', { id: nextId(), action: 'right:all', turn: 0 })).status, 400);
});

test('one phone cannot use up all connections', async () => {
  const { red } = await twoTeams();
  const sockets = Array.from({ length: 120 }, () => openSocket({ port: PORT, host: WIFI, localAddress: '127.0.1.66' }));
  let closed = 0;
  sockets.forEach((socket) => socket.on('error', () => {}).on('close', () => { closed += 1; }).resume());
  opened.push({ close: () => sockets.forEach((socket) => socket.destroy()) });
  await pause(300);
  assert.equal(closed, 80);
  assert.equal((await red.send({ type: 'here' })).status, 200);
  const streams = Array.from({ length: 5 }, () => stream('/api/buzzer/events', { from: '127.0.1.1', cookie: red.cookie }));
  await Promise.all(streams.map((one) => one.until(({ type }) => type === 'player')));
  await pause(100);
  assert.equal([red.events, ...streams].filter(({ ended }) => !ended).length, 2);
});

test('the network gets the buzzer page and its own files, never the games', async () => {
  const get = (path) => call({ method: 'GET', path });
  assert.equal((await get('/buzz')).headers.location, '/buzzer.html');
  for (const path of ['/buzzer.html', '/assets/b.js', '/controller.html', '/assets/a.js']) assert.equal((await get(path)).status, 200, path);
  for (const path of ['/show.html', '/round-2-game.html', '/assets/answers.js']) assert.equal((await get(path)).status, 404, path);
});
