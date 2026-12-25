import { randomBytes } from 'node:crypto';
import { digest, newSecret } from './codes.js';

export const MOST = 4;
const LIFE = 12 * 3_600_000;
const REMEMBER = 200;

export function createGuests({ now = Date.now } = {}) {
  const guests = new Map();
  const removed = new Set();

  function drop(guest) {
    guests.delete(guest.key);
    removed.add(guest.key);
    if (removed.size > REMEMBER) removed.delete(removed.values().next().value);
  }

  function makeRoom() {
    if (guests.size < MOST) return true;
    const away = [...guests.values()].filter(({ streams }) => !streams.size).sort((a, b) => a.seen - b.seen)[0];
    if (away) drop(away);
    return Boolean(away);
  }

  return {
    hasRoom: () => guests.size < MOST || [...guests.values()].some(({ streams }) => !streams.size),
    add(name, local) {
      if (!makeRoom()) return null;
      const secret = newSecret();
      const guest = { id: randomBytes(9).toString('base64url'), key: digest(secret), name, local, until: now() + LIFE, seen: now(), streams: new Set() };
      guests.set(guest.key, guest);
      return { guest, secret };
    },
    renew(guest) {
      const secret = newSecret();
      guests.delete(guest.key);
      guest.key = digest(secret);
      guests.set(guest.key, guest);
      return secret;
    },
    find(secret) {
      const guest = secret && guests.get(digest(secret));
      if (!guest) return null;
      if (now() > guest.until) {
        guests.delete(guest.key);
        return null;
      }
      guest.seen = now();
      return guest;
    },
    has: (guest) => guests.get(guest.key) === guest,
    byId: (id) => [...guests.values()].find((guest) => guest.id === id) ?? null,
    wasRemoved: (secret) => Boolean(secret) && removed.has(digest(secret)),
    drop,
    all: () => [...guests.values()],
    count: () => guests.size,
  };
}

export function createTries({ now = Date.now, limit = 6, window = 60_000, most = 500 } = {}) {
  const tries = new Map();
  const recent = (key) => (tries.get(key) ?? []).filter((time) => now() - time < window);
  return {
    isBlocked: (key) => recent(key).length >= limit,
    add(key) {
      const list = [...recent(key), now()].slice(-limit);
      tries.delete(key);
      tries.set(key, list);
      if (tries.size > most) tries.delete(tries.keys().next().value);
    },
  };
}

export function deviceName(agent = '') {
  if (/iPhone/.test(agent)) return 'iPhone';
  if (/iPad/.test(agent)) return 'iPad';
  if (/Android/.test(agent)) return /Mobile/.test(agent) ? 'Android phone' : 'Android tablet';
  if (/Windows/.test(agent)) return 'Windows laptop';
  if (/Macintosh/.test(agent)) return 'Mac';
  if (/Linux|CrOS/.test(agent)) return 'Linux laptop';
  return 'Unknown device';
}
