export function leadOf(teams, left) {
  const most = Math.max(...teams.map(({ points }) => points));
  const first = teams.filter(({ points }) => points === most);
  const next = Math.max(...teams.filter(({ points }) => points < most).map(({ points }) => points));
  const lead = first.length > 1 ? 0 : most - next;
  return { first: first.map(({ name }) => name), lead, isTied: first.length > 1, isDecided: lead > left };
}
