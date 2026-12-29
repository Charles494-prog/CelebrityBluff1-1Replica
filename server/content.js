import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CONTENTS } from '../src/game/contents.js';
import { USUAL } from '../src/game/jackpot-content.js';
import { MATIRA_SAMPLE } from '../src/game/matira-content.js';
import { BOARDS } from '../src/game/round-1-data.js';
import { TIE_SAMPLE } from '../src/game/round-1-tie.js';
import { WORDS, pointsFor } from '../src/game/round-2-game-data.js';
import { levelOf } from '../src/game/round-2-content.js';
import { TOPICS } from '../src/game/round-3-data.js';
import { SAMPLE } from '../src/game/top-10-content.js';

export const PICTURE_SIZE = 3_000_000;
const MOST_PICTURES = 500;
const PICTURE = /^\/pictures\/([a-f0-9]{40}\.(?:webp|png|jpg))$/;
const ORIGINALS = {
  'matira-matibay': MATIRA_SAMPLE,
  'round-1': BOARDS,
  'tie-breaker': TIE_SAMPLE,
  'round-2-game': WORDS.map(({ clue, answer, scrambles }, i) => ({ clue, answer, scrambles, points: pointsFor(WORDS, i), levels: scrambles.map((mixed) => levelOf(mixed, answer)) })),
  'top-10': SAMPLE,
  'round-3': TOPICS,
  jackpot: USUAL,
};
const versionOf = (items) => createHash('sha256').update(JSON.stringify(items)).digest('hex').slice(0, 16);

function kindOf(bytes) {
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'jpg';
  if (bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return null;
}

export function createStore(folder) {
  const pictures = folder && join(folder, 'pictures');
  const older = folder && join(folder, 'older');
  const fileOf = (game) => join(folder, `${game}.json`);
  const now = {};

  function read(game) {
    if (!folder || !existsSync(fileOf(game))) return ORIGINALS[game];
    try {
      return CONTENTS[game].clean(JSON.parse(readFileSync(fileOf(game), 'utf8')), { isOld: true }) ?? ORIGINALS[game];
    } catch {
      return ORIGINALS[game];
    }
  }

  Object.keys(CONTENTS).forEach((game) => { now[game] = read(game); });

  function write(path, bytes) {
    writeFileSync(`${path}.new`, bytes);
    renameSync(`${path}.new`, path);
  }

  return {
    has: (game) => Object.hasOwn(CONTENTS, game),
    versions: () => Object.fromEntries(Object.entries(now).map(([game, items]) => [game, versionOf(items)])),
    read: (game) => ({ version: versionOf(now[game]), items: now[game] }),
    original: (game) => ORIGINALS[game],
    save(game, value, base) {
      if (!folder) return { ok: false, reason: 'read-only' };
      if (base !== versionOf(now[game])) return { ok: false, reason: 'questions-changed' };
      const next = CONTENTS[game].clean(value);
      if (!next) return { ok: false, reason: 'invalid' };
      mkdirSync(older, { recursive: true });
      const file = fileOf(game);
      if (existsSync(file)) write(join(older, `${game}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`), readFileSync(file));
      write(file, JSON.stringify(next, null, 2));
      now[game] = next;
      return { ok: true, version: versionOf(next) };
    },
    addPicture(bytes) {
      if (!folder) return { ok: false, reason: 'read-only' };
      const kind = kindOf(bytes);
      if (!kind) return { ok: false, reason: 'not-a-picture' };
      mkdirSync(pictures, { recursive: true });
      const name = `${createHash('sha256').update(bytes).digest('hex').slice(0, 40)}.${kind}`;
      if (!existsSync(join(pictures, name))) {
        if (readdirSync(pictures).length >= MOST_PICTURES) return { ok: false, reason: 'too-many-pictures' };
        write(join(pictures, name), bytes);
      }
      return { ok: true, picture: `/pictures/${name}` };
    },
    pictureFile: (path) => (folder && PICTURE.exec(path)?.[1]) || null,
    pictures,
  };
}
