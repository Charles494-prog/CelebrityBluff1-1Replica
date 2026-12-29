import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TOPICS } from '../src/game/round-3-data.js';
import { guideStep, lostStep, nextChoice } from '../src/show/guide.js';
import { createShow } from './guide-show.js';

const keys = (show, count) => Array.from({ length: count }, () => {
  const { key } = show.step();
  show.main();
  return key;
});
const pressIn = (list, label) => list.find((one) => one.label.startsWith(label));

function toRound1(show) {
  keys(show, 9);
  return show;
}

const callOf = (show, word) => show.press(show.step().calls.find((one) => one.word === word));

function playSquare(show, square, team, { call = 'FACT', verdict = 'right' } = {}) {
  assert.equal(show.step().key, 'who');
  show.press(show.step().choices[team]);
  assert.equal(show.step().key, 'pick');
  show.press(show.step().choices[square]);
  assert.deepEqual(keys(show, 2), ['card', 'question']);
  assert.equal(show.step().key, 'answers');
  callOf(show, call);
  assert.deepEqual(keys(show, 1), ['others']);
  assert.equal(show.step().key, 'call');
  callOf(show, (verdict === 'right') === (call === 'FACT') ? 'FACT' : 'BLUFF');
  assert.deepEqual(keys(show, 3), ['reveal', 'truth', 'judge']);
  assert.equal(show.step().key, 'given');
  show.main();
  assert.equal(show.step().key, 'board');
  show.main();
}

function playRound1(show, verdicts = [['right', 'wrong', 'wrong'], ['right', 'right', 'wrong']]) {
  verdicts.forEach((set, i) => {
    keys(show, 4);
    set.forEach((verdict, team) => playSquare(show, team, team, { verdict }));
    if (!i) show.main();
  });
}

const phones = (more = {}) => ({
  mode: 'phones', seconds: 5, code: 'K7MP4X', address: '192.0.2.20:4180/buzz', link: 'http://192.0.2.20:4180/buzzer.html#j=K7MP4X',
  phase: 'locked', away: false, up: false, word: 0, turn: 3, first: null, winner: null, left: 0, late: false,
  teams: [{ id: 'team-1', name: 'TEAM 1', phone: 'on', asked: false, locked: false }, { id: 'team-2', name: 'TEAM 2', phone: 'on', asked: false, locked: false }],
  ...more,
});

function toWar(options) {
  const show = createShow({ names: ['TEAM 1', 'TEAM 2'], ...options });
  show.press({ command: { type: 'page', page: 'word-war' } });
  return show;
}

test('the opening is led by one big button at a time', () => {
  const show = createShow();
  assert.deepEqual(keys(show, 9), ['start', 'teams', 'welcome', 'players', 'bluffers', 'show-jackpot', 'peek', 'ready', 'fact-or-bluff-intro']);
  assert.equal(show.step().key, 'squares');
});

test('the first step says when the sound is off', () => {
  const show = createShow();
  show.show.sound = false;
  assert.ok(show.step().body[0].rows.some(({ text }) => text === 'Sound is off'));
});

test('Bluffers / Gangnamamam’s is the name of the group, and the players have the typed names', () => {
  const show = createShow({ names: ['Mga Anak ni Inang', 'B', 'C'] });
  keys(show, 3);
  assert.match(show.step().say, /welcome Mga Anak ni Inang!/);
  show.main();
  assert.match(show.step().say, /our Bluffers \/ Gangnamamam’s!/);
  assert.match(show.step().hint, /by their own name/);
});

test('no team is chosen for the host, and the question waits for one', () => {
  const show = toRound1(createShow());
  keys(show, 4);
  const step = show.step();
  assert.equal(step.key, 'who');
  assert.deepEqual(step.choices.map(({ label }) => label), ['TEAM 1', 'TEAM 2', 'TEAM 3']);
  assert.ok(step.choices.every(({ on }) => !on));
  assert.equal(step.main, null);
  assert.throws(() => show.main());
  show.press(step.choices[2]);
  assert.equal(show.step().key, 'pick');
  assert.match(show.step().title, /TEAM 3/);
  show.press(show.step().choices[1]);
  assert.equal(show.step().key, 'card');
  assert.equal(show.step().main.label, 'Show the question');
  assert.match(show.step().say, /TEAM 3, choose one Bluffer/);
});

