export const ANSWER_SECONDS = 5;
export const FEWEST_SECONDS = 2;
export const MOST_SECONDS = 60;
export const LOCKOUT = 1_500;
export const LAG = 1_000;
export const MODES = ['hands', 'phones'];
export const RACES = ['locked', 'open', 'done'];

const changed = (state, more, now) => ({ ...state, ...more, turn: state.turn + 1, changedAt: now });
const calm = { first: null, until: null, out: [], early: {}, winner: null };
const phaseOf = (race) => race?.phase ?? 'locked';
const has = (state, team) => state.teams.some(({ id }) => id === team);

export const start = () => ({ mode: 'hands', seconds: ANSWER_SECONDS, teams: [], made: 0, race: null, away: true, phase: 'locked', turn: 0, changedAt: 0, sit: [], ...calm });

export function setMode(state, mode, now) {
  if (!MODES.includes(mode) || mode === state.mode) return state;
  return changed(state, { ...calm, out: state.sit, mode, phase: state.phase === 'done' ? 'done' : phaseOf(state.race) }, now);
}

export function setSeconds(state, seconds) {
  if (!Number.isInteger(seconds) || seconds < FEWEST_SECONDS || seconds > MOST_SECONDS) return state;
  return { ...state, seconds };
}

export function setTeams(state, names, now) {
  if (!names.length) return state;
  if (names.length === state.teams.length && names.every((name, i) => name === state.teams[i].name)) return state;
  const left = [...state.teams];
  const take = (at) => (at < 0 ? null : left.splice(at, 1)[0].id);
  const ids = names.map((name, i) => (state.teams[i]?.name === name ? take(left.indexOf(state.teams[i])) : null));
  names.forEach((name, i) => { ids[i] ??= take(left.findIndex((team) => team.name === name)); });
  const fresh = ids.filter((id) => id === null).length;
  if (names.length === state.teams.length && fresh === 1) ids[ids.indexOf(null)] = left[0].id;
  let { made } = state;
  const teams = names.map((name, i) => {
    if (ids[i] === null) made += 1;
    return { id: ids[i] ?? `team-${made}`, name };
  });
  const draft = { ...state, teams, made };
  const isGone = (id) => id !== null && !has(draft, id);
  const next = { ...draft, sit: state.sit.filter((id) => !isGone(id)) };
  const out = state.out.filter((id) => !isGone(id));
  if (isGone(state.first)) return changed(next, { phase: 'open', first: null, until: null, out: unlock(next, out) }, now);
  return { ...next, out: unlock(next, out), winner: isGone(state.winner) ? null : state.winner };
}

export function setRace(state, race, now) {
  if (!race) return state.away ? state : changed(state, { away: true }, now);
  const isSame = state.race?.word === race.word && state.race.phase === race.phase;
  if (isSame) return state.away ? changed(state, { away: false }, now) : state;
  const sit = (race.sit ?? []).flatMap((at) => (state.teams[at] ? [state.teams[at].id] : []));
  const known = { race: { word: race.word, phase: race.phase, isTie: Boolean(race.sit) }, away: false, sit };
  if (race.phase === 'done' && state.race?.word === race.word) {
    return changed(state, { ...known, phase: 'done', first: null, until: null }, now);
  }
  const early = race.phase === 'open' ? state.early : {};
  return changed(state, { ...known, ...calm, out: sit, early, phase: race.phase }, now);
}

export function buzz(state, { team, turn }, now) {
  const refuse = (result) => ({ state, result });
  if (state.mode !== 'phones' || state.away) return refuse('off');
  if (!has(state, team)) return refuse('no-team');
  if (state.first === team) return refuse('first');
  if (state.phase === 'answer') return refuse('other');
  if (state.phase === 'done') return refuse('done');
  if (turn !== state.turn && !(turn === state.turn - 1 && now - state.changedAt <= LAG)) return refuse('stale');
  if ((state.early[team] ?? 0) > now) return refuse('early');
  if (state.phase === 'locked') return { state: { ...state, early: { ...state.early, [team]: now + LOCKOUT } }, result: 'early' };
  if (state.out.includes(team)) return refuse('locked');
  return { state: changed(state, { phase: 'answer', first: team, until: now + state.seconds * 1_000 }, now), result: 'first' };
}

export function unlock({ teams, sit = [] }, out, last = null) {
  if (teams.some(({ id }) => !out.includes(id))) return out;
  return teams.length - sit.length > 1 && last ? [...sit, last] : [...sit];
}

export function judge(state, action, now) {
  const [name, team] = action.split(':');
  const isUp = state.mode === 'phones' && !state.away && state.race?.phase === 'open';
  if (!isUp) return null;
  if (name === 'right' && state.phase === 'answer') return changed(state, { phase: 'done', winner: state.first, first: null, until: null }, now);
  if (name === 'wrong' && state.phase === 'answer') {
    const out = unlock(state, [...state.out, state.first], state.first);
    return changed(state, { phase: 'open', out, first: null, until: null, early: {} }, now);
  }
  if (name === 'nobody' && state.phase !== 'done') return changed(state, { ...calm, phase: 'done' }, now);
  if (name === 'open-all') return changed(state, { ...calm, out: state.sit, phase: 'open' }, now);
  if (name === 'give' && state.phase === 'open' && has(state, team)) {
    return changed(state, { phase: 'answer', first: team, until: now + state.seconds * 1_000 }, now);
  }
  return null;
}

export const isLate = (state, now) => state.until !== null && now >= state.until;
export const timeLeft = (until, now) => Math.max(0, (until ?? now) - now);
export const isLockedOut = (state, team) => state.phase !== 'done' && state.out.includes(team);

export function nextChange(state, now) {
  const times = [state.until, ...Object.values(state.early)].filter((time) => time !== null && time > now);
  return times.length ? Math.min(...times) - now : null;
}

export function lookOf(state, team, now) {
  const nameOf = (id) => state.teams.find((one) => one.id === id)?.name ?? '';
  const view = (name, more = {}) => ({ view: name, team: nameOf(team), other: '', left: 0, late: false, tie: Boolean(state.race?.isTie) && !state.away, ...more });
  if (state.mode !== 'phones') return view('hands');
  if (!has(state, team)) return view('choose');
  if (state.away) return view('wait');
  if (state.phase === 'answer') {
    const more = { left: timeLeft(state.until, now), late: isLate(state, now) };
    return state.first === team ? view('first', more) : view('other', { ...more, other: nameOf(state.first) });
  }
  if (state.phase === 'done') {
    if (!state.winner) return view('done');
    return state.winner === team ? view('won') : view('lost', { other: nameOf(state.winner) });
  }
  if (state.phase === 'open' && state.out.includes(team)) return view('locked');
  const early = timeLeft(state.early[team], now);
  if (early) return view('early', { left: early });
  return view(state.phase === 'open' ? 'ready' : 'wait');
}
