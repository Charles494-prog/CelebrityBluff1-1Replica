import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { test } from 'node:test';
import { createBuzzerHost, hostSteps, hostText, raceOf } from '../src/buzzer/host.js';
import { buzz, isLockedOut, judge, lookOf, setMode, setRace, setTeams, start } from '../src/buzzer/turns.js';
import { WORDS, cleanCode, isCode } from '../src/buzzer/words.js';
import { newJoinCode } from '../server/players.js';

const TEAMS = [{ id: 'team-1', name: 'RED', locked: false }, { id: 'team-2', name: 'BLUE', locked: false }];
const BASE = { mode: 'phones', up: true, away: false, phase: 'open', turn: 7, first: null, winner: null, left: 0, late: false, teams: TEAMS };
const actions = (more) => hostSteps({ ...BASE, ...more }).map(({ action }) => action);

test('the Word War scene tells when the buzzers are open', () => {
  const race = (phase, word = 2) => raceOf({ word, phase, step: 0, paused: false });
  assert.deepEqual(['ready', 'clue', 'scramble', 'answer'].map((phase) => race(phase)?.phase), ['locked', 'locked', 'open', 'done']);
  assert.equal(race('over'), null);
  assert.equal(race('toString'), null);
});

test('the host sees only the steps that can be done now', () => {
  assert.deepEqual(actions({ mode: 'hands' }), []);
  assert.deepEqual(actions({ up: false, phase: 'locked' }), []);
  assert.deepEqual(actions({}), ['give:team-1', 'give:team-2', 'nobody']);
  assert.deepEqual(actions({ phase: 'answer', first: 'team-1' }), ['right', 'wrong', 'nobody', 'open-all']);
  assert.deepEqual(actions({ phase: 'done' }), ['open-all']);
  assert.match(hostSteps({ ...BASE, phase: 'answer', first: 'team-1', late: true })[1].label, /^Too slow/);
});

test('every step the host sees is accepted by the rules', () => {
  let open = setMode(setTeams(start(), ['RED', 'BLUE'], 0), 'phones', 0);
  open = setRace(open, { word: 0, phase: 'open' }, 0);
  const answer = buzz(open, { team: 'team-1', turn: open.turn }, 10).state;
  for (const state of [open, answer, judge(answer, 'wrong', 20), judge(answer, 'right', 20), judge(open, 'nobody', 20)]) {
    const shown = { ...BASE, ...state, up: true, teams: state.teams.map((team) => ({ ...team, locked: isLockedOut(state, team.id) })) };
    hostSteps(shown).forEach(({ action }) => assert.ok(judge(state, action, 30), `${state.phase} ${action}`));
  }
});

test('the text for the host says who was first and that the host decides', () => {
  assert.equal(hostText({ ...BASE, phase: 'answer', first: 'team-2', late: true }), 'BLUE was first. Time is up. You decide.');
  assert.equal(hostText({ ...BASE, phase: 'done', winner: 'team-1' }), 'RED was right.');
  assert.equal(hostText({ ...BASE, mode: 'hands' }), 'Teams raise their hands.');
});

test('the client counts down by itself and sends the turn it was looking at', async () => {
  let time = 1_000;
  const sent = [];
  const seen = [];
  const host = createBuzzerHost({ send: async (body) => { sent.push(body); return { ok: true }; }, onChange: (state) => seen.push(state.phase), now: () => time, newId: () => 'press-0001' });
  assert.deepEqual(await host.press('wrong'), { ok: false, reason: 'offline' });
  assert.equal(host.receive({ type: 'state' }), false);
  assert.equal(host.receive({ type: 'buzzer', buzzer: { ...BASE, phase: 'answer', first: 'team-1', left: 5_000 } }), true);
  time += 1_200;
  assert.equal(host.left, 3_800);
  time += 9_000;
  assert.equal(host.left, 0);
  await host.press('wrong');
  assert.deepEqual(sent, [{ type: 'buzzer', id: 'press-0001', action: 'wrong', turn: 7 }]);
  assert.deepEqual(seen, ['answer']);
});

test('the player page has words for every state, and accepts the codes that are made', () => {
  const source = readFileSync(resolve(import.meta.dirname, '../src/buzzer/turns.js'), 'utf8');
  const views = [...source.matchAll(/view\('([a-z]+)'/g)].map((found) => found[1]).filter((view) => view !== 'choose');
  assert.ok(views.length > 8);
  views.forEach((view) => assert.ok(WORDS[view], view));
  assert.equal(lookOf(start(), null, 0).view, 'hands');
  for (let i = 0; i < 200; i += 1) assert.ok(isCode(newJoinCode()));
  assert.equal(cleanCode(' ab2-c d3x9'), 'AB2CD3');
});

test('the player page loads nothing that holds questions or answers', () => {
  const root = resolve(import.meta.dirname, '..');
  const page = readFileSync(resolve(root, 'buzzer.html'), 'utf8');
  const waiting = [...page.matchAll(/<script[^>]+src="\/([^"]+)"/g)].map((found) => resolve(root, found[1]));
  const files = new Set();
  while (waiting.length) {
    const file = waiting.pop();
    if (files.has(file)) continue;
    files.add(file);
    [...readFileSync(file, 'utf8').matchAll(/(?:from|import)\s*\(?\s*'([^']+)'/g)].forEach((found) => waiting.push(resolve(dirname(file), found[1])));
  }
  assert.deepEqual([...files].map((file) => file.slice(root.length + 1)).sort(), ['src/buzzer/player-main.js', 'src/buzzer/words.js', 'src/show/link.js']);
});
