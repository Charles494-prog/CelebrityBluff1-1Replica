import { BOARDS } from '../src/game/round-1-data.js';
import { groupOf, keyOf } from '../src/game/round-1-groups.js';
import { createRules as squares } from '../src/game/round-1-rules.js';
import { MATIRA_SAMPLE, filledMatira } from '../src/game/matira-content.js';
import { createMatira, matiraPlay } from '../src/game/matira-rules.js';
import { TIE_SAMPLE } from '../src/game/round-1-tie.js';
import { WORDS, pointsFor, pointsLeft } from '../src/game/round-2-game-data.js';
import { createWordWar } from '../src/game/round-2-game-rules.js';
import { TOPICS } from '../src/game/round-3-data.js';
import { createFinalFour, resultOf } from '../src/game/round-3-rules.js';
import { SAMPLE, filled } from '../src/game/top-10-content.js';
import { createTopTen } from '../src/game/top-10-rules.js';
import { FOUR, PRIZE, TEN } from '../src/game/jackpot-data.js';
import { createJackpot } from '../src/game/jackpot-rules.js';
import { fourPlay, jackpotPlay, squarePlay, tenPlay, wordPlay } from '../src/game/plays.js';
import { createRunner } from '../src/game/runner.js';
import { createRules as scoring } from '../src/game/scoreboard-rules.js';
import { guideStep, isOver, talkAfter } from '../src/show/guide.js';
import { leadOf } from '../src/show/lead.js';
import { fromAfter, isAfterWar, returnTo } from '../src/show/route.js';

const PRIZES = { prize: PRIZE, four: FOUR, ten: TEN };
const statements = filled(SAMPLE);
const crowd = filledMatira(MATIRA_SAMPLE);
const war = createWordWar(() => WORDS);
const four = createFinalFour(() => TOPICS);
const ten = createTopTen(() => statements);
const NOT_GAMES = ['main-intro', 'scoreboard'];

