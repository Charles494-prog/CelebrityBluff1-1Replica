import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LAG, LOCKOUT, buzz, isLate, judge, lookOf, nextChange, setMode, setRace, setSeconds, setTeams, start } from '../src/buzzer/turns.js';

const T = 100_000;
const [A, B, C] = ['team-1', 'team-2', 'team-3'];
const NAMES = ['RED', 'BLUE'];

function ready({ names = NAMES, phase = 'open' } = {}) {
  let state = setMode(setTeams(start(), names, T), 'phones', T);
  state = setRace(state, { word: 0, phase: 'locked' }, T);
  return phase === 'locked' ? state : setRace(state, { word: 0, phase }, T);
}

const press = (state, team, now = T + 5_000, turn = state.turn) => buzz(state, { team, turn }, now);
const hit = (state, team, now) => {
  const { state: next, result } = press(state, team, now);
  assert.equal(result, 'first');
  return next;
};
const say = (state, action, now = T + 6_000) => {
  const next = judge(state, action, now);
  assert.ok(next, action);
  return next;
};
const view = (state, team, now = T + 5_000) => lookOf(state, team, now).view;

test('hands is the usual way, and then no phone can buzz', () => {
  const state = setRace(setTeams(start(), NAMES, T), { word: 0, phase: 'open' }, T);
  assert.equal(state.mode, 'hands');
  assert.equal(press(state, A).result, 'off');
  assert.equal(view(state, A), 'hands');
  assert.equal(judge(state, 'nobody', T), null);
});

test('the first team to arrive has the turn, the second has not', () => {
  const state = hit(ready(), B);
  assert.equal(state.first, B);
  assert.equal(press(state, A).result, 'other');
  assert.equal(press(state, B).result, 'first');
  assert.equal(press(state, A).state, state);
  assert.deepEqual([view(state, B), view(state, A), lookOf(state, A, T).other], ['first', 'other', 'BLUE']);
});

test('wrong, wrong, and the first team may buzz again, as often as needed', () => {
  let state = ready();
  for (let round = 0; round < 3; round += 1) {
    state = say(hit(state, A), 'wrong');
    assert.deepEqual(state.out, [A]);
    assert.equal(press(state, A).result, 'locked');
    assert.equal(view(state, A), 'locked');
    state = say(hit(state, B), 'wrong');
    assert.deepEqual(state.out, [B]);
    assert.equal(press(state, B).result, 'locked');
  }
  state = say(hit(state, A), 'right');
  assert.deepEqual([state.phase, state.winner, view(state, A), view(state, B)], ['done', A, 'won', 'lost']);
  assert.equal(press(state, B).result, 'done');
});

test('with three teams everyone gets a turn before the first may buzz again', () => {
  let state = ready({ names: ['RED', 'BLUE', 'GREEN'] });
  state = say(hit(state, A), 'wrong');
  state = say(hit(state, B), 'wrong');
  assert.deepEqual(state.out, [A, B]);
  state = say(hit(state, C), 'wrong');
  assert.deepEqual(state.out, [C]);
  assert.equal(view(state, A), 'ready');
});

test('a team that is alone is never locked for good', () => {
  const state = say(hit(ready({ names: ['RED'] }), A), 'wrong');
  assert.deepEqual(state.out, []);
});

test('time that runs out changes nothing until the host decides', () => {
  const state = hit(ready(), A, T + 5_000);
  assert.equal(state.until, T + 10_000);
  assert.deepEqual([isLate(state, T + 9_999), isLate(state, T + 10_000)], [false, true]);
  const late = lookOf(state, A, T + 60_000);
  assert.deepEqual([late.view, late.late, late.left], ['first', true, 0]);
  assert.equal(press(state, B, T + 60_000).result, 'other');
  assert.equal(say(state, 'right', T + 60_000).winner, A);
  assert.deepEqual(say(state, 'wrong', T + 60_000).out, [A]);
});

test('the host can change the answer time, within limits', () => {
  assert.equal(hit(setSeconds(ready(), 12), A, T + 5_000).until, T + 17_000);
  for (const seconds of [1, 61, 2.5, NaN]) assert.equal(setSeconds(ready(), seconds).seconds, 5);
});

test('pressing early locks that phone for a short time, also after the letters open', () => {
  let state = ready({ phase: 'locked' });
  const early = press(state, A, T + 5_000);
  assert.equal(early.result, 'early');
  assert.equal(view(early.state, A), 'early');
  assert.equal(view(early.state, B), 'wait');
  assert.equal(nextChange(early.state, T + 5_000), LOCKOUT);
  assert.equal(press(early.state, A, T + 5_500).state, early.state, 'more presses do not make it longer');
  state = setRace(early.state, { word: 0, phase: 'open' }, T + 5_200);
  assert.equal(press(state, A, T + 5_300).result, 'early');
  assert.equal(view(state, B, T + 5_300), 'ready');
  assert.equal(press(state, A, T + 5_000 + LOCKOUT).result, 'first');
});

