export const PAGES = [
  { id: 'main-intro', round: 'Intro', label: 'Celebrity Bluff screen', kind: 'intro', file: 'index.html', next: ['fact-or-bluff-intro'] },
  { id: 'matira-intro', round: 'Matira Matibay', label: 'Intro to Matira Matibay', kind: 'intro', file: 'matira-matibay.html', next: ['matira-matibay', 'main-intro'] },
  { id: 'matira-matibay', round: 'Matira Matibay', label: 'Choose the players (optional)', kind: 'game', file: 'game-matira.html', next: ['main-intro'] },
  { id: 'fact-or-bluff-intro', round: 'Fact or Bluff', label: 'Intro to Round 1', kind: 'intro', file: 'round-1.html', next: ['fact-or-bluff', 'main-intro'] },
  { id: 'fact-or-bluff', round: 'Fact or Bluff', label: 'Round 1 game', kind: 'game', file: 'game-round-1.html', next: ['word-war-intro', 'main-intro'] },
  { id: 'word-war-intro', round: 'Word War', label: 'Intro to Round 2', kind: 'intro', file: 'round-2.html', next: ['word-war', 'main-intro'] },
  { id: 'word-war', round: 'Word War', label: 'Round 2 game', kind: 'game', file: 'round-2-game.html', next: ['top-10-intro', 'final-four-intro', 'main-intro'] },
  { id: 'top-10-intro', round: 'Top 10', isFinal: true, label: 'Intro to Top 10', kind: 'intro', file: 'round-3-top-10.html' },
  { id: 'top-10', round: 'Top 10', isFinal: true, label: 'Top 10 game', kind: 'game', file: 'game-top-10.html', next: ['jackpot'] },
  { id: 'final-four-intro', round: 'Final Four', isFinal: true, label: 'Intro to Final Four', kind: 'intro', file: 'round-3-final-four.html' },
  { id: 'final-four', round: 'Final Four', isFinal: true, label: 'Final Four game', kind: 'game', file: 'game-round-3.html' },
  { id: 'jackpot', round: 'Jackpot and scores', label: 'Jackpot', kind: 'game', file: 'game-jackpot.html', next: ['final-four', 'top-10'] },
  {
    id: 'scoreboard',
    round: 'Jackpot and scores',
    label: 'Scoreboard',
    kind: 'game',
    file: 'game-scoreboard.html',
    ownRestart: true,
    next: [],
  },
];

export const ROUNDS = [...new Set(PAGES.map(({ round }) => round))].map((name) => ({ name, pages: PAGES.filter(({ round }) => round === name) }));
export function nextOf(page, from = null) {
  const isBack = page.id === PAGES[0].id && from;
  const after = isBack ? findPage(from) : page;
  if (page.id === 'scoreboard') return [from ?? PAGES[0].id];
  if (page.id === 'jackpot') return page.next.toSorted((a, b) => (b === from) - (a === from));
  const list = after.next ?? [PAGES[PAGES.indexOf(after) + 1]?.id];
  return list.filter((id) => id && id !== page.id);
}
export const findPage = (id) => PAGES.find((page) => page.id === id) ?? null;
