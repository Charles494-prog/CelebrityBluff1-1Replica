import { randomInt } from 'node:crypto';
import { digest, newSecret } from './codes.js';

export const MOST_PLAYERS = 12;
export const MOST_STREAMS = 2;
export const AWAY = 12_000;
const LIFE = 12 * 3_600_000;
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export const newJoinCode = () => Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join('');

export function createPlayers({ now = Date.now, most = MOST_PLAYERS } = {}) {
  const players = new Map();
  const isOnline = (player) => player.streams.size > 0 && now() - player.seen <= AWAY;

  function hasRoom() {
    if (players.size < most) return true;
    const spare = [...players.values()].filter((player) => !player.team && !isOnline(player)).sort((a, b) => a.seen - b.seen)[0];
    if (!spare) return false;
    spare.streams.forEach((stream) => stream.end());
    return players.delete(spare.key);
  }

  return {
    isOnline,
    add() {
      if (!hasRoom()) return null;
      const secret = newSecret();
      const player = { key: digest(secret), team: null, blocked: null, notice: '', until: now() + LIFE, seen: now(), streams: new Set() };
      players.set(player.key, player);
      return { player, secret };
    },
    find(secret) {
      const player = secret && players.get(digest(secret));
      if (!player) return null;
      if (now() > player.until) {
        players.delete(player.key);
        return null;
      }
      player.seen = now();
      return player;
    },
    at: (team) => [...players.values()].find((player) => player.team === team) ?? null,
    all: () => [...players.values()],
    clear: () => players.clear(),
  };
}

export function createBuckets({ now = Date.now, size, refill, most = 500 }) {
  const buckets = new Map();
  return {
    take(key) {
      const was = buckets.get(key) ?? { left: size, at: now() };
      const left = Math.min(size, was.left + (Math.max(0, now() - was.at) / 1_000) * refill);
      const isAllowed = left >= 1;
      buckets.delete(key);
      buckets.set(key, { left: isAllowed ? left - 1 : left, at: now() });
      if (buckets.size > most) buckets.delete(buckets.keys().next().value);
      return isAllowed;
    },
  };
}