test('a press that was on its way while the letters opened counts, an old one never does', () => {
  const locked = ready({ phase: 'locked' });
  const state = setRace(locked, { word: 0, phase: 'open' }, T);
  assert.equal(press(state, A, T + 100, locked.turn).result, 'first');
  assert.equal(press(state, A, T + LAG + 1, locked.turn).result, 'stale');
  assert.equal(press(state, A, T + 100, locked.turn - 1).result, 'stale');
  assert.equal(press(state, A, T + 100, state.turn + 1).result, 'stale');
});

test('the same report again changes nothing, a new word starts clean', () => {
  let state = say(hit(ready(), A), 'wrong');
  assert.equal(setRace(state, { word: 0, phase: 'open' }, T), state);
  state = setRace(state, { word: 0, phase: 'done' }, T);
  assert.deepEqual([state.phase, state.winner], ['done', null]);
  state = setRace(state, { word: 1, phase: 'locked' }, T);
  assert.deepEqual([state.phase, state.out], ['locked', []]);
});

test('showing the answer keeps the winner, and taking it back opens the word again', () => {
  let state = setRace(say(hit(ready(), A), 'right'), { word: 0, phase: 'done' }, T);
  assert.equal(state.winner, A);
  state = setRace(state, { word: 0, phase: 'open' }, T);
  assert.deepEqual([state.phase, state.winner, state.out], ['open', null, []]);
});

test('leaving Word War holds the turn, coming back continues it', () => {
  const state = hit(ready(), A);
  const away = setRace(state, null, T);
  assert.equal(press(away, B).result, 'off');
  assert.equal(view(away, A), 'wait');
  assert.equal(judge(away, 'wrong', T), null);
  const back = setRace(away, { word: 0, phase: 'open' }, T);
  assert.deepEqual([back.phase, back.first, view(back, A)], ['answer', A, 'first']);
});

test('switching in the middle of a word opens the buzzers at once, and stops them at once', () => {
  const hands = setMode(hit(ready(), A), 'hands', T);
  assert.deepEqual([hands.first, press(hands, B).result], [null, 'off']);
  const phones = setMode(hands, 'phones', T);
  assert.deepEqual([phones.phase, view(phones, A), view(phones, B)], ['open', 'ready', 'ready']);
  const over = setMode(setMode(say(hit(phones, A), 'right'), 'hands', T), 'phones', T);
  assert.deepEqual([over.phase, view(over, B)], ['done', 'done']);
});

test('an eliminated team has no buzzer, and the others keep theirs', () => {
  const three = setTeams(start(), ['TEAM 1', 'TEAM 2', 'TEAM 3'], T);
  const two = setTeams(three, ['TEAM 1', 'TEAM 3'], T);
  assert.deepEqual(two.teams, [{ id: A, name: 'TEAM 1' }, { id: C, name: 'TEAM 3' }]);
  const open = setRace(setMode(two, 'phones', T), { word: 0, phase: 'open' }, T);
  assert.equal(press(open, B).result, 'no-team');
  assert.equal(view(open, B), 'choose');
  assert.deepEqual(setTeams(two, ['TEAM 1', 'TEAM 3', 'TEAM 2'], T).teams[2], { id: 'team-4', name: 'TEAM 2' });
});

test('a new name keeps the phone, two teams with one name stay apart, no list changes nothing', () => {
  const state = ready();
  assert.deepEqual(setTeams(state, ['RED', 'SHARKS'], T).teams[1], { id: B, name: 'SHARKS' });
  assert.deepEqual(setTeams(state, ['RED', 'RED'], T).teams.map(({ id }) => id), [A, B]);
  assert.equal(setTeams(state, [], T), state);
  assert.equal(setTeams(state, NAMES, T), state);
});

test('a team that is removed while it answers gives the turn back', () => {
  const state = setTeams(hit(ready({ names: ['RED', 'BLUE', 'GREEN'] }), B), ['RED', 'GREEN'], T);
  assert.deepEqual([state.phase, state.first], ['open', null]);
  const locked = say(hit(ready({ names: ['RED', 'BLUE', 'GREEN'] }), A), 'wrong');
  assert.deepEqual(setTeams(say(hit(locked, B), 'wrong'), ['RED', 'BLUE'], T).out, []);
});

test('the host can give the turn, open for every team, or end the word', () => {
  const state = say(hit(ready(), A), 'wrong');
  assert.equal(say(state, `give:${A}`).first, A);
  assert.equal(judge(state, 'give:team-9', T), null);
  assert.equal(judge(state, 'right', T), null);
  assert.deepEqual(say(state, 'open-all').out, []);
  const over = say(state, 'nobody');
  assert.deepEqual([over.phase, over.winner, view(over, A)], ['done', null, 'done']);
  assert.equal(judge(over, 'nobody', T), null);
  assert.equal(say(over, 'open-all').phase, 'open');
});