export function createShow({ names = ['TEAM 1', 'TEAM 2', 'TEAM 3'], buzzer = null } = {}) {
  const rules = scoring();
  let scores = rules.start();
  names.forEach((name, i) => { scores.teams[i] = { id: i + 1, name, points: 0 }; });
  scores.teams.length = names.length;
  const known = (game) => {
    if (game === 'four') return resultOf(games['final-four'].state, TOPICS);
    return ten.resultOf(games['top-10'].state);
  };
  const games = {
    'matira-matibay': createRunner(createMatira(() => crowd)),
    'fact-or-bluff': createRunner(squares(() => BOARDS, () => scores)),
    'word-war': createRunner(war.rules),
    'top-10': createRunner(ten),
    'final-four': createRunner(four.rules),
    jackpot: createRunner(createJackpot(() => PRIZES, { resultOf: known })),
  };
  const plays = {
    'matira-matibay': (state) => matiraPlay(state, crowd),
    'fact-or-bluff': (state) => squarePlay(state, BOARDS, { statements: TIE_SAMPLE[0].statements, teams: scores.teams }),
    'word-war': (state) => wordPlay(state, WORDS),
    'top-10': (state) => tenPlay(state, statements),
    'final-four': (state) => fourPlay(state, TOPICS),
    jackpot: (state) => jackpotPlay(state, state.game && known(state.game)),
  };
  const show = { page: null, from: null, talk: null, over: false, finalist: null, turn: null, nobody: null, timer: null, buzzer, sound: true };

  function worthNow() {
    const { state } = games[show.page] ?? {};
    if (show.page === 'fact-or-bluff' && ['call', 'answer'].includes(state.step)) {
      const { cards } = BOARDS[state.board];
      const isLast = state.used.length === cards.length - 1;
      return { key: keyOf(state), amount: cards[state.card].points, left: 0, next: !isLast ? 'square' : state.board ? 'end' : 'set', team: groupOf(state, scores).team };
    }
    if (show.page === 'word-war' && state.phase === 'answer') return { key: `${state.run}:word-${state.word}`, amount: pointsFor(WORDS, state.word), left: pointsLeft(WORDS, state.word), next: state.word < WORDS.length - 1 ? 'word' : 'end' };
    return null;
  }

  const givenFor = (key) => (scores.awards.some((award) => award.key === key) ? 'points' : key === show.nobody ? 'nobody' : '');

  function stage() {
    const game = games[show.page];
    const card = worthNow();
    const award = card && scores.awards.find(({ key }) => key === card.key);
    const back = show.page === 'scoreboard' && show.turn ? returnTo(show.turn, { teams: scores.teams, given: givenFor(show.turn.key) }) : null;
    return {
      page: show.page,
      from: show.from,
      peek: show.peek?.page ?? null,
      talk: show.talk,
      over: show.over,
      finalist: show.finalist,
      undo: false,
      loading: false,
      black: false,
      sound: show.sound,
      timer: show.timer,
      note: back?.label ?? '',
      answer: '',
      actions: game?.actions() ?? [],
      play: game ? plays[show.page](game.state) : null,
      prizes: PRIZES,
      group: show.page === 'fact-or-bluff' ? groupOf(game.state, scores) : null,
      worth: card && { amount: card.amount, given: givenFor(card.key), left: card.left, team: award ? scores.teams.findIndex(({ id }) => id === award.team) : card.team ?? null, right: award?.right ?? null },
      teams: scores.teams.map(({ name, points }) => ({ name, points })),
      scoring: [],
    };
  }

  const step = () => guideStep({ stage: stage(), buzzer: show.buzzer, missing: [], seconds: 60 });

  function open(page) {
    const before = stage();
    const back = page === show.turn?.page && show.page === 'scoreboard' ? returnTo(show.turn, { teams: scores.teams, given: givenFor(show.turn.key) })?.act : null;
    if (page === 'scoreboard') show.turn = worthNow() && { page: show.page, ...worthNow() };
    if (!NOT_GAMES.includes(show.page)) show.over = isOver(before);
    if (isAfterWar(show) && ['top-10-intro', 'final-four-intro'].includes(page)) {
      const { first, isTied } = leadOf(scores.teams, 0);
      show.finalist = isTied ? null : scores.teams.findIndex(({ name }) => name === first[0]);
      scores = rules.act(scores, 'reset-all');
    }
    show.from = fromAfter(show, page);
    show.page = page;
    show.talk = null;
    if (back) games[page].act(back);
  }

  function press({ command, off }) {
    if (off || !command) throw new Error(`This button cannot be used: ${step().key}`);
    const { type, action, page } = command;
    if (type === 'page') open(page);
    if (type === 'act') {
      if (!games[show.page].act(action)) throw new Error(`Refused: ${action} in ${step().key}`);
      show.talk = talkAfter(show.talk, action);
    }
    if (type === 'score' && action === 'nobody') show.nobody = givenFor(worthNow().key) ? null : worthNow().key;
    else if (type === 'score') {
      const id = /^(win|lose)/.test(action) ? `${action}:${worthNow().key}` : action;
      rules.offer(id);
      if (!rules.actions(scores).some((one) => one.id === id)) throw new Error(`Refused: ${id}`);
      scores = rules.act(scores, id);
      rules.offer(null);
    }
    if (type === 'score' && show.from === show.page) show.from = null;
    if (type === 'guide') {
      const [verb, value] = action.split(':');
      if (verb === 'talk') show.talk = value;
      if (verb === 'begin') games['top-10'].act('begin');
      if (verb === 'chance') show.talk = 'last';
      if (verb === 'peek') Object.assign(show, { peek: { page: show.page, talk: show.talk === 'jackpot' ? 'ready' : show.talk }, page: 'jackpot' });
      if (verb === 'return') Object.assign(show, show.peek, { peek: null });
      if (verb === 'final') {
        open('final-four');
        games['final-four'].act('bonus');
      }
    }
  }

  return { show, step, stage, press, main: () => press(step().main), get points() { return scores.teams.map(({ points }) => points); }, games };
}
