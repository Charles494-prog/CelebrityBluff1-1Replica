import { amountsOf, pesos } from './jackpot-content.js';

const VIEWS = ['logo', 'prize', 'ladder', 'final', 'won'];
const NAMES = { four: 'Final Four', ten: 'Top 10' };

export function amountWon(content, { game, right, final }) {
  const amounts = amountsOf(content, game);
  if (final === 'right') return content.prize;
  if (final === 'wrong') return Math.floor(amounts.at(-1) / 2);
  return right ? amounts[right - 1] : 0;
}

export function createJackpot(current, { resultOf = () => null, last = () => null, player = () => '' } = {}) {
  const start = () => ({ view: 'logo', game: null, right: 0, final: null, player: player() });
  const worth = (state, more) => pesos(amountWon(current(), { ...state, ...more }));

  function onLadder(state) {
    const { game, right } = state;
    const most = amountsOf(current(), game).length;
    const known = resultOf(game)?.right ?? null;
    const wanted = known === null ? most : Math.min(known, most);
    if (game === 'four' && right === most) {
      return [
        { id: 'won', label: `Go away: leaves with ${worth(state)}` },
        { id: 'try', label: `All the way: final question for ${pesos(current().prize)}` },
      ];
    }
    const up = right < most && { id: 'up', label: `Light up ${worth(state, { right: right + 1 })} (${right + 1} correct)`, main: right < wanted };
    const won = (right > 0 || wanted === 0 || known === null) && { id: 'won', label: `Show what they won: ${worth(state)} (${right} correct)`, main: known !== null && right === wanted };
    const all = known !== null && wanted > right + 1 && { id: `set:${wanted}`, label: `Light up all ${wanted} correct at once` };
    return [up, all, won].filter(Boolean);
  }

  return {
    start,
    actions(state) {
      if (state.view === 'logo') return [{ id: 'prize', label: `Show Jackpot ${pesos(current().prize)}`, main: true }];
      if (state.view === 'prize') {
        const first = last() ?? 'four';
        return Object.entries(NAMES).map(([game, name]) => ({ id: `game:${game}`, label: `Show the ${name} prizes`, main: game === first }));
      }
      if (state.view === 'ladder') return onLadder(state);
      if (state.view === 'final') {
        const known = resultOf('four')?.final ?? null;
        return [
          { id: 'right', label: `Right: wins ${worth(state, { final: 'right' })}`, main: known === 'right' },
          { id: 'wrong', label: `Wrong: gets half, ${worth(state, { final: 'wrong' })}`, main: known === 'wrong' },
        ];
      }
      return [{ id: 'again', label: 'Next player: back to the start' }];
    },
    act(state, id) {
      const [verb, value] = id.split(':');
      if (verb === 'prize') return { ...state, view: 'prize' };
      if (verb === 'game') return { ...state, view: 'ladder', game: value, right: 0 };
      if (verb === 'up') return { ...state, right: state.right + 1 };
      if (verb === 'set') return { ...state, right: Number(value) };
      if (verb === 'try') return { ...state, view: 'final' };
      if (verb === 'won') return { ...state, view: 'won' };
      if (verb === 'right' || verb === 'wrong') return { ...state, view: 'won', final: verb };
      return start();
    },
    isValid(saved) {
      if (!saved || !VIEWS.includes(saved.view) || saved.player !== player()) return false;
      if (['logo', 'prize'].includes(saved.view)) return saved.game === null && saved.right === 0 && saved.final === null;
      if (!Object.hasOwn(NAMES, saved.game)) return false;
      const most = amountsOf(current(), saved.game).length;
      if (!Number.isInteger(saved.right) || saved.right < 0 || saved.right > most) return false;
      const canTry = saved.game === 'four' && saved.right === most;
      if (saved.view === 'final') return canTry && saved.final === null;
      return saved.final === null || (saved.view === 'won' && canTry && ['right', 'wrong'].includes(saved.final));
    },
  };
}