test('one square has a step for every part of the script', () => {
  const show = toRound1(createShow());
  keys(show, 4);
  show.press(show.step().choices[0]);
  show.press(show.step().choices[1]);
  show.main();
  assert.equal(show.step().key, 'question');
  assert.equal(show.step().secret.text, 'NGIPIN');
  assert.match(show.step().say, /25,600/);
  show.main();
  assert.equal(show.step().key, 'answers');
  assert.equal(show.step().main, null);
  assert.equal(show.step().secret.text, 'NGIPIN');
  callOf(show, 'FACT');
  assert.equal(show.stage().play.step, 'question');
  assert.equal(show.step().key, 'others');
  show.main();
  assert.equal(show.step().key, 'call');
  callOf(show, 'BLUFF');
  assert.equal(show.stage().play.step, 'question');
  assert.equal(show.step().key, 'reveal');
  show.main();
  assert.equal(show.step().title, 'It is a FACT!');
  show.main();
  assert.equal(show.step().title, 'TEAM 1 was wrong!');
  assert.match(show.step().main.label, /^Wrong: the others get 10 each/);
  assert.match(show.step().more[0].label, /^Right: TEAM 1 gets 20/);
  show.main();
  assert.deepEqual(show.points, [0, 10, 10]);
  assert.equal(show.step().title, 'The others get 10 each');
  assert.equal(show.step().main.label, 'Show the Scoreboard');
  show.main();
  assert.equal(show.step().main.label, 'Next square');
  show.main();
  assert.equal(show.step().choices[0].off, true);
  show.press(show.step().choices[1]);
  assert.equal(show.step().choices[1].off, true);
  assert.equal(show.step().at, 'Square 2 of 3');
});

test('a team that played is off until the next set', () => {
  const show = toRound1(createShow());
  keys(show, 4);
  playSquare(show, 0, 0);
  const [one, two] = show.step().choices;
  assert.equal(one.off, true);
  assert.equal(one.side, 'Played');
  assert.equal(two.off, false);
});

test('the last team leaves after both sets, with a question first', () => {
  const show = toRound1(createShow());
  playRound1(show);
  const step = show.step();
  assert.equal(step.key, 'out');
  assert.match(step.main.label, /^Eliminate TEAM \d…$/);
  assert.ok(step.main.ask.title);
  show.main();
  assert.equal(show.step().key, 'round-1-end');
  assert.equal(show.stage().teams.length, 2);
  show.main();
  show.main();
  assert.equal(show.step().key, 'rules');
});

function toTie(options) {
  const show = toRound1(createShow(options));
  playRound1(show, [['right', 'right', 'right'], ['right', 'right', 'right']]);
  assert.equal(show.step().key, 'out');
  return show;
}
const sayTie = (show, name, word) => show.press(show.step().after[0].rows.find(({ label }) => label.startsWith(name)).calls.find((one) => one.word === word));

test('teams with the same last points can play the tie-breaker, or the host decides', () => {
  const show = toTie();
  assert.equal(show.step().more.filter(({ label }) => label.startsWith('Eliminate')).length, 3);
  assert.equal(show.step().main.label, 'Play the tie-breaker');
  show.main();
  assert.equal(show.step().key, 'tie-ready');
  assert.match(show.step().say, /After two statements, the team with no right answer is out/);
  assert.match(show.step().after[0].title, /Kamay sa dibdib!/);
});

