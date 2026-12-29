const LOCK = 'M7 10V7a5 5 0 0 1 10 0v3h1v11H6V10zm2.4 0h5.2V7a2.6 2.6 0 0 0-5.2 0z';
const CROSS = 'M5.6 3.5 12 9.9l6.4-6.4 2.1 2.1-6.4 6.4 6.4 6.4-2.1 2.1-6.4-6.4-6.4 6.4-2.1-2.1L9.9 12 3.5 5.6z';
const CHECK = 'M9.3 19.7 2.5 12.9l2.4-2.4 4.4 4.4L19.1 5l2.4 2.4z';
const HAND = 'M10.7 2h2.6v9H14V4h2.5v8h.7V7h2.3v8.5a6.5 6.5 0 0 1-12 3.5L3.5 13l1.8-1.5L8 14V4h2.5v7h.2z';
const CLOCK = 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm-1.3 4.5v6.3l4.7 2.8 1.3-2.2-3.4-2V6.5z';
const FLAT = 'M3 10.5h18v3H3z';

export const WORDS = {
  hands: { word: 'HANDS UP', mark: HAND, help: () => 'No phones now. Raise your hand to answer.' },
  wait: { word: 'WAIT', mark: LOCK, help: () => 'It opens with the letters. Pressing early locks you for a moment.' },
  ready: { word: 'BUZZ', mark: '', help: () => 'Press now!' },
  early: { word: 'TOO EARLY', mark: CLOCK, help: () => 'Locked for a moment. Wait for the letters.' },
  first: { word: 'YOU WERE FIRST', mark: CHECK, help: ({ late }) => (late ? 'Time is up. The host decides.' : 'Say your answer now.') },
  other: { word: 'NOT FIRST', mark: CROSS, help: ({ other }) => `${other} was first. If they are wrong or too slow, you may buzz.` },
  locked: { word: 'LOCKED', mark: LOCK, help: () => 'The other team may buzz now. You may buzz again if they are wrong or too slow.' },
  won: { word: 'RIGHT!', mark: CHECK, help: () => 'Your team had the word.' },
  lost: { word: 'WORD OVER', mark: FLAT, help: ({ other }) => `${other} had the word. Wait for the next one.` },
  done: { word: 'WORD OVER', mark: FLAT, help: () => 'Nobody had this word. Wait for the next one.' },
  offline: { word: 'NO CONNECTION', mark: CROSS, help: () => 'Trying again. Check that you are on the Wi-Fi of the show.' },
};

const TIE = {
  wait: { help: () => 'It opens with the statement. Press only if you know: FACT or BLUFF?' },
  early: { help: () => 'Locked for a moment. Wait for the statement.' },
  first: { help: ({ late }) => (late ? 'Time is up. The host decides.' : 'Say it now: FACT or BLUFF?') },
  other: { help: ({ other }) => `${other} was first.` },
  locked: { help: () => 'This statement is for the other teams.' },
  done: { word: 'DONE', help: () => 'Look at the big screen.' },
};
export const wordsFor = (view, isTie) => ({ ...WORDS[view], ...(isTie ? TIE[view] : {}) });

export const BUZZES = { ready: [40], early: [60, 60, 60], first: [90, 50, 180], other: [30], won: [60, 40, 60] };

export const DOOR = {
  none: ['Connect your team', 'Scan the players’ code on the host’s phone, or type it here.'],
  unknown: ['That code is not right', 'Look at the players’ code on the host’s phone and type it again.'],
  ended: ['The show was started again', 'Scan or type the new players’ code from the host’s phone.'],
  removed: ['The host disconnected the phones', 'Scan or type the new players’ code from the host’s phone.'],
  off: ['Buzzers are off', 'The teams raise their hands now. Try again when the host turns the phone buzzers on.'],
  full: ['Too many phones', 'Each team needs one phone only. Ask the host.'],
  wait: ['Too many tries', 'Wait one minute, then try again.'],
  offline: ['The show cannot be reached', 'Use the same Wi-Fi as the computer with the big screen, and turn mobile data off.'],
};

export const NOTICES = {
  '': 'One phone for each team.',
  out: 'That team is not playing any more.',
  freed: 'The host freed your place. Choose your team, or let another phone take it.',
  taken: 'This team already has a phone. The host sees that you ask for its place.',
  'no-team': 'That team is not playing any more.',
};

export const cleanCode = (text) => String(text).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
export const isCode = (text) => /^[A-HJKMNP-Z2-9]{6}$/.test(text);
