import { PAGES } from './pages.js';
import { leadOf } from './lead.js';

const HOME = PAGES[0].id;
const STOPS = [HOME, 'scoreboard'];

export function fromAfter({ page, from }, wanted) {
  if (![...STOPS, 'jackpot'].includes(wanted) || !page || page === wanted) return from;
  return STOPS.includes(page) ? from : page;
}

export const isAfterWar = ({ page, from }) => page === 'word-war' || (STOPS.includes(page) && from === 'word-war');

const ROUND_1 = { square: 'Next square', set: 'Next set of squares', end: 'Finish Round 1' };

export function returnTo(turn, { teams, given }) {
  if (!turn) return null;
  const isRound1 = turn.page === 'fact-or-bluff';
  if (!given) return { label: isRound1 ? 'Back to this square' : 'Back to this word', act: null };
  if (isRound1) return { label: turn.next === 'end' && teams.length > 2 ? 'See who is out' : ROUND_1[turn.next], act: 'back' };
  if (leadOf(teams, turn.left).isDecided) return { label: 'See the winner', act: null };
  return turn.next === 'end' ? { label: 'Back to Word War', act: null } : { label: 'Next word', act: 'next' };
}