test('tie-breaker: two right answers stay, the third team leaves', () => {
  const show = toTie();
  keys(show, 2);
  assert.equal(show.step().key, 'tie-open');
  assert.equal(show.step().secret.text, 'FACT');
  sayTie(show, 'TEAM 2', 'FACT');
  assert.match(show.step().title, /TEAM 2 is right and stays/);
  show.main();
  assert.doesNotMatch(show.step().say, /TEAM 2/);
  show.main();
  assert.deepEqual(show.step().after[0].rows.map(({ label }) => label), ['TEAM 1 says', 'TEAM 3 says']);
  sayTie(show, 'TEAM 3', 'BLUFF');
  show.main();
  assert.equal(show.step().title, 'TEAM 1 leaves the game');
  show.main();
  assert.equal(show.step().key, 'round-1-end');
  assert.deepEqual(show.stage().teams.map(({ name }) => name), ['TEAM 2', 'TEAM 3']);
});

test('tie-breaker: a wrong answer is out at once', () => {
  const show = toTie();
  keys(show, 2);
  sayTie(show, 'TEAM 3', 'BLUFF');
  assert.match(show.step().title, /TEAM 3 is wrong and is out/);
  assert.equal(show.step().main.label, 'Finish the tie-breaker');
  show.main();
  assert.equal(show.step().title, 'TEAM 3 leaves the game');
  assert.deepEqual(show.step().body[0].rows.filter(({ small }) => small).map(({ name, small }) => `${name} ${small}`), ['TEAM 3 Leaves the game']);
});

test('tie-breaker: when more than one team has no right answer, the host decides', () => {
  const show = toTie();
  keys(show, 2);
  show.press(pressIn(show.step().more, 'Nobody answers'));
  keys(show, 2);
  sayTie(show, 'TEAM 1', 'BLUFF');
  show.main();
  assert.equal(show.step().title, 'Still no team is out');
  assert.ok(show.step().body[0].rows.every(({ small }) => small !== 'Last place'));
  assert.deepEqual(show.step().choices.map(({ label }) => label), ['Eliminate TEAM 2…', 'Eliminate TEAM 3…']);
});

test('tie-breaker with buzzers: the phones connect first, and the first buzz answers', () => {
  const three = (more = {}) => ({ ...phones(), teams: ['1', '2', '3'].map((n) => ({ id: `team-${n}`, name: `TEAM ${n}`, phone: 'on', asked: false, locked: false })), ...more });
  const show = toTie();
  show.main();
  const lost = three();
  lost.teams[1].phone = 'none';
  show.show.buzzer = lost;
  assert.equal(show.step().main.off, true);
  assert.match(show.step().main.label, /TEAM 2/);
  show.show.buzzer = three();
  assert.match(show.step().after[0].title, /Kamay sa likod!/);
  show.main();
  show.show.buzzer = three({ phase: 'answer', first: 'team-3', up: true });
  assert.equal(show.step().title, 'TEAM 3 buzzed first!');
  callOf(show, 'BLUFF');
  assert.match(show.step().title, /TEAM 3 is wrong and is out/);
});

test('the rules for raised hands say that the first team can try again', () => {
  const step = toWar().step();
  assert.equal(step.key, 'rules');
  assert.match(step.say, /hand up answers.*other team may answer.*first team can try again/);
});

test('with raised hands no player code is on any step', () => {
  const show = toWar();
  const seen = [];
  for (let i = 0; i < 3; i += 1) {
    seen.push(JSON.stringify(show.step()));
    show.main();
  }
  seen.push(JSON.stringify(show.step()));
  assert.ok(seen.every((text) => !/"type":"code"|buzzers/.test(text)));
  assert.equal(show.step().key, 'got');
});

test('Word War: skipping the Scoreboard goes to the winner when nobody can catch up', () => {
  const show = toWar();
  for (const last of ['next-word', 'winner']) {
    keys(show, 3);
    show.press(show.step().choices[0]);
    assert.equal(show.step().key, 'word-given');
    show.press(pressIn(show.step().more, 'Skip the Scoreboard'));
    assert.equal(show.step().key, last);
  }
  show.main();
  assert.equal(show.step().key, 'choose');
  show.press(pressIn(show.step().more, 'Back to the winner'));
  assert.equal(show.step().key, 'winner');
});

