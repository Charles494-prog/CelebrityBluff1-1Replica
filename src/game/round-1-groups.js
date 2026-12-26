import { CARDS } from './round-1-content.js';

const setOf = ({ run, board }) => `${run}:${board}-`;
export const keyOf = (state) => (state.card === null ? null : `${setOf(state)}${state.card}`);

export function playedIn(state, { teams, awards }, except = null) {
  const known = teams.map(({ id }) => id);
  const inSet = awards.filter(({ key, team }) => key.startsWith(setOf(state)) && key !== except && known.includes(team));
  return inSet.reduce((played, { team }) => {
    const next = [...new Set([...played, team])];
    return next.length === known.length && known.length < CARDS ? [] : next;
  }, []);
}

export function awardOf(state, { awards }) {
  const key = keyOf(state);
  return key && (awards.find((award) => award.key === key) ?? null);
}

export function freeTeams(state, scores) {
  const played = playedIn(state, scores, keyOf(state));
  return scores.teams.map(({ id }) => id).filter((id) => !played.includes(id));
}

export function chosenTeam(state, scores) {
  const award = awardOf(state, scores);
  if (award) return award.team;
  return freeTeams(state, scores).includes(state.team) ? state.team : null;
}

export function groupOf(state, scores) {
  const placeOf = (id) => scores.teams.findIndex((team) => team.id === id);
  const at = placeOf(chosenTeam(state, scores));
  return { team: at < 0 ? null : at, played: playedIn(state, scores).map(placeOf) };
}
