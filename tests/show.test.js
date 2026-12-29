import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as pause } from 'node:timers/promises';
import { createCodes } from '../server/codes.js';
import { deviceName } from '../server/guests.js';
import { allowCommand, firewallState, listNetworks, subnetOf } from '../server/network.js';
import { createCalls, createConfirm, createDesk, isCall } from '../src/show/desk.js';
import { openStream, post, randomId } from '../src/show/link.js';
import { PAGES } from '../src/show/pages.js';

const ip = (address, bits = 24) => ({ family: 'IPv4', internal: false, address, cidr: `${address}/${bits}` });

test('codes: long, random, once, and the older one still works for a moment', () => {
  let now = 0;
  const codes = createCodes({ now: () => now, life: 40 });
  const one = codes.issue();
  now = 20;
  const two = codes.issue();
  assert.equal(one.length, 43);
  assert.notEqual(one, two);
  assert.ok(codes.check(one, 'a').ok && codes.check(two, 'a').ok);
  codes.use(two, 'a', { id: 'phone' });
  assert.deepEqual(codes.check(two, 'a').again, { id: 'phone' });
  assert.equal(codes.check(two, 'b').reason, 'used');
  assert.equal(codes.check(one, 'b').reason, 'used');
  const three = codes.issue();
  now = 60;
  assert.equal(codes.check(three, 'a').reason, 'expired');
  assert.equal(codes.check('made up', 'a').reason, 'unknown');
  now = 700_000;
  codes.issue();
  assert.equal(codes.check(two, 'b').reason, 'unknown');
});

test('a double tap sends one message', async () => {
  let now = 0;
  const sent = [];
  let answer;
  const desk = createDesk({ now: () => now, send: (command) => { sent.push(command); return new Promise((done) => { answer = done; }); } });
  const first = desk.press({ type: 'act', action: 'next' }, 'rev-1');
  assert.equal((await desk.press({ type: 'act', action: 'next' }, 'rev-1')).reason, 'double');
  answer({ ok: true });
  assert.equal((await first).ok, true);
  now = 300;
  assert.equal((await desk.press({ type: 'act', action: 'next' }, 'rev-2')).reason, 'double');
  now = 600;
  desk.press({ type: 'act', action: 'next' }, 'rev-2');
  assert.equal(sent.length, 2);
  assert.notEqual(sent[0].id, sent[1].id);
  assert.equal(sent[1].rev, 'rev-2');
});

test('restart needs a second, separate press', () => {
  let now = 0;
  const confirm = createConfirm({ now: () => now });
  assert.equal(confirm.press(), 'ask');
  now = 200;
  assert.equal(confirm.press(), 'wait');
  now = 900;
  assert.equal(confirm.press(), 'yes');
  assert.equal(confirm.press(), 'ask');
  now = 9_000;
  assert.equal(confirm.press(), 'ask');
});

test('a message that got lost is sent again with the same id', async () => {
  const bodies = [];
  const fetcher = async (url, { body }) => {
    bodies.push(body);
    if (bodies.length < 3) throw new TypeError('no network');
    return { status: 200, json: async () => ({ ok: true }) };
  };
  assert.deepEqual(await post('/x', { id: randomId() }, { fetcher, rest: 1 }), { ok: true, status: 200 });
  assert.equal(new Set(bodies).size, 1);
  const dead = async () => { throw new TypeError('no network'); };
  assert.equal((await post('/x', {}, { fetcher: dead, rest: 1 })).reason, 'offline');
});

test('a quiet connection counts as lost and opens again by itself', async () => {
  const opened = [];
  class Source {
    constructor() { opened.push(this); }
    close() { this.closed = true; }
  }
  const seen = [];
  let lost = 0;
  const stream = openStream('/x', { Source, silence: 150, slowest: 10, onLost: () => { lost += 1; }, onMessage: (message) => seen.push(message.n) });
  opened[0].onmessage({ data: '{"type":"state","n":1}' });
  opened[0].onmessage({ data: '{"type":"ping"}' });
  while (opened.length < 2) await pause(5);
  assert.equal(lost, 1);
  assert.ok(opened[0].closed);
  opened.at(-1).onmessage({ data: '{"type":"state","n":2}' });
  opened[0].onmessage({ data: '{"type":"state","n":99}' });
  stream.stop();
  const count = opened.length;
  await pause(200);
  assert.deepEqual(seen, [1, 2]);
  assert.equal(opened.length, count);
});