test('Word War with raised hands: points, Scoreboard, next word, early winner, Round 3 at 0', () => {
  const show = toWar();
  const word = (team) => {
    keys(show, 3);
    show.press(show.step().choices[team]);
    assert.equal(show.step().key, 'word-given');
    show.main();
  };
  word(0);
  assert.equal(show.step().main.label, 'Next word');
  show.main();
  assert.equal(show.step().key, 'next-word');
  word(0);
  assert.equal(show.step().main.label, 'See the winner');
  show.main();
  const winner = show.step();
  assert.equal(winner.title, 'TEAM 1 wins Word War!');
  assert.ok(pressIn(winner.more, 'Play the next word anyway'));
  show.main();
  assert.equal(show.step().title, 'Which game does TEAM 1 choose?');
  assert.deepEqual(show.points, [120, 0]);
  show.press(show.step().choices[1]);
  assert.deepEqual(show.points, [0, 0]);
});

test('Nobody got it, and a tie plays a backup word', () => {
  const show = toWar();
  for (let i = 0; i < 3; i += 1) {
    keys(show, 3);
    show.press(pressIn(show.step().more, 'Nobody'));
    assert.equal(show.step().title, 'Nobody got this word');
    assert.ok(pressIn(show.step().more, 'A team got it after all'));
    keys(show, 2);
  }
  assert.equal(show.step().title, 'A backup word decides');
  assert.match(show.step().main.small, /backup word/);
});

test('Phone buzzers: the code is a step on the host’s phone, and it waits for both teams', () => {
  const show = toWar({ buzzer: phones({ teams: [phones().teams[0], { ...phones().teams[1], phone: 'none' }] }) });
  const step = show.step();
  assert.equal(step.key, 'connect');
  assert.ok(step.body.some(({ type }) => type === 'code'));
  assert.equal(step.main.label, 'Waiting for TEAM 2…');
  assert.equal(step.main.off, true);
  assert.equal(pressIn(step.more, 'Raise hands').buzz, 'mode:hands');
  show.show.buzzer = phones();
  show.main();
  assert.equal(show.step().key, 'rules-buzz');
  assert.match(show.step().say, /5 seconds.*other team can buzz.*first team can buzz again/);
});

test('a buzz asks only for Right or Wrong, with the team that buzzed', () => {
  const show = toWar({ buzzer: phones() });
  keys(show, 3);
  show.show.buzzer = phones({ up: true, phase: 'open' });
  assert.equal(show.step().key, 'buzz-open');
  show.show.buzzer = phones({ up: true, phase: 'answer', first: 'team-2', left: 4_000 });
  const step = show.step();
  assert.equal(step.title, 'TEAM 2 buzzed first!');
  assert.deepEqual(step.judges.map(({ buzz, small }) => [buzz, small]), [['right', 'TEAM 2 gets 50'], ['wrong', 'TEAM 1 may buzz']]);
  assert.equal(step.main, null);
});

test('after a wrong answer the other team can buzz, then the first one again', () => {
  const show = toWar({ buzzer: phones() });
  keys(show, 3);
  const [one, two] = phones().teams;
  show.show.buzzer = phones({ up: true, phase: 'open', teams: [{ ...one, locked: true }, two] });
  assert.equal(show.step().title, 'Now TEAM 2 can buzz');
  assert.match(show.step().hint, /TEAM 1 can buzz again/);
  show.show.buzzer = phones({ up: true, phase: 'open', teams: [one, { ...two, locked: true }] });
  assert.equal(show.step().title, 'Now TEAM 1 can buzz');
});

test('a phone that drops during a word: the code, or a raised hand', () => {
  const show = toWar({ buzzer: phones() });
  keys(show, 3);
  const [one, two] = phones().teams;
  show.show.buzzer = phones({ up: true, phase: 'open', teams: [one, { ...two, phone: 'away' }] });
  const step = show.step();
  assert.equal(step.body[0].rows[1].button.open, 'buzzers');
  assert.equal(pressIn(step.more, 'TEAM 2 raised a hand').buzz, 'give:team-2');
});

