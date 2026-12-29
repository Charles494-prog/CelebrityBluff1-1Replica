import { pesos } from '../game/jackpot-content.js';
import { amountWon } from '../game/jackpot-rules.js';
import { sharePoints } from '../game/scoreboard-rules.js';
import { leadOf } from './lead.js';
import { PAGES, findPage } from './pages.js';
import { groupStep } from './turn-steps.js';

const HOME = PAGES[0].id;
export const talkAfter = (talk, action) => (talk === 'last' && action.startsWith('pick-') ? talk : null);
export const PICKS = 4;
export const CHANCE = 30;
export const USUAL_SECONDS = 60;

const PARTS = {
  'matira-intro': 'Matira Matibay',
  'matira-matibay': 'Matira Matibay',
  'fact-or-bluff-intro': 'Round 1',
  'fact-or-bluff': 'Round 1',
  'word-war-intro': 'Word War',
  'word-war': 'Word War',
  'top-10-intro': 'Top 10',
  'top-10': 'Top 10',
  'final-four-intro': 'Final Four',
  'final-four': 'Final Four',
  jackpot: 'Prizes',
  scoreboard: 'Scoreboard',
};

export const partOf = (page) => PARTS[page] ?? 'Opening';
const number = (value) => `${value < 0 ? '−' : ''}${Math.abs(value).toLocaleString('en')}`;
const points = (value) => `${number(value)} ${Math.abs(value) === 1 ? 'point' : 'points'}`;
const quote = (text) => `“${text}”`;
const both = (names) => (names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
const plural = (count, one) => `${count} ${one}${count === 1 ? '' : 's'}`;

const act = (action) => ({ type: 'act', action });
const score = (action) => ({ type: 'score', action });
const guide = (action) => ({ type: 'guide', action });
const talk = (place) => guide(`talk:${place}`);
const button = (label, command, more = {}) => ({ label, command, ...more });
const wait = (label, small = '') => ({ label, small, off: true });
const secret = (label, text) => (text ? { label, text } : null);

function pageButton({ missing = [] }, id, label, more = {}) {
  if (missing.includes(id)) return wait(label, 'That page is not in this version of the show yet');
  return button(label, { type: 'page', page: id }, more);
}

export function isOver({ page, play, worth, teams }) {
  if (page === 'fact-or-bluff') return play?.step === 'board' && play.set === play.sets - 1 && play.cards.every(({ used }) => used);
  if (page === 'word-war') return play?.step === 'over' || Boolean(worth?.given && leadOf(teams, worth.left).isDecided);
  if (page === 'top-10') return play?.step === 'review' && !nextStatement(play);
  if (page === 'final-four') return play?.step === 'reveal' && !nextChoice(play);
  if (page === 'jackpot') return play?.step === 'won';
  return false;
}

export function nextStatement({ list }) {
  const left = list.map((one, i) => ({ ...one, i })).filter(({ mark, shown }) => mark && !shown);
  return left.find(({ mark }) => mark === 'right') ?? left[0] ?? null;
}

export function nextChoice({ choices, bonus }) {
  const left = choices.map((one, i) => ({ ...one, i })).filter(({ shown }) => !shown);
  const picks = left.filter(({ picked }) => picked);
  const right = picks.filter(({ truth }) => truth === 'FACT');
  const bluff = left.find(({ picked, truth }) => !picked && truth === 'BLUFF');
  const others = choices.filter(({ picked }) => !picked);
  if (!picks.length) return bonus ? left.find(({ truth }) => truth === 'FACT') ?? null : null;
  if (bonus) return left.length > 2 && bluff ? bluff : picks[0];
  const isPerfect = choices.filter(({ picked, truth }) => picked && truth === 'FACT').length === PICKS;
  if (isPerfect && picks.length === 1 && bluff && !others.some(({ shown }) => shown)) return bluff;
  return right[0] ?? picks[0];
}

export const rightPicks = ({ choices }) => choices.filter(({ picked, truth }) => picked && truth === 'FACT').length;

function beforeStep(state) {
  const { stage } = state;
  if (stage.talk === 'teams') {
    return {
      key: 'teams',
      part: 'Before the show',
      at: 'Step 2 of 2',
      title: 'Who is playing?',
      hint: 'Tap a name to change it. The names go on the Scoreboard.',
      body: [{ type: 'names' }],
      main: pageButton(state, HOME, 'Start the show', { small: 'The Celebrity Bluff screen plays' }),
    };
  }
  return {
    key: 'start',
    part: 'Before the show',
    at: 'Step 1 of 2',
    title: 'Your phone is connected',
    hint: 'This phone will guide you, one step at a time.',
    body: [{
      type: 'rows',
      rows: [
        { icon: 'yes', tone: 'ok', text: 'Big screen is open' },
        stage.sound
          ? { icon: 'yes', tone: 'ok', text: 'Sound is on' }
          : { icon: 'warn', tone: 'warn', text: 'Sound is off', small: 'Click once on the big screen with the computer’s mouse.' },
        { icon: 'ask', text: 'Questions', button: { label: 'Check them', open: 'questions' } },
      ],
    }],
    main: button('Next: name the teams', talk('teams')),
    more: [pageButton(state, 'matira-intro', 'Choose the players first: Matira Matibay')],
  };
}

function openingStep(state) {
  const { stage } = state;
  const first = stage.teams[0]?.name ?? 'the first team';
  const same = { small: 'The big screen stays the same' };
  const base = { part: 'Opening' };
  const ideas = (title, ...list) => [{ type: 'ideas', title, list }];
  if (stage.talk === 'players') {
    return {
      ...base,
      key: 'players',
      at: 'Step 2 of 5',
      title: 'Introduce the players',
      hint: 'Take your time. One team at a time, in your own style.',
      say: quote(`Let’s meet our players! Please welcome ${first}!`),
      after: ideas('Ideas for your own spiel', 'What is special about this team? Build your spiel on that.', 'For example, they are pop stars: “Ang mga nagniningning na bituin!”', 'Ask their names, joke with them, and let the class clap.'),
      main: button('Next: the Bluffers', talk('bluffers'), same),
    };
  }
  if (stage.talk === 'bluffers') {
    return {
      ...base,
      key: 'bluffers',
      at: 'Step 3 of 5',
      title: 'Introduce the Bluffers',
      hint: 'Take your time. Call each of the three by their own name.',
      say: quote('And now, the ones you should not trust: our Bluffers / Gangnamamam’s!'),
      after: ideas('Ideas for your own spiel', 'Do they wear a costume? Joke about it and guess who they are.', 'For example, a cosplayer: “Wait, let me guess… sino ka ba talaga?”', 'Let each Bluffer answer, pose or tell a joke.'),
      main: button('Next: the jackpot', talk('jackpot'), same),
    };
  }
  if (stage.talk === 'jackpot') {
    return {
      ...base,
      key: 'show-jackpot',
      at: 'Step 4 of 5',
      title: 'Show the jackpot',
      hint: 'Now the class sees what the teams play for.',
      say: quote('And what do our players play for? Let’s see the jackpot!'),
      main: button('Show the jackpot prize', guide('peek'), { small: pesos(stage.prizes.prize) }),
      more: [button('Skip the jackpot', talk('ready'))],
    };
  }
  if (stage.talk === 'ready') {
    return { ...base, key: 'ready', at: 'Step 5 of 5', title: 'Start Round 1', say: quote('Are you ready? This is Round 1, and this is Fact or Bluff!'), main: pageButton(state, 'fact-or-bluff-intro', 'Play the Round 1 intro', { small: 'After it, you open Round 1' }) };
  }
  return {
    ...base,
    key: 'welcome',
    at: 'Step 1 of 5',
    title: 'Welcome everyone',
    hint: 'The words on this phone are only ideas. Use your own spiels and script if you like.',
    say: quote('Hello, everyone! Welcome to Celebrity Bluff!'),
    after: ideas('Make the opening your own', 'It can be long. Greet the class, the teachers and the guests.', 'Tell them how it works: is it a FACT, or is it a BLUFF?'),
    main: button('Next: the players', talk('players'), same),
    more: [button('Play again', { type: 'replay' })],
  };
}

function matiraStep(state) {
  const { stage } = state;
  const { play, talk: place } = stage;
  const base = { part: 'Matira Matibay', at: `${play.at + 1} of ${play.count}` };
  const finish = button('Enough students', act('finish'));
  if (play.step === 'title') {
    return {
      ...base,
      key: 'matira',
      at: 'Optional',
      title: 'Choose the players',
      hint: 'For a big class. The last students standing form the teams.',
      say: quote('Lahat, tayo! Ito ang Matira Matibay! I will show a statement. Raise your paper: FACT or BLUFF? If you are wrong, you are eliminated, and a marshal gets your paper!'),
      after: [{ type: 'ideas', title: 'No printed papers?', list: ['Thumbs up is FACT, thumbs down is BLUFF.', 'Or stand for FACT, and sit for BLUFF.', 'Or go to the left or right side of the room.'] }],
      main: button('Show statement 1', act('show')),
      more: [pageButton(state, HOME, 'Skip: roll call instead')],
    };
  }
  if (play.step === 'statement') {
    const time = (seconds) => button(`${seconds} seconds`, { type: 'timer', action: `start:${seconds}` });
    return { ...base, key: 'matira-read', title: 'Read the statement aloud', hint: 'Then everyone raises a paper at the same time.', say: quote(play.text), secret: secret('Only you see the answer', play.truth), main: button('Reveal', act('reveal'), { small: 'When all papers are up' }), more: [time(5), time(10)] };
  }
  if (play.step === 'truth') {
    const isLast = play.at === play.count - 1;
    const next = button(`Show statement ${play.at + 2}`, act('next'), { small: 'Still too many students' });
    return { ...base, key: 'matira-out', title: `It is a ${play.truth}!`, hint: 'Marshals, get the papers of the students who are wrong.', say: quote(`It is a ${play.truth}! If your paper says ${play.truth === 'FACT' ? 'BLUFF' : 'FACT'}, you are eliminated. Marshals, please get their papers!`), after: [{ type: 'ideas', title: 'Everyone was wrong?', list: ['Nobody is out. Give the papers back and play one more.'] }], main: isLast ? button('Finish', act('finish'), { small: 'No more statements' }) : next, more: isLast ? [] : [finish] };
  }
  if (place === 'teams') {
    return { ...base, key: 'matira-teams', at: 'The teams', title: 'Who is playing?', hint: 'Tap a name to change it. The names go on the Scoreboard.', body: [{ type: 'names' }], main: pageButton(state, HOME, 'Start the show', { small: 'The Celebrity Bluff screen plays' }) };
  }
  return { ...base, key: 'matira-end', at: 'Finished', title: 'Make the teams', hint: 'Put the last students into teams of 1 or 2.', say: quote('Sila ang matibay! Please come to the front. You will play Celebrity Bluff!'), main: button('Next: name the teams', talk('teams')), more: [button('Play it again', act('again'))] };
}

const NEXT_INTRO = { 'matira-intro': 'matira-matibay', 'fact-or-bluff-intro': 'fact-or-bluff', 'word-war-intro': 'word-war', 'top-10-intro': 'top-10', 'final-four-intro': 'final-four' };

function homeStep(state) {
  const { stage } = state;
  const { from, over } = stage;
  if (!from || partOf(from) === 'Matira Matibay') return openingStep(state);
  const back = findPage(from).label;
  const base = { key: 'home', part: partOf(from), at: 'Celebrity Bluff screen', title: 'The Celebrity Bluff screen is showing' };
  const again = button('Play again', { type: 'replay' });
  if (NEXT_INTRO[from]) return { ...base, say: quote('Are you ready?'), main: pageButton(state, NEXT_INTRO[from], `Open ${partOf(from)}`), more: [pageButton(state, from, `Back to: ${back}`), again] };
  if (from === 'jackpot' && over) return endStep(state);
  if (from === 'fact-or-bluff' && over && stage.teams.length < 3) {
    return { ...base, say: quote('Are you ready for Round 2? This is Word War!'), main: pageButton(state, 'word-war-intro', 'Play the Word War intro'), more: [pageButton(state, from, `Back to: ${back}`), again] };
  }
  if (from === 'word-war' && over) return chooseStep(state, [pageButton(state, from, `Back to: ${back}`), again]);
  const isEnd = over && ['top-10', 'final-four'].includes(from);
  return {
    ...base,
    say: quote('Are you ready? Let’s go on!'),
    main: isEnd ? pageButton(state, 'jackpot', 'Show the prize ladder') : pageButton(state, from, `Back to: ${back}`),
    more: [...(isEnd ? [pageButton(state, from, `Back to: ${back}`)] : []), again],
  };
}

function endStep(state) {
  return {
    key: 'end',
    part: 'The end',
    title: 'That was the show!',
    hint: 'Another team can still play for the prize.',
    say: quote('Thank you for playing! This was Celebrity Bluff!'),
    choices: [pageButton(state, 'final-four', 'Final Four again'), pageButton(state, 'top-10', 'Top 10 again')],
    more: [pageButton(state, 'jackpot', 'Back to: Jackpot')],
  };
}

function introStep(state) {
  const { page } = state.stage;
  const game = NEXT_INTRO[page];
  const part = partOf(page);
  const words = {
    'matira-intro': 'This is the preliminary round. This is Matira Matibay!',
    'fact-or-bluff-intro': 'This is Round 1. This is Fact or Bluff!',
    'word-war-intro': 'This is Round 2. This is Word War!',
    'top-10-intro': 'This is the final round. This is Top 10!',
    'final-four-intro': 'This is the final round. This is Final Four!',
  }[page];
  return {
    key: page,
    part,
    at: 'Intro',
    title: 'The intro is playing',
    hint: 'Let it play. Go on when you are ready.',
    say: quote(words),
    main: pageButton(state, game, page === 'fact-or-bluff-intro' ? 'Open Round 1' : `Open ${part}`),
    more: [button('Play again', { type: 'replay' }), pageButton(state, HOME, 'Celebrity Bluff screen')],
  };
}

const standing = (teams, last = [], label = 'Last place') => ({
  type: 'standing',
  rows: teams.map(({ name, points: total }, i) => ({ name, points: number(total), total, small: last.includes(i) ? label : '' })).toSorted((a, b) => b.total - a.total),
});

function outStep(state) {
  const { teams } = state.stage;
  const home = pageButton(state, HOME, 'Celebrity Bluff screen');
  if (teams.length < 3) {
    const names = both(teams.map(({ name }) => name));
    return { key: 'round-1-end', part: 'Round 1', at: 'Finished', title: `${names} go on`, hint: 'Round 1 is over.', body: [standing(teams)], say: quote(`${names}, you are in Round 2! This is Word War!`), main: pageButton(state, 'word-war-intro', 'Play the Word War intro'), more: [home] };
  }
  const least = Math.min(...teams.map((team) => team.points));
  const last = teams.flatMap((team, i) => (team.points === least ? [i] : []));
  const drop = (i, label, small = '') => button(label, score(`drop:${i}`), {
    small,
    ask: { title: `Eliminate ${teams[i].name}?`, text: 'They leave the Scoreboard and do not play Word War. Undo brings them back.', yes: `Eliminate ${teams[i].name}` },
  });
  const base = { key: 'out', part: 'Round 1', at: 'All squares played', body: [standing(teams, last)], more: [pageButton(state, 'word-war-intro', 'Nobody leaves: go to Word War'), home] };
  const tie = state.stage.play?.tie;
  if (last.length > 1 && tie?.phase === 'over' && tie.out !== null) {
    const { name } = teams[tie.out];
    return { ...base, body: [standing(teams, [tie.out], 'Leaves the game')], at: 'Tie-breaker finished', title: `${name} leaves the game`, hint: 'The tie-breaker decided it.', say: quote(`${name}, thank you for playing! A big hand for ${name}!`), main: drop(tie.out, `Eliminate ${name}…`, 'You will be asked once more') };
  }
  if (last.length > 1) {
    const isPlayed = tie?.phase === 'over';
    const list = isPlayed && tie.left.length ? tie.left : last;
    const names = both(list.map((i) => teams[i].name));
    return {
      ...base,
      body: [standing(teams, list, isPlayed ? 'Not decided' : 'Last place')],
      title: isPlayed ? 'Still no team is out' : `${plural(last.length, 'team')} are in last place`,
      hint: isPlayed ? `${names} had no right answer. Decide who leaves, then tap that team.` : 'Play the tie-breaker: 2 statements, FACT or BLUFF. Or tap the team that leaves.',
      say: quote(isPlayed ? `${names}, who stays?` : `${names}, you have the same points. It is time for a tie-breaker!`),
      ...(isPlayed
        ? { choices: list.map((i) => drop(i, `Eliminate ${teams[i].name}…`)) }
        : { more: [...list.map((i) => drop(i, `Eliminate ${teams[i].name}…`)), pageButton(state, 'word-war-intro', 'Nobody leaves')], main: button('Play the tie-breaker', act('tie'), { small: 'Two statements: FACT or BLUFF' }) }),
    };
  }
  const { name } = teams[last[0]];
  return { ...base, title: `${name} has the least points`, hint: 'The team with the least points leaves the game.', say: quote(`${name}, thank you for playing! A big hand for ${name}!`), main: drop(last[0], `Eliminate ${name}…`, 'You will be asked once more') };
}

function marksOf({ said, marks }, team = null) {
  const row = (label, now, name) => ({ label, calls: ['FACT', 'BLUFF'].map((word) => ({ word, on: now === word, command: act(`${name}:${word}`) })) });
  return {
    type: 'marks',
    rows: [
      row('Chosen Bluffer', marks[0], 'mark:0'),
      ...(team ? [row(`${team} says`, said, 'said')] : [row('Second Bluffer', marks[1], 'mark:1'), row('Third Bluffer', marks[2], 'mark:2')]),
    ],
  };
}

function tieStep(state) {
  const { stage, buzzer } = state;
  const { teams, play: { tie } } = stage;
  const isPhones = buzzer?.mode === 'phones';
  const nameAt = (i) => teams[i]?.name ?? '';
  const names = both(tie.left.map(nameAt));
  const base = { part: 'Round 1', at: `Tie-breaker ${tie.at + 1} of ${tie.count}` };
  if (tie.phase === 'ready') {
    const hands = isPhones ? '“Kamay sa likod!”' : '“Kamay sa dibdib!”';
    const phones = isPhones ? tie.left.map((i) => buzzer.teams[i]).filter(Boolean) : [];
    const missing = phones.filter(({ phone }) => phone !== 'on');
    const how = isPhones ? 'Buzz first, then say' : 'First hand up says';
    const rules = tie.at ? `${names}, one more statement! Answer only if you know!` : `${names}, you have the same points! I will read a statement. ${how} FACT or BLUFF. If you are right, you stay. If you are wrong, you are out! ${tie.left.length > 2 ? 'After two statements, the team with no right answer is out too. ' : ''}So answer only if you know!`;
    return {
      ...base,
      key: 'tie-ready',
      title: tie.at ? 'Get ready for the last statement' : 'Explain the tie-breaker',
      body: [{ type: 'ways' }, ...(phones.length ? [{ type: 'phones', phones: phones.map((team) => ({ name: team.name, on: team.phone === 'on' && !team.asked, text: phoneText(team) })) }] : []), ...(missing.length ? [{ type: 'code' }] : [])],
      say: quote(rules),
      after: missing.length ? [] : [{ type: 'ideas', title: `Then say: ${hands}`, list: [isPhones ? 'Hands behind the back, so nobody presses early.' : 'Hands on the chest, so nobody raises a hand early.'] }],
      main: missing.length ? wait(`Waiting for ${both(missing.map(({ name }) => name))}…`, 'Or choose Raise hands above') : button('Show the statement', act('tie-show'), { small: `Say ${hands} first` }),
    };
  }
  const truth = secret('Only you see the answer', tie.truth);
  if (tie.phase === 'open') {
    const nobody = button('Nobody answers', act('tie-nobody'));
    if (isPhones && buzzer.phase === 'answer') {
      const i = buzzer.teams.findIndex(({ id }) => id === buzzer.first);
      return { ...base, key: 'tie-buzz', title: `${nameAt(i)} buzzed first!`, hint: 'Tap the word they say. The big screen then shows the truth.', body: [{ type: 'count' }], secret: truth, say: quote('FACT or BLUFF? … Bluff Board, please reveal!'), calls: ['FACT', 'BLUFF'].map((word) => ({ word, command: act(`tie-say:${i}:${word}`) })), more: [...(tie.left.length > 1 ? [{ label: 'Too slow: the others may buzz', buzz: 'wrong' }] : []), nobody] };
    }
    const rows = tie.left.map((i) => ({ label: `${nameAt(i)} says`, calls: ['FACT', 'BLUFF'].map((word) => ({ word, command: act(`tie-say:${i}:${word}`) })) }));
    return { ...base, key: 'tie-open', title: 'Read the statement aloud', hint: isPhones ? 'The first buzz answers. No buzzer? Tap the word the team says.' : 'The first hand up answers. Tap the word that team says.', say: quote(tie.text), secret: truth, after: [{ type: 'marks', rows }], more: [nobody] };
  }
  const isRight = tie.word === tie.truth;
  const title = tie.by === null ? 'Nobody answered' : isRight ? `${nameAt(tie.by)} is right and stays!` : `${nameAt(tie.by)} is wrong and is out!`;
  return { ...base, key: 'tie-shown', title, hint: tie.by === null ? '' : `They said ${tie.word}.`, say: quote(`It is a ${tie.truth}!${tie.by === null ? '' : isRight ? ` ${nameAt(tie.by)}, you stay!` : ' Sorry!'}`), main: button(tie.isLast ? 'Finish the tie-breaker' : `Go on to statement ${tie.at + 2}`, act('tie-next')) };
}

function squareStep(state) {
  const { stage } = state;
  const { play, actions, talk: place } = stage;
  const count = play.cards.length;
  const played = play.cards.filter(({ used }) => used).length;
  const set = play.sets > 1 ? `Set ${play.set + 1} of ${play.sets}` : `${count} squares`;
  const same = play.cards.every((card) => card.points === play.cards[0].points);
  const base = { part: 'Round 1', at: `Square ${Math.min(played + 1, count)} of ${count}` };
  const action = (id) => actions.find((one) => one.id === id);
  const inSquares = (label) => label.replace(' point cards', '-point squares').replace('next cards', 'next squares');

  if (play.step === 'tie') return tieStep(state);
  if (play.step === 'show') {
    const at = same ? `${number(play.cards[0].points)}-point squares` : set;
    const next = play.cards[play.shown + 1];
    if (!next) return { ...base, key: 'squares-shown', at, title: 'All squares are shown', say: quote('These are your squares. Who wants to go first?'), main: button('Let the teams choose', act('ready')) };
    return { ...base, key: 'squares', at, title: 'Show the squares', hint: 'One tap shows one square. Read its title aloud.', say: quote(play.shown < 0 ? 'Bluff board, please reveal the squares!' : `${play.cards[play.shown].title} And the next one is…`), main: button(`Show ${next.title}`, act('show-next'), { small: `Square ${play.shown + 2} of ${count}` }) };
  }

  const group = groupStep(stage);
  const team = group?.name ?? '';
  const choices = (group?.choices ?? []).map((choice) => ({
    label: choice.name,
    command: act(`team:${choice.team}`),
    on: choice.chosen,
    still: choice.chosen,
    off: !choice.canPick && !choice.chosen,
    side: choice.played ? 'Played' : '',
  }));
  const change = group?.canChange && !group.isNeeded ? [{ label: 'Change the team', open: 'group' }] : [];

  if (play.step === 'board') {
    const skip = action('next-board');
    if (played === count) {
      if (!skip) return outStep(state);
      return { ...base, key: 'set-over', at: set, title: 'All squares are played', hint: 'Every team can play again in the next set.', body: [standing(stage.teams)], say: quote('New squares, please! Bluff board, are you ready?'), main: button(inSquares(skip.label), act(skip.id)) };
    }
    const more = skip ? [button(inSquares(skip.label), act(skip.id))] : [];
    if (!team) {
      return {
        ...base,
        key: 'who',
        title: 'Which team plays now?',
        hint: 'Choose the team first. Then they choose a square.',
        say: quote(played ? 'Which team wants to go next?' : 'Which team wants to go first?'),
        choices,
        more,
      };
    }
    return {
      ...base,
      key: 'pick',
      group: choices,
      title: `Tap the square ${team} chose`,
      say: quote(`${team}, choose your square!`),
      choices: play.cards.map(({ title, points: amount, used }, i) => (used ? { label: title, side: 'Played', off: true } : button(title, act(`open-${i + 1}`), { side: points(amount) }))),
      more: [...change, ...more],
    };
  }

  const card = play.cards[play.card];
  if (group?.isNeeded) {
    return { ...base, key: 'who', title: 'Which team plays this square?', hint: `${card.title}, ${points(card.points)}`, say: quote('Which team wants this square?'), choices };
  }
  if (play.step === 'card') {
    return { ...base, key: 'card', group: choices, title: `${team} plays ${card.title}`, hint: points(card.points), say: quote(`${team}, choose one Bluffer to answer for you!`), main: button('Show the question', act('question')), more: change };
  }
  if (play.step === 'question') {
    const answer = secret('Only you see the answer', play.answer);
    const [first] = play.marks;
    if (first && play.said) {
      return { ...base, key: 'reveal', group: choices, title: 'Ready to reveal', hint: 'The big screen still shows the question. Wrong mark? Tap the other word.', say: quote(`Bluff Board, ${play.said} nga ba? Please reveal!`), body: [marksOf(play, team)], main: button('Reveal', act('reveal'), { small: 'The board shows FACT or BLUFF' }), more: change };
    }
    if (first && place === 'call') {
      return { ...base, key: 'call', group: choices, title: `What is ${team}’s final answer?`, hint: 'When they say “BLUFF na BLUFF!” or “FACT na FACT!”, tap it. The big screen does not change yet.', say: quote(`${team}, sa sagot ng inyong Bluffer na si ______, is it FACT or BLUFF? BLUFF na BLUFF na? Or FACT na FACT na?`), calls: ['FACT', 'BLUFF'].map((word) => ({ word, command: act(`said:${word}`) })), more: change };
    }
    if (first) {
      return { ...base, key: 'others', group: choices, title: 'Now the other two Bluffers', hint: 'You may mark them too, to remember who was right.', say: quote('And you, Bluffers, what do you think?'), body: [marksOf(play)], secret: answer, main: button('Next: the team decides', talk('call'), { small: 'The question stays on the big screen' }) };
    }
    if (place === 'answers') {
      return { ...base, key: 'answers', group: choices, title: 'The chosen Bluffer answers first', hint: 'Was their answer a FACT or a BLUFF? Mark it now, so you do not forget. Only you see it.', say: quote(`Bluffer ______, ano ang sagot mo?`), secret: answer, calls: ['FACT', 'BLUFF'].map((word) => ({ word, command: act(`mark:0:${word}`) })), more: change };
    }
    return { ...base, key: 'question', group: choices, title: 'Read the question aloud', say: quote(play.question.trim()), secret: secret('Only you see the answer', play.answer), main: button('Next: the chosen Bluffer', talk('answers'), { small: 'The question stays on the big screen' }), more: change };
  }
  const isKnown = Boolean(play.said) && play.call === play.marks[0];
  if (play.step === 'call') {
    const answer = secret('Only you see the answer', play.answer);
    const main = button('Show the correct answer', act('answer'));
    if (!isKnown) return { ...base, key: 'truth', title: `${team} says ${play.call}`, hint: 'Wait a moment. Let the class get nervous.', say: quote(`Bluff Board, ${play.call} nga ba? Please reveal!`), secret: answer, main };
    const fact = play.fact || 'Say the question as a sentence, and stop before the answer…';
    return { ...base, key: 'truth', title: `It is a ${play.call}!`, hint: `${team} said ${play.said}. ${play.fact ? 'Stop before the answer, then tap.' : fact}`, say: quote(`${play.call === 'BLUFF' ? '’Cause this is the fact' : 'And this is the fact'}: ${play.fact || '______…'}`), secret: answer, main };
  }
  const { worth, teams } = stage;
  const share = Math.max(...sharePoints(teams.length, stage.group.team, false, worth.amount));
  const others = teams.length === 2 ? teams[1 - stage.group.team].name : 'The others';
  const isLast = played + 1 === count;
  const back = isLast ? (play.set < play.sets - 1 ? 'No more squares in this set' : 'That was the last square') : `${plural(count - played - 1, 'square')} left`;
  if (!worth.given && isKnown) {
    const isRight = play.said === play.call;
    const right = button(`Right: ${team} gets ${number(worth.amount)}`, score(`win:${stage.group.team}:${worth.amount}`));
    const wrong = button(`Wrong: ${teams.length === 2 ? `${others} gets ${number(share)}` : `the others get ${number(share)} each`}`, score(`lose:${stage.group.team}:${worth.amount}`));
    const facts = ['Their Bluffer', 'The second Bluffer', 'The third Bluffer'].filter((_, i) => play.marks[i] === 'FACT');
    const praise = facts.length ? ` Ayan, tama si Bluffer ${facts.map(() => '______').join(' at si ')}!` : play.marks.every(Boolean) ? ' Lahat ng Bluffers, BLUFF!' : '';
    return {
      ...base,
      key: 'judge',
      group: choices,
      title: `${team} was ${isRight ? 'right' : 'wrong'}!`,
      hint: `They said ${play.said}, and it was a ${play.call}.${facts.length ? ` ${both(facts)} told the fact.` : ''}`,
      say: quote(`${play.answer}!${praise}`),
      main: { ...(isRight ? right : wrong), small: 'Tap to give the points' },
      more: [isRight ? wrong : right, button('Back without points', act('back'))],
    };
  }
  if (!worth.given) {
    return {
      ...base,
      key: 'judge',
      group: choices,
      title: `Was ${team} right?`,
      hint: `They said ${play.call}. Explain why the answer is right, then tap Right or Wrong.`,
      say: quote(`The correct answer is… ${play.answer}!`),
      judges: [
        { kind: 'right', label: 'Right', small: `${team} gets ${number(worth.amount)}`, command: score(`win:${stage.group.team}:${worth.amount}`) },
        { kind: 'wrong', label: 'Wrong', small: teams.length === 2 ? `${others} gets ${number(share)}` : `The others get ${number(share)} each`, command: score(`lose:${stage.group.team}:${worth.amount}`) },
      ],
      more: [...change, button('Back without points', act('back'))],
    };
  }
  const title = worth.right === false
    ? teams.length === 2 ? `${others} gets ${points(share)}` : `The others get ${number(share)} each`
    : `${team} gets ${points(worth.amount)}`;
  if (stage.from === stage.page) {
    return { ...base, key: 'given-seen', title, hint: 'The points are given.', body: [standing(teams)], say: quote('Next team, get ready!'), main: button('Back to the squares', act('back'), { small: back }), more: [pageButton(state, 'scoreboard', 'Show the Scoreboard again')] };
  }
  return { ...base, key: 'given', title, hint: 'Wrong button? Tap Undo below.', say: quote('Let’s look at the scores!'), main: pageButton(state, 'scoreboard', 'Show the Scoreboard', { small: isLast ? back : 'After it, you come back to the squares' }), more: [button('Skip the Scoreboard', act('back'))] };
}

function scoreboardStep(state) {
  const { stage } = state;
  const { from, note, teams } = stage;
  const back = from ?? HOME;
  const say = { 'See who is out': 'One team has to leave us now…', 'See the winner': 'We have a winner!', 'Next word': 'Get ready for the next word!' }[note] ?? 'Next team, get ready!';
  return {
    key: 'board',
    part: from ? partOf(from) : 'Scoreboard',
    at: from ? 'Scoreboard' : '',
    title: 'The Scoreboard is showing',
    body: [standing(teams)],
    say: quote(say),
    main: pageButton(state, back, note || `Back to: ${findPage(back).label}`),
    more: [{ label: 'Change points or names', open: 'scores' }],
  };
}

function rulesFor({ teams }, buzzer) {
  const other = teams.length > 2 ? 'another team' : 'the other team';
  if (buzzer?.mode === 'phones') return `Guess the word from the mixed letters. The first team to buzz has ${buzzer.seconds} seconds to answer. Wrong or too slow? Then ${other} can buzz. If they are wrong or too slow too, the first team can buzz again.`;
  return `Guess the word from the mixed letters. The first team with a hand up answers. Wrong or too slow? Then ${other} may answer. If they are wrong or too slow too, the first team can try again.`;
}

const PHONES = { on: 'Buzzer connected', away: 'Phone lost its connection', none: 'Scan this code' };
const phoneText = ({ phone, asked }) => (asked ? 'Another phone asks for this place' : PHONES[phone]);
const showCode = (label = 'Show code') => ({ label, open: 'buzzers' });

function warReady(state) {
  const { stage, buzzer } = state;
  const { play } = stage;
  const isFirst = play.word === 0;
  const isPhones = buzzer?.mode === 'phones';
  const at = isFirst ? 'Before word 1' : `Before word ${play.word + 1}`;
  const base = { part: 'Word War', at };
  const missing = isPhones ? buzzer.teams.filter(({ phone }) => phone !== 'on') : [];
  const main = button('Show the clue', act('clue'), { small: `Word ${play.word + 1}, ${points(play.points)}${play.backup ? ', backup word' : ''}` });
  if (isPhones && isFirst && (stage.talk !== 'rules' || buzzer.teams.every(({ phone }) => phone === 'none'))) {
    return {
      ...base,
      key: 'connect',
      title: 'Connect the buzzers',
      hint: buzzer.link ? 'Hold out your phone. One scan per team.' : 'This computer is not on a network, so phones cannot connect.',
      body: [{ type: 'phones', phones: buzzer.teams.map((team) => ({ name: team.name, on: team.phone === 'on' && !team.asked, text: phoneText(team) })) }, { type: 'code' }],
      main: missing.length ? wait(`Waiting for ${both(missing.map(({ name }) => name))}…`, `You can go on when ${buzzer.teams.length === 2 ? 'both' : 'all'} are connected`) : button('Next: explain the rules', talk('rules')),
      more: [{ label: 'Raise hands instead', buzz: 'mode:hands' }, ...(buzzer.teams.some(({ asked }) => asked) ? [{ label: 'Free the place', open: 'buzzers' }] : [])],
    };
  }
  const open = isPhones ? buzzer.teams.filter(({ phone, asked }) => phone !== 'on' || asked) : [];
  const rows = !isPhones ? [] : [{
    type: 'rows',
    rows: open.length
      ? open.map((team) => ({ icon: 'warn', tone: 'warn', text: team.name, small: team.phone === 'none' ? 'No buzzer connected' : phoneText(team), button: showCode() }))
      : [{ icon: 'yes', tone: 'ok', text: buzzer.teams.length === 2 ? 'Both buzzers connected' : 'All buzzers connected', button: showCode() }],
  }];
  if (isFirst) return { ...base, key: isPhones ? 'rules-buzz' : 'rules', title: 'Explain the rules first', body: [{ type: 'ways' }], after: rows, say: quote(rulesFor(stage, buzzer)), main };
  return { ...base, key: 'next-word', title: play.backup ? 'A backup word decides' : `Get ready for word ${play.word + 1}`, body: rows, say: quote(play.backup ? 'It is a tie! One more word!' : `The next word is for ${points(play.points)}!`), main };
}

const verdictWords = (answer) => [{ type: 'ideas', title: 'When they answer', list: ['Wrong: just say “Mali!”', `Right: “Bluff Board, ${answer} nga ba? Please reveal!”`] }];

function warBuzz(state, base, tools) {
  const { stage, buzzer } = state;
  const { play } = stage;
  const word = secret('Only you see the word', play.answer);
  const nameOf = (id) => buzzer.teams.find((team) => team.id === id)?.name ?? '';
  const others = (id) => buzzer.teams.filter((team) => team.id !== id);
  const show = button('Show the answer', act('reveal'));
  const again = { label: 'Open the buzzers for every team', buzz: 'open-all' };
  if (buzzer.up && buzzer.phase === 'answer') {
    const rest = others(buzzer.first);
    return {
      ...base,
      key: 'buzz',
      title: `${nameOf(buzzer.first)} buzzed first!`,
      hint: 'They must answer before the time is up.',
      body: [{ type: 'count' }],
      after: verdictWords(play.answer),
      secret: word,
      judges: [
        { kind: 'right', label: 'Right', small: `${nameOf(buzzer.first)} gets ${number(play.points)}`, buzz: 'right' },
        { kind: 'wrong', label: 'Wrong or too slow', small: rest.length === 1 ? `${rest[0].name} may buzz` : 'The others may buzz', buzz: 'wrong' },
      ],
    };
  }
  if (buzzer.up && buzzer.phase === 'done') {
    if (buzzer.winner) return { ...base, key: 'buzz-right', title: `${nameOf(buzzer.winner)} is right!`, hint: 'The word and the points come by themselves.', secret: word, main: wait('Showing the answer…'), more: [show] };
    return { ...base, key: 'buzz-nobody', title: 'Nobody had it right', secret: word, main: show, more: [again] };
  }
  const isUp = buzzer.up && buzzer.phase === 'open';
  const locked = isUp ? buzzer.teams.filter((team) => team.locked) : [];
  const free = buzzer.teams.filter((team) => !team.locked);
  const rows = buzzer.teams.map((team) => {
    if (team.locked) return { icon: 'no', text: team.name, small: 'Must wait: wrong or too slow' };
    if (team.phone !== 'on' || team.asked) return { icon: 'warn', tone: 'warn', text: team.name, small: team.phone === 'none' ? 'No buzzer connected' : phoneText(team), button: showCode() };
    return { icon: 'bell', tone: 'ok', text: team.name, small: isUp ? 'Buzzer is open' : 'Buzzer opens with the letters' };
  });
  const lost = free.filter(({ phone }) => phone !== 'on');
  const names = both(free.map(({ name }) => name));
  return {
    ...base,
    key: locked.length ? 'buzz-next' : 'buzz-open',
    title: locked.length ? `Now ${names} can buzz` : 'Waiting for a buzz',
    hint: locked.length
      ? `If ${names} ${free.length > 1 ? 'are' : 'is'} also wrong or too slow, ${both(locked.map(({ name }) => name))} can buzz again.`
      : lost.length ? `${both(lost.map(({ name }) => name))} can scan again, or just raise a hand.` : 'The first buzz counts.',
    body: [{ type: 'rows', rows }],
    say: quote(locked.length ? `${names}, this is your chance!` : 'Who knows the word? Buzz now!'),
    secret: word,
    first: 'secret',
    main: wait('Waiting for a buzz…'),
    more: [show, ...(lost.length ? [] : [showCode('Buzzer code')]), ...lost.map(({ id, name }) => ({ label: `${name} raised a hand`, buzz: `give:${id}` })), ...tools],
  };
}

function warStep(state) {
  const { stage, buzzer } = state;
  const { play, actions, worth, teams, talk: place } = stage;
  if (place === 'round-3') return chooseStep(state, [button('Back to the winner', talk('winner'))]);
  if (play.step === 'ready') return warReady(state);
  const base = { part: 'Word War', at: `Word ${play.word + 1}, ${points(play.points)}` };
  const word = secret('Only you see the word', play.answer);
  if (play.step === 'clue') {
    const isPhones = buzzer?.mode === 'phones';
    const ready = isPhones ? '“Kamay sa likod!”' : '“Kamay sa dibdib!”';
    const why = isPhones ? 'Hands behind the back, so nobody presses the buzzer early.' : 'Hands on the chest, so nobody raises a hand early.';
    return { ...base, key: 'clue', title: 'Read the clue aloud', hint: 'Then ask the Bluffers, one by one, what they think.', say: quote(`The clue is… ${play.clue} Bluffers, what is it?`), secret: word, after: [{ type: 'ideas', title: `Then say: ${ready}`, list: [why] }], main: button('Show the mixed letters', act('scramble'), { small: `Say ${ready} first` }) };
  }
  if (play.step === 'scramble') {
    const has = (id) => actions.some((action) => action.id === id);
    const tools = [
      ...(has('pause') ? [button('Pause the letters', act('pause'))] : []),
      ...(has('resume') ? [button('Move the letters', act('resume'))] : []),
      ...(has('shuffle') ? [button('Mix the letters', act('shuffle'))] : []),
    ];
    if (buzzer?.mode === 'phones') return warBuzz(state, base, tools);
    const other = teams.length > 2 ? 'another team' : 'the other team';
    return { ...base, key: 'hands', title: 'Watch for the first hand', hint: `That team answers. Wrong or too slow? Then ${other}.`, say: quote('Who knows the word? Raise your hand!'), after: verdictWords(play.answer), secret: word, more: tools, main: button('Show the answer', act('reveal'), { small: 'When a team is right, or nobody knows' }) };
  }
  if (play.step === 'answer' && !worth.given) {
    return { ...base, key: 'got', title: 'Who got the word?', say: quote(`The word is ${play.answer}!`), choices: teams.map(({ name }, i) => button(name, score(`win:${i}:${worth.amount}`), { side: `Gets ${number(worth.amount)}` })), more: [button('Nobody got it', score('nobody'))] };
  }
  const isSeen = stage.from === stage.page || play.step === 'over' || place === 'winner';
  const next = actions.find(({ id }) => id === 'next');
  const hasMore = play.step !== 'over' && play.word < play.words - 1;
  const given = !worth ? '' : worth.given === 'nobody' ? 'Nobody got this word' : `${teams[worth.team]?.name ?? 'The team'} gets ${points(worth.amount)}`;
  const regret = worth?.given === 'nobody' ? [button('A team got it after all', score('nobody'))] : [];
  const { first, lead, isTied, isDecided } = leadOf(teams, worth?.left ?? 0);
  if (!isSeen) {
    return { ...base, key: 'word-given', title: given, hint: 'Wrong button? Tap Undo below.', say: quote('Let’s look at the scores!'), main: pageButton(state, 'scoreboard', 'Show the Scoreboard', { small: isDecided ? 'Then the winner' : 'Then the next word' }), more: [...regret, button('Skip the Scoreboard', next && hasMore && !isDecided ? act('next') : talk('winner'))] };
  }
  const board = pageButton(state, 'scoreboard', 'Show the Scoreboard again');
  const goOn = button('Next: Round 3', talk('round-3'), { small: 'The winners choose the last game' });
  if (isDecided) {
    const why = worth?.left ? `Only ${points(worth.left)} left, so nobody can catch up.` : `Ahead by ${number(lead)}.`;
    return { ...base, at: 'Finished', key: 'winner', title: `${first[0]} wins Word War!`, hint: why, body: [standing(teams)], say: quote(`Congratulations, ${first[0]}! You play for the prize!`), main: goOn, more: [board, ...(next && hasMore ? [button('Play the next word anyway', act('next'))] : []), pageButton(state, HOME, 'Celebrity Bluff screen')] };
  }
  if (hasMore && next) {
    return { ...base, key: 'word-next', title: isTied && worth.left === 0 ? `It is a tie between ${both(first)}` : given, hint: isTied ? '' : `${first[0]} leads by ${number(lead)}.`, body: [standing(teams)], say: quote(isTied && worth.left === 0 ? 'It is a tie! One more word decides!' : 'Get ready for the next word!'), main: button(worth.left === 0 ? 'Play a backup word' : 'Play the next word', act('next')), more: [board, ...regret] };
  }
  return { ...base, at: 'No words left', key: 'war-tie', title: `Still a tie between ${both(first)}`, hint: 'There are no more words. Decide which team goes on, then give it one point in Scores.', body: [standing(teams)], say: quote('Nobody can beat these teams!'), main: goOn, more: [{ label: 'Give points', open: 'scores' }, board] };
}

function chooseStep(state, more = []) {
  const { teams, prizes } = state.stage;
  const { first, isTied } = leadOf(teams, 0);
  const who = isTied ? 'the winning team' : first[0];
  const top = pesos(prizes.prize);
  return {
    key: 'choose',
    part: 'Round 3',
    at: 'For the money',
    title: `Which game does ${who} choose?`,
    hint: 'All points go back to 0. Now they play for the prize.',
    say: quote('Top 10: ten fast statements, and only a perfect score wins the jackpot. Final Four: find the 4 facts in 6 choices. Which one?'),
    choices: [
      pageButton(state, 'top-10-intro', 'Top 10', { small: `10 statements, with a timer. 10 of 10 wins ${top}.` }),
      pageButton(state, 'final-four-intro', 'Final Four', { small: '6 choices, 4 are right. Each right one wins more.' }),
    ],
    more,
  };
}

const finalist = ({ teams, finalist: at }) => teams[at]?.name ?? '';

function tenStep(state) {
  const { stage, seconds = USUAL_SECONDS } = state;
  const { play, actions } = stage;
  const count = play.list.length;
  const base = { part: 'Top 10' };
  const who = finalist(stage) || 'The team';
  if (play.step === 'start') {
    return { ...base, key: 'ten-start', at: plural(count, 'statement'), title: 'How much time do they get?', body: [{ type: 'seconds' }], say: quote('Answer FACT or BLUFF as fast as you can. Ready?'), main: button('Start the timer', guide(`begin:${seconds}`), { small: 'Statement 1 appears' }), more: [button('Start without a timer', act('begin'))] };
  }
  const now = play.list[play.at];
  if (play.step === 'play') {
    const isLate = stage.timer?.left === 0;
    return { ...base, key: 'ten', at: `Statement ${play.at + 1} of ${count}`, title: isLate ? 'Time is up!' : 'Read it, then tap their answer', hint: isLate ? 'You decide if the statements that are left still count.' : '', say: quote(now.text), secret: secret('Only you see the answer', now.truth), calls: [{ word: 'FACT', command: act('fact') }, { word: 'BLUFF', command: act('bluff') }] };
  }
  const next = nextStatement(play);
  const canReveal = actions.some(({ id }) => id === 'reveal');
  const perfect = play.right === count;
  const done = play.list.filter(({ shown }) => shown).length;
  const list = {
    type: 'reveal',
    rows: play.list.map(({ text, said, mark, shown, truth }, i) => ({
      label: `${i + 1}. ${text}`,
      small: `They said ${said}${mark ? `: ${mark}` : ''}`,
      truth,
      shown,
      on: play.opened && play.at === i,
      ...(play.opened && play.at === i ? { off: true } : { command: act(`open:${i}`) }),
    })),
  };
  const at = `${done} of ${count} revealed`;
  if (canReveal) return { ...base, key: 'ten-open', at, title: `They said ${now.said}. Were they right?`, hint: `Statement ${play.at + 1}: ${now.text}`, say: quote(`You said ${now.said}. Bluff board, show us the answer!`), body: [list], main: button('Show the right answer', act('reveal'), { small: `Statement ${play.at + 1}. It is ${now.truth === 'FACT' ? 'a FACT' : 'a BLUFF'}.` }) };
  if (next) {
    return { ...base, key: 'ten-review', at, title: done ? 'Reveal the next answer' : 'Now reveal the answers', hint: perfect ? `All ${count} are right! Take your time.` : 'Start with the right ones. You can also tap any statement.', body: [list], main: button(`Open statement ${next.i + 1}`, act(`open:${next.i}`), { small: next.mark === 'right' ? 'They got it right' : 'They got it wrong' }) };
  }
  const judged = play.list.filter(({ mark }) => mark).length;
  return { ...base, key: 'ten-end', first: 'say', at: 'All answers shown', title: judged ? `${who} got ${play.right} of ${count}` : 'All statements are answered', hint: judged ? '' : 'No right answers were set in Questions.', body: [list], say: quote(perfect ? 'A perfect score! You win the jackpot!' : 'Let’s see what you won!'), main: pageButton(state, 'jackpot', 'Show the prize ladder'), more: [{ label: 'Next player: start Top 10 again', command: { type: 'restart' }, ask: { title: 'Restart Top 10?', text: 'All ten answers are cleared.', yes: 'Restart Top 10' } }] };
}

function fourStep(state) {
  const { stage } = state;
  const { play, actions, talk: place } = stage;
  const base = { part: 'Final Four' };
  const who = finalist(stage) || 'The team';
  if (play.step === 'topics') {
    const chosen = play.topics.find((topic) => topic.chosen);
    const choices = play.topics.map(({ name, used, chosen: on }, i) => button(name, act(`topic-${i}`), { on, still: on, side: used ? 'Played' : '' }));
    return { ...base, key: 'topics', at: 'Choose a topic', title: 'Which topic do they choose?', hint: chosen ? 'Tap another one to change it.' : `Read the ${play.topics.length === 1 ? 'topic' : 'topics'} aloud.`, body: [{ type: 'choices', choices }], say: quote(chosen ? `${chosen.name}! Let’s see the question!` : play.topics.length === 1 ? 'Here is your topic!' : `Here are your ${play.topics.length} topics. Choose one!`), main: chosen ? button('Show the question', act('question')) : wait('Tap their topic first') };
  }
  if (play.step === 'question') return { ...base, key: 'four-question', at: 'The question', title: 'Read the question aloud', say: quote(play.question), main: button('Introduce the choices', act('next'), { small: 'Six choices, one by one' }) };
  if (play.step === 'intro') {
    const now = play.choices[play.at];
    const isLast = play.at === play.choices.length - 1;
    return { ...base, key: 'four-intro', at: `Choice ${play.at + 1} of ${play.choices.length}`, title: 'Read the choice aloud', say: quote(`${now.text}?`), secret: secret('Only you see the answer', now.truth), main: button(isLast ? 'Show all six choices' : 'Next choice', act('next')) };
  }
  const picks = play.choices.filter(({ picked }) => picked).length;
  if (play.step === 'pick') {
    const most = play.bonus ? 1 : PICKS;
    const isFull = picks >= most;
    const list = {
      type: 'choices',
      small: true,
      choices: play.choices.map(({ text, picked, truth }, i) => ({ label: text, command: act(`pick-${i}`), on: picked, truth, off: isFull && !picked && !play.bonus })),
    };
    const open = button('Start revealing', act('open'));
    if (play.bonus) return { ...base, key: 'bonus-pick', at: 'Final question', title: 'What is their final answer?', hint: 'Read the question aloud. Only 1 of the 4 is a FACT.', body: [list], say: quote(play.question), main: isFull ? open : wait('Tap their answer first'), more: isFull ? [] : [button('Reveal without an answer', act('open'))] };
    if (!isFull) return { ...base, key: 'four-pick', at: `${picks} of ${most} picked`, title: 'Tap the 4 they pick', hint: 'Tap again to take one back.', body: [list], main: wait(`${most - picks} more to pick`), more: [button(picks ? `Go on with ${plural(picks, 'pick')}` : 'Go on without picks', act('open'))] };
    if (place === 'last') return { ...base, key: 'four-last', at: 'Last chance', title: 'They can still change', hint: 'Tap a pick to take it back, then tap the new one.', body: [list], main: open, more: stage.timer?.left ? [] : [button(`Give ${CHANCE} more seconds`, guide(`chance:${CHANCE}`))] };
    return { ...base, key: 'four-opinions', at: '4 of 4 picked', title: 'Now the Bluffers speak', hint: 'One by one. They may help, or not. The picks stay on the big screen.', say: quote(`Bluffers, what do you think of these picks? ${who === 'The team' ? 'You have' : `${who}, you have`} the last word!`), main: button(`Start ${CHANCE} seconds`, guide(`chance:${CHANCE}`), { small: 'Their last chance to change' }), more: [button('Start revealing now', act('open'))] };
  }
  const next = nextChoice(play);
  const right = rightPicks(play);
  const isPerfect = !play.bonus && right === PICKS;
  const shown = play.choices.filter((choice) => choice.shown).length;
  const rows = play.choices.map(({ text, picked, truth, shown: isShown }, i) => {
    const keep = isPerfect && picked && !isShown && next && next.i !== i && play.choices.filter((one) => one.picked && !one.shown).length === 1;
    return { label: text, small: keep ? 'Their last pick. Best for the end.' : picked ? 'Picked' : 'Not picked', truth, shown: isShown, ...(isShown ? { off: true } : { command: act(`show-${i}`) }) };
  });
  const list = { type: 'reveal', rows };
  const at = play.bonus ? 'Final question' : `${shown} of ${play.choices.length} revealed`;
  const leave = actions.find(({ id }) => id === 'topics');
  const topics = leave ? [button(leave.label, act('topics'))] : [];
  if (next) {
    const kind = `It is a ${next.truth}.`;
    const isBluff = !next.picked && next.truth === 'BLUFF';
    const hint = play.bonus
      ? isBluff ? 'Make it exciting: show a wrong choice first.' : 'Now their answer!'
      : isPerfect ? (isBluff ? 'They picked all 4 right! Keep the last pick for the end.' : shown < 3 ? 'They picked all 4 right! Reveal three of them first.' : 'This is the last one!') : 'Reveal the right picks first, then the wrong ones.';
    return { ...base, key: 'four-reveal', at, title: isBluff ? 'Reveal a wrong choice now' : 'Reveal this pick now', hint, body: [list], main: button(`Reveal “${next.text}”`, act(`show-${next.i}`), { small: `${next.picked ? 'Picked' : 'Not picked'}. ${kind}` }), more: topics };
  }
  if (play.bonus) {
    return { ...base, key: 'bonus-end', first: 'say', at, title: right ? 'The final answer is right!' : play.choices.some(({ picked }) => picked) ? 'The final answer is wrong' : 'They gave no final answer', body: [list], say: quote(right ? `Congratulations! You win ${pesos(stage.prizes.prize)}!` : 'So close! You still go home with half.'), main: pageButton(state, 'jackpot', 'Show what they won'), more: topics };
  }
  return {
    ...base,
    key: 'four-end',
    first: 'say',
    at: `${right} out of ${PICKS}`,
    title: isPerfect ? 'All 4 are right!' : `${who} got ${right} of ${PICKS}`,
    hint: isPerfect ? 'After the prize ladder they choose: go away, or all the way.' : '',
    body: [list],
    say: quote(isPerfect ? 'Four out of four! Let’s see your prize!' : 'Let’s see what you won!'),
    main: pageButton(state, 'jackpot', 'Show the prize ladder'),
    more: isPerfect ? [button('Final question right away', guide('final'))] : topics,
  };
}

function prizeStep(state) {
  const { stage } = state;
  const { play, actions, prizes } = stage;
  const base = { part: 'Prizes' };
  const action = (id) => actions.find((one) => one.id === id);
  const main = actions.find((one) => one.main);
  if (stage.peek) {
    return { ...base, key: 'peek', at: 'Only a look', title: 'The jackpot is showing', hint: 'Your game waits at the same place. Points stay the same.', say: quote(`This is what you play for: ${pesos(prizes.prize)}!`), main: button(`Back to: ${findPage(stage.peek).label}`, guide('return'), { small: 'You go on where you stopped' }) };
  }
  const who = finalist(stage);
  const games = [pageButton(state, 'final-four', 'Go to: Final Four'), pageButton(state, 'top-10', 'Go to: Top 10')];
  const name = play.game === 'four' ? 'Final Four' : 'Top 10';
  if (play.step === 'logo') return { ...base, key: 'jackpot', title: 'The prize screen is open', say: quote('This is what you play for!'), main: button('Show the jackpot', act('prize'), { small: pesos(prizes.prize) }), more: games };
  if (play.step === 'prize') {
    const first = main ?? actions[0];
    return { ...base, key: 'prize', at: 'Jackpot', title: 'The jackpot is showing', say: quote(`The jackpot is ${pesos(prizes.prize)}!`), main: button(first.label, act(first.id)), more: actions.filter((one) => one !== first).map(({ id, label }) => button(label, act(id))) };
  }
  if (play.step === 'ladder') {
    const half = pesos(Math.floor(prizes.four.at(-1) / 2));
    const most = pesos(prizes.four.at(-1));
    if (action('try')) {
      if (play.known?.final) return { ...base, key: 'away-played', at: '4 out of 4!', title: 'They went all the way', say: quote('They took the risk. Now the result!'), main: button('Show the final prize', act('try'), { small: pesos(prizes.prize) }), more: [button(`Go away with ${most}`, act('won'))] };
      return {
        ...base,
        key: 'away',
        at: '4 out of 4!',
        title: 'Go away, or all the way?',
        hint: 'Let the team decide, then tap their choice.',
        say: quote(`Will you go away with ${most}? Or go all the way for ${pesos(prizes.prize)}?`),
        choices: [button('Go away', act('won'), { small: `They leave with ${most}.` }), button('All the way', act('try'), { small: `One last question. Right: ${pesos(prizes.prize)}. Wrong: only ${half}.` })],
      };
    }
    const up = action('up');
    const first = main ?? up ?? action('won');
    const isKnown = Boolean(play.known);
    const isWon = first?.id === 'won';
    return {
      ...base,
      key: 'ladder',
      at: `${name}, ${play.right} lit`,
      title: isWon ? 'Show what they won' : 'Light up their prizes',
      hint: isKnown ? `${who || 'The team'} got ${play.known.right} right. One tap lights up one prize.` : 'One tap for each right answer.',
      say: quote(isWon ? 'And your prize is…' : 'Let’s count your right answers!'),
      main: button(first.label, act(first.id)),
      more: actions.filter((one) => one !== first).map(({ id, label }) => button(id.startsWith('set:') ? 'Light up all' : label, act(id))),
    };
  }
  if (play.step === 'final') {
    const known = play.known?.final;
    const judges = [['right', 'Right', prizes.prize], ['wrong', 'Wrong', Math.floor(prizes.four.at(-1) / 2)]].map(([kind, label, amount]) => ({ kind, label, small: `${kind === 'right' ? 'They win' : 'They get'} ${pesos(amount)}`, command: act(kind) }));
    if (!known) return { ...base, key: 'final', at: 'All the way', title: 'One last question', hint: `Right wins ${pesos(prizes.prize)}. Wrong keeps only half.`, say: quote(`All the way, for ${pesos(prizes.prize)}! Are you ready?`), main: button('Show the final question', guide('final')), more: judges.map(({ label, small, command }) => button(`${label}: ${small.replace('T', 't')}`, command)) };
    const [first, second] = known === 'right' ? judges : judges.toReversed();
    return { ...base, key: 'final-known', at: 'All the way', title: known === 'right' ? 'They were right!' : 'They were not right', say: quote('So, what do you win?'), main: button('Show what they won', first.command, { small: first.small }), more: [button(`${second.label} after all`, second.command)] };
  }
  const won = amountWon(prizes, play);
  return { ...base, key: 'won', at: 'The prize', title: `${who || 'They'} ${who ? 'wins' : 'win'} ${pesos(won)}`, say: quote(won ? `Congratulations${who ? `, ${who}` : ''}! You win ${pesos(won)}!` : 'Thank you for playing!'), main: pageButton(state, HOME, 'Finish the show', { small: 'Back to the Celebrity Bluff screen' }), more: [button('Next player', act('again'))] };
}

const STEPS = { 'matira-matibay': matiraStep, 'fact-or-bluff': squareStep, 'word-war': warStep, 'top-10': tenStep, 'final-four': fourStep, jackpot: prizeStep, scoreboard: scoreboardStep };

function currentStep(state) {
  const { stage } = state;
  if (!stage.page) return beforeStep(state);
  if (stage.loading) return { key: 'loading', part: partOf(stage.page), title: 'Opening on the big screen…', main: wait('One moment…') };
  if (stage.page === HOME) return homeStep(state);
  if (findPage(stage.page).kind === 'intro') return introStep(state);
  if (stage.page !== 'scoreboard' && !stage.play) return { key: 'loading', part: partOf(stage.page), title: 'Opening on the big screen…', main: wait('One moment…') };
  return STEPS[stage.page](state);
}

export function lostStep(step, isScreen) {
  const base = { ...step, key: isScreen ? 'lost' : 'no-screen', body: [], secret: null, calls: [], judges: [], choices: [], more: [], group: null, after: [] };
  if (!isScreen) {
    return { ...base, title: 'The big screen is not open', hint: 'Open the show on the computer. This continues by itself.', say: '', body: [{ type: 'steps', steps: ['Go to the computer with the projector.', 'Open the Celebrity Bluff page again.'] }], main: wait('Waiting for the big screen…', 'You will continue at this same step') };
  }
  return { ...base, title: 'Connection lost', hint: 'Trying again by itself. The big screen still shows the show.', say: quote('While we wait: Bluffers, tell us more!'), body: [], after: [{ type: 'steps', title: 'If it does not come back', steps: ['Check that this phone is on the same Wi-Fi as the computer.', 'Or go on without the phone: press M on the computer’s keyboard.'] }], main: wait('Waiting for the show…', 'You will continue at this same step') };
}

export function guideStep(state) {
  const step = { at: '', hint: '', say: '', secret: null, body: [], after: [], main: null, more: [], calls: [], judges: [], choices: [], group: null, first: '', ...currentStep(state) };
  return { ...step, more: step.more.filter(Boolean), undo: Boolean(state.stage.undo) };
}