test('the Wi-Fi address comes first, virtual ones last', () => {
  const list = listNetworks({ lo: [{ ...ip('127.0.0.1', 8), internal: true }], docker0: [ip('172.17.0.1', 16)], eth0: [ip('10.0.0.5')], wlp2s0: [ip('192.168.1.20')], tun0: [ip('10.8.0.2')] });
  assert.deepEqual(list.map(({ name }) => name), ['wlp2s0', 'eth0', 'docker0', 'tun0']);
  assert.equal(subnetOf('192.168.1.20/24'), '192.168.1.0/24');
  assert.equal(subnetOf('172.20.200.9/20'), '172.20.192.0/20');
  assert.equal(allowCommand(list[0], 4180), 'sudo ufw allow from 192.168.1.0/24 to any port 4180 proto tcp');
});

test('every page has its own name and file, and only Matira Matibay is optional', () => {
  assert.equal(PAGES.length, 13);
  assert.equal(new Set(PAGES.map(({ id }) => id)).size, 13);
  assert.equal(new Set(PAGES.map(({ file }) => file)).size, 13);
  assert.deepEqual(PAGES.filter(({ label }) => label.includes('optional')).map(({ id }) => id), ['matira-matibay']);
  assert.equal(deviceName('Mozilla/5.0 (Linux; Android 15) Mobile'), 'Android phone');
});

test('the firewall setting is read, never changed', () => {
  const folder = mkdtempSync(join(tmpdir(), 'ufw-'));
  const file = join(folder, 'ufw.conf');
  writeFileSync(file, '# ENABLED=no\nENABLED=yes\n');
  assert.equal(firewallState(file), 'on');
  writeFileSync(file, 'ENABLED=no\n');
  assert.equal(firewallState(file), 'off');
  assert.equal(firewallState(join(folder, 'none')), 'unknown');
  rmSync(folder, { recursive: true });
});

const topTen = (more = {}) => ({ page: 'top-10', rev: 'r0', play: { step: 'play', at: 0, list: ['a', 'b', 'c'] }, ...more });
const callFact = { type: 'act', action: 'fact' };

function slowTopTen(trip) {
  let stage = topTen();
  const kept = [];
  const failed = [];
  const calls = createCalls({
    rest: 1,
    quiet: 40,
    patience: 200,
    stage: () => stage,
    onFail: (reason) => failed.push(reason),
    async send(command, rev) {
      await new Promise((done) => setTimeout(done, trip));
      if (rev !== stage.rev) return { ok: false, reason: 'changed' };
      kept.push([stage.play.at, command.action]);
      const at = stage.play.at + 1;
      stage = topTen({ rev: `r${at}`, play: { ...stage.play, at: Math.min(at, 2), step: at > 2 ? 'review' : 'play' } });
      return { ok: true };
    },
  });
  return { calls, kept, failed, set: (next) => { stage = next; }, get stage() { return stage; } };
}
const rest = (time) => new Promise((done) => setTimeout(done, time));

test('Top 10: quick answers all count, each for the statement that was shown', async () => {
  const { calls, kept, failed } = slowTopTen(120);
  assert.equal(calls.press(callFact), true);
  assert.equal(calls.seen(topTen()).play.at, 1);
  assert.equal(calls.press(callFact), false);
  await rest(60);
  assert.equal(calls.press({ type: 'act', action: 'bluff' }), true);
  await rest(60);
  assert.equal(calls.press(callFact), true);
  await rest(60);
  assert.equal(calls.press(callFact), false);
  await calls.work;
  assert.deepEqual(kept, [[0, 'fact'], [1, 'bluff'], [2, 'fact']]);
  assert.deepEqual(failed, []);
});

test('Top 10: a failed answer drops the ones after it and says so', async () => {
  const show = slowTopTen(80);
  show.calls.press(callFact);
  await rest(50);
  show.calls.press(callFact);
  show.set(topTen({ rev: 'other' }));
  await show.calls.work;
  assert.deepEqual(show.kept, []);
  assert.deepEqual(show.failed, ['changed']);
  assert.equal(show.calls.seen(show.stage).play.at, 0);
});

test('only FACT and BLUFF of a running Top 10 are quick answers', () => {
  assert.equal(isCall(topTen(), callFact), true);
  assert.equal(isCall(topTen(), { type: 'undo' }), false);
  assert.equal(isCall(topTen({ page: 'fact-or-bluff' }), callFact), false);
  assert.equal(isCall(topTen({ play: { step: 'review' } }), callFact), false);
});