test('switching to raised hands works in the middle of a word', () => {
  const show = toWar({ buzzer: phones() });
  keys(show, 3);
  show.show.buzzer = phones({ mode: 'hands' });
  assert.equal(show.step().key, 'hands');
});

test('Top 10: timer, ten answers, right ones first, then the prize ladder', () => {
  const show = createShow();
  show.press({ command: { type: 'page', page: 'top-10' } });
  assert.equal(show.step().key, 'ten-start');
  show.main();
  for (let i = 0; i < 10; i += 1) {
    assert.equal(show.step().at, `Statement ${i + 1} of 10`);
    show.press(show.step().calls[0]);
  }
  const marks = [];
  while (show.step().key !== 'ten-end') {
    marks.push(show.step().main.small);
    show.main();
    assert.equal(show.step().key, 'ten-open');
    show.main();
  }
  assert.deepEqual(marks, [...Array(5).fill('They got it right'), ...Array(5).fill('They got it wrong')]);
  assert.match(show.step().title, /got 5 of 10/);
  assert.equal(show.step().main.command.page, 'jackpot');
});

function toReveal(picks) {
  const show = createShow();
  show.press({ command: { type: 'page', page: 'final-four' } });
  assert.equal(show.step().main.off, true);
  show.press(show.step().body[0].choices[1]);
  keys(show, 2);
  assert.match(show.step().say, /Nurse/);
  keys(show, 6);
  assert.equal(show.step().key, 'four-pick');
  picks.forEach((i) => show.press(show.step().body[0].choices[i]));
  return show;
}

test('Final Four with 4 of 4: three picks, a bluff that was not picked, then the last pick', () => {
  const show = toReveal([1, 3, 4, 5]);
  assert.equal(show.step().key, 'four-opinions');
  show.main();
  assert.equal(show.step().key, 'four-last');
  show.press(show.step().body[0].choices[5]);
  show.press(show.step().body[0].choices[5]);
  assert.equal(show.step().key, 'four-last');
  show.main();
  const order = [];
  while (show.step().key === 'four-reveal') {
    order.push(show.step().main.label);
    show.main();
  }
  assert.deepEqual(order, ['Copywriter', 'Call Center Agent', 'Fastfood Worker', 'Nurse', 'IT Specialist'].map((name) => `Reveal “${name}”`));
  assert.equal(show.step().title, 'All 4 are right!');
  show.main();
  keys(show, 2);
  show.press(pressIn(show.step().more, 'Light up all'));
  const away = show.step();
  assert.deepEqual(away.choices.map(({ label, small }) => [label, small]), [['Go away', 'They leave with P800.'], ['All the way', 'One last question. Right: P1,500. Wrong: only P400.']]);
  show.press(away.choices[1]);
  show.main();
  assert.equal(show.step().key, 'bonus-pick');
  assert.equal(show.step().main.off, true);
  show.press(show.step().body[0].choices[0]);
  show.main();
  const last = [];
  while (show.step().key === 'four-reveal') {
    last.push(show.step().main.small);
    show.main();
  }
  assert.deepEqual(last, ['Not picked. It is a BLUFF.', 'Not picked. It is a BLUFF.', 'Picked. It is a FACT.']);
  show.main();
  assert.equal(show.step().title, 'They were right!');
  show.main();
  assert.match(show.step().title, /P1,500/);
  show.main();
  assert.equal(show.step().key, 'end');
});

test('Final Four with a wrong pick: the right picks come first, and no all the way', () => {
  const show = toReveal([0, 1, 3, 4]);
  keys(show, 2);
  const order = [];
  while (show.step().key === 'four-reveal') {
    order.push(show.step().main.small);
    show.main();
  }
  assert.deepEqual(order, ['Picked. It is a FACT.', 'Picked. It is a FACT.', 'Picked. It is a FACT.', 'Picked. It is a BLUFF.']);
  assert.match(show.step().title, /got 3 of 4/);
  assert.ok(!show.step().more.some(({ label }) => /question/.test(label)));
  show.main();
  keys(show, 2);
  assert.ok(!show.step().choices.length);
});

