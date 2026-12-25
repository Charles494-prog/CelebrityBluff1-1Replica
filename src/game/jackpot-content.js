import { FOUR, PRIZE, TEN } from './jackpot-data.js';
import { createContent, isList, isObject } from './questions-check.js';

export const MOST = 999_999;
export const USUAL = [{ prize: PRIZE, four: FOUR, ten: TEN }];

const isAmount = (value) => Number.isInteger(value) && value >= 1 && value <= MOST;
const isBox = (value) => value === '' || typeof value === 'number';

export const pesos = (amount) => `P${amount.toLocaleString('en')}`;
export const readAmount = (text) => {
  if (/-\s*\d|\.\d/.test(text)) return 0;
  const digits = text.replace(/\D/g, '');
  return digits === '' ? '' : Number(digits);
};

export function sharesOf(prize) {
  const step = prize >= PRIZE ? 50 : prize >= 150 ? 5 : 1;
  const share = (amount) => Math.max(1, Math.round((amount * prize) / PRIZE / step) * step);
  return { four: FOUR.map(share), ten: TEN.map(share) };
}

export const amountsOf = ({ prize, four, ten }, game) => (game === 'four' ? four : [...ten, prize]);

export const jackpot = createContent({
  least: 1,
  most: 1,
  hasShape: (set) => isObject(set) && isBox(set.prize) && isList(set.four, FOUR.length) && isList(set.ten, TEN.length) && [...set.four, ...set.ten].every(isBox),
  problemsIn({ prize, four, ten }) {
    const text = `Write a number from 1 to ${MOST.toLocaleString('en')}.`;
    const check = (list, group) => list.flatMap((amount, i) => (isAmount(amount) ? [] : [{ path: `${group}.${i}`, text }]));
    return [...(isAmount(prize) ? [] : [{ path: 'prize', text }]), ...check(four, 'four'), ...check(ten, 'ten')];
  },
  copy: ({ prize, four, ten }) => ({ prize, four: [...four], ten: [...ten] }),
});
