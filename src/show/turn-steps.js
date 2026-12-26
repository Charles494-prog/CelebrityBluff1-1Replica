const isTeam = ({ id }) => id.startsWith('team:');

export const otherActions = ({ actions }) => actions.filter((action) => !isTeam(action));

export function groupStep({ group, teams, actions }) {
  if (!group || !actions.length) return null;
  const canPick = (i) => actions.some(({ id }) => id === `team:${i}`);
  const isTurn = group.team !== null || actions.some(isTeam);
  if (!isTurn) return null;
  return {
    isNeeded: group.team === null,
    canChange: actions.some(isTeam),
    name: teams[group.team]?.name ?? '',
    choices: teams.map(({ name }, i) => ({ name, team: i, chosen: i === group.team, played: group.played.includes(i) && i !== group.team, canPick: canPick(i) })),
  };
}

export function scoresStep({ page, from, worth, actions }) {
  if (!worth?.given) return null;
  if (page === 'fact-or-bluff' && !actions.some(({ id }) => id === 'back')) return null;
  return from === page ? 'later' : 'now';
}

export function backStep({ page, from, note }, label) {
  if (page !== 'scoreboard') return null;
  return note || `Back to: ${label(from)}`;
}
