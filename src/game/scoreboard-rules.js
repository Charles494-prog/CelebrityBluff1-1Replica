import { BIGGEST_AMOUNT, BIGGEST_SCORE, FEWEST, LONGEST_NAME, MOST, STEPS_BACK } from './scoreboard-data.js';

const signed = (points) => (points > 0 ? `+${points}` : `−${-points}`);

export function start() {
  return { teams: [1, 2, 3].map((number) => ({ id: number, name: `TEAM ${number}`, points: 0 })), awards: [], past: [], asking: false };
}

export function cleanName(text) {
  const plain = String(text).replace(/[\s\p{Cc}\p{Cf}]+/gu, (part) => (/^\p{Cf}+$/u.test(part) ? part : ' ')).trim();
  return Array.from(plain).slice(0, LONGEST_NAME).join('').trim();
}

export function readAmount(text) {
  const plain = String(text).trim().replace(/^\+/, '').replaceAll(',', '');
  if (!/^\d+$/.test(plain)) return null;
  const amount = Number(plain);
  return amount >= 1 && amount <= BIGGEST_AMOUNT ? amount : null;
}

export function sharePoints(count, team, isRight, amount) {
  const share = Math.floor(amount / (count - 1));
  return Array.from({ length: count }, (_, i) => (isRight ? (i === team ? amount : 0) : (i === team ? 0 : share)));
}

const newId = ({ teams, past }) => Math.max(...[teams, ...past.map((step) => step.teams)].flat().map(({ id }) => id)) + 1;

function read(state, id) {
  const [verb, place, ...rest] = id.split(':');
  const i = Number(place);
  const team = state.teams[i];
  if (!team || String(i) !== place) return null;
  if (verb === 'name') {
    const name = cleanName(rest.join(':'));
    return name && name !== team.name ? { verb, i, name, label: `Rename ${team.name} to ${name}` } : null;
  }
  if (!['add', 'take', 'win', 'lose'].includes(verb)) return null;
  const isAward = verb === 'win' || verb === 'lose';
  const amount = readAmount(isAward ? rest[0] : rest.join(':'));
  if (!amount) return null;
  if (isAward) {
    const changes = sharePoints(state.teams.length, i, verb === 'win', amount);
    if (state.teams.some(({ points }, at) => Math.abs(points + changes[at]) > BIGGEST_SCORE)) return null;
    return { verb, i, changes, key: rest.slice(1).join(':'), label: verb === 'win' ? `${team.name} was right: ${amount}` : `${team.name} was wrong: the other teams share ${amount}` };
  }
  const change = verb === 'add' ? amount : -amount;
  if (Math.abs(team.points + change) > BIGGEST_SCORE) return null;
  return { verb, i, change, label: verb === 'add' ? `${team.name}: add ${amount}` : `${team.name}: take away ${amount}` };
}

export function createRules() {
  let typed = null;

  function actions(state) {
    if (typed === 'fresh') return [{ id: 'fresh', label: 'Start the scoreboard again' }];
    if (state.asking) {
      return [
        { id: 'reset-yes', label: 'Yes, set all points to 0' },
        { id: 'reset-no', label: 'No, keep the points' },
      ];
    }
    const asked = typed && read(state, typed);
    const all = asked ? [{ id: typed, label: asked.label }] : [];
    if (state.past.length) all.push({ id: 'undo', label: `Undo: ${state.past.at(-1).what}` });
    if (state.teams.length < MOST) all.push({ id: 'more', label: 'Add a team' });
    if (state.teams.length > FEWEST) state.teams.forEach(({ name }, i) => all.push({ id: `drop:${i}`, label: `Remove ${name}` }));
    if (state.teams.some(({ points }) => points)) all.push({ id: 'reset', label: 'Reset all points' }, { id: 'reset-all', label: 'Set all points to 0' });
    return all;
  }

  function act(state, id) {
    const step = (teams, what, awards = state.awards) => ({
      teams,
      awards: awards.slice(-STEPS_BACK),
      past: [...state.past, { teams: state.teams, awards: state.awards, what }].slice(-STEPS_BACK),
      asking: false,
    });
    if (id === 'fresh') return step(start().teams, 'restart all games', []);
    if (id === 'reset') return { ...state, asking: true };
    if (id === 'reset-no') return { ...state, asking: false };
    if (id === 'reset-yes' || id === 'reset-all') return step(state.teams.map((team) => ({ ...team, points: 0 })), 'reset all points');
    if (id === 'undo') {
      const { teams, awards } = state.past.at(-1);
      return { teams, awards: awards ?? [], past: state.past.slice(0, -1), asking: false };
    }
    if (id === 'more') {
      const names = state.teams.map(({ name }) => name);
      let number = state.teams.length + 1;
      while (names.includes(`TEAM ${number}`)) number += 1;
      return step([...state.teams, { id: newId(state), name: `TEAM ${number}`, points: 0 }], `add TEAM ${number}`);
    }
    if (id.startsWith('drop:')) {
      const gone = Number(id.slice(5));
      return step(state.teams.filter((_, i) => i !== gone), `remove ${state.teams[gone].name}`);
    }
    const { verb, i, name, change, changes, key, label } = read(state, id);
    if (changes) return step(state.teams.map((other, at) => ({ ...other, points: other.points + changes[at] })), label, key ? [...state.awards, { key, team: state.teams[i].id, right: verb === 'win' }] : state.awards);
    const team = state.teams[i];
    const next = name ? { ...team, name } : { ...team, points: team.points + change };
    return step(state.teams.map((other, at) => (at === i ? next : other)), name ? `rename ${team.name}` : `${team.name} ${signed(change)}`);
  }

  return {
    start,
    actions,
    act,
    isValid,
    offer(id) {
      typed = id;
    },
  };
}

function areTeams(teams) {
  return Array.isArray(teams) && teams.length >= FEWEST && teams.length <= MOST && teams.every((team) =>
    typeof team?.name === 'string' && team.name !== '' && team.name === cleanName(team.name)
    && Number.isInteger(team.points) && Math.abs(team.points) <= BIGGEST_SCORE);
}

export function isValid(saved) {
  return Boolean(saved) && areTeams(saved.teams) && typeof saved.asking === 'boolean' && Array.isArray(saved.past)
    && saved.past.length <= STEPS_BACK && saved.past.every((step) => typeof step?.what === 'string' && areTeams(step.teams));
}
