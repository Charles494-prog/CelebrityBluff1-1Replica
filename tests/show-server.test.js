import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { connect as openSocket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { setTimeout as pause } from 'node:timers/promises';
import { createShow } from '../server/app.js';

const PORT = 5215;
const HOME = '127.0.0.1';
const WIFI = '127.0.0.2';
const OTHER = '127.0.0.3';
const PROOF = 'p'.repeat(43);
let folder;
let show;
let clock = 1_000_000;

function call({ to = WIFI, method = 'POST', path, body, cookie, headers = {}, raw }) {
  return new Promise((done, fail) => {
    const text = raw ?? (body === undefined ? '' : JSON.stringify(body));
    const sent = { Host: `${to}:${PORT}`, ...(method === 'POST' ? { Origin: `http://${to}:${PORT}`, 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}), ...headers };
    Object.keys(sent).forEach((key) => sent[key] === null && delete sent[key]);
    const asked = request({ host: to, port: PORT, method, path, headers: sent, agent: false }, (response) => {
      let answer = '';
      response.on('data', (part) => { answer += part; });
      response.on('end', () => done({ status: response.statusCode, headers: response.headers, text: answer, json: answer.startsWith('{') ? JSON.parse(answer) : null }));
      response.on('error', fail);
    });
    asked.on('error', fail);
    asked.end(text);
  });
}

function stream(path, { to = WIFI, cookie } = {}) {
  const messages = [];
  const waiting = [];
  let ended = false;
  const asked = request({ host: to, port: PORT, path, headers: { Host: `${to}:${PORT}`, ...(cookie ? { Cookie: cookie } : {}) }, agent: false }, (response) => {
    let rest = '';
    response.on('data', (part) => {
      rest += part;
      const lines = rest.split('\n\n');
      rest = lines.pop();
      lines.forEach((line) => messages.push(JSON.parse(line.slice(6))));
      waiting.forEach((check) => check());
    });
    response.on('close', () => { ended = true; });
    response.on('error', () => {});
  });
  asked.on('error', () => {});
  asked.end();
  return {
    messages,
    close: () => asked.destroy(),
    get ended() { return ended; },
    until: (test, from = 0) => new Promise((done, fail) => {
      const limit = setTimeout(() => fail(new Error(`nothing came: ${JSON.stringify(messages.at(-1))}`)), 3_000);
      const check = () => {
        const found = messages.slice(from).find(test);
        if (!found) return;
        clearTimeout(limit);
        waiting.splice(waiting.indexOf(check), 1);
        done(found);
      };
      waiting.push(check);
      check();
    }),
  };
}

const STAGE = { worth: null, page: null, from: null, answer: '', note: '', timer: null, black: false, loading: false, sound: true, rev: 'rev-00001', actions: [], teams: [], scoring: [] };

async function openScreen({ answers = true } = {}) {
  const events = stream('/api/screen/events', { to: HOME });
  const { screen } = await events.until(({ type }) => type === 'hello');
  const tell = (type, more = {}) => call({ to: HOME, path: '/api/screen', body: { type, screen, ...more } });
  const seen = [];
  const watch = setInterval(() => {
    events.messages.filter(({ type, id }) => type === 'command' && !seen.includes(id)).forEach(({ id }) => {
      seen.push(id);
      if (answers) tell('report', { stage: { ...STAGE, rev: `rev-${String(seen.length).padStart(5, '1')}` }, done: [{ id, ok: true }] });
    });
  }, 10);
  await tell('report', { stage: STAGE, done: [] });
  return { events, tell, seen, id: screen, close: () => { clearInterval(watch); events.close(); } };
}

async function showCode(screen) {
  const from = screen.events.messages.length;
  await screen.tell('code-screen');
  const { connect } = await screen.events.until((message) => message.connect?.link, from);
  return new URL(connect.link).hash.slice(3);
}

const scan = (code, { proof = PROOF, ...more } = {}) => call({ path: '/api/connect', body: { code, proof }, ...more });
const cookieOf = ({ headers }) => headers['set-cookie']?.[0].split(';')[0];

before(async () => {
  folder = mkdtempSync(join(tmpdir(), 'show-'));
  const site = join(folder, 'site');
  mkdirSync(join(site, 'assets'), { recursive: true });
  writeFileSync(join(folder, 'secret.html'), 'SECRET');
  writeFileSync(join(site, 'show.html'), 'show');
  writeFileSync(join(site, 'index.html'), 'intro');
  writeFileSync(join(site, 'game-jackpot.html'), 'game');
  writeFileSync(join(site, 'controller.html'), '<script src="/assets/a.js"></script><link href="/assets/a.css">');
  writeFileSync(join(site, 'assets/a.js'), '0123456789');
  writeFileSync(join(site, 'assets/a.css'), '@font-face { src: url(/assets/f.ttf); }');
  writeFileSync(join(site, 'assets/f.ttf'), 'font');
  writeFileSync(join(site, 'assets/answers.js'), 'answers');
  symlinkSync(join(folder, 'secret.html'), join(site, 'link.html'));
  const networks = () => [WIFI, OTHER].map((address) => ({ name: 'wlan0', address, cidr: `${address}/24`, place: 0, kind: 'Wi-Fi' }));
  show = createShow({ root: site, port: PORT, networks, now: () => clock, timing: { answer: 400, ping: 100, renew: 60_000 } });
  await show.open();
});

after(async () => {
  await show.close();
  rmSync(folder, { recursive: true, force: true });
});

test('a code connects one phone, once, and a new code for the next phone follows at once', async () => {
  const screen = await openScreen();
  const code = await showCode(screen);
  const from = screen.events.messages.length;
  const first = await scan(code);
  assert.equal(first.status, 200);
  assert.match(first.headers['set-cookie'][0], /^celebrity_bluff_host=[\w-]{43}; HttpOnly; SameSite=Strict; Path=\//);
  await screen.events.until((message) => message.type === 'state' && message.connect?.link && !message.connect.link.endsWith(code) && message.guests.length === 1, from);
  const second = await scan(code, { proof: 'q'.repeat(43) });
  assert.deepEqual([second.status, second.json.reason, cookieOf(second)], [403, 'used', undefined]);
  const again = await scan(code);
  assert.equal(again.status, 200, 'the same phone may repeat a scan whose answer was lost');
  const old = await call({ path: '/api/controller', cookie: cookieOf(first), body: { type: 'code-close' } });
  assert.equal(old.status, 401);
  await screen.tell('remove-all');
  screen.close();
});

test('a code expires, and hiding it ends it', async () => {
  const screen = await openScreen();
  const code = await showCode(screen);
  clock += 41_000;
  assert.equal((await scan(code)).json.reason, 'expired');
  const next = await showCode(screen);
  await screen.tell('code-close');
  assert.equal((await scan(next)).json.reason, 'expired');
  clock += 61_000;
  screen.close();
});

test('wrong codes are limited, also when the next one is right', async () => {
  const screen = await openScreen();
  const code = await showCode(screen);
  for (let i = 0; i < 6; i += 1) assert.equal((await scan(`${i}`.repeat(43))).json.reason, 'unknown');
  assert.deepEqual([(await scan(code)).status, (await scan(code)).json.reason], [429, 'wait']);
  clock += 61_000;
  assert.equal((await scan(await showCode(screen))).status, 200);
  await screen.tell('remove-all');
  screen.close();
});

test('only this computer can be the screen', async () => {
  assert.equal((await call({ method: 'GET', path: '/api/screen/events' })).status, 404);
  assert.equal((await call({ path: '/api/screen', body: { type: 'code-screen', screen: 'abcdefgh' } })).status, 404);
  assert.equal((await call({ path: '/api/connect', body: { local: true } })).json.reason, 'scan');
  assert.equal((await call({ method: 'GET', path: '/api/screen/events', headers: { Host: `${HOME}:${PORT}` } })).status, 421);
  const first = await openScreen();
  const second = await openScreen();
  await first.events.until(({ type }) => type === 'replaced');
  assert.equal((await first.tell('code-screen')).status, 409);
  first.close();
  second.close();
});

test('other websites, wrong hosts and wrong shapes are refused', async () => {
  const body = { local: true };
  const at = { to: HOME, path: '/api/connect', body };
  assert.equal((await call({ ...at, headers: { Origin: 'http://evil.example' } })).status, 403);
  assert.equal((await call({ ...at, headers: { Origin: 'null' } })).status, 403);
  assert.equal((await call({ ...at, headers: { Origin: null } })).status, 403);
  assert.equal((await call({ ...at, headers: { Origin: `http://${HOME}:4173` } })).status, 403);
  assert.equal((await call({ ...at, headers: { Host: `evil.example:${PORT}`, Origin: `http://evil.example:${PORT}` } })).status, 421);
  assert.equal((await call({ ...at, headers: { 'Content-Type': 'text/plain' } })).status, 415);
  assert.equal((await call({ to: HOME, method: 'GET', path: '/api/screen/events', headers: { 'Sec-Fetch-Site': 'cross-site' } })).status, 403);
  assert.equal((await call({ to: HOME, method: 'DELETE', path: '/api/connect' })).status, 405);
  assert.equal((await call({ path: '/api/connect', raw: '{' })).status, 400);
  assert.equal((await call({ path: '/api/connect', raw: 'null' })).status, 400);
  assert.equal((await call({ path: '/api/connect', body: { code: 'x'.repeat(5_000), proof: PROOF } })).status, 413);
  assert.equal((await call({ path: '/api/connect', body: { code: ['x'], proof: PROOF } })).status, 400);
});

test('nobody controls the show without connecting', async () => {
  const command = { type: 'black', on: true, id: 'command-1', rev: '' };
  assert.equal((await call({ path: '/api/controller', body: command })).status, 401);
  assert.equal((await call({ path: '/api/controller', body: command, cookie: `celebrity_bluff_host=${'z'.repeat(43)}` })).status, 401);
  const events = stream('/api/controller/events');
  assert.equal((await events.until(() => true)).type, 'gone');
  assert.equal(events.messages.length, 1);
  events.close();
});

test('the network sees the controller only, never the games with their answers', async () => {
  const get = (path, to = WIFI) => call({ to, method: 'GET', path });
  for (const path of ['/controller.html', '/assets/a.js', '/assets/a.css', '/assets/f.ttf']) assert.equal((await get(path)).status, 200, path);
  for (const path of ['/show.html', '/index.html', '/game-jackpot.html', '/assets/answers.js']) {
    assert.equal((await get(path)).status, 404, path);
    assert.equal((await get(path, HOME)).status, 200, path);
  }
  const page = await get('/controller.html');
  assert.match(page.headers['content-security-policy'], /default-src 'self'.*frame-ancestors 'self'/);
  assert.equal(page.headers['x-content-type-options'], 'nosniff');
});

test('no file outside the show folder can be read', async () => {
  for (const to of [HOME, WIFI]) {
    for (const path of ['/../secret.html', '/%2e%2e/secret.html', '/..%2fsecret.html', '/assets/..%2f..%2fsecret.html', '/..%5csecret.html', '/link.html', '/%00', '//etc/passwd', '/assets']) {
      const { status, text } = await call({ to, method: 'GET', path });
      assert.equal(status, 404, path);
      assert.doesNotMatch(text, /SECRET/);
    }
    assert.equal((await call({ to, method: 'GET', path: '/%' })).status, 400);
  }
});

test('sounds can be read in parts', async () => {
  const part = await call({ to: HOME, method: 'GET', path: '/assets/a.js', headers: { Range: 'bytes=2-4' } });
  assert.deepEqual([part.status, part.text, part.headers['content-range']], [206, '234', 'bytes 2-4/10']);
  assert.equal((await call({ to: HOME, method: 'GET', path: '/assets/a.js', headers: { Range: 'bytes=99-' } })).status, 200);
});

test('a message sent again runs once, and the phone sees the right state after coming back', async () => {
  const screen = await openScreen();
  const cookie = cookieOf(await scan(await showCode(screen)));
  const body = { type: 'black', on: true, id: 'command-2', rev: '' };
  const send = () => call({ path: '/api/controller', cookie, body });
  const answers = await Promise.all([send(), send(), send()]);
  answers.push(await send());
  assert.deepEqual(answers.map(({ json }) => json), Array(4).fill({ ok: true }));
  assert.equal(screen.seen.length, 1);

  const first = stream('/api/controller/events', { cookie });
  await first.until(({ type }) => type === 'state');
  first.close();
  await screen.tell('report', { stage: { ...STAGE, page: 'jackpot', rev: 'rev-later' }, done: [] });
  const second = stream('/api/controller/events', { cookie });
  const now = await second.until(({ type }) => type === 'state');
  assert.deepEqual([now.stage.page, now.screen, now.connect], ['jackpot', true, null]);
  assert.equal(now.guests[0].you, true);
  assert.ok(await second.until(({ type }) => type === 'ping'));

  screen.close();
  await second.until((message) => message.type === 'state' && !message.screen);
  const refused = await call({ path: '/api/controller', cookie, body: { ...body, id: 'command-3' } });
  assert.equal(refused.json.reason, 'no-screen');
  const back = await openScreen();
  await back.tell('remove-all');
  back.close();
  second.close();
});

test('a screen that does not answer is reported, and the message is not sent again', async () => {
  const screen = await openScreen({ answers: false });
  const cookie = cookieOf(await scan(await showCode(screen)));
  const body = { type: 'undo', id: 'command-4', rev: 'x' };
  assert.equal((await call({ path: '/api/controller', cookie, body })).json.reason, 'no-answer');
  assert.equal((await call({ path: '/api/controller', cookie, body })).json.reason, 'no-answer');
  assert.equal(screen.events.messages.filter(({ type }) => type === 'command').length, 1);
  await screen.tell('remove-all');
  screen.close();
});

test('pages that are not built and unknown messages do not reach the screen', async () => {
  const screen = await openScreen();
  const cookie = cookieOf(await scan(await showCode(screen)));
  const send = (body) => call({ path: '/api/controller', cookie, body });
  assert.equal((await send({ type: 'page', page: 'word-war', id: 'command-5', rev: '' })).json.reason, 'missing');
  for (const body of [
    { type: 'page', page: '../../etc/passwd', id: 'command-6', rev: '' },
    { type: 'page', page: 'constructor', id: 'command-6', rev: '' },
    { type: '__proto__', id: 'command-6', rev: '' },
    { type: 'toString', id: 'command-6', rev: '' },
    { type: 'black', on: 'yes', id: 'command-6', rev: '' },
    { type: 'black', on: true, id: 'command-6', rev: '', extra: 1 },
    { type: 'act', action: 'a'.repeat(500), id: 'command-6', rev: '' },
    { type: 'undo', rev: '' },
    [],
  ]) assert.equal((await send(body)).status, 400, JSON.stringify(body));
  assert.equal(screen.seen.length, 0);
  await screen.tell('remove-all');
  screen.close();
});

test('a connected phone can show a code on itself only, and remove another phone', async () => {
  const screen = await openScreen();
  const one = cookieOf(await scan(await showCode(screen)));
  const events = stream('/api/controller/events', { cookie: one });
  await events.until(({ type }) => type === 'state');
  const from = screen.events.messages.length;
  await call({ path: '/api/controller', cookie: one, body: { type: 'code-here' } });
  const mine = await events.until((message) => message.connect?.link);
  assert.ok(screen.events.messages.slice(from).every(({ connect }) => !connect));
  const two = cookieOf(await scan(new URL(mine.connect.link).hash.slice(3)));
  const other = stream('/api/controller/events', { cookie: two });
  await other.until(({ type }) => type === 'state');
  const { guests } = await events.until((message) => message.guests?.length === 2);
  await call({ path: '/api/controller', cookie: one, body: { type: 'remove', guest: guests.find(({ you }) => !you).id } });
  assert.equal((await other.until(({ type }) => type === 'gone')).reason, 'removed');
  await pause(30);
  assert.equal(other.ended, true);
  const refused = await call({ path: '/api/controller', cookie: two, body: { type: 'black', on: true, id: 'command-7', rev: '' } });
  assert.deepEqual([refused.status, refused.json.reason], [401, 'removed']);
  await screen.tell('remove-all');
  events.close();
  screen.close();
});

test('at most four controllers', async () => {
  const screen = await openScreen();
  const open = [];
  for (let i = 0; i < 4; i += 1) {
    const events = stream('/api/controller/events', { cookie: cookieOf(await scan(await showCode(screen))) });
    await events.until(({ type }) => type === 'state');
    open.push(events);
  }
  assert.equal((await scan(await showCode(screen))).json.reason, 'full');
  open[0].close();
  await screen.events.until((message) => message.guests?.some(({ online }) => !online));
  await pause(30);
  assert.equal((await scan(await showCode(screen))).status, 200);
  await screen.tell('remove-all');
  open.forEach((events) => events.close());
  screen.close();
});

test('the computer controls the show without a code, and can change the network', async () => {
  const screen = await openScreen();
  const answer = await call({ to: HOME, path: '/api/connect', body: { local: true } });
  assert.equal(answer.status, 200);
  const cookie = cookieOf(answer);
  assert.equal((await call({ to: HOME, path: '/api/controller', cookie, body: { type: 'black', on: false, id: 'command-8', rev: '' } })).json.ok, true);
  await showCode(screen);
  const from = screen.events.messages.length;
  await screen.tell('network', { address: OTHER });
  const moved = await screen.events.until((message) => message.connect?.link?.includes(OTHER), from);
  assert.equal(moved.allow, `sudo ufw allow from 127.0.0.0/24 to any port ${PORT} proto tcp`);
  assert.equal((await call({ to: OTHER, method: 'GET', path: '/controller.html' })).status, 200);
  await assert.rejects(call({ to: WIFI, method: 'GET', path: '/controller.html' }));
  await screen.tell('network', { address: '8.8.8.8' });
  await screen.tell('network', { address: WIFI });
  await screen.tell('remove-all');
  screen.close();
});

test('a slow or broken visitor does not stop the show', async () => {
  const socket = openSocket(PORT, WIFI);
  socket.on('error', () => {});
  await new Promise((done) => socket.on('connect', done));
  socket.write('GET / HTTP/1.1\r\nHost');
  const broken = openSocket(PORT, WIFI);
  broken.on('error', () => {});
  await new Promise((done) => broken.on('connect', done));
  broken.write('nonsense\r\n\r\n');
  assert.equal((await call({ method: 'GET', path: '/controller.html' })).status, 200);
  socket.destroy();
  broken.destroy();
});