test('the suggestion always ends, whatever the host reveals first', () => {
  TOPICS.forEach(({ choices }) => {
    const board = choices.map(({ text, answer }) => ({ text, truth: answer, picked: answer === 'FACT', shown: false }));
    board[board.findIndex(({ picked }) => !picked)].shown = true;
    let turns = 0;
    for (let next = nextChoice({ choices: board }); next; next = nextChoice({ choices: board })) {
      board[next.i].shown = true;
      turns += 1;
    }
    assert.equal(turns, 4);
  });
});

test('every step has a place, a title, and a button or a reason', () => {
  const show = toRound1(createShow());
  playRound1(show);
  const step = show.step();
  assert.ok(step.part && step.title && (step.main || step.choices.length));
  const lost = lostStep(step, true);
  assert.equal(lost.part, step.part);
  assert.equal(lost.main.off, true);
  assert.equal(lostStep(step, false).title, 'The big screen is not open');
});

test('the Celebrity Bluff screen in the middle of the show leads back or on', () => {
  const show = toRound1(createShow());
  show.press({ command: { type: 'page', page: 'main-intro' } });
  assert.equal(show.step().main.command.page, 'fact-or-bluff');
  const next = createShow();
  next.press({ command: { type: 'page', page: 'word-war-intro' } });
  next.press({ command: { type: 'page', page: 'main-intro' } });
  assert.equal(next.step().main.command.page, 'word-war');
});

test('Round 1 asks and reveals with the words of the show', () => {
  for (const call of ['FACT', 'BLUFF']) {
    const show = toRound1(createShow());
    keys(show, 4);
    show.press(show.step().choices[0]);
    show.press(show.step().choices[0]);
    keys(show, 2);
    callOf(show, 'BLUFF');
    const { rows } = show.step().body[0];
    show.press(rows[1].calls[0]);
    show.main();
    assert.match(show.step().say, /sa sagot ng inyong Bluffer na si ______, is it FACT or BLUFF\? BLUFF na BLUFF na\?/);
    callOf(show, call);
    assert.match(show.step().say, new RegExp(`Bluff Board, ${call} nga ba\\? Please reveal!`));
    show.main();
    assert.match(show.step().say, /’Cause this is the fact: Sa traffic jam sa Beijing/);
    show.main();
    assert.match(show.step().say, /1 KILOMETRO KADA ISANG ARAW! Ayan, tama si Bluffer ______!/);
    assert.match(show.step().hint, /The second Bluffer told the fact/);
    assert.match(show.step().main.label, call === 'BLUFF' ? /^Right/ : /^Wrong/);
  }
});

test('Word War gives the host the words for a wrong and a right answer', () => {
  const show = createShow();
  show.press({ command: { type: 'page', page: 'word-war' } });
  for (let i = 0; i < 6 && show.step().key !== 'hands'; i += 1) show.main();
  const { list } = show.step().after[0];
  assert.match(list[0], /Mali!/);
  assert.match(list[1], new RegExp(`Bluff Board, ${show.stage().play.answer} nga ba\\? Please reveal!`));
});

test('before the letters the host calls the hands to the right place', () => {
  const show = createShow();
  show.press({ command: { type: 'page', page: 'word-war' } });
  for (let i = 0; i < 6 && show.step().key !== 'clue'; i += 1) show.main();
  const wordsFor = (buzzer) => {
    const { after, main } = guideStep({ stage: show.stage(), buzzer, missing: [], seconds: 60 });
    return `${after[0].title} ${main.small}`;
  };
  assert.match(wordsFor({ mode: 'hands', teams: [] }), /Kamay sa dibdib!.*Kamay sa dibdib!/);
  assert.match(wordsFor({ mode: 'phones', teams: [] }), /Kamay sa likod!.*Kamay sa likod!/);
});
